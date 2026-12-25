import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Settings, Trash2 } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { EmptyState } from '../../../components/common/EmptyState';
import { LoadingState } from '../../../components/common/LoadingState';
import { FixedIncomeModal } from '../components/FixedIncomeModal';
import { RedeemFixedIncomeModal } from '../components/RedeemFixedIncomeModal';
import { InvestmentSettingsModal } from '../components/InvestmentSettingsModal';
import { PortfolioTable } from '../components/PortfolioTable';
import { useFixedIncome, useFixedIncomeMutations } from '../hooks/useFixedIncome';
import { usePortfolio } from '../hooks/usePortfolio';
import { formatCentsToBRL } from '../schemas/investment-form.schema';
import type { FixedIncomeIndexer, FixedIncomeItem, FixedIncomeProductType } from '../types';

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

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};

  ${({ theme }) => theme.media.mobile} {
    width: 100%;

    & > button:last-child {
      flex: 1;
    }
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

const KpiCard = styled.div`
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.md};
  box-shadow: ${({ theme }) => theme.shadows.card};
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    padding: 12px;
    gap: 4px;
  }
`;

const KpiLabel = styled.span`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-weight: 500;

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.75rem;
  }
`;

const KpiValue = styled.strong<{ $tone?: 'positive' | 'negative' }>`
  font-size: clamp(1rem, 4vw, 1.375rem);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
  color: ${({ theme, $tone }) =>
    $tone === 'positive'
      ? theme.colors.income
      : $tone === 'negative'
        ? theme.colors.expense
        : theme.colors.textPrimary};
`;

const KpiHint = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TableWrapper = styled.div`
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  min-width: 780px;
  border-collapse: collapse;
  font-size: 0.9rem;
`;

const Th = styled.th<{ $align?: 'left' | 'right' }>`
  text-align: ${({ $align }) => $align ?? 'left'};
  padding: 12px 10px;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-weight: 600;
  font-size: 0.8125rem;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  white-space: nowrap;
`;

const Tr = styled.tr`
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};

  &:hover {
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

const Td = styled.td<{ $align?: 'left' | 'right'; $nowrap?: boolean }>`
  text-align: ${({ $align }) => $align ?? 'left'};
  padding: 12px 10px;
  color: ${({ theme }) => theme.colors.textPrimary};
  vertical-align: middle;
  white-space: ${({ $nowrap }) => ($nowrap ? 'nowrap' : 'normal')};
`;

const YieldText = styled.span`
  color: ${({ theme }) => theme.colors.income};
  font-weight: 600;
`;

const DeleteBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;

  ${({ theme }) => theme.media.mobile} {
    width: 44px;
    height: 44px;
    flex-shrink: 0;
  }

  &:hover {
    color: ${({ theme }) => theme.colors.expense};
    border-color: ${({ theme }) => theme.colors.expense};
  }
`;

const MobileFixedIncomeList = styled.div`
  display: none;
  flex-direction: column;
  gap: 10px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileFixedCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const MobileFixedTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
`;

const MobileFixedTitleGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

const MobileFixedBadges = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
`;

const SmallChip = styled.span`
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

const MobileFixedAmountGroup = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  flex-shrink: 0;
  text-align: right;
  font-variant-numeric: tabular-nums;
`;

const MobileFixedMeta = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  strong {
    display: block;
    font-size: 0.8125rem;
    color: ${({ theme }) => theme.colors.textPrimary};
    margin-top: 2px;
  }
`;

const MobileFixedActions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;

  & > button:first-child {
    flex: 1;
  }
`;

const PRODUCT_LABELS: Record<FixedIncomeProductType, string> = {
  cdb: 'CDB',
  lci_lca: 'LCI / LCA',
  tesouro: 'Tesouro',
  other: 'Outro',
};

const INDEXER_LABELS: Record<FixedIncomeIndexer, string> = {
  cdi: 'CDI',
  selic: 'Selic',
  ipca: 'IPCA',
  prefixado: 'Pré',
};

function formatRate(indexer: FixedIncomeIndexer, rateValue: number): string {
  const formatted = rateValue.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  if (indexer === 'cdi' || indexer === 'selic') {
    return `${formatted}% ${INDEXER_LABELS[indexer]}`;
  }
  if (indexer === 'ipca') {
    return `IPCA + ${formatted}% a.a.`;
  }
  return `${formatted}% a.a.`;
}

export function GeneralInvestmentsPage() {
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [redeemItem, setRedeemItem] = useState<FixedIncomeItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const fixedIncomeQuery = useFixedIncome();
  const portfolioQuery = usePortfolio();
  const mutations = useFixedIncomeMutations();

  const fixedData = fixedIncomeQuery.data;
  const portfolio = portfolioQuery.data;
  const isLoading = fixedIncomeQuery.isLoading || portfolioQuery.isLoading;

  const fixedCurrent = fixedData?.summary.total_current_value_cents ?? 0;
  const fixedPrincipal = fixedData?.summary.total_principal_cents ?? 0;
  const fixedYield = fixedData?.summary.total_yield_cents ?? 0;

  const stocksMarket = portfolio?.summary.total_market_value_cents ?? 0;
  const stocksCost = portfolio?.summary.total_cost_basis_cents ?? 0;
  const stocksPnl = portfolio?.summary.total_pnl_cents ?? 0;

  const totalCurrent = fixedCurrent + stocksMarket;
  const totalCost = fixedPrincipal + stocksCost;
  const totalYield = fixedYield + stocksPnl;
  const cdiRate = fixedData?.settings.cdi_annual_rate ?? 14.15;

  return (
    <PageWrapper>
      <PageHeader>
        <TitleBlock>
          <Title>Investimentos</Title>
          <Subtitle>
            Visão geral de Renda Fixa (CDI: {cdiRate.toLocaleString('pt-BR')}% a.a.) e posições em
            custódia.
          </Subtitle>
        </TitleBlock>

        <HeaderActions>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Configurações de investimentos"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={16} />
          </Button>
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus size={16} /> Novo Investimento
          </Button>
        </HeaderActions>
      </PageHeader>

      {isLoading ? (
        <LoadingState message="Carregando investimentos..." />
      ) : (
        <>
          <KpiGrid>
            <KpiCard>
              <KpiLabel>Total Investido</KpiLabel>
              <KpiValue>{formatCentsToBRL(totalCurrent)}</KpiValue>
              <KpiHint>Custo aplicado: {formatCentsToBRL(totalCost)}</KpiHint>
            </KpiCard>

            <KpiCard>
              <KpiLabel>Renda Fixa</KpiLabel>
              <KpiValue>{formatCentsToBRL(fixedCurrent)}</KpiValue>
              <KpiHint>
                {fixedData?.summary.count ?? 0} título(s) • +{formatCentsToBRL(fixedYield)}
              </KpiHint>
            </KpiCard>

            <KpiCard>
              <KpiLabel>Ações / Custódia</KpiLabel>
              <KpiValue>{formatCentsToBRL(stocksMarket)}</KpiValue>
              <KpiHint>{portfolio?.summary.assets_count ?? 0} ativo(s) em carteira</KpiHint>
            </KpiCard>

            <KpiCard>
              <KpiLabel>Rendimento Acumulado</KpiLabel>
              <KpiValue $tone={totalYield >= 0 ? 'positive' : 'negative'}>
                {totalYield >= 0 ? '+' : ''}
                {formatCentsToBRL(totalYield)}
              </KpiValue>
              <KpiHint>Renda Fixa + Ações</KpiHint>
            </KpiCard>
          </KpiGrid>

          <Card
            title="Renda Fixa"
            subtitle="Títulos com rendimento calculado diariamente em dias úteis"
          >
            {!fixedData || fixedData.items.length === 0 ? (
              <EmptyState
                title="Nenhum investimento de Renda Fixa"
                description="Clique em 'Novo Investimento' para cadastrar seu primeiro CDB, LCI/LCA ou Tesouro."
              />
            ) : (
              <>
                <TableWrapper>
                  <Table>
                    <thead>
                      <tr>
                        <Th>Título</Th>
                        <Th>Produto</Th>
                        <Th>Taxa</Th>
                        <Th>Aplicação</Th>
                        <Th $align="right">Dias Úteis</Th>
                        <Th $align="right">Aplicado</Th>
                        <Th $align="right">Rendimento</Th>
                        <Th $align="right">Valor Atual</Th>
                        <Th $align="right">Ações</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {fixedData.items.map((item) => (
                        <Tr key={item.id}>
                          <Td>
                            <strong>{item.name}</strong>
                            {item.institution && (
                              <div style={{ fontSize: '0.75rem', opacity: 0.7 }}>
                                {item.institution}
                              </div>
                            )}
                          </Td>
                          <Td $nowrap>{PRODUCT_LABELS[item.product_type]}</Td>
                          <Td $nowrap>{formatRate(item.indexer, item.rate_value)}</Td>
                          <Td $nowrap>{item.application_date}</Td>
                          <Td $align="right" $nowrap>
                            {item.business_days}
                          </Td>
                          <Td $align="right" $nowrap>
                            {formatCentsToBRL(item.principal_cents)}
                          </Td>
                          <Td $align="right" $nowrap>
                            <YieldText>
                              +{formatCentsToBRL(item.yield_cents)} ({item.yield_percent}%)
                            </YieldText>
                          </Td>
                          <Td $align="right" $nowrap>
                            <strong>{formatCentsToBRL(item.current_value_cents)}</strong>
                          </Td>
                          <Td $align="right" $nowrap>
                            <div
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
                            >
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => setRedeemItem(item)}
                              >
                                Resgatar
                              </Button>
                              <DeleteBtn
                                type="button"
                                title="Excluir investimento"
                                aria-label={`Excluir ${item.name}`}
                                onClick={() => {
                                  if (window.confirm(`Deseja excluir "${item.name}"?`)) {
                                    void mutations.deleteFixedIncome.mutateAsync(item.id);
                                  }
                                }}
                              >
                                <Trash2 size={14} />
                              </DeleteBtn>
                            </div>
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrapper>

                <MobileFixedIncomeList>
                  {fixedData.items.map((item) => (
                    <MobileFixedCard key={item.id}>
                      <MobileFixedTop>
                        <MobileFixedTitleGroup>
                          <strong>{item.name}</strong>
                          {item.institution && (
                            <span style={{ fontSize: '0.75rem', opacity: 0.75 }}>
                              {item.institution}
                            </span>
                          )}
                          <MobileFixedBadges>
                            <SmallChip>{PRODUCT_LABELS[item.product_type]}</SmallChip>
                            <SmallChip>{formatRate(item.indexer, item.rate_value)}</SmallChip>
                          </MobileFixedBadges>
                        </MobileFixedTitleGroup>

                        <MobileFixedAmountGroup>
                          <strong>{formatCentsToBRL(item.current_value_cents)}</strong>
                          <YieldText style={{ fontSize: '0.75rem' }}>
                            +{formatCentsToBRL(item.yield_cents)} ({item.yield_percent}%)
                          </YieldText>
                        </MobileFixedAmountGroup>
                      </MobileFixedTop>

                      <MobileFixedMeta>
                        <div>
                          Aplicado
                          <strong>{formatCentsToBRL(item.principal_cents)}</strong>
                        </div>
                        <div>
                          Data
                          <strong>{item.application_date.split('-').reverse().join('/')}</strong>
                        </div>
                        <div>
                          Dias úteis
                          <strong>{item.business_days}</strong>
                        </div>
                      </MobileFixedMeta>

                      <MobileFixedActions>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setRedeemItem(item)}
                        >
                          Resgatar
                        </Button>
                        <DeleteBtn
                          type="button"
                          title="Excluir investimento"
                          aria-label={`Excluir ${item.name}`}
                          onClick={() => {
                            if (window.confirm(`Deseja excluir "${item.name}"?`)) {
                              void mutations.deleteFixedIncome.mutateAsync(item.id);
                            }
                          }}
                        >
                          <Trash2 size={16} />
                        </DeleteBtn>
                      </MobileFixedActions>
                    </MobileFixedCard>
                  ))}
                </MobileFixedIncomeList>
              </>
            )}
          </Card>

          <Card
            title="Posições em Custódia"
            subtitle="Resumo das posições de renda variável cadastradas em Ações"
          >
            <PortfolioTable
              positions={portfolio?.positions ?? []}
              onSelectAsset={() => navigate('/stocks')}
              onUpdatePrice={() => navigate('/stocks')}
              onNewTransaction={() => navigate('/stocks')}
            />
          </Card>
        </>
      )}

      <FixedIncomeModal
        isOpen={modalOpen}
        isSubmitting={mutations.createFixedIncome.isPending}
        onClose={() => setModalOpen(false)}
        onSubmit={async (payload) => {
          await mutations.createFixedIncome.mutateAsync(payload);
        }}
      />

      <RedeemFixedIncomeModal
        isOpen={Boolean(redeemItem)}
        item={redeemItem}
        isSubmitting={mutations.redeemFixedIncome.isPending}
        onClose={() => setRedeemItem(null)}
        onConfirm={async (payload) => {
          await mutations.redeemFixedIncome.mutateAsync(payload);
        }}
      />

      <InvestmentSettingsModal
        isOpen={settingsOpen}
        cdiAnnualRate={cdiRate}
        isSubmitting={mutations.updateSettings.isPending}
        onClose={() => setSettingsOpen(false)}
        onSubmit={async (payload) => {
          await mutations.updateSettings.mutateAsync(payload);
        }}
      />
    </PageWrapper>
  );
}
