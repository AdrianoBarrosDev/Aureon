import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';

export interface InvestmentSettingsModalProps {
  isOpen: boolean;
  cdiAnnualRate: number;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (payload: { cdi_annual_rate: number }) => Promise<void>;
}

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 60;
  background-color: rgba(2, 6, 23, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${({ theme }) => theme.spacing.md};
`;

const ModalCard = styled.div`
  width: 100%;
  max-width: 420px;
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.lg};
  box-shadow: ${({ theme }) => theme.shadows.card};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

const Title = styled.h2`
  font-size: 1.125rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const CloseBtn = styled.button`
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;
  padding: 4px;
  display: inline-flex;
  align-items: center;
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Label = styled.label`
  font-size: 0.8125rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const Hint = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const Input = styled.input`
  height: 40px;
  padding: 0 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.9375rem;
`;

const ErrorText = styled.p`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.expense};
`;

const Footer = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-top: ${({ theme }) => theme.spacing.sm};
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
    <Backdrop role="dialog" aria-modal="true" aria-label="Configurações de Investimentos">
      <ModalCard>
        <Header>
          <Title>Configurações de Investimentos</Title>
          <CloseBtn type="button" onClick={onClose} aria-label="Fechar">
            <X size={20} />
          </CloseBtn>
        </Header>

        <Form onSubmit={handleSubmit}>
          <Field>
            <Label htmlFor="cdi-rate-input">Taxa CDI Anual (% a.a.)</Label>
            <Input
              id="cdi-rate-input"
              type="text"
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

          <Footer>
            <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Salvando...' : 'Salvar'}
            </Button>
          </Footer>
        </Form>
      </ModalCard>
    </Backdrop>
  );
}
