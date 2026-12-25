import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Decimal from 'decimal.js';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard as CreditCardIcon,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import styled from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { EmptyState } from '../../../components/common/EmptyState';
import { LoadingState } from '../../../components/common/LoadingState';
import { DeleteConfirmModal } from '../../finance/components/DeleteConfirmModal';
import { ExpenseModal } from '../../finance/components/ExpenseModal';
import { financeQueryKeys } from '../../finance/hooks/useFinance';
import { useFinanceMutations } from '../../finance/hooks/useFinanceMutations';
import { financeApi } from '../../finance/services/finance-api';
import type { CreateExpensePayload, DeleteRecurrenceScope, Expense } from '../../finance/types';
import { CreditCardModal } from '../components/CreditCardModal';
import { CreditCardAnalyticsSection } from '../components/CreditCardAnalyticsSection';
import { CreditCardVisual } from '../components/CreditCardVisual';
import {
  useCreditCardAlerts,
  useCreditCardInvoice,
  useCreditCardMutations,
  useCreditCards,
} from '../hooks/useCreditCards';
import type { CreateCreditCardPayload, CreditCard } from '../types';

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const PageHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const TitleBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const Title = styled.h1`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 1.25rem;
  }
`;

const Subtitle = styled.p`
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.875rem;
  }
`;

const AlertBanner = styled.div<{ $overdue: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 18px;
  border-radius: ${({ theme }) => theme.radii.lg};
  background-color: ${({ theme, $overdue }) =>
    $overdue ? theme.colors.expenseSoft : theme.colors.warningSoft};
  border: 1px solid
    ${({ theme, $overdue }) => ($overdue ? theme.colors.expense : theme.colors.warning)};
  color: ${({ theme }) => theme.colors.textPrimary};

  ${({ theme }) => theme.media.mobile} {
    padding: 12px 14px;
    border-radius: ${({ theme }) => theme.radii.md};

    & > button {
      width: 100%;
    }
  }
`;

const AlertMessage = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 0.9375rem;
  font-weight: 600;
  min-width: 0;
  flex: 1 1 220px;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.875rem;
  }
`;

const CardsCarousel = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(290px, 100%), 1fr));
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.mobile} {
    display: flex;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding-inline: 14px;
    -webkit-overflow-scrolling: touch;
    gap: 12px;
    margin: 0 -14px;
    padding: 6px 14px 12px;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }

    & > * {
      flex: 0 0 86%;
      max-width: 340px;
      scroll-snap-align: start;
    }
  }

  ${({ theme }) => theme.media.xs} {
    scroll-padding-inline: 12px;
    margin: 0 -12px;
    padding: 6px 12px 12px;
  }
`;

const AddCardTile = styled.button`
  min-height: 215px;
  border-radius: 20px;
  border: 2px dashed ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.textSecondary};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 0.9375rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ theme }) => theme.media.mobile} {
    min-height: 205px;
  }

  &:hover {
    border-color: ${({ theme }) => theme.colors.primary};
    color: ${({ theme }) => theme.colors.primary};
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

const InvoiceHeaderBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
`;

const MonthSwitcher = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};

  ${({ theme }) => theme.media.mobile} {
    width: 100%;
    justify-content: space-between;
  }
`;

const MonthBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.textPrimary};
  cursor: pointer;

  ${({ theme }) => theme.media.tabletDown} {
    width: 44px;
    height: 44px;
  }

  &:hover {
    background-color: ${({ theme }) => theme.colors.surface};
  }
`;

const MonthLabel = styled.span`
  min-width: 120px;
  text-align: center;
  font-size: 0.875rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const InvoiceMetricsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.md};
  margin: ${({ theme }) => theme.spacing.md} 0;

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
`;

const MetricBox = styled.div`
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    padding: 10px 12px;
  }
