import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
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
} from '../../../finance/components/modal-styles';
import { parseBrlInputToCents } from '../../schemas/investment-form.schema';
import type {
  CreateFixedIncomePayload,
  FixedIncomeIndexer,
  FixedIncomeProductType,
} from '../../types';

export interface FixedIncomeModalProps {
  isOpen: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateFixedIncomePayload) => Promise<void>;
}

const WideModalCard = styled(ModalCard)`
  max-width: 520px;

  ${({ theme }) => theme.media.mobile} {
    max-width: 100%;
  }
`;

const CheckboxRow = styled.label`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;

  input {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    accent-color: ${({ theme }) => theme.colors.primary};
    cursor: pointer;
  }
`;

export function FixedIncomeModal({
  isOpen,
  isSubmitting = false,
  onClose,
  onSubmit,
}: FixedIncomeModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [productType, setProductType] = useState<FixedIncomeProductType>('cdb');
  const [indexer, setIndexer] = useState<FixedIncomeIndexer>('cdi');
  const [rateValue, setRateValue] = useState('100');
  const [principal, setPrincipal] = useState('');
  const [applicationDate, setApplicationDate] = useState(today);
  const [maturityDate, setMaturityDate] = useState('');
  const [recordCashTransaction, setRecordCashTransaction] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setInstitution('');
    setProductType('cdb');
    setIndexer('cdi');
    setRateValue('100');
    setPrincipal('');
    setApplicationDate(new Date().toISOString().slice(0, 10));
    setMaturityDate('');
    setRecordCashTransaction(true);
    setError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  const rateLabel =
    indexer === 'cdi' || indexer === 'selic' ? 'Taxa (% do CDI/Selic)' : 'Taxa (% ao ano)';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Informe o nome do investimento.');
      return;
    }
    const parsedRate = Number(rateValue.replace(',', '.'));
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setError('Informe uma taxa válida maior que zero.');
      return;
    }
    const principalCents = parseBrlInputToCents(principal);
    if (!Number.isFinite(principalCents) || principalCents <= 0) {
      setError('Informe um valor aplicado válido.');
      return;
    }

    try {
      await onSubmit({
        name: name.trim(),
        institution: institution.trim() || null,
        product_type: productType,
        indexer,
        rate_value: parsedRate,
        principal_cents: principalCents,
        application_date: applicationDate,
        maturity_date: maturityDate || null,
        record_cash_transaction: recordCashTransaction,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar investimento');
    }
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label="Novo investimento de Renda Fixa"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <WideModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>Novo Investimento (Renda Fixa)</ModalTitle>
          <CloseButton
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Fechar"
          >
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit}>
          <Field>
            <Label htmlFor="fi-name">Nome do Título</Label>
            <Input
              id="fi-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: CDB Banco Inter 100% CDI"
              required
            />
          </Field>

          <RowFields>
            <Field>
              <Label htmlFor="fi-type">Produto</Label>
              <Select
                id="fi-type"
                value={productType}
                onChange={(e) => setProductType(e.target.value as FixedIncomeProductType)}
              >
                <option value="cdb">CDB</option>
                <option value="lci_lca">LCI / LCA</option>
                <option value="tesouro">Tesouro Direto</option>
                <option value="other">Outro</option>
              </Select>
            </Field>

            <Field>
              <Label htmlFor="fi-institution">Instituição (opcional)</Label>
              <Input
                id="fi-institution"
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Ex: Banco Inter"
              />
            </Field>
          </RowFields>

          <RowFields>
            <Field>
              <Label htmlFor="fi-indexer">Indexador</Label>
              <Select
                id="fi-indexer"
                value={indexer}
                onChange={(e) => setIndexer(e.target.value as FixedIncomeIndexer)}
              >
                <option value="cdi">CDI</option>
                <option value="selic">Selic</option>
                <option value="ipca">IPCA</option>
                <option value="prefixado">Prefixado</option>
              </Select>
            </Field>

            <Field>
              <Label htmlFor="fi-rate">{rateLabel}</Label>
              <Input
                id="fi-rate"
                type="text"
                inputMode="decimal"
                value={rateValue}
                onChange={(e) => setRateValue(e.target.value)}
                placeholder={indexer === 'cdi' ? '100' : '12,5'}
                required
              />
            </Field>
          </RowFields>

          <RowFields>
            <Field>
              <Label htmlFor="fi-principal">Valor Aplicado (R$)</Label>
              <Input
                id="fi-principal"
                type="text"
                inputMode="decimal"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                placeholder="1.000,00"
                required
              />
            </Field>

            <Field>
              <Label htmlFor="fi-app-date">Data da Aplicação</Label>
              <Input
                id="fi-app-date"
                type="date"
                value={applicationDate}
                onChange={(e) => setApplicationDate(e.target.value)}
                required
              />
            </Field>
          </RowFields>

          <Field>
            <Label htmlFor="fi-maturity">Vencimento (opcional)</Label>
            <Input
              id="fi-maturity"
              type="date"
              value={maturityDate}
              onChange={(e) => setMaturityDate(e.target.value)}
            />
          </Field>

          <CheckboxRow>
            <input
              type="checkbox"
              checked={recordCashTransaction}
              onChange={(e) => setRecordCashTransaction(e.target.checked)}
            />
            <span>Refletir movimentação automaticamente no fluxo de caixa</span>
          </CheckboxRow>

          {error && <ErrorText>{error}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : 'Salvar Investimento'}
            </Button>
          </ModalFooter>
        </Form>
      </WideModalCard>
    </ModalBackdrop>
  );
}
