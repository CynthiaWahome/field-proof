import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FieldWorkerProjects from '@/pages/field_worker/FieldWorkerProjects';
import { useFieldWorkerProjects } from '@/hooks/use-field_worker-projects';

// Mock hook
vi.mock('@/hooks/use-field_worker-projects', () => ({
  useFieldWorkerProjects: vi.fn(),
  MAX_PROJECTS: 3,
  emptyForm: {
    name: '',
    county: '',
    subcounty: '',
    ward: '',
    siteName: '',
    supervisorName: '',
    managerName: '',
  },
}));

// Mock sonner
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('FieldWorkerProjects', () => {
  const mockLoadProjects = vi.fn();
  const mockSaveProject = vi.fn();
  const mockDeleteProject = vi.fn();
  const mockToggleActive = vi.fn();
  const mockSetFormErrors = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useFieldWorkerProjects).mockReturnValue({
      projects: [],
      loading: false,
      saving: false,
      deleting: false,
      formErrors: {},
      setFormErrors: mockSetFormErrors,
      loadProjects: mockLoadProjects,
      saveProject: mockSaveProject,
      deleteProject: mockDeleteProject,
      toggleActive: mockToggleActive,
    });
  });

  it('renders projects list and handles empty state', async () => {
    render(
      <MemoryRouter>
        <FieldWorkerProjects />
      </MemoryRouter>
    );

    expect(screen.getByText(/No projects yet/i)).toBeInTheDocument();
    expect(mockLoadProjects).toHaveBeenCalled();
  });

  it('renders projects when available', async () => {
    vi.mocked(useFieldWorkerProjects).mockReturnValue({
      projects: [
        { id: 'p1', name: 'Project X', county: 'Nairobi', is_active: true, created_at: new Date().toISOString() }
      ],
      loading: false,
      formErrors: {},
      loadProjects: mockLoadProjects,
      toggleActive: mockToggleActive,
    });

    render(
      <MemoryRouter>
        <FieldWorkerProjects />
      </MemoryRouter>
    );

    expect(screen.getByText('Project X')).toBeInTheDocument();
    expect(screen.getByText('In Use')).toBeInTheDocument();
  });

  it('handles project toggle', async () => {
     const project = { id: 'p1', name: 'Project X', county: 'Nairobi', is_active: true, created_at: new Date().toISOString() };
    vi.mocked(useFieldWorkerProjects).mockReturnValue({
      projects: [project],
      loading: false,
      formErrors: {},
      loadProjects: mockLoadProjects,
      toggleActive: mockToggleActive,
    });

    render(
      <MemoryRouter>
        <FieldWorkerProjects />
      </MemoryRouter>
    );

    const pauseBtn = screen.getByRole('button', { name: /Pause/i });
    fireEvent.click(pauseBtn);

    expect(mockToggleActive).toHaveBeenCalledWith(project);
  });

  it('opens create project form', async () => {
    render(
      <MemoryRouter>
        <FieldWorkerProjects />
      </MemoryRouter>
    );

    // Use getAllByRole because there might be multiple "New" or "Create New Project" buttons
    const newBtn = screen.getAllByRole('button', { name: /New/i })[0];
    fireEvent.click(newBtn);

    expect(screen.getByText('New Project')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/e.g. Safaricom/i)).toBeInTheDocument();
  });
});
