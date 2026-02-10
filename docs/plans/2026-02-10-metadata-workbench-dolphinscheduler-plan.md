# 元数据开发工作台 + DolphinScheduler 集成功能设计与架构方案

## 1. 背景与目标

你提出的目标分为两件事：

1. 建设一个**元数据开发工作台**，让开发人员能在平台完成模型开发、发布、上线。
2. 工作台支持**对接 DolphinScheduler 调度系统**，实现“发布后可一键上线到调度系统并可观测”。

本文给出可落地的设计方案，覆盖：领域模型、后端架构、前端交互、调度适配、权限审计、上线路线图。

---

## 2. 仓库与能力现状（与需求相关）

OpenMetadata 在该仓库内是典型分层 monorepo：

- **openmetadata-spec**：JSON Schema 作为实体和 API 模型的源头。
- **openmetadata-service**：Dropwizard + JDBI 的 API、仓储、权限、工作流执行。
- **openmetadata-ui**：React 前端页面、路由、权限可视化。
- **ingestion**：Python 连接器与第三方系统集成。

和需求直接相关的现状：

1. 已有 `MlModel` 实体与资源接口，但更偏资产管理，不是“开发-发布-上线”流程中心。
2. `PipelineService` 已有多种编排系统类型，但没有 DolphinScheduler 服务类型。
3. UI 有模型页与管道页，但没有统一的“工作台发布流水线”体验。

> 结论：应新增“工作台域模型 + 发布上线流程 + DolphinScheduler 适配器”，而不是只在现有 ML 页面增加按钮。

---

## 3. 总体架构方案

### 3.1 架构分层

```text
┌───────────────────────────────────────────────┐
│              OpenMetadata UI                  │
│ Workbench 页面：开发、发布、上线、回滚、监控    │
└───────────────────────┬───────────────────────┘
                        │ REST / SSE / WebSocket
┌───────────────────────▼───────────────────────┐
│         Workbench Application Service          │
│ 状态机编排、权限校验、审计记录、异步任务投递      │
└───────────────────────┬───────────────────────┘
                        │
          ┌─────────────▼─────────────┐
          │ Metadata Store (MySQL/PG) │
          │ 项目/制品/发布/部署/事件日志 │
          └─────────────┬─────────────┘
                        │
┌───────────────────────▼───────────────────────┐
│ Scheduler Adapter Layer                        │
│ SchedulerAdapter(抽象) + DolphinScheduler实现   │
└───────────────────────┬───────────────────────┘
                        │ HTTP API
                  ┌─────▼────────────────┐
                  │ DolphinScheduler     │
                  │ Project/Process/Run  │
                  └──────────────────────┘
```

### 3.2 关键设计原则

1. **元数据控制面 与 调度执行面解耦**：OpenMetadata 负责版本、发布、审批、审计；DolphinScheduler 负责任务运行。
2. **状态机驱动**：所有动作都通过明确状态流转，避免“按钮直调外部 API”。
3. **适配器抽象**：先实现 DolphinScheduler，后续可扩展 Airflow/Dagster 而不重写工作台主流程。
4. **幂等与可回滚**：发布、上线、回滚都必须可重试、可追踪。

---

## 4. 领域模型设计（Schema & 数据模型）

建议新增工作台实体，并尽量遵循现有 OpenMetadata Entity 规范。

## 4.1 核心实体

1. `ModelWorkbenchProject`
   - 项目维度：团队、命名空间、默认环境、默认调度目标。

2. `ModelArtifact`
   - 开发产物维度：版本号、schema 快照、参数、产物 URI、checksum。

3. `ModelRelease`
   - 发布维度：来源 artifact、发布说明、审批信息、发布人。

4. `ModelDeployment`
   - 上线维度：目标调度系统、外部流程 ID、外部运行实例 ID、当前状态、错误信息。

5. `DeploymentEvent`
   - 流程事件日志：每个部署步骤的时间戳、级别、消息、上下文。

## 4.2 生命周期状态机

### Artifact 状态

`Draft -> Validated -> Published -> Deprecated`

### Deployment 状态

`Pending -> Deploying -> Deployed -> Running -> Failed -> RolledBack`

### 规则约束

- 仅 `Published` 版本允许部署。
- 单项目单环境同一时间仅允许一个 `Deploying`。
- 回滚必须指定目标历史版本（通常是最近 `Deployed` 的稳定版本）。

---

## 5. 后端功能设计（openmetadata-service）

## 5.1 API 设计（建议）

### 项目与制品

- `POST /v1/workbench/projects`
- `GET /v1/workbench/projects/{id}`
- `POST /v1/workbench/artifacts`
- `POST /v1/workbench/artifacts/{id}/validate`
- `POST /v1/workbench/artifacts/{id}/publish`

### 部署与回滚

- `POST /v1/workbench/releases/{id}/deploy`
- `GET /v1/workbench/deployments/{id}`
- `GET /v1/workbench/deployments/{id}/events`
- `POST /v1/workbench/deployments/{id}/rollback`

