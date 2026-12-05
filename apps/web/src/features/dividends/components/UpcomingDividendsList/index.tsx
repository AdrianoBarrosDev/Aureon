import { CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import { Card } from '../../../../components/common/Card';
import { EmptyState } from '../../../../components/common/EmptyState';
import { EVENT_TYPE_LABELS, PAYMENT_STATUS_LABELS } from '../../constants/labels';
import { formatCentsToBRL, formatDateBR } from '../../schemas/dividend-form.schema';
import type { DividendPaymentStatus, DividendWithAsset } from '../../types';

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const ItemRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const LeftBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 220px;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
`;

const Ticker = styled.span`
  font-weight: 700;
  font-size: 1rem;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const AssetName = styled.span`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const Badge = styled.span<{ $tone: 'warning' | 'info' | 'neutral' }>`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'warning') return theme.colors.warningSoft;
    if ($tone === 'info') return 'rgba(6, 182, 212, 0.16)';
    return theme.colors.surface;
  }};
  color: ${({ theme, $tone }) => {
    if ($tone === 'warning') return theme.colors.warning;
    if ($tone === 'info') return theme.colors.info;
    return theme.colors.textSecondary;
  }};
`;

const MetaRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const RightBlock = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
`;

const AmountBlock = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
`;

const ProjectedValue = styled.span`
  font-size: 1.125rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.warning};
`;

const UnitDetail = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const IconAction = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: transparent;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
    border-color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

function getStatusTone(status: DividendPaymentStatus): 'warning' | 'info' {
  return status === 'pending' ? 'warning' : 'info';
}

export interface UpcomingDividendsListProps {
  dividends: DividendWithAsset[];
  onConfirmPayment: (dividend: DividendWithAsset) => void;
  onEdit: (dividend: DividendWithAsset) => void;
  onDelete: (dividend: DividendWithAsset) => void;
  confirmingId?: string | null;
}

export function UpcomingDividendsList({
  dividends,
  onConfirmPayment,
  onEdit,
  onDelete,
  confirmingId,
}: UpcomingDividendsListProps) {
  return (
    <Card
      title="Calendário de Próximos Pagamentos"
      subtitle="Proventos anunciados ou pendentes ainda não creditados no saldo disponível"
    >
      {dividends.length === 0 ? (
        <EmptyState
          title="Nenhum pagamento previsto"
          description="Quando você cadastrar proventos anunciados ou pendentes, eles aparecerão aqui até a confirmação do recebimento."
        />
      ) : (
        <List>
          {dividends.map((item) => (
            <ItemRow key={item.id}>
              <LeftBlock>
                <TitleRow>
                  <Ticker>{item.ticker}</Ticker>
                  <AssetName>{item.asset_name}</AssetName>
                  <Badge $tone="neutral">{EVENT_TYPE_LABELS[item.event_type]}</Badge>
                  <Badge $tone={getStatusTone(item.payment_status)}>
                    {PAYMENT_STATUS_LABELS[item.payment_status]} (Previsto)
                  </Badge>
                </TitleRow>
                <MetaRow>
                  <span>Data-Com: {formatDateBR(item.com_date)}</span>
                  <span>Pagamento: {formatDateBR(item.payment_date)}</span>
                  <span>Qtd. Elegível: {item.quantity_reference}</span>
                </MetaRow>
              </LeftBlock>

              <RightBlock>
                <AmountBlock>
                  <ProjectedValue>{formatCentsToBRL(item.total_amount_cents)}</ProjectedValue>
                  <UnitDetail>
                    {formatCentsToBRL(item.amount_per_unit_cents)} / cota
                  </UnitDetail>
                </AmountBlock>

                <Actions>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onConfirmPayment(item)}
                    disabled={confirmingId === item.id}
                  >
                    <CheckCircle2 size={15} />
                    {confirmingId === item.id ? 'Confirmando...' : 'Confirmar Recebimento'}
                  </Button>
                  <IconAction
                    type="button"
                    aria-label={`Editar provento de ${item.ticker}`}
                    onClick={() => onEdit(item)}
                  >
                    <Pencil size={15} />
                  </IconAction>
                  <IconAction
                    type="button"
                    aria-label={`Excluir provento de ${item.ticker}`}
                    onClick={() => onDelete(item)}
                  >
                    <Trash2 size={15} />
                  </IconAction>
                </Actions>
              </RightBlock>
            </ItemRow>
          ))}
        </List>
      )}
    </Card>
  );
}
