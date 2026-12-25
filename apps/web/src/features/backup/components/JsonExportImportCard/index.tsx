import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { CheckCircle2, Download, FileJson, Upload, AlertTriangle, X } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import { Card } from '../../../../components/common/Card';
import {
  CloseButton,
  ErrorText,
  Field,
  Form,
  Input,
  Label,
  ModalBackdrop,
  ModalCard,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '../../../finance/components/modal-styles';
import { backupApi } from '../../services/backup-api';
import type { JsonExportPreview } from '../../types';

export interface JsonExportImportCardProps {
  isImporting: boolean;
  onImportJson: (payload: unknown, currentPassword: string) => Promise<unknown>;
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.tabletDown} {
    grid-template-columns: 1fr;
  }
`;

const SectionBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
  min-width: 0;
`;

const ExportLinkButton = styled.a`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: 0.9375rem;
  font-weight: 500;
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textPrimary};
  border: 1px solid ${({ theme }) => theme.colors.border};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.textSecondary};
  }

  ${({ theme }) => theme.media.mobile} {
    min-height: 44px;
    width: 100%;
  }
`;

const SectionTitle = styled.h3`
  font-size: 1rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const Description = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.5;
`;

const DropZone = styled.button<{ $dragging: boolean }>`
  width: 100%;
  border: 2px dashed
    ${({ theme, $dragging }) => ($dragging ? theme.colors.primary : theme.colors.border)};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.lg};
  background-color: ${({ theme, $dragging }) =>
    $dragging ? theme.colors.accentSoft : theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textPrimary};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  strong {
    max-width: 100%;
    overflow-wrap: anywhere;
  }

  ${({ theme }) => theme.media.mobile} {
    padding: ${({ theme }) => theme.spacing.md};
  }
`;

const HiddenInput = styled.input`
  display: none;
`;

const PreviewBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: ${({ theme }) => theme.spacing.md};
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 0.875rem;
`;

const PreviewHeader = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: ${({ theme }) => theme.colors.income};
  font-weight: 600;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const ErrorBox = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.expenseSoft};
  color: ${({ theme }) => theme.colors.expense};
  font-size: 0.875rem;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const WarningBox = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.warningSoft};
  color: ${({ theme }) => theme.colors.warning};
  font-size: 0.875rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
`;

const PreviewCounts = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;
  color: ${({ theme }) => theme.colors.textSecondary};

  ${({ theme }) => theme.media.xs} {
    grid-template-columns: 1fr;
  }
`;

const PreviewActionWrap = styled.div`
  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const SUPPORTED_VERSIONS = new Set(['1.0', '2.0']);

function parseAndPreviewJson(rawText: string): {
  payload: unknown;
  preview: JsonExportPreview;
} {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.version !== 'string' ||
    !SUPPORTED_VERSIONS.has(parsed.version) ||
    typeof parsed.exportDate !== 'string' ||
    typeof parsed.appVersion !== 'string' ||
    !parsed.data ||
    typeof parsed.data !== 'object'
  ) {
    throw new Error('Estrutura inválida: esperado formato Aureon JSON v1.0 ou v2.0.');
  }

  const data = parsed.data as Record<string, unknown>;
  const requiredArrays = [
    'categories',
    'incomes',
    'expenses',
    'cashTransactions',
    'assets',
    'assetPrices',
    'investmentTransactions',
    'dividends',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(data[key])) {
      throw new Error(`Campo obrigatório ausente ou inválido: data.${key}`);
    }
  }

  const optionalArrays = [
    'creditCards',
    'creditCardInvoices',
    'recurringRules',
    'recurringExclusions',
    'investmentPositions',
    'fixedIncomeInvestments',
    'patrimonialSnapshots',
  ] as const;

  for (const key of optionalArrays) {
    if (data[key] !== undefined && !Array.isArray(data[key])) {
      throw new Error(`Campo inválido: data.${key} deve ser uma lista.`);
    }
  }

  const countArray = (key: string): number =>
    Array.isArray(data[key]) ? (data[key] as unknown[]).length : 0;

  return {
    payload: parsed,
    preview: {
      version: parsed.version,
      exportDate: parsed.exportDate,
      appVersion: parsed.appVersion,
      counts: {
        categories: countArray('categories'),
        creditCards: countArray('creditCards'),
        recurringRules: countArray('recurringRules'),
        incomes: countArray('incomes'),
        expenses: countArray('expenses'),
        cashTransactions: countArray('cashTransactions'),
        assets: countArray('assets'),
        assetPrices: countArray('assetPrices'),
        investmentTransactions: countArray('investmentTransactions'),
        dividends: countArray('dividends'),
        fixedIncomeInvestments: countArray('fixedIncomeInvestments'),
        patrimonialSnapshots: countArray('patrimonialSnapshots'),
      },
    },
  };
}

