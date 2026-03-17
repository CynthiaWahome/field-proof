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
  </QueryClientProvider>
);

export default App;
