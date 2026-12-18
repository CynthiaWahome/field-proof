import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FieldWorkerReport from '@/pages/field_worker/FieldWorkerReport';
import { supabase } from '@/integrations/supabase/client';

type QueryBuilderCallback = (result: { data: unknown; error: unknown }) => void;

interface MockQueryBuilder {
  select: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  gte: ReturnType<typeof vi.fn>;
  lte: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  maybeSingle: ReturnType<typeof vi.fn>;
  then: ReturnType<typeof vi.fn>;
}

// Mock large libraries
vi.mock('jspdf', () => ({
  default: vi.fn().mockImplementation(() => ({
    internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 }, pages: [1] },
    setFont: vi.fn(),
    setFontSize: vi.fn(),
    text: vi.fn(),
    rect: vi.fn(),
    setDrawColor: vi.fn(),
    setLineWidth: vi.fn(),
    addPage: vi.fn(),
    output: vi.fn().mockReturnValue(new Blob()),
  })),
}));

vi.mock('jspdf-autotable', () => ({
  default: vi.fn(),
}));

vi.mock('jszip', () => ({
  default: vi.fn().mockImplementation(() => ({
    folder: vi.fn().mockReturnThis(),
    file: vi.fn(),
    generateAsync: vi.fn().mockResolvedValue(new Blob()),
  })),
}));

// Mock supabase
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

// Mock auth
vi.mock('@/lib/auth', () => ({
  useAuth: () => ({
    user: { id: 'user-123', email: 'test@example.com' },
  }),
}));

// Mock sync
vi.mock('@/lib/sync', () => ({
  onSyncChange: vi.fn(() => () => {}),
}));

// Mock db
vi.mock('@/lib/db', () => ({
  db: {
    submissions: {
      where: vi.fn().mockReturnThis(),
      equals: vi.fn().mockReturnThis(),
      toArray: vi.fn().mockResolvedValue([]),
    },
  },
}));

// Mock report-data
vi.mock('@/lib/report-data', () => ({
  imageUrlToBase64: vi.fn().mockResolvedValue('data:image/png;base64,abc'),
}));

describe('FieldWorkerReport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    vi.mocked(supabase.from).mockImplementation((table: string) => {
      const queryBuilder: MockQueryBuilder = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        lte: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn(),
        // Make it a thenable that resolves immediately
        then: vi.fn()
      };

      if (table === 'profiles') {
        queryBuilder.maybeSingle.mockResolvedValue({ data: { full_name: 'John Doe' }, error: null });
        queryBuilder.then.mockImplementation((cb: QueryBuilderCallback) => 
          Promise.resolve({ data: { full_name: 'John Doe' }, error: null }).then(cb)
        );
      } else if (table === 'field_worker_projects') {
        queryBuilder.then.mockImplementation((cb: QueryBuilderCallback) => 
          Promise.resolve({ data: [{ id: 'p1', name: 'Project X', is_active: true }], error: null }).then(cb)
        );
      } else if (table === 'submissions') {
        queryBuilder.then.mockImplementation((cb: QueryBuilderCallback) => 
          Promise.resolve({ data: [], error: null }).then(cb)
        );
      }

      return queryBuilder;
    });
  });

  it('renders report page', async () => {
    render(
      <MemoryRouter>
        <FieldWorkerReport />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Daily')).toBeInTheDocument();
      expect(screen.getByText('Weekly')).toBeInTheDocument();
    }, { timeout: 5000 });

  });
});
