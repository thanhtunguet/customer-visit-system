import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { vi, describe, it, expect, beforeEach, MockedFunction } from 'vitest';
import { TenantsPage } from '../../pages/Tenants';
import { TenantProvider } from '../../contexts/TenantContext';
import { apiClient } from '../../services/api';
import { mockMessage, mockModal } from '../../test/appMocks';
import { Tenant, UserRole } from '../../types/api';

// Mock the API client
vi.mock('../../services/api', () => ({
  apiClient: {
    getCurrentUser: vi.fn(),
    getTenants: vi.fn(),
    createTenant: vi.fn(),
    deleteTenant: vi.fn(),
    toggleTenantStatus: vi.fn(),
  },
}));

type MockedApiClient = {
  getCurrentUser: MockedFunction<typeof apiClient.getCurrentUser>;
  getTenants: MockedFunction<typeof apiClient.getTenants>;
  createTenant: MockedFunction<typeof apiClient.createTenant>;
  deleteTenant: MockedFunction<typeof apiClient.deleteTenant>;
  toggleTenantStatus: MockedFunction<typeof apiClient.toggleTenantStatus>;
};

const mockedApiClient = apiClient as unknown as MockedApiClient;

const mockTenants: Tenant[] = [
  {
    tenant_id: 'test-tenant-1',
    name: 'Test Tenant 1',
    description: 'Test description',
    is_active: true,
    created_at: '2023-01-01T00:00:00Z',
  },
  {
    tenant_id: 'test-tenant-2',
    name: 'Test Tenant 2',
    is_active: false,
    created_at: '2023-01-02T00:00:00Z',
  },
];

const mockSystemAdminUser = {
  sub: 'admin',
  role: UserRole.SYSTEM_ADMIN,
  tenant_id: 'system',
};

const mockTenantAdminUser = {
  sub: 'tenant_admin',
  role: UserRole.TENANT_ADMIN,
  tenant_id: 'test-tenant-1',
};

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

const renderWithProviders = (component: React.ReactElement) => {
  const queryClient = createTestQueryClient();
  localStorage.setItem('access_token', 'test-token');
  return render(
    <QueryClientProvider client={queryClient}>
      <TenantProvider>
        <BrowserRouter>{component}</BrowserRouter>
      </TenantProvider>
    </QueryClientProvider>
  );
};

