import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  LogOut,
  Mail,
  Save,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { EmptyState } from '../../../components/common/EmptyState';
import { ApiClientError } from '../../../services/api-client';
import { useAuth } from '../../auth/hooks/useAuth';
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
} from '../../finance/components/modal-styles';
import { useFamilyMutations } from '../hooks/useFamilyMutations';
import type { FamilyMember, FamilyState } from '../types';
import { CreateMemberAccountModal } from './CreateMemberAccountModal';
import { InviteMemberModal } from './InviteMemberModal';

export interface FamilyMembersTabProps {
  familyState: FamilyState;
}

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const ActionsBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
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

const TableWrapper = styled.div`
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  min-width: 640px;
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

const MobileList = styled.div`
  display: none;
  flex-direction: column;
  gap: 10px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const MobileCardTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
`;

const MobileCardMeta = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const MobileCardActions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};

  & > button:first-child {
    flex: 1;
  }
`;

const Identity = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;

  strong {
    color: ${({ theme }) => theme.colors.textPrimary};
    font-weight: 600;
  }

  span {
    font-size: 0.8125rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

const RoleBadge = styled.span<{ $responsible: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.75rem;
  font-weight: 700;
  white-space: nowrap;
  background-color: ${({ theme, $responsible }) =>
    $responsible ? theme.colors.accentSoft : theme.colors.surfaceElevated};
  color: ${({ theme, $responsible }) =>
    $responsible ? theme.colors.primary : theme.colors.textSecondary};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const RowActions = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
`;

const RenameRow = styled.form`
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 12px;

  & > div {
    flex: 1 1 240px;
  }

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const DangerGrid = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const DangerItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};

  &:first-child {
    padding-top: 0;
    border-top: none;
  }

  div {
    flex: 1 1 260px;
    display: flex;
    flex-direction: column;
    gap: 3px;

    strong {
      font-size: 0.9375rem;
      color: ${({ theme }) => theme.colors.textPrimary};
    }

    span {
      font-size: 0.8125rem;
      color: ${({ theme }) => theme.colors.textSecondary};
      line-height: 1.45;
    }
  }

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const WarningBox = styled.div<{ $danger?: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme, $danger }) =>
    $danger ? theme.colors.expenseSoft : theme.colors.warningSoft};
  color: ${({ theme, $danger }) => ($danger ? theme.colors.expense : theme.colors.textPrimary)};
  font-size: 0.875rem;
  line-height: 1.45;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function FamilyMembersTab({ familyState }: FamilyMembersTabProps) {
  const navigate = useNavigate();
  const { user, registrationMode } = useAuth();
  const { renameFamily, deleteFamily, leaveFamily, cancelInvite, updateMemberRole, removeMember } =
    useFamilyMutations();

  const family = familyState.family!;
  const members = familyState.members;
  const pendingInvites = familyState.pendingInvitesSent;
  const responsiblesCount = members.filter((m) => m.role === 'responsible').length;
  const isLastResponsibleWithOthers = responsiblesCount <= 1 && members.length > 1;
  const canCreateNewAccount = registrationMode !== 'admin_only' || user?.role === 'admin';

  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [createAccountOpen, setCreateAccountOpen] = useState(false);

  const [familyName, setFamilyName] = useState(family.name);
  const [renameError, setRenameError] = useState<string | null>(null);

  const [removeTarget, setRemoveTarget] = useState<FamilyMember | null>(null);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setFamilyName(family.name);
  }, [family.name]);

  const handleRenameSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setRenameError(null);
    setFeedback(null);

    const trimmed = familyName.trim();
    if (trimmed.length < 2) {
      setRenameError('O nome da família deve ter ao menos 2 caracteres.');
      return;
    }

    try {
      await renameFamily.mutateAsync(trimmed);
      setFeedback({ variant: 'success', message: 'Nome da família atualizado com sucesso.' });
    } catch (error) {
      setRenameError(getErrorMessage(error, 'Erro ao renomear família.'));
    }
  };

  const handleToggleRole = async (member: FamilyMember) => {
    setFeedback(null);
    const nextRole = member.role === 'responsible' ? 'member' : 'responsible';
    try {
      await updateMemberRole.mutateAsync({ userId: member.user_id, role: nextRole });
      setFeedback({
        variant: 'success',
        message:
          nextRole === 'responsible'
            ? `${member.name} agora é Responsável da família.`
            : `${member.name} agora é Membro da família.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: getErrorMessage(error, 'Não foi possível alterar o papel do membro.'),
      });
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setFeedback(null);
    try {
      await removeMember.mutateAsync(removeTarget.user_id);
      setFeedback({
        variant: 'success',
        message: `${removeTarget.name} foi removido da família. Os dados pessoais da conta foram preservados.`,
      });
      setRemoveTarget(null);
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: getErrorMessage(error, 'Erro ao remover membro da família.'),
      });
      setRemoveTarget(null);
    }
  };

  const handleCancelInvite = async (inviteId: string, username: string) => {
    setFeedback(null);
    try {
      await cancelInvite.mutateAsync(inviteId);
      setFeedback({
        variant: 'success',
        message: `Convite para @${username} cancelado.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: getErrorMessage(error, 'Não foi possível cancelar o convite.'),
      });
    }
  };

  const handleConfirmLeave = async () => {
    setFeedback(null);
    try {
      await leaveFamily.mutateAsync();
      setLeaveOpen(false);
      void navigate('/settings', { replace: true });
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: getErrorMessage(error, 'Não foi possível sair da família.'),
      });
      setLeaveOpen(false);
    }
  };

  const handleDeleteFamily = async (event: FormEvent) => {
    event.preventDefault();
    setDeleteError(null);
    if (!deletePassword) {
      setDeleteError('Informe sua senha atual para confirmar a exclusão da família.');
      return;
    }

    try {
      await deleteFamily.mutateAsync(deletePassword);
      setDeleteOpen(false);
      setDeletePassword('');
      void navigate('/settings', { replace: true });
    } catch (error) {
      setDeleteError(getErrorMessage(error, 'Não foi possível excluir a família.'));
    }
  };

  return (
    <Stack>
      <ActionsBar>
        <Button type="button" variant="secondary" onClick={() => setInviteOpen(true)}>
          <Mail size={16} />
          Convidar Conta Existente
        </Button>
        <Button
          type="button"
          disabled={!canCreateNewAccount}
          title={
            canCreateNewAccount
              ? 'Criar uma nova conta já vinculada à família'
              : 'O modo de cadastro do sistema está restrito a administradores. Use "Convidar Conta Existente".'
          }
          onClick={() => setCreateAccountOpen(true)}
        >
          <UserPlus size={16} />
          Criar Nova Conta
        </Button>
      </ActionsBar>

      {feedback && (
        <Banner $variant={feedback.variant}>
          {feedback.variant === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.message}</span>
        </Banner>
      )}

      <Card
        title="Integrantes da Família"
        subtitle={`${members.length} participante(s) · ${responsiblesCount} responsável(is)`}
      >
        <TableWrapper>
          <Table>
            <thead>
              <tr>
                <th>Integrante</th>
                <th>E-mail</th>
                <th>Papel</th>
                <th>Entrada</th>
                <th style={{ textAlign: 'right' }}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const isSelf = member.user_id === user?.id;
                const isResponsible = member.role === 'responsible';
                const demoteBlocked = isResponsible && responsiblesCount <= 1;

                return (
                  <tr key={member.id}>
                    <td>
                      <Identity>
                        <strong>
                          {member.name} {isSelf ? '(Você)' : ''}
                        </strong>
                        <span>@{member.username}</span>
                      </Identity>
                    </td>
                    <td>{member.email ?? '—'}</td>
                    <td>
                      <RoleBadge $responsible={isResponsible}>
                        {isResponsible ? <Shield size={12} /> : <UserCheck size={12} />}
                        {isResponsible ? 'Responsável' : 'Membro'}
                      </RoleBadge>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDate(member.joined_at)}</td>
                    <td>
                      <RowActions>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={updateMemberRole.isPending || demoteBlocked}
                          title={
                            demoteBlocked
                              ? 'Promova outro membro a responsável antes de rebaixar este integrante.'
                              : isResponsible
                                ? 'Rebaixar para Membro'
                                : 'Promover a Responsável'
                          }
                          onClick={() => void handleToggleRole(member)}
                        >
                          {isResponsible ? (
                            <>
                              <ArrowDownCircle size={14} />
                              Tornar Membro
                            </>
                          ) : (
                            <>
                              <ArrowUpCircle size={14} />
                              Tornar Responsável
                            </>
                          )}
                        </Button>

                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          disabled={isSelf || demoteBlocked}
                          title={
                            isSelf
                              ? 'Use "Sair da Família" para desvincular sua conta.'
                              : demoteBlocked
                                ? 'Não é possível remover o último responsável.'
                                : 'Remover integrante da família'
                          }
                          aria-label={`Remover ${member.username}`}
                          onClick={() => setRemoveTarget(member)}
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

        <MobileList>
          {members.map((member) => {
            const isSelf = member.user_id === user?.id;
            const isResponsible = member.role === 'responsible';
            const demoteBlocked = isResponsible && responsiblesCount <= 1;

            return (
              <MobileCard key={member.id}>
                <MobileCardTop>
                  <Identity>
                    <strong>
                      {member.name} {isSelf ? '(Você)' : ''}
                    </strong>
                    <span>@{member.username}</span>
                  </Identity>
                  <RoleBadge $responsible={isResponsible}>
                    {isResponsible ? <Shield size={12} /> : <UserCheck size={12} />}
                    {isResponsible ? 'Responsável' : 'Membro'}
                  </RoleBadge>
                </MobileCardTop>
                <MobileCardMeta>
                  <span>E-mail: {member.email ?? '—'}</span>
                  <span>Na família desde {formatDate(member.joined_at)}</span>
                </MobileCardMeta>
                <MobileCardActions>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={updateMemberRole.isPending || demoteBlocked}
                    onClick={() => void handleToggleRole(member)}
                  >
                    {isResponsible ? 'Tornar Membro' : 'Tornar Responsável'}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    disabled={isSelf || demoteBlocked}
                    aria-label={`Remover ${member.username}`}
                    onClick={() => setRemoveTarget(member)}
                  >
                    <Trash2 size={16} />
                  </Button>
                </MobileCardActions>
              </MobileCard>
            );
          })}
        </MobileList>
      </Card>

      <Card
        title="Convites Pendentes Enviados"
        subtitle="Aguardando aceite dos usuários convidados (validade de 7 dias)."
      >
        {pendingInvites.length === 0 ? (
          <EmptyState
            title="Nenhum convite pendente"
            description="Clique em 'Convidar Conta Existente' para chamar outros usuários cadastrados no Aureon."
          />
        ) : (
          <MobileList style={{ display: 'flex' }}>
            {pendingInvites.map((invite) => (
              <MobileCard key={invite.id}>
                <MobileCardTop>
                  <Identity>
                    <strong>{invite.invited_user.name}</strong>
                    <span>
                      @{invite.invited_user.username}
                      {invite.invited_user.email ? ` · ${invite.invited_user.email}` : ''}
                    </span>
                  </Identity>
                  <RoleBadge $responsible={invite.role === 'responsible'}>
                    {invite.role === 'responsible' ? 'Responsável' : 'Membro'}
                  </RoleBadge>
                </MobileCardTop>
                <MobileCardMeta>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Clock size={13} />
                    Expira em {formatDate(invite.expires_at)}
                  </span>
                </MobileCardMeta>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    disabled={cancelInvite.isPending}
                    onClick={() => void handleCancelInvite(invite.id, invite.invited_user.username)}
                  >
                    <X size={14} />
                    Cancelar Convite
                  </Button>
                </div>
              </MobileCard>
            ))}
          </MobileList>
        )}
      </Card>

      <Card
        title="Identificação da Família"
        subtitle="Altere o nome exibido para todos os membros."
      >
        <RenameRow onSubmit={(e) => void handleRenameSubmit(e)} noValidate>
          <Field>
            <Label htmlFor="rename-family-input">Nome da Família</Label>
            <Input
              id="rename-family-input"
              type="text"
              maxLength={100}
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
            />
          </Field>
          <Button type="submit" disabled={renameFamily.isPending}>
            <Save size={15} />
            {renameFamily.isPending ? 'Salvando...' : 'Salvar Nome'}
          </Button>
        </RenameRow>
        {renameError && <ErrorText style={{ marginTop: 8 }}>{renameError}</ErrorText>}
      </Card>

      <Card title="Zona de Perigo" subtitle="Desvinculação ou encerramento do grupo familiar.">
        <DangerGrid>
          <DangerItem>
            <div>
              <strong>Sair da Família</strong>
              <span>
                {isLastResponsibleWithOthers
                  ? 'Você é o último responsável desta família. Promova outro integrante antes de sair ou exclua a família.'
                  : members.length <= 1
                    ? 'Como você é o único participante, sair dissolverá a família automaticamente. Seus dados pessoais permanecerão intactos.'
                    : 'Você deixará de ter acesso consolidado à família. Seus dados financeiros pessoais permanecem intactos.'}
              </span>
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={isLastResponsibleWithOthers}
              onClick={() => setLeaveOpen(true)}
            >
              <LogOut size={15} />
              Sair da Família
            </Button>
          </DangerItem>

          <DangerItem>
            <div>
              <strong>Excluir Família</strong>
              <span>
                Remove o vínculo familiar de todos os integrantes e cancela convites pendentes.
                Nenhuma conta pessoal nem lançamento financeiro será apagado.
              </span>
            </div>
            <Button
              type="button"
              variant="danger"
              onClick={() => {
                setDeletePassword('');
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              <Trash2 size={15} />
              Excluir Família
            </Button>
          </DangerItem>
        </DangerGrid>
      </Card>

      <InviteMemberModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        onSuccess={(message) => setFeedback({ variant: 'success', message })}
      />

      <CreateMemberAccountModal
        open={createAccountOpen}
        onClose={() => setCreateAccountOpen(false)}
        onSuccess={(message) => setFeedback({ variant: 'success', message })}
      />

      {removeTarget && (
        <ModalBackdrop onClick={() => setRemoveTarget(null)}>
          <ModalCard onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>Remover {removeTarget.name}?</ModalTitle>
              <CloseButton aria-label="Fechar modal" onClick={() => setRemoveTarget(null)}>
                <X size={20} />
              </CloseButton>
            </ModalHeader>

            <WarningBox>
              <AlertTriangle size={18} />
              <span>
                <strong>@{removeTarget.username}</strong> será desvinculado de{' '}
                <strong>{family.name}</strong>. Os gastos, receitas, cartões e investimentos
                pessoais desta conta continuarão intactos.
              </span>
            </WarningBox>

            <ModalFooter style={{ marginTop: 16 }}>
              <Button type="button" variant="secondary" onClick={() => setRemoveTarget(null)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={removeMember.isPending}
                onClick={() => void handleConfirmRemove()}
              >
                <Trash2 size={15} />
                {removeMember.isPending ? 'Removendo...' : 'Confirmar Remoção'}
              </Button>
            </ModalFooter>
          </ModalCard>
        </ModalBackdrop>
      )}

      {leaveOpen && (
        <ModalBackdrop onClick={() => setLeaveOpen(false)}>
          <ModalCard onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>Sair de {family.name}?</ModalTitle>
              <CloseButton aria-label="Fechar modal" onClick={() => setLeaveOpen(false)}>
                <X size={20} />
              </CloseButton>
            </ModalHeader>

            <WarningBox>
              <AlertTriangle size={18} />
              <span>
                O item <strong>Família</strong> será removido do seu menu lateral. Todos os seus
                dados financeiros pessoais continuarão preservados.
              </span>
            </WarningBox>

            <ModalFooter style={{ marginTop: 16 }}>
              <Button type="button" variant="secondary" onClick={() => setLeaveOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={leaveFamily.isPending}
                onClick={() => void handleConfirmLeave()}
              >
                <LogOut size={15} />
                {leaveFamily.isPending ? 'Saindo...' : 'Confirmar Saída'}
              </Button>
            </ModalFooter>
          </ModalCard>
        </ModalBackdrop>
      )}

      {deleteOpen && (
        <ModalBackdrop onClick={() => setDeleteOpen(false)}>
          <ModalCard onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>Excluir {family.name}</ModalTitle>
              <CloseButton aria-label="Fechar modal" onClick={() => setDeleteOpen(false)}>
                <X size={20} />
              </CloseButton>
            </ModalHeader>

            <Form onSubmit={(e) => void handleDeleteFamily(e)} noValidate>
              <WarningBox $danger>
                <AlertTriangle size={18} />
                <span>
                  Esta ação desvincula todos os {members.length} participante(s) da família. As
                  contas de usuário e todos os lançamentos financeiros individuais permanecem 100%
                  intactos.
                </span>
              </WarningBox>

              <Field>
                <Label htmlFor="delete-family-password">Confirme sua senha atual</Label>
                <Input
                  id="delete-family-password"
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                />
              </Field>

              {deleteError && <ErrorText>{deleteError}</ErrorText>}

              <ModalFooter>
                <Button type="button" variant="secondary" onClick={() => setDeleteOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="danger" disabled={deleteFamily.isPending}>
                  <Trash2 size={15} />
                  {deleteFamily.isPending ? 'Excluindo...' : 'Excluir Família'}
                </Button>
              </ModalFooter>
            </Form>
          </ModalCard>
        </ModalBackdrop>
      )}
    </Stack>
  );
}
