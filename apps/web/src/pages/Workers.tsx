import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Table,
  Card,
  Space,
  Typography,
  Button,
  Tag,
  Tooltip,
  Modal,
  Descriptions,
  Alert,
  Statistic,
  Row,
  Col,
  Badge,
  Select,
  Input,
  message,
} from 'antd';
import type { BadgeProps } from 'antd';
import {
  CloudServerOutlined,
  ReloadOutlined,
  DeleteOutlined,
  InfoCircleOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined,
  CloseCircleOutlined,
  SyncOutlined,
  BugOutlined,
} from '@ant-design/icons';
import { apiClient } from '../services/api';
import type { ColumnsType } from 'antd/es/table';
import { WorkerStatus, WorkerStatusHelper } from '@shared/common';
import WorkerLogViewer from '../components/WorkerLogViewer';
import { queryKeys } from '../query/keys';

const { Title } = Typography;
const { Search } = Input;

interface WorkerCapabilities {
  total_active_streams?: number;
  active_camera_streams?: string[];
  streaming_status_updated?: string;
}

interface Worker {
  worker_id: string;
  tenant_id: string;
  hostname: string;
  ip_address?: string;
  worker_name: string;
  worker_version?: string;
  capabilities?: WorkerCapabilities;
  status: WorkerStatus;
  site_id?: number;
  camera_id?: number;
  last_heartbeat?: string;
  last_error?: string;
  error_count: number;
  total_faces_processed: number;
  uptime_minutes?: number;
  registration_time: string;
  is_healthy: boolean;
}

interface Site {
  site_id: number;
  name: string;
}

interface Camera {
  camera_id: number;
  name: string;
  site_id: number;
}

interface WorkerApi extends Omit<Worker, 'status'> {
  status: string;
}

const normalizeWorker = (worker: WorkerApi): Worker => ({
  ...worker,
  status: WorkerStatusHelper.fromString(worker.status),
});

// WorkersResponse shape no longer used directly

