import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useForm } from 'react-hook-form';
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
} from '../../../finance/components/modal-styles';
import {
  formatCentsToBrlInput,
  parseBrlInputToCents,
  updatePriceFormSchema,
  type UpdatePriceFormValues,
} from '../../schemas/investment-form.schema';
import type { UpdatePricePayload } from '../../types';

export interface UpdatePriceModalProps {
  isOpen: boolean;
  assetTicker: string;
  currentPriceCents?: number | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: UpdatePricePayload) => Promise<void>;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function UpdatePriceModal({
  isOpen,
  assetTicker,
  currentPriceCents,
  isSubmitting = false,
  onClose,
  onSubmit,
}: UpdatePriceModalProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<UpdatePriceFormValues>({
    resolver: zodResolver(updatePriceFormSchema),
    defaultValues: {
      price: '',
      reference_date: getTodayIso(),
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    setSubmitError(null);
    reset({
      price: currentPriceCents ? formatCentsToBrlInput(currentPriceCents) : '',
      reference_date: getTodayIso(),
    });
  }, [isOpen, currentPriceCents, reset]);

  if (!isOpen) return null;

  const handleFormSubmit = async (values: UpdatePriceFormValues) => {
    setSubmitError(null);
    try {
      await onSubmit({
        price_cents: parseBrlInputToCents(values.price),
        reference_date: values.reference_date,
      });
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao atualizar cotação');
    }
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label={`Atualizar Cotação ${assetTicker}`}
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>Atualizar Cotação — {assetTicker}</ModalTitle>
          <CloseButton type="button" onClick={onClose} aria-label="Fechar modal">
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit(handleFormSubmit)}>
          <Field>
            <Label htmlFor="quote-price">Cotação (R$)</Label>
            <Input id="quote-price" inputMode="decimal" placeholder="Ex: 38,90" {...register('price')} />
            {errors.price && <ErrorText>{errors.price.message}</ErrorText>}
          </Field>

          <Field>
            <Label htmlFor="quote-date">Data de Referência</Label>
            <Input id="quote-date" type="date" {...register('reference_date')} />
            {errors.reference_date && <ErrorText>{errors.reference_date.message}</ErrorText>}
          </Field>

          {submitError && <ErrorText>{submitError}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : 'Salvar Cotação'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
