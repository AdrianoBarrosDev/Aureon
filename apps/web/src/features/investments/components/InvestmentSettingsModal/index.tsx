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
} from '../../../finance/components/modal-styles';

export interface InvestmentSettingsModalProps {
  isOpen: boolean;
  cdiAnnualRate: number;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: { cdi_annual_rate: number }) => Promise<void>;
}

const Hint = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export function InvestmentSettingsModal({
  isOpen,
  cdiAnnualRate,
  isSubmitting = false,
  onClose,
  onSubmit,
}: InvestmentSettingsModalProps) {
  const [cdiInput, setCdiInput] = useState(String(cdiAnnualRate));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCdiInput(String(cdiAnnualRate).replace('.', ','));
    setError(null);
  }, [isOpen, cdiAnnualRate]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = Number(cdiInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 200) {
      setError('Informe uma taxa CDI anual válida (entre 0 e 200%).');
      return;
    }

    try {
      await onSubmit({ cdi_annual_rate: parsed });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configurações');
    }
  };

  return (
    <ModalBackdrop
      role="dialog"
      aria-modal="true"
      aria-label="Configurações de Investimentos"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <ModalCard onClick={(e) => e.stopPropagation()}>
        <ModalHeader>
          <ModalTitle>Configurações de Investimentos</ModalTitle>
          <CloseButton type="button" onClick={onClose} disabled={isSubmitting} aria-label="Fechar">
            <X size={20} />
          </CloseButton>
        </ModalHeader>

        <Form onSubmit={handleSubmit}>
          <Field>
            <Label htmlFor="cdi-rate-input">Taxa CDI Anual (% a.a.)</Label>
            <Input
              id="cdi-rate-input"
              type="text"
              inputMode="decimal"
              value={cdiInput}
              onChange={(e) => setCdiInput(e.target.value)}
              placeholder="14,15"
              required
            />
            <Hint>
              Utilizada para calcular o rendimento diário em dias úteis dos títulos indexados ao
              CDI/Selic.
            </Hint>
          </Field>

          {error && <ErrorText>{error}</ErrorText>}

          <ModalFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : 'Salvar'}
            </Button>
          </ModalFooter>
        </Form>
      </ModalCard>
    </ModalBackdrop>
  );
}
