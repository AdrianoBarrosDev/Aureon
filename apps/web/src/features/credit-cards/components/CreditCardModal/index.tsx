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

const creditCardFormSchema = z.object({
  name: z.string().trim().min(1, 'Nome do cartão é obrigatório'),
  brand: z.enum(['visa', 'mastercard', 'elo', 'amex', 'other']),
  last_four: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Informe exatamente 4 dígitos'),
  limit_display: z
    .string()
    .trim()
    .refine((v) => parseBrlToCents(v) > 0, 'Limite deve ser maior que zero'),
  closing_day: z.coerce.number().int().min(1, 'Entre 1 e 31').max(31, 'Entre 1 e 31'),
  due_day: z.coerce.number().int().min(1, 'Entre 1 e 31').max(31, 'Entre 1 e 31'),
  color: z.string().trim().min(1),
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
    formState: { errors },
  } = useForm<CreditCardFormValues>({
    resolver: zodResolver(creditCardFormSchema),
    defaultValues: {
      name: '',
      brand: 'mastercard',
      last_four: '',
      limit_display: '',
      closing_day: 25,
      due_day: 5,
      color: '#133C2E',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      reset({
        name: initialData.name,
        brand: initialData.brand,
        last_four: initialData.last_four,
        limit_display: formatCentsToBrlInput(initialData.limit_cents),
        closing_day: initialData.closing_day,
        due_day: initialData.due_day,
        color: initialData.color,
      });
    } else {
      reset({
        name: '',
        brand: 'mastercard',
        last_four: '',
        limit_display: '',
        closing_day: 25,
        due_day: 5,
        color: '#133C2E',
      });
    }
  }, [initialData, isOpen, reset]);

  if (!isOpen) return null;

  const handleFormSubmit = async (values: CreditCardFormValues) => {
    await onSubmit({
      name: values.name,
      brand: values.brand as CreditCardBrand,
      last_four: values.last_four,
      limit_cents: parseBrlToCents(values.limit_display),
      closing_day: values.closing_day,
      due_day: values.due_day,
      color: values.color,
    });
    onClose();
  };

  return (
    <ModalBackdrop role="dialog" aria-modal="true" aria-label="Cartão de Crédito" onClick={onClose}>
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
                <option value="other">Outra</option>
              </Select>
            </Field>

            <Field>
              <Label htmlFor="card-last-four">4 últimos dígitos</Label>
              <Input id="card-last-four" maxLength={4} placeholder="1234" {...register('last_four')} />
              {errors.last_four && <ErrorText>{errors.last_four.message}</ErrorText>}
            </Field>
          </RowFields>

          <RowFields>
            <Field>
              <Label htmlFor="card-limit">Limite Total (R$)</Label>
              <Input id="card-limit" placeholder="5.000,00" {...register('limit_display')} />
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

          <RowFields>
            <Field>
              <Label htmlFor="card-closing">Dia de Fechamento</Label>
              <Input id="card-closing" type="number" min={1} max={31} {...register('closing_day')} />
              {errors.closing_day && <ErrorText>{errors.closing_day.message}</ErrorText>}
            </Field>

            <Field>
              <Label htmlFor="card-due">Dia de Vencimento</Label>
              <Input id="card-due" type="number" min={1} max={31} {...register('due_day')} />
              {errors.due_day && <ErrorText>{errors.due_day.message}</ErrorText>}
            </Field>
          </RowFields>

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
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
