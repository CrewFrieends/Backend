import { z } from 'zod';
import { validateAvatarPayload } from '../services/avatar.validator';

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'root',
  'system',
  'crew',
  'api',
  'auth',
  'login',
  'register',
  'support',
  'soporte',
  'help',
  'ayuda',
  'me',
  'profile',
  'perfil',
  'dashboard',
  'rooms',
  'salas',
  'null',
  'undefined',
]);

export const usernameSchema = z
  .string({ required_error: 'Elige un nombre de usuario único.' })
  .trim()
  .toLowerCase()
  .min(3, 'El nombre de usuario debe tener al menos 3 caracteres.')
  .max(30, 'El nombre de usuario no puede superar los 30 caracteres.')
  .regex(
    /^[a-z0-9._]+$/,
    'Solo letras, números, puntos y guiones bajos.'
  )
  .refine((val) => !val.startsWith('.') && !val.endsWith('.') && !val.includes('..'), {
    message: 'El nombre de usuario no puede empezar, terminar ni repetir puntos consecutivos.',
  })
  .refine((val) => !RESERVED_USERNAMES.has(val), {
    message: 'Este nombre de usuario está reservado por la plataforma.',
  });

const avatarSchema = z
  .string({ required_error: 'Selecciona una imagen para crear tu identidad en CREW.' })
  .superRefine((val, ctx) => {
    const result = validateAvatarPayload(val);
    if (!result.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: result.error || 'Imagen de avatar inválida.',
      });
    }
  });

const nameField = (label: string) =>
  z
    .string({ required_error: `Ingresa tus ${label}.` })
    .trim()
    .min(2, `Ingresa tus ${label}.`)
    .max(80, `Máximo 80 caracteres en ${label}.`)
    .regex(/^[\p{L}\p{M}'\-\s]+$/u, `Usa solo letras válidas en ${label}.`);

// US-01: Manual registration profile persisted after Firebase Auth signup
export const registerProfileSchema = z
  .object({
    firstName: nameField('nombres'),
    lastName: nameField('apellidos'),
    username: usernameSchema,
    avatarUrl: avatarSchema,
  })
  .strict();

// US-02: Google Sign-In mandatory username onboarding
export const googleOnboardingSchema = z
  .object({
    firstName: nameField('nombres'),
    lastName: nameField('apellidos'),
    username: usernameSchema,
    avatarUrl: avatarSchema.optional(),
  })
  .strict();

// US-04: Edit user profile (partial update; never allows overriding uid/createdAt/isDeactivated)
export const updateProfileSchema = z
  .object({
    firstName: nameField('nombres').optional(),
    lastName: nameField('apellidos').optional(),
    username: usernameSchema.optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Ingresa un correo electrónico con formato válido.')
      .max(160, 'El correo electrónico es demasiado largo.')
      .optional(),
    avatarUrl: avatarSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes enviar al menos un campo para actualizar tu perfil.',
  });

export const usernameParamSchema = z.object({
  username: usernameSchema,
});

export type RegisterProfileInput = z.infer<typeof registerProfileSchema>;
export type GoogleOnboardingInput = z.infer<typeof googleOnboardingSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
