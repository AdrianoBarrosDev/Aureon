import { useState } from 'react';
import {
  Briefcase,
  CalendarClock,
  Coins,
  Landmark,
  Receipt,
  Shield,
  TrendingDown,
  TrendingUp,
  User,
  Wallet,
} from 'lucide-react';
import styled from 'styled-components';
import { Card } from '../../../components/common/Card';
import { EmptyState } from '../../../components/common/EmptyState';
import { LoadingState } from '../../../components/common/LoadingState';
import { OpenInvoicesTooltip } from '../../../components/common/OpenInvoicesTooltip';
import { AssetAllocationChart } from '../../dashboard/components/AssetAllocationChart';
import { KpiCard } from '../../dashboard/components/KpiCard';
import { PatrimonyEvolutionChart } from '../../dashboard/components/PatrimonyEvolutionChart';
import {
  formatCentsToBRL,
  formatIsoDateBR,
  formatPercentBR,
} from '../../dashboard/utils/formatters';
import {
  useFamilyDashboardEvents,
  useFamilyDashboardEvolution,
  useFamilyDashboardSummary,
} from '../hooks/useFamily';
import type { FamilyDashboardPeriod } from '../types';

export interface FamilyDashboardTabProps {
  memberId?: string;
  privacyMode: boolean;
  onSelectMember?: (memberId?: string) => void;
}

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const KpiGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
`;

const ChartsGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr);
  gap: ${({ theme }) => theme.spacing.lg};
  align-items: start;

  ${({ theme }) => theme.media.tabletDown} {
    grid-template-columns: 1fr;
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const TableWrapper = styled.div`
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  min-width: 700px;
  border-collapse: collapse;
  font-size: 0.875rem;

  th,
  td {
    padding: 12px 10px;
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
    white-space: nowrap;
  }

  tbody tr {
    transition: background-color 0.15s ease;
  }

  tbody tr:hover {
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

const NumericCell = styled.td<{ $tone?: 'income' | 'expense' }>`
  text-align: right !important;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  font-weight: 600;
  color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'expense') return theme.colors.expense;
    return theme.colors.textPrimary;
  }};
`;

const MemberButton = styled.button`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  text-align: left;

  strong {
    color: ${({ theme }) => theme.colors.textPrimary};
    font-weight: 700;
  }

  span {
    font-size: 0.75rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }

  &:hover strong {
    color: ${({ theme }) => theme.colors.primary};
    text-decoration: underline;
  }
`;

const ShareBarTrack = styled.div`
  width: 90px;
  height: 6px;
  border-radius: 9999px;
  background-color: ${({ theme }) => theme.colors.border};
  overflow: hidden;
  margin-top: 4px;
`;

const ShareBarFill = styled.div<{ $percent: number }>`
  height: 100%;
  width: ${({ $percent }) => `${Math.min(100, Math.max(0, $percent))}%`};
  background-color: ${({ theme }) => theme.colors.primary};
  border-radius: 9999px;
`;

const MobileMemberList = styled.div`
  display: none;
  flex-direction: column;
  gap: 10px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileMemberCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const MobileMetricGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
`;

const MobileMetric = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;

  span {
    font-size: 0.75rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }

  strong {
    font-size: 0.875rem;
    color: ${({ theme }) => theme.colors.textPrimary};
    font-variant-numeric: tabular-nums;
  }
`;

const EventList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const EventItem = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background-color: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
`;

const EventLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`;

const EventIcon = styled.span<{ $kind: 'dividend' | 'expense' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.sm};
  flex-shrink: 0;
  background-color: ${({ theme, $kind }) =>
    $kind === 'dividend' ? theme.colors.incomeSoft : theme.colors.expenseSoft};
  color: ${({ theme, $kind }) =>
    $kind === 'dividend' ? theme.colors.income : theme.colors.expense};
`;

const EventInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
`;

const EventTitleRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
`;

const EventTitle = styled.span`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const MemberChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.primary};
  font-size: 0.6875rem;
  font-weight: 700;
  white-space: nowrap;
`;

const EventMeta = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const EventRight = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  flex-shrink: 0;
`;

const EventAmount = styled.span<{ $kind: 'dividend' | 'expense' }>`
  font-size: 0.875rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: ${({ theme, $kind }) =>
    $kind === 'dividend' ? theme.colors.income : theme.colors.expense};
`;

const CountdownBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.warning};
`;

const ErrorBanner = styled.div`
  padding: ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.expenseSoft};
  border: 1px solid ${({ theme }) => theme.colors.expense};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.9375rem;
`;

function formatCountdown(days: number): string {
  if (days <= 0) return 'Hoje';
  if (days === 1) return 'Amanhã';
  return `Em ${days} dias`;
}

function mask(value: string, privacyMode: boolean): string {
  return privacyMode ? 'R$ ••••••' : value;
}

export function FamilyDashboardTab({
  memberId,
  privacyMode,
  onSelectMember,
}: FamilyDashboardTabProps) {
  const [period, setPeriod] = useState<FamilyDashboardPeriod>('6m');

  const summaryQuery = useFamilyDashboardSummary(memberId);
  const evolutionQuery = useFamilyDashboardEvolution(period, memberId);
  const eventsQuery = useFamilyDashboardEvents(30, memberId);

  if (summaryQuery.isLoading) {
    return <LoadingState message="Consolidando patrimônio da família..." />;
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return (
      <ErrorBanner>
        Não foi possível carregar o resumo consolidado da família. Tente novamente em instantes.
      </ErrorBanner>
    );
  }

  const summary = summaryQuery.data;
  const { patrimony, monthly_operational, dividends } = summary;
  const openInvoices = monthly_operational.open_invoices_total_cents;
  const freeAfterInvoices = patrimony.cash_balance_cents - openInvoices;
  const totalMonthExp =
    monthly_operational.monthly_account_expenses_cents +
    monthly_operational.monthly_card_expenses_cents;
  const isPositiveBalance = monthly_operational.monthly_balance_cents >= 0;

  const tooltipBreakdown = monthly_operational.open_invoices_breakdown.map((item) => ({
    ...item,
    card_name: `${item.card_name} (${item.member.name})`,
  }));

  const events = eventsQuery.data?.events ?? [];

  return (
    <Stack>
      <KpiGrid>
        <KpiCard
          title="Patrimônio Familiar"
          value={formatCentsToBRL(patrimony.total_patrimony_cents)}
          subtitle={`Caixa + Carteira (${summary.portfolio_assets_count} ativo(s))`}
          icon={<Landmark size={18} />}
          tone="primary"
          hidden={privacyMode}
        />

        <KpiCard
          title="Caixa Consolidado"
          value={formatCentsToBRL(patrimony.cash_balance_cents)}
          subtitle={
            <>
              <span>Livre após faturas: {formatCentsToBRL(freeAfterInvoices)}</span>
              <OpenInvoicesTooltip
                breakdown={tooltipBreakdown}
                cashBalanceCents={patrimony.cash_balance_cents}
                openInvoicesTotalCents={openInvoices}
                freeAfterInvoicesCents={freeAfterInvoices}
              />
            </>
          }
          icon={<Wallet size={18} />}
          tone={patrimony.cash_balance_cents >= 0 ? 'neutral' : 'expense'}
          hidden={privacyMode}
        />

        <KpiCard
          title="Investimentos"
          value={formatCentsToBRL(patrimony.investment_value_cents)}
          subtitle={`Custo: ${formatCentsToBRL(patrimony.total_invested_cents)} (${formatPercentBR(patrimony.unrealized_pnl_percent)})`}
          icon={<Briefcase size={18} />}
          tone={patrimony.unrealized_pnl_cents >= 0 ? 'income' : 'expense'}
          hidden={privacyMode}
        />

        <KpiCard
          title="Resultado do Mês"
          value={formatCentsToBRL(monthly_operational.monthly_balance_cents)}
          subtitle={`Receitas: ${formatCentsToBRL(monthly_operational.total_incomes_cents)}`}
          icon={isPositiveBalance ? <TrendingUp size={18} /> : <TrendingDown size={18} />}
          tone={isPositiveBalance ? 'income' : 'expense'}
          hidden={privacyMode}
        />

        <KpiCard
          title="Despesas do Mês"
          value={formatCentsToBRL(totalMonthExp)}
          subtitle={`${formatCentsToBRL(monthly_operational.monthly_account_expenses_cents)} em conta • ${formatCentsToBRL(monthly_operational.monthly_card_expenses_cents)} no cartão`}
          icon={<TrendingDown size={18} />}
          tone="expense"
          hidden={privacyMode}
        />

        <KpiCard
          title="Dividendos do Mês"
          value={formatCentsToBRL(dividends.received_month_cents)}
          subtitle={`Previsto 30d: ${formatCentsToBRL(dividends.projected_30_days_cents)}`}
          icon={<Coins size={18} />}
          tone="warning"
          hidden={privacyMode}
        />
      </KpiGrid>

      <Card
        title="Comparativo por Membro"
        subtitle="Visão lado a lado do patrimônio, caixa, investimentos e gastos mensais (clique em um nome para filtrar)"
      >
        <TableWrapper>
          <Table>
            <thead>
              <tr>
                <th>Integrante</th>
                <th style={{ textAlign: 'right' }}>Patrimônio</th>
                <th style={{ textAlign: 'right' }}>Caixa</th>
                <th style={{ textAlign: 'right' }}>Investimentos</th>
                <th style={{ textAlign: 'right' }}>Receitas (Mês)</th>
                <th style={{ textAlign: 'right' }}>Gastos (Mês)</th>
                <th style={{ textAlign: 'right' }}>Faturas Abertas</th>
              </tr>
            </thead>
            <tbody>
              {summary.members_breakdown.map((row) => (
                <tr key={row.member.id}>
                  <td>
                    <MemberButton type="button" onClick={() => onSelectMember?.(row.member.id)}>
                      <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {row.member.role === 'responsible' ? (
                          <Shield size={13} />
                        ) : (
                          <User size={13} />
                        )}
                        {row.member.name}
                      </strong>
                      <span>
                        @{row.member.username} · {row.patrimony_share_percent.toFixed(1)}% do
                        patrimônio
                      </span>
                    </MemberButton>
                    <ShareBarTrack>
                      <ShareBarFill $percent={row.patrimony_share_percent} />
                    </ShareBarTrack>
                  </td>
                  <NumericCell>
                    {mask(formatCentsToBRL(row.total_patrimony_cents), privacyMode)}
                  </NumericCell>
                  <NumericCell>
                    {mask(formatCentsToBRL(row.cash_balance_cents), privacyMode)}
                  </NumericCell>
                  <NumericCell>
                    {mask(formatCentsToBRL(row.investment_value_cents), privacyMode)}
                  </NumericCell>
                  <NumericCell $tone="income">
                    {mask(formatCentsToBRL(row.monthly_incomes_cents), privacyMode)}
                  </NumericCell>
                  <NumericCell $tone="expense">
                    {mask(formatCentsToBRL(row.monthly_total_expenses_cents), privacyMode)}
                  </NumericCell>
                  <NumericCell>
                    {mask(formatCentsToBRL(row.open_invoices_total_cents), privacyMode)}
                  </NumericCell>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrapper>

        <MobileMemberList>
          {summary.members_breakdown.map((row) => (
            <MobileMemberCard key={row.member.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <MemberButton type="button" onClick={() => onSelectMember?.(row.member.id)}>
                  <strong>{row.member.name}</strong>
                  <span>@{row.member.username}</span>
                </MemberButton>
                <MemberChip>{row.patrimony_share_percent.toFixed(1)}%</MemberChip>
              </div>
              <MobileMetricGrid>
                <MobileMetric>
                  <span>Patrimônio</span>
                  <strong>{mask(formatCentsToBRL(row.total_patrimony_cents), privacyMode)}</strong>
                </MobileMetric>
                <MobileMetric>
                  <span>Caixa</span>
                  <strong>{mask(formatCentsToBRL(row.cash_balance_cents), privacyMode)}</strong>
                </MobileMetric>
                <MobileMetric>
                  <span>Investimentos</span>
                  <strong>{mask(formatCentsToBRL(row.investment_value_cents), privacyMode)}</strong>
                </MobileMetric>
                <MobileMetric>
                  <span>Gastos (Mês)</span>
                  <strong>
                    {mask(formatCentsToBRL(row.monthly_total_expenses_cents), privacyMode)}
                  </strong>
                </MobileMetric>
              </MobileMetricGrid>
            </MobileMemberCard>
          ))}
        </MobileMemberList>
      </Card>

      <ChartsGrid>
        <PatrimonyEvolutionChart
          evolution={evolutionQuery.data}
          period={period}
          onPeriodChange={setPeriod}
          privacyMode={privacyMode}
          isLoading={evolutionQuery.isLoading}
        />

        <AssetAllocationChart allocation={summary.allocation} privacyMode={privacyMode} />
      </ChartsGrid>

      <Card
        title="Próximos Eventos da Família (30 dias)"
        subtitle="Proventos previstos e despesas pendentes de todos os integrantes no escopo selecionado"
      >
        {eventsQuery.isLoading ? (
          <LoadingState message="Carregando próximos eventos..." />
        ) : events.length === 0 ? (
          <EmptyState
            title="Nenhum evento próximo"
            description="Não há proventos previstos ou despesas pendentes nos próximos 30 dias."
          />
        ) : (
          <EventList>
            {events.slice(0, 10).map((ev) => (
              <EventItem key={`${ev.kind}-${ev.id}`}>
                <EventLeft>
                  <EventIcon $kind={ev.kind}>
                    {ev.kind === 'dividend' ? <Coins size={16} /> : <Receipt size={16} />}
                  </EventIcon>
                  <EventInfo>
                    <EventTitleRow>
                      <EventTitle>
                        {ev.kind === 'dividend' ? `${ev.ticker} • Provento` : ev.description}
                      </EventTitle>
                      <MemberChip>{ev.member.name}</MemberChip>
                    </EventTitleRow>
                    <EventMeta>
                      {ev.kind === 'dividend' ? ev.asset_name : ev.category_name} •{' '}
                      {formatIsoDateBR(ev.due_date)}
                    </EventMeta>
                  </EventInfo>
                </EventLeft>

                <EventRight>
                  <EventAmount $kind={ev.kind}>
                    {privacyMode
                      ? 'R$ ••••••'
                      : `${ev.kind === 'dividend' ? '+' : '-'}${formatCentsToBRL(ev.amount_cents)}`}
                  </EventAmount>
                  <CountdownBadge>
                    <CalendarClock size={12} />
                    {formatCountdown(ev.days_remaining)}
                  </CountdownBadge>
                </EventRight>
              </EventItem>
            ))}
          </EventList>
        )}
      </Card>
    </Stack>
  );
}
