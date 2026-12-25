import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Clock, User } from 'lucide-react';
import styled from 'styled-components';
import { Card } from '../../../components/common/Card';
import { EmptyState } from '../../../components/common/EmptyState';
import { LoadingState } from '../../../components/common/LoadingState';
import {
  SpendingAnalyticsSection,
  type SpendingAnalyticsMode,
} from '../../../components/common/SpendingAnalyticsSection';
import { CreditCardVisual } from '../../credit-cards/components/CreditCardVisual';
import { formatCentsToBRL, formatIsoDateBR } from '../../dashboard/utils/formatters';
import {
  useFamilyCreditCardAnalytics,
  useFamilyCreditCardInvoice,
  useFamilyCreditCards,
} from '../hooks/useFamily';

export interface FamilyCardsTabProps {
  memberId?: string;
  privacyMode: boolean;
}

const MONTH_ABBR = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const AlertBanner = styled.div<{ $overdue: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme, $overdue }) =>
    $overdue ? theme.colors.expenseSoft : theme.colors.warningSoft};
  border: 1px solid
    ${({ theme, $overdue }) => ($overdue ? theme.colors.expense : theme.colors.warning)};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.875rem;
  font-weight: 600;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const CardsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: ${({ theme }) => theme.spacing.md};
`;

const CardSlot = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
`;

const HolderChipRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 4px;
`;

const HolderChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.primary};
  font-size: 0.75rem;
  font-weight: 700;
`;

const InvoiceHeaderActions = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 5px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const NavBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.textPrimary};
  cursor: pointer;

  &:hover {
    background-color: ${({ theme }) => theme.colors.surface};
  }
`;

const MonthLabel = styled.span`
  min-width: 86px;
  text-align: center;
  font-size: 0.8125rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const MetricsStrip = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const MetricBox = styled.div`
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  display: flex;
  flex-direction: column;
  gap: 4px;

  span {
    font-size: 0.75rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }

  strong {
    font-size: 1rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.textPrimary};
    font-variant-numeric: tabular-nums;
  }
`;

