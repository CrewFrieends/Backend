import { z } from 'zod';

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
  })
  .strict();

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
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes enviar al menos un campo para actualizar la sala.',
  });

export const roomIdParamSchema = z.object({
  roomId: z
    .string()
    .trim()
    .min(4, 'ID de sala inválido.')
    .max(64, 'ID de sala inválido.')
    .regex(/^[a-zA-Z0-9_-]+$/, 'ID de sala con formato inválido.'),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
