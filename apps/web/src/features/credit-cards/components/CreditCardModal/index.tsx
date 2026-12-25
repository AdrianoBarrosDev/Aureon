import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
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
} from '../../../finance/components/modal-styles';
import { formatCentsToBrlInput, parseBrlToCents } from '../../../finance/schemas/form-schema';
import type { CreateCreditCardPayload, CreditCard, CreditCardBrand } from '../../types';

const creditCardFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Nome do cartão é obrigatório'),
    brand: z.enum(['visa', 'mastercard', 'elo', 'amex', 'other', 'vr']),
    last_four: z
      .string()
      .trim()
      .regex(/^\d{4}$/, 'Informe exatamente 4 dígitos'),
    limit_display: z
      .string()
      .trim()
      .refine((v) => parseBrlToCents(v) > 0, 'Valor deve ser maior que zero'),
    initial_balance_display: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || parseBrlToCents(v) >= 0, 'Saldo inicial não pode ser negativo'),
    closing_day: z.coerce.number().int().min(1, 'Entre 1 e 31').max(31, 'Entre 1 e 31').optional().nullable(),
    due_day: z.coerce.number().int().min(1, 'Entre 1 e 31').max(31, 'Entre 1 e 31').optional().nullable(),
    recharge_day: z.coerce.number().int().min(1, 'Entre 1 e 31').max(31, 'Entre 1 e 31').optional().nullable(),
    color: z.string().trim().min(1),
  })
  .superRefine((data, ctx) => {
    if (data.brand === 'vr') {
      if (!data.recharge_day) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Dia de recarga é obrigatório',
          path: ['recharge_day'],
        });
      }
    } else {
      if (!data.closing_day) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Dia de fechamento é obrigatório',
          path: ['closing_day'],
        });
      }
      if (!data.due_day) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Dia de vencimento é obrigatório',
          path: ['due_day'],
        });
      }
    }
  });

type CreditCardFormValues = z.infer<typeof creditCardFormSchema>;

export interface CreditCardModalProps {
  isOpen: boolean;
  initialData?: CreditCard | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateCreditCardPayload) => Promise<void>;
}

const CARD_COLORS = [
  { label: 'Verde Floresta', value: '#133C2E' },
  { label: 'Esmeralda', value: '#065F46' },
  { label: 'Grafite', value: '#1F2937' },
  { label: 'Roxo Escuro', value: '#4C1D95' },
  { label: 'Azul Marinho', value: '#1E3A8A' },
];

