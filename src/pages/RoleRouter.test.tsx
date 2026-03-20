<<<<<<< HEAD
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { render, screen, act, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RoleRouter from "@/pages/RoleRouter";

// ---------------------------------------------------------------------------
// Hoisted mocks — must be defined before vi.mock() factory runs
// ---------------------------------------------------------------------------
const {
  mockSetSession,
  mockOnAuthStateChange,
  getAuthCallback,
  mockUnsubscribe,
} = vi.hoisted(() => {
  let _cb: ((event: string, session: any) => void) | null = null;
  const mockUnsubscribe = vi.fn();
  const mockSetSession = vi.fn().mockResolvedValue({ data: {}, error: null });
  const mockOnAuthStateChange = vi.fn((cb: any) => {
    _cb = cb;
    return { data: { subscription: { unsubscribe: mockUnsubscribe } } };
  });
  return {
    mockSetSession,
    mockOnAuthStateChange,
    getAuthCallback: () => _cb,
    mockUnsubscribe,
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      setSession: mockSetSession,
      onAuthStateChange: mockOnAuthStateChange,
    },
  },
}));

// ---------------------------------------------------------------------------
// useAuth mock
// ---------------------------------------------------------------------------
const mockUseAuth = vi.fn();
vi.mock("@/lib/auth", () => ({
  useAuth: () => mockUseAuth(),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Render RoleRouter inside a MemoryRouter with stub pages for every target route */
function renderWithRoutes() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<RoleRouter />} />
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/check-email" element={<div>Check Email Page</div>} />
        <Route path="/field_worker" element={<div>FieldWorker Page</div>} />
        <Route path="/dashboard" element={<div>Dashboard Page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

/** A verified session fixture */
const verifiedSession = (role?: string) => ({
  user: {
    id: "user-1",
    email: "worker@test.com",
    email_confirmed_at: "2024-01-15T10:00:00.000Z",
  },
});

/** Default no-op auth state (used most places) */
const defaultAuth = (overrides = {}) => ({
  session: null,
  role: null,
  loading: false,
  roleLoading: false,
  isVerified: false,
  ...overrides,
});

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------
beforeEach(() => {
  vi.clearAllMocks();
  // Always reset the URL hash to a clean state between tests
  window.location.hash = "";
});

afterEach(() => {
  window.location.hash = "";
});

// ===========================================================================
// Suite 1 — Loading state
// ===========================================================================
describe("RoleRouter — loading state", () => {
  it("shows a generic loading spinner while auth is resolving", () => {
    mockUseAuth.mockReturnValue(defaultAuth({ loading: true }));
    renderWithRoutes();
    expect(screen.getByText(/loading…/i)).toBeInTheDocument();
  });

  it("shows 'Loading your account…' spinner while roleLoading is true", () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: null,
        roleLoading: true,
      }),
    );
    renderWithRoutes();
    expect(screen.getByText(/loading your account…/i)).toBeInTheDocument();
  });

  it("does NOT show Account Pending while roleLoading is true", () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: null,
        roleLoading: true,
      }),
    );
    renderWithRoutes();
    expect(screen.queryByText(/account pending/i)).not.toBeInTheDocument();
  });

  it("does NOT show the success screen or redirect while loading", () => {
    mockUseAuth.mockReturnValue(defaultAuth({ loading: true }));
    renderWithRoutes();
    expect(screen.queryByText(/email verified/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/login page/i)).not.toBeInTheDocument();
  });
});