`;

const MetricLabel = styled.div`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const MetricValue = styled.div`
  font-size: clamp(0.95rem, 3.6vw, 1.125rem);
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin-top: 2px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
`;

const DesktopExpensesWrap = styled.div`
  width: 100%;
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const ExpensesTable = styled.table`
  width: 100%;
  min-width: 560px;
  border-collapse: collapse;

  th,
  td {
    padding: 10px 12px;
    text-align: left;
    border-bottom: 1px solid ${({ theme }) => theme.colors.border};
    font-size: 0.875rem;
  }

  th {
    color: ${({ theme }) => theme.colors.textSecondary};
    font-weight: 600;
    white-space: nowrap;
  }

  td {
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

const MobileExpensesList = styled.div`
  display: none;
  flex-direction: column;
  gap: 8px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileExpenseCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const MobileExpenseTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
`;

const MobileExpenseTitle = styled.div`
  font-size: 0.9375rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  min-width: 0;
  overflow-wrap: anywhere;
`;

const MobileExpenseAmount = styled.strong`
  font-size: 0.9375rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  white-space: nowrap;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
`;

const MobileExpenseBottom = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
`;

const MobileExpenseMeta = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const InstallmentChip = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const ActionsRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

const MobileStackActions = styled(ActionsRow)`
  ${({ theme }) => theme.media.mobile} {
    width: 100%;

    & > button {
      flex: 1 1 140px;
    }
  }
`;

const CardHeaderActionsRow = styled(ActionsRow)`
  ${({ theme }) => theme.media.mobile} {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));

    & > button {
      width: 100%;
    }
  }
