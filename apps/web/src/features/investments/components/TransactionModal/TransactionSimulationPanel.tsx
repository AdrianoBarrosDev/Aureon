import styled from 'styled-components';
import { formatCentsToBRL } from '../../schemas/investment-form.schema';
import type { TransactionSimulationResult } from '../../utils/simulate-transaction';

const PanelContainer = styled.aside`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.md};
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
`;

const PanelHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const PanelTitle = styled.h3`
  font-size: 0.9375rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0;
`;

const MetricsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;

  ${({ theme }) => theme.media.xs} {
    grid-template-columns: 1fr;
  }
`;

const MetricCard = styled.div`
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 12px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const MetricLabel = styled.span`
  font-size: 0.75rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const MetricValue = styled.strong<{ $tone?: 'primary' | 'income' | 'expense' }>`
  font-size: clamp(0.9375rem, 3.6vw, 1.0625rem);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: ${({ theme, $tone }) => {
    if ($tone === 'expense') return theme.colors.expense;
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'primary') return theme.colors.primary;
    return theme.colors.textPrimary;
  }};
  overflow-wrap: anywhere;
  line-height: 1.25;
`;

const MetricHint = styled.small`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const DetailsCard = styled.div`
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 4px 12px;
`;

const DetailRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding: 9px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.75rem;

  &:last-child {
    border-bottom: none;
  }
`;

const DetailLabel = styled.span`
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const DetailValue = styled.strong<{ $tone?: 'neutral' | 'income' | 'expense' | 'muted' }>`
  text-align: right;
  font-weight: 600;
  color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'expense') return theme.colors.expense;
    if ($tone === 'muted') return theme.colors.textMuted;
    return theme.colors.textPrimary;
  }};
`;

const NoteBox = styled.p<{ $isError?: boolean }>`
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.45;
  color: ${({ theme, $isError }) =>
    $isError ? theme.colors.expense : theme.colors.textSecondary};
  background-color: ${({ theme, $isError }) =>
    $isError ? theme.colors.expenseSoft : 'transparent'};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: ${({ $isError }) => ($isError ? '8px 10px' : '0')};
`;

export interface TransactionSimulationPanelProps {
  simulation: TransactionSimulationResult;
  recordCashTransaction: boolean;
}

function formatShares(qty: number): string {
  const formatted = qty.toLocaleString('pt-BR', { maximumFractionDigits: 8 });
  return `${formatted} ${qty === 1 ? 'ação' : 'ações'}`;
}

