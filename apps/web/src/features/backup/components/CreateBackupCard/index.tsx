import { Database, ShieldCheck } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import { Card } from '../../../../components/common/Card';

export interface CreateBackupCardProps {
  lastBackupAt: string | null;
  isCreating: boolean;
  onCreateBackup: () => void;
}

const Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
`;

const InfoBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const MetaLine = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const Hint = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Nenhum backup realizado ainda';
  return new Date(iso).toLocaleString('pt-BR');
}

export function CreateBackupCard({
  lastBackupAt,
  isCreating,
  onCreateBackup,
}: CreateBackupCardProps) {
  return (
    <Card
      title="Backup Físico SQLite"
      subtitle="Gera uma cópia consistente do banco de dados com checkpoint WAL e manifesto SHA-256."
    >
      <Row>
        <InfoBlock>
          <MetaLine>
            <ShieldCheck size={18} />
            <span>
              Último backup: <strong>{formatDateTime(lastBackupAt)}</strong>
            </span>
          </MetaLine>
          <Hint>
            Os arquivos são armazenados no diretório seguro de backups com verificação de
            integridade automática.
          </Hint>
        </InfoBlock>

        <Button onClick={onCreateBackup} disabled={isCreating}>
          <Database size={16} />
          {isCreating ? 'Criando backup...' : 'Criar Backup Agora'}
        </Button>
      </Row>
    </Card>
  );
}
