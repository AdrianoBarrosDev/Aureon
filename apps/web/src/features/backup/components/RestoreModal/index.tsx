import { useState, type FormEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import {
  CloseButton,
  ErrorText,
  Field,
  Form,
  Input,
  Label,
  ModalBackdrop,
  ModalCard,
  ModalHeader,
  ModalTitle,
} from '../../../finance/components/modal-styles';
import type { BackupInfo } from '../../types';

export interface RestoreModalProps {
  backup: BackupInfo | null;
  isRestoring: boolean;
  onClose: () => void;
  onConfirmRestore: (filename: string, currentPassword: string) => Promise<void>;
}

const WarningBox = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.warningSoft};
  color: ${({ theme }) => theme.colors.warning};
  font-size: 0.875rem;
  line-height: 1.45;
`;

const Actions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const CONFIRM_WORD = 'CONFIRMAR';

export function RestoreModal({
  backup,
  isRestoring,
  onClose,
  onConfirmRestore,
}: RestoreModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!backup) return null;

  const isMatched = confirmText.trim() === CONFIRM_WORD;
  const canSubmit = isMatched && currentPassword.length > 0 && !isRestoring;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isMatched) {
      setError(`Digite ${CONFIRM_WORD} para confirmar a restauração.`);
      return;
    }
    if (!currentPassword) {
      setError('Informe sua senha atual para confirmar a restauração.');
      return;
    }
    if (isRestoring) return;

    try {
      await onConfirmRestore(backup.filename, currentPassword);
      setConfirmText('');
      setCurrentPassword('');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao restaurar backup.');
    }
  };

  const handleClose = () => {
    if (isRestoring) return;
    setConfirmText('');
    setCurrentPassword('');
    setError(null);
    onClose();
  };

  return (
    <ModalBackdrop onClick={handleClose}>
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>Restaurar Banco de Dados</ModalTitle>
          <CloseButton aria-label="Fechar modal" onClick={handleClose} disabled={isRestoring}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <WarningBox>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            Você está prestes a substituir o banco de dados inteiro (todos os usuários) pelo
            arquivo <strong>{backup.filename}</strong>. Um backup preventivo automático será criado
            antes da substituição.
          </div>
        </WarningBox>

        <Form onSubmit={(e) => void handleSubmit(e)}>
          <Field>
            <Label htmlFor="restore-confirm-input">
              Digite <strong>{CONFIRM_WORD}</strong> para prosseguir:
            </Label>
            <Input
              id="restore-confirm-input"
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={CONFIRM_WORD}
              autoFocus
            />
          </Field>

          <Field>
            <Label htmlFor="restore-password-input">Confirme com a sua senha atual:</Label>
            <Input
              id="restore-password-input"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Sua senha de administrador"
            />
          </Field>

          {error && <ErrorText>{error}</ErrorText>}

          <Actions>
            <Button type="button" variant="secondary" onClick={handleClose} disabled={isRestoring}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger" disabled={!canSubmit}>
              {isRestoring ? 'Restaurando...' : 'Confirmar Restauração'}
            </Button>
          </Actions>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
