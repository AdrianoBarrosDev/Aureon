import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, Wallet, TrendingUp, Coins, Settings, Menu, X } from 'lucide-react';
import styled from 'styled-components';
import { MobileNavigation } from './MobileNavigation';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/finances', label: 'Finanças', icon: Wallet },
  { to: '/investments', label: 'Investimentos', icon: TrendingUp },
  { to: '/dividends', label: 'Proventos', icon: Coins },
  { to: '/settings', label: 'Ajustes', icon: Settings },
];

const Shell = styled.div`
  display: flex;
  min-height: 100vh;
  background-color: ${({ theme }) => theme.colors.background};
`;

const Sidebar = styled.aside<{ $open: boolean }>`
  width: 240px;
  flex-shrink: 0;
  background-color: ${({ theme }) => theme.colors.surface};
  border-right: 1px solid ${({ theme }) => theme.colors.border};
  padding: ${({ theme }) => theme.spacing.lg} ${({ theme }) => theme.spacing.md};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  @media (max-width: 1023px) {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 40;
    transform: translateX(${({ $open }) => ($open ? '0' : '-100%')});
    transition: transform 0.2s ease;
  }
`;

const Brand = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.primary};
  padding: 0 ${({ theme }) => theme.spacing.sm};
`;

const NavList = styled.nav`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xs};
`;

const StyledNavLink = styled(NavLink)`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 0.9375rem;
  font-weight: 500;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }

  &.active {
    color: ${({ theme }) => theme.colors.textPrimary};
    background-color: rgba(59, 130, 246, 0.16);
    border-left: 3px solid ${({ theme }) => theme.colors.primary};
  }
`;

const MainArea = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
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
  min-width: 44px;
  min-height: 44px;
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

const Content = styled.main`
  flex: 1;
  padding: ${({ theme }) => theme.spacing.lg};
  max-width: 1280px;
  width: 100%;
  margin: 0 auto;

  ${({ theme }) => theme.media.mobile} {
    padding: ${({ theme }) => theme.spacing.md};
    padding-bottom: calc(84px + env(safe-area-inset-bottom));
  }
`;

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <Shell>
      <Sidebar $open={sidebarOpen}>
        <Brand>
          <span>AUREON</span>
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
      </Sidebar>

      <MainArea>
        <MobileHeader>
          <TabletMenuButton aria-label="Abrir menu" onClick={() => setSidebarOpen(true)}>
            <Menu size={22} />
          </TabletMenuButton>
          <strong>AUREON</strong>
        </MobileHeader>
        <Content>
          <Outlet />
        </Content>
      </MainArea>

      <MobileNavigation />
    </Shell>
  );
}
