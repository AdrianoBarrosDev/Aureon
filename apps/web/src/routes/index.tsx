import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AdminRoute } from '../features/auth/components/AdminRoute';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute';
import { AccountSettingsPage } from '../features/auth/pages/AccountSettingsPage';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { RegisterPage } from '../features/auth/pages/RegisterPage';
import { UserManagementPage } from '../features/auth/pages/UserManagementPage';
import { BackupSettingsPage } from '../features/backup/pages/BackupSettingsPage';
import { CreditCardsPage } from '../features/credit-cards/pages/CreditCardsPage';
import { DashboardPage } from '../features/dashboard/pages/DashboardPage';
import { DividendsPage } from '../features/dividends/pages/DividendsPage';
import { FamilyPage } from '../features/family/pages/FamilyPage';
import { FamilySetupPage } from '../features/family/pages/FamilySetupPage';
import { CategorySettingsPage } from '../features/finance/pages/CategorySettingsPage';
import { FinancePage } from '../features/finance/pages/FinancePage';
import { GeneralInvestmentsPage } from '../features/investments/pages/GeneralInvestmentsPage';
import { InvestmentsPage } from '../features/investments/pages/InvestmentsPage';
import { TransactionHistoryPage } from '../features/investments/pages/TransactionHistoryPage';
import { AppLayout } from '../layouts/AppLayout';

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [pathname]);

  return null;
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/finances" element={<FinancePage />} />
            <Route path="/cards" element={<CreditCardsPage />} />
            <Route path="/investments" element={<GeneralInvestmentsPage />} />
            <Route path="/stocks" element={<InvestmentsPage />} />
            <Route path="/stocks/transactions" element={<TransactionHistoryPage />} />
            <Route path="/investments/transactions" element={<TransactionHistoryPage />} />
            <Route path="/dividends" element={<DividendsPage />} />
            <Route path="/family" element={<FamilyPage />} />
            <Route path="/settings" element={<BackupSettingsPage />} />
            <Route path="/settings/family" element={<FamilySetupPage />} />
            <Route path="/settings/categories" element={<CategorySettingsPage />} />
            <Route path="/settings/account" element={<AccountSettingsPage />} />

            <Route element={<AdminRoute />}>
              <Route path="/settings/users" element={<UserManagementPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