const Workers: React.FC = () => {
  const queryClient = useQueryClient();
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [cameras, setCameras] = useState<Camera[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [summaryStats, setSummaryStats] = useState<{
    total_count: number;
    online_count: number;
    offline_count: number;
    error_count: number;
  }>({ total_count: 0, online_count: 0, offline_count: 0, error_count: 0 });

  const [selectedWorker, setSelectedWorker] = useState<Worker | null>(null);
  const [detailsModalVisible, setDetailsModalVisible] = useState(false);

  // Log viewer modal state
  const [logViewerVisible, setLogViewerVisible] = useState(false);
  const [selectedWorkerForLogs, setSelectedWorkerForLogs] =
    useState<Worker | null>(null);

  const [statusFilter, setStatusFilter] = useState<string | undefined>(
    undefined
  );
  const [siteFilter, setSiteFilter] = useState<number | undefined>(undefined);
  const [searchText, setSearchText] = useState('');

  // Setup WebSocket connection once on mount
  useEffect(() => {
    setupWebSocket();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      // Clear any pending reconnection timeout
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setupWebSocket = useCallback(() => {
    // Clean up existing connection first
    if (wsRef.current && wsRef.current.readyState !== WebSocket.CLOSED) {
      wsRef.current.close();
    }

    // Clear any existing reconnection timeout
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    const token = localStorage.getItem('access_token');
    const currentTenant = apiClient.getCurrentTenant();

    if (!token || !currentTenant) {
      console.warn('No token or tenant for WebSocket connection');
      return;
    }

    try {
      const wsUrl = apiClient.getWorkerWebSocketUrl(currentTenant);
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log('WebSocket connected');
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          console.log('WebSocket message received:', message);

          if (message.type === 'initial_data') {
            const normalizedWorkers = Array.isArray(message.data)
              ? message.data.map((worker: WorkerApi) => normalizeWorker(worker))
              : [];
            setWorkers(normalizedWorkers);
            // Update summary stats
            const total = normalizedWorkers.length;
            const online = normalizedWorkers.filter(
              (w) => WorkerStatusHelper.isActive(w.status) && w.is_healthy
            ).length;
            const offline = normalizedWorkers.filter(
              (w) => w.status === WorkerStatus.OFFLINE || !w.is_healthy
            ).length;
            const error = normalizedWorkers.filter(
              (w) => w.status === WorkerStatus.ERROR
            ).length;

            setSummaryStats({
              total_count: total,
              online_count: online,
              offline_count: offline,
              error_count: error,
            });
          } else if (
            message.type === 'worker_registered' ||
            message.type === 'worker_updated' ||
            message.type === 'worker_status_changed'
          ) {
            const updatedWorker = normalizeWorker(message.data as WorkerApi);

            setWorkers((prev) => {
              const newWorkers = prev.map((w) =>
                w.worker_id === updatedWorker.worker_id ? updatedWorker : w
              );

              // If worker doesn't exist, add it
              if (!prev.find((w) => w.worker_id === updatedWorker.worker_id)) {
                newWorkers.push(updatedWorker);
              }

              // Update summary stats
              const total = newWorkers.length;
              const online = newWorkers.filter(
                (w) => WorkerStatusHelper.isActive(w.status) && w.is_healthy
              ).length;
              const offline = newWorkers.filter(
                (w) => w.status === WorkerStatus.OFFLINE || !w.is_healthy
              ).length;
              const error = newWorkers.filter(
                (w) => w.status === WorkerStatus.ERROR
              ).length;

              setSummaryStats({
                total_count: total,
                online_count: online,
                offline_count: offline,
                error_count: error,
              });

              return newWorkers;
            });
          } else if (message.type === 'worker_removed') {
            const removedWorkerId = message.data.worker_id;

            setWorkers((prev) => {
              const newWorkers = prev.filter(
                (w) => w.worker_id !== removedWorkerId
              );

              // Update summary stats
              const total = newWorkers.length;
              const online = newWorkers.filter(
                (w) => WorkerStatusHelper.isActive(w.status) && w.is_healthy
              ).length;
              const offline = newWorkers.filter(
                (w) => w.status === WorkerStatus.OFFLINE || !w.is_healthy
              ).length;
              const error = newWorkers.filter(
                (w) => w.status === WorkerStatus.ERROR
              ).length;

              setSummaryStats({
                total_count: total,
                online_count: online,
                offline_count: offline,
                error_count: error,
              });

              return newWorkers;
            });
          } else if (message.type === 'ping') {
            // Respond to ping
            console.log('WebSocket ping received, sending pong');
            try {
              ws.send('pong');
            } catch (error) {
              console.error('Failed to send pong:', error);
            }
          } else {
            console.log(
              'Unknown WebSocket message type:',
              message.type,
              message
            );
          }
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setWsConnected(false);

        // Clear any existing timeout and set up reconnection
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }

        // Reconnect after 5 seconds only if component is still mounted
        reconnectTimeoutRef.current = setTimeout(() => {
          if (
            wsRef.current === null ||
            wsRef.current.readyState === WebSocket.CLOSED
          ) {
            setupWebSocket();
          }
        }, 5000);
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        setWsConnected(false);
      };

      wsRef.current = ws;
    } catch (error) {
      console.error('Error setting up WebSocket:', error);
    }
  }, []); // No dependencies needed as it uses refs and doesn't depend on state

  const loadWorkersData = useCallback(async () => {
    try {
      // Load workers and sites first
      const [workersResponse, sitesResponse] = await Promise.all([
        apiClient.getWorkers({
          status: statusFilter,
          include_offline: true,
        }),
        apiClient.get<Site[]>('/sites'),
      ]);

      // Load cameras for all sites
      const camerasPromises = sitesResponse.map((site) =>
        apiClient.get<Camera[]>(`/sites/${site.site_id}/cameras`)
      );
      const camerasResponses = await Promise.all(camerasPromises);

      // Flatten all cameras from all sites
      const allCameras = camerasResponses.flat();

      setWorkers(
        workersResponse.workers.map((worker) =>
          normalizeWorker(worker as WorkerApi)
        )
      );
      setSites(sitesResponse);
      setCameras(allCameras);
      setSummaryStats({
        total_count: workersResponse.total_count,
        online_count: workersResponse.online_count,
        offline_count: workersResponse.offline_count,
        error_count: workersResponse.error_count,
      });
      return true;
    } catch (error) {
      console.error('Failed to load workers:', error);
      message.error('Failed to load workers');
      throw error;
    }
  }, [statusFilter]); // Only depend on statusFilter as it's used in the API call

  const workersQuery = useQuery({
    queryKey: queryKeys.workers(statusFilter),
    queryFn: loadWorkersData,
    refetchInterval: 30000,
  });

  useEffect(() => {
    setLoading(workersQuery.isFetching);
  }, [workersQuery.isFetching]);

  const loadWorkers = useCallback(async () => {
    await workersQuery.refetch();
  }, [workersQuery]);

  const handleCleanupStaleWorkers = async () => {
    try {
      const response = await apiClient.cleanupStaleWorkers(300); // 5 minutes in seconds
      message.success(response.message);
      await loadWorkers();
    } catch (error) {
      console.error('Failed to cleanup stale workers:', error);
      message.error('Failed to cleanup stale workers');
    }
  };

  const handleDeleteWorker = async (workerId: string, workerName: string) => {
    Modal.confirm({
      title: 'Delete Worker',
      content: `Are you sure you want to delete worker "${workerName}"?`,
      okText: 'Delete',
      okType: 'danger',
      onOk: async () => {
        try {
          await apiClient.deleteWorker(workerId);
          message.success('Worker deleted successfully');
          await queryClient.invalidateQueries({
            queryKey: queryKeys.workers(statusFilter),
          });
        } catch (error) {
          console.error('Failed to delete worker:', error);
          message.error('Failed to delete worker');
        }
      },
    });
  };

  const getStatusColor = (
    status: WorkerStatus,
    isHealthy: boolean
  ): BadgeProps['status'] => {
    if (WorkerStatusHelper.isActive(status) && isHealthy) return 'success';
    if (WorkerStatusHelper.isActive(status) && !isHealthy) return 'warning';
    if (status === WorkerStatus.ERROR) return 'error';
    if (status === WorkerStatus.MAINTENANCE) return 'processing';
    return 'default';
  };

  const getStatusIcon = (status: WorkerStatus, isHealthy: boolean) => {
    if (WorkerStatusHelper.isActive(status) && isHealthy)
      return <CheckCircleOutlined />;
    if (WorkerStatusHelper.isActive(status) && !isHealthy)
      return <ExclamationCircleOutlined />;
    if (status === WorkerStatus.ERROR) return <CloseCircleOutlined />;
    if (status === WorkerStatus.MAINTENANCE) return <SyncOutlined spin />;
    return <CloseCircleOutlined />;
  };

  const formatUptime = (minutes?: number) => {
    if (!minutes) return 'N/A';
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  const formatDateTime = (dateString?: string) => {
    if (!dateString) return 'Never';
    return new Date(dateString).toLocaleString();
  };

  const getSiteName = (siteId?: number) => {
    if (!siteId) return null;
    const site = sites.find((s) => s.site_id === siteId);
    return site ? site.name : `Site ${siteId}`;
  };

  const getCameraName = (cameraId?: number) => {
    if (!cameraId) return null;
    const camera = cameras.find((c) => c.camera_id === cameraId);
    return camera ? camera.name : `Camera ${cameraId}`;
  };

  const filteredWorkers = workers.filter((worker) => {
    // Apply search text filter
    if (
      searchText &&
      !(
        worker.worker_name.toLowerCase().includes(searchText.toLowerCase()) ||
        worker.hostname.toLowerCase().includes(searchText.toLowerCase()) ||
        worker.ip_address?.toLowerCase().includes(searchText.toLowerCase())
      )
    ) {
      return false;
    }

    // Apply site filter
    if (siteFilter && worker.site_id !== siteFilter) {
      return false;
    }

    return true;
  });

  const columns: ColumnsType<Worker> = [
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: WorkerStatus, record: Worker) => (
        <div className="text-center">
          <Badge
            status={getStatusColor(status, record.is_healthy)}
            text={
              <Space size={4}>
                {getStatusIcon(status, record.is_healthy)}
                <span
                  className={`font-medium ${
                    WorkerStatusHelper.isActive(status) && record.is_healthy
                      ? 'text-green-600'
                      : WorkerStatusHelper.isActive(status) &&
                          !record.is_healthy
                        ? 'text-orange-500'
                        : status === WorkerStatus.ERROR
                          ? 'text-red-600'
                          : status === WorkerStatus.MAINTENANCE
                            ? 'text-blue-600'
                            : 'text-gray-500'
                  }`}
                >
                  {WorkerStatusHelper.isActive(status) && !record.is_healthy
                    ? 'Stale'
                    : WorkerStatusHelper.getDisplayLabel(status)}
                </span>
              </Space>
            }
          />
        </div>
      ),
    },
    {
      title: 'Worker ID',
      dataIndex: 'worker_id',
      key: 'worker_id',
      width: 140,
      render: (workerId: string) => (
        <div className="font-mono text-xs">
          <code className="bg-gray-100 px-2 py-1 rounded text-gray-700">
            {workerId}
          </code>
        </div>
      ),
    },
    {
      title: 'Worker',
      key: 'worker',
      render: (_, record: Worker) => (
        <div>
          <div className="font-medium">{record.worker_name}</div>
          <div className="text-sm text-gray-500">
            {record.hostname}
            {record.ip_address && ` • ${record.ip_address}`}
          </div>
          {record.worker_version && (
            <div className="text-xs text-gray-400">
              v{record.worker_version}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Site',
      key: 'site',
      width: 120,
      render: (_, record: Worker) => (
        <div>
          {record.site_id ? (
            <span className="font-medium">{getSiteName(record.site_id)}</span>
          ) : (
            <span className="text-gray-400 text-sm">Unassigned</span>
          )}
        </div>
      ),
    },
    {
      title: 'Camera & Streaming',
      key: 'camera',
      width: 160,
      render: (_, record: Worker) => (
        <div>
          {record.camera_id ? (
            <div>
              <span className="font-medium">
                {getCameraName(record.camera_id)}
              </span>
              {/* Show streaming status from worker capabilities */}
              {record.capabilities && (
                <div className="text-xs mt-1">
                  {(record.capabilities.total_active_streams || 0) > 0 ? (
                    <Tag color="green" className="text-xs">
                      Streaming ({record.capabilities.total_active_streams})
                    </Tag>
                  ) : (
                    <Tag color="gray" className="text-xs">
                      Not streaming
                    </Tag>
                  )}
                </div>
              )}
            </div>
          ) : (
            <span className="text-gray-400 text-sm">Unassigned</span>
          )}
        </div>
      ),
    },
    {
      title: 'Stats',
      key: 'stats',
      width: 120,
      render: (_, record: Worker) => (
        <div>
          <div className="text-sm">
            Faces:{' '}
            <span className="font-medium">
              {(record.total_faces_processed || 0).toLocaleString()}
            </span>
          </div>
          <div className="text-sm">
            Uptime:{' '}
            <span className="font-medium">
              {formatUptime(record.uptime_minutes)}
            </span>
          </div>
          {record.error_count > 0 && (
            <div className="text-sm text-red-500">
              Errors:{' '}
              <span className="font-medium">{record.error_count || 0}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Last Seen',
      dataIndex: 'last_heartbeat',
      key: 'last_heartbeat',
      width: 140,
      render: (dateString: string) => (
        <div>
          <div className="text-sm">{formatDateTime(dateString)}</div>
        </div>
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 150,
      render: (_, record: Worker) => (
        <Space size="small">
          <Tooltip title="View Logs">
            <Button
              type="text"
              icon={<BugOutlined />}
              onClick={() => {
                setSelectedWorkerForLogs(record);
                setLogViewerVisible(true);
              }}
            />
          </Tooltip>
          <Tooltip title="View Details">
            <Button
              type="text"
              icon={<InfoCircleOutlined />}
              onClick={() => {
                setSelectedWorker(record);
                setDetailsModalVisible(true);
              }}
            />
          </Tooltip>
          <Tooltip title="Delete Worker">
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              onClick={() =>
                handleDeleteWorker(record.worker_id, record.worker_name)
              }
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div className="p-6">
      <div className="mb-6">
        <Title level={2} className="mb-4">
          <CloudServerOutlined className="mr-2" />
          Workers Management
        </Title>

        {/* Summary Statistics */}
        <Row gutter={16} className="mb-6">
          <Col span={6}>
            <Card>
              <Statistic
                title="Total Workers"
                value={summaryStats.total_count}
                valueStyle={{ color: '#1890ff' }}
                prefix={<CloudServerOutlined />}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Statistic
                title="Online & Healthy"
                value={summaryStats.online_count}
                valueStyle={{ color: '#52c41a' }}
                prefix={<CheckCircleOutlined />}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Statistic
                title="Offline / Stale"
                value={summaryStats.offline_count}
                valueStyle={{ color: '#faad14' }}
                prefix={<ExclamationCircleOutlined />}
              />
            </Card>
          </Col>
          <Col span={6}>
            <Card>
              <Statistic
                title="Errors"
                value={summaryStats.error_count}
                valueStyle={{ color: '#ff4d4f' }}
                prefix={<CloseCircleOutlined />}
              />
            </Card>
          </Col>
        </Row>

        {/* Controls */}
        <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4 mb-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <Search
              placeholder="Search workers..."
              allowClear
              className="w-full sm:w-64"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <Select
              placeholder="Filter by status"
              allowClear
              className="w-full sm:w-36"
              value={statusFilter}
              onChange={setStatusFilter}
              options={WorkerStatusHelper.getStatusOptions()}
            />
            <Select
              placeholder="Filter by site"
              allowClear
              className="w-full sm:w-36"
              value={siteFilter}
              onChange={setSiteFilter}
              options={sites.map((site) => ({
                value: site.site_id,
                label: site.name,
              }))}
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
            <div className="flex items-center space-x-2">
              <div
                className={`w-2 h-2 rounded-full ${wsConnected ? 'bg-green-500' : 'bg-red-500'}`}
              ></div>
              <span className="text-sm text-gray-500">
                {wsConnected ? 'Live' : 'Disconnected'}
              </span>
            </div>
            <div className="flex gap-2">
              <Button
                icon={<DeleteOutlined />}
                onClick={handleCleanupStaleWorkers}
                title="Mark stale workers as offline"
              >
                Cleanup Stale
              </Button>
              <Button
                type="primary"
                icon={<ReloadOutlined />}
                loading={loading}
                onClick={loadWorkers}
              >
                Refresh
              </Button>
            </div>
          </div>
        </div>

        {/* Alert for offline workers */}
        {summaryStats.offline_count > 0 && (
          <Alert
            message={`${summaryStats.offline_count} worker(s) are offline or stale`}
            description="These workers haven't sent heartbeat recently and may need attention."
            type="warning"
            showIcon
            closable
            className="mb-4"
          />
        )}

        {/* Workers Table */}
        <Card>
          <Table
            columns={columns}
            dataSource={filteredWorkers}
            rowKey="worker_id"
            loading={loading}
            pagination={{
              total: filteredWorkers.length,
              pageSize: 50,
              showSizeChanger: true,
              showQuickJumper: true,
              showTotal: (total, range) =>
                `${range[0]}-${range[1]} of ${total} workers`,
            }}
            size="middle"
          />
        </Card>

        {/* Worker Details Modal */}
        <Modal
          title={
            <Space>
              <CloudServerOutlined />
              Worker Details
            </Space>
          }
          open={detailsModalVisible}
          onCancel={() => setDetailsModalVisible(false)}
          footer={null}
          width={700}
        >
          {selectedWorker && (
            <div>
              <Descriptions column={2} bordered size="small">
                <Descriptions.Item label="Worker ID" span={2}>
                  <code className="bg-gray-100 px-2 py-1 rounded text-sm">
                    {selectedWorker.worker_id}
                  </code>
                </Descriptions.Item>
                <Descriptions.Item label="Name">
                  {selectedWorker.worker_name}
                </Descriptions.Item>
                <Descriptions.Item label="Version">
                  {selectedWorker.worker_version || 'N/A'}
                </Descriptions.Item>
                <Descriptions.Item label="Hostname">
                  {selectedWorker.hostname}
                </Descriptions.Item>
                <Descriptions.Item label="IP Address">
                  {selectedWorker.ip_address || 'N/A'}
                </Descriptions.Item>
                <Descriptions.Item label="Status">
                  <Badge
                    status={getStatusColor(
                      selectedWorker.status,
                      selectedWorker.is_healthy
                    )}
                    text={
                      <Space size={4}>
                        {getStatusIcon(
                          selectedWorker.status,
                          selectedWorker.is_healthy
                        )}
                        <span>
                          {WorkerStatusHelper.isActive(selectedWorker.status) &&
                          !selectedWorker.is_healthy
                            ? 'Stale'
                            : WorkerStatusHelper.getDisplayLabel(
                                selectedWorker.status
                              )}
                        </span>
                      </Space>
                    }
                  />
                </Descriptions.Item>
                <Descriptions.Item label="Healthy">
                  {selectedWorker.is_healthy ? (
                    <Tag color="success">Yes</Tag>
                  ) : (
                    <Tag color="error">No</Tag>
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Site Assignment">
                  {selectedWorker.site_id
                    ? getSiteName(selectedWorker.site_id)
                    : 'Unassigned'}
                </Descriptions.Item>
                <Descriptions.Item label="Camera Assignment">
                  {selectedWorker.camera_id
                    ? getCameraName(selectedWorker.camera_id)
                    : 'Unassigned'}
                </Descriptions.Item>
                {selectedWorker.capabilities && (
                  <>
                    <Descriptions.Item label="Active Streams">
                      <Space>
                        <Tag
                          color={
                            selectedWorker.capabilities.total_active_streams > 0
                              ? 'success'
                              : 'default'
                          }
                        >
                          {selectedWorker.capabilities.total_active_streams ||
                            0}{' '}
                          cameras streaming
                        </Tag>
                        {selectedWorker.capabilities
                          .streaming_status_updated && (
                          <span className="text-xs text-gray-500">
                            Updated:{' '}
                            {new Date(
                              selectedWorker.capabilities.streaming_status_updated
                            ).toLocaleString()}
                          </span>
                        )}
                      </Space>
                    </Descriptions.Item>
                    <Descriptions.Item label="Streaming Cameras" span={2}>
                      {(selectedWorker.capabilities.active_camera_streams || [])
                        .length > 0 ? (
                        <Space wrap>
                          {(
                            selectedWorker.capabilities.active_camera_streams ||
                            []
                          ).map((cameraId: string) => (
                            <Tag key={cameraId} color="blue">
                              Camera {cameraId}
                            </Tag>
                          ))}
                        </Space>
                      ) : (
                        <span className="text-gray-500">
                          No cameras currently streaming
                        </span>
                      )}
                    </Descriptions.Item>
                  </>
                )}
                <Descriptions.Item label="Faces Processed">
                  {selectedWorker.total_faces_processed.toLocaleString()}
                </Descriptions.Item>
                <Descriptions.Item label="Error Count">
                  <span
                    className={
                      selectedWorker.error_count > 0 ? 'text-red-500' : ''
                    }
                  >
                    {selectedWorker.error_count}
                  </span>
                </Descriptions.Item>
                <Descriptions.Item label="Uptime">
                  {formatUptime(selectedWorker.uptime_minutes)}
                </Descriptions.Item>
                <Descriptions.Item label="Last Heartbeat">
                  {formatDateTime(selectedWorker.last_heartbeat)}
                </Descriptions.Item>
                <Descriptions.Item label="Registered">
                  {formatDateTime(selectedWorker.registration_time)}
                </Descriptions.Item>
                {selectedWorker.last_error && (
                  <Descriptions.Item label="Last Error" span={2}>
                    <div className="bg-red-50 border border-red-200 rounded p-2 text-red-700 text-sm">
                      {selectedWorker.last_error}
                    </div>
                  </Descriptions.Item>
                )}
              </Descriptions>

              {selectedWorker.capabilities && (
                <div className="mt-4">
                  <Title level={5}>Capabilities</Title>
                  <div className="bg-gray-50 border rounded p-3">
                    <pre className="text-sm overflow-auto">
                      {JSON.stringify(selectedWorker.capabilities, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* Worker Log Viewer Modal */}
        <WorkerLogViewer
          visible={logViewerVisible}
          workerId={selectedWorkerForLogs?.worker_id}
          workerName={selectedWorkerForLogs?.worker_name}
          onClose={() => {
            setLogViewerVisible(false);
            setSelectedWorkerForLogs(null);
          }}
        />
      </div>
    </div>
  );
};

export default Workers;
