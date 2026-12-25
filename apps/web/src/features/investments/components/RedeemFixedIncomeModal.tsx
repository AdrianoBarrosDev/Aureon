import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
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
import { formatCentsToBRL } from '../schemas/investment-form.schema';
import type { FixedIncomeItem } from '../types';

const SummaryBox = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};

  ${({ theme }) => theme.media.xs} {
    grid-template-columns: 1fr;
  }
`;

const SummaryCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const SummaryLabel = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const SummaryValue = styled.strong<{ $income?: boolean }>`
  font-size: 0.9375rem;
  color: ${({ theme, $income }) => ($income ? theme.colors.income : theme.colors.textPrimary)};
  overflow-wrap: anywhere;
`;

const HintText = styled.small`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TotalBox = styled.div`
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.incomeSoft};
  border: 1px solid ${({ theme }) => theme.colors.income};
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textPrimary};

  strong {
    font-size: 1.0625rem;
    color: ${({ theme }) => theme.colors.income};
  }
`;

interface RedeemFixedIncomeModalProps {
  isOpen: boolean;
  item: FixedIncomeItem | null;
  onClose: () => void;
  onConfirm: (payload: { id: string; yield_cents: number; redeem_date: string }) => Promise<void>;
  isSubmitting?: boolean;
}

export function RedeemFixedIncomeModal({
  isOpen,
  item,
  onClose,
  onConfirm,
  isSubmitting = false,
}: RedeemFixedIncomeModalProps) {
  const [yieldReais, setYieldReais] = useState('');
  const [redeemDate, setRedeemDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (item) {
      setYieldReais((item.yield_cents / 100).toFixed(2).replace('.', ','));
      setRedeemDate(new Date().toISOString().slice(0, 10));
      setError(null);
    }
  }, [item]);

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

  if (!isOpen || !item) return null;

  const parsedYieldCents = Math.round(
    (Number(yieldReais.replace(/\./g, '').replace(',', '.')) || 0) * 100,
  );
  const totalCents = item.principal_cents + parsedYieldCents;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totalCents <= 0) {
      setError('O valor total de resgate deve ser maior que zero.');
      return;
    }
    setError(null);
    await onConfirm({
      id: item.id,
      yield_cents: parsedYieldCents,
      redeem_date: redeemDate,
    });
    onClose();
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label={`Resgatar ${item.name}`}
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>Resgatar {item.name}</ModalTitle>
          <CloseButton type="button" onClick={onClose} disabled={isSubmitting} aria-label="Fechar">
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit}>
          <SummaryBox>
            <SummaryCell>
              <SummaryLabel>Valor Aplicado</SummaryLabel>
              <SummaryValue>{formatCentsToBRL(item.principal_cents)}</SummaryValue>
            </SummaryCell>
            <SummaryCell>
              <SummaryLabel>Rendimento Estimado</SummaryLabel>
              <SummaryValue $income>+{formatCentsToBRL(item.yield_cents)}</SummaryValue>
            </SummaryCell>
          </SummaryBox>

          <Field>
            <Label htmlFor="redeem-yield">Rendimento Real (R$)</Label>
            <Input
              id="redeem-yield"
              inputMode="decimal"
              value={yieldReais}
              onChange={(e) => setYieldReais(e.target.value)}
              placeholder="0,00"
            />
            <HintText>Ajuste o rendimento caso haja diferença pela variação da Selic/CDI</HintText>
          </Field>

          <Field>
            <Label htmlFor="redeem-date">Data do Resgate</Label>
            <Input
              id="redeem-date"
              type="date"
              value={redeemDate}
              onChange={(e) => setRedeemDate(e.target.value)}
              required
            />
          </Field>

          <TotalBox>
            <span>Total a receber no Caixa:</span>
            <strong>{formatCentsToBRL(totalCents)}</strong>
          </TotalBox>

          {error && <ErrorText>{error}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Resgatando...' : 'Confirmar Resgate'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
