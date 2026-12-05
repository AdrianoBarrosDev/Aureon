import { X } from 'lucide-react';
import styled from 'styled-components';
import type { DeleteRecurrenceScope } from '../../types';
import { Button } from '../../../../components/common/Button';
import {
  CloseButton,
  ModalBackdrop,
  ModalCard,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '../modal-styles';

export interface DeleteConfirmModalProps {
  isOpen: boolean;
  itemLabel: string;
  hasRecurrence?: boolean;
  isDeleting?: boolean;
  onClose: () => void;
  onConfirm: (scope: DeleteRecurrenceScope) => Promise<void>;
}

const Message = styled.p`
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.5;
`;

export function DeleteConfirmModal({
  isOpen,
  itemLabel,
  hasRecurrence = false,
  isDeleting = false,
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  if (!isOpen) return null;

  const handleConfirm = async (scope: DeleteRecurrenceScope) => {
    await onConfirm(scope);
    onClose();
  };

  return (
    <ModalBackdrop role="dialog" aria-modal="true" aria-label="Confirmar exclusão">
      <ModalCard>
        <ModalHeader>
          <ModalTitle>Excluir Lançamento</ModalTitle>
          <CloseButton type="button" aria-label="Fechar modal" onClick={onClose}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Message>
          Tem certeza que deseja excluir <strong>{itemLabel}</strong>? Esta ação removerá o
          lançamento e estornará o impacto no fluxo de caixa.
        </Message>

        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting}>
            Cancelar
          </Button>
          {hasRecurrence ? (
            <>
              <Button
                type="button"
                variant="secondary"
                onClick={() => handleConfirm('single')}
                disabled={isDeleting}
              >
                {isDeleting ? 'Excluindo...' : 'Excluir apenas esta'}
              </Button>
              <Button
                type="button"
                variant="danger"
                onClick={() => handleConfirm('all')}
                disabled={isDeleting}
              >
                {isDeleting ? 'Excluindo...' : 'Excluir todas as recorrências'}
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="danger"
              onClick={() => handleConfirm('single')}
              disabled={isDeleting}
            >
              {isDeleting ? 'Excluindo...' : 'Excluir'}
            </Button>
          )}
        </ModalFooter>
      </ModalCard>
    </ModalBackdrop>
  );
}
