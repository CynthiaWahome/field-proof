import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/lib/auth";
import { useEffect } from "react";
import { startAutoSync } from "@/lib/sync";
import ErrorBoundary from "@/components/ErrorBoundary";
import Login from "@/pages/Login";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import RoleRouter from "@/pages/RoleRouter";
import ProtectedRoute from "@/components/ProtectedRoute";
import FieldWorkerLayout from "@/layouts/FieldWorkerLayout";
import DashboardLayout from "@/layouts/DashboardLayout";
import FieldWorkerDashboard from "@/pages/field_worker/FieldWorkerDashboard";
import FieldWorkerSubmit from "@/pages/field_worker/FieldWorkerSubmit";
import FieldWorkerReport from "@/pages/field_worker/FieldWorkerReport";
import FieldWorkerProjects from "@/pages/field_worker/FieldWorkerProjects";
import FieldWorkerProjectDetail from "@/pages/field_worker/FieldWorkerProjectDetail";
import FieldWorkerProfile from "@/pages/field_worker/FieldWorkerProfile";
import FieldWorkerBudget from "@/pages/field_worker/FieldWorkerBudget";
import FieldWorkerBudgetOverview from "@/pages/field_worker/FieldWorkerBudgetOverview";
import ActiveProjectGuard from "@/components/ActiveProjectGuard";
import AdminDashboard from "@/pages/dashboard/AdminDashboard";
import PlaceholderPage from "@/pages/dashboard/PlaceholderPage";
import SubmissionsPage from "@/pages/dashboard/SubmissionsPage";
import ApprovalsPage from "@/pages/dashboard/ApprovalsPage";
import SupervisorApprovalsPage from "@/pages/dashboard/SupervisorApprovalsPage";
import ManagerApprovalsPage from "@/pages/dashboard/ManagerApprovalsPage";
import ReportsPage from "@/pages/dashboard/ReportsPage";
import NotFound from "./pages/NotFound";
import CheckEmail from "./pages/CheckEmail";
import Privacy from "./pages/Privacy";
import DeleteAccount from "./pages/DeleteAccount";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // How long a value is trusted without re-asking. Chosen from how often the
      // data changes, not picked as a round number -- a worker's active project
      // changes a few times a day, so a component mounting is no reason to
      // re-fetch it.
      staleTime: 5 * 60 * 1000,

      // Cheap correctness for the cases a timer was standing in for: coming back
      // to the tab, and the network returning. Both are events we can be told
      // about, so there is nothing to poll for.
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,

      // Deliberately no refetchInterval anywhere. Polling is the fallback for
      // when nothing can notify you; this app changes its own data and can
      // invalidate by key instead.
      refetchInterval: false,

      // One retry, backed off. Offline the first attempt fails fast and a wall of
      // retries only burns a field phone's battery.
      retry: 1,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    },
  },
});

const AppInner = () => {
  // Moved startAutoSync to lib/auth.tsx to ensure it only starts after session is valid
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/check-email" element={<CheckEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/delete-account" element={<DeleteAccount />} />
      <Route path="/" element={<RoleRouter />} />

      <Route
        path="/field_worker"
        element={
          <ProtectedRoute allowedRoles={['field_worker']}>
            <FieldWorkerLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<FieldWorkerDashboard />} />
        <Route path="projects" element={<FieldWorkerProjects />} />
        <Route path="projects/:projectId" element={<FieldWorkerProjectDetail />} />
        <Route path="projects/:projectId/submit" element={<FieldWorkerSubmit />} />
        <Route path="projects/:projectId/budget" element={<FieldWorkerBudget />} />
        <Route path="budget" element={<ActiveProjectGuard><FieldWorkerBudgetOverview /></ActiveProjectGuard>} />
        <Route path="profile" element={<FieldWorkerProfile />} />
        <Route path="report" element={<ActiveProjectGuard><FieldWorkerReport /></ActiveProjectGuard>} />
      </Route>

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute allowedRoles={['admin', 'supervisor', 'manager']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="projects" element={<PlaceholderPage title="Projects" description="Manage client projects and branding campaigns." />} />
        <Route path="field_workers" element={<PlaceholderPage title="FieldWorkers" description="View and manage registered field_workers and their allocations." />} />
        <Route path="submissions" element={<SubmissionsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="approvals" element={<ApprovalsPage />} />
        <Route path="approvals/supervisor" element={<SupervisorApprovalsPage />} />
        <Route path="approvals/manager" element={<ManagerApprovalsPage />} />
        <Route path="flags" element={<PlaceholderPage title="Flags" description="Review flagged submissions." />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <ErrorBoundary>
            <AppInner />
          </ErrorBoundary>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
