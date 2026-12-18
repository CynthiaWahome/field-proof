import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "@/lib/auth";
import Login from "@/pages/Login";
import { withQueryClient } from './test-providers';
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

// ---------------------------------------------------------------------------
// Supabase mock — hoisted so the factory can reference the control handles
// ---------------------------------------------------------------------------
const {
  mockGetSession,
  mockOnAuthStateChange,
  fireAuthEvent,
  mockFromSelect,
  mockSignUp,
} = vi.hoisted(() => {
  let _authCb: ((event: AuthChangeEvent, session: Session | null) => void) | null = null;

  const mockGetSession = vi.fn().mockResolvedValue({
    data: { session: null },
    error: null,
  });

  const mockOnAuthStateChange = vi.fn((cb: (event: AuthChangeEvent, session: Session | null) => void) => {
    _authCb = cb;
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });

  const fireAuthEvent = (event: AuthChangeEvent, session: Session | null) => {
    if (_authCb) _authCb(event, session);
  };

  // Default role query: returns field_worker
  const mockFromSelect = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({
        data: [{ role: "field_worker" }],
        error: null,
      }),
    }),
  });

  const mockSignUp = vi
    .fn()
    .mockResolvedValue({ data: { user: null }, error: null });

  return {
    mockGetSession,
    mockOnAuthStateChange,
    fireAuthEvent,
    mockFromSelect,
    mockSignUp,
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: mockGetSession,
      onAuthStateChange: mockOnAuthStateChange,
      signUp: mockSignUp,
      signInWithOAuth: vi.fn(),
    },
    from: mockFromSelect,
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A session where the email is confirmed */
const confirmedSession = (overrides: Partial<{ id: string; email: string; email_confirmed_at: string | null }> = {}) => ({
  user: {
    id: "user-abc",
    email: "worker@test.com",
    email_confirmed_at: "2024-03-01T08:00:00.000Z",
    ...overrides,
  },
});

/** A session where the email has NOT been confirmed yet */
const unconfirmedSession = (overrides: Partial<{ id: string; email: string; email_confirmed_at: string | null }> = {}) => ({
  user: {
    id: "user-abc",
    email: "worker@test.com",
    email_confirmed_at: null,
    ...overrides,
  },
});

/** Render a component that exposes auth context values via data-testid */
function AuthInspector() {
  const { session, isVerified, role, loading, roleLoading } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(loading)}</span>
      <span data-testid="roleLoading">{String(roleLoading)}</span>
      <span data-testid="isVerified">{String(isVerified)}</span>
      <span data-testid="role">{role ?? "null"}</span>
      <span data-testid="hasSession">{String(!!session)}</span>
    </div>
  );
}

function renderWithAuth() {
  return render(
    withQueryClient(
      <AuthProvider>
        <AuthInspector />
      </AuthProvider>,
    ),
  );
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------
beforeEach(() => {
  vi.clearAllMocks();
});

// ===========================================================================
// Suite 1 — isVerified computation
//
// THE CORE BUG FIX: isVerified must be derived from email_confirmed_at,
// NOT from the non-existent email_verified field (which always returns undefined).
// ===========================================================================
describe("AuthProvider — isVerified computation", () => {
  it("isVerified=true when session.user.email_confirmed_at is a timestamp", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: confirmedSession() },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("isVerified").textContent).toBe("true");
    });
  });

  it("isVerified=false when session.user.email_confirmed_at is null", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: unconfirmedSession() },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(screen.getByTestId("isVerified").textContent).toBe("false");
  });

  it("isVerified=false when there is no session at all", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(screen.getByTestId("isVerified").textContent).toBe("false");
  });

  it("isVerified would be false if the old email_verified field were used (regression guard)", async () => {
    // email_verified does not exist on the Supabase User type.
    // If code accidentally used it, this object would return undefined -> false
    // even though email_confirmed_at IS set.  isVerified must be true here.
    mockGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: {
            id: "u1",
            email: "x@test.com",
            email_confirmed_at: "2024-01-01T00:00:00.000Z",
            // email_verified intentionally absent — the field does not exist
          },
        },
      },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("isVerified").textContent).toBe("true");
    });
  });
});

// ===========================================================================
// Suite 2 — isVerified via onAuthStateChange (reactive updates)
// ===========================================================================
describe("AuthProvider — isVerified via onAuthStateChange", () => {
  it("updates isVerified=true when SIGNED_IN fires with a confirmed session", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    // Initially not verified
    expect(screen.getByTestId("isVerified").textContent).toBe("false");

    // Supabase fires SIGNED_IN after email verification link is clicked
    act(() => {
      fireAuthEvent("SIGNED_IN", confirmedSession());
    });

    await waitFor(() => {
      expect(screen.getByTestId("isVerified").textContent).toBe("true");
    });
  });

  it("updates isVerified=false when SIGNED_OUT fires", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: confirmedSession() },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("isVerified").textContent).toBe("true");
    });

    act(() => {
      fireAuthEvent("SIGNED_OUT", null);
    });

    await waitFor(() => {
      expect(screen.getByTestId("isVerified").textContent).toBe("false");
    });
  });

  it("keeps isVerified=false when SIGNED_IN fires with an unconfirmed session", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    act(() => {
      fireAuthEvent("SIGNED_IN", unconfirmedSession());
    });

    await waitFor(() => {
      expect(screen.getByTestId("isVerified").textContent).toBe("false");
    });
  });
});

