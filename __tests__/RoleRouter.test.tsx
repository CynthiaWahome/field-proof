import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import RoleRouter from "@/pages/RoleRouter";

// ---------------------------------------------------------------------------
// Mock useNavigate
// ---------------------------------------------------------------------------
const mockNavigate = vi.fn();
vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// ---------------------------------------------------------------------------
// Hoisted mocks — must be defined before vi.mock() factory runs
// ---------------------------------------------------------------------------
const {
  mockSetSession,
  mockOnAuthStateChange,
  getAuthCallback,
  mockUnsubscribe,
} = vi.hoisted(() => {
  let _cb: ((event: AuthChangeEvent, session: Session | null) => void) | null = null;
  const mockUnsubscribe = vi.fn();
  const mockSetSession = vi.fn().mockResolvedValue({ data: {}, error: null });
  const mockOnAuthStateChange = vi.fn((cb: (event: AuthChangeEvent, session: Session | null) => void) => {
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
      signOut: vi.fn().mockResolvedValue({ error: null }),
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

/** Render RoleRouter */
function renderWithContext() {
  // RoleRouter renders LandingPage, which uses <Link> for the footer's privacy
  // and account-deletion links. A <Link> outside a router throws on a null
  // context, so the router has to be here -- it was only absent before because
  // the footer used raw <a href>, which needs no context.
  return render(
    <MemoryRouter>
      <RoleRouter />
    </MemoryRouter>
  );
}

/** A verified session fixture */
const verifiedSession = () => ({
  user: {
    id: "user-1",
    email: "worker@test.com",
    email_confirmed_at: "2024-01-15T10:00:00.000Z",
  },
});

/** Default no-op auth state */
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
    renderWithContext();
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
    renderWithContext();
    expect(screen.getByText(/loading your account…/i)).toBeInTheDocument();
  });
});

// ===========================================================================
// Suite 2 — Normal routing guards
// ===========================================================================
describe("RoleRouter — normal routing guards", () => {
  it("shows LandingPage when there is no session", async () => {
    mockUseAuth.mockReturnValue(defaultAuth());
    renderWithContext();
    expect(screen.getByText(/Immutable/i)).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("redirects to /check-email when session exists but email is not verified", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: { user: { id: "u1", email_confirmed_at: null } },
      }),
    );
    renderWithContext();
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/check-email", { replace: true });
    });
  });

  it("redirects to /field_worker by default if role is null (verified session)", async () => {
    mockUseAuth.mockReturnValue(
      defaultAuth({
        session: verifiedSession(),
        isVerified: true,
        role: null,
        roleLoading: false,
      }),
    );
    renderWithContext();
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/field_worker", { replace: true });
    });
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
    renderWithContext();
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/dashboard", { replace: true });
    });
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
    renderWithContext();
    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/dashboard", { replace: true });
    });
  });
});

// ===========================================================================
// Suite 3 — Email verification callback
// ===========================================================================
describe("RoleRouter — email verification callback", () => {
  it("navigates to / when setSession returns an error", async () => {
    window.location.hash = "#access_token=bad&refresh_token=bad&type=signup";
    mockSetSession.mockResolvedValueOnce({
      data: null,
      error: { message: "Invalid token" },
    });
    mockUseAuth.mockReturnValue(defaultAuth());

    renderWithContext();

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/");
    });
  });

  it('"Go to Login" button on success screen navigates to /', async () => {
    window.location.hash = "#access_token=tok123&refresh_token=ref456&type=signup";
    mockUseAuth.mockReturnValue(defaultAuth());

    renderWithContext();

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

    expect(mockNavigate).toHaveBeenCalledWith("/");
  });
});
