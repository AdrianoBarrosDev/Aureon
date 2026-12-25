import { useState, type FormEvent } from 'react';
import { UserPlus, X } from 'lucide-react';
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
  RowFields,
  Select,
} from '../../finance/components/modal-styles';
import { useFamilyMutations } from '../hooks/useFamilyMutations';
import type { FamilyRole } from '../types';

export interface CreateMemberAccountModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const USERNAME_REGEX = /^[a-zA-Z0-9._-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const HintBox = styled.p`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.45;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

export function CreateMemberAccountModal({
  open,
  onClose,
  onSuccess,
}: CreateMemberAccountModalProps) {
  const { createMemberAccount } = useFamilyMutations();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [familyRole, setFamilyRole] = useState<FamilyRole>('member');
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setError(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError('O nome deve ter ao menos 2 caracteres.');
      return;
    }
    if (
      trimmedUsername.length < 3 ||
      trimmedUsername.length > 32 ||
      !USERNAME_REGEX.test(trimmedUsername)
    ) {
      setError(
        'Usuário deve ter entre 3 e 32 caracteres (letras, números, ponto, traço ou sublinhado).',
      );
      return;
    }
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      setError('Informe um e-mail válido.');
      return;
    }
    if (password.length < 6) {
      setError('A senha deve ter no mínimo 6 caracteres.');
      return;
    }

    try {
      const res = await createMemberAccount.mutateAsync({
        name: trimmedName,
        username: trimmedUsername,
        email: trimmedEmail || null,
        password,
        familyRole,
      });

      setName('');
      setUsername('');
      setEmail('');
      setPassword('');
      setFamilyRole('member');
      onSuccess(`Conta @${res.member.username} criada e vinculada à família.`);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Erro ao criar conta na família.');
    }
  };

  return (
    <ModalBackdrop onClick={handleClose}>
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <UserPlus size={18} />
            Criar Nova Conta na Família
          </ModalTitle>
          <CloseButton aria-label="Fechar modal" onClick={handleClose}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={(e) => void handleSubmit(e)} noValidate>
          <RowFields>
            <Field>
              <Label htmlFor="family-new-name">Nome completo</Label>
              <Input
                id="family-new-name"
                type="text"
                placeholder="Ex.: Lucas Silva"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="family-new-username">Nome de usuário</Label>
              <Input
                id="family-new-username"
                type="text"
                placeholder="ex.: lucas.silva"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </Field>
          </RowFields>

          <RowFields>
            <Field>
              <Label htmlFor="family-new-email">E-mail (opcional)</Label>
              <Input
                id="family-new-email"
                type="email"
                placeholder="lucas@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field>
              <Label htmlFor="family-new-password">Senha inicial</Label>
              <Input
                id="family-new-password"
                type="password"
                placeholder="Mínimo 6 caracteres"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
          </RowFields>

          <Field>
            <Label htmlFor="family-new-role">Papel na Família</Label>
            <Select
              id="family-new-role"
              value={familyRole}
              onChange={(e) => setFamilyRole(e.target.value as FamilyRole)}
            >
              <option value="member">Membro (gerencia apenas a própria conta)</option>
              <option value="responsible">
                Responsável (acompanha os dados consolidados da família e gerencia membros)
              </option>
            </Select>
          </Field>

          <HintBox>
            A nova conta nasce com categorias padrão próprias, login independente e já vinculada a
            esta família.
          </HintBox>

          {error && <ErrorText>{error}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={handleClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createMemberAccount.isPending}>
              <UserPlus size={15} />
              {createMemberAccount.isPending ? 'Criando...' : 'Criar Conta'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
