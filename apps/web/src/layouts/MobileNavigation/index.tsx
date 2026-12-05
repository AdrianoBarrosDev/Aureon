import { NavLink } from 'react-router-dom';
import {
  CandlestickChart,
  Coins,
  CreditCard,
  LayoutDashboard,
  Settings,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import styled from 'styled-components';

const mobileNavItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/finances', label: 'Finanças', icon: Wallet },
  { to: '/cards', label: 'Cartões', icon: CreditCard },
  { to: '/investments', label: 'Invest.', icon: TrendingUp },
  { to: '/stocks', label: 'Ações', icon: CandlestickChart },
  { to: '/dividends', label: 'Proventos', icon: Coins },
  { to: '/settings', label: 'Ajustes', icon: Settings },
];

const BottomBar = styled.nav`
  display: none;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
    align-items: center;
    justify-content: space-around;
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 45;
    background-color: ${({ theme }) => theme.colors.surface};
    border-top: 1px solid ${({ theme }) => theme.colors.border};
    padding: 6px 4px calc(6px + env(safe-area-inset-bottom));
    backdrop-filter: blur(8px);
  }
`;

const NavItem = styled(NavLink)`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 44px;
  min-height: 44px;
  flex: 1;
  padding: 4px 2px;
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 0.6875rem;
  font-weight: 500;
  transition: color 0.15s ease, background-color 0.15s ease;

  &.active {
    color: ${({ theme }) => theme.colors.primary};
    background-color: ${({ theme }) => theme.colors.accentSoft};
    font-weight: 700;
  }
`;

export function MobileNavigation() {
  return (
    <BottomBar aria-label="Navegação principal mobile">
      {mobileNavItems.map(({ to, label, icon: Icon }) => (
        <NavItem key={to} to={to} end={to === '/'}>
          <Icon size={20} />
          <span>{label}</span>
        </NavItem>
      ))}
    </BottomBar>
  );
}
