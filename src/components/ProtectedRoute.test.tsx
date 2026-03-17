import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import ProtectedRoute from '@/components/ProtectedRoute';

const mockUseAuth = vi.fn();

vi.mock('@/lib/auth', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('ProtectedRoute', () => {
  const renderProtected = (allowedRoles?: Array<'field_worker' | 'admin' | 'supervisor' | 'manager' | 'auditor'>) =>
    render(
      <MemoryRouter initialEntries={['/secure']}>
        <Routes>
          <Route
            path="/secure"
            element={
              <ProtectedRoute allowedRoles={allowedRoles as any}>
                <div>Secure Content</div>
              </ProtectedRoute>
            }
          />
          <Route path="/" element={<div>Home Page</div>} />
          <Route path="/login" element={<div>Login Page</div>} />
        </Routes>
      </MemoryRouter>
    );

  it('shows loader while auth is loading', () => {
    mockUseAuth.mockReturnValue({ loading: true, session: null, role: null });
    renderProtected(['admin']);
    expect(document.querySelector('.animate-pulse')).toBeInTheDocument();
  });

  it('redirects to login when unauthenticated', async () => {
    mockUseAuth.mockReturnValue({ loading: false, session: null, role: null });
    renderProtected(['admin']);
    expect(await screen.findByText('Login Page')).toBeInTheDocument();
  });

  it('redirects to home when role is not allowed', async () => {
    mockUseAuth.mockReturnValue({ loading: false, session: { user: { id: 'u1' } }, role: 'field_worker' });
    renderProtected(['admin']);
    expect(await screen.findByText('Home Page')).toBeInTheDocument();
  });

  it('renders child content when role is allowed', async () => {
    mockUseAuth.mockReturnValue({ loading: false, session: { user: { id: 'u1' } }, role: 'admin' });
    renderProtected(['admin']);
    expect(await screen.findByText('Secure Content')).toBeInTheDocument();
  });
});
