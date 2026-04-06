import React, { useCallback, ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../services/api';
import { TenantContext, TenantContextValue } from './TenantContextInternal';
import { queryKeys } from '../query/keys';

interface TenantProviderProps {
  children: ReactNode;
}

export const TenantProvider: React.FC<TenantProviderProps> = ({ children }) => {
  const queryClient = useQueryClient();

  const {
    data: tenants = [],
    isLoading: loading,
    refetch,
  } = useQuery({
    queryKey: queryKeys.tenants,
    queryFn: () => apiClient.getTenants(),
    enabled: !!localStorage.getItem('access_token'),
  });

  const loadTenants = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const refreshTenants = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.tenants });
  }, [queryClient]);

  const value: TenantContextValue = {
    tenants,
    loading,
    loadTenants,
    refreshTenants,
  };

  return (
    <TenantContext.Provider value={value}>{children}</TenantContext.Provider>
  );
};
