import { Download, RotateCcw } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import { Card } from '../../../../components/common/Card';
import { EmptyState } from '../../../../components/common/EmptyState';
import { LoadingState } from '../../../../components/common/LoadingState';
import { backupApi } from '../../services/backup-api';
import type { BackupInfo } from '../../types';

export interface BackupListProps {
  backups: BackupInfo[];
  isLoading: boolean;
  onSelectRestore: (backup: BackupInfo) => void;
}

const TableWrapper = styled.div`
  overflow-x: auto;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
`;

const Th = styled.th`
  text-align: left;
  padding: 10px 12px;
  color: ${({ theme }) => theme.colors.textSecondary};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  font-weight: 500;
`;

const Td = styled.td`
  padding: 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.textPrimary};
  vertical-align: middle;
`;

const Mono = styled.span`
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const Badge = styled.span<{ $tone: 'ok' | 'failed' | 'unknown' | 'safety' }>`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background-color: ${({ theme, $tone }) =>
    $tone === 'ok'
      ? theme.colors.incomeSoft
      : $tone === 'failed'
        ? theme.colors.expenseSoft
        : theme.colors.warningSoft};
  color: ${({ theme, $tone }) =>
    $tone === 'ok'
      ? theme.colors.income
      : $tone === 'failed'
        ? theme.colors.expense
        : theme.colors.warning};
`;

const ActionsCell = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const NameStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupList({ backups, isLoading, onSelectRestore }: BackupListProps) {
  return (
    <Card
      title="Backups Disponíveis"
      subtitle="Baixe uma cópia local ou restaure o sistema para um ponto anterior."
    >
      {isLoading ? (
        <LoadingState message="Carregando lista de backups..." />
      ) : backups.length === 0 ? (
        <EmptyState
          title="Nenhum backup encontrado"
          description="Clique em 'Criar Backup Agora' para gerar o primeiro snapshot físico do banco."
        />
      ) : (
        <TableWrapper>
          <Table>
            <thead>
              <tr>
                <Th>Arquivo</Th>
                <Th>Data / Hora</Th>
                <Th>Tamanho</Th>
                <Th>SHA-256</Th>
                <Th>Integridade</Th>
                <Th>Ações</Th>
              </tr>
            </thead>
            <tbody>
              {backups.map((backup) => (
                <tr key={backup.filename}>
                  <Td>
                    <NameStack>
                      <span>{backup.filename}</span>
                      {backup.isSafetyBackup && (
                        <div>
                          <Badge $tone="safety">Preventivo</Badge>
                        </div>
                      )}
                    </NameStack>
                  </Td>
                  <Td>{new Date(backup.createdAt).toLocaleString('pt-BR')}</Td>
                  <Td>{formatBytes(backup.sizeBytes)}</Td>
                  <Td>
                    <Mono>{backup.sha256 ? `${backup.sha256.slice(0, 12)}...` : '—'}</Mono>
                  </Td>
                  <Td>
                    <Badge $tone={backup.integrityStatus}>
                      {backup.integrityStatus === 'ok'
                        ? 'Íntegro'
                        : backup.integrityStatus === 'failed'
                          ? 'Falhou'
                          : 'Desconhecido'}
                    </Badge>
                  </Td>
                  <Td>
                    <ActionsCell>
                      <a href={backupApi.getDownloadUrl(backup.filename)} download={backup.filename}>
                        <Button variant="secondary" size="sm">
                          <Download size={14} />
                          Baixar
                        </Button>
                      </a>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => onSelectRestore(backup)}
                      >
                        <RotateCcw size={14} />
                        Restaurar
                      </Button>
                    </ActionsCell>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrapper>
      )}
    </Card>
  );
}
