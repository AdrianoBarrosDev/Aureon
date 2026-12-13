import { useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff, Info, LogIn } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../../../components/common/Button';
import { LoadingState } from '../../../components/common/LoadingState';
import { ApiClientError } from '../../../services/api-client';
import { ErrorText, Field, Input, Label } from '../../finance/components/modal-styles';
import {
  AuthBanner,
  AuthBrand,
  AuthBrandDot,
  AuthBrandTitle,
  AuthCard,
  AuthFooter,
  AuthForm,
  AuthHeading,
  AuthScreen,
  AuthSubtitle,
  PasswordInputWrapper,
  TogglePasswordButton,
} from '../components/auth-styles';
import { useAuth } from '../hooks/useAuth';

interface LocationState {
  from?: { pathname?: string; search?: string };
}

export function LoginPage() {
  const { status, registrationMode, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;
  const redirectTo = state?.from?.pathname
    ? `${state.from.pathname}${state.from.search ?? ''}`
    : '/';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ identifier?: string; password?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (status === 'loading') {
    return (
      <AuthScreen>
        <LoadingState message="Verificando sessão..." />
      </AuthScreen>
    );
  }

  if (status === 'authenticated') {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setServerError(null);

    const nextErrors: { identifier?: string; password?: string } = {};
    if (!identifier.trim()) {
      nextErrors.identifier = 'Informe seu usuário ou e-mail.';
    }
    if (!password) {
      nextErrors.password = 'Informe sua senha.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      await login({ identifier: identifier.trim(), password });
      void navigate(redirectTo, { replace: true });
    } catch (error) {
      if (error instanceof ApiClientError) {
        setServerError(error.message);
      } else {
        setServerError('Não foi possível entrar. Tente novamente.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthScreen>
      <AuthCard>
        <AuthBrand>
          <AuthBrandTitle>
            AUREON
            <AuthBrandDot />
          </AuthBrandTitle>
          <AuthHeading>Entrar na sua conta</AuthHeading>
          <AuthSubtitle>
            Acesse suas finanças, cartões de crédito, investimentos e proventos.
          </AuthSubtitle>
        </AuthBrand>

        {serverError && (
          <AuthBanner $variant="error" role="alert">
            <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{serverError}</span>
          </AuthBanner>
        )}

        <AuthForm onSubmit={(e) => void handleSubmit(e)} noValidate>
          <Field>
            <Label htmlFor="login-identifier">Usuário ou e-mail</Label>
            <Input
              id="login-identifier"
              type="text"
              autoComplete="username"
              placeholder="ex: usuario ou nome@dominio.com"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoFocus
            />
            {fieldErrors.identifier && <ErrorText>{fieldErrors.identifier}</ErrorText>}
          </Field>

          <Field>
            <Label htmlFor="login-password">Senha</Label>
            <PasswordInputWrapper>
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <TogglePasswordButton
                type="button"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </TogglePasswordButton>
            </PasswordInputWrapper>
            {fieldErrors.password && <ErrorText>{fieldErrors.password}</ErrorText>}
          </Field>

          <Button type="submit" size="lg" disabled={isSubmitting}>
            <LogIn size={18} />
            {isSubmitting ? 'Entrando...' : 'Entrar'}
          </Button>
        </AuthForm>

        {registrationMode === 'open' ? (
          <AuthFooter>
            <span>Ainda não tem uma conta?</span>
            <Link to="/register">Criar conta</Link>
          </AuthFooter>
        ) : (
          <AuthBanner $variant="info">
            <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>Novos cadastros estão restritos ao administrador do sistema.</span>
          </AuthBanner>
        )}
      </AuthCard>
    </AuthScreen>
  );
}
