import { CalendarClock, Coins, Receipt } from 'lucide-react';
import styled from 'styled-components';
import { Card } from '../../../../components/common/Card';
import { EmptyState } from '../../../../components/common/EmptyState';
import type { DashboardUpcomingEvent } from '../../types';
import { formatCentsToBRL, formatIsoDateBR } from '../../utils/formatters';

export interface UpcomingEventsWidgetProps {
  events: DashboardUpcomingEvent[];
  privacyMode: boolean;
}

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
  min-width: 0;
`;

const EventTitle = styled.span`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
  font-weight: 600;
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

function formatCountdown(days: number): string {
  if (days <= 0) return 'Hoje';
  if (days === 1) return 'Amanhã';
  return `Em ${days} dias`;
}

export function UpcomingEventsWidget({ events, privacyMode }: UpcomingEventsWidgetProps) {
  return (
    <Card title="Próximos Eventos (30 dias)" subtitle="Proventos previstos e despesas pendentes">
      {events.length === 0 ? (
        <EmptyState
          title="Nenhum evento próximo"
          description="Não há proventos previstos ou despesas pendentes nos próximos 30 dias."
        />
      ) : (
        <EventList>
          {events.slice(0, 6).map((ev) => (
            <EventItem key={`${ev.kind}-${ev.id}`}>
              <EventLeft>
                <EventIcon $kind={ev.kind}>
                  {ev.kind === 'dividend' ? <Coins size={16} /> : <Receipt size={16} />}
                </EventIcon>
                <EventInfo>
                  <EventTitle>
                    {ev.kind === 'dividend' ? `${ev.ticker} • Provento` : ev.description}
                  </EventTitle>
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
  );
}
