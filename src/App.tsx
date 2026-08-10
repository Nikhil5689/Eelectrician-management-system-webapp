import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { Layout } from '@/components/Layout';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ComplaintsListPage } from '@/pages/ComplaintsListPage';
import { ComplaintDetailsPage } from '@/pages/ComplaintDetailsPage';
import { NewComplaintPage } from '@/pages/NewComplaintPage';
import { CustomersPage } from '@/pages/CustomersPage';
import { CustomerDetailsPage } from '@/pages/CustomerDetailsPage';
import { EmployeesPage } from '@/pages/EmployeesPage';
import { FinancePage } from '@/pages/FinancePage';
import { ReportsPage } from '@/pages/ReportsPage';
import { ActivityLogPage } from '@/pages/ActivityLogPage';
import { SettingsPage } from '@/pages/SettingsPage';

function ProtectedRoute({ children, perm }: { children: React.ReactNode; perm?: string }) {
  const { user, loading, hasPermission } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 gap-3">
        <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
        <p className="text-sm text-gray-500">Loading...</p>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (perm && !hasPermission(perm)) return <Navigate to="/" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  const { user, loading } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={
        loading ? <div className="min-h-screen bg-gray-50" /> :
        user ? <Navigate to="/" replace /> : <LoginPage />
      } />
      <Route path="/" element={<ProtectedRoute perm="view_dashboard"><DashboardPage /></ProtectedRoute>} />
      <Route path="/complaints" element={<ProtectedRoute perm="view_complaints"><ComplaintsListPage /></ProtectedRoute>} />
      <Route path="/complaints/new" element={<ProtectedRoute perm="create_complaint"><NewComplaintPage /></ProtectedRoute>} />
      <Route path="/complaints/:id" element={<ProtectedRoute perm="view_complaints"><ComplaintDetailsPage /></ProtectedRoute>} />
      <Route path="/customers" element={<ProtectedRoute perm="manage_customers"><CustomersPage /></ProtectedRoute>} />
      <Route path="/customers/:id" element={<ProtectedRoute perm="manage_customers"><CustomerDetailsPage /></ProtectedRoute>} />
      <Route path="/employees" element={<ProtectedRoute perm="manage_employees"><EmployeesPage /></ProtectedRoute>} />
      <Route path="/finance" element={<ProtectedRoute perm="view_finance"><FinancePage /></ProtectedRoute>} />
      <Route path="/reports" element={<ProtectedRoute perm="view_reports"><ReportsPage /></ProtectedRoute>} />
      <Route path="/activity" element={<ProtectedRoute perm="view_audit_logs"><ActivityLogPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute perm="manage_settings"><SettingsPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
