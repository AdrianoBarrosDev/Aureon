import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import {
  CloseButton,
  ErrorText,
  Field,
  Input,
  Label,
  ModalBackdrop,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  RowFields,
  Select,
  Textarea,
} from '../../../finance/components/modal-styles';
import {
  formatCentsToBRL,
  parseBrlInputToCents,
  transactionFormSchema,
  type TransactionFormValues,
} from '../../schemas/investment-form.schema';
import type { Asset, PortfolioItem, RecordTransactionPayload } from '../../types';
import { simulateInvestmentTransaction } from '../../utils/simulate-transaction';
import { TransactionSimulationPanel } from './TransactionSimulationPanel';

const SimulationModalCard = styled.div`
  width: 100%;
  max-width: 920px;
  max-height: 92vh;
  max-height: 92dvh;
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: 0 20px 60px rgba(17, 42, 34, 0.18);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  overscroll-behavior: contain;

  ${({ theme }) => theme.media.mobile} {
    max-width: 100%;
    max-height: 94dvh;
    border-radius: 20px 20px 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
  }
`;

const StyledHeader = styled(ModalHeader)`
  padding: 18px 24px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  flex-shrink: 0;

  ${({ theme }) => theme.media.mobile} {
    padding: 14px 16px;
  }
`;

const ModalForm = styled.form`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
`;

const ModalBodyGrid = styled.div`
  padding: 20px 24px;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 20px;
  align-items: start;

  ${({ theme }) => theme.media.tabletDown} {
    grid-template-columns: 1fr;
  }

  ${({ theme }) => theme.media.mobile} {
    padding: 16px;
    gap: 16px;
  }
`;

const FormSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
  min-width: 0;
`;

const SectionTitle = styled.h3`
  font-size: 0.9375rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0;
`;

const StyledFooter = styled(ModalFooter)`
  padding: 14px 24px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surface};
  margin-top: 0;
  flex-shrink: 0;

  ${({ theme }) => theme.media.mobile} {
    padding: 12px 16px calc(14px + env(safe-area-inset-bottom));
  }
`;

const TotalPreviewBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  strong {
    font-size: 0.9375rem;
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

const CheckboxRow = styled.label`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;

  input {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    accent-color: ${({ theme }) => theme.colors.primary};
  }
`;

const CustodyHint = styled.span`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