export function TransactionSimulationPanel({
  simulation,
  recordCashTransaction,
}: TransactionSimulationPanelProps) {
  const isBuy = simulation.transactionType === 'buy';

  const pmHint = simulation.isInvalidQuantity
    ? 'Excede o saldo disponível'
    : !simulation.hasUnitPrice
      ? 'Aguardando preço unitário'
      : isBuy
        ? simulation.pmDirection === 'up'
          ? 'PM aumentou'
          : simulation.pmDirection === 'down'
            ? 'PM diminuiu'
            : 'PM sem alteração'
        : simulation.finalQty === 0
          ? 'Posição encerrada'
          : 'PM das ações restantes';

  const investedHint =
    !simulation.isInvalidQuantity && !simulation.hasUnitPrice ? 'Posição atual' : 'Após operação';

  const variationTone: 'neutral' | 'income' | 'expense' =
    simulation.isInvalidQuantity ||
    !simulation.hasUnitPrice ||
    !isBuy ||
    simulation.pmDirection === 'unchanged'
      ? 'neutral'
      : simulation.pmDirection === 'up'
        ? 'expense'
        : 'income';

  const realizedTone: 'neutral' | 'income' | 'expense' =
    simulation.isInvalidQuantity || !simulation.hasUnitPrice || simulation.realizedPnlCents === 0
      ? 'neutral'
      : simulation.realizedPnlCents > 0
        ? 'income'
        : 'expense';

  const explanation = simulation.isInvalidQuantity
    ? 'A quantidade vendida não pode superar seu saldo de ações em custódia.'
    : !simulation.hasUnitPrice
      ? 'Informe o preço unitário para simular o impacto no preço médio, total investido e resultado.'
      : isBuy
        ? 'A compra será incorporada à posição. O novo PM considera o custo anterior, a compra e as taxas.'
        : 'O PM das ações restantes é preservado. O resultado realizado considera preço de venda, PM anterior e taxas.';

  return (
    <PanelContainer aria-label="Simulação da carteira em tempo real">
      <PanelHeader>
        <PanelTitle>Simulação da carteira</PanelTitle>
      </PanelHeader>

      <MetricsGrid>
        <MetricCard>
          <MetricLabel>Novo Preço Médio</MetricLabel>
          <MetricValue $tone={simulation.isInvalidQuantity ? 'expense' : undefined}>
            {simulation.isInvalidQuantity
              ? 'Quantidade inválida'
              : formatCentsToBRL(simulation.newAvgPriceCents)}
          </MetricValue>
          <MetricHint>{pmHint}</MetricHint>
        </MetricCard>

        <MetricCard>
          <MetricLabel>Total investido</MetricLabel>
          <MetricValue>
            {simulation.isInvalidQuantity ? '—' : formatCentsToBRL(simulation.investedCents)}
          </MetricValue>
          <MetricHint>{investedHint}</MetricHint>
        </MetricCard>

        <MetricCard>
          <MetricLabel>Quantidade final</MetricLabel>
          <MetricValue>
            {simulation.isInvalidQuantity
              ? '—'
              : simulation.finalQty.toLocaleString('pt-BR', { maximumFractionDigits: 8 })}
          </MetricValue>
          <MetricHint>Ações na carteira</MetricHint>
        </MetricCard>

        <MetricCard>
          <MetricLabel>Valor da operação</MetricLabel>
          <MetricValue>{formatCentsToBRL(simulation.grossCents)}</MetricValue>
          <MetricHint>Sem taxas</MetricHint>
        </MetricCard>
      </MetricsGrid>

      <DetailsCard>
        <DetailRow>
          <DetailLabel>PM atual</DetailLabel>
          <DetailValue>{formatCentsToBRL(simulation.oldAvgPriceCents)}</DetailValue>
        </DetailRow>

        <DetailRow>
          <DetailLabel>Variação do PM</DetailLabel>
          <DetailValue $tone={variationTone}>
            {simulation.isInvalidQuantity
              ? '—'
              : `${simulation.pmVariationCents > 0 ? '+' : ''}${formatCentsToBRL(simulation.pmVariationCents)}`}
          </DetailValue>
        </DetailRow>

        <DetailRow>
          <DetailLabel>Quantidade atual</DetailLabel>
          <DetailValue>{formatShares(simulation.oldQty)}</DetailValue>
        </DetailRow>

        <DetailRow>
          <DetailLabel>Nova quantidade</DetailLabel>
          <DetailValue>
            {simulation.isInvalidQuantity ? '—' : formatShares(simulation.finalQty)}
          </DetailValue>
        </DetailRow>

        <DetailRow>
          <DetailLabel>Taxas da operação</DetailLabel>
          <DetailValue>{formatCentsToBRL(simulation.feesCents)}</DetailValue>
        </DetailRow>

        <DetailRow>
          <DetailLabel>{isBuy ? 'Saída de caixa' : 'Entrada de caixa'}</DetailLabel>
          <DetailValue $tone={!recordCashTransaction ? 'muted' : 'neutral'}>
            {!recordCashTransaction
              ? 'R$ 0,00 (desativado)'
              : simulation.isInvalidQuantity
                ? '—'
                : formatCentsToBRL(simulation.cashFlowCents)}
          </DetailValue>
        </DetailRow>

        <DetailRow>
          <DetailLabel>Resultado realizado</DetailLabel>
          <DetailValue $tone={realizedTone}>
            {simulation.isInvalidQuantity
              ? '—'
              : formatCentsToBRL(simulation.realizedPnlCents)}
          </DetailValue>
        </DetailRow>
      </DetailsCard>

      <NoteBox $isError={simulation.isInvalidQuantity}>{explanation}</NoteBox>
    </PanelContainer>
  );
}
