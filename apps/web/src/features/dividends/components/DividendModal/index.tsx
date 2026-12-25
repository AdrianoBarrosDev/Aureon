import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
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
import type { Asset, PortfolioItem } from '../../../investments/types';
import {
  calculatePreviewTotalCents,
  dividendFormSchema,
  formatCentsToBRL,
  formatCentsToUnitInput,
  parseBrlToFractionalCents,
  type DividendFormValues,
} from '../../schemas/dividend-form.schema';
import type { CreateDividendPayload, DividendWithAsset } from '../../types';

const PreviewBox = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 10px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  strong {
    font-size: 1rem;
    color: ${({ theme }) => theme.colors.income};
  }
`;

const HintText = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export interface DividendModalProps {
  open: boolean;
  assets: Asset[];
  positions: PortfolioItem[];
  editingDividend?: DividendWithAsset | null;
  onClose: () => void;
  onSubmit: (payload: CreateDividendPayload) => Promise<void>;
}

export function DividendModal({
  open,
  assets,
  positions,
  editingDividend,
  onClose,
  onSubmit,
}: DividendModalProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const todayIso = new Date().toISOString().slice(0, 10);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<DividendFormValues>({
    resolver: zodResolver(dividendFormSchema),
    defaultValues: {
      asset_id: '',
      event_type: 'dividend',
      amount_per_unit: '',
      quantity_reference: '',
      announcement_date: '',
      com_date: todayIso,
      ex_date: '',
      payment_date: todayIso,
      payment_status: 'announced',
      notes: '',
    },
  });

  const selectedAssetId = watch('asset_id');
  const amountPerUnit = watch('amount_per_unit');
  const quantityReference = watch('quantity_reference');

  useEffect(() => {
    if (!open) return;
    setServerError(null);

    if (editingDividend) {
      reset({
        asset_id: editingDividend.asset_id,
        event_type: editingDividend.event_type,
        amount_per_unit: formatCentsToUnitInput(editingDividend.amount_per_unit_cents),
        quantity_reference: String(editingDividend.quantity_reference),
        announcement_date: editingDividend.announcement_date ?? '',
        com_date: editingDividend.com_date,
        ex_date: editingDividend.ex_date ?? '',
        payment_date: editingDividend.payment_date,
        payment_status: editingDividend.payment_status,
        notes: editingDividend.notes ?? '',
      });
      return;
    }

    const defaultAssetId = assets[0]?.id ?? '';
    const defaultPos = positions.find((p) => p.asset.id === defaultAssetId);
    const defaultAsset = assets.find((a) => a.id === defaultAssetId);

    reset({
      asset_id: defaultAssetId,
      event_type: defaultAsset?.asset_type === 'fii' ? 'fii_yield' : 'dividend',
      amount_per_unit: '',
      quantity_reference: defaultPos && defaultPos.quantity > 0 ? String(defaultPos.quantity) : '',
      announcement_date: '',
      com_date: todayIso,
      ex_date: '',
      payment_date: todayIso,
      payment_status: 'announced',
      notes: '',
    });
  }, [open, editingDividend, assets, positions, reset, todayIso]);

  const handleAssetChange = (assetId: string) => {
    setValue('asset_id', assetId, { shouldValidate: true });
    if (editingDividend) return;

    const pos = positions.find((p) => p.asset.id === assetId);
    if (pos && pos.quantity > 0) {
      setValue('quantity_reference', String(pos.quantity), { shouldValidate: true });
    } else {
      setValue('quantity_reference', '', { shouldValidate: true });
    }

    const asset = assets.find((a) => a.id === assetId);
    if (asset?.asset_type === 'fii') {
      setValue('event_type', 'fii_yield');
    }
  };

  if (!open) return null;

  const previewTotalCents = calculatePreviewTotalCents(amountPerUnit, quantityReference);
  const selectedPosition = positions.find((p) => p.asset.id === selectedAssetId);

  const handleFormSubmit = async (values: DividendFormValues) => {
    setServerError(null);
    const unitCents = parseBrlToFractionalCents(values.amount_per_unit);
    const qty =
      values.quantity_reference.trim() !== ''
        ? Number(values.quantity_reference.replace(',', '.'))
        : undefined;

    try {
      await onSubmit({
        asset_id: values.asset_id,
        event_type: values.event_type,
        amount_per_unit_cents: unitCents,
        quantity_reference: qty,
        announcement_date: values.announcement_date?.trim() || null,
        com_date: values.com_date,
        ex_date: values.ex_date?.trim() || null,
        payment_date: values.payment_date,
        payment_status: values.payment_status,
        notes: values.notes?.trim() || null,
      });
      onClose();
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : 'Erro ao salvar provento. Tente novamente.',
      );
    }
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label={editingDividend ? 'Editar Provento' : 'Cadastrar Provento'}
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>{editingDividend ? 'Editar Provento' : 'Cadastrar Provento'}</ModalTitle>
          <CloseButton type="button" aria-label="Fechar modal" onClick={onClose}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit(handleFormSubmit)}>
          <RowFields>
            <Field>
              <Label htmlFor="dividend-asset">Ativo</Label>
              <Select
                id="dividend-asset"
                {...register('asset_id')}
                onChange={(e) => handleAssetChange(e.target.value)}
              >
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
              <Label htmlFor="dividend-event-type">Tipo de Evento</Label>
              <Select id="dividend-event-type" {...register('event_type')}>
                <option value="dividend">Dividendo</option>
                <option value="jcp">JCP</option>
                <option value="fii_yield">Rendimento FII</option>
                <option value="amortization">Amortização</option>
                <option value="other">Outro</option>
              </Select>
              {errors.event_type && <ErrorText>{errors.event_type.message}</ErrorText>}
            </Field>
          </RowFields>

          <RowFields>
            <Field>
              <Label htmlFor="dividend-amount-unit">Valor por Cota / Ação (R$)</Label>
              <Input
                id="dividend-amount-unit"
                inputMode="decimal"
                placeholder="Ex: 0,85"
                {...register('amount_per_unit')}
              />
              {errors.amount_per_unit && <ErrorText>{errors.amount_per_unit.message}</ErrorText>}
            </Field>

            <Field>
              <Label htmlFor="dividend-qty">Quantidade Elegível</Label>
              <Input
                id="dividend-qty"
                inputMode="decimal"
                placeholder="Deixe vazio p/ calcular na data-com"
                {...register('quantity_reference')}
              />
              {selectedPosition && (
                <HintText>Custódia atual: {selectedPosition.quantity} cota(s)</HintText>
              )}
              {errors.quantity_reference && (
                <ErrorText>{errors.quantity_reference.message}</ErrorText>
              )}
            </Field>
          </RowFields>

          <PreviewBox>
            <span>Total Estimado do Provento:</span>
            <strong>
              {previewTotalCents !== null
                ? formatCentsToBRL(previewTotalCents)
                : 'Calculado na data-com'}
            </strong>
          </PreviewBox>

          <RowFields>
            <Field>
              <Label htmlFor="dividend-com-date">Data-Com</Label>
              <Input id="dividend-com-date" type="date" {...register('com_date')} />
              {errors.com_date && <ErrorText>{errors.com_date.message}</ErrorText>}
            </Field>

            <Field>
              <Label htmlFor="dividend-payment-date">Data de Pagamento</Label>
              <Input id="dividend-payment-date" type="date" {...register('payment_date')} />
              {errors.payment_date && <ErrorText>{errors.payment_date.message}</ErrorText>}
            </Field>
          </RowFields>

          <RowFields>
            <Field>
              <Label htmlFor="dividend-status">Status</Label>
              <Select id="dividend-status" {...register('payment_status')}>
                <option value="announced">Anunciado (Previsto)</option>
                <option value="pending">Pendente (Previsto)</option>
                <option value="paid">Pago (Creditar em Caixa)</option>
                <option value="cancelled">Cancelado</option>
              </Select>
            </Field>

            <Field>
              <Label htmlFor="dividend-ex-date">Data-Ex (Opcional)</Label>
              <Input id="dividend-ex-date" type="date" {...register('ex_date')} />
              {errors.ex_date && <ErrorText>{errors.ex_date.message}</ErrorText>}
            </Field>
          </RowFields>

          <Field>
            <Label htmlFor="dividend-notes">Observações (Opcional)</Label>
            <Textarea
              id="dividend-notes"
              placeholder="Informações adicionais sobre o provento..."
              {...register('notes')}
            />
            {errors.notes && <ErrorText>{errors.notes.message}</ErrorText>}
          </Field>

          {serverError && <ErrorText>{serverError}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'Salvando...'
                : editingDividend
                  ? 'Salvar Alterações'
                  : 'Cadastrar Provento'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
