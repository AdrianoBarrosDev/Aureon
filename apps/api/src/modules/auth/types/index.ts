import type { AuthenticatedUser } from '../../../types/express.js';

export type { AuthenticatedUser };

export type UserRole = 'admin' | 'member';

export type RegistrationMode = 'open' | 'admin_only';

export interface UserRow {
  id: string;
  name: string;
  username: string;
  email: string | null;
  password_hash: string;
  role: UserRole;
  is_active: number;
  token_version: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserPublic {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: UserRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface JwtPayload {
  sub: string;
  tv: number;
  role: UserRole;
  iat: number;
  exp: number;
}

export interface AuthStatusResult {
  authenticated: boolean;
  user: AuthenticatedUser | null;
  registrationMode: RegistrationMode;
}

export interface AuthSessionResult {
  user: UserPublic;
  token: string;
}
