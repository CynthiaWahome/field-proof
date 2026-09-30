import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFieldWorkerProjects } from '../src/hooks/use-field_worker-projects';
import { supabase } from '../src/integrations/supabase/client';
import { toast } from 'sonner';
import { QueryWrapper } from './test-providers';

// Mock Supabase and Sonner
vi.mock('../src/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          order: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ error: null })),
      })),
    })),
    rpc: vi.fn(() => Promise.resolve({ error: null })),
  },
}));

vi.mock('../src/lib/auth', () => ({
  useAuth: () => ({ user: { id: 'test-user-id' } }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('Project Activation Race Condition Fix', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should use the atomic activate_project RPC when toggling a project to active', async () => {
    const { result } = renderHook(() => useFieldWorkerProjects(), { wrapper: QueryWrapper });

    const mockProject = {
      id: 'proj-123',
      name: 'Test Project',
      is_active: false,
    };

    // Trigger the toggle
    await act(async () => {
      await result.current.toggleActive(mockProject as any);
    });

    // VERIFY: The RPC was called (Atomic Fix)
    expect(supabase.rpc).toHaveBeenCalledWith('activate_project', {
      _project_id: 'proj-123',
    });

    // We still expect 'from' to be called once by loadProjects() to refresh the list
    expect(supabase.from).toHaveBeenCalledWith('field_worker_projects');
    
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('is now active'));
  });

  it('should handle deactivation (pausing) using a standard update', async () => {
    const { result } = renderHook(() => useFieldWorkerProjects(), { wrapper: QueryWrapper });

    const mockActiveProject = {
      id: 'proj-123',
      name: 'Active Project',
      is_active: true,
    };

    await act(async () => {
      await result.current.toggleActive(mockActiveProject as any);
    });

    // VERIFY: Standard update is used for simple pausing
    expect(supabase.from).toHaveBeenCalledWith('field_worker_projects');
    expect(supabase.rpc).not.toHaveBeenCalledWith('activate_project', expect.anything());
    
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('paused'));
  });
});
