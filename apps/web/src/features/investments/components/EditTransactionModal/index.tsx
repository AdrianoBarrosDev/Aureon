import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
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

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 60;
  background-color: rgba(2, 6, 23, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${({ theme }) => theme.spacing.md};
`;

const ModalCard = styled.div`
  width: 100%;
  max-width: 440px;
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.lg};
  box-shadow: ${({ theme }) => theme.shadows.card};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

const Title = styled.h2`
  font-size: 1.125rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const CloseBtn = styled.button`
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;
  padding: 4px;
  display: inline-flex;
  align-items: center;
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Label = styled.label`
  font-size: 0.8125rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const Input = styled.input`
  height: 40px;
  padding: 0 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.9375rem;
`;

const InfoRow = styled.div`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
`;

const ErrorText = styled.p`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.expense};
`;

const Footer = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-top: ${({ theme }) => theme.spacing.sm};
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
    <Backdrop role="dialog" aria-modal="true" aria-label="Editar operação">
      <ModalCard>
        <Header>
          <Title>Editar Operação — {transaction.ticker}</Title>
          <CloseBtn type="button" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </CloseBtn>
        </Header>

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
              value={fees}
              onChange={(e) => setFees(e.target.value)}
              placeholder="0,00"
            />
          </Field>

          {error && <ErrorText>{error}</ErrorText>}

          <Footer>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : 'Salvar'}
            </Button>
          </Footer>
        </Form>
      </ModalCard>
    </Backdrop>
  );
}