// ===========================================================================
// Suite 3 — Role fetching
// ===========================================================================
describe("AuthProvider — role fetching", () => {
  it("fetches and exposes the user role when the session is verified", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: confirmedSession() },
      error: null,
    });

    mockFromSelect.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({
          data: [{ role: "field_worker" }],
          error: null,
        }),
      }),
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("role").textContent).toBe("field_worker");
    });
  });

  it("exposes the highest-priority role when a user has multiple roles", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: confirmedSession() },
      error: null,
    });

    // User has both field_worker and admin — admin should win
    mockFromSelect.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({
          data: [{ role: "field_worker" }, { role: "admin" }],
          error: null,
        }),
      }),
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("role").textContent).toBe("admin");
    });
  });

  it("keeps role=null when the session is present but email is NOT confirmed", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: unconfirmedSession() },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(screen.getByTestId("role").textContent).toBe("null");
  });

  it("keeps role=null when there is no session", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(screen.getByTestId("role").textContent).toBe("null");
  });

  it("gracefully handles a DB error on role fetch — leaves role as null", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: confirmedSession() },
      error: null,
    });

    mockFromSelect.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({
          data: null,
          error: { message: "permission denied" },
        }),
      }),
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(screen.getByTestId("role").textContent).toBe("null");
  });
});

// ===========================================================================
// Suite 3b — roleLoading flag
// Ensures consumers can distinguish "role fetch in-flight" from
// "role genuinely not assigned" so they never flash "Account Pending"
// while fetchRole is still running.
// ===========================================================================
describe("AuthProvider — roleLoading flag", () => {
  it("roleLoading starts false before any session is loaded", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(screen.getByTestId("roleLoading").textContent).toBe("false");
  });

  it("roleLoading=true while fetchRole is in-flight, then false when it resolves", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: confirmedSession() },
      error: null,
    });

    // Delay the role query so we can observe the in-flight state
    let resolveRole!: (v: { data: { role: string }[]; error: null }) => void;
    const rolePromise = new Promise((res) => {
      resolveRole = res;
    });

    mockFromSelect.mockReturnValueOnce({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue(rolePromise),
      }),
    });

    renderWithAuth();

    // While fetch is in-flight, roleLoading should be true
    await waitFor(() => {
      expect(screen.getByTestId("roleLoading").textContent).toBe("true");
    });

    // Resolve the query
    act(() => {
      resolveRole({ data: [{ role: "field_worker" }], error: null });
    });

    // After resolution, roleLoading should be false and role set
    await waitFor(() => {
      expect(screen.getByTestId("roleLoading").textContent).toBe("false");
    });
    expect(screen.getByTestId("role").textContent).toBe("field_worker");
  });

  it("roleLoading=false (not true) when session is unverified — fetchRole is never called", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: unconfirmedSession() },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(screen.getByTestId("roleLoading").textContent).toBe("false");
    expect(screen.getByTestId("role").textContent).toBe("null");
  });

  it("roleLoading resets to false after signOut", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: { session: confirmedSession() },
      error: null,
    });

    renderWithAuth();

    await waitFor(() => {
      expect(screen.getByTestId("roleLoading").textContent).toBe("false");
    });

    act(() => {
      fireAuthEvent("SIGNED_OUT", null);
    });

    await waitFor(() => {
      expect(screen.getByTestId("roleLoading").textContent).toBe("false");
    });
    expect(screen.getByTestId("role").textContent).toBe("null");
  });
});

// ===========================================================================
// Suite 4 — Sign-up → check-email redirect flow
// ===========================================================================
describe("Sign-up flow — redirects to /check-email after signUp()", () => {
  it("navigates to /check-email?email=... after a successful signUp call", async () => {
    mockGetSession.mockResolvedValue({
      data: { session: null },
      error: null,
    });

    mockSignUp.mockResolvedValueOnce({ data: { user: null }, error: null });

    render(
      withQueryClient(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route
            path="/login"
            element={
              <AuthProvider>
                <Login />
              </AuthProvider>
            }
          />
          <Route
            path="/check-email"
            element={<div data-testid="check-email-page">Check Email Page</div>}
          />
        </Routes>
      </MemoryRouter>,
      ),
    );

    // Switch to sign-up mode
    await userEvent.click(
      screen.getByRole("button", { name: /don't have an account/i }),
    );

    // Fill in the sign-up form
    await userEvent.type(
      screen.getByPlaceholderText(/john kamau/i),
      "Test Worker",
    );
    await userEvent.type(
      screen.getByPlaceholderText(/you@example\.com/i),
      "newuser@test.com",
    );
    await userEvent.type(
      screen.getAllByPlaceholderText(/••••••••/i)[0],
      "SecurePass123!",
    );

    await userEvent.click(
      screen.getByRole("button", { name: /create free account/i }),
    );

    await waitFor(() => {
      expect(screen.getByTestId("check-email-page")).toBeInTheDocument();
    });
  });
});

// ===========================================================================
// Suite 5 — Loading timeout safety net
// ===========================================================================
describe("AuthProvider — loading timeout", () => {
  it("resolves loading=false within 5 s even if getSession hangs", async () => {
    vi.useFakeTimers();

    // getSession never resolves
    mockGetSession.mockReturnValueOnce(new Promise(() => {}));

    renderWithAuth();

    expect(screen.getByTestId("loading").textContent).toBe("true");

    // Fast-forward past the 5-second safety-net timeout in auth.tsx
    await vi.runAllTimersAsync();

    expect(screen.getByTestId("loading").textContent).toBe("false");

    vi.useRealTimers();
  });
});
