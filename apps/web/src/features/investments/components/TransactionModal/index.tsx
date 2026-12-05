import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import Decimal from 'decimal.js';
import { X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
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

const TotalPreviewBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 10px 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.875rem;
`;

const CheckboxRow = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;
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
      record_cash_transaction: false,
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
      record_cash_transaction: false,
    });
  }, [isOpen, defaultAssetId, assets, reset]);

  const watchedAssetId = watch('asset_id');
  const watchedType = watch('transaction_type');
  const watchedQuantity = watch('quantity');
  const watchedUnitPrice = watch('unit_price');
  const watchedFees = watch('fees');

  const availableQty = useMemo(() => {
    const pos = positions.find((p) => p.asset.id === watchedAssetId);
    return pos?.quantity ?? 0;
  }, [positions, watchedAssetId]);

  const parsedQty = Number(String(watchedQuantity ?? '').replace(',', '.'));
  const exceedsCustody =
    watchedType === 'sell' && Number.isFinite(parsedQty) && parsedQty > availableQty;

  const estimatedTotalCents = useMemo(() => {
    const qty = Number(String(watchedQuantity ?? '').replace(',', '.'));
    const unitCents = parseBrlInputToCents(String(watchedUnitPrice ?? ''));
    const feesCents = watchedFees ? parseBrlInputToCents(String(watchedFees)) : 0;

    if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(unitCents) || unitCents <= 0) {
      return 0;
    }

    const safeFees = Number.isInteger(feesCents) && feesCents >= 0 ? feesCents : 0;
    const gross = new Decimal(qty).times(unitCents);
    const total = watchedType === 'buy' ? gross.plus(safeFees) : gross.minus(safeFees);
    return Math.max(0, total.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber());
  }, [watchedQuantity, watchedUnitPrice, watchedFees, watchedType]);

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
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>Registrar Operação</ModalTitle>
          <CloseButton type="button" onClick={onClose} aria-label="Fechar modal">
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit(handleFormSubmit)}>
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
              Saldo disponível em custódia: <strong>{availableQty.toLocaleString('pt-BR')}</strong>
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

          <TotalPreviewBox>
            <span>{watchedType === 'buy' ? 'Total do Aporte (c/ taxas)' : 'Total Líquido da Venda'}</span>
            <strong>{formatCentsToBRL(estimatedTotalCents)}</strong>
          </TotalPreviewBox>

          <Field>
            <Label htmlFor="tx-notes">Observações (opcional)</Label>
            <Textarea id="tx-notes" rows={2} {...register('notes')} />
          </Field>

          <CheckboxRow>
            <input type="checkbox" {...register('record_cash_transaction')} />
            <span>Refletir movimentação automaticamente no fluxo de caixa</span>
          </CheckboxRow>

          {submitError && <ErrorText>{submitError}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting || exceedsCustody || assets.length === 0}>
              {isSubmitting ? 'Registrando...' : 'Confirmar Operação'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
