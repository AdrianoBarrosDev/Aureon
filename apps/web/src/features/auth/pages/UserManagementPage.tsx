import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Pencil,
  Plus,
  Save,
  Shield,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { LoadingState } from '../../../components/common/LoadingState';
import { ApiClientError } from '../../../services/api-client';
import {
  CloseButton,
  ErrorText,
  Field,
  Form,
  Input,
  Label,
  ModalBackdrop,
  ModalCard,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  RowFields,
  Select,
} from '../../finance/components/modal-styles';
import { useAuth } from '../hooks/useAuth';
import { authApi } from '../services/auth-api';
import type { AdminUserSummary, RegistrationMode, UserRole } from '../types';

const USERS_QUERY_KEY = ['auth', 'users'] as const;
const SYSTEM_SETTINGS_QUERY_KEY = ['settings', 'system'] as const;

const USERNAME_REGEX = /^[a-zA-Z0-9._-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const Header = styled.header`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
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
  margin-top: 4px;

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

const SettingsGrid = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const ModeOptions = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
  }
`;

const ModeButton = styled.button<{ $active: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid
    ${({ theme, $active }) => ($active ? theme.colors.primary : theme.colors.border)};
  background-color: ${({ theme, $active }) =>
    $active ? theme.colors.accentSoft : theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textPrimary};
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;

  strong {
    font-size: 0.9375rem;
  }

  span {
    font-size: 0.8125rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

const TableWrapper = styled.div`
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  min-width: 680px;
  border-collapse: collapse;
  font-size: 0.875rem;

  th,
  td {
    padding: 12px 10px;
    border-bottom: 1px solid ${({ theme }) => theme.colors.border};
    text-align: left;
    vertical-align: middle;
  }

  th {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: ${({ theme }) => theme.colors.textSecondary};
    white-space: nowrap;
  }
`;

const MobileUsersList = styled.div`
  display: none;
  flex-direction: column;
  gap: 10px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileUserCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const MobileUserTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
`;

const MobileUserBadges = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
`;

const MobileUserMeta = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  overflow-wrap: anywhere;
`;

const MobileUserActions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};

  & > button:first-child {
    flex: 1;
  }
`;

const UserIdentity = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  strong {
    color: ${({ theme }) => theme.colors.textPrimary};
    font-weight: 600;
  }

  span {
    font-size: 0.8125rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

const Badge = styled.span<{ $tone: 'admin' | 'member' | 'active' | 'inactive' }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.75rem;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'admin') return theme.colors.accentSoft;
    if ($tone === 'active') return theme.colors.incomeSoft;
    if ($tone === 'inactive') return theme.colors.expenseSoft;
    return theme.colors.surfaceElevated;
  }};
  color: ${({ theme, $tone }) => {
    if ($tone === 'admin') return theme.colors.primary;
    if ($tone === 'active') return theme.colors.income;
    if ($tone === 'inactive') return theme.colors.expense;
    return theme.colors.textSecondary;
  }};
`;

const RowActions = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
`;

const CheckboxRow = styled.label`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textPrimary};
  cursor: pointer;

  input {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    accent-color: ${({ theme }) => theme.colors.primary};
  }
`;

const WarningBox = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.expenseSoft};
  color: ${({ theme }) => theme.colors.expense};
  font-size: 0.875rem;
  line-height: 1.45;
`;

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Nunca';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function UserManagementPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user: currentUser, setRegistrationMode } = useAuth();

  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<AdminUserSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserSummary | null>(null);

  const [createName, setCreateName] = useState('');
  const [createUsername, setCreateUsername] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createRole, setCreateRole] = useState<UserRole>('member');
  const [createError, setCreateError] = useState<string | null>(null);

  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('member');
  const [editActive, setEditActive] = useState(true);
  const [editNewPassword, setEditNewPassword] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: USERS_QUERY_KEY,
    queryFn: async () => {
      const res = await authApi.listUsers();
      return res.users;
    },
  });

  const systemSettingsQuery = useQuery({
    queryKey: SYSTEM_SETTINGS_QUERY_KEY,
    queryFn: () => authApi.getSystemSettings(),
  });

  const updateSystemMutation = useMutation({
    mutationFn: (mode: RegistrationMode) =>
      authApi.updateSystemSettings({ registrationMode: mode }),
    onSuccess: (updated) => {
      queryClient.setQueryData(SYSTEM_SETTINGS_QUERY_KEY, updated);
      setRegistrationMode(updated.registrationMode);
      setFeedback({
        variant: 'success',
        message:
          updated.registrationMode === 'open'
            ? 'Auto-cadastro (/register) habilitado para novos usuários.'
            : 'Auto-cadastro restrito: somente administradores podem criar contas.',
      });
    },
    onError: (error) => {
      setFeedback({
        variant: 'error',
        message: getErrorMessage(error, 'Erro ao atualizar modo de cadastro.'),
      });
    },
  });

  const createUserMutation = useMutation({
    mutationFn: authApi.createUser,
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      setCreateOpen(false);
      setCreateName('');
      setCreateUsername('');
      setCreateEmail('');
      setCreatePassword('');
      setCreateRole('member');
      setCreateError(null);
      setFeedback({
        variant: 'success',
        message: `Usuário @${res.user.username} criado com sucesso.`,
      });
    },
    onError: (error) => {
      setCreateError(getErrorMessage(error, 'Erro ao criar usuário.'));
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Parameters<typeof authApi.updateUser>[1];
    }) => authApi.updateUser(id, payload),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      setEditTarget(null);
      setEditError(null);
      setFeedback({
        variant: 'success',
        message: `Conta @${res.user.username} atualizada com sucesso.`,
      });
    },
    onError: (error) => {
      setEditError(getErrorMessage(error, 'Erro ao atualizar usuário.'));
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: ({ id, currentPassword }: { id: string; currentPassword: string }) =>
      authApi.deleteUser(id, currentPassword),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
      const deletedUsername = deleteTarget?.username;
      setDeleteTarget(null);
      setDeletePassword('');
      setDeleteError(null);
      setFeedback({
        variant: 'success',
        message: `Conta${deletedUsername ? ` @${deletedUsername}` : ''} excluída permanentemente.`,
      });
    },
    onError: (error) => {
      setDeleteError(getErrorMessage(error, 'Erro ao excluir usuário.'));
    },
  });

  const openEditModal = (target: AdminUserSummary) => {
    setEditTarget(target);
    setEditName(target.name);
    setEditEmail(target.email ?? '');
    setEditRole(target.role);
    setEditActive(target.is_active);
    setEditNewPassword('');
    setEditError(null);
  };

  const handleCreateSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError(null);

    const trimmedName = createName.trim();
    const trimmedUsername = createUsername.trim();
    const trimmedEmail = createEmail.trim();

    if (trimmedName.length < 2) {
      setCreateError('O nome deve ter ao menos 2 caracteres.');
      return;
    }
    if (
      trimmedUsername.length < 3 ||
      trimmedUsername.length > 32 ||
      !USERNAME_REGEX.test(trimmedUsername)
    ) {
      setCreateError(
        'Usuário deve ter entre 3 e 32 caracteres (letras, números, ponto, traço ou sublinhado).',
      );
      return;
    }
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      setCreateError('Informe um e-mail válido.');
      return;
    }
    if (createPassword.length < 6) {
      setCreateError('A senha deve ter no mínimo 6 caracteres.');
      return;
    }

    await createUserMutation.mutateAsync({
      name: trimmedName,
      username: trimmedUsername,
      email: trimmedEmail || null,
      password: createPassword,
      role: createRole,
    });
  };

  const handleEditSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editTarget) return;
    setEditError(null);

    const trimmedName = editName.trim();
    const trimmedEmail = editEmail.trim();

    if (trimmedName.length < 2) {
      setEditError('O nome deve ter ao menos 2 caracteres.');
      return;
    }
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      setEditError('Informe um e-mail válido.');
      return;
    }
    if (editNewPassword && editNewPassword.length < 6) {
      setEditError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }

    await updateUserMutation.mutateAsync({
      id: editTarget.id,
      payload: {
        name: trimmedName,
        email: trimmedEmail || null,
        role: editRole,
        is_active: editActive,
        ...(editNewPassword ? { newPassword: editNewPassword } : {}),
      },
    });
  };

  const handleDeleteSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!deleteTarget) return;
    setDeleteError(null);

    if (!deletePassword) {
      setDeleteError('Informe sua senha atual para confirmar a exclusão.');
      return;
    }

    await deleteUserMutation.mutateAsync({
      id: deleteTarget.id,
      currentPassword: deletePassword,
    });
  };

  const currentRegMode = systemSettingsQuery.data?.registrationMode ?? 'open';
  const users = usersQuery.data ?? [];

  return (
    <PageWrapper>
      <TopBar>
        <Button variant="ghost" size="sm" onClick={() => void navigate('/settings')}>
          <ArrowLeft size={16} />
          Voltar para Ajustes
        </Button>
      </TopBar>

      <Header>
        <div>
          <Title>Gerenciar Usuários</Title>
          <Subtitle>
            Crie contas, gerencie papéis e status de acesso e defina como novos cadastros funcionam.
          </Subtitle>
        </div>

        <Button
          type="button"
          onClick={() => {
            setCreateError(null);
            setCreateOpen(true);
          }}
        >
          <Plus size={16} />
          Novo Usuário
        </Button>
      </Header>

      {feedback && (
        <Banner $variant={feedback.variant}>
          {feedback.variant === 'success' ? (
            <CheckCircle2 size={18} />
          ) : (
            <AlertCircle size={18} />
          )}
          <span>{feedback.message}</span>
        </Banner>
      )}

      <Card
        title="Modo de Auto-Cadastro"
        subtitle="Defina se visitantes podem criar novas contas em /register ou apenas administradores."
      >
        <SettingsGrid>
          <ModeOptions>
            <ModeButton
              type="button"
              $active={currentRegMode === 'open'}
              disabled={updateSystemMutation.isPending}
              onClick={() => {
                if (currentRegMode !== 'open') {
                  void updateSystemMutation.mutateAsync('open');
                }
              }}
            >
              <strong>Auto-cadastro aberto</strong>
              <span>Qualquer pessoa pode criar uma conta membro em /register.</span>
            </ModeButton>

            <ModeButton
              type="button"
              $active={currentRegMode === 'admin_only'}
              disabled={updateSystemMutation.isPending}
              onClick={() => {
                if (currentRegMode !== 'admin_only') {
                  void updateSystemMutation.mutateAsync('admin_only');
                }
              }}
            >
              <strong>Somente Administrador</strong>
              <span>Bloqueia /register; novas contas são criadas apenas nesta tela.</span>
            </ModeButton>
          </ModeOptions>
        </SettingsGrid>
      </Card>

      <Card title="Contas Cadastradas" subtitle={`${users.length} usuário(s) no banco local.`}>
        {usersQuery.isLoading ? (
          <LoadingState message="Carregando usuários..." />
        ) : (
          <>
            <TableWrapper>
              <Table>
                <thead>
                  <tr>
                    <th>Usuário</th>
                    <th>E-mail</th>
                    <th>Papel</th>
                    <th>Status</th>
                    <th>Último Login</th>
                    <th style={{ textAlign: 'right' }}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((item) => {
                    const isSelf = item.id === currentUser?.id;
                    return (
                      <tr key={item.id}>
                        <td>
                          <UserIdentity>
                            <strong>
                              {item.name} {isSelf ? '(Você)' : ''}
                            </strong>
                            <span>@{item.username}</span>
                          </UserIdentity>
                        </td>
                        <td>{item.email ?? '—'}</td>
                        <td>
                          <Badge $tone={item.role}>
                            {item.role === 'admin' ? <Shield size={12} /> : <UserCheck size={12} />}
                            {item.role === 'admin' ? 'Admin' : 'Membro'}
                          </Badge>
                        </td>
                        <td>
                          <Badge $tone={item.is_active ? 'active' : 'inactive'}>
                            {item.is_active ? 'Ativo' : 'Inativo'}
                          </Badge>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(item.last_login_at)}</td>
                        <td>
                          <RowActions>
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-label={`Editar ${item.username}`}
                              onClick={() => openEditModal(item)}
                            >
                              <Pencil size={14} />
                              Editar
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={isSelf}
                              title={
                                isSelf ? 'Você não pode excluir sua própria conta.' : 'Excluir conta'
                              }
                              aria-label={`Excluir ${item.username}`}
                              onClick={() => {
                                setDeleteTarget(item);
                                setDeletePassword('');
                                setDeleteError(null);
                              }}
                            >
                              <Trash2 size={14} />
                            </Button>
                          </RowActions>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrapper>

            <MobileUsersList>
              {users.map((item) => {
                const isSelf = item.id === currentUser?.id;
                return (
                  <MobileUserCard key={item.id}>
                    <MobileUserTop>
                      <UserIdentity>
                        <strong>
                          {item.name} {isSelf ? '(Você)' : ''}
                        </strong>
                        <span>@{item.username}</span>
                      </UserIdentity>
                      <MobileUserBadges>
                        <Badge $tone={item.role}>
                          {item.role === 'admin' ? <Shield size={12} /> : <UserCheck size={12} />}
                          {item.role === 'admin' ? 'Admin' : 'Membro'}
                        </Badge>
                        <Badge $tone={item.is_active ? 'active' : 'inactive'}>
                          {item.is_active ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </MobileUserBadges>
                    </MobileUserTop>

                    <MobileUserMeta>
                      <span>E-mail: {item.email ?? '—'}</span>
                      <span>Último login: {formatDateTime(item.last_login_at)}</span>
                    </MobileUserMeta>

                    <MobileUserActions>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Editar ${item.username}`}
                        onClick={() => openEditModal(item)}
                      >
                        <Pencil size={14} />
                        Editar
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={isSelf}
                        title={
                          isSelf ? 'Você não pode excluir sua própria conta.' : 'Excluir conta'
                        }
                        aria-label={`Excluir ${item.username}`}
                        onClick={() => {
                          setDeleteTarget(item);
                          setDeletePassword('');
                          setDeleteError(null);
                        }}
                      >
                        <Trash2 size={16} />
                      </Button>
                    </MobileUserActions>
                  </MobileUserCard>
                );
              })}
            </MobileUsersList>
          </>
        )}
      </Card>

      {createOpen && (
        <ModalBackdrop onClick={() => setCreateOpen(false)}>
          <ModalCard onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>Criar Novo Usuário</ModalTitle>
              <CloseButton aria-label="Fechar modal" onClick={() => setCreateOpen(false)}>
                <X size={20} />
              </CloseButton>
            </ModalHeader>

            <Form onSubmit={(e) => void handleCreateSubmit(e)} noValidate>
              <Field>
                <Label htmlFor="create-user-name">Nome</Label>
                <Input
                  id="create-user-name"
                  type="text"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                />
              </Field>

              <RowFields>
                <Field>
                  <Label htmlFor="create-user-username">Usuário</Label>
                  <Input
                    id="create-user-username"
                    type="text"
                    value={createUsername}
                    onChange={(e) => setCreateUsername(e.target.value)}
                  />
                </Field>

                <Field>
                  <Label htmlFor="create-user-role">Papel</Label>
                  <Select
                    id="create-user-role"
                    value={createRole}
                    onChange={(e) => setCreateRole(e.target.value as UserRole)}
                  >
                    <option value="member">Membro</option>
                    <option value="admin">Administrador</option>
                  </Select>
                </Field>
              </RowFields>

              <Field>
                <Label htmlFor="create-user-email">E-mail (opcional)</Label>
                <Input
                  id="create-user-email"
                  type="email"
                  value={createEmail}
                  onChange={(e) => setCreateEmail(e.target.value)}
                />
              </Field>

              <Field>
                <Label htmlFor="create-user-password">Senha inicial (mínimo 6 caracteres)</Label>
                <Input
                  id="create-user-password"
                  type="password"
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                />
              </Field>

              {createError && <ErrorText>{createError}</ErrorText>}

              <ModalFooter>
                <Button
                  variant="secondary"
                  onClick={() => setCreateOpen(false)}
                  disabled={createUserMutation.isPending}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={createUserMutation.isPending}>
                  <Plus size={16} />
                  {createUserMutation.isPending ? 'Criando...' : 'Criar Usuário'}
                </Button>
              </ModalFooter>
            </Form>
          </ModalCard>
        </ModalBackdrop>
      )}

      {editTarget && (
        <ModalBackdrop onClick={() => setEditTarget(null)}>
          <ModalCard onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>Editar @{editTarget.username}</ModalTitle>
              <CloseButton aria-label="Fechar modal" onClick={() => setEditTarget(null)}>
                <X size={20} />
              </CloseButton>
            </ModalHeader>

            <Form onSubmit={(e) => void handleEditSubmit(e)} noValidate>
              <Field>
                <Label htmlFor="edit-user-name">Nome</Label>
                <Input
                  id="edit-user-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </Field>

              <RowFields>
                <Field>
                  <Label htmlFor="edit-user-email">E-mail (opcional)</Label>
                  <Input
                    id="edit-user-email"
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                  />
                </Field>

                <Field>
                  <Label htmlFor="edit-user-role">Papel</Label>
                  <Select
                    id="edit-user-role"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                  >
                    <option value="member">Membro</option>
                    <option value="admin">Administrador</option>
                  </Select>
                </Field>
              </RowFields>

              <CheckboxRow>
                <input
                  type="checkbox"
                  checked={editActive}
                  disabled={editTarget.id === currentUser?.id}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                <span>
                  Conta ativa{' '}
                  {editTarget.id === currentUser?.id ? '(não é possível desativar a si mesmo)' : ''}
                </span>
              </CheckboxRow>

              <Field>
                <Label htmlFor="edit-user-password">
                  Redefinir senha (deixe vazio para manter a atual)
                </Label>
                <Input
                  id="edit-user-password"
                  type="password"
                  placeholder="Nova senha (mínimo 6 caracteres)"
                  value={editNewPassword}
                  onChange={(e) => setEditNewPassword(e.target.value)}
                />
              </Field>

              {editError && <ErrorText>{editError}</ErrorText>}

              <ModalFooter>
                <Button
                  variant="secondary"
                  onClick={() => setEditTarget(null)}
                  disabled={updateUserMutation.isPending}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={updateUserMutation.isPending}>
                  <Save size={16} />
                  {updateUserMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
              </ModalFooter>
            </Form>
          </ModalCard>
        </ModalBackdrop>
      )}

      {deleteTarget && (
        <ModalBackdrop onClick={() => setDeleteTarget(null)}>
          <ModalCard onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>Excluir Usuário @{deleteTarget.username}</ModalTitle>
              <CloseButton aria-label="Fechar modal" onClick={() => setDeleteTarget(null)}>
                <X size={20} />
              </CloseButton>
            </ModalHeader>

            <WarningBox>
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                Esta ação remove permanentemente a conta <strong>{deleteTarget.name}</strong> e{' '}
                <strong>todos os seus dados</strong> (receitas, despesas, cartões, investimentos e
                dividendos).
              </div>
            </WarningBox>

            <Form onSubmit={(e) => void handleDeleteSubmit(e)} noValidate>
              <Field>
                <Label htmlFor="delete-admin-password">
                  Confirme com a sua senha de administrador:
                </Label>
                <Input
                  id="delete-admin-password"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                />
              </Field>

              {deleteError && <ErrorText>{deleteError}</ErrorText>}

              <ModalFooter>
                <Button
                  variant="secondary"
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleteUserMutation.isPending}
                >
                  Cancelar
                </Button>
                <Button type="submit" variant="danger" disabled={deleteUserMutation.isPending}>
                  <Trash2 size={16} />
                  {deleteUserMutation.isPending ? 'Excluindo...' : 'Excluir Conta'}
                </Button>
              </ModalFooter>
            </Form>
          </ModalCard>
        </ModalBackdrop>
      )}
    </PageWrapper>
  );
}