// ===========================================================================
// Suite 2 — Normal routing guards (no verification URL)
// ===========================================================================
describe("RoleRouter — normal routing guards", () => {
  it("redirects to /login when there is no session", async () => {
    mockUseAuth.mockReturnValue(defaultAuth());
    renderWithRoutes();
    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });

  it("redirects to /check-email when session exists but email is not verified", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: { user: { id: "u1", email_confirmed_at: null } },
      }),
    );
    renderWithRoutes();
    expect(await screen.findByText("Check Email Page")).toBeInTheDocument();
  });

  it("redirects field_worker role to /field_worker", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: "field_worker",
        roleLoading: false,
      }),
    );
    renderWithRoutes();
    expect(await screen.findByText("FieldWorker Page")).toBeInTheDocument();
  });

  it("redirects admin role to /dashboard", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: "admin",
        roleLoading: false,
      }),
    );
    renderWithRoutes();
    expect(await screen.findByText("Dashboard Page")).toBeInTheDocument();
  });

  it("redirects supervisor role to /dashboard", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: "supervisor",
        roleLoading: false,
      }),
    );
    renderWithRoutes();
    expect(await screen.findByText("Dashboard Page")).toBeInTheDocument();
  });

  it("redirects manager role to /dashboard", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: "manager",
        roleLoading: false,
      }),
    );
    renderWithRoutes();
    expect(await screen.findByText("Dashboard Page")).toBeInTheDocument();
  });

  it("redirects auditor role to /dashboard", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: "auditor",
        roleLoading: false,
      }),
    );
    renderWithRoutes();
    expect(await screen.findByText("Dashboard Page")).toBeInTheDocument();
  });

  it("shows Account Pending card when session is verified, role is null, and roleLoading is false", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: null,
        roleLoading: false,
      }),
    );
    renderWithRoutes();
    expect(await screen.findByText("Account Pending")).toBeInTheDocument();
    expect(screen.getByText(/no role has been assigned/i)).toBeInTheDocument();
  });

  it("Account Pending card shows a Sign Out button", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: null,
        roleLoading: false,
      }),
    );
    renderWithRoutes();
    expect(
      await screen.findByRole("button", { name: /sign out/i }),
    ).toBeInTheDocument();
  });
});