const StatusPill = styled.span<{ $paid: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  width: fit-content;
  padding: 2px 9px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.75rem;
  font-weight: 700;
  background-color: ${({ theme, $paid }) =>
    $paid ? theme.colors.incomeSoft : theme.colors.warningSoft};
  color: ${({ theme, $paid }) => ($paid ? theme.colors.income : theme.colors.warning)};
`;

const TableWrapper = styled.div`
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  min-width: 540px;
  border-collapse: collapse;
  font-size: 0.875rem;

  th,
  td {
    padding: 10px;
    border-bottom: 1px solid ${({ theme }) => theme.colors.border};
    text-align: left;
    vertical-align: middle;
  }

  th {
    font-size: 0.75rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

const MobileList = styled.div`
  display: none;
  flex-direction: column;
  gap: 8px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const CategoryPill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const ColorDot = styled.span<{ $color: string }>`
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: ${({ $color }) => $color};
`;

function addMonths(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatYearMonth(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  return `${MONTH_ABBR[idx] ?? m}/${y}`;
}

function mask(value: string, privacyMode: boolean): string {
  return privacyMode ? 'R$ ••••••' : value;
}

export function FamilyCardsTab({ memberId, privacyMode }: FamilyCardsTabProps) {
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [monthOverrides, setMonthOverrides] = useState<Record<string, string>>({});
  const [analyticsMode, setAnalyticsMode] = useState<SpendingAnalyticsMode>('year');
  const [analyticsYear, setAnalyticsYear] = useState(now.getFullYear());
  const [analyticsMonth, setAnalyticsMonth] = useState(now.getMonth() + 1);

  const cardsQuery = useFamilyCreditCards(memberId);
  const cards = useMemo(() => cardsQuery.data?.cards ?? [], [cardsQuery.data?.cards]);
  const alerts = cardsQuery.data?.alerts ?? [];

  const activeCard = useMemo(() => {
    if (cards.length === 0) return null;
    if (selectedCardId) {
      const match = cards.find((c) => c.id === selectedCardId);
      if (match) return match;
    }
    return cards[0]!;
  }, [cards, selectedCardId]);

  const activeMonth = activeCard
    ? (monthOverrides[activeCard.id] ?? activeCard.current_invoice.competence_month)
    : defaultMonth;

  const invoiceQuery = useFamilyCreditCardInvoice(
    activeCard?.id ?? null,
    activeMonth,
    Boolean(activeCard),
  );
  const analyticsQuery = useFamilyCreditCardAnalytics(
    activeCard?.id ?? null,
    { mode: analyticsMode, year: analyticsYear, month: analyticsMonth },
    Boolean(activeCard),
  );

  if (cardsQuery.isLoading) {
    return <LoadingState message="Carregando cartões da família..." />;
  }

  if (cards.length === 0) {
    return (
      <Card title="Cartões da Família">
        <EmptyState
          title="Nenhum cartão encontrado"
          description="Nenhum participante no escopo selecionado possui cartões cadastrados."
        />
      </Card>
    );
  }

  const topAlert = alerts[0] ?? null;
  const invoiceDetails = invoiceQuery.data;
  const isVr = activeCard?.brand === 'vr';

  return (
    <Stack>
      {topAlert && (
        <AlertBanner $overdue={topAlert.alert_status === 'overdue'}>
          <AlertTriangle size={18} />
          <span>
            {topAlert.alert_status === 'overdue'
              ? `Fatura vencida há ${Math.abs(topAlert.days_until_due)} dia(s)`
              : topAlert.days_until_due === 0
                ? 'Fatura vence hoje'
                : `Fatura vence em ${topAlert.days_until_due} dia(s)`}{' '}
            — {topAlert.card_name} ({topAlert.member.name}) ·{' '}
            {mask(formatCentsToBRL(topAlert.total_cents), privacyMode)}
            {alerts.length > 1 ? ` (+${alerts.length - 1} alerta(s))` : ''}
          </span>
        </AlertBanner>
      )}

      <Card
        title="Cartões da Família"
        subtitle={`${cards.length} cartão(ões) · Faturas em aberto: ${mask(formatCentsToBRL(cardsQuery.data?.open_invoices_total_cents ?? 0), privacyMode)}`}
      >
        <CardsGrid>
          {cards.map((card) => (
            <CardSlot key={card.id}>
              <HolderChipRow>
                <HolderChip>
                  <User size={12} />
                  Titular: {card.member.name}
                </HolderChip>
                <span style={{ fontSize: '0.75rem', opacity: 0.7 }}>@{card.member.username}</span>
              </HolderChipRow>
              <CreditCardVisual
                card={card}
                privacyMode={privacyMode}
                selected={activeCard?.id === card.id}
                onSelect={() => setSelectedCardId(card.id)}
              />
            </CardSlot>
          ))}
        </CardsGrid>
      </Card>

      {activeCard && (
        <>
          <Card
            title={`${isVr ? 'Extrato VR' : 'Fatura'} — ${activeCard.name} (•••• ${activeCard.last_four})`}
            subtitle={`Titular: ${activeCard.member.name} (@${activeCard.member.username}) · Visualização somente leitura`}
            actions={
              <InvoiceHeaderActions>
                <NavBtn
                  type="button"
                  aria-label="Mês anterior"
                  onClick={() =>
                    setMonthOverrides((prev) => ({
                      ...prev,
                      [activeCard.id]: addMonths(activeMonth, -1),
                    }))
                  }
                >
                  <ChevronLeft size={16} />
                </NavBtn>
                <MonthLabel>{formatYearMonth(activeMonth)}</MonthLabel>
                <NavBtn
                  type="button"
                  aria-label="Próximo mês"
                  onClick={() =>
                    setMonthOverrides((prev) => ({
                      ...prev,
                      [activeCard.id]: addMonths(activeMonth, 1),
                    }))
                  }
                >
                  <ChevronRight size={16} />
                </NavBtn>
              </InvoiceHeaderActions>
            }
          >
            {invoiceQuery.isLoading || !invoiceDetails ? (
              <LoadingState message="Carregando detalhes da fatura..." />
            ) : (
              <>
                <MetricsStrip>
                  <MetricBox>
                    <span>{isVr ? 'Gastos no mês' : 'Total da fatura'}</span>
                    <strong>
                      {mask(formatCentsToBRL(invoiceDetails.invoice.total_cents), privacyMode)}
                    </strong>
                  </MetricBox>
                  <MetricBox>
                    <span>{isVr ? 'Saldo disponível' : 'Limite disponível'}</span>
                    <strong>
                      {mask(formatCentsToBRL(invoiceDetails.available_limit_cents), privacyMode)}
                    </strong>
                  </MetricBox>
                  <MetricBox>
                    <span>{isVr ? 'Dia de recarga' : 'Vencimento'}</span>
                    <strong>
                      {isVr
                        ? `Dia ${activeCard.recharge_day ?? 1}`
                        : formatIsoDateBR(invoiceDetails.invoice.due_date)}
                    </strong>
                  </MetricBox>
                  <MetricBox>
                    <span>Status</span>
                    <StatusPill $paid={isVr || invoiceDetails.invoice.status === 'paid'}>
                      {isVr || invoiceDetails.invoice.status === 'paid' ? (
                        <CheckCircle2 size={12} />
                      ) : (
                        <Clock size={12} />
                      )}
                      {isVr
                        ? 'Benefício VR'
                        : invoiceDetails.invoice.status === 'paid'
                          ? 'Paga'
                          : 'Aberta'}
                    </StatusPill>
                  </MetricBox>
                </MetricsStrip>

                {invoiceDetails.expenses.length === 0 ? (
                  <EmptyState
                    title="Sem lançamentos neste mês"
                    description="Nenhuma compra foi registrada neste cartão para a competência selecionada."
                  />
                ) : (
                  <>
                    <TableWrapper>
                      <Table>
                        <thead>
                          <tr>
                            <th>Data</th>
                            <th>Descrição</th>
                            <th>Categoria</th>
                            <th style={{ textAlign: 'right' }}>Valor</th>
                          </tr>
                        </thead>
                        <tbody>
                          {invoiceDetails.expenses.map((exp) => (
                            <tr key={exp.id}>
                              <td style={{ whiteSpace: 'nowrap' }}>
                                {formatIsoDateBR(exp.expense_date)}
                              </td>
                              <td>
                                <strong>{exp.description}</strong>
                                {exp.installment_number && exp.installment_total && (
                                  <span
                                    style={{ marginLeft: 6, fontSize: '0.75rem', opacity: 0.7 }}
                                  >
                                    ({exp.installment_number}/{exp.installment_total})
                                  </span>
                                )}
                              </td>
                              <td>
                                <CategoryPill>
                                  <ColorDot $color={exp.category_color ?? '#6B7280'} />
                                  {exp.category_name}
                                </CategoryPill>
                              </td>
                              <td
                                style={{
                                  textAlign: 'right',
                                  fontWeight: 700,
                                  fontVariantNumeric: 'tabular-nums',
                                }}
                              >
                                {mask(formatCentsToBRL(exp.amount_cents), privacyMode)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    </TableWrapper>

                    <MobileList>
                      {invoiceDetails.expenses.map((exp) => (
                        <MobileRow key={exp.id}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <strong style={{ fontSize: '0.875rem' }}>
                              {exp.description}
                              {exp.installment_number && exp.installment_total
                                ? ` (${exp.installment_number}/${exp.installment_total})`
                                : ''}
                            </strong>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                flexWrap: 'wrap',
                              }}
                            >
                              <CategoryPill>
                                <ColorDot $color={exp.category_color ?? '#6B7280'} />
                                {exp.category_name}
                              </CategoryPill>
                              <span style={{ fontSize: '0.75rem', opacity: 0.75 }}>
                                {formatIsoDateBR(exp.expense_date)}
                              </span>
                            </div>
                          </div>
                          <strong
                            style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                          >
                            {mask(formatCentsToBRL(exp.amount_cents), privacyMode)}
                          </strong>
                        </MobileRow>
                      ))}
                    </MobileList>
                  </>
                )}
              </>
            )}
          </Card>

          <SpendingAnalyticsSection
            data={analyticsQuery.data}
            isLoading={analyticsQuery.isLoading}
            mode={analyticsMode}
            year={analyticsYear}
            month={analyticsMonth}
            onModeChange={setAnalyticsMode}
            onYearChange={setAnalyticsYear}
            onMonthChange={setAnalyticsMonth}
            emptyMonthlyDescription="Nenhum gasto registrado neste cartão no período."
            emptyCategoryDescription="Sem gastos para categorizar neste cartão."
          />
        </>
      )}
    </Stack>
  );
}
