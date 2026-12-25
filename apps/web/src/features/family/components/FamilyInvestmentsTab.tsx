import { useMemo, useState } from 'react';
import { Briefcase, Coins, Landmark, TrendingUp } from 'lucide-react';
import styled from 'styled-components';
import { Card } from '../../../components/common/Card';
import { EmptyState } from '../../../components/common/EmptyState';
import { LoadingState } from '../../../components/common/LoadingState';
import { KpiCard } from '../../dashboard/components/KpiCard';
import {
  formatCentsToBRL,
  formatIsoDateBR,
  formatPercentBR,
} from '../../dashboard/utils/formatters';
import {
  useFamilyDividends,
  useFamilyFixedIncome,
  useFamilyInvestmentsPortfolio,
} from '../hooks/useFamily';

export interface FamilyInvestmentsTabProps {
  memberId?: string;
  privacyMode: boolean;
}

const ASSET_TYPE_LABELS: Record<string, string> = {
  stock: 'Ação',
  fii: 'FII',
  etf: 'ETF',
  bdr: 'BDR',
  fixed_income: 'Renda Fixa',
  other: 'Outro',
};

const PRODUCT_TYPE_LABELS: Record<string, string> = {
  cdb: 'CDB',
  lci_lca: 'LCI/LCA',
  tesouro: 'Tesouro',
  other: 'Outro',
};

const INDEXER_LABELS: Record<string, string> = {
  cdi: 'CDI',
  selic: 'Selic',
  ipca: 'IPCA+',
  prefixado: 'Prefixado',
};

const EVENT_TYPE_LABELS: Record<string, string> = {
  dividend: 'Dividendo',
  jcp: 'JCP',
  fii_yield: 'Rend. FII',
  amortization: 'Amortização',
  other: 'Outro',
};

const STATUS_LABELS: Record<string, string> = {
  paid: 'Pago',
  announced: 'Anunciado',
  pending: 'Pendente',
  cancelled: 'Cancelado',
};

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
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
`;

const ToggleGroup = styled.div`
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const ToggleBtn = styled.button<{ $active: boolean }>`
  border: none;
  border-radius: 7px;
  padding: 6px 12px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  background-color: ${({ theme, $active }) => ($active ? theme.colors.primary : 'transparent')};
  color: ${({ theme, $active }) => ($active ? theme.colors.onPrimary : theme.colors.textSecondary)};
`;

const YearSelect = styled.select`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 6px 10px;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
`;

const ControlsRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
`;

const TableWrapper = styled.div`
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  min-width: 680px;
  border-collapse: collapse;
  font-size: 0.875rem;

  th,
  td {
    padding: 11px 10px;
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
`;

const NumCell = styled.td<{ $tone?: 'income' | 'expense' }>`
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

const MobileList = styled.div`
  display: none;
  flex-direction: column;
  gap: 10px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const MobileTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
`;

const MobileGrid = styled.div`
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
    font-variant-numeric: tabular-nums;
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

const MemberBadge = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.primary};
  font-size: 0.6875rem;
  font-weight: 700;
  white-space: nowrap;
`;

const TypeBadge = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.6875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textSecondary};
  white-space: nowrap;
`;

const HoldersWrap = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

const StatusPill = styled.span<{ $paid: boolean }>`
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.6875rem;
  font-weight: 700;
  background-color: ${({ theme, $paid }) =>
    $paid ? theme.colors.incomeSoft : theme.colors.warningSoft};
  color: ${({ theme, $paid }) => ($paid ? theme.colors.income : theme.colors.warning)};
