import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CandlestickChart,
  CheckCircle2,
  Coins,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  TrendingUp,
  User,
  Wallet,
  X,
} from 'lucide-react';
import Decimal from 'decimal.js';
import styled from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import { useAuth } from '../features/auth/hooks/useAuth';
import {
  useCreditCardAlerts,
  useCreditCardMutations,
} from '../features/credit-cards/hooks/useCreditCards';
import { MobileNavigation } from './MobileNavigation';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/finances', label: 'Finanças', icon: Wallet },
  { to: '/cards', label: 'Cartões', icon: CreditCard },
  { to: '/investments', label: 'Investimentos', icon: TrendingUp },
  { to: '/stocks', label: 'Ações', icon: CandlestickChart },
  { to: '/dividends', label: 'Proventos', icon: Coins },
  { to: '/settings', label: 'Ajustes', icon: Settings },
];

const Shell = styled.div`
  display: flex;
  min-height: 100vh;
  background-color: ${({ theme }) => theme.colors.background};
`;

const Sidebar = styled.aside<{ $open: boolean }>`
  position: fixed;
  inset: 0 auto 0 0;
  width: 240px;
  height: 100vh;
  height: 100dvh;
  z-index: 30;
  flex-shrink: 0;
  background-color: ${({ theme }) => theme.colors.sidebarBg};
  padding: ${({ theme }) => theme.spacing.lg} ${({ theme }) => theme.spacing.md};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  @media (max-width: 1023px) {
    z-index: 40;
    border-right: 1px solid ${({ theme }) => theme.colors.border};
    transform: translateX(${({ $open }) => ($open ? '0' : '-100%')});
    transition: transform 0.2s ease;
  }
`;

const Brand = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.primary};
  padding: 0 ${({ theme }) => theme.spacing.sm};
`;

const BrandDot = styled.span`
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: ${({ theme }) => theme.colors.accent};
  margin-left: 4px;
`;

const NavList = styled.nav`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const StyledNavLink = styled(NavLink)`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: ${({ theme }) => theme.radii.pill};
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 0.9375rem;
  font-weight: 500;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
    background-color: rgba(19, 60, 46, 0.06);
  }

  &.active {
    color: ${({ theme }) => theme.colors.primary};
    background-color: ${({ theme }) => theme.colors.accent};
    font-weight: 700;
  }
`;

const MainArea = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;

  @media (min-width: 1024px) {
    margin-left: 240px;
  }
`;

const TopBar = styled.header`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.md} 0;
  max-width: 1580px;
  width: 100%;
  margin: 0 auto;

  @media (max-width: 1023px) {
    display: none;
  }
`;

const MobileHeader = styled.header`
  display: none;
  align-items: center;
  justify-content: space-between;
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};
  background-color: ${({ theme }) => theme.colors.surface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};

  @media (max-width: 1023px) {
    display: flex;
  }
`;

const IconButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 40px;
  min-height: 40px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textPrimary};
  cursor: pointer;
`;

const TabletMenuButton = styled(IconButton)`
  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const CloseMobileButton = styled(IconButton)`
  display: none;
  @media (max-width: 1023px) {
    display: inline-flex;
  }
`;

const BellWrapper = styled.div`
  position: relative;
`;

const BellButton = styled.button<{ $hasAlerts: boolean }>`
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surface};
  color: ${({ theme, $hasAlerts }) =>
    $hasAlerts ? theme.colors.primary : theme.colors.textSecondary};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

const AlertBadgeCount = styled.span`
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.expense};
  color: #ffffff;
  font-size: 0.6875rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
`;

const AlertsPopover = styled.div`
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 340px;
  max-width: calc(100vw - 24px);
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: 0 10px 30px rgba(17, 42, 34, 0.12);
  padding: ${({ theme }) => theme.spacing.md};
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const PopoverHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.875rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const AlertItem = styled.div<{ $overdue: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme, $overdue }) =>
    $overdue ? theme.colors.expenseSoft : theme.colors.warningSoft};
  border: 1px solid
    ${({ theme, $overdue }) => ($overdue ? theme.colors.expense : theme.colors.warning)};
`;

const AlertItemTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.8125rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const AlertItemMeta = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const AlertActions = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
`;

const SmallActionBtn = styled.button<{ $primary?: boolean }>`
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 1px solid
    ${({ theme, $primary }) => ($primary ? 'transparent' : theme.colors.border)};
  background-color: ${({ theme, $primary }) =>
    $primary ? theme.colors.primary : theme.colors.surface};
  color: ${({ theme, $primary }) => ($primary ? '#FFFFFF' : theme.colors.textPrimary)};
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const EmptyAlerts = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  padding: 8px 4px;
`;

const Content = styled.main`
  flex: 1;
  padding: ${({ theme }) => theme.spacing.md};
  max-width: 1580px;
  width: 100%;
  margin: 0 auto;

  ${({ theme }) => theme.media.mobile} {
    padding: ${({ theme }) => theme.spacing.md};
    padding-bottom: calc(84px + env(safe-area-inset-bottom));
  }
`;

const SidebarProfileCard = styled.div`
  margin-top: auto;
  flex-shrink: 0;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const ProfileHeader = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
`;

const ProfileNameRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
`;

const ProfileName = styled.strong`
  font-size: 0.875rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const ProfileUsername = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const AdminBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.primary};
  font-size: 0.6875rem;
  font-weight: 700;
  flex-shrink: 0;
`;

const ProfileActions = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const ProfileLink = styled(Link)`
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 6px 8px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.75rem;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

const LogoutButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 6px 10px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: transparent;
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.expense};
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background-color: ${({ theme }) => theme.colors.expenseSoft};
    border-color: ${({ theme }) => theme.colors.expense};
  }
`;

const MobileHeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const MobileHeaderActionLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.textSecondary};
  text-decoration: none;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

const MobileLogoutButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.expense};
  cursor: pointer;

  &:hover {
    background-color: ${({ theme }) => theme.colors.expenseSoft};
  }
