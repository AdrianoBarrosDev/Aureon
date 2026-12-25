import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CandlestickChart,
  CheckCircle2,
  Coins,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Settings,
  Shield,
  TrendingUp,
  User,
  Users,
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
import { useFamilyInfo } from '../features/family/hooks/useFamily';

const baseNavItemsBeforeSettings = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/finances', label: 'Finanças', icon: Wallet },
  { to: '/cards', label: 'Cartões', icon: CreditCard },
  { to: '/investments', label: 'Investimentos', icon: TrendingUp },
  { to: '/stocks', label: 'Ações', icon: CandlestickChart },
  { to: '/dividends', label: 'Proventos', icon: Coins },
];

const Shell = styled.div`
  display: flex;
  min-height: 100vh;
  min-height: 100dvh;
  background-color: ${({ theme }) => theme.colors.background};
`;

const SidebarBackdrop = styled.div<{ $open: boolean }>`
  display: none;

  ${({ theme }) => theme.media.tabletDown} {
    display: block;
    position: fixed;
    inset: 0;
    z-index: ${({ theme }) => theme.zIndex.sidebarBackdrop};
    background-color: rgba(17, 42, 34, 0.45);
    backdrop-filter: blur(2px);
    opacity: ${({ $open }) => ($open ? 1 : 0)};
    pointer-events: ${({ $open }) => ($open ? 'auto' : 'none')};
    transition: opacity 0.2s ease;
  }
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
  overscroll-behavior: contain;

  ${({ theme }) => theme.media.tabletDown} {
    width: min(280px, 84vw);
    z-index: ${({ theme }) => theme.zIndex.sidebar};
    border-right: 1px solid ${({ theme }) => theme.colors.border};
    padding-top: calc(20px + env(safe-area-inset-top));
    padding-bottom: calc(20px + env(safe-area-inset-bottom));
    transform: translateX(${({ $open }) => ($open ? '0' : '-100%')});
    box-shadow: ${({ $open }) => ($open ? '4px 0 28px rgba(17, 42, 34, 0.16)' : 'none')};
    transition:
      transform 0.22s cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 0.22s ease;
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

const MobileBrandLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  font-size: 1.1875rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.primary};
  padding: 4px 8px;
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

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    padding: 10px 16px;
  }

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

const NavBadge = styled.span`
  margin-left: auto;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.onPrimary};
  font-size: 0.6875rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
`;

const InviteAlertItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.accentSoft};
  border: 1px solid ${({ theme }) => theme.colors.primary};
`;

