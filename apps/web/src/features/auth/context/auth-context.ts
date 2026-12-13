import { createContext } from 'react';
import type {
  AuthStatus,
  AuthUser,
  LoginPayload,
  RegisterPayload,
  RegistrationMode,
} from '../types';

export interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  registrationMode: RegistrationMode;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setRegistrationMode: (mode: RegistrationMode) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
