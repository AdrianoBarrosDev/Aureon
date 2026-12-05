import { useState, type FormEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import {
  CloseButton,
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
  onConfirmRestore: (filename: string) => Promise<void>;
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

  if (!backup) return null;

  const isMatched = confirmText.trim() === CONFIRM_WORD;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isMatched || isRestoring) return;
    await onConfirmRestore(backup.filename);
    setConfirmText('');
  };

  const handleClose = () => {
    setConfirmText('');
    onClose();
  };

  return (
    <ModalBackdrop onClick={handleClose}>
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>Restaurar Banco de Dados</ModalTitle>
          <CloseButton aria-label="Fechar modal" onClick={handleClose}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <WarningBox>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            Você está prestes a substituir o banco de dados atual pelo arquivo{' '}
            <strong>{backup.filename}</strong>. Um backup preventivo automático será criado antes
            da substituição.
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

          <Actions>
            <Button variant="secondary" onClick={handleClose} disabled={isRestoring}>
              Cancelar
            </Button>
            <Button type="submit" variant="danger" disabled={!isMatched || isRestoring}>
              {isRestoring ? 'Restaurando...' : 'Confirmar Restauração'}
            </Button>
          </Actions>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