const MainArea = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;

  ${({ theme }) => theme.media.desktop} {
    margin-left: 240px;
  }

  ${({ theme }) => theme.media.tabletDown} {
    padding-top: calc(56px + env(safe-area-inset-top));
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

  ${({ theme }) => theme.media.tabletDown} {
    display: none;
  }
`;

const MobileHeader = styled.header`
  display: none;
  align-items: center;
  justify-content: space-between;
  padding: env(safe-area-inset-top) 12px 0;
  min-height: calc(56px + env(safe-area-inset-top));
  background-color: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  box-shadow: 0 1px 8px rgba(17, 42, 34, 0.05);

  ${({ theme }) => theme.media.tabletDown} {
    display: flex;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: ${({ theme }) => theme.zIndex.stickyHeader};
  }
`;

const IconButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textPrimary};
  cursor: pointer;
  transition: background-color 0.15s ease;

  &:hover,
  &:active {
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

const MenuToggleButton = styled(IconButton)``;

const CloseMobileButton = styled(IconButton)`
  display: none;

  ${({ theme }) => theme.media.tabletDown} {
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

  ${({ theme }) => theme.media.tabletDown} {
    width: 44px;
    height: 44px;
  }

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
  max-height: 70dvh;
  overflow-y: auto;
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: 0 12px 32px rgba(17, 42, 34, 0.16);
  padding: ${({ theme }) => theme.spacing.md};
  z-index: ${({ theme }) => theme.zIndex.popover};
  display: flex;
  flex-direction: column;
  gap: 10px;
  overscroll-behavior: contain;

  ${({ theme }) => theme.media.mobile} {
    position: fixed;
    top: calc(64px + env(safe-area-inset-top));
    left: 12px;
    right: 12px;
    width: auto;
    max-width: none;
  }
`;

const PopoverHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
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
  flex-wrap: wrap;
  gap: 8px;
`;

const SmallActionBtn = styled.button<{ $primary?: boolean }>`
  padding: 5px 12px;
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 1px solid
    ${({ theme, $primary }) => ($primary ? 'transparent' : theme.colors.border)};
  background-color: ${({ theme, $primary }) =>
    $primary ? theme.colors.primary : theme.colors.surface};
  color: ${({ theme, $primary }) => ($primary ? '#FFFFFF' : theme.colors.textPrimary)};
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;

  ${({ theme }) => theme.media.mobile} {
    min-height: 36px;
    padding: 6px 14px;
    font-size: 0.8125rem;
  }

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
    padding: 16px 14px calc(24px + env(safe-area-inset-bottom));
  }

  ${({ theme }) => theme.media.xs} {
    padding: 14px 12px calc(24px + env(safe-area-inset-bottom));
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

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    font-size: 0.8125rem;
  }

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

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    padding: 6px 12px;
    font-size: 0.8125rem;
  }

  &:hover {
    background-color: ${({ theme }) => theme.colors.expenseSoft};
    border-color: ${({ theme }) => theme.colors.expense};
  }
`;

function formatBrlFromCents(cents: number): string {
  return formatCurrency(new Decimal(cents).div(100).toNumber());
}

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();

  const alertsQuery = useCreditCardAlerts();
  const familyQuery = useFamilyInfo(Boolean(user));
  const { payInvoice } = useCreditCardMutations();
  const alerts = alertsQuery.data ?? [];
  const hasFamily = Boolean(familyQuery.data?.family);
  const pendingFamilyInvites = hasFamily
    ? []
    : (familyQuery.data?.pendingInvitesReceived ?? []);
  const totalNotificationsCount = alerts.length + pendingFamilyInvites.length;

  const navItems: Array<{
    to: string;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    ...baseNavItemsBeforeSettings,
    ...(hasFamily ? [{ to: '/family', label: 'Família', icon: Users }] : []),
    {
      to: '/settings',
      label: 'Ajustes',
      icon: Settings,
      badge: pendingFamilyInvites.length > 0 ? pendingFamilyInvites.length : undefined,
    },
  ];

  useEffect(() => {
    setSidebarOpen(false);
    setAlertsOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;

    const previousOverflow = document.body.style.overflow;
    if (window.matchMedia('(max-width: 1023px)').matches) {
      document.body.style.overflow = 'hidden';
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebarOpen]);

  useEffect(() => {
    if (!alertsOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest('[data-alerts-bell]')) {
        setAlertsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAlertsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [alertsOpen]);

  const handleLogout = async () => {
    setSidebarOpen(false);
    await logout();
    void navigate('/login', { replace: true });
  };

  const renderBell = () => (
    <BellWrapper data-alerts-bell="">
      <BellButton
        type="button"
        aria-label="Notificações"
        aria-expanded={alertsOpen}
        $hasAlerts={totalNotificationsCount > 0}
        onClick={() => setAlertsOpen((prev) => !prev)}
      >
        <Bell size={18} />
        {totalNotificationsCount > 0 && (
          <AlertBadgeCount>{totalNotificationsCount}</AlertBadgeCount>
        )}
      </BellButton>

      {alertsOpen && (
        <AlertsPopover role="dialog" aria-label="Notificações">
          {pendingFamilyInvites.length > 0 && (
            <>
              <PopoverHeader>
                <span>Convites de Família</span>
                <SmallActionBtn
                  type="button"
                  onClick={() => {
                    setAlertsOpen(false);
                    void navigate('/settings/family');
                  }}
                >
                  Ver convites
                </SmallActionBtn>
              </PopoverHeader>

              {pendingFamilyInvites.map((invite) => (
                <InviteAlertItem key={invite.id}>
                  <AlertItemTop>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Mail size={14} style={{ flexShrink: 0 }} />
                      {invite.family_name}
                    </span>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 600 }}>
                      {invite.role === 'responsible' ? 'Responsável' : 'Membro'}
                    </span>
                  </AlertItemTop>
                  <AlertItemMeta>
                    <span>
                      Convite de{' '}
                      {invite.invited_by ? `@${invite.invited_by.username}` : 'um responsável'}
                    </span>
                  </AlertItemMeta>
                  <AlertActions>
                    <SmallActionBtn
                      type="button"
                      $primary
                      onClick={() => {
                        setAlertsOpen(false);
                        void navigate('/settings/family');
                      }}
                    >
                      Ver convite
                    </SmallActionBtn>
                  </AlertActions>
                </InviteAlertItem>
              ))}
            </>
          )}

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
              <CheckCircle2 size={16} color="#16A34A" style={{ flexShrink: 0 }} />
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
                <AlertItem
                  key={`${alert.credit_card_id}-${alert.competence_month}`}
                  $overdue={isOverdue}
                >
                  <AlertItemTop>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                      {alert.card_name} •••• {alert.last_four}
                    </span>
                    <span style={{ whiteSpace: 'nowrap' }}>{formatBrlFromCents(alert.total_cents)}</span>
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
      <SidebarBackdrop
        $open={sidebarOpen}
        aria-hidden={!sidebarOpen}
        onClick={() => setSidebarOpen(false)}
      />

      <Sidebar $open={sidebarOpen} aria-label="Menu principal">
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
          {navItems.map(({ to, label, icon: Icon, badge }) => (
            <StyledNavLink key={to} to={to} end={to === '/'} onClick={() => setSidebarOpen(false)}>
              <Icon size={18} />
              <span>{label}</span>
              {badge !== undefined && <NavBadge>{badge}</NavBadge>}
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
          <MenuToggleButton
            type="button"
            aria-label="Abrir menu"
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(true)}
          >
            <Menu size={22} />
          </MenuToggleButton>
          <MobileBrandLink to="/">
            AUREON
            <BrandDot />
          </MobileBrandLink>
          {renderBell()}
        </MobileHeader>

        <TopBar>{renderBell()}</TopBar>

        <Content>
          <Outlet />
        </Content>
      </MainArea>
    </Shell>
  );
}
