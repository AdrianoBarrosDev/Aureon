import { useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Lock, UserPlus } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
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

const USERNAME_REGEX = /^[a-zA-Z0-9._-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface RegisterFieldErrors {
  name?: string;
  username?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export function RegisterPage() {
  const { status, registrationMode, register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (status === 'loading') {
    return (
      <AuthScreen>
        <LoadingState message="Verificando configurações..." />
      </AuthScreen>
    );
  }

  if (status === 'authenticated') {
    return <Navigate to="/" replace />;
  }

  if (registrationMode !== 'open') {
    return (
      <AuthScreen>
        <AuthCard>
          <AuthBrand>
            <AuthBrandTitle>
              AUREON
              <AuthBrandDot />
            </AuthBrandTitle>
            <AuthHeading>Auto-cadastro desabilitado</AuthHeading>
            <AuthSubtitle>
              O administrador configurou o sistema para permitir novas contas somente via painel
              administrativo.
            </AuthSubtitle>
          </AuthBrand>

          <AuthBanner $variant="info">
            <Lock size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>Solicite a criação da sua conta ao administrador local.</span>
          </AuthBanner>

          <Button type="button" variant="secondary" onClick={() => void navigate('/login')}>
            <ArrowLeft size={16} />
            Voltar para o login
          </Button>
        </AuthCard>
      </AuthScreen>
    );
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setServerError(null);

    const trimmedName = name.trim();
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();
    const nextErrors: RegisterFieldErrors = {};

    if (trimmedName.length < 2) {
      nextErrors.name = 'O nome deve ter ao menos 2 caracteres.';
    }
    if (trimmedUsername.length < 3 || trimmedUsername.length > 32) {
      nextErrors.username = 'O usuário deve ter entre 3 e 32 caracteres.';
    } else if (!USERNAME_REGEX.test(trimmedUsername)) {
      nextErrors.username = 'Use apenas letras, números, ponto, traço ou sublinhado.';
    }
    if (trimmedEmail && !EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = 'Informe um e-mail válido.';
    }
    if (password.length < 6) {
      nextErrors.password = 'A senha deve conter no mínimo 6 caracteres.';
    }
    if (confirmPassword !== password) {
      nextErrors.confirmPassword = 'As senhas não conferem.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      await register({
        name: trimmedName,
        username: trimmedUsername,
        email: trimmedEmail || null,
        password,
      });
      void navigate('/', { replace: true });
    } catch (error) {
      if (error instanceof ApiClientError) {
        setServerError(error.message);
      } else {
        setServerError('Não foi possível criar a conta. Tente novamente.');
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
          <AuthHeading>Criar nova conta</AuthHeading>
          <AuthSubtitle>
            Sua conta terá espaço financeiro, categorias e carteira totalmente isolados.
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
            <Label htmlFor="reg-name">Nome</Label>
            <Input
              id="reg-name"
              type="text"
              autoComplete="name"
              placeholder="Seu nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
            {fieldErrors.name && <ErrorText>{fieldErrors.name}</ErrorText>}
          </Field>

          <Field>
            <Label htmlFor="reg-username">Nome de usuário</Label>
            <Input
              id="reg-username"
              type="text"
              autoComplete="username"
              placeholder="ex: maria.silva"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            {fieldErrors.username && <ErrorText>{fieldErrors.username}</ErrorText>}
          </Field>

          <Field>
            <Label htmlFor="reg-email">E-mail (opcional)</Label>
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              placeholder="nome@dominio.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {fieldErrors.email && <ErrorText>{fieldErrors.email}</ErrorText>}
          </Field>

          <Field>
            <Label htmlFor="reg-password">Senha (mínimo 6 caracteres)</Label>
            <PasswordInputWrapper>
              <Input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Crie uma senha"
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

          <Field>
            <Label htmlFor="reg-confirm-password">Confirmar senha</Label>
            <Input
              id="reg-confirm-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Repita a senha"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            {fieldErrors.confirmPassword && <ErrorText>{fieldErrors.confirmPassword}</ErrorText>}
          </Field>

          <Button type="submit" size="lg" disabled={isSubmitting}>
            <UserPlus size={18} />
            {isSubmitting ? 'Criando conta...' : 'Criar conta'}
          </Button>
        </AuthForm>

        <AuthFooter>
          <span>Já possui uma conta?</span>
          <Link to="/login">Entrar</Link>
        </AuthFooter>
      </AuthCard>
    </AuthScreen>
  );
}
