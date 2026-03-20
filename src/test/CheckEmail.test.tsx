import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import CheckEmail from "@/pages/CheckEmail";

// ---------------------------------------------------------------------------
// Supabase mock — fns must be hoisted so the vi.mock factory can reference
// them without hitting a temporal dead zone error.
// ---------------------------------------------------------------------------
const { mockResend, mockGetSession } = vi.hoisted(() => ({
  mockResend: vi.fn(),
  mockGetSession: vi.fn().mockResolvedValue({
    data: { session: null },
    error: null,
  }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      resend: mockResend,
      getSession: mockGetSession,
    },
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderCheckEmail(search = "") {
  return render(
    <MemoryRouter initialEntries={[`/check-email${search}`]}>
      <Routes>
        <Route path="/check-email" element={<CheckEmail />} />
        <Route path="/login" element={<div>Login Page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------
beforeEach(() => {
  vi.clearAllMocks();
  // Restore the default "no session" response after each test clears the mock
  mockGetSession.mockResolvedValue({
    data: { session: null },
    error: null,
  });
});

// ===========================================================================
// Suite 1 — Rendering with and without the email query param
// ===========================================================================
describe("CheckEmail — rendering", () => {
  it("renders the main heading", () => {
    renderCheckEmail();
    expect(
      screen.getByRole("heading", { name: /check your email/i }),
    ).toBeInTheDocument();
  });

  it("shows the email address when ?email= is in the URL", () => {
    renderCheckEmail("?email=worker%40test.com");
    expect(screen.getByText(/worker@test\.com/i)).toBeInTheDocument();
  });

  it("does NOT show an email address when the query param is absent", () => {
    renderCheckEmail();
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
  });

  it("shows the resend button when ?email= is present", () => {
    renderCheckEmail("?email=worker%40test.com");
    expect(
      screen.getByRole("button", { name: /resend verification email/i }),
    ).toBeInTheDocument();
  });

  it("hides the resend button when no email is in the URL", () => {
    renderCheckEmail();
    expect(
      screen.queryByRole("button", { name: /resend verification email/i }),
    ).not.toBeInTheDocument();
  });

  it("always shows the Back to login button", () => {
    renderCheckEmail();
    expect(
      screen.getByRole("button", { name: /back to login/i }),
    ).toBeInTheDocument();
  });

  it("renders the spam-folder hint text", () => {
    renderCheckEmail();
    expect(screen.getByText(/check your spam folder/i)).toBeInTheDocument();
  });
});

// ===========================================================================
// Suite 2 — Resend flow
// ===========================================================================
describe("CheckEmail — resend verification email", () => {
  it("calls supabase.auth.resend with the correct email and type", async () => {
    mockResend.mockResolvedValueOnce({ error: null });
    renderCheckEmail("?email=worker%40test.com");

    await userEvent.click(
      screen.getByRole("button", { name: /resend verification email/i }),
    );

    await waitFor(() => {
      expect(mockResend).toHaveBeenCalledWith({
        type: "signup",
        email: "worker@test.com",
      });
    });
  });

  it('shows "Email sent!" confirmation after a successful resend', async () => {
    mockResend.mockResolvedValueOnce({ error: null });
    renderCheckEmail("?email=worker%40test.com");

    await userEvent.click(
      screen.getByRole("button", { name: /resend verification email/i }),
    );

    expect(await screen.findByText(/email sent!/i)).toBeInTheDocument();
  });

  it("shows a loading state on the button while the resend is in-flight", async () => {
    // Never resolves during this test — button should stay in loading state
    mockResend.mockReturnValueOnce(new Promise(() => {}));
    renderCheckEmail("?email=worker%40test.com");

    await userEvent.click(
      screen.getByRole("button", { name: /resend verification email/i }),
    );

    expect(await screen.findByText(/sending/i)).toBeInTheDocument();
  });

  it("disables the resend button while sending", async () => {
    mockResend.mockReturnValueOnce(new Promise(() => {}));
    renderCheckEmail("?email=worker%40test.com");

    const button = screen.getByRole("button", {
      name: /resend verification email/i,
    });
    await userEvent.click(button);

    expect(
      await screen.findByRole("button", { name: /sending/i }),
    ).toBeDisabled();
  });

  it("shows an alert when the resend call returns an error", async () => {
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    mockResend.mockResolvedValueOnce({
      error: { message: "Rate limit exceeded" },
    });
    renderCheckEmail("?email=worker%40test.com");

    await userEvent.click(
      screen.getByRole("button", { name: /resend verification email/i }),
    );

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith("Rate limit exceeded");
    });

    alertSpy.mockRestore();
  });

  it("does not call resend when the email param is empty", async () => {
    renderCheckEmail();
    // No resend button rendered, so this just confirms no spurious call
    expect(mockResend).not.toHaveBeenCalled();
  });
});

// ===========================================================================
// Suite 3 — Navigation
// ===========================================================================
describe("CheckEmail — navigation", () => {
  it("navigates to /login when Back to login is clicked", async () => {
    renderCheckEmail("?email=worker%40test.com");

    await userEvent.click(
      screen.getByRole("button", { name: /back to login/i }),
    );

    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });

  it("navigates to /login from the Back button even without an email param", async () => {
    renderCheckEmail();

    await userEvent.click(
      screen.getByRole("button", { name: /back to login/i }),
    );

    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });
});

// ===========================================================================
// Suite 4 — Already-verified session detection
// ===========================================================================
describe("CheckEmail — already verified session", () => {
  it("shows the Email Verified card when the session is already confirmed", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: {
            id: "u1",
            email_confirmed_at: "2024-01-15T10:00:00.000Z",
          },
        },
      },
      error: null,
    });

    renderCheckEmail("?email=worker%40test.com");

    expect(await screen.findByText(/email verified!/i)).toBeInTheDocument();
  });

  it('shows a "Go to Login" button on the verified card', async () => {
    mockGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: {
            id: "u1",
            email_confirmed_at: "2024-01-15T10:00:00.000Z",
          },
        },
      },
      error: null,
    });

    renderCheckEmail("?email=worker%40test.com");

    expect(
      await screen.findByRole("button", { name: /go to login/i }),
    ).toBeInTheDocument();
  });

  it("navigates to /login from the Go to Login button on the verified card", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: {
            id: "u1",
            email_confirmed_at: "2024-01-15T10:00:00.000Z",
          },
        },
      },
      error: null,
    });

    renderCheckEmail("?email=worker%40test.com");

    const btn = await screen.findByRole("button", { name: /go to login/i });
    await userEvent.click(btn);

    expect(await screen.findByText("Login Page")).toBeInTheDocument();
  });

  it("shows the normal check-email view when session has no email_confirmed_at", async () => {
    mockGetSession.mockResolvedValueOnce({
      data: {
        session: {
          user: { id: "u1", email_confirmed_at: null },
        },
      },
      error: null,
    });

    renderCheckEmail("?email=worker%40test.com");

    expect(
      await screen.findByRole("heading", { name: /check your email/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/email verified!/i)).not.toBeInTheDocument();
  });
});
