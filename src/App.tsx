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
import PainterLayout from "@/layouts/PainterLayout";
import DashboardLayout from "@/layouts/DashboardLayout";
import PainterDashboard from "@/pages/field_worker/PainterDashboard";
import PainterSubmit from "@/pages/field_worker/PainterSubmit";
import PainterReport from "@/pages/field_worker/PainterReport";
import PainterProjects from "@/pages/field_worker/PainterProjects";
import PainterProjectDetail from "@/pages/field_worker/PainterProjectDetail";
import PainterProfile from "@/pages/field_worker/PainterProfile";
import PainterBudget from "@/pages/field_worker/PainterBudget";
import PainterBudgetOverview from "@/pages/field_worker/PainterBudgetOverview";
import ActiveProjectGuard from "@/components/ActiveProjectGuard";
import AdminDashboard from "@/pages/dashboard/AdminDashboard";
import PlaceholderPage from "@/pages/dashboard/PlaceholderPage";
import SubmissionsPage from "@/pages/dashboard/SubmissionsPage";
import ApprovalsPage from "@/pages/dashboard/ApprovalsPage";
import SEApprovalsPage from "@/pages/dashboard/SEApprovalsPage";
import ZSMApprovalsPage from "@/pages/dashboard/ZSMApprovalsPage";
import ReportsPage from "@/pages/dashboard/ReportsPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const AppInner = () => {
  useEffect(() => { startAutoSync(); }, []);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/" element={<RoleRouter />} />

      <Route
        path="/field_worker"
        element={
          <ProtectedRoute allowedRoles={['field_worker']}>
            <PainterLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<PainterDashboard />} />
        <Route path="projects" element={<PainterProjects />} />
        <Route path="projects/:projectId" element={<PainterProjectDetail />} />
        <Route path="projects/:projectId/submit" element={<PainterSubmit />} />
        <Route path="projects/:projectId/budget" element={<PainterBudget />} />
        <Route path="budget" element={<ActiveProjectGuard><PainterBudgetOverview /></ActiveProjectGuard>} />
        <Route path="profile" element={<PainterProfile />} />
        <Route path="report" element={<ActiveProjectGuard><PainterReport /></ActiveProjectGuard>} />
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
  </QueryClientProvider>
);

export default App;
