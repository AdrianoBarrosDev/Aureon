import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BackupSettingsPage } from '../features/backup/pages/BackupSettingsPage';
import { CreditCardsPage } from '../features/credit-cards/pages/CreditCardsPage';
import { DashboardPage } from '../features/dashboard/pages/DashboardPage';
import { FinancePage } from '../features/finance/pages/FinancePage';
import { DividendsPage } from '../features/dividends/pages/DividendsPage';
import { InvestmentsPage } from '../features/investments/pages/InvestmentsPage';
import { TransactionHistoryPage } from '../features/investments/pages/TransactionHistoryPage';
import { AppLayout } from '../layouts/AppLayout';

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/finances" element={<FinancePage />} />
          <Route path="/cards" element={<CreditCardsPage />} />
          <Route path="/investments" element={<InvestmentsPage />} />
          <Route path="/investments/transactions" element={<TransactionHistoryPage />} />
          <Route path="/dividends" element={<DividendsPage />} />
          <Route path="/settings" element={<BackupSettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
