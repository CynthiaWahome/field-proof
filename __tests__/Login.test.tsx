/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import Login from '@/pages/Login';
import { supabase } from '@/integrations/supabase/client';
import { AuthProvider } from '@/lib/auth';
import { withQueryClient } from './test-providers';

// Mock Supabase
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      // Supabase-shaped responses, not bare vi.fn(). Returning undefined made
      // Login's `const { error } = await ...` throw, so these tests exercised the
      // catch branch while asserting only that the method was called -- they
      // passed for the wrong reason, and would have gone on passing if the
      // success path broke entirely.
      signInWithOAuth: vi.fn(() =>
        Promise.resolve({ data: { provider: 'google', url: null }, error: null }),
      ),
      signInWithPassword: vi.fn(() =>
        Promise.resolve({ data: { user: null, session: null }, error: null }),
      ),
      signUp: vi.fn(() =>
        Promise.resolve({ data: { user: null, session: null }, error: null }),
      ),
      getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ data: [], error: null })),
      })),
    })),
  },
}));

// Mock toast
vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe('Login Component Migration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls supabase.auth.signInWithOAuth when Google button is clicked', async () => {
    render(
      withQueryClient(
      <BrowserRouter>
        <AuthProvider>
          <Login />
        </AuthProvider>
      </BrowserRouter>
      ),
    );

    const googleButton = screen.getByText(/Continue with Google/i);
    fireEvent.click(googleButton);

    await waitFor(() => {
      expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
    });
  });

  it('calls supabase.auth.signInWithPassword when email form is submitted', async () => {
    render(
      withQueryClient(
      <BrowserRouter>
        <AuthProvider>
          <Login />
        </AuthProvider>
      </BrowserRouter>
      ),
    );

    const emailInput = screen.getAllByPlaceholderText(/you@example.com/i)[0];
    const passwordInput = screen.getAllByPlaceholderText(/••••••••/i)[0];
    const submitButton = screen.getAllByRole('button', { name: /Sign In/i })[0];

    const testPassword = 'TEST_PASSWORD_VALIDATION';
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: testPassword } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'test@example.com',
        password: testPassword,
      });
    });
  });
});
