import { useEffect, useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CreditCard, X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import { useCreditCards } from '../../../credit-cards/hooks/useCreditCards';
import {
  expenseFormSchema,
  formatCentsToBrlInput,
  parseBrlToCents,
  type ExpenseFormValues,
} from '../../schemas/form-schema';
import type { CreateExpensePayload, Expense, FinancialCategory } from '../../types';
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

export interface ExpenseModalProps {
  isOpen: boolean;
  categories: FinancialCategory[];
  initialData?: Expense | null;
  defaultCreditCardId?: string | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateExpensePayload) => Promise<void>;
}

const SwitchRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const StatusOption = styled.button<{ $active: boolean; $tone: 'paid' | 'pending' }>`
  flex: 1;
  padding: 9px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid
    ${({ theme, $active, $tone }) => {
      if (!$active) return theme.colors.border;
      return $tone === 'paid' ? theme.colors.income : theme.colors.warning;
    }};
  background-color: ${({ theme, $active, $tone }) => {
    if (!$active) return theme.colors.surfaceElevated;
    return $tone === 'paid' ? theme.colors.incomeSoft : theme.colors.warningSoft;
  }};
  color: ${({ theme, $active, $tone }) => {
    if (!$active) return theme.colors.textSecondary;
    return $tone === 'paid' ? theme.colors.income : theme.colors.warning;
  }};
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;

  ${({ theme }) => theme.media.mobile} {
    min-height: 44px;
  }
`;

const CardInfoBox = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.accentSoft};
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.primary};
  font-size: 0.8125rem;
`;

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function predictInvoiceMonth(expenseDate: string, closingDay: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) return '';
  const year = Number(expenseDate.slice(0, 4));
  const month = Number(expenseDate.slice(5, 7));
  const day = Number(expenseDate.slice(8, 10));
  const offset = day >= closingDay ? 1 : 0;
  const dt = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${String(dt.getUTCMonth() + 1).padStart(2, '0')}/${dt.getUTCFullYear()}`;
}

