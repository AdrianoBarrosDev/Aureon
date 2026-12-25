import Decimal from 'decimal.js';
import { AlertTriangle, CheckCircle2, Clock, Wifi } from 'lucide-react';
import styled from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import type { CreditCardBrand, CreditCardWithSummary } from '../../types';

export interface CreditCardVisualProps {
  card: CreditCardWithSummary;
  privacyMode?: boolean;
  selected?: boolean;
  isPaying?: boolean;
  onSelect?: () => void;
  onPayInvoice?: () => void;
}

const BRAND_LABELS: Record<CreditCardBrand, string> = {
  mastercard: 'Mastercard',
  visa: 'Visa',
  elo: 'Elo',
  amex: 'Amex',
  vr: 'VR',
  other: 'Cartão',
};

const CardShell = styled.div<{ $baseColor?: string; $selected?: boolean; $clickable?: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  padding: 20px;
  border-radius: 20px;
  color: #ffffff;
  background: ${({ $baseColor }) =>
    $baseColor && $baseColor !== '#133C2E'
      ? `linear-gradient(135deg, ${$baseColor} 0%, #0F2E23 100%)`
      : 'linear-gradient(135deg, #133C2E 0%, #1D5441 100%)'};
  box-shadow: ${({ $selected }) =>
    $selected
      ? '0 12px 28px rgba(19, 60, 46, 0.28), 0 0 0 3px #B9F36B'
      : '0 10px 24px rgba(19, 60, 46, 0.18)'};
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  transition: transform 0.15s ease, box-shadow 0.15s ease;
  overflow: hidden;
  min-height: 215px;

  ${({ theme }) => theme.media.mobile} {
    padding: 16px;
    min-height: 205px;
    gap: 12px;
  }

  &:hover {
    transform: ${({ $clickable }) => ($clickable ? 'translateY(-2px)' : 'none')};
  }

  &:active {
    transform: ${({ $clickable }) => ($clickable ? 'scale(0.99)' : 'none')};
  }
`;

const TopRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
`;

const BrandTag = styled.span`
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: rgba(255, 255, 255, 0.85);
`;

const RightIcons = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
`;

const AlertPill = styled.span<{ $status: 'paid' | 'overdue' | 'due_soon' | 'open' }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 9999px;
  font-size: 0.6875rem;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
  background-color: ${({ $status }) => {
    if ($status === 'overdue') return '#DC2626';
    if ($status === 'due_soon') return '#F59E0B';
    if ($status === 'paid') return '#B9F36B';
    return 'rgba(255, 255, 255, 0.16)';
  }};
  color: ${({ $status }) => {
    if ($status === 'paid') return '#133C2E';
    if ($status === 'due_soon') return '#112A22';
    return '#FFFFFF';
  }};
`;

const MiddleRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

const CardName = styled.div`
  font-size: 1rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;

  & > span:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const LastFour = styled.span`
  font-size: 0.8125rem;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.75);
  letter-spacing: 0.08em;
  white-space: nowrap;
  flex-shrink: 0;
`;

const InvoiceLabel = styled.span`
  font-size: 0.75rem;
  color: rgba(255, 255, 255, 0.72);
  margin-top: 4px;
`;

const InvoiceAmount = styled.div<{ $negative?: boolean }>`
  font-size: clamp(1.25rem, 5vw, 1.5rem);
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: ${({ $negative }) => ($negative ? '#FCA5A5' : '#FFFFFF')};
`;

const LimitSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 5px;
`;

const LimitCaption = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.6875rem;
  color: rgba(255, 255, 255, 0.75);
`;

const LimitBarTrack = styled.div`
  width: 100%;
  height: 6px;
  border-radius: 9999px;
  background-color: rgba(255, 255, 255, 0.16);
  overflow: hidden;
`;

const LimitBarFill = styled.div<{ $percent: number; $high: boolean }>`
  height: 100%;
  width: ${({ $percent }) => `${Math.min(100, Math.max(0, $percent))}%`};
  border-radius: 9999px;
  background-color: ${({ $high }) => ($high ? '#F59E0B' : '#B9F36B')};
  transition: width 0.25s ease;
`;

const BottomRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
`;

const DatesGroup = styled.div`
  display: flex;
  gap: 14px;
  font-size: 0.6875rem;
  color: rgba(255, 255, 255, 0.78);

  strong {
    display: block;
    font-size: 0.75rem;
    color: #ffffff;
  }
`;

