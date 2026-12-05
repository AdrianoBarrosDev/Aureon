import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CheckCircle2, Download, FileJson, Upload, AlertTriangle } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import { Card } from '../../../../components/common/Card';
import { backupApi } from '../../services/backup-api';
import type { JsonExportPreview } from '../../types';

export interface JsonExportImportCardProps {
  isImporting: boolean;
  onImportJson: (payload: unknown) => Promise<unknown>;
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
  }
`;

const SectionBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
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

const DropZone = styled.div<{ $dragging: boolean }>`
  border: 2px dashed
    ${({ theme, $dragging }) => ($dragging ? theme.colors.primary : theme.colors.border)};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.lg};
  background-color: ${({ theme, $dragging }) =>
    $dragging ? 'rgba(59, 130, 246, 0.08)' : theme.colors.surfaceElevated};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 8px;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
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
  align-items: center;
  gap: 8px;
  color: ${({ theme }) => theme.colors.income};
  font-weight: 600;
`;

const ErrorBox = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.expenseSoft};
  color: ${({ theme }) => theme.colors.expense};
  font-size: 0.875rem;
`;

const PreviewCounts = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

function parseAndPreviewJson(rawText: string): {
  payload: unknown;
  preview: JsonExportPreview;
} {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    parsed.version !== '1.0' ||
    typeof parsed.exportDate !== 'string' ||
    typeof parsed.appVersion !== 'string' ||
    !parsed.data ||
    typeof parsed.data !== 'object'
  ) {
    throw new Error('Estrutura inválida: esperado formato Aureon JSON v1.0.');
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

  return {
    payload: parsed,
    preview: {
      version: parsed.version,
      exportDate: parsed.exportDate,
      appVersion: parsed.appVersion,
      counts: {
        categories: (data.categories as unknown[]).length,
        incomes: (data.incomes as unknown[]).length,
        expenses: (data.expenses as unknown[]).length,
        cashTransactions: (data.cashTransactions as unknown[]).length,
        assets: (data.assets as unknown[]).length,
        assetPrices: (data.assetPrices as unknown[]).length,
        investmentTransactions: (data.investmentTransactions as unknown[]).length,
        dividends: (data.dividends as unknown[]).length,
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

  const handleFile = async (file: File) => {
    setParseError(null);
    setPreview(null);
    setParsedPayload(null);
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

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleConfirmImport = async () => {
    if (!parsedPayload) return;
    await onImportJson(parsedPayload);
    setParsedPayload(null);
    setPreview(null);
    setSelectedFileName(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <Card
      title="Portabilidade JSON"
      subtitle="Exporte todos os dados em formato aberto ou importe um arquivo JSON validado em transação única."
    >
      <Grid>
        <SectionBox>
          <SectionTitle>Exportar Dados (JSON)</SectionTitle>
          <Description>
            Gera um arquivo JSON completo contendo categorias, receitas, despesas, movimentações de
            caixa, ativos, cotações, operações, proventos e snapshots patrimoniais.
          </Description>
          <div>
            <a href={backupApi.getExportUrl()} download>
              <Button variant="secondary">
                <Download size={16} />
                Exportar JSON Completo
              </Button>
            </a>
          </div>
        </SectionBox>

        <SectionBox>
          <SectionTitle>Importar Dados (JSON)</SectionTitle>
          <DropZone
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
                : 'Arraste um arquivo .json aqui ou clique para selecionar'}
            </strong>
            <Description>
              O arquivo é validado antes de qualquer alteração no banco de dados.
            </Description>
            <HiddenInput
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileInput}
            />
          </DropZone>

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
              </PreviewCounts>
              <div>
                <Button
                  variant="danger"
                  onClick={() => void handleConfirmImport()}
                  disabled={isImporting}
                >
                  <Upload size={16} />
                  {isImporting ? 'Importando...' : 'Substituir Dados com este JSON'}
                </Button>
              </div>
            </PreviewBox>
          )}
        </SectionBox>
      </Grid>
    </Card>
  );
}
