export const queryKeys = {
  tenants: ['tenants'] as const,
  tenantById: (tenantId: string) => ['tenants', tenantId] as const,
  users: ['users'] as const,
  userById: (userId: string) => ['users', userId] as const,
  sites: ['sites'] as const,
  staff: ['staff'] as const,
  staffById: (staffId: number | string) => ['staff', staffId] as const,
  staffWithFaces: (staffId: number | string) =>
    ['staff', staffId, 'faces'] as const,
  customers: ['customers'] as const,
  customerById: (customerId: number) => ['customers', customerId] as const,
  customerGalleryStats: (customerId: number) =>
    ['customers', customerId, 'galleryStats'] as const,
  webcams: (siteId: number | null) => ['webcams', siteId] as const,
  cameras: (siteId: number | null) => ['cameras', siteId] as const,
  cameraById: (siteId: number | null, cameraId: number) =>
    ['cameras', siteId, cameraId] as const,
  workers: (statusFilter?: string) =>
    ['workers', statusFilter ?? 'all'] as const,
  visits: (
    selectedSites: string[],
    dateRange: [string | null, string | null]
  ) => ['visits', selectedSites, dateRange] as const,
  apiKeys: ['apiKeys'] as const,
  dashboard: ['dashboard'] as const,
  reports: (
    granularity: 'hour' | 'day' | 'week' | 'month',
    selectedSites: string[],
    dateRange: [string | null, string | null]
  ) => ['reports', granularity, selectedSites, dateRange] as const,
};