export function ExpenseModal({
  isOpen,
  categories,
  initialData,
  defaultCreditCardId = null,
  isSubmitting = false,
  onClose,
  onSubmit,
}: ExpenseModalProps) {
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.category_type === 'expense'),
    [categories],
  );
  const defaultCategoryId = expenseCategories[0]?.id ?? '';
  const cardsQuery = useCreditCards();
  const cards = cardsQuery.data?.cards ?? [];

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      category_id: defaultCategoryId,
      description: '',
      amount_display: '',
      expense_date: getTodayIso(),
      payment_status: 'paid',
      due_date: '',
      recurrence: 'none',
      notes: '',
      credit_card_id: defaultCreditCardId ?? '',
      installments: 1,
    },
  });

  const paymentStatus = watch('payment_status');
  const selectedCardId = watch('credit_card_id');
  const selectedCard = cards.find((c) => c.id === selectedCardId) ?? null;
  const isVrCard = selectedCard?.brand === 'vr';
  const expenseDate = watch('expense_date');
  const installments = watch('installments');
  const isInstallmentPurchase = Boolean(
    selectedCard && !isVrCard && !initialData && Number(installments ?? 1) > 1,
  );

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      reset({
        category_id: initialData.category_id,
        description: initialData.description,
        amount_display: formatCentsToBrlInput(initialData.amount_cents),
        expense_date: initialData.expense_date,
        payment_status: initialData.payment_status,
        due_date: initialData.due_date ?? '',
        recurrence: initialData.recurrence,
        notes: initialData.notes ?? '',
        credit_card_id: initialData.credit_card_id ?? '',
        installments: initialData.installment_total ?? 1,
      });
    } else {
      reset({
        category_id: defaultCategoryId,
        description: '',
        amount_display: '',
        expense_date: getTodayIso(),
        payment_status: defaultCreditCardId ? 'pending' : 'paid',
        due_date: '',
        recurrence: 'none',
        notes: '',
        credit_card_id: defaultCreditCardId ?? '',
        installments: 1,
      });
    }
  }, [isOpen, initialData, reset, defaultCategoryId, defaultCreditCardId]);

  if (!isOpen) return null;

  const handleFormSubmit = async (values: ExpenseFormValues) => {
    const cardId =
      initialData?.credit_card_id ??
      (values.credit_card_id?.trim() ? values.credit_card_id.trim() : null);
    const effectiveInstallments = cardId && !initialData ? (values.installments ?? 1) : undefined;
    const effectivePaymentStatus =
      cardId && initialData
        ? initialData.payment_status
        : cardId
          ? 'pending'
          : values.payment_status;
    const effectiveRecurrence =
      cardId && initialData
        ? initialData.recurrence
        : effectiveInstallments && effectiveInstallments > 1
          ? 'none'
          : values.recurrence;
    await onSubmit({
      category_id: values.category_id,
      description: values.description.trim(),
      amount_cents: parseBrlToCents(values.amount_display),
      expense_date: values.expense_date,
      payment_status: effectivePaymentStatus,
      due_date:
        !cardId && values.payment_status === 'pending' && values.due_date ? values.due_date : null,
      recurrence: effectiveRecurrence,
      notes: values.notes?.trim() || null,
      credit_card_id: cardId,
      installments: effectiveInstallments,
    });
    onClose();
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label="Formulário de despesa"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>{initialData ? 'Editar Despesa' : 'Nova Despesa'}</ModalTitle>
          <CloseButton type="button" aria-label="Fechar modal" onClick={onClose}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit(handleFormSubmit)}>
          <Field>
            <Label htmlFor="expense-description">Descrição</Label>
            <Input
              id="expense-description"
              placeholder="Ex: Supermercado"
              {...register('description')}
            />
            {errors.description && <ErrorText>{errors.description.message}</ErrorText>}
          </Field>

          <RowFields>
            <Field>
              <Label htmlFor="expense-amount">Valor (R$)</Label>
              <Input
                id="expense-amount"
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
              <Label htmlFor="expense-date">Data da Despesa</Label>
              <Input id="expense-date" type="date" {...register('expense_date')} />
              {errors.expense_date && <ErrorText>{errors.expense_date.message}</ErrorText>}
            </Field>
          </RowFields>

          <RowFields>
            <Field>
              <Label htmlFor="expense-card">Cartão (opcional)</Label>
              <Select
                id="expense-card"
                disabled={Boolean(initialData?.credit_card_id)}
                {...register('credit_card_id')}
              >
                <option value="">Nenhum / À vista em conta</option>
                {cards.map((card) => (
                  <option key={card.id} value={card.id}>
                    {card.name} (•••• {card.last_four})
                  </option>
                ))}
              </Select>
            </Field>

            {selectedCard && !initialData && (
              <Field>
                <Label htmlFor="expense-installments">Parcelas</Label>
                <Select id="expense-installments" {...register('installments')}>
                  {Array.from({ length: 24 }, (_, idx) => idx + 1).map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? '1x (À vista no cartão)' : `${n}x`}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </RowFields>

          {selectedCard ? (
            <CardInfoBox>
              <CreditCard size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              {isVrCard ? (
                <span>
                  Cartão VR: lançamento sempre à vista, descontado do saldo mensal de recarga.
                </span>
              ) : (
                <span>
                  1ª fatura prevista:{' '}
                  <strong>{predictInvoiceMonth(expenseDate, selectedCard.closing_day ?? 25)}</strong>{' '}
                  (fecha dia {selectedCard.closing_day ?? 25}). Não debita do caixa até o pagamento da fatura.
                </span>
              )}
            </CardInfoBox>
          ) : (
            <>
              <Field>
                <Label>Status do Pagamento</Label>
                <SwitchRow>
                  <StatusOption
                    type="button"
                    $active={paymentStatus === 'paid'}
                    $tone="paid"
                    onClick={() => setValue('payment_status', 'paid', { shouldValidate: true })}
                  >
                    Pago
                  </StatusOption>
                  <StatusOption
                    type="button"
                    $active={paymentStatus === 'pending'}
                    $tone="pending"
                    onClick={() => setValue('payment_status', 'pending', { shouldValidate: true })}
                  >
                    Pendente
                  </StatusOption>
                </SwitchRow>
              </Field>

              {paymentStatus === 'pending' && (
                <Field>
                  <Label htmlFor="expense-due-date">Data de Vencimento (opcional)</Label>
                  <Input id="expense-due-date" type="date" {...register('due_date')} />
                  {errors.due_date && <ErrorText>{errors.due_date.message}</ErrorText>}
                </Field>
              )}
            </>
          )}

          <RowFields>
            <Field>
              <Label htmlFor="expense-category">Categoria</Label>
              <Select id="expense-category" {...register('category_id')}>
                <option value="">Selecione...</option>
                {expenseCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </Select>
              {errors.category_id && <ErrorText>{errors.category_id.message}</ErrorText>}
            </Field>

            <Field>
              <Label htmlFor="expense-recurrence">Recorrência</Label>
              <Select
                id="expense-recurrence"
                disabled={isInstallmentPurchase || Boolean(initialData?.credit_card_id)}
                value={isInstallmentPurchase ? 'none' : undefined}
                {...register('recurrence')}
              >
                <option value="none">Única</option>
                <option value="monthly">Mensal</option>
                <option value="yearly">Anual</option>
              </Select>
            </Field>
          </RowFields>

          <Field>
            <Label htmlFor="expense-notes">Observações (opcional)</Label>
            <Textarea
              id="expense-notes"
              placeholder="Detalhes adicionais..."
              {...register('notes')}
            />
          </Field>

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : initialData ? 'Salvar Alterações' : 'Cadastrar Despesa'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
