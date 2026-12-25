import { Shield, User, Users } from 'lucide-react';
import styled from 'styled-components';
import { useAuth } from '../../auth/hooks/useAuth';
import type { FamilyMember } from '../types';

export interface MemberFilterBarProps {
  members: FamilyMember[];
  selectedMemberId?: string;
  onChange: (memberId?: string) => void;
}

const BarWrapper = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
  -webkit-overflow-scrolling: touch;
`;

const Label = styled.span`
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.textSecondary};
  white-space: nowrap;
  flex-shrink: 0;
`;

const Pill = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  min-height: 36px;
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 1px solid
    ${({ theme, $active }) => ($active ? theme.colors.primary : theme.colors.border)};
  background-color: ${({ theme, $active }) =>
    $active ? theme.colors.accent : theme.colors.surface};
  color: ${({ theme, $active }) => ($active ? theme.colors.primary : theme.colors.textSecondary)};
  font-size: 0.8125rem;
  font-weight: ${({ $active }) => ($active ? 700 : 600)};
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.primary};
    color: ${({ theme }) => theme.colors.primary};
  }
`;

export function MemberFilterBar({ members, selectedMemberId, onChange }: MemberFilterBarProps) {
  const { user } = useAuth();

  return (
    <BarWrapper role="group" aria-label="Filtrar por participante da família">
      <Label>Escopo:</Label>
      <Pill
        type="button"
        $active={!selectedMemberId}
        aria-pressed={!selectedMemberId}
        onClick={() => onChange(undefined)}
      >
        <Users size={14} />
        <span>Toda a Família ({members.length})</span>
      </Pill>

      {members.map((member) => {
        const isActive = selectedMemberId === member.user_id;
        const isSelf = member.user_id === user?.id;
        return (
          <Pill
            key={member.user_id}
            type="button"
            $active={isActive}
            aria-pressed={isActive}
            onClick={() => onChange(member.user_id)}
          >
            {member.role === 'responsible' ? <Shield size={13} /> : <User size={13} />}
            <span>
              {member.name}
              {isSelf ? ' (Você)' : ''}
            </span>
          </Pill>
        );
      })}
    </BarWrapper>
  );
}
