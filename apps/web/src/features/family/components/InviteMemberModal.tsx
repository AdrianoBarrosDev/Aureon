import { useState, type FormEvent } from 'react';
import { Mail, Send, X } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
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
  Select,
} from '../../finance/components/modal-styles';
import { useFamilyMutations } from '../hooks/useFamilyMutations';
import type { FamilyRole } from '../types';

export interface InviteMemberModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const HintBox = styled.p`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.45;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

export function InviteMemberModal({ open, onClose, onSuccess }: InviteMemberModalProps) {
  const { createInvite } = useFamilyMutations();
  const [identifier, setIdentifier] = useState('');
  const [role, setRole] = useState<FamilyRole>('member');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setError(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      setError('Informe o nome de usuário ou e-mail da conta.');
      return;
    }

    try {
      const res = await createInvite.mutateAsync({ identifier: trimmed, role });
      setIdentifier('');
      setRole('member');
      onSuccess(`Convite enviado para @${res.invite.invited_user.username} (válido por 7 dias).`);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Erro ao enviar convite.');
    }
  };

  return (
    <ModalBackdrop onClick={handleClose}>
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Mail size={18} />
            Convidar Conta Existente
          </ModalTitle>
          <CloseButton aria-label="Fechar modal" onClick={handleClose}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={(e) => void handleSubmit(e)} noValidate>
          <Field>
            <Label htmlFor="invite-identifier">Nome de usuário ou e-mail</Label>
            <Input
              id="invite-identifier"
              type="text"
              placeholder="ex.: maria.silva ou maria@email.com"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
            />
          </Field>

          <Field>
            <Label htmlFor="invite-role">Papel na Família</Label>
            <Select
              id="invite-role"
              value={role}
              onChange={(e) => setRole(e.target.value as FamilyRole)}
            >
              <option value="member">Membro (vê apenas os próprios dados)</option>
              <option value="responsible">
                Responsável (visão consolidada somente leitura da família e gestão)
              </option>
            </Select>
          </Field>

          <HintBox>
            A pessoa convidada receberá uma notificação em <strong>Ajustes → Conta Família</strong>{' '}
            e precisará aceitar explicitamente o convite para entrar na família.
          </HintBox>

          {error && <ErrorText>{error}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={handleClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createInvite.isPending}>
              <Send size={15} />
              {createInvite.isPending ? 'Enviando...' : 'Enviar Convite'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