const PayButton = styled.button`
  padding: 6px 12px;
  border-radius: 9999px;
  border: none;
  background-color: #b9f36b;
  color: #133c2e;
  font-size: 0.75rem;
  font-weight: 700;
  cursor: pointer;
  transition: filter 0.15s ease;

  ${({ theme }) => theme.media.mobile} {
    min-height: 40px;
    padding: 8px 14px;
    font-size: 0.8125rem;
  }

  &:hover:not(:disabled) {
    filter: brightness(0.95);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

function formatShortDate(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  return `${d}/${m}`;
}

function formatCents(cents: number): string {
  return formatCurrency(new Decimal(cents).div(100).toNumber());
}

export function CreditCardVisual({
  card,
  privacyMode = false,
  selected = false,
  isPaying = false,
  onSelect,
  onPayInvoice,
}: CreditCardVisualProps) {
  const { current_invoice: inv } = card;
  const isVr = card.brand === 'vr';
  const isNegativeVr = isVr && card.available_limit_cents < 0;
  const usedPercent =
    card.limit_cents > 0 ? Math.round((card.used_limit_cents / card.limit_cents) * 100) : 0;

  const pillStatus: 'paid' | 'overdue' | 'due_soon' | 'open' = isVr
    ? isNegativeVr
      ? 'overdue'
      : 'paid'
    : inv.alert_status;

  const alertText = isVr
    ? isNegativeVr
      ? 'Saldo negativo'
      : 'Benefício VR'
    : inv.alert_status === 'paid'
      ? 'Paga'
      : inv.alert_status === 'overdue'
        ? `Vencida (${Math.abs(inv.days_until_due)}d)`
        : inv.alert_status === 'due_soon'
          ? inv.days_until_due === 0
            ? 'Vence hoje'
            : `Vence em ${inv.days_until_due}d`
          : 'Aberta';

  return (
    <CardShell
      $baseColor={card.color}
      $selected={selected}
      $clickable={Boolean(onSelect)}
      onClick={onSelect}
    >
      <TopRow>
        <BrandTag>{BRAND_LABELS[card.brand]}</BrandTag>
        <RightIcons>
          <AlertPill $status={pillStatus}>
            {pillStatus === 'paid' ? (
              <CheckCircle2 size={12} />
            ) : pillStatus === 'open' ? (
              <Clock size={12} />
            ) : (
              <AlertTriangle size={12} />
            )}
            {alertText}
          </AlertPill>
          <Wifi size={18} style={{ transform: 'rotate(90deg)', opacity: 0.8 }} />
        </RightIcons>
      </TopRow>

      <MiddleRow>
        <CardName>
          <span>{card.name}</span>
          <LastFour>•••• {card.last_four}</LastFour>
        </CardName>
        <InvoiceLabel>
          {isVr ? 'Saldo disponível' : `Fatura atual (${inv.competence_month})`}
        </InvoiceLabel>
        <InvoiceAmount $negative={isNegativeVr}>
          {privacyMode
            ? 'R$ ••••••'
            : formatCents(isVr ? card.available_limit_cents : inv.total_cents)}
        </InvoiceAmount>
      </MiddleRow>

      <LimitSection>
        <LimitBarTrack
          title={
            isVr
              ? `Gastos no mês: ${usedPercent}% da recarga mensal`
              : `Limite utilizado: ${usedPercent}%`
          }
        >
          <LimitBarFill $percent={usedPercent} $high={isNegativeVr || usedPercent >= 80} />
        </LimitBarTrack>
        <LimitCaption>
          <span>{isVr ? 'Uso da recarga mensal' : 'Limite utilizado'}</span>
          <strong>{privacyMode ? '••%' : `${usedPercent}%`}</strong>
        </LimitCaption>
      </LimitSection>

      <BottomRow>
        {isVr ? (
          <DatesGroup>
            <div>
              GASTOS NO MÊS
              <strong>{privacyMode ? 'R$ •••' : formatCents(inv.total_cents)}</strong>
            </div>
            <div>
              RECARGA
              <strong>Dia {card.recharge_day ?? 1}</strong>
            </div>
          </DatesGroup>
        ) : (
          <DatesGroup>
            <div>
              FECH.
              <strong>{formatShortDate(inv.closing_date)}</strong>
            </div>
            <div>
              VENC.
              <strong>{formatShortDate(inv.due_date)}</strong>
            </div>
          </DatesGroup>
        )}

        {!isVr && onPayInvoice && inv.status === 'open' && inv.total_cents > 0 && (
          <PayButton
            type="button"
            disabled={isPaying}
            onClick={(e) => {
              e.stopPropagation();
              onPayInvoice();
            }}
          >
            {isPaying ? 'Pagando...' : 'Marcar como paga'}
          </PayButton>
        )}
      </BottomRow>
    </CardShell>
  );
}
