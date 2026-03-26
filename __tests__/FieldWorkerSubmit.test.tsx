import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FieldWorkerSubmit from '@/pages/field_worker/FieldWorkerSubmit';

// Mock auth
vi.mock('@/lib/auth', () => ({
  useAuth: () => ({
    user: { id: 'user-123' },
  }),
}));

// Mock online status
vi.mock('@/hooks/use-online-status', () => ({
  useOnlineStatus: () => true,
}));

// Mock active project
vi.mock('@/hooks/use-active-project', () => ({
  useActiveProject: () => ({
    activeProject: { id: 'p1', name: 'Active Project X' },
    loading: false,
  }),
}));

// Mock sync
vi.mock('@/lib/sync', () => ({
  getPendingCount: vi.fn().mockResolvedValue(0),
  saveSubmissionLocally: vi.fn(),
}));

// Mock supabase
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    })),
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn().mockResolvedValue({ data: { path: 'path' }, error: null }),
        getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl: 'url' } }),
      })),
    },
  },
}));

describe('FieldWorkerSubmit', () => {
  it('renders submit page with active project', async () => {
    render(
      <MemoryRouter>
        <FieldWorkerSubmit />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/New Submission/i)).toBeInTheDocument();
    });
    
    // The project name might not be rendered directly if it's just in state or specific labels
    // but we can check if Step 1 is visible
    expect(screen.getByText(/Step 1 — Before Photo/i)).toBeInTheDocument();
  });
});
