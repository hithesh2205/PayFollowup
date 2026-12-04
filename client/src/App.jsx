import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import AuthLayout from './layouts/AuthLayout';
import DashboardLayout from './layouts/DashboardLayout';
import LoginPage from './pages/auth/LoginPage';
import SignupPage from './pages/auth/SignupPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import PaidPage from './pages/paid/PaidPage';
import SettingsPage from './pages/settings/SettingsPage';
import TallyLayout from './pages/tally/TallyLayout';
import GatewayPage from './pages/tally/GatewayPage';
import VouchersPage from './pages/tally/VouchersPage';
import LedgersPage from './pages/tally/LedgersPage';
import StockPage from './pages/tally/StockPage';
import ReportsPage from './pages/tally/ReportsPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
          </Route>
          <Route element={<DashboardLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/paid" element={<PaidPage />} />
            <Route path="/tally" element={<TallyLayout />}>
              <Route index element={<GatewayPage />} />
              <Route path="vouchers" element={<VouchersPage />} />
              <Route path="ledgers" element={<LedgersPage />} />
              <Route path="stock" element={<StockPage />} />
              <Route path="reports" element={<ReportsPage />} />
            </Route>
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
