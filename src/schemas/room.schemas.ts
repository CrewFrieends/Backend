import { z } from 'zod';

const whitelistEntrySchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((val) => (val.startsWith('@') ? val.slice(1) : val))
  .refine(
    (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) || /^[a-z0-9._]{3,30}$/.test(val),
    'Cada entrada de la lista blanca debe ser un correo válido o un @usuario válido.'
  );

const isoDateOptionalSchema = z
  .string()
  .datetime({ offset: true, message: 'Formato de fecha/hora ISO inválido.' })
  .nullable()
  .optional();

export const createRoomSchema = z
  .object({
    name: z
      .string({ required_error: 'Ingresa un nombre para la sala.' })
      .trim()
      .min(3, 'El nombre de la sala debe tener al menos 3 caracteres.')
      .max(80, 'El nombre de la sala no puede superar 80 caracteres.'),
    description: z
      .string()
      .trim()
      .max(300, 'La descripción no puede superar 300 caracteres.')
      .optional()
      .default(''),
    isPrivate: z.boolean().optional().default(true),
    maxParticipants: z.number().int().min(2).max(20).optional().default(12),
    whitelistEnabled: z.boolean().optional().default(false),
    whitelist: z.array(whitelistEntrySchema).max(50).optional().default([]),
    scheduleMode: z.enum(['free', 'scheduled']).optional().default('free'),
    scheduledStartAt: isoDateOptionalSchema,
    scheduledEndAt: isoDateOptionalSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.scheduleMode === 'scheduled') {
      if (!data.scheduledEndAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['scheduledEndAt'],
          message: 'Define una hora de finalización para reuniones programadas.',
        });
        return;
      }
      const startMs = data.scheduledStartAt ? Date.parse(data.scheduledStartAt) : Date.now();
      const endMs = Date.parse(data.scheduledEndAt);
      if (endMs <= startMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['scheduledEndAt'],
          message: 'La hora de finalización debe ser posterior a la hora de inicio.',
        });
      }
    }
  });

export const updateRoomSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3, 'El nombre de la sala debe tener al menos 3 caracteres.')
      .max(80, 'El nombre de la sala no puede superar 80 caracteres.')
      .optional(),
    description: z
      .string()
      .trim()
      .max(300, 'La descripción no puede superar 300 caracteres.')
      .optional(),
    isPrivate: z.boolean().optional(),
    maxParticipants: z.number().int().min(2).max(20).optional(),
    whitelistEnabled: z.boolean().optional(),
    whitelist: z.array(whitelistEntrySchema).max(50).optional(),
    scheduleMode: z.enum(['free', 'scheduled']).optional(),
    scheduledStartAt: isoDateOptionalSchema,
    scheduledEndAt: isoDateOptionalSchema,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes enviar al menos un campo para actualizar la sala.',
  })
  .superRefine((data, ctx) => {
    if (data.scheduleMode === 'scheduled' && data.scheduledEndAt === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduledEndAt'],
        message: 'Debes indicar una fecha de finalización para modo programado.',
      });
    }
    if (data.scheduledStartAt && data.scheduledEndAt) {
      if (Date.parse(data.scheduledEndAt) <= Date.parse(data.scheduledStartAt)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['scheduledEndAt'],
          message: 'La hora de finalización debe ser posterior a la hora de inicio.',
        });
      }
    }
  });

export const extendRoomSchema = z
  .object({
    minutes: z.number().int().min(5).max(180).default(30),
  })
  .strict();

export const roomIdParamSchema = z.object({
  roomId: z
    .string()
    .trim()
    .min(4, 'ID de sala inválido.')
    .max(64, 'ID de sala inválido.')
    .regex(/^[a-zA-Z0-9_-]+$/, 'ID de sala con formato inválido.'),
});

export const subchannelParamSchema = z.object({
  roomId: z
    .string()
    .trim()
    .min(4)
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/),
  subchannelId: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(28)
    .regex(/^[a-z0-9-_]+$/),
});

export const createSubchannelSchema = z
  .object({
    name: z
      .string({ required_error: 'Ingresa un nombre para el subcanal.' })
      .trim()
      .toLowerCase()
      .min(2, 'Mínimo 2 caracteres.')
      .max(28, 'Máximo 28 caracteres.')
      .regex(/^[a-z0-9-_]+$/, 'Usa solo letras minúsculas, números, guiones o guiones bajos.'),
  })
  .strict();

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type ExtendRoomInput = z.infer<typeof extendRoomSchema>;
export type CreateSubchannelInput = z.infer<typeof createSubchannelSchema>;
