import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Save,
  Shield,
  UserCheck,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { ApiClientError } from '../../../services/api-client';
import { ErrorText, Field, Input, Label, RowFields } from '../../finance/components/modal-styles';
import { useAuth } from '../hooks/useAuth';
import { authApi } from '../services/auth-api';

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const TopBar = styled.div`
  display: flex;
  align-items: center;
`;

const Header = styled.header`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const Title = styled.h1`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 1.25rem;
  }
`;

const Subtitle = styled.p`
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.875rem;
  }
`;

const Banner = styled.div<{ $variant: 'success' | 'error' }>`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: 0.9375rem;
  background-color: ${({ theme, $variant }) =>
    $variant === 'success' ? theme.colors.incomeSoft : theme.colors.expenseSoft};
  color: ${({ theme, $variant }) =>
    $variant === 'success' ? theme.colors.income : theme.colors.expense};
  border: 1px solid
    ${({ theme, $variant }) =>
      $variant === 'success' ? theme.colors.income : theme.colors.expense};

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const FormBlock = styled.form`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const MetaRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: ${({ theme }) => theme.spacing.sm};
`;

const Badge = styled.span<{ $accent?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.75rem;
  font-weight: 700;
  background-color: ${({ theme, $accent }) =>
    $accent ? theme.colors.accentSoft : theme.colors.surfaceElevated};
  color: ${({ theme, $accent }) =>
    $accent ? theme.colors.primary : theme.colors.textSecondary};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const ActionsRow = styled.div`
  display: flex;
  justify-content: flex-end;

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const HintText = styled.p`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AccountSettingsPage() {
  const navigate = useNavigate();
  const { user, refreshMe } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileFeedback, setProfileFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email ?? '');
    }
  }, [user]);

  const handleProfileSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setProfileError(null);
    setProfileFeedback(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setProfileError('O nome deve ter ao menos 2 caracteres.');
      return;
    }
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      setProfileError('Informe um e-mail válido.');
      return;
    }

    setIsSavingProfile(true);
    try {
      await authApi.updateMe({
        name: trimmedName,
        email: trimmedEmail || null,
      });
      await refreshMe();
      setProfileFeedback({
        variant: 'success',
        message: 'Dados da conta atualizados com sucesso.',
      });
    } catch (error) {
      setProfileFeedback({
        variant: 'error',
        message:
          error instanceof ApiClientError
            ? error.message
            : 'Erro ao atualizar dados do perfil.',
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordError('Informe sua senha atual.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('A confirmação da nova senha não confere.');
      return;
    }

    setIsChangingPassword(true);
    try {
      await authApi.changePassword({
        currentPassword,
        newPassword,
      });
      await refreshMe();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordFeedback({
        variant: 'success',
        message:
          'Senha alterada com sucesso. Sessões anteriores em outros dispositivos foram invalidadas.',
      });
    } catch (error) {
      setPasswordFeedback({
        variant: 'error',
        message:
          error instanceof ApiClientError ? error.message : 'Erro ao alterar a senha.',
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <PageWrapper>
      <TopBar>
        <Button variant="ghost" size="sm" onClick={() => void navigate('/settings')}>
          <ArrowLeft size={16} />
          Voltar para Ajustes
        </Button>
      </TopBar>

      <Header>
        <Title>Minha Conta & Segurança</Title>
        <Subtitle>Atualize seus dados cadastrais e gerencie a senha da sua conta.</Subtitle>
      </Header>

      <Card title="Dados do Perfil" subtitle="Informações básicas de identificação da sua conta.">
        <MetaRow>
          <Badge>@{user?.username}</Badge>
          <Badge $accent={user?.role === 'admin'}>
            {user?.role === 'admin' ? <Shield size={13} /> : <UserCheck size={13} />}
            {user?.role === 'admin' ? 'Administrador' : 'Membro'}
          </Badge>
        </MetaRow>

        {profileFeedback && (
          <Banner $variant={profileFeedback.variant} style={{ marginBottom: 16 }}>
            {profileFeedback.variant === 'success' ? (
              <CheckCircle2 size={18} />
            ) : (
              <AlertCircle size={18} />
            )}
            <span>{profileFeedback.message}</span>
          </Banner>
        )}

        <FormBlock onSubmit={(e) => void handleProfileSubmit(e)} noValidate>
          <RowFields>
            <Field>
              <Label htmlFor="account-name">Nome</Label>
              <Input
                id="account-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="account-email">E-mail (opcional)</Label>
              <Input
                id="account-email"
                type="email"
                placeholder="nome@dominio.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
          </RowFields>

          {profileError && <ErrorText>{profileError}</ErrorText>}

          <ActionsRow>
            <Button type="submit" disabled={isSavingProfile}>
              <Save size={16} />
              {isSavingProfile ? 'Salvando...' : 'Salvar Perfil'}
            </Button>
          </ActionsRow>
        </FormBlock>
      </Card>

      <Card
        title="Alterar Senha"
        subtitle="Ao alterar sua senha, outras sessões ativas em outros navegadores serão desconectadas."
      >
        {passwordFeedback && (
          <Banner $variant={passwordFeedback.variant} style={{ marginBottom: 16 }}>
            {passwordFeedback.variant === 'success' ? (
              <CheckCircle2 size={18} />
            ) : (
              <AlertCircle size={18} />
            )}
            <span>{passwordFeedback.message}</span>
          </Banner>
        )}

        <FormBlock onSubmit={(e) => void handlePasswordSubmit(e)} noValidate>
          <Field>
            <Label htmlFor="account-current-password">Senha atual</Label>
            <Input
              id="account-current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </Field>

          <RowFields>
            <Field>
              <Label htmlFor="account-new-password">Nova senha (mínimo 6 caracteres)</Label>
              <Input
                id="account-new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="account-confirm-password">Confirmar nova senha</Label>
              <Input
                id="account-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
              />
            </Field>
          </RowFields>

          {passwordError && <ErrorText>{passwordError}</ErrorText>}
          <HintText>Sua sessão atual permanecerá conectada com um novo token de segurança.</HintText>

          <ActionsRow>
            <Button type="submit" disabled={isChangingPassword}>
              <KeyRound size={16} />
              {isChangingPassword ? 'Alterando...' : 'Atualizar Senha'}
            </Button>
          </ActionsRow>
        </FormBlock>
      </Card>
    </PageWrapper>
  );
}
