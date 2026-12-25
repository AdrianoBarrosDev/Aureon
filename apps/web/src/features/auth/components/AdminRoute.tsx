import { Navigate, Outlet } from 'react-router-dom';
import styled from 'styled-components';
import { LoadingState } from '../../../components/common/LoadingState';
import { useAuth } from '../hooks/useAuth';

const FullPageLoader = styled.div`
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: ${({ theme }) => theme.colors.background};
`;

export function AdminRoute() {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return (
      <FullPageLoader>
        <LoadingState message="Verificando permissões..." />
      </FullPageLoader>
    );
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
