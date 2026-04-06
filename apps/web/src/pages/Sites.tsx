import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Table,
  Button,
  Modal,
  Form,
  Input,
  Typography,
  Space,
  Alert,
  Tag,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { apiClient } from '../services/api';
import { queryKeys } from '../query/keys';
import { EditAction, DeleteAction } from '../components/TableActionButtons';
import { Site, SiteCreate } from '../types/api';
import dayjs from 'dayjs';

const { Title } = Typography;

export const Sites: React.FC = () => {
  const queryClient = useQueryClient();
  const [modalVisible, setModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [error, setError] = useState<string | null>(null);
  const [editingSite, setEditingSite] = useState<Site | null>(null);

  const {
    data: sites = [],
    isLoading: loading,
    refetch: refetchSites,
  } = useQuery({
    queryKey: queryKeys.sites,
    queryFn: () => apiClient.getSites(),
  });

  const saveSiteMutation = useMutation({
    mutationFn: async (values: SiteCreate) =>
      editingSite
        ? apiClient.updateSite(editingSite.site_id, values)
        : apiClient.createSite(values),
    onSuccess: async () => {
      setModalVisible(false);
      setEditingSite(null);
      form.resetFields();
      setError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.sites });
    },
    onError: (err) => {
      const axiosError = err as { response?: { data?: { detail?: string } } };
      setError(axiosError.response?.data?.detail || 'Failed to save site');
    },
  });

  const deleteSiteMutation = useMutation({
    mutationFn: async (siteId: number) => apiClient.deleteSite(siteId),
    onSuccess: async () => {
      setError(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.sites });
    },
    onError: (err) => {
      const axiosError = err as { response?: { data?: { detail?: string } } };
      setError(axiosError.response?.data?.detail || 'Failed to delete site');
    },
  });

  const handleCreateSite = async (values: SiteCreate) => {
    try {
      await saveSiteMutation.mutateAsync(values);
    } catch (err) {
      const axiosError = err as { response?: { data?: { detail?: string } } };
      setError(axiosError.response?.data?.detail || 'Failed to save site');
    }
  };

  const handleEditSite = (site: Site) => {
    setEditingSite(site);
    form.setFieldsValue({
      name: site.name,
      location: site.location,
    });
    setModalVisible(true);
  };

  const handleDeleteSite = async (site: Site) => {
    try {
      await deleteSiteMutation.mutateAsync(site.site_id);
    } catch (err) {
      const axiosError = err as { response?: { data?: { detail?: string } } };
      setError(axiosError.response?.data?.detail || 'Failed to delete site');
    }
  };

  const columns = [
    {
      title: 'ID',
      dataIndex: 'site_id',
      key: 'site_id',
      width: 80,
      render: (id: number) => (
        <span className="font-mono text-gray-600">#{id}</span>
      ),
    },
    {
      title: 'Name',
      dataIndex: 'name',
      key: 'name',
      render: (text: string) => <span className="font-medium">{text}</span>,
    },
    {
      title: 'Location',
      dataIndex: 'location',
      key: 'location',
      render: (text?: string) =>
        text || <span className="text-gray-400">-</span>,
    },
    {
      title: 'Created',
      dataIndex: 'created_at',
      key: 'created_at',
      render: (date: string) => (
        <span className="text-gray-600">
          {dayjs(date).format('MMM D, YYYY')}
        </span>
      ),
    },
    {
      title: 'Status',
      key: 'status',
      render: () => <Tag color="green">Active</Tag>,
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 100,
      fixed: 'right' as const,
      render: (_, site: Site) => (
        <Space size="small">
          <EditAction
            onClick={() => handleEditSite(site)}
            tooltip="Edit site"
          />
          <DeleteAction
            onConfirm={() => handleDeleteSite(site)}
            title="Delete Site"
            description="Are you sure you want to delete this site? This will also remove all associated cameras and data."
            tooltip="Delete site"
          />
        </Space>
      ),
    },
  ];

  if (error && sites.length === 0) {
    return (
      <Alert
        message="Error Loading Sites"
        description={error}
        type="error"
        showIcon
        action={<Button onClick={() => refetchSites()}>Retry</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Title level={2} className="mb-0">
          Sites
        </Title>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditingSite(null);
            form.resetFields();
            setModalVisible(true);
          }}
          className="bg-blue-600"
        >
          Add Site
        </Button>
      </div>

      {error && (
        <Alert
          message={error}
          type="error"
          closable
          onClose={() => setError(null)}
        />
      )}

      <div className="bg-white rounded-lg shadow">
        <Table
          columns={columns}
          dataSource={sites}
          rowKey="site_id"
          loading={loading}
          pagination={{
            total: sites.length,
            pageSize: 10,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `Total ${total} sites`,
          }}
        />
      </div>

      <Modal
        title={editingSite ? 'Edit Site' : 'Add New Site'}
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false);
          setEditingSite(null);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        confirmLoading={saveSiteMutation.isPending}
      >
        <Form form={form} layout="vertical" onFinish={handleCreateSite}>
          <Form.Item
            name="name"
            label="Site Name"
            rules={[{ required: true, message: 'Please input site name!' }]}
          >
            <Input placeholder="e.g. Main Office" />
          </Form.Item>

          <Form.Item name="location" label="Location">
            <Input placeholder="e.g. 123 Main St, City, State" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
