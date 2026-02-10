/*
 *  Copyright 2024 Collate.
 *  Licensed under the Apache License, Version 2.0 (the "License");
 *  you may not use this file except in compliance with the License.
 *  You may obtain a copy of the License at
 *  http://www.apache.org/licenses/LICENSE-2.0
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { useMemo, useState } from 'react';
import PageLayoutV1 from '../../components/PageLayoutV1/PageLayoutV1';

type ModelDesign = {
  id: string;
  name: string;
  target: string;
  owner: string;
};

type CodeArtifact = {
  id: string;
  branch: string;
  commitId: string;
  description: string;
};

type ReleaseVersion = {
  id: string;
  version: string;
  artifactRef: string;
  status: 'Published' | 'Deploying' | 'Online';
};

const DataWorkbenchPage = () => {
  const [designForm] = Form.useForm();
  const [artifactForm] = Form.useForm();
  const [releaseForm] = Form.useForm();

  const [models, setModels] = useState<ModelDesign[]>([]);
  const [artifacts, setArtifacts] = useState<CodeArtifact[]>([]);
  const [releases, setReleases] = useState<ReleaseVersion[]>([]);

  const artifactOptions = useMemo(
    () => artifacts.map((item) => ({ label: item.id, value: item.id })),
    [artifacts]
  );

  const publishVersion = (values: { version: string; artifactRef: string }) => {
    setReleases((prev) => [
      {
        id: `rel-${prev.length + 1}`,
        version: values.version,
        artifactRef: values.artifactRef,
        status: 'Published',
      },
      ...prev,
    ]);
    releaseForm.resetFields();
  };

  const deployRelease = (releaseId: string) => {
    setReleases((prev) =>
      prev.map((item) =>
        item.id === releaseId ? { ...item, status: 'Deploying' } : item
      )
    );

    setTimeout(() => {
      setReleases((prev) =>
        prev.map((item) =>
          item.id === releaseId ? { ...item, status: 'Online' } : item
        )
      );
    }, 1200);
  };

  return (
    <PageLayoutV1 pageTitle="数据开发工作台">
      <Alert
        className="m-b-md"
        message="工作台 MVP"
        showIcon
        type="info"
        description="支持模型设计、数据代码开发、代码版本发布和上线调度（DolphinScheduler）四个核心环节。"
      />

      <Tabs
        items={[
          {
            key: 'model-design',
            label: '模型设计',
            children: (
              <Card>
                <Form
                  form={designForm}
                  layout="vertical"
                  onFinish={(values: Omit<ModelDesign, 'id'>) => {
                    setModels((prev) => [
                      {
                        id: `model-${prev.length + 1}`,
                        ...values,
                      },
                      ...prev,
                    ]);
                    designForm.resetFields();
                  }}>
                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item
                        label="模型名称"
                        name="name"
                        rules={[{ required: true }]}>
                        <Input placeholder="user_feature_model" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item
                        label="训练目标"
                        name="target"
                        rules={[{ required: true }]}>
                        <Input placeholder="预测流失概率" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item
                        label="负责人"
                        name="owner"
                        rules={[{ required: true }]}>
                        <Input placeholder="data.platform" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Button htmlType="submit" type="primary">
                    保存模型设计
                  </Button>
                </Form>

                <Table
                  className="m-t-md"
                  columns={[
                    { title: '模型ID', dataIndex: 'id' },
                    { title: '模型名称', dataIndex: 'name' },
                    { title: '训练目标', dataIndex: 'target' },
                    { title: '负责人', dataIndex: 'owner' },
                  ]}
                  dataSource={models}
                  pagination={false}
                  rowKey="id"
                />
              </Card>
            ),
          },
          {
            key: 'code-dev',
            label: '数据代码开发',
            children: (
              <Card>
                <Form
                  form={artifactForm}
                  layout="vertical"
                  onFinish={(values: Omit<CodeArtifact, 'id'>) => {
                    setArtifacts((prev) => [
                      {
                        id: `artifact-${prev.length + 1}`,
                        ...values,
                      },
                      ...prev,
                    ]);
                    artifactForm.resetFields();
                  }}>
                  <Row gutter={16}>
                    <Col span={8}>
                      <Form.Item
                        label="代码分支"
                        name="branch"
                        rules={[{ required: true }]}>
                        <Input placeholder="feature/model-ops" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item
                        label="Commit ID"
                        name="commitId"
                        rules={[{ required: true }]}>
                        <Input placeholder="9f13abc" />
                      </Form.Item>
                    </Col>
                    <Col span={8}>
                      <Form.Item
                        label="变更说明"
                        name="description"
                        rules={[{ required: true }]}>
                        <Input placeholder="新增特征拼接与训练参数" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Button htmlType="submit" type="primary">
                    提交代码制品
                  </Button>
                </Form>

                <Table
                  className="m-t-md"
                  columns={[
                    { title: '制品ID', dataIndex: 'id' },
                    { title: '分支', dataIndex: 'branch' },
                    { title: 'Commit', dataIndex: 'commitId' },
                    { title: '说明', dataIndex: 'description' },
                  ]}
                  dataSource={artifacts}
                  pagination={false}
                  rowKey="id"
                />
              </Card>
            ),
          },
          {
            key: 'version-release',
            label: '版本管理与上线调度',
            children: (
              <Space direction="vertical" size={16} style={{ width: '100%' }}>
                <Card title="版本发布">
                  <Form
                    form={releaseForm}
                    layout="vertical"
                    onFinish={publishVersion}>
                    <Row gutter={16}>
                      <Col span={8}>
                        <Form.Item
                          label="版本号"
                          name="version"
                          rules={[{ required: true }]}>
                          <Input placeholder="v1.0.0" />
                        </Form.Item>
                      </Col>
                      <Col span={8}>
                        <Form.Item
                          label="关联代码制品"
                          name="artifactRef"
                          rules={[{ required: true }]}>
                          <Select
                            options={artifactOptions}
                            placeholder="选择代码制品"
                          />
                        </Form.Item>
                      </Col>
                    </Row>
                    <Button htmlType="submit" type="primary">
                      发布版本
                    </Button>
                  </Form>
                </Card>

                <Card title="调度上线（DolphinScheduler）">
                  <Table
                    columns={[
                      { title: '发布ID', dataIndex: 'id' },
                      { title: '版本', dataIndex: 'version' },
                      { title: '制品', dataIndex: 'artifactRef' },
                      {
                        title: '状态',
                        dataIndex: 'status',
                        render: (status: ReleaseVersion['status']) => {
                          const colorMap = {
                            Published: 'blue',
                            Deploying: 'gold',
                            Online: 'green',
                          };

                          return <Tag color={colorMap[status]}>{status}</Tag>;
                        },
                      },
                      {
                        title: '动作',
                        key: 'action',
                        render: (_: unknown, record: ReleaseVersion) => (
                          <Button
                            disabled={record.status !== 'Published'}
                            onClick={() => deployRelease(record.id)}>
                            上线到 DolphinScheduler
                          </Button>
                        ),
                      },
                    ]}
                    dataSource={releases}
                    pagination={false}
                    rowKey="id"
                  />

                  <Typography.Paragraph className="m-t-md text-grey-muted">
                    说明：当前为工作台 MVP，部署动作会将状态从 Published →
                    Deploying → Online，后续可对接真实 DolphinScheduler API。
                  </Typography.Paragraph>
                </Card>
              </Space>
            ),
          },
        ]}
      />
    </PageLayoutV1>
  );
};

export default DataWorkbenchPage;