`;

function formatBrlFromCents(cents: number): string {
  return formatCurrency(new Decimal(cents).div(100).toNumber());
}

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const alertsQuery = useCreditCardAlerts();
  const { payInvoice } = useCreditCardMutations();
  const alerts = alertsQuery.data ?? [];

  const handleLogout = async () => {
    setSidebarOpen(false);
    await logout();
    void navigate('/login', { replace: true });
  };

  const renderBell = () => (
    <BellWrapper>
      <BellButton
        type="button"
        aria-label="Notificações de faturas"
        $hasAlerts={alerts.length > 0}
        onClick={() => setAlertsOpen((prev) => !prev)}
      >
        <Bell size={18} />
        {alerts.length > 0 && <AlertBadgeCount>{alerts.length}</AlertBadgeCount>}
      </BellButton>

      {alertsOpen && (
        <AlertsPopover role="dialog" aria-label="Alertas de faturas">
          <PopoverHeader>
            <span>Alertas de Faturas</span>
            <SmallActionBtn
              type="button"
              onClick={() => {
                setAlertsOpen(false);
                void navigate('/cards');
              }}
            >
              Ver cartões
            </SmallActionBtn>
          </PopoverHeader>

          {alerts.length === 0 ? (
            <EmptyAlerts>
              <CheckCircle2 size={16} color="#16A34A" />
              <span>Nenhuma fatura vencendo nos próximos 5 dias.</span>
            </EmptyAlerts>
          ) : (
            alerts.map((alert) => {
              const isOverdue = alert.alert_status === 'overdue';
              const dueLabel =
                alert.days_until_due < 0
                  ? `Vencida há ${Math.abs(alert.days_until_due)} dia(s)`
                  : alert.days_until_due === 0
                    ? 'Vence hoje'
                    : `Vence em ${alert.days_until_due} dia(s)`;

              return (
                <AlertItem key={`${alert.credit_card_id}-${alert.competence_month}`} $overdue={isOverdue}>
                  <AlertItemTop>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <AlertTriangle size={14} />
                      {alert.card_name} •••• {alert.last_four}
                    </span>
                    <span>{formatBrlFromCents(alert.total_cents)}</span>
                  </AlertItemTop>
                  <AlertItemMeta>
                    <span>Fatura {alert.competence_month}</span>
                    <strong>{dueLabel}</strong>
                  </AlertItemMeta>
                  <AlertActions>
                    <SmallActionBtn
                      type="button"
                      onClick={() => {
                        setAlertsOpen(false);
                        void navigate('/cards');
                      }}
                    >
                      Detalhes
                    </SmallActionBtn>
                    <SmallActionBtn
                      type="button"
                      $primary
                      disabled={payInvoice.isPending}
                      onClick={() => {
                        void payInvoice.mutateAsync({
                          id: alert.credit_card_id,
                          month: alert.competence_month,
                        });
                      }}
                    >
                      Marcar como paga
                    </SmallActionBtn>
                  </AlertActions>
                </AlertItem>
              );
            })
          )}
        </AlertsPopover>
      )}
    </BellWrapper>
  );

  return (
    <Shell>
      <Sidebar $open={sidebarOpen}>
        <Brand>
          <span>
            AUREON
            <BrandDot />
          </span>
          <CloseMobileButton aria-label="Fechar menu" onClick={() => setSidebarOpen(false)}>
            <X size={20} />
          </CloseMobileButton>
        </Brand>
        <NavList>
          {navItems.map(({ to, label, icon: Icon }) => (
            <StyledNavLink key={to} to={to} end={to === '/'} onClick={() => setSidebarOpen(false)}>
              <Icon size={18} />
              <span>{label}</span>
            </StyledNavLink>
          ))}
        </NavList>

        {user && (
          <SidebarProfileCard>
            <ProfileHeader>
              <ProfileNameRow>
                <ProfileName title={user.name}>{user.name}</ProfileName>
                {user.role === 'admin' && (
                  <AdminBadge>
                    <Shield size={11} />
                    Admin
                  </AdminBadge>
                )}
              </ProfileNameRow>
              <ProfileUsername title={`@${user.username}`}>@{user.username}</ProfileUsername>
            </ProfileHeader>

            <ProfileActions>
              <ProfileLink to="/settings/account" onClick={() => setSidebarOpen(false)}>
                <User size={13} />
                <span>Minha Conta</span>
              </ProfileLink>
              <LogoutButton type="button" onClick={() => void handleLogout()}>
                <LogOut size={13} />
                <span>Sair</span>
              </LogoutButton>
            </ProfileActions>
          </SidebarProfileCard>
        )}
      </Sidebar>

      <MainArea>
        <MobileHeader>
          <TabletMenuButton aria-label="Abrir menu" onClick={() => setSidebarOpen(true)}>
            <Menu size={22} />
          </TabletMenuButton>
          <Brand style={{ padding: 0 }}>
            AUREON
            <BrandDot />
          </Brand>
          <MobileHeaderActions>
            {renderBell()}
            <MobileHeaderActionLink
              to="/settings/account"
              aria-label="Minha Conta"
              title="Minha Conta"
            >
              <User size={17} />
            </MobileHeaderActionLink>
            <MobileLogoutButton
              type="button"
              aria-label="Sair"
              title="Sair"
              onClick={() => void handleLogout()}
            >
              <LogOut size={17} />
            </MobileLogoutButton>
          </MobileHeaderActions>
        </MobileHeader>

        <TopBar>{renderBell()}</TopBar>

        <Content>
          <Outlet />
        </Content>
      </MainArea>

      <MobileNavigation />
    </Shell>
  );
}
