import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { X } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { formatCentsToBRL } from '../schemas/investment-form.schema';
import type { FixedIncomeItem } from '../types';

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
`;

const Dialog = styled.div`
  width: 100%;
  max-width: 440px;
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 16px;
  padding: 24px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.25);
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  h3 {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 700;
  }
`;

const CloseBtn = styled.button`
  background: transparent;
  border: none;
  color: inherit;
  cursor: pointer;
  padding: 4px;
  display: flex;
  align-items: center;
`;

const FieldLabel = styled.label`
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 0.875rem;
  font-weight: 500;
  input {
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid ${({ theme }) => theme.colors.border};
    background: ${({ theme }) => theme.colors.surfaceElevated};
    color: ${({ theme }) => theme.colors.textPrimary};
    font-size: 0.9375rem;
  }
  small {
    font-size: 0.75rem;
    opacity: 0.7;
    font-weight: 400;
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
    <Backdrop role="dialog" aria-modal="true" onClick={onClose}>
      <Dialog onClick={(e) => e.stopPropagation()}>
        <Header>
          <h3>Resgatar {item.name}</h3>
          <CloseBtn type="button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </CloseBtn>
        </Header>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.75rem',
            padding: '0.75rem',
            borderRadius: '8px',
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <div>
            <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>Valor Aplicado</div>
            <strong>{formatCentsToBRL(item.principal_cents)}</strong>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>Rendimento Estimado</div>
            <strong style={{ color: '#16A34A' }}>+{formatCentsToBRL(item.yield_cents)}</strong>
          </div>
        </div>

        <FieldLabel>
          Rendimento Real (R$)
          <input
            value={yieldReais}
            onChange={(e) => setYieldReais(e.target.value)}
            placeholder="0,00"
          />
          <small>Ajuste o rendimento caso haja diferença pela variação da Selic/CDI</small>
        </FieldLabel>

        <FieldLabel>
          Data do Resgate
          <input
            type="date"
            value={redeemDate}
            onChange={(e) => setRedeemDate(e.target.value)}
            required
          />
        </FieldLabel>

        <div
          style={{
            padding: '0.75rem',
            borderRadius: '8px',
            background: 'rgba(22, 163, 74, 0.1)',
            border: '1px solid rgba(22, 163, 74, 0.3)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: '0.875rem' }}>Total a receber no Caixa:</span>
          <strong style={{ fontSize: '1.125rem', color: '#16A34A' }}>
            {formatCentsToBRL(totalCents)}
          </strong>
        </div>

        {error && <div style={{ color: '#EF4444', fontSize: '0.875rem' }}>{error}</div>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Resgatando...' : 'Confirmar Resgate'}
          </Button>
        </div>
      </form>
      </Dialog>
    </Backdrop>
  );
}