`;

function mask(value: string, privacyMode: boolean): string {
  return privacyMode ? 'R$ ••••••' : value;
}

function formatRate(indexer: string, rateValue: number): string {
  if (indexer === 'cdi') return `${rateValue}% CDI`;
  if (indexer === 'selic') return `${rateValue}% Selic`;
  if (indexer === 'ipca') return `IPCA + ${rateValue}%`;
  return `${rateValue}% a.a.`;
}

export function FamilyInvestmentsTab({ memberId, privacyMode }: FamilyInvestmentsTabProps) {
  const currentYear = new Date().getFullYear();
  const [portfolioView, setPortfolioView] = useState<'consolidated' | 'by_member'>('consolidated');
  const [dividendsYear, setDividendsYear] = useState(currentYear);
  const [dividendsTab, setDividendsTab] = useState<'upcoming' | 'history'>('upcoming');

  const years = useMemo(
    () => Array.from({ length: 6 }, (_, i) => currentYear - 3 + i),
    [currentYear],
  );

  const portfolioQuery = useFamilyInvestmentsPortfolio(memberId);
  const fixedIncomeQuery = useFamilyFixedIncome(memberId);
  const dividendsQuery = useFamilyDividends(dividendsYear, memberId);

  const portfolio = portfolioQuery.data;
  const fixedIncome = fixedIncomeQuery.data;
  const dividends = dividendsQuery.data;

  const varMarket = portfolio?.summary.total_market_value_cents ?? 0;
  const varCost = portfolio?.summary.total_cost_basis_cents ?? 0;
  const varPnlPct = portfolio?.summary.total_unrealized_pnl_percent ?? 0;

  const fiCurrent = fixedIncome?.summary.total_current_value_cents ?? 0;
  const fiPrincipal = fixedIncome?.summary.total_principal_cents ?? 0;
  const fiYield = fixedIncome?.summary.total_yield_cents ?? 0;

  const divMonth = dividends?.metrics.total_received_month_cents ?? 0;
  const divYear = dividends?.metrics.total_received_year_cents ?? 0;
  const div30 = dividends?.metrics.projected_30_days_cents ?? 0;
  const divTotalProj = dividends?.metrics.total_projected_cents ?? 0;

  const activeDividendsList =
    dividendsTab === 'upcoming' ? (dividends?.upcoming ?? []) : (dividends?.history ?? []);

  return (
    <Stack>
      <KpiGrid>
        <KpiCard
          title="Renda Variável"
          value={formatCentsToBRL(varMarket)}
          subtitle={`Custo: ${formatCentsToBRL(varCost)} (${formatPercentBR(varPnlPct)})`}
          icon={<TrendingUp size={18} />}
          tone={varPnlPct >= 0 ? 'income' : 'expense'}
          hidden={privacyMode}
        />

        <KpiCard
          title="Renda Fixa"
          value={formatCentsToBRL(fiCurrent)}
          subtitle={`Aplicado: ${formatCentsToBRL(fiPrincipal)} • Rend.: ${formatCentsToBRL(fiYield)}`}
          icon={<Landmark size={18} />}
          tone="primary"
          hidden={privacyMode}
        />

        <KpiCard
          title="Proventos no Mês"
          value={formatCentsToBRL(divMonth)}
          subtitle={`Ano ${dividendsYear}: ${formatCentsToBRL(divYear)}`}
          icon={<Coins size={18} />}
          tone="income"
          hidden={privacyMode}
        />

        <KpiCard
          title="Proventos Previstos (30d)"
          value={formatCentsToBRL(div30)}
          subtitle={`Total previsto: ${formatCentsToBRL(divTotalProj)}`}
          icon={<Briefcase size={18} />}
          tone="warning"
          hidden={privacyMode}
        />
      </KpiGrid>

      <Card
        title="Carteira de Renda Variável (Somente Leitura)"
        subtitle={`${portfolio?.summary.assets_count ?? 0} ticker(s) em custódia`}
        actions={
          <ToggleGroup>
            <ToggleBtn
              type="button"
              $active={portfolioView === 'consolidated'}
              onClick={() => setPortfolioView('consolidated')}
            >
              Consolidado por Ticker
            </ToggleBtn>
            <ToggleBtn
              type="button"
              $active={portfolioView === 'by_member'}
              onClick={() => setPortfolioView('by_member')}
            >
              Detalhado por Membro
            </ToggleBtn>
          </ToggleGroup>
        }
      >
        {portfolioQuery.isLoading ? (
          <LoadingState message="Carregando carteira de renda variável..." />
        ) : !portfolio || portfolio.positions_by_member.length === 0 ? (
          <EmptyState
            title="Sem posições em renda variável"
            description="Nenhuma posição ativa em ações, FIIs, ETFs ou BDRs no escopo selecionado."
          />
        ) : portfolioView === 'consolidated' ? (
          <>
            <TableWrapper>
              <Table>
                <thead>
                  <tr>
                    <th>Ativo</th>
                    <th>Titulares</th>
                    <th style={{ textAlign: 'right' }}>Qtd.</th>
                    <th style={{ textAlign: 'right' }}>PM Ponderado</th>
                    <th style={{ textAlign: 'right' }}>Valor Atual</th>
                    <th style={{ textAlign: 'right' }}>Lucro/Prejuízo</th>
                    <th style={{ textAlign: 'right' }}>Alocação</th>
                  </tr>
                </thead>
                <tbody>
                  {portfolio.consolidated_by_ticker.map((pos) => (
                    <tr key={pos.ticker}>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {pos.ticker}
                            <TypeBadge>
                              {ASSET_TYPE_LABELS[pos.asset_type] ?? pos.asset_type}
                            </TypeBadge>
                          </strong>
                          <span style={{ fontSize: '0.75rem', opacity: 0.75 }}>{pos.name}</span>
                        </div>
                      </td>
                      <td>
                        <HoldersWrap>
                          {pos.holders.map((h) => (
                            <MemberBadge key={h.member.id}>
                              {h.member.name} ({h.quantity})
                            </MemberBadge>
                          ))}
                        </HoldersWrap>
                      </td>
                      <NumCell>{pos.quantity}</NumCell>
                      <NumCell>
                        {mask(formatCentsToBRL(pos.average_price_cents), privacyMode)}
                      </NumCell>
                      <NumCell>
                        {mask(formatCentsToBRL(pos.market_value_cents), privacyMode)}
                      </NumCell>
                      <NumCell $tone={pos.unrealized_pnl_cents >= 0 ? 'income' : 'expense'}>
                        {privacyMode
                          ? '••••'
                          : `${formatCentsToBRL(pos.unrealized_pnl_cents)} (${formatPercentBR(pos.unrealized_pnl_percent)})`}
                      </NumCell>
                      <NumCell>{pos.allocation_percent.toFixed(1)}%</NumCell>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrapper>

            <MobileList>
              {portfolio.consolidated_by_ticker.map((pos) => (
                <MobileCard key={pos.ticker}>
                  <MobileTop>
                    <div>
                      <strong>{pos.ticker}</strong>{' '}
                      <TypeBadge>{ASSET_TYPE_LABELS[pos.asset_type] ?? pos.asset_type}</TypeBadge>
                      <div style={{ fontSize: '0.75rem', opacity: 0.75, marginTop: 2 }}>
                        {pos.name}
                      </div>
                    </div>
                    <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {mask(formatCentsToBRL(pos.market_value_cents), privacyMode)}
                    </strong>
                  </MobileTop>
                  <HoldersWrap>
                    {pos.holders.map((h) => (
                      <MemberBadge key={h.member.id}>
                        {h.member.name} ({h.quantity})
                      </MemberBadge>
                    ))}
                  </HoldersWrap>
                  <MobileGrid>
                    <MobileMetric>
                      <span>Quantidade / PM</span>
                      <strong>
                        {pos.quantity} ·{' '}
                        {mask(formatCentsToBRL(pos.average_price_cents), privacyMode)}
                      </strong>
                    </MobileMetric>
                    <MobileMetric>
                      <span>Resultado</span>
                      <strong>
                        {privacyMode
                          ? '••••'
                          : `${formatCentsToBRL(pos.unrealized_pnl_cents)} (${formatPercentBR(pos.unrealized_pnl_percent)})`}
                      </strong>
                    </MobileMetric>
                  </MobileGrid>
                </MobileCard>
              ))}
            </MobileList>
          </>
        ) : (
          <>
            <TableWrapper>
              <Table>
                <thead>
                  <tr>
                    <th>Ativo</th>
                    <th>Titular</th>
                    <th style={{ textAlign: 'right' }}>Qtd.</th>
                    <th style={{ textAlign: 'right' }}>Preço Médio</th>
                    <th style={{ textAlign: 'right' }}>Valor Atual</th>
                    <th style={{ textAlign: 'right' }}>Lucro/Prejuízo</th>
                    <th style={{ textAlign: 'right' }}>Alocação</th>
                  </tr>
                </thead>
                <tbody>
                  {portfolio.positions_by_member.map((pos) => (
                    <tr key={`${pos.member.id}-${pos.asset.id}`}>
                      <td>
                        <strong>{pos.asset.ticker}</strong>{' '}
                        <TypeBadge>
                          {ASSET_TYPE_LABELS[pos.asset.asset_type] ?? pos.asset.asset_type}
                        </TypeBadge>
                      </td>
                      <td>
                        <MemberBadge>{pos.member.name}</MemberBadge>
                      </td>
                      <NumCell>{pos.quantity}</NumCell>
                      <NumCell>
                        {mask(formatCentsToBRL(pos.average_price_cents), privacyMode)}
                      </NumCell>
                      <NumCell>
                        {mask(formatCentsToBRL(pos.market_value_cents), privacyMode)}
                      </NumCell>
                      <NumCell $tone={pos.unrealized_pnl_cents >= 0 ? 'income' : 'expense'}>
                        {privacyMode
                          ? '••••'
                          : `${formatCentsToBRL(pos.unrealized_pnl_cents)} (${formatPercentBR(pos.unrealized_pnl_percent)})`}
                      </NumCell>
                      <NumCell>{pos.allocation_percent.toFixed(1)}%</NumCell>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrapper>

            <MobileList>
              {portfolio.positions_by_member.map((pos) => (
                <MobileCard key={`${pos.member.id}-${pos.asset.id}`}>
                  <MobileTop>
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
                    >
                      <strong>{pos.asset.ticker}</strong>
                      <MemberBadge>{pos.member.name}</MemberBadge>
                    </div>
                    <strong>{mask(formatCentsToBRL(pos.market_value_cents), privacyMode)}</strong>
                  </MobileTop>
                  <MobileGrid>
                    <MobileMetric>
                      <span>Qtd. / PM</span>
                      <strong>
                        {pos.quantity} ·{' '}
                        {mask(formatCentsToBRL(pos.average_price_cents), privacyMode)}
                      </strong>
                    </MobileMetric>
                    <MobileMetric>
                      <span>Resultado</span>
                      <strong>
                        {privacyMode
                          ? '••••'
                          : `${formatCentsToBRL(pos.unrealized_pnl_cents)} (${formatPercentBR(pos.unrealized_pnl_percent)})`}
                      </strong>
                    </MobileMetric>
                  </MobileGrid>
                </MobileCard>
              ))}
            </MobileList>
          </>
        )}
      </Card>

      <Card
        title="Renda Fixa da Família (Somente Leitura)"
        subtitle={`${fixedIncome?.summary.count ?? 0} título(s) ativos`}
      >
        {fixedIncomeQuery.isLoading ? (
          <LoadingState message="Carregando títulos de renda fixa..." />
        ) : !fixedIncome || fixedIncome.items.length === 0 ? (
          <EmptyState
            title="Nenhum título de renda fixa"
            description="Não há aplicações ativas em renda fixa no escopo selecionado."
          />
        ) : (
          <>
            <TableWrapper>
              <Table>
                <thead>
                  <tr>
                    <th>Título</th>
                    <th>Titular</th>
                    <th>Rentabilidade</th>
                    <th>Aplicação</th>
                    <th style={{ textAlign: 'right' }}>Principal</th>
                    <th style={{ textAlign: 'right' }}>Valor Atual</th>
                    <th style={{ textAlign: 'right' }}>Rendimento</th>
                  </tr>
                </thead>
                <tbody>
                  {fixedIncome.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {item.name}
                            <TypeBadge>
                              {PRODUCT_TYPE_LABELS[item.product_type] ?? item.product_type}
                            </TypeBadge>
                          </strong>
                          <span style={{ fontSize: '0.75rem', opacity: 0.75 }}>
                            {item.institution ?? INDEXER_LABELS[item.indexer] ?? item.indexer}
                          </span>
                        </div>
                      </td>
                      <td>
                        <MemberBadge>{item.member.name}</MemberBadge>
                      </td>
                      <td>{formatRate(item.indexer, item.rate_value)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {formatIsoDateBR(item.application_date)}
                      </td>
                      <NumCell>{mask(formatCentsToBRL(item.principal_cents), privacyMode)}</NumCell>
                      <NumCell>
                        {mask(formatCentsToBRL(item.current_value_cents), privacyMode)}
                      </NumCell>
                      <NumCell $tone={item.yield_cents >= 0 ? 'income' : 'expense'}>
                        {privacyMode
                          ? '••••'
                          : `${formatCentsToBRL(item.yield_cents)} (${formatPercentBR(item.yield_percent)})`}
                      </NumCell>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrapper>

            <MobileList>
              {fixedIncome.items.map((item) => (
                <MobileCard key={item.id}>
                  <MobileTop>
                    <div>
                      <strong>{item.name}</strong>
                      <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                        <MemberBadge>{item.member.name}</MemberBadge>
                        <TypeBadge>{formatRate(item.indexer, item.rate_value)}</TypeBadge>
                      </div>
                    </div>
                    <strong>{mask(formatCentsToBRL(item.current_value_cents), privacyMode)}</strong>
                  </MobileTop>
                  <MobileGrid>
                    <MobileMetric>
                      <span>Principal</span>
                      <strong>{mask(formatCentsToBRL(item.principal_cents), privacyMode)}</strong>
                    </MobileMetric>
                    <MobileMetric>
                      <span>Rendimento</span>
                      <strong>
                        {privacyMode
                          ? '••••'
                          : `${formatCentsToBRL(item.yield_cents)} (${formatPercentBR(item.yield_percent)})`}
                      </strong>
                    </MobileMetric>
                  </MobileGrid>
                </MobileCard>
              ))}
            </MobileList>
          </>
        )}
      </Card>

      <Card
        title="Proventos da Família (Somente Leitura)"
        subtitle="Dividendos, JCP e rendimentos de FIIs dos participantes"
        actions={
          <ControlsRow>
            <ToggleGroup>
              <ToggleBtn
                type="button"
                $active={dividendsTab === 'upcoming'}
                onClick={() => setDividendsTab('upcoming')}
              >
                Próximos ({dividends?.upcoming.length ?? 0})
              </ToggleBtn>
              <ToggleBtn
                type="button"
                $active={dividendsTab === 'history'}
                onClick={() => setDividendsTab('history')}
              >
                Histórico {dividendsYear} ({dividends?.history.length ?? 0})
              </ToggleBtn>
            </ToggleGroup>

            <YearSelect
              aria-label="Ano dos proventos"
              value={dividendsYear}
              onChange={(e) => setDividendsYear(Number(e.target.value))}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </YearSelect>
          </ControlsRow>
        }
      >
        {dividendsQuery.isLoading ? (
          <LoadingState message="Carregando proventos da família..." />
        ) : activeDividendsList.length === 0 ? (
          <EmptyState
            title="Nenhum provento encontrado"
            description={
              dividendsTab === 'upcoming'
                ? 'Não há proventos futuros anunciados para o escopo selecionado.'
                : `Nenhum provento registrado no histórico de ${dividendsYear}.`
            }
          />
        ) : (
          <>
            <TableWrapper>
              <Table>
                <thead>
                  <tr>
                    <th>Ativo</th>
                    <th>Titular</th>
                    <th>Tipo</th>
                    <th>Pagamento</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {activeDividendsList.map((div) => (
                    <tr key={div.id}>
                      <td>
                        <strong>{div.ticker}</strong>
                        <div style={{ fontSize: '0.75rem', opacity: 0.75 }}>{div.asset_name}</div>
                      </td>
                      <td>
                        <MemberBadge>{div.member.name}</MemberBadge>
                      </td>
                      <td>
                        <TypeBadge>{EVENT_TYPE_LABELS[div.event_type] ?? div.event_type}</TypeBadge>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatIsoDateBR(div.payment_date)}</td>
                      <td>
                        <StatusPill $paid={div.payment_status === 'paid'}>
                          {STATUS_LABELS[div.payment_status] ?? div.payment_status}
                        </StatusPill>
                      </td>
                      <NumCell $tone="income">
                        {mask(formatCentsToBRL(div.total_amount_cents), privacyMode)}
                      </NumCell>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </TableWrapper>

            <MobileList>
              {activeDividendsList.map((div) => (
                <MobileCard key={div.id}>
                  <MobileTop>
                    <div>
                      <strong>{div.ticker}</strong>{' '}
                      <TypeBadge>{EVENT_TYPE_LABELS[div.event_type] ?? div.event_type}</TypeBadge>
                      <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                        <MemberBadge>{div.member.name}</MemberBadge>
                        <StatusPill $paid={div.payment_status === 'paid'}>
                          {STATUS_LABELS[div.payment_status] ?? div.payment_status}
                        </StatusPill>
                      </div>
                    </div>
                    <strong style={{ color: '#16A34A', fontVariantNumeric: 'tabular-nums' }}>
                      {mask(formatCentsToBRL(div.total_amount_cents), privacyMode)}
                    </strong>
                  </MobileTop>
                  <div style={{ fontSize: '0.75rem', opacity: 0.75 }}>
                    Pagamento: {formatIsoDateBR(div.payment_date)} · Data-Com:{' '}
                    {formatIsoDateBR(div.com_date)}
                  </div>
                </MobileCard>
              ))}
            </MobileList>
          </>
        )}
      </Card>
    </Stack>
  );
}
