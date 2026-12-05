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
`;

const PnlText = styled.span<{ $positive: boolean }>`
  font-weight: 600;
  color: ${({ theme, $positive }) => ($positive ? theme.colors.income : theme.colors.expense)};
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
      )}
    </Card>
  );
}
