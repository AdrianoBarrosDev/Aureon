import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Globe, Save, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import { Card } from '../../../../components/common/Card';
import { LoadingState } from '../../../../components/common/LoadingState';
import { useAuth } from '../../../auth/hooks/useAuth';
import { authApi } from '../../../auth/services/auth-api';
import type { RegistrationMode } from '../../../auth/types';
import { Field, Form, Label, Select, Textarea } from '../../../finance/components/modal-styles';

const SYSTEM_SETTINGS_QUERY_KEY = ['settings', 'system'] as const;

export interface SystemSettingsCardProps {
  onFeedback: (feedback: { variant: 'success' | 'error'; message: string }) => void;
}

const Hint = styled.p`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.45;
`;

const FooterActions = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};

  ${({ theme }) => theme.media.mobile} {
    flex-direction: column-reverse;

    & > button {
      width: 100%;
    }
  }
`;

export function SystemSettingsCard({ onFeedback }: SystemSettingsCardProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { setRegistrationMode } = useAuth();

  const [originsDraft, setOriginsDraft] = useState<string | null>(null);
  const [modeDraft, setModeDraft] = useState<RegistrationMode | null>(null);

  const systemQuery = useQuery({
    queryKey: SYSTEM_SETTINGS_QUERY_KEY,
    queryFn: authApi.getSystemSettings,
  });

  const updateMutation = useMutation({
    mutationFn: authApi.updateSystemSettings,
    onSuccess: (updated) => {
      queryClient.setQueryData(SYSTEM_SETTINGS_QUERY_KEY, updated);
      setRegistrationMode(updated.registrationMode);
      setOriginsDraft(null);
      setModeDraft(null);
      onFeedback({
        variant: 'success',
        message: 'Configurações de rede e cadastro atualizadas com sucesso.',
      });
    },
    onError: (error) => {
      onFeedback({
        variant: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Erro ao salvar configurações do sistema.',
      });
    },
  });

  const serverOriginsText = (systemQuery.data?.allowedOrigins ?? []).join('\n');
  const currentOriginsText = originsDraft ?? serverOriginsText;
  const currentMode = modeDraft ?? systemQuery.data?.registrationMode ?? 'open';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const allowedOrigins = currentOriginsText
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    await updateMutation.mutateAsync({
      allowedOrigins,
      registrationMode: currentMode,
    });
  };

  return (
    <Card
      title="Configurações de Rede / Cadastro"
      subtitle="Defina origens permitidas na rede local (CORS) e o modo de auto-cadastro de novas contas."
    >
      {systemQuery.isLoading ? (
        <LoadingState message="Carregando configurações do sistema..." />
      ) : (
        <Form onSubmit={(e) => void handleSubmit(e)}>
          <Field>
            <Label htmlFor="system-registration-mode">Modo de Cadastro (/register)</Label>
            <Select
              id="system-registration-mode"
              value={currentMode}
              onChange={(e) => setModeDraft(e.target.value as RegistrationMode)}
              disabled={updateMutation.isPending}
            >
              <option value="open">Aberto — Qualquer pessoa pode criar conta (/register)</option>
              <option value="admin_only">
                Restrito — Somente administradores criam novas contas
              </option>
            </Select>
          </Field>

          <Field>
            <Label htmlFor="system-allowed-origins">
              <Globe size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Origens Permitidas (CORS / Rede Local)
            </Label>
            <Textarea
              id="system-allowed-origins"
              value={currentOriginsText}
              onChange={(e) => setOriginsDraft(e.target.value)}
              placeholder={'http://localhost:5173\nhttp://192.168.1.50:3002'}
              disabled={updateMutation.isPending}
            />
            <Hint>
              Informe uma URL por linha (ou separadas por vírgula). Deixe vazio para permitir
              apenas origens padrão locais.
            </Hint>
          </Field>

          <FooterActions>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void navigate('/settings/users')}
            >
              <Users size={16} />
              Abrir Painel de Usuários
            </Button>

            <Button type="submit" disabled={updateMutation.isPending}>
              <Save size={16} />
              {updateMutation.isPending ? 'Salvando...' : 'Salvar Configurações'}
            </Button>
          </FooterActions>
        </Form>
      )}
    </Card>
  );
}