### 状态查询

- `GET /v1/workbench/projects/{id}/live-state`
- `GET /v1/workbench/environments/{env}/active-release`

## 5.2 组件划分

1. `resources/workbench/*`：REST 入口。
2. `jdbi3/*WorkbenchRepository`：实体持久化。
3. `workflows/workbench/*`：发布与部署编排。
4. `scheduler/*`：适配器抽象 + Dolphin 实现。
5. `events/*`：部署日志事件投递（Feed + 可选 SSE）。

## 5.3 异步编排（推荐）

部署流程不要同步阻塞 API，采用 Job 化：

1. API 接收 deploy 请求并创建 deployment 记录（`Pending`）。
2. 投递异步任务，任务执行时改状态为 `Deploying`。
3. 调 adapter 推送流程定义/上线动作。
4. 回写 `Deployed/Failed` 与外部 ID。
5. 持续轮询或订阅外部状态，同步为 `Running/Failed`。

---

## 6. DolphinScheduler 集成方案

## 6.1 扩展 Pipeline Service 类型

在 `pipelineService` 相关 schema 中新增：

- `serviceType: DolphinScheduler`
- 连接配置 `dolphinSchedulerConnection`（新 schema）

建议字段：

- `hostPort`
- `apiVersion`（v2/v3）
- `tenant`
- `projectCode` / `projectName`
- `auth`（token 或 username/password）
- `timeout`
- `verifySSL`

## 6.2 适配器接口抽象

定义统一接口 `SchedulerAdapter`：

- `testConnection()`
- `createOrUpdateProject()`
- `createOrUpdateProcessDefinition()`
- `publishProcessDefinition()`
- `onlineProcessDefinition()`
- `offlineProcessDefinition()`
- `triggerProcessInstance()`
- `getProcessInstanceStatus()`

实现类 `DolphinSchedulerAdapter` 负责：

1. DTO 转换（OpenMetadata Release -> Dolphin Process Definition）
2. API 调用和错误码归一化
3. 幂等处理（同 releaseVersion 重复调用返回已存在）

## 6.3 映射关系（必须落库）

- `releaseId -> dolphinProjectCode`
- `releaseVersion -> processDefinitionCode`
- `deploymentId -> processInstanceId`

没有这层映射，后续监控、回滚、审计都会不可维护。

---

## 7. 前端工作台设计（openmetadata-ui）

## 7.1 页面结构

1. `WorkbenchHomePage`
   - 项目看板：草稿数、待发布数、线上版本、异常部署。

2. `ModelWorkbenchDetailPage`
   - Artifact 列表、版本差异、发布记录、审批信息。

3. `DeploymentConsolePage`
   - 部署时间线、实时日志、外部任务链接、回滚入口。

## 7.2 核心交互链路

1. 开发者创建/编辑 Artifact（Draft）。
2. 点击“校验”，通过后进入 Validated。
3. 点击“发布”，生成 Release（Published）。
4. 选择调度目标 DolphinScheduler，点击“上线”。
5. 控制台显示 Deploying -> Deployed/Failed。
6. 失败时支持“回滚到上一个稳定版本”。

## 7.3 权限模型（UI + 后端一致）

建议新增操作粒度：

- `WORKBENCH_VIEW`
- `WORKBENCH_EDIT`
- `WORKBENCH_PUBLISH`
- `WORKBENCH_DEPLOY`
- `WORKBENCH_ROLLBACK`

按钮显示必须以后端返回权限为准，前端仅做体验层控制。

---

## 8. 非功能设计

1. **可观测性**
   - 指标：部署成功率、平均部署时延、失败原因 TopN。
   - 日志：deploymentId 全链路关联。

2. **安全性**
   - Dolphin 凭据仅保存在 Secrets 管理体系。
   - 审计日志记录“谁在何时上线了哪个版本”。

3. **可靠性**
   - 超时重试 + 幂等键（releaseId + env）。
   - 任务恢复：服务重启后可从 `Deploying` 状态续跑或补偿。

---

## 9. 分阶段落地计划（推荐）

### Phase 1：MVP（2~3 周）

- 完成工作台实体 + 基础 CRUD。
- 完成发布（Publish）流程，不接调度。
- UI 提供项目/版本/发布记录页面。

### Phase 2：调度接入（2 周）

- 新增 DolphinScheduler 连接与测试。
- 完成 deploy API、异步任务、部署状态回写。
- UI 提供部署控制台。

### Phase 3：生产化（2 周）

- 回滚流程、审计增强、告警通知。
- 完善权限体系与指标看板。

---

## 10. 最小可用闭环（你当前最该先做什么）

为了快速验证业务价值，建议先落地以下最小闭环：

1. Artifact（Draft/Published）
2. Release -> Deploy to DolphinScheduler
3. Deployment 状态回写（Deploying/Deployed/Failed）
4. 一键回滚（到上一个 Deployed 版本）

做到这四点，就已经满足“开发、发布、上线到调度系统”的主目标，后续再迭代审批、灰度、多环境策略。
