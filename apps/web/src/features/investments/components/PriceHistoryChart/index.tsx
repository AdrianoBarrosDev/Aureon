import Decimal from 'decimal.js';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import styled, { useTheme } from 'styled-components';
import { EmptyState } from '../../../../components/common/EmptyState';
import { formatCompactBRL, useIsMobile } from '../../../../hooks/useIsMobile';
import { formatCentsToBRL } from '../../schemas/investment-form.schema';
import type { AssetPrice } from '../../types';

const ChartBox = styled.div`
  width: 100%;
  height: 220px;

  ${({ theme }) => theme.media.mobile} {
    height: 200px;
  }
`;

const TooltipBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 8px 12px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    payload?: {
      price_cents: number;
      reference_date: string;
    };
  }>;
}

function CustomTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <TooltipBox>
      <div>{point.reference_date}</div>
      <strong>{formatCentsToBRL(point.price_cents)}</strong>
    </TooltipBox>
  );
}

export interface PriceHistoryChartProps {
  prices: AssetPrice[];
}

function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  if (!m || !d) return iso;
  return `${d}/${m}`;
}

export function PriceHistoryChart({ prices }: PriceHistoryChartProps) {
  const theme = useTheme();
  const isMobile = useIsMobile();

  if (prices.length === 0) {
    return (
      <EmptyState
        title="Sem histórico de cotações"
        description="Atualize a cotação do ativo para visualizar a evolução de preços."
      />
    );
  }

  const data = prices.map((p) => ({
    ...p,
    price_brl: new Decimal(p.price_cents).dividedBy(100).toNumber(),
  }));

  return (
    <ChartBox>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={
            isMobile
              ? { top: 10, right: 6, left: -6, bottom: 0 }
              : { top: 10, right: 12, left: 0, bottom: 0 }
          }
        >
          <defs>
            <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={theme.colors.primary} stopOpacity={0.35} />
              <stop offset="95%" stopColor={theme.colors.primary} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={theme.colors.border} />
          <XAxis
            dataKey="reference_date"
            stroke={theme.colors.textSecondary}
            fontSize={isMobile ? 11 : 12}
            tickLine={false}
            minTickGap={24}
            tickFormatter={formatShortDate}
          />
          <YAxis
            stroke={theme.colors.textSecondary}
            fontSize={isMobile ? 11 : 12}
            tickLine={false}
            width={isMobile ? 56 : 68}
            tickFormatter={(v: number) =>
              Math.abs(v) >= 1000 ? formatCompactBRL(v) : `R$ ${v.toFixed(2).replace('.', ',')}`
            }
            domain={['auto', 'auto']}
          />
          <Tooltip content={<CustomTooltip />} />
          <Area
            type="monotone"
            dataKey="price_brl"
            stroke={theme.colors.primary}
            strokeWidth={2}
            fill="url(#priceGradient)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartBox>
  );
}
