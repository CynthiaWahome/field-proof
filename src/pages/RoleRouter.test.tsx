import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import RoleRouter from '@/pages/RoleRouter';

const mockUseAuth = vi.fn();

vi.mock('@/lib/auth', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('RoleRouter', () => {
  const renderWithRoutes = () =>
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<RoleRouter />} />
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/field_worker" element={<div>FieldWorker Page</div>} />
          <Route path="/dashboard" element={<div>Dashboard Page</div>} />
        </Routes>
      </MemoryRouter>
    );

  it('shows loader while auth is loading', () => {
    mockUseAuth.mockReturnValue({ loading: true, session: null, role: null });
    renderWithRoutes();
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('redirects to login when no session exists', async () => {
    mockUseAuth.mockReturnValue({ loading: false, session: null, role: null });
    renderWithRoutes();
    expect(await screen.findByText('Login Page')).toBeInTheDocument();
  });

  it('redirects field_workers to field_worker workspace', async () => {
    mockUseAuth.mockReturnValue({ loading: false, session: { user: { id: 'u1' } }, role: 'field_worker' });
    renderWithRoutes();
    expect(await screen.findByText('FieldWorker Page')).toBeInTheDocument();
  });

  it('redirects office roles to dashboard', async () => {
    mockUseAuth.mockReturnValue({ loading: false, session: { user: { id: 'u1' } }, role: 'admin' });
    renderWithRoutes();
    expect(await screen.findByText('Dashboard Page')).toBeInTheDocument();
  });

  it('defaults users with no role to field_worker workspace for MVP', async () => {
    mockUseAuth.mockReturnValue({ loading: false, session: { user: { id: 'u1' } }, role: null });
    renderWithRoutes();
    expect(await screen.findByText('FieldWorker Page')).toBeInTheDocument();
  });
});
