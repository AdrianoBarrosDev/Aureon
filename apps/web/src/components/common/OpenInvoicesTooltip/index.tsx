import { useEffect, useId, useRef, useState } from 'react';
import Decimal from 'decimal.js';
import { X } from 'lucide-react';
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
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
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

  &::after {
    content: '';
    position: absolute;
    inset: -12px;
  }

  &:hover,
  &:focus-visible {
    border-color: ${({ theme }) => theme.colors.primary};
    background-color: ${({ theme }) => theme.colors.primary};
    color: ${({ theme }) => theme.colors.onPrimary};
    outline: none;
  }
`;

const MobileBackdrop = styled.div`
  display: none;

  ${({ theme }) => theme.media.mobile} {
    display: block;
    position: fixed;
    inset: 0;
    z-index: ${({ theme }) => theme.zIndex.popover};
    background-color: rgba(17, 42, 34, 0.45);
    backdrop-filter: blur(2px);
  }
`;

const Popover = styled.div`
  position: absolute;
  left: 50%;
  top: calc(100% + 8px);
  transform: translateX(-50%);
  z-index: ${({ theme }) => theme.zIndex.popover};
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

  ${({ theme }) => theme.media.mobile} {
    position: fixed;
    left: 16px;
    right: 16px;
    top: 50%;
    transform: translateY(-50%);
    width: auto;
    max-width: none;
    max-height: 80dvh;
    padding: 16px;
    border-radius: ${({ theme }) => theme.radii.lg};
    box-shadow: 0 18px 42px rgba(17, 42, 34, 0.24);
    font-size: 0.8125rem;
    z-index: ${({ theme }) => theme.zIndex.popover + 1};
  }
`;

const PopoverHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.75rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.875rem;
    padding-bottom: 10px;
    margin-bottom: 10px;
  }
`;

const MobileCloseBtn = styled.button`
  display: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin: -6px -6px -6px 0;
  border: none;
  border-radius: ${({ theme }) => theme.radii.pill};
  background: transparent;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;
  flex-shrink: 0;

  ${({ theme }) => theme.media.mobile} {
    display: inline-flex;
  }
`;

const CardsScroll = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 220px;
  overflow-y: auto;
  padding-right: 2px;

  ${({ theme }) => theme.media.mobile} {
    max-height: 45dvh;
  }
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

  const closeAll = () => {
    setPinned(false);
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        closeAll();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAll();
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <Wrapper
      ref={wrapperRef}
      onMouseEnter={() => {
        if (window.matchMedia('(hover: hover)').matches) {
          setIsOpen(true);
        }
      }}
      onMouseLeave={() => {
        if (!pinned && window.matchMedia('(hover: hover)').matches) {
          setIsOpen(false);
        }
      }}
    >
      <TriggerButton
        type="button"
        aria-label="Ver contas descontadas no livre após faturas"
        aria-expanded={isOpen}
        aria-controls={popoverId}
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
        <>
          <MobileBackdrop
            onClick={(e) => {
              e.stopPropagation();
              closeAll();
            }}
          />
          <Popover id={popoverId} role="dialog" aria-label="Contas descontadas no livre após faturas" onClick={(e) => e.stopPropagation()}>
            <PopoverHeader>
              <span>Contas descontadas no livre após faturas</span>
              <MobileCloseBtn
                type="button"
                aria-label="Fechar detalhes"
                onClick={(e) => {
                  e.stopPropagation();
                  closeAll();
                }}
              >
                <X size={18} />
              </MobileCloseBtn>
            </PopoverHeader>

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
        </>
      )}
    </Wrapper>
  );
}
