import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  Mail,
  Shield,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { ApiClientError } from '../../../services/api-client';
import { ErrorText, Field, Input, Label } from '../../finance/components/modal-styles';
import { useFamilyMutations } from '../hooks/useFamilyMutations';
import type { FamilyInviteReceived } from '../types';

export interface FamilyOnboardingViewProps {
  pendingInvites: FamilyInviteReceived[];
}

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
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

const InvitesList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const InviteCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const InviteHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
`;

const InviteTitle = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;

  strong {
    font-size: 1rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  span {
    font-size: 0.8125rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

const RoleBadge = styled.span<{ $responsible: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.75rem;
  font-weight: 700;
  background-color: ${({ theme, $responsible }) =>
    $responsible ? theme.colors.accentSoft : theme.colors.surface};
  color: ${({ theme, $responsible }) =>
    $responsible ? theme.colors.primary : theme.colors.textSecondary};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const PrivacyNotice = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.warningSoft};
  border: 1px solid ${({ theme }) => theme.colors.warning};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.8125rem;
  line-height: 1.5;

  svg {
    flex-shrink: 0;
    color: ${({ theme }) => theme.colors.warning};
    margin-top: 2px;
  }
`;

const InviteActions = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;

  ${({ theme }) => theme.media.mobile} {
    & > button {
      flex: 1;
    }
  }
`;

const CreateForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const FormActions = styled.div`
  display: flex;
  justify-content: flex-end;

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const BenefitsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 12px;
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

const BenefitItem = styled.div`
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  display: flex;
  flex-direction: column;
  gap: 4px;

  strong {
    font-size: 0.875rem;
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  span {
    font-size: 0.8125rem;
    color: ${({ theme }) => theme.colors.textSecondary};
    line-height: 1.45;
  }
`;

function formatExpires(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

export function FamilyOnboardingView({ pendingInvites }: FamilyOnboardingViewProps) {
  const navigate = useNavigate();
  const { createFamily, acceptInvite, declineInvite } = useFamilyMutations();

  const [familyName, setFamilyName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleCreateFamily = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);

    const trimmed = familyName.trim();
    if (trimmed.length < 2) {
      setFormError('Informe um nome com ao menos 2 caracteres para a família.');
      return;
    }

    try {
      await createFamily.mutateAsync({ name: trimmed });
      void navigate('/family', { replace: true });
    } catch (error) {
      setFormError(getErrorMessage(error, 'Erro ao criar família.'));
    }
  };

  const handleAccept = async (inviteId: string) => {
    setFeedback(null);
    try {
      await acceptInvite.mutateAsync(inviteId);
      void navigate('/family', { replace: true });
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: getErrorMessage(error, 'Não foi possível aceitar o convite.'),
      });
    }
  };

  const handleDecline = async (inviteId: string) => {
    setFeedback(null);
    try {
      await declineInvite.mutateAsync(inviteId);
      setFeedback({
        variant: 'success',
        message: 'Convite recusado com sucesso.',
      });
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: getErrorMessage(error, 'Não foi possível recusar o convite.'),
      });
    }
  };

  const isInviteBusy = acceptInvite.isPending || declineInvite.isPending;

  return (
    <Stack>
      {feedback && (
        <Banner $variant={feedback.variant}>
          {feedback.variant === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{feedback.message}</span>
        </Banner>
      )}

      {pendingInvites.length > 0 && (
        <Card
          title="Convites Pendentes"
          subtitle="Você foi convidado para participar de uma família no Aureon."
        >
          <InvitesList>
            {pendingInvites.map((invite) => {
              const isResponsible = invite.role === 'responsible';
              return (
                <InviteCard key={invite.id}>
                  <InviteHeader>
                    <InviteTitle>
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Mail size={16} />
                        {invite.family_name}
                      </strong>
                      <span>
                        Convidado por{' '}
                        {invite.invited_by
                          ? `${invite.invited_by.name} (@${invite.invited_by.username})`
                          : 'um responsável'}{' '}
                        · Válido até {formatExpires(invite.expires_at)}
                      </span>
                    </InviteTitle>

                    <RoleBadge $responsible={isResponsible}>
                      {isResponsible ? <Shield size={12} /> : <UserCheck size={12} />}
                      {isResponsible ? 'Responsável' : 'Membro'}
                    </RoleBadge>
                  </InviteHeader>

                  <PrivacyNotice>
                    <Eye size={16} />
                    <span>
                      <strong>Aviso de privacidade:</strong> ao aceitar este convite, os{' '}
                      <strong>Responsáveis</strong> da família poderão visualizar (em modo somente
                      leitura) seus gastos, receitas, cartões de crédito/VR, investimentos,
                      proventos e dashboard consolidado. Ninguém poderá alterar nem excluir seus
                      lançamentos, e você poderá sair da família a qualquer momento.
                    </span>
                  </PrivacyNotice>

                  <InviteActions>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isInviteBusy}
                      onClick={() => void handleDecline(invite.id)}
                    >
                      <X size={15} />
                      Recusar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isInviteBusy}
                      onClick={() => void handleAccept(invite.id)}
                    >
                      <Check size={15} />
                      {acceptInvite.isPending ? 'Aceitando...' : 'Aceitar Convite'}
                    </Button>
                  </InviteActions>
                </InviteCard>
              );
            })}
          </InvitesList>
        </Card>
      )}

      <Card
        title="Criar Nova Família"
        subtitle="Organize um núcleo familiar e acompanhe gastos e patrimônio de forma consolidada."
      >
        <BenefitsGrid>
          <BenefitItem>
            <strong>Responsáveis (1 ou mais)</strong>
            <span>
              Visualizam dashboard, finanças, cartões, investimentos e proventos consolidados de
              todos os membros em modo somente leitura.
            </span>
          </BenefitItem>
          <BenefitItem>
            <strong>Membros com autonomia</strong>
            <span>
              Cada participante mantém suas contas, categorias, cartões e telas pessoais 100%
              individuais e isoladas.
            </span>
          </BenefitItem>
          <BenefitItem>
            <strong>Privacidade garantida</strong>
            <span>
              Contas existentes só entram após aceitar o convite, e sair da família preserva
              integralmente todos os dados pessoais.
            </span>
          </BenefitItem>
        </BenefitsGrid>

        <CreateForm onSubmit={(e) => void handleCreateFamily(e)} noValidate>
          <Field>
            <Label htmlFor="family-name-input">Nome da Família</Label>
            <Input
              id="family-name-input"
              type="text"
              placeholder="Ex.: Família Silva"
              maxLength={100}
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
            />
          </Field>

          {formError && <ErrorText>{formError}</ErrorText>}

          <FormActions>
            <Button type="submit" disabled={createFamily.isPending}>
              <Users size={16} />
              {createFamily.isPending ? 'Criando família...' : 'Criar Família'}
            </Button>
          </FormActions>
        </CreateForm>
      </Card>
    </Stack>
  );
}
