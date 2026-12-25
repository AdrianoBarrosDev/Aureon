import { useEffect, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '../../../../components/common/Button';
import {
  formatCentsToBrlInput,
  incomeFormSchema,
  parseBrlToCents,
  type IncomeFormValues,
} from '../../schemas/form-schema';
import type { CreateIncomePayload, FinancialCategory, Income } from '../../types';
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
} from '../modal-styles';

export interface IncomeModalProps {
  isOpen: boolean;
  categories: FinancialCategory[];
  initialData?: Income | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateIncomePayload) => Promise<void>;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function IncomeModal({
  isOpen,
  categories,
  initialData,
  isSubmitting = false,
  onClose,
  onSubmit,
}: IncomeModalProps) {
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.category_type === 'income'),
    [categories],
  );
  const defaultCategoryId = incomeCategories[0]?.id ?? '';

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<IncomeFormValues>({
    resolver: zodResolver(incomeFormSchema),
    defaultValues: {
      category_id: defaultCategoryId,
      description: '',
      amount_display: '',
      received_date: getTodayIso(),
      recurrence: 'none',
      notes: '',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      reset({
        category_id: initialData.category_id,
        description: initialData.description,
        amount_display: formatCentsToBrlInput(initialData.amount_cents),
        received_date: initialData.received_date,
        recurrence: initialData.recurrence,
        notes: initialData.notes ?? '',
      });
    } else {
      reset({
        category_id: defaultCategoryId,
        description: '',
        amount_display: '',
        received_date: getTodayIso(),
        recurrence: 'none',
        notes: '',
      });
    }
  }, [isOpen, initialData, reset, defaultCategoryId]);

  if (!isOpen) return null;

  const handleFormSubmit = async (values: IncomeFormValues) => {
    await onSubmit({
      category_id: values.category_id,
      description: values.description.trim(),
      amount_cents: parseBrlToCents(values.amount_display),
      received_date: values.received_date,
      recurrence: values.recurrence,
      notes: values.notes?.trim() || null,
    });
    onClose();
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label="Formulário de receita"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>{initialData ? 'Editar Receita' : 'Nova Receita'}</ModalTitle>
          <CloseButton type="button" aria-label="Fechar modal" onClick={onClose}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit(handleFormSubmit)}>
          <Field>
            <Label htmlFor="income-description">Descrição</Label>
            <Input
              id="income-description"
              placeholder="Ex: Salário mensal"
              {...register('description')}
            />
            {errors.description && <ErrorText>{errors.description.message}</ErrorText>}
          </Field>

          <RowFields>
            <Field>
              <Label htmlFor="income-amount">Valor (R$)</Label>
              <Input
                id="income-amount"
                inputMode="decimal"
                placeholder="R$ 0,00"
                {...register('amount_display')}
                onChange={(e) => {
                  const cents = parseBrlToCents(e.target.value);
                  setValue('amount_display', cents > 0 ? formatCentsToBrlInput(cents) : '', {
                    shouldValidate: true,
                  });
                }}
              />
              {errors.amount_display && <ErrorText>{errors.amount_display.message}</ErrorText>}
            </Field>

            <Field>
              <Label htmlFor="income-date">Data de Recebimento</Label>
              <Input id="income-date" type="date" {...register('received_date')} />
              {errors.received_date && <ErrorText>{errors.received_date.message}</ErrorText>}
            </Field>
          </RowFields>

          <RowFields>
            <Field>
              <Label htmlFor="income-category">Categoria</Label>
              <Select id="income-category" {...register('category_id')}>
                <option value="">Selecione...</option>
                {incomeCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
              {errors.category_id && <ErrorText>{errors.category_id.message}</ErrorText>}
            </Field>

            <Field>
              <Label htmlFor="income-recurrence">Recorrência</Label>
              <Select id="income-recurrence" {...register('recurrence')}>
                <option value="none">Única</option>
                <option value="monthly">Mensal</option>
                <option value="yearly">Anual</option>
              </Select>
            </Field>
          </RowFields>

          <Field>
            <Label htmlFor="income-notes">Observações (opcional)</Label>
            <Textarea id="income-notes" placeholder="Detalhes adicionais..." {...register('notes')} />
          </Field>

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : initialData ? 'Salvar Alterações' : 'Cadastrar Receita'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