// ===========================================================================
// Suite 3 — Email verification callback (implicit / hash flow)
// ===========================================================================
describe("RoleRouter — email verification callback (hash flow)", () => {
  it('shows "Verifying your email…" spinner when the URL contains signup tokens', async () => {
    // Set hash BEFORE rendering so the useState() initializer picks it up
    window.location.hash =
      "#access_token=tok123&refresh_token=ref456&type=signup";
    mockUseAuth.mockReturnValue(defaultAuth());

    renderWithRoutes();

    // The spinner is the very first thing rendered (verifying=true).
    // findByText covers any brief async settle.
    expect(
      await screen.findByText(/verifying your email/i),
    ).toBeInTheDocument();
  });

  it("calls supabase.auth.setSession with the tokens from the URL hash", async () => {
    window.location.hash =
      "#access_token=tok123&refresh_token=ref456&type=signup";
    mockUseAuth.mockReturnValue(defaultAuth());

    renderWithRoutes();

    await waitFor(() => {
      expect(mockSetSession).toHaveBeenCalledWith({
        access_token: "tok123",
        refresh_token: "ref456",
      });
    });
  });

  it('shows "Email Verified!" success screen after SIGNED_IN event with confirmed email', async () => {
    window.location.hash =
      "#access_token=tok123&refresh_token=ref456&type=signup";
    mockUseAuth.mockReturnValue(defaultAuth());

    renderWithRoutes();

    // Wait for the onAuthStateChange subscription to be registered
    await waitFor(() => expect(getAuthCallback()).not.toBeNull());

    // Simulate Supabase firing SIGNED_IN once the verification succeeds
    act(() => {
      getAuthCallback()!("SIGNED_IN", {
        user: {
          id: "user-1",
          email: "worker@test.com",
          email_confirmed_at: "2024-01-15T10:00:00.000Z",
        },
      });
    });

    expect(await screen.findByText("Email Verified!")).toBeInTheDocument();
    expect(
      screen.getByText(/your email has been confirmed/i),
    ).toBeInTheDocument();
  });

  it('shows "Go to Login" button on the success screen', async () => {
    window.location.hash =
      "#access_token=tok123&refresh_token=ref456&type=signup";
    mockUseAuth.mockReturnValue(defaultAuth());

    renderWithRoutes();

    await waitFor(() => expect(getAuthCallback()).not.toBeNull());

    act(() => {
      getAuthCallback()!("SIGNED_IN", {
        user: {
          id: "user-1",
          email: "worker@test.com",
          email_confirmed_at: "2024-01-15T10:00:00.000Z",
        },
      });
    });

    expect(
      await screen.findByRole("button", { name: /go to login/i }),
    ).toBeInTheDocument();
  });

  it('"Go to Login" button navigates to /login', async () => {
    window.location.hash =
      "#access_token=tok123&refresh_token=ref456&type=signup";
    mockUseAuth.mockReturnValue(defaultAuth());

    renderWithRoutes();

    await waitFor(() => expect(getAuthCallback()).not.toBeNull());

    act(() => {
      getAuthCallback()!("SIGNED_IN", {
        user: {
          id: "user-1",
          email: "worker@test.com",
          email_confirmed_at: "2024-01-15T10:00:00.000Z",
        },
      });
    });

    const button = await screen.findByRole("button", { name: /go to login/i });
    await userEvent.click(button);

    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });

  it("navigates to /login when setSession returns an error", async () => {
    window.location.hash = "#access_token=bad&refresh_token=bad&type=signup";
    mockSetSession.mockResolvedValueOnce({
      data: null,
      error: { message: "Invalid token" },
    });
    mockUseAuth.mockReturnValue(defaultAuth());

    renderWithRoutes();

    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });

  it("does NOT call setSession when there are no hash tokens", () => {
    window.location.hash = "";
    mockUseAuth.mockReturnValue(defaultAuth({ session: null }));

    renderWithRoutes();

    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it("does NOT enter verification flow for non-signup type hash", () => {
    // A password recovery link has type=recovery, not type=signup
    window.location.hash = "#access_token=tok&refresh_token=ref&type=recovery";
    mockUseAuth.mockReturnValue(defaultAuth());

    renderWithRoutes();

    // Should NOT show "Verifying…" — should just redirect to /login (no session)
    expect(screen.queryByText(/verifying your email/i)).not.toBeInTheDocument();
  });
});

// ===========================================================================
// Suite 4 — Verification callback: fallback via auth context (Effect 3)
// ===========================================================================
describe("RoleRouter — verification fallback via auth context", () => {
  it("shows success screen if auth context already has a verified session when loading resolves", async () => {
    // Simulate Supabase having resolved the session before Effect 2 listener attaches
    window.location.hash =
      "#access_token=tok123&refresh_token=ref456&type=signup";

    mockUseAuth.mockReturnValue(
      defaultAuth({
        loading: false,
        session: {
          user: {
            id: "user-1",
            email: "worker@test.com",
            email_confirmed_at: "2024-01-15T10:00:00.000Z",
          },
        },
        isVerified: true,
      }),
    );

    renderWithRoutes();

    // Effect 3 catches session.user.email_confirmed_at and shows success
    expect(await screen.findByText("Email Verified!")).toBeInTheDocument();
  });

  it("navigates to /login when setSession fails (expired/invalid tokens)", async () => {
    window.location.hash =
      "#access_token=expired&refresh_token=expired&type=signup";
    mockSetSession.mockResolvedValueOnce({
      data: null,
      error: { message: "Expired" },
    });
    mockUseAuth.mockReturnValue(defaultAuth({ loading: false, session: null }));

    renderWithRoutes();

    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });
});

// ===========================================================================
// Suite 5 — Success screen does not appear for regular sign-ins
// ===========================================================================
describe("RoleRouter — no false positives on regular sign-in", () => {
  it("does NOT show the success screen for a regular verified user login (no hash)", async () => {
    window.location.hash = "";
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: "field_worker",
      }),
    );

    renderWithRoutes();

    // Should redirect straight to field_worker, not show verification screen
    expect(await screen.findByText("FieldWorker Page")).toBeInTheDocument();
    expect(screen.queryByText(/email verified/i)).not.toBeInTheDocument();
  });

  it("does not call setSession on a regular page load", async () => {
    window.location.hash = "";
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: "admin",
      }),
    );

    renderWithRoutes();

    await screen.findByText("Dashboard Page");
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it("unsubscribes the onAuthStateChange listener on unmount", async () => {
    window.location.hash = "#access_token=tok&refresh_token=ref&type=signup";
    mockUseAuth.mockReturnValue(defaultAuth());

    const { unmount } = renderWithRoutes();
    unmount();

    expect(mockUnsubscribe).toHaveBeenCalled();
=======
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
>>>>>>> origin/dev
  });
});