export function CreditCardModal({
  isOpen,
  initialData,
  isSubmitting = false,
  onClose,
  onSubmit,
}: CreditCardModalProps) {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<CreditCardFormValues>({
    resolver: zodResolver(creditCardFormSchema),
    defaultValues: {
      name: '',
      brand: 'mastercard',
      last_four: '',
      limit_display: '',
      initial_balance_display: '0,00',
      closing_day: 25,
      due_day: 5,
      recharge_day: 5,
      color: '#133C2E',
    },
  });

  const selectedBrand = watch('brand');
  const isVr = selectedBrand === 'vr';

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      reset({
        name: initialData.name,
        brand: initialData.brand,
        last_four: initialData.last_four,
        limit_display: formatCentsToBrlInput(initialData.limit_cents),
        initial_balance_display: formatCentsToBrlInput(initialData.initial_balance_cents ?? 0),
        closing_day: initialData.closing_day ?? 25,
        due_day: initialData.due_day ?? 5,
        recharge_day: initialData.recharge_day ?? 5,
        color: initialData.color,
      });
    } else {
      reset({
        name: '',
        brand: 'mastercard',
        last_four: '',
        limit_display: '',
        initial_balance_display: '0,00',
        closing_day: 25,
        due_day: 5,
        recharge_day: 5,
        color: '#133C2E',
      });
    }
  }, [initialData, isOpen, reset]);

  if (!isOpen) return null;

  const handleFormSubmit = async (values: CreditCardFormValues) => {
    const isVrCard = values.brand === 'vr';
    await onSubmit({
      name: values.name,
      brand: values.brand as CreditCardBrand,
      last_four: values.last_four,
      limit_cents: parseBrlToCents(values.limit_display),
      initial_balance_cents: isVrCard ? parseBrlToCents(values.initial_balance_display || '0') : 0,
      closing_day: isVrCard ? null : (values.closing_day ?? 25),
      due_day: isVrCard ? null : (values.due_day ?? 5),
      recharge_day: isVrCard ? (values.recharge_day ?? 5) : null,
      color: values.color,
    });
    onClose();
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label="Cartão de Crédito"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>{initialData ? 'Editar Cartão' : 'Novo Cartão de Crédito'}</ModalTitle>
          <CloseButton type="button" aria-label="Fechar modal" onClick={onClose}>
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit(handleFormSubmit)}>
          <Field>
            <Label htmlFor="card-name">Nome / Apelido do Cartão</Label>
            <Input id="card-name" placeholder="Ex.: Nubank Ultravioleta" {...register('name')} />
            {errors.name && <ErrorText>{errors.name.message}</ErrorText>}
          </Field>

          <RowFields>
            <Field>
              <Label htmlFor="card-brand">Bandeira</Label>
              <Select id="card-brand" {...register('brand')}>
                <option value="mastercard">Mastercard</option>
                <option value="visa">Visa</option>
                <option value="elo">Elo</option>
                <option value="amex">American Express</option>
                <option value="vr">VR (Vale Refeição)</option>
                <option value="other">Outra</option>
              </Select>
            </Field>

            <Field>
              <Label htmlFor="card-last-four">4 últimos dígitos</Label>
              <Input
                id="card-last-four"
                inputMode="numeric"
                maxLength={4}
                placeholder="1234"
                {...register('last_four')}
              />
              {errors.last_four && <ErrorText>{errors.last_four.message}</ErrorText>}
            </Field>
          </RowFields>

          <RowFields>
            <Field>
              <Label htmlFor="card-limit">{isVr ? 'Valor de Recarga (R$)' : 'Limite Total (R$)'}</Label>
              <Input
                id="card-limit"
                inputMode="decimal"
                placeholder={isVr ? '1.000,00' : '5.000,00'}
                {...register('limit_display')}
              />
              {errors.limit_display && <ErrorText>{errors.limit_display.message}</ErrorText>}
            </Field>

            <Field>
              <Label htmlFor="card-color">Cor do Cartão</Label>
              <Select id="card-color" {...register('color')}>
                {CARD_COLORS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
          </RowFields>

          {isVr ? (
            <RowFields>
              <Field>
                <Label htmlFor="card-recharge">Dia de Recarga</Label>
                <Input
                  id="card-recharge"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  {...register('recharge_day')}
                />
                {errors.recharge_day && <ErrorText>{errors.recharge_day.message}</ErrorText>}
              </Field>
              <Field>
                <Label htmlFor="card-initial-balance">Saldo Inicial / Acumulado (R$)</Label>
                <Input
                  id="card-initial-balance"
                  inputMode="decimal"
                  placeholder="0,00"
                  {...register('initial_balance_display')}
                />
                {errors.initial_balance_display && (
                  <ErrorText>{errors.initial_balance_display.message}</ErrorText>
                )}
              </Field>
            </RowFields>
          ) : (
            <RowFields>
              <Field>
                <Label htmlFor="card-closing">Dia de Fechamento</Label>
                <Input
                  id="card-closing"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  {...register('closing_day')}
                />
                {errors.closing_day && <ErrorText>{errors.closing_day.message}</ErrorText>}
              </Field>

              <Field>
                <Label htmlFor="card-due">Dia de Vencimento</Label>
                <Input
                  id="card-due"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  {...register('due_day')}
                />
                {errors.due_day && <ErrorText>{errors.due_day.message}</ErrorText>}
              </Field>
            </RowFields>
          )}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : initialData ? 'Salvar Alterações' : 'Cadastrar Cartão'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
