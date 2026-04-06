export const queryKeys = {
  tenants: ['tenants'] as const,
  users: ['users'] as const,
  sites: ['sites'] as const,
  staff: ['staff'] as const,
  customers: ['customers'] as const,
  cameras: (siteId: number | null) => ['cameras', siteId] as const,
  workers: (statusFilter?: string) => ['workers', statusFilter ?? 'all'] as const,
  visits: (selectedSites: string[], dateRange: [string | null, string | null]) =>
    ['visits', selectedSites, dateRange] as const,
  apiKeys: ['apiKeys'] as const,
  dashboard: ['dashboard'] as const,
  reports: (
    granularity: 'hour' | 'day' | 'week' | 'month',
    selectedSites: string[],
    dateRange: [string | null, string | null]
  ) => ['reports', granularity, selectedSites, dateRange] as const,
};