`;

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function shiftYearMonth(ym: string, offset: number): string {
  const [yStr, mStr] = ym.split('-');
  const dt = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + offset, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const m = Number(mStr);
  return `${MONTH_NAMES[m - 1] ?? mStr} ${yStr}`;
}

function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function formatCents(cents: number): string {
  return formatCurrency(new Decimal(cents).div(100).toNumber());
}

export function CreditCardsPage() {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7),
  );
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);

  const cardsQuery = useCreditCards();
  const alertsQuery = useCreditCardAlerts();
  const categoriesQuery = useQuery({
    queryKey: financeQueryKeys.categories(),
    queryFn: () => financeApi.getCategories(),
  });
  const { createCard, updateCard, deleteCard, payInvoice, reopenInvoice } =
    useCreditCardMutations();
  const { createExpense, updateExpense, deleteExpense } = useFinanceMutations();

  const cards = useMemo(() => cardsQuery.data?.cards ?? [], [cardsQuery.data?.cards]);

  useEffect(() => {
    if (cards.length > 0 && !cards.some((c) => c.id === selectedCardId)) {
      const first = cards[0];
      if (first) {
        setSelectedCardId(first.id);
        setSelectedMonth(first.current_invoice.competence_month);
      }
    } else if (cards.length === 0) {
      setSelectedCardId(null);
    }
  }, [cards, selectedCardId]);

  const invoiceQuery = useCreditCardInvoice(selectedCardId, selectedMonth);
  const selectedCard = useMemo(
    () => cards.find((c) => c.id === selectedCardId) ?? null,
    [cards, selectedCardId],
  );

  const alerts = alertsQuery.data ?? [];
  const selectedCardAlerts = alerts.filter((a) => a.credit_card_id === selectedCardId);

  const handleSaveCard = async (payload: CreateCreditCardPayload) => {
    if (editingCard) {
      await updateCard.mutateAsync({ id: editingCard.id, payload });
    } else {
      const created = await createCard.mutateAsync(payload);
      setSelectedCardId(created.id);
    }
  };

  const handleSaveCardExpense = async (payload: CreateExpensePayload) => {
    if (editingExpense) {
      await updateExpense.mutateAsync({ id: editingExpense.id, payload });
    } else {
      await createExpense.mutateAsync(payload);
    }
  };

  if (cardsQuery.isLoading) {
    return <LoadingState message="Carregando cartões de crédito..." />;
  }

  const invoiceDetails = invoiceQuery.data;
  const isSelectedVr = selectedCard?.brand === 'vr';
  const currentMonthIso = new Date().toISOString().slice(0, 7);
  const isFutureSelectedMonth = selectedMonth > currentMonthIso;

  return (
    <PageWrapper>
      <PageHeader>
        <TitleBlock>
          <Title>Cartões de Crédito</Title>
          <Subtitle>Controle de limites, faturas mensais, parcelamentos e alertas de vencimento</Subtitle>
        </TitleBlock>

        <Button
          onClick={() => {
            setEditingCard(null);
            setCardModalOpen(true);
          }}
        >
          <Plus size={16} />
          Novo Cartão
        </Button>
      </PageHeader>

      {selectedCardAlerts.map((alert) => (
        <AlertBanner
          key={`${alert.credit_card_id}-${alert.competence_month}`}
          $overdue={alert.alert_status === 'overdue'}
        >
          <AlertMessage>
            <AlertTriangle size={18} />
            <span>
              {alert.alert_status === 'overdue'
                ? `Fatura ${alert.competence_month} de ${alert.card_name} vencida há ${Math.abs(alert.days_until_due)} dia(s) (${formatCents(alert.total_cents)}).`
                : `Fatura ${alert.competence_month} de ${alert.card_name} vence em ${alert.days_until_due === 0 ? 'hoje' : `${alert.days_until_due} dia(s)`} (${formatCents(alert.total_cents)}).`}
            </span>
          </AlertMessage>
          <Button
            size="sm"
            disabled={payInvoice.isPending}
            onClick={() => {
              void payInvoice.mutateAsync({
                id: alert.credit_card_id,
                month: alert.competence_month,
              });
            }}
          >
            Marcar como paga
          </Button>
        </AlertBanner>
      ))}

      <CardsCarousel>
        {cards.map((card) => (
          <CreditCardVisual
            key={card.id}
            card={card}
            selected={card.id === selectedCardId}
            isPaying={payInvoice.isPending}
            onSelect={() => {
              setSelectedCardId(card.id);
              setSelectedMonth(card.current_invoice.competence_month);
            }}
            onPayInvoice={() => {
              void payInvoice.mutateAsync({
                id: card.id,
                month: card.current_invoice.competence_month,
              });
            }}
          />
        ))}

        <AddCardTile
          type="button"
          onClick={() => {
            setEditingCard(null);
            setCardModalOpen(true);
          }}
        >
          <CreditCardIcon size={28} />
          <span>+ Novo Cartão</span>
        </AddCardTile>
      </CardsCarousel>

      {selectedCard && invoiceDetails && (
        <Card
          title={
            isSelectedVr
              ? `Extrato VR — ${selectedCard.name} (•••• ${selectedCard.last_four})`
              : `Fatura — ${selectedCard.name} (•••• ${selectedCard.last_four})`
          }
          subtitle={
            isSelectedVr
              ? `${isFutureSelectedMonth ? 'Saldo projetado' : 'Saldo disponível'}: ${formatCents(invoiceDetails.available_limit_cents)} (Recarga mensal: ${formatCents(selectedCard.limit_cents)})`
              : `Limite disponível: ${formatCents(invoiceDetails.available_limit_cents)} de ${formatCents(selectedCard.limit_cents)}`
          }
          actions={
            <CardHeaderActionsRow>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setEditingCard(selectedCard);
                  setCardModalOpen(true);
                }}
              >
                <Pencil size={14} />
                Editar Cartão
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  if (window.confirm(`Excluir o cartão "${selectedCard.name}"?`)) {
                    void deleteCard.mutateAsync(selectedCard.id);
                  }
                }}
              >
                <Trash2 size={14} />
                Excluir
              </Button>
            </CardHeaderActionsRow>
          }
        >
          <InvoiceHeaderBar>
            <MonthSwitcher>
              <MonthBtn
                type="button"
                aria-label="Mês anterior"
                onClick={() => setSelectedMonth((prev) => shiftYearMonth(prev, -1))}
              >
                <ChevronLeft size={16} />
              </MonthBtn>
              <MonthLabel>{formatMonthLabel(selectedMonth)}</MonthLabel>
              <MonthBtn
                type="button"
                aria-label="Próximo mês"
                onClick={() => setSelectedMonth((prev) => shiftYearMonth(prev, 1))}
              >
                <ChevronRight size={16} />
              </MonthBtn>
            </MonthSwitcher>

            <MobileStackActions>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseModalOpen(true);
                }}
              >
                <Plus size={14} />
                Lançar despesa no cartão
              </Button>

              {!isSelectedVr &&
                (invoiceDetails.invoice.status === 'open' ? (
                  <Button
                    size="sm"
                    variant="accent"
                    disabled={payInvoice.isPending || invoiceDetails.invoice.total_cents === 0}
                    onClick={() => {
                      void payInvoice.mutateAsync({ id: selectedCard.id, month: selectedMonth });
                    }}
                  >
                    <CheckCircle2 size={14} />
                    {payInvoice.isPending ? 'Pagando...' : 'Marcar fatura como paga'}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={reopenInvoice.isPending}
                    onClick={() => {
                      void reopenInvoice.mutateAsync({ id: selectedCard.id, month: selectedMonth });
                    }}
                  >
                    <RotateCcw size={14} />
                    Reabrir fatura
                  </Button>
                ))}
            </MobileStackActions>
          </InvoiceHeaderBar>

          {isSelectedVr && invoiceDetails.available_limit_cents < 0 && (
            <AlertBanner $overdue style={{ marginTop: 14, marginBottom: 4 }}>
              <AlertMessage>
                <AlertTriangle size={18} />
                <span>
                  Atenção: os gastos no VR ultrapassaram o saldo disponível em{' '}
                  {formatCents(Math.abs(invoiceDetails.available_limit_cents))}.
                </span>
              </AlertMessage>
            </AlertBanner>
          )}

          <InvoiceMetricsGrid>
            <MetricBox>
              <MetricLabel>Total da Fatura</MetricLabel>
              <MetricValue>{formatCents(invoiceDetails.invoice.total_cents)}</MetricValue>
            </MetricBox>
            <MetricBox>
              <MetricLabel>Status</MetricLabel>
              <MetricValue>
                {invoiceDetails.invoice.status === 'paid'
                  ? 'Paga ✓'
                  : invoiceDetails.invoice.alert_status === 'overdue'
                    ? 'Vencida'
                    : invoiceDetails.invoice.alert_status === 'due_soon'
                      ? 'Vencendo em breve'
                      : 'Em aberto'}
              </MetricValue>
            </MetricBox>
            <MetricBox>
              <MetricLabel>Fechamento</MetricLabel>
              <MetricValue>{formatDateBR(invoiceDetails.invoice.closing_date)}</MetricValue>
            </MetricBox>
            <MetricBox>
              <MetricLabel>Vencimento</MetricLabel>
              <MetricValue>{formatDateBR(invoiceDetails.invoice.due_date)}</MetricValue>
            </MetricBox>
          </InvoiceMetricsGrid>

          {invoiceDetails.expenses.length === 0 ? (
            <EmptyState
              title="Nenhuma despesa nesta fatura"
              description="Lance uma compra no cartão para acompanhar os gastos deste mês."
            />
          ) : (
            <>
              <DesktopExpensesWrap>
                <ExpensesTable>
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Descrição</th>
                      <th>Parcela</th>
                      <th>Valor</th>
                      <th style={{ textAlign: 'right' }}>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoiceDetails.expenses.map((exp) => (
                      <tr key={exp.id}>
                        <td style={{ whiteSpace: 'nowrap' }}>{formatDateBR(exp.expense_date)}</td>
                        <td>{exp.description}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {exp.installment_number && exp.installment_total
                            ? `${exp.installment_number}/${exp.installment_total}`
                            : exp.recurrence === 'monthly'
                              ? 'À vista · Mensal'
                              : exp.recurrence === 'yearly'
                                ? 'À vista · Anual'
                                : 'À vista'}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <strong>{formatCents(exp.amount_cents)}</strong>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <ActionsRow style={{ justifyContent: 'flex-end' }}>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Editar despesa"
                              onClick={() => {
                                setEditingExpense(exp);
                                setExpenseModalOpen(true);
                              }}
                            >
                              <Pencil size={14} />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Excluir despesa"
                              onClick={() => setDeletingExpense(exp)}
                            >
                              <Trash2 size={14} />
                            </Button>
                          </ActionsRow>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </ExpensesTable>
              </DesktopExpensesWrap>

              <MobileExpensesList>
                {invoiceDetails.expenses.map((exp) => {
                  const installmentText =
                    exp.installment_number && exp.installment_total
                      ? `Parcela ${exp.installment_number}/${exp.installment_total}`
                      : exp.recurrence === 'monthly'
                        ? 'À vista · Mensal'
                        : exp.recurrence === 'yearly'
                          ? 'À vista · Anual'
                          : 'À vista';

                  return (
                    <MobileExpenseCard key={exp.id}>
                      <MobileExpenseTop>
                        <MobileExpenseTitle>{exp.description}</MobileExpenseTitle>
                        <MobileExpenseAmount>{formatCents(exp.amount_cents)}</MobileExpenseAmount>
                      </MobileExpenseTop>
                      <MobileExpenseBottom>
                        <MobileExpenseMeta>
                          <span>{formatDateBR(exp.expense_date)}</span>
                          <InstallmentChip>{installmentText}</InstallmentChip>
                        </MobileExpenseMeta>
                        <ActionsRow>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Editar ${exp.description}`}
                            onClick={() => {
                              setEditingExpense(exp);
                              setExpenseModalOpen(true);
                            }}
                          >
                            <Pencil size={15} />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Excluir ${exp.description}`}
                            onClick={() => setDeletingExpense(exp)}
                          >
                            <Trash2 size={15} />
                          </Button>
                        </ActionsRow>
                      </MobileExpenseBottom>
                    </MobileExpenseCard>
                  );
                })}
              </MobileExpensesList>
            </>
          )}
        </Card>
      )}

      {selectedCard && <CreditCardAnalyticsSection cardId={selectedCard.id} />}

      <CreditCardModal
        isOpen={cardModalOpen}
        initialData={editingCard}
        isSubmitting={createCard.isPending || updateCard.isPending}
        onClose={() => setCardModalOpen(false)}
        onSubmit={handleSaveCard}
      />

      <ExpenseModal
        isOpen={expenseModalOpen}
        categories={categoriesQuery.data ?? []}
        initialData={editingExpense}
        defaultCreditCardId={selectedCardId}
        isSubmitting={createExpense.isPending || updateExpense.isPending}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        onSubmit={handleSaveCardExpense}
      />

      <DeleteConfirmModal
        isOpen={Boolean(deletingExpense)}
        itemLabel={deletingExpense?.description ?? ''}
        hasRecurrence={
          Boolean(deletingExpense?.recurrence_rule_id) ||
          (deletingExpense?.recurrence !== undefined && deletingExpense.recurrence !== 'none')
        }
        isDeleting={deleteExpense.isPending}
        onClose={() => setDeletingExpense(null)}
        onConfirm={async (scope: DeleteRecurrenceScope) => {
          if (!deletingExpense) return;
          await deleteExpense.mutateAsync({ id: deletingExpense.id, scope });
        }}
      />
    </PageWrapper>
  );
}
