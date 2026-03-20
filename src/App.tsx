<<<<<<< HEAD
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
import SEApprovalsPage from "@/pages/dashboard/SEApprovalsPage";
import ZSMApprovalsPage from "@/pages/dashboard/ZSMApprovalsPage";
import ReportsPage from "@/pages/dashboard/ReportsPage";
import NotFound from "./pages/NotFound";
import CheckEmail from "./pages/CheckEmail";

const queryClient = new QueryClient();

const AppInner = () => {
  useEffect(() => { startAutoSync(); }, []);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/check-email" element={<CheckEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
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
        <Route path="approvals/supervisor" element={<SEApprovalsPage />} />
        <Route path="approvals/manager" element={<ZSMApprovalsPage />} />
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
=======
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/lib/auth";
import ProtectedRoute from "@/components/ProtectedRoute";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import RoleRouter from "./pages/RoleRouter";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Role-Based Redirector */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <RoleRouter />
                </ProtectedRoute>
              }
            />

            {/* Placeholder for protected flows until imported in future PRs */}
            <Route
              path="/painter/*"
              element={
                <ProtectedRoute allowedRoles={['field_worker']}>
                  <div className="flex items-center justify-center min-h-screen bg-slate-50 font-medium">
                    Field Worker Workspace (Feature Import Pending)
                  </div>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute allowedRoles={['admin', 'supervisor', 'manager']}>
                  <div className="flex items-center justify-center min-h-screen bg-slate-50 font-medium">
                    Management Dashboard (Feature Import Pending)
                  </div>
                </ProtectedRoute>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
>>>>>>> origin/dev
  </QueryClientProvider>
);

export default App;
