import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FieldWorkerDashboard from '@/pages/field_worker/FieldWorkerDashboard';
import { supabase } from '@/integrations/supabase/client';
import { withQueryClient } from './test-providers';

// Mock supabase
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { full_name: 'John Doe' }, error: null }),
      gte: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
    rpc: vi.fn(),
  },
}));

// Mock auth
vi.mock('@/lib/auth', () => ({
  useAuth: () => ({
    user: { id: 'user-123' },
  }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

// Mock sync
vi.mock('@/lib/sync', () => ({
  getPendingCount: vi.fn().mockResolvedValue(5),
  getPendingStats: vi.fn().mockResolvedValue({ count: 5, mb: '1.2' }),
  getSyncStatus: vi.fn().mockResolvedValue({ isSyncing: false, lastSynced: null, queued: 0, failed: 0, synced: 0 }),
  onSyncChange: vi.fn(() => () => {}),
}));

// Mock sonner
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('FieldWorkerDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders dashboard with user name and stats', async () => {
    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn().mockResolvedValue({ data: { full_name: 'John Doe' }, error: null }),
        };
      }
      if (table === 'field_worker_projects') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          then: vi.fn((cb) => cb({ data: [], error: null })),
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockResolvedValue({ data: [], error: null }),
      };
    });

    render(
      withQueryClient(
        <MemoryRouter>
          <FieldWorkerDashboard />
        </MemoryRouter>
      )
    );

    await waitFor(() => {
      expect(screen.getByText(/Hello John/i)).toBeInTheDocument();
    });
    
    expect(screen.getByText('Pending Sync')).toBeInTheDocument();
  });

  it('shows empty state when no projects exist', async () => {
    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'field_worker_projects') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          then: vi.fn((cb) => cb({ data: [], error: null })),
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { full_name: 'John' }, error: null }),
        gte: vi.fn().mockResolvedValue({ data: [], error: null }),
      };
    });

    render(
      withQueryClient(
        <MemoryRouter>
          <FieldWorkerDashboard />
        </MemoryRouter>
      )
    );

    await waitFor(() => {
      expect(screen.getAllByText(/No projects yet/i)[0]).toBeInTheDocument();
    });
  });

  it('renders projects list', async () => {
    const mockProjects = [
      { id: 'p1', name: 'Project Alpha', county: 'Nairobi', is_active: true, created_at: new Date().toISOString() },
    ];

    vi.mocked(supabase.from).mockImplementation((table: string) => {
      if (table === 'field_worker_projects') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockReturnThis(),
          then: vi.fn((cb) => cb({ data: mockProjects, error: null })),
        };
      }
      if (table === 'submissions') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn().mockResolvedValue({ data: [], error: null }),
          eq: vi.fn().mockReturnThis(),
          gte: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { full_name: 'John' }, error: null }),
        gte: vi.fn().mockResolvedValue({ data: [], error: null }),
      };
    });

    render(
      withQueryClient(
        <MemoryRouter>
          <FieldWorkerDashboard />
        </MemoryRouter>
      )
    );

    await waitFor(() => {
      expect(screen.getAllByText('Project Alpha')[0]).toBeInTheDocument();
    });
    expect(screen.getByText('Nairobi')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('opens create project form when clicking button', async () => {
    render(
      withQueryClient(
        <MemoryRouter>
          <FieldWorkerDashboard />
        </MemoryRouter>
      )
    );

    const createBtn = screen.getAllByRole('button', { name: /Create New Project/i })[0];
    fireEvent.click(createBtn);

    expect(screen.getByText('New Project')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/e.g. Safaricom/i)).toBeInTheDocument();
  });
});
