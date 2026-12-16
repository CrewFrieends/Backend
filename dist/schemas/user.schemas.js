"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.usernameParamSchema = exports.updateProfileSchema = exports.googleOnboardingSchema = exports.registerProfileSchema = exports.usernameSchema = exports.RESERVED_USERNAMES = void 0;
const zod_1 = require("zod");
const avatar_validator_1 = require("../services/avatar.validator");
exports.RESERVED_USERNAMES = new Set([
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
exports.usernameSchema = zod_1.z
    .string({ required_error: 'Elige un nombre de usuario único.' })
    .trim()
    .toLowerCase()
    .min(3, 'El nombre de usuario debe tener al menos 3 caracteres.')
    .max(30, 'El nombre de usuario no puede superar los 30 caracteres.')
    .regex(/^[a-z0-9._]+$/, 'Solo letras, números, puntos y guiones bajos.')
    .refine((val) => !val.startsWith('.') && !val.endsWith('.') && !val.includes('..'), {
    message: 'El nombre de usuario no puede empezar, terminar ni repetir puntos consecutivos.',
})
    .refine((val) => !exports.RESERVED_USERNAMES.has(val), {
    message: 'Este nombre de usuario está reservado por la plataforma.',
});
const avatarSchema = zod_1.z
    .string({ required_error: 'Selecciona una imagen para crear tu identidad en CREW.' })
    .superRefine((val, ctx) => {
    const result = (0, avatar_validator_1.validateAvatarPayload)(val);
    if (!result.valid) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            message: result.error || 'Imagen de avatar inválida.',
        });
    }
});
const nameField = (label) => zod_1.z
    .string({ required_error: `Ingresa tus ${label}.` })
    .trim()
    .min(2, `Ingresa tus ${label}.`)
    .max(80, `Máximo 80 caracteres en ${label}.`)
    .regex(/^[\p{L}\p{M}'\-\s]+$/u, `Usa solo letras válidas en ${label}.`);
// US-01: Manual registration profile persisted after Firebase Auth signup
exports.registerProfileSchema = zod_1.z
    .object({
    firstName: nameField('nombres'),
    lastName: nameField('apellidos'),
    username: exports.usernameSchema,
    avatarUrl: avatarSchema,
})
    .strict();
// US-02: Google Sign-In mandatory username onboarding
exports.googleOnboardingSchema = zod_1.z
    .object({
    firstName: nameField('nombres'),
    lastName: nameField('apellidos'),
    username: exports.usernameSchema,
    avatarUrl: avatarSchema.optional(),
})
    .strict();
// US-04: Edit user profile (partial update; never allows overriding uid/email/createdAt)
exports.updateProfileSchema = zod_1.z
    .object({
    firstName: nameField('nombres').optional(),
    lastName: nameField('apellidos').optional(),
    username: exports.usernameSchema.optional(),
    avatarUrl: avatarSchema.optional(),
})
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes enviar al menos un campo para actualizar tu perfil.',
});
exports.usernameParamSchema = zod_1.z.object({
    username: exports.usernameSchema,
});
//# sourceMappingURL=user.schemas.js.map