describe('TenantManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('System Admin Access', () => {
    beforeEach(() => {
      mockedApiClient.getCurrentUser.mockResolvedValue(mockSystemAdminUser);
      mockedApiClient.getTenants.mockResolvedValue(mockTenants);
    });

    it('should render tenant management page for system admin', async () => {
      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('Tenant Management')).toBeInTheDocument();
      });

      expect(screen.getByText('Create Tenant')).toBeInTheDocument();
      expect(await screen.findByText('test-tenant-1')).toBeInTheDocument();
      expect(await screen.findByText('Test Tenant 1')).toBeInTheDocument();
    });

    it('should open create tenant modal when create button is clicked', async () => {
      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('Create Tenant')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Create Tenant'));

      await waitFor(() => {
        expect(screen.getByText('Create New Tenant')).toBeInTheDocument();
        expect(
          screen.getByPlaceholderText('e.g., acme-corp')
        ).toBeInTheDocument();
      });
    });

    it('should create a new tenant successfully', async () => {
      const newTenant = {
        tenant_id: 'new-tenant',
        name: 'New Tenant',
        description: 'New tenant description',
        is_active: true,
        created_at: '2023-01-03T00:00:00Z',
      };

      mockedApiClient.createTenant.mockResolvedValue(newTenant);

      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('Create Tenant')).toBeInTheDocument();
      });

      // Open modal
      fireEvent.click(screen.getByText('Create Tenant'));

      await waitFor(() => {
        expect(screen.getByText('Create New Tenant')).toBeInTheDocument();
      });

      // Fill form
      fireEvent.change(screen.getByPlaceholderText('e.g., acme-corp'), {
        target: { value: 'new-tenant' },
      });
      fireEvent.change(screen.getByPlaceholderText('e.g., Acme Corporation'), {
        target: { value: 'New Tenant' },
      });
      fireEvent.change(
        screen.getByPlaceholderText(
          'Brief description of the tenant organization...'
        ),
        {
          target: { value: 'New tenant description' },
        }
      );

      // Submit form
      fireEvent.click(screen.getByRole('button', { name: 'Create Tenant' }));

      await waitFor(() => {
        expect(mockedApiClient.createTenant).toHaveBeenCalledWith({
          tenant_id: 'new-tenant',
          name: 'New Tenant',
          description: 'New tenant description',
        });
      });
    });

    it('should edit an existing tenant', async () => {
      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('test-tenant-1')).toBeInTheDocument();
      });

      // Click edit button (first edit icon)
      const editButtons = screen.getAllByTitle('Edit Tenant');
      fireEvent.click(editButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Edit Tenant')).toBeInTheDocument();
        expect(screen.getByDisplayValue('test-tenant-1')).toBeInTheDocument();
        expect(screen.getByDisplayValue('Test Tenant 1')).toBeInTheDocument();
      });
    });

    it('should delete a tenant successfully', async () => {
      mockedApiClient.deleteTenant.mockResolvedValue();

      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('test-tenant-1')).toBeInTheDocument();
      });

      // Click delete button (first delete icon)
      const deleteButtons = screen.getAllByTitle('Delete Tenant');
      fireEvent.click(deleteButtons[0]);

      // Confirm deletion
      await waitFor(() => {
        expect(
          screen.getByText(
            /Are you sure you want to delete tenant "Test Tenant 1"\?/
          )
        ).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: 'Yes, Delete' }));

      await waitFor(() => {
        expect(mockedApiClient.deleteTenant).toHaveBeenCalledWith(
          'test-tenant-1'
        );
      });
    });

    it('should toggle tenant status successfully', async () => {
      const updatedTenant = { ...mockTenants[1], is_active: true };
      mockedApiClient.toggleTenantStatus.mockResolvedValue(updatedTenant);

      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('test-tenant-2')).toBeInTheDocument();
      });

      // Find and click the status switch for inactive tenant (test-tenant-2)
      const switches = screen.getAllByRole('switch');
      const inactiveSwitch = switches.find(
        (s) =>
          !s.getAttribute('aria-checked') ||
          s.getAttribute('aria-checked') === 'false'
      );

      if (inactiveSwitch) {
        fireEvent.click(inactiveSwitch);

        // Confirm the action
        const confirm = vi.mocked(mockModal.confirm).mock.calls[0][0];
        await confirm.onOk();
        expect(mockedApiClient.toggleTenantStatus).toHaveBeenCalledWith(
          'test-tenant-2',
          true
        );
      }
    });

    it('should show confirmation dialog when deactivating tenant', async () => {
      const updatedTenant = { ...mockTenants[0], is_active: false };
      mockedApiClient.toggleTenantStatus.mockResolvedValue(updatedTenant);

      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('test-tenant-1')).toBeInTheDocument();
      });

      // Find and click the status switch for active tenant (test-tenant-1)
      const switches = screen.getAllByRole('switch');
      const activeSwitch = switches.find(
        (s) => s.getAttribute('aria-checked') === 'true'
      );

      if (activeSwitch) {
        fireEvent.click(activeSwitch);

        // Check confirmation dialog content
        const [config] = vi.mocked(mockModal.confirm).mock.calls[0];
        expect(config.title).toBe('Deactivate Tenant');
        expect(config.content).toMatch(
          /disable all operations for this tenant organization/
        );
        await config.onOk();
        expect(mockedApiClient.toggleTenantStatus).toHaveBeenCalledWith(
          'test-tenant-1',
          false
        );
      }
    });
  });

  describe('Non-System Admin Access', () => {
    beforeEach(() => {
      mockedApiClient.getCurrentUser.mockResolvedValue(mockTenantAdminUser);
    });

    it('renders inside the tenant context for tenant administrators', async () => {
      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('Tenant Management')).toBeInTheDocument();
      });

      expect(screen.getByText('Create Tenant')).toBeInTheDocument();
      expect(mockedApiClient.getTenants).toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    beforeEach(() => {
      mockedApiClient.getCurrentUser.mockResolvedValue(mockSystemAdminUser);
    });

    it('should handle fetch tenants error gracefully', async () => {
      mockedApiClient.getTenants.mockRejectedValue(new Error('Network error'));

      renderWithProviders(<TenantsPage />);

      expect(await screen.findByText('Tenant Management')).toBeInTheDocument();
    });

    it('should handle create tenant error gracefully', async () => {
      mockedApiClient.getTenants.mockResolvedValue(mockTenants);
      mockedApiClient.createTenant.mockRejectedValue({
        response: { data: { detail: 'Tenant already exists' } },
      });

      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('Create Tenant')).toBeInTheDocument();
      });

      // Open modal and submit form
      fireEvent.click(screen.getByText('Create Tenant'));

      await waitFor(() => {
        expect(screen.getByText('Create New Tenant')).toBeInTheDocument();
      });

      fireEvent.change(screen.getByPlaceholderText('e.g., acme-corp'), {
        target: { value: 'existing-tenant' },
      });
      fireEvent.change(screen.getByPlaceholderText('e.g., Acme Corporation'), {
        target: { value: 'Existing Tenant' },
      });

      fireEvent.click(screen.getByRole('button', { name: 'Create Tenant' }));

      await waitFor(() => {
        expect(mockMessage.error).toHaveBeenCalledWith('Tenant already exists');
      });
    });

    it('should handle toggle tenant status error gracefully', async () => {
      mockedApiClient.getTenants.mockResolvedValue(mockTenants);
      mockedApiClient.toggleTenantStatus.mockRejectedValue({
        response: { data: { detail: 'Failed to update tenant status' } },
      });

      renderWithProviders(<TenantsPage />);

      await waitFor(() => {
        expect(screen.getByText('test-tenant-1')).toBeInTheDocument();
      });

      // Find and click the status switch
      const switches = screen.getAllByRole('switch');
      if (switches[0]) {
        fireEvent.click(switches[0]);

        // Confirm the action
        const [config] = vi.mocked(mockModal.confirm).mock.calls[0];
        await config.onOk();
        expect(mockMessage.error).toHaveBeenCalledWith(
          'Failed to update tenant status'
        );
      }
    });
  });
});
