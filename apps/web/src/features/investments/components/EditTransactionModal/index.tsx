import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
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
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '../../../finance/components/modal-styles';
import {
  formatCentsToBRL,
  formatCentsToBrlInput,
  parseBrlInputToCents,
} from '../../schemas/investment-form.schema';
import type { InvestmentTransactionWithAsset } from '../../types';

export interface EditTransactionModalProps {
  isOpen: boolean;
  transaction: InvestmentTransactionWithAsset | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (id: string, payload: { transaction_date: string; fees_cents: number }) => Promise<void>;
}

const InfoRow = styled.div`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
`;

export function EditTransactionModal({
  isOpen,
  transaction,
  isSubmitting = false,
  onClose,
  onSubmit,
}: EditTransactionModalProps) {
  const [date, setDate] = useState('');
  const [fees, setFees] = useState('0,00');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !transaction) return;
    setDate(transaction.transaction_date);
    setFees(formatCentsToBrlInput(transaction.fees_cents));
    setError(null);
  }, [isOpen, transaction]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !transaction) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Informe uma data válida.');
      return;
    }
    const feesCents = parseBrlInputToCents(fees);
    if (!Number.isFinite(feesCents) || feesCents < 0) {
      setError('Informe um valor de taxa válido (>= 0).');
      return;
    }
    try {
      await onSubmit(transaction.id, { transaction_date: date, fees_cents: feesCents });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar operação');
    }
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label="Editar operação"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>Editar Operação — {transaction.ticker}</ModalTitle>
          <CloseButton type="button" onClick={onClose} disabled={isSubmitting} aria-label="Fechar">
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit}>
          <InfoRow>
            <strong>{transaction.transaction_type === 'buy' ? 'Compra' : 'Venda'}</strong> de{' '}
            {transaction.quantity.toLocaleString('pt-BR')} un. a{' '}
            {formatCentsToBRL(transaction.unit_price_cents)}
          </InfoRow>

          <Field>
            <Label htmlFor="edit-tx-date">Data da Operação</Label>
            <Input
              id="edit-tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </Field>

          <Field>
            <Label htmlFor="edit-tx-fees">Taxas / Corretagem (R$)</Label>
            <Input
              id="edit-tx-fees"
              type="text"
              inputMode="decimal"
              value={fees}
              onChange={(e) => setFees(e.target.value)}
              placeholder="0,00"
            />
          </Field>

          {error && <ErrorText>{error}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : 'Salvar'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
