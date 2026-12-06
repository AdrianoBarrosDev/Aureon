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
`;

const Subtitle = styled.p`
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const KpiGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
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
`;

const KpiLabel = styled.span`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-weight: 500;
`;

const KpiValue = styled.strong<{ $tone?: 'positive' | 'negative' }>`
  font-size: 1.375rem;
  font-weight: 700;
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
`;

const Table = styled.table`
  width: 100%;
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
`;

const Tr = styled.tr`
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};

  &:hover {
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

const Td = styled.td<{ $align?: 'left' | 'right' }>`
  text-align: ${({ $align }) => $align ?? 'left'};
  padding: 12px 10px;
  color: ${({ theme }) => theme.colors.textPrimary};
  vertical-align: middle;
`;

const DeleteBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.colors.expense};
    border-color: ${({ theme }) => theme.colors.expense};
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
                        <Td>{PRODUCT_LABELS[item.product_type]}</Td>
                        <Td>{formatRate(item.indexer, item.rate_value)}</Td>
                        <Td>{item.application_date}</Td>
                        <Td $align="right">{item.business_days}</Td>
                        <Td $align="right">{formatCentsToBRL(item.principal_cents)}</Td>
                        <Td $align="right" style={{ color: '#16A34A', fontWeight: 600 }}>
                          +{formatCentsToBRL(item.yield_cents)} ({item.yield_percent}%)
                        </Td>
                        <Td $align="right">
                          <strong>{formatCentsToBRL(item.current_value_cents)}</strong>
                        </Td>
                        <Td $align="right">
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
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
