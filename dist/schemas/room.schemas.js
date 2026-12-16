"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.roomIdParamSchema = exports.updateRoomSchema = exports.createRoomSchema = void 0;
const zod_1 = require("zod");
exports.createRoomSchema = zod_1.z
    .object({
    name: zod_1.z
        .string({ required_error: 'Ingresa un nombre para la sala.' })
        .trim()
        .min(3, 'El nombre de la sala debe tener al menos 3 caracteres.')
        .max(80, 'El nombre de la sala no puede superar 80 caracteres.'),
    description: zod_1.z
        .string()
        .trim()
        .max(300, 'La descripción no puede superar 300 caracteres.')
        .optional()
        .default(''),
    isPrivate: zod_1.z.boolean().optional().default(true),
    maxParticipants: zod_1.z.number().int().min(2).max(20).optional().default(12),
})
    .strict();
exports.updateRoomSchema = zod_1.z
    .object({
    name: zod_1.z
        .string()
        .trim()
        .min(3, 'El nombre de la sala debe tener al menos 3 caracteres.')
        .max(80, 'El nombre de la sala no puede superar 80 caracteres.')
        .optional(),
    description: zod_1.z
        .string()
        .trim()
        .max(300, 'La descripción no puede superar 300 caracteres.')
        .optional(),
    isPrivate: zod_1.z.boolean().optional(),
    maxParticipants: zod_1.z.number().int().min(2).max(20).optional(),
})
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes enviar al menos un campo para actualizar la sala.',
});
exports.roomIdParamSchema = zod_1.z.object({
    roomId: zod_1.z
        .string()
        .trim()
        .min(4, 'ID de sala inválido.')
        .max(64, 'ID de sala inválido.')
        .regex(/^[a-zA-Z0-9_-]+$/, 'ID de sala con formato inválido.'),
});
//# sourceMappingURL=room.schemas.js.map