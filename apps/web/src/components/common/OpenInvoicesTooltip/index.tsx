import { useEffect, useId, useRef, useState } from 'react';
import Decimal from 'decimal.js';
import styled from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import type { OpenInvoiceCardBreakdown } from '../../../features/finance/types';

export interface OpenInvoicesTooltipProps {
  breakdown?: OpenInvoiceCardBreakdown[];
  cashBalanceCents: number;
  openInvoicesTotalCents: number;
  freeAfterInvoicesCents: number;
}

const Wrapper = styled.span`
  position: relative;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
`;

const TriggerButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 0.6875rem;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.15s ease;

  &:hover,
  &:focus-visible {
    border-color: ${({ theme }) => theme.colors.primary};
    background-color: ${({ theme }) => theme.colors.primary};
    color: ${({ theme }) => theme.colors.onPrimary};
    outline: none;
  }
`;

const Popover = styled.div`
  position: absolute;
  left: 50%;
  top: calc(100% + 8px);
  transform: translateX(-50%);
  z-index: 60;
  width: 310px;
  max-width: min(310px, calc(100vw - 32px));
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  box-shadow: 0 12px 28px rgba(17, 42, 34, 0.14);
  padding: 12px;
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.75rem;
  text-align: left;
  white-space: normal;
`;

const PopoverHeader = styled.div`
  font-size: 0.75rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`;

const CardsScroll = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 220px;
  overflow-y: auto;
  padding-right: 2px;
`;

const CardGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const CardGroupHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.primary};
`;

const ExpenseRow = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  padding-left: 8px;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const ExpenseLabel = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ExpenseMeta = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 0.6875rem;
  margin-left: 4px;
`;

const ExpenseValue = styled.span`
  flex-shrink: 0;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.expense};
`;

const EmptyMessage = styled.p`
  margin: 4px 0 8px;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.4;
`;

const SummaryFooter = styled.div`
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const SummaryRow = styled.div<{ $highlight?: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-weight: ${({ $highlight }) => ($highlight ? 700 : 500)};
  color: ${({ theme, $highlight }) =>
    $highlight ? theme.colors.textPrimary : theme.colors.textSecondary};
`;

function formatCents(cents: number): string {
  return formatCurrency(new Decimal(cents).div(100).toNumber());
}

function formatInvoiceMonth(ym: string | null): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return '';
  const [year, month] = ym.split('-');
  return `${month}/${year}`;
}

export function OpenInvoicesTooltip({
  breakdown = [],
  cashBalanceCents,
  openInvoicesTotalCents,
  freeAfterInvoicesCents,
}: OpenInvoicesTooltipProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!pinned) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setPinned(false);
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPinned(false);
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [pinned]);

  return (
    <Wrapper
      ref={wrapperRef}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => {
        if (!pinned) setIsOpen(false);
      }}
    >
      <TriggerButton
        type="button"
        aria-label="Ver contas descontadas no livre após faturas"
        aria-expanded={isOpen}
        aria-controls={popoverId}
        onFocus={() => setIsOpen(true)}
        onBlur={(e) => {
          if (!pinned && !wrapperRef.current?.contains(e.relatedTarget as Node | null)) {
            setIsOpen(false);
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => {
            const next = !prev;
            setIsOpen(next);
            return next;
          });
        }}
      >
        ?
      </TriggerButton>

      {isOpen && (
        <Popover id={popoverId} role="tooltip">
          <PopoverHeader>Contas descontadas no livre após faturas</PopoverHeader>

          {breakdown.length === 0 ? (
            <EmptyMessage>Nenhuma fatura pendente descontando do saldo neste período.</EmptyMessage>
          ) : (
            <CardsScroll>
              {breakdown.map((card) => (
                <CardGroup key={card.credit_card_id}>
                  <CardGroupHeader>
                    <span>
                      {card.card_name} (•••• {card.last_four})
                    </span>
                    <span>-{formatCents(card.total_cents)}</span>
                  </CardGroupHeader>
                  {card.expenses.map((exp) => {
                    const installmentLabel =
                      exp.installment_number && exp.installment_total
                        ? ` (${exp.installment_number}/${exp.installment_total})`
                        : '';
                    const monthLabel = formatInvoiceMonth(exp.invoice_month);
                    return (
                      <ExpenseRow key={exp.id}>
                        <ExpenseLabel title={`${exp.description}${installmentLabel}`}>
                          {exp.description}
                          {installmentLabel}
                          {monthLabel && <ExpenseMeta>· {monthLabel}</ExpenseMeta>}
                        </ExpenseLabel>
                        <ExpenseValue>-{formatCents(exp.amount_cents)}</ExpenseValue>
                      </ExpenseRow>
                    );
                  })}
                </CardGroup>
              ))}
            </CardsScroll>
          )}

          <SummaryFooter>
            <SummaryRow>
              <span>Saldo em conta</span>
              <span>{formatCents(cashBalanceCents)}</span>
            </SummaryRow>
            <SummaryRow>
              <span>Faturas descontadas</span>
              <span>-{formatCents(openInvoicesTotalCents)}</span>
            </SummaryRow>
            <SummaryRow $highlight>
              <span>Livre após faturas</span>
              <span>{formatCents(freeAfterInvoicesCents)}</span>
            </SummaryRow>
          </SummaryFooter>
        </Popover>
      )}
    </Wrapper>
  );
}
