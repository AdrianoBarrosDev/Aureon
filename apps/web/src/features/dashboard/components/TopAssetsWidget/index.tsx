import styled from 'styled-components';
import { Card } from '../../../../components/common/Card';
import { EmptyState } from '../../../../components/common/EmptyState';
import type { DashboardTopAssetItem } from '../../types';
import { formatCentsToBRL, formatPercentBR } from '../../utils/formatters';

export interface TopAssetsWidgetProps {
  assets: DashboardTopAssetItem[];
  privacyMode: boolean;
}

const TableWrap = styled.div`
  width: 100%;
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
`;

const Th = styled.th`
  text-align: left;
  padding: 8px 10px;
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: ${({ theme }) => theme.colors.textMuted};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`;

const Td = styled.td`
  padding: 10px;
  color: ${({ theme }) => theme.colors.textPrimary};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  white-space: nowrap;
`;

const Ticker = styled.div`
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const AssetName = styled.div`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PnlText = styled.span<{ $positive: boolean }>`
  font-weight: 600;
  color: ${({ theme, $positive }) => ($positive ? theme.colors.income : theme.colors.expense)};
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
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const MobileLeft = styled.div`
  min-width: 0;
  flex: 1;
`;

const MobileTickerLine = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const WeightChip = styled.span`
  font-size: 0.6875rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textSecondary};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.pill};
  padding: 1px 7px;
  flex-shrink: 0;
`;

const MobileRight = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
`;

const MobileMarketVal = styled.strong`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

export function TopAssetsWidget({ assets, privacyMode }: TopAssetsWidgetProps) {
  return (
    <Card title="Ativos em Destaque" subtitle="Maiores posições da carteira por valor de mercado">
      {assets.length === 0 ? (
        <EmptyState
          title="Carteira vazia"
          description="Cadastre ativos e registre operações de compra para acompanhar seus destaques."
        />
      ) : (
        <>
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Ativo</Th>
                  <Th>Valor Atual</Th>
                  <Th>Resultado</Th>
                  <Th>Peso</Th>
                </tr>
              </thead>
              <tbody>
                {assets.map((asset) => {
                  const isPositive = asset.unrealized_pnl_cents >= 0;
                  return (
                    <tr key={asset.asset_id}>
                      <Td>
                        <Ticker>{asset.ticker}</Ticker>
                        <AssetName>{asset.name}</AssetName>
                      </Td>
                      <Td>
                        {privacyMode ? 'R$ ••••••' : formatCentsToBRL(asset.market_value_cents)}
                      </Td>
                      <Td>
                        <PnlText $positive={isPositive}>
                          {privacyMode
                            ? '••••••'
                            : `${formatCentsToBRL(asset.unrealized_pnl_cents)} (${formatPercentBR(asset.unrealized_pnl_percent)})`}
                        </PnlText>
                      </Td>
                      <Td>{asset.allocation_percent.toFixed(1)}%</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>

          <MobileList>
            {assets.map((asset) => {
              const isPositive = asset.unrealized_pnl_cents >= 0;
              return (
                <MobileRow key={asset.asset_id}>
                  <MobileLeft>
                    <MobileTickerLine>
                      <Ticker>{asset.ticker}</Ticker>
                      <WeightChip>{asset.allocation_percent.toFixed(1)}%</WeightChip>
                    </MobileTickerLine>
                    <AssetName>{asset.name}</AssetName>
                  </MobileLeft>
                  <MobileRight>
                    <MobileMarketVal>
                      {privacyMode ? 'R$ ••••••' : formatCentsToBRL(asset.market_value_cents)}
                    </MobileMarketVal>
                    <PnlText $positive={isPositive} style={{ fontSize: '0.75rem' }}>
                      {privacyMode
                        ? '••••••'
                        : `${formatCentsToBRL(asset.unrealized_pnl_cents)} (${formatPercentBR(asset.unrealized_pnl_percent)})`}
                    </PnlText>
                  </MobileRight>
                </MobileRow>
              );
            })}
          </MobileList>
        </>
      )}
    </Card>
  );
}