export interface TransactionModalProps {
  isOpen: boolean;
  assets: Asset[];
  positions: PortfolioItem[];
  defaultAssetId?: string | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: RecordTransactionPayload) => Promise<void>;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function TransactionModal({
  isOpen,
  assets,
  positions,
  defaultAssetId,
  isSubmitting = false,
  onClose,
  onSubmit,
}: TransactionModalProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      asset_id: '',
      transaction_type: 'buy',
      quantity: '',
      unit_price: '',
      fees: '0,00',
      transaction_date: getTodayIso(),
      notes: '',
      record_cash_transaction: true,
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    setSubmitError(null);
    reset({
      asset_id: defaultAssetId ?? assets[0]?.id ?? '',
      transaction_type: 'buy',
      quantity: '',
      unit_price: '',
      fees: '0,00',
      transaction_date: getTodayIso(),
      notes: '',
      record_cash_transaction: true,
    });
  }, [isOpen, defaultAssetId, assets, reset]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const watchedAssetId = watch('asset_id');
  const watchedType = watch('transaction_type');
  const watchedQuantity = watch('quantity');
  const watchedUnitPrice = watch('unit_price');
  const watchedFees = watch('fees');
  const watchedRecordCash = watch('record_cash_transaction');

  const selectedPosition = useMemo(
    () => positions.find((p) => p.asset.id === watchedAssetId),
    [positions, watchedAssetId],
  );

  const availableQty = selectedPosition?.quantity ?? 0;

  const simulation = useMemo(() => {
    const qty = Number(String(watchedQuantity ?? '').replace(',', '.'));
    const unitCents = parseBrlInputToCents(String(watchedUnitPrice ?? ''));
    const feesCents = watchedFees ? parseBrlInputToCents(String(watchedFees)) : 0;

    return simulateInvestmentTransaction({
      position: selectedPosition,
      transactionType: watchedType,
      quantity: Number.isFinite(qty) && qty > 0 ? qty : 0,
      unitPriceCents: Number.isInteger(unitCents) && unitCents > 0 ? unitCents : 0,
      feesCents: Number.isInteger(feesCents) && feesCents >= 0 ? feesCents : 0,
    });
  }, [selectedPosition, watchedType, watchedQuantity, watchedUnitPrice, watchedFees]);

  const exceedsCustody = simulation.isInvalidQuantity;

  if (!isOpen) return null;

  const handleFormSubmit = async (values: TransactionFormValues) => {
    if (exceedsCustody) return;
    setSubmitError(null);
    try {
      const quantity = Number(values.quantity.replace(',', '.'));
      const unit_price_cents = parseBrlInputToCents(values.unit_price);
      const fees_cents = values.fees ? parseBrlInputToCents(values.fees) : 0;

      await onSubmit({
        asset_id: values.asset_id,
        transaction_type: values.transaction_type,
        quantity,
        unit_price_cents,
        fees_cents,
        transaction_date: values.transaction_date,
        notes: values.notes || null,
        record_cash_transaction: values.record_cash_transaction,
      });
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao registrar operação');
    }
  };

  return (
    <ModalBackdrop onClick={onClose}>
      <SimulationModalCard
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-modal-title"
      >
        <StyledHeader>
          <ModalTitle id="tx-modal-title">Registrar Operação</ModalTitle>
          <CloseButton type="button" onClick={onClose} aria-label="Fechar modal">
            <X size={20} />
          </CloseButton>
        </StyledHeader>

        <ModalForm onSubmit={handleSubmit(handleFormSubmit)}>
          <ModalBodyGrid>
            <FormSection>
              <SectionTitle>Dados da operação</SectionTitle>

              <RowFields>
                <Field>
                  <Label htmlFor="tx-asset">Ativo</Label>
                  <Select id="tx-asset" {...register('asset_id')}>
                    <option value="">Selecione...</option>
                    {assets.map((asset) => (
                      <option key={asset.id} value={asset.id}>
                        {asset.ticker} — {asset.name}
                      </option>
                    ))}
                  </Select>
                  {errors.asset_id && <ErrorText>{errors.asset_id.message}</ErrorText>}
                </Field>

                <Field>
                  <Label htmlFor="tx-type">Tipo de Operação</Label>
                  <Select id="tx-type" {...register('transaction_type')}>
                    <option value="buy">Compra</option>
                    <option value="sell">Venda</option>
                  </Select>
                </Field>
              </RowFields>

              {watchedType === 'sell' && (
                <CustodyHint>
                  Saldo disponível em custódia:{' '}
                  <strong>{availableQty.toLocaleString('pt-BR')}</strong>
                </CustodyHint>
              )}

              <RowFields>
                <Field>
                  <Label htmlFor="tx-quantity">Quantidade</Label>
                  <Input
                    id="tx-quantity"
                    inputMode="decimal"
                    placeholder="Ex: 100"
                    {...register('quantity')}
                  />
                  {errors.quantity && <ErrorText>{errors.quantity.message}</ErrorText>}
                  {exceedsCustody && (
                    <ErrorText>
                      Quantidade excede a custódia disponível ({availableQty.toLocaleString('pt-BR')}).
                    </ErrorText>
                  )}
                </Field>

                <Field>
                  <Label htmlFor="tx-unit-price">Preço Unitário (R$)</Label>
                  <Input
                    id="tx-unit-price"
                    inputMode="decimal"
                    placeholder="Ex: 32,50"
                    {...register('unit_price')}
                  />
                  {errors.unit_price && <ErrorText>{errors.unit_price.message}</ErrorText>}
                </Field>
              </RowFields>

              <RowFields>
                <Field>
                  <Label htmlFor="tx-fees">Taxas / Corretagem (R$)</Label>
                  <Input id="tx-fees" inputMode="decimal" placeholder="0,00" {...register('fees')} />
                  {errors.fees && <ErrorText>{errors.fees.message}</ErrorText>}
                </Field>

                <Field>
                  <Label htmlFor="tx-date">Data da Operação</Label>
                  <Input id="tx-date" type="date" {...register('transaction_date')} />
                  {errors.transaction_date && <ErrorText>{errors.transaction_date.message}</ErrorText>}
                </Field>
              </RowFields>

              <Field>
                <Label htmlFor="tx-notes">Observações (opcional)</Label>
                <Textarea
                  id="tx-notes"
                  rows={2}
                  placeholder="Adicione alguma observação..."
                  {...register('notes')}
                />
              </Field>

              <TotalPreviewBox>
                <span>
                  {watchedType === 'buy'
                    ? 'Total do Aporte (c/ taxas)'
                    : 'Total Líquido da Venda'}
                </span>
                <strong>{formatCentsToBRL(simulation.operationTotalCents)}</strong>
              </TotalPreviewBox>

              <CheckboxRow>
                <input type="checkbox" {...register('record_cash_transaction')} />
                <span>Refletir movimentação automaticamente no fluxo de caixa</span>
              </CheckboxRow>

              {submitError && <ErrorText>{submitError}</ErrorText>}
            </FormSection>

            <TransactionSimulationPanel
              simulation={simulation}
              recordCashTransaction={Boolean(watchedRecordCash)}
            />
          </ModalBodyGrid>

          <StyledFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting || exceedsCustody || assets.length === 0}>
              {isSubmitting ? 'Registrando...' : 'Confirmar Operação'}
            </Button>
          </StyledFooter>
        </ModalForm>
      </SimulationModalCard>
    </ModalBackdrop>
  );
}
