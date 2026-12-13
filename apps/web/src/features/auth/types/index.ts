export type UserRole = 'admin' | 'member';

export type RegistrationMode = 'open' | 'admin_only';

export type AuthStatus = 'loading' | 'unauthenticated' | 'authenticated';

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: UserRole;
  is_active?: boolean;
  last_login_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AdminUserSummary {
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

export interface AuthStatusResponse {
  authenticated: boolean;
  user: AuthUser | null;
  registrationMode: RegistrationMode;
}

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  username: string;
  email?: string | null;
  password: string;
}

export interface UpdateMePayload {
  name?: string;
  email?: string | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface AdminCreateUserPayload {
  name: string;
  username: string;
  email?: string | null;
  password: string;
  role: UserRole;
}

export interface AdminUpdateUserPayload {
  name?: string;
  email?: string | null;
  role?: UserRole;
  is_active?: boolean;
  newPassword?: string;
}

export interface SystemSettings {
  allowedOrigins: string[];
  registrationMode: RegistrationMode;
}

export interface UpdateSystemSettingsPayload {
  allowedOrigins?: string[];
  registrationMode?: RegistrationMode;
}
