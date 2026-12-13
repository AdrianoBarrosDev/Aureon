import { z } from 'zod';

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'O nome de usuário deve ter ao menos 3 caracteres.')
  .max(32, 'O nome de usuário deve ter no máximo 32 caracteres.')
  .regex(
    /^[a-zA-Z0-9._-]+$/,
    'O nome de usuário deve conter apenas letras, números, ponto, traço ou sublinhado.',
  );

const nullableEmailSchema = z.preprocess(
  (value) => {
    if (typeof value === 'string' && value.trim() === '') {
      return null;
    }
    return value;
  },
  z
    .string()
    .trim()
    .email('E-mail inválido.')
    .max(255, 'E-mail muito longo.')
    .transform((v) => v.toLowerCase())
    .nullable()
    .optional(),
);

const newPasswordSchema = z
  .string()
  .min(6, 'A senha deve conter no mínimo 6 caracteres.')
  .max(128, 'A senha deve conter no máximo 128 caracteres.');

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Informe usuário ou e-mail.'),
  password: z.string().min(1, 'Informe a senha.'),
});

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome deve ter ao menos 2 caracteres.')
    .max(100, 'O nome deve ter no máximo 100 caracteres.'),
  username: usernameSchema,
  email: nullableEmailSchema,
  password: newPasswordSchema,
});

export const updateMeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome deve ter ao menos 2 caracteres.')
    .max(100, 'O nome deve ter no máximo 100 caracteres.')
    .optional(),
  email: nullableEmailSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual.'),
  newPassword: newPasswordSchema,
});

export const adminCreateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome deve ter ao menos 2 caracteres.')
    .max(100, 'O nome deve ter no máximo 100 caracteres.'),
  username: usernameSchema,
  email: nullableEmailSchema,
  password: newPasswordSchema,
  role: z.enum(['admin', 'member']).default('member'),
});

export const adminUpdateUserSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome deve ter ao menos 2 caracteres.')
    .max(100, 'O nome deve ter no máximo 100 caracteres.')
    .optional(),
  email: nullableEmailSchema,
  role: z.enum(['admin', 'member']).optional(),
  is_active: z.boolean().optional(),
  newPassword: newPasswordSchema.optional(),
});

export const adminDeleteUserSchema = z.object({
  currentPassword: z.string().min(1, 'Informe sua senha atual para excluir a conta.'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
export type AdminDeleteUserInput = z.infer<typeof adminDeleteUserSchema>;