export function JsonExportImportCard({
  isImporting,
  onImportJson,
}: JsonExportImportCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedPayload, setParsedPayload] = useState<unknown | null>(null);
  const [preview, setPreview] = useState<JsonExportPreview | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setParseError(null);
    setPreview(null);
    setParsedPayload(null);
    setImportError(null);
    setCurrentPassword('');
    setConfirmModalOpen(false);
    setSelectedFileName(file.name);

    try {
      const text = await file.text();
      const result = parseAndPreviewJson(text);
      setParsedPayload(result.payload);
      setPreview(result.preview);
    } catch (error) {
      setParseError(
        error instanceof Error ? error.message : 'Não foi possível ler o arquivo JSON.',
      );
    }
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const openConfirmModal = () => {
    if (!parsedPayload) return;
    setCurrentPassword('');
    setImportError(null);
    setConfirmModalOpen(true);
  };

  const closeConfirmModal = () => {
    if (isImporting) return;
    setConfirmModalOpen(false);
    setCurrentPassword('');
    setImportError(null);
  };

  const handleConfirmImport = async (event: FormEvent) => {
    event.preventDefault();
    if (!parsedPayload || isImporting) return;

    if (!currentPassword) {
      setImportError('Informe sua senha atual para confirmar a importação.');
      return;
    }

    setImportError(null);
    try {
      await onImportJson(parsedPayload, currentPassword);
      setConfirmModalOpen(false);
      setCurrentPassword('');
      setParsedPayload(null);
      setPreview(null);
      setSelectedFileName(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : 'Erro ao importar arquivo JSON.',
      );
    }
  };

  return (
    <Card
      title="Portabilidade JSON"
      subtitle="Exporte todos os dados da sua conta em formato aberto (v2.0) ou importe um arquivo JSON validado em transação única."
    >
      <Grid>
        <SectionBox>
          <SectionTitle>Exportar Dados (JSON)</SectionTitle>
          <Description>
            Gera um arquivo JSON completo da sua conta contendo categorias, cartões, recorrências,
            receitas, despesas, caixa, ativos, cotações, operações, renda fixa, proventos,
            snapshots patrimoniais e preferências.
          </Description>
          <div>
            <ExportLinkButton href={backupApi.getExportUrl()} download>
              <Download size={16} />
              Exportar JSON Completo
            </ExportLinkButton>
          </div>
        </SectionBox>

        <SectionBox>
          <SectionTitle>Importar Dados (JSON)</SectionTitle>
          <DropZone
            type="button"
            $dragging={dragging}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
          >
            <FileJson size={28} />
            <strong>
              {selectedFileName
                ? selectedFileName
                : 'Toque para selecionar ou arraste um arquivo .json'}
            </strong>
            <Description>
              Suporta arquivos Aureon JSON v1.0 e v2.0. Apenas os dados da sua conta serão
              substituídos.
            </Description>
          </DropZone>
          <HiddenInput
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileInput}
          />

          {parseError && (
            <ErrorBox>
              <AlertTriangle size={16} />
              <span>{parseError}</span>
            </ErrorBox>
          )}

          {preview && (
            <PreviewBox>
              <PreviewHeader>
                <CheckCircle2 size={16} />
                <span>
                  Arquivo válido (v{preview.version} · App {preview.appVersion})
                </span>
              </PreviewHeader>
              <PreviewCounts>
                <span>Categorias: {preview.counts.categories}</span>
                <span>Receitas: {preview.counts.incomes}</span>
                <span>Despesas: {preview.counts.expenses}</span>
                <span>Caixa: {preview.counts.cashTransactions}</span>
                <span>Ativos: {preview.counts.assets}</span>
                <span>Cotações: {preview.counts.assetPrices}</span>
                <span>Operações: {preview.counts.investmentTransactions}</span>
                <span>Dividendos: {preview.counts.dividends}</span>
                {(preview.version === '2.0' || preview.counts.creditCards > 0) && (
                  <span>Cartões: {preview.counts.creditCards}</span>
                )}
                {(preview.version === '2.0' || preview.counts.recurringRules > 0) && (
                  <span>Recorrências: {preview.counts.recurringRules}</span>
                )}
                {(preview.version === '2.0' || preview.counts.fixedIncomeInvestments > 0) && (
                  <span>Renda Fixa: {preview.counts.fixedIncomeInvestments}</span>
                )}
                {(preview.version === '2.0' || preview.counts.patrimonialSnapshots > 0) && (
                  <span>Snapshots: {preview.counts.patrimonialSnapshots}</span>
                )}
              </PreviewCounts>
              <PreviewActionWrap>
                <Button
                  type="button"
                  variant="danger"
                  onClick={openConfirmModal}
                  disabled={isImporting}
                >
                  <Upload size={16} />
                  {isImporting ? 'Importando...' : 'Substituir Dados com este JSON'}
                </Button>
              </PreviewActionWrap>
            </PreviewBox>
          )}
        </SectionBox>
      </Grid>

      {confirmModalOpen && (
        <ModalBackdrop onClick={closeConfirmModal}>
          <ModalCard onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>Confirmar Importação JSON</ModalTitle>
              <CloseButton
                type="button"
                aria-label="Fechar modal"
                onClick={closeConfirmModal}
                disabled={isImporting}
              >
                <X size={20} />
              </CloseButton>
            </ModalHeader>

            <WarningBox>
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                Esta ação substituirá todos os dados financeiros e de investimentos da{' '}
                <strong>sua conta</strong> pelo conteúdo do arquivo{' '}
                <strong>{selectedFileName ?? 'selecionado'}</strong>. Os dados de outros usuários
                permanecem intactos.
              </div>
            </WarningBox>

            <Form onSubmit={(e) => void handleConfirmImport(e)}>
              <Field>
                <Label htmlFor="import-json-password">Confirme com a sua senha atual:</Label>
                <Input
                  id="import-json-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Sua senha atual"
                />
              </Field>

              {importError && <ErrorText>{importError}</ErrorText>}

              <ModalFooter>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={closeConfirmModal}
                  disabled={isImporting}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="danger"
                  disabled={!currentPassword || isImporting}
                >
                  <Upload size={16} />
                  {isImporting ? 'Importando...' : 'Confirmar Importação'}
                </Button>
              </ModalFooter>
            </Form>
          </ModalCard>
        </ModalBackdrop>
      )}
    </Card>
  );
}
