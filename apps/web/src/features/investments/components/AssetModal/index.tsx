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
  RowFields,
  Select,
  Textarea,
} from '../../../finance/components/modal-styles';
import { assetFormSchema, type AssetFormValues } from '../../schemas/investment-form.schema';
import type { Asset, CreateAssetPayload } from '../../types';

export interface AssetModalProps {
  isOpen: boolean;
  initialData?: Asset | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateAssetPayload) => Promise<void>;
}

export function AssetModal({
  isOpen,
  initialData,
  isSubmitting = false,
  onClose,
  onSubmit,
}: AssetModalProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AssetFormValues>({
    resolver: zodResolver(assetFormSchema),
    defaultValues: {
      ticker: '',
      name: '',
      asset_type: 'stock',
      description: '',
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    setSubmitError(null);
    if (initialData) {
      reset({
        ticker: initialData.ticker,
        name: initialData.name,
        asset_type: initialData.asset_type,
        description: initialData.description ?? '',
      });
    } else {
      reset({
        ticker: '',
        name: '',
        asset_type: 'stock',
        description: '',
      });
    }
  }, [isOpen, initialData, reset]);

  if (!isOpen) return null;

  const handleFormSubmit = async (values: AssetFormValues) => {
    setSubmitError(null);
    try {
      await onSubmit({
        ticker: values.ticker.toUpperCase(),
        name: values.name,
        asset_type: values.asset_type,
        description: values.description || null,
      });
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Erro ao salvar ativo');
    }
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label={initialData ? 'Editar Ativo' : 'Novo Ativo'}
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>{initialData ? 'Editar Ativo' : 'Novo Ativo'}</ModalTitle>
          <CloseButton type="button" onClick={onClose} aria-label="Fechar modal">
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit(handleFormSubmit)}>
          <RowFields>
            <Field>
              <Label htmlFor="asset-ticker">Ticker</Label>
              <Input
                id="asset-ticker"
                placeholder="Ex: PETR4, HGLG11"
                style={{ textTransform: 'uppercase' }}
                {...register('ticker')}
              />
              {errors.ticker && <ErrorText>{errors.ticker.message}</ErrorText>}
            </Field>

            <Field>
              <Label htmlFor="asset-type">Tipo de Ativo</Label>
              <Select id="asset-type" {...register('asset_type')}>
                <option value="stock">Ação</option>
                <option value="fii">FII</option>
                <option value="etf">ETF</option>
                <option value="bdr">BDR</option>
                <option value="fixed_income">Renda Fixa</option>
                <option value="other">Outro</option>
              </Select>
              {errors.asset_type && <ErrorText>{errors.asset_type.message}</ErrorText>}
            </Field>
          </RowFields>

          <Field>
            <Label htmlFor="asset-name">Nome</Label>
            <Input
              id="asset-name"
              placeholder="Ex: Petrobras PN"
              {...register('name')}
            />
            {errors.name && <ErrorText>{errors.name.message}</ErrorText>}
          </Field>

          <Field>
            <Label htmlFor="asset-description">Descrição (opcional)</Label>
            <Textarea
              id="asset-description"
              rows={2}
              placeholder="Notas sobre o ativo, setor, tese..."
              {...register('description')}
            />
          </Field>

          {submitError && <ErrorText>{submitError}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : initialData ? 'Salvar Alterações' : 'Cadastrar Ativo'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
