import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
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

const HeaderTitleGroup = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-width: 0;
`;

const DangerIconBadge = styled.div`
  width: 36px;
  height: 36px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.expenseSoft};
  color: ${({ theme }) => theme.colors.expense};
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
`;

const Message = styled.p`
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.5;

  strong {
    color: ${({ theme }) => theme.colors.textPrimary};
    font-weight: 600;
    overflow-wrap: anywhere;
  }
`;

const ScopeSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const ScopeLabel = styled.span`
  font-size: 0.8125rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const ScopeList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const ScopeOption = styled.label<{ $selected: boolean; $disabled: boolean }>`
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid
    ${({ theme, $selected }) => ($selected ? theme.colors.expense : theme.colors.border)};
  background-color: ${({ theme, $selected }) =>
    $selected ? theme.colors.expenseSoft : theme.colors.surfaceElevated};
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  opacity: ${({ $disabled }) => ($disabled ? 0.6 : 1)};
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:focus-within {
    outline: 2px solid ${({ theme }) => theme.colors.primary};
    outline-offset: 2px;
  }

  &:hover {
    border-color: ${({ theme, $selected, $disabled }) => {
      if ($disabled) return $selected ? theme.colors.expense : theme.colors.border;
      return $selected ? theme.colors.expense : theme.colors.textSecondary;
    }};
  }
`;

const HiddenRadio = styled.input`
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
  pointer-events: none;
`;

const RadioIndicator = styled.span<{ $selected: boolean }>`
  width: 16px;
  height: 16px;
  margin-top: 2px;
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 2px solid
    ${({ theme, $selected }) => ($selected ? theme.colors.expense : theme.colors.textMuted)};
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: border-color 0.15s ease;

  &::after {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: ${({ theme }) => theme.radii.pill};
    background-color: ${({ theme }) => theme.colors.expense};
    transform: scale(${({ $selected }) => ($selected ? 1 : 0)});
    transition: transform 0.15s ease;
  }
`;

const ScopeText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const ScopeTitle = styled.span`
  font-size: 0.875rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textPrimary};
  line-height: 1.3;
`;

const ScopeDescription = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.35;
`;

const ActionsFooter = styled(ModalFooter)`
  padding-top: ${({ theme }) => theme.spacing.xs};
  border-top: 1px solid ${({ theme }) => theme.colors.border};
`;

const RECURRENCE_SCOPES: Array<{
  value: DeleteRecurrenceScope;
  title: string;
  description: string;
}> = [
  {
    value: 'single',
    title: 'Excluir apenas esta',
    description: 'Remove somente este lançamento.',
  },
  {
    value: 'future',
    title: 'Excluir esta e as próximas recorrências',
    description: 'Remove este lançamento e todos os próximos da série.',
  },
  {
    value: 'all',
    title: 'Excluir todas as recorrências',
    description: 'Remove todos os lançamentos desta série, incluindo passados.',
  },
];

export function DeleteConfirmModal({
  isOpen,
  itemLabel,
  hasRecurrence = false,
  isDeleting = false,
  onClose,
  onConfirm,
}: DeleteConfirmModalProps) {
  const [selectedScope, setSelectedScope] = useState<DeleteRecurrenceScope>('single');

  useEffect(() => {
    if (isOpen) {
      setSelectedScope('single');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    await onConfirm(hasRecurrence ? selectedScope : 'single');
    onClose();
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar exclusão"
      onClick={() => {
        if (!isDeleting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <HeaderTitleGroup>
            <DangerIconBadge aria-hidden="true">
              <AlertTriangle size={18} />
            </DangerIconBadge>
            <ModalTitle>Excluir Lançamento</ModalTitle>
          </HeaderTitleGroup>
          <CloseButton
            type="button"
            aria-label="Fechar modal"
            onClick={onClose}
            disabled={isDeleting}
          >
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Message>
          Tem certeza que deseja excluir <strong>{itemLabel}</strong>? Esta ação removerá o
          lançamento e estornará o impacto no fluxo de caixa.
        </Message>

        {hasRecurrence && (
          <ScopeSection>
            <ScopeLabel>Opções de recorrência</ScopeLabel>
            <ScopeList role="radiogroup" aria-label="Opções de recorrência">
              {RECURRENCE_SCOPES.map((option) => {
                const isSelected = selectedScope === option.value;
                return (
                  <ScopeOption
                    key={option.value}
                    $selected={isSelected}
                    $disabled={isDeleting}
                  >
                    <HiddenRadio
                      type="radio"
                      name="delete-recurrence-scope"
                      value={option.value}
                      checked={isSelected}
                      disabled={isDeleting}
                      onChange={() => setSelectedScope(option.value)}
                    />
                    <RadioIndicator $selected={isSelected} aria-hidden="true" />
                    <ScopeText>
                      <ScopeTitle>{option.title}</ScopeTitle>
                      <ScopeDescription>{option.description}</ScopeDescription>
                    </ScopeText>
                  </ScopeOption>
                );
              })}
            </ScopeList>
          </ScopeSection>
        )}

        <ActionsFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isDeleting}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? 'Excluindo...' : 'Excluir'}
          </Button>
        </ActionsFooter>
      </ModalCard>
    </ModalBackdrop>
  );
}
