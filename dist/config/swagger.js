"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildOpenApiSpec = buildOpenApiSpec;
const env_1 = require("./env");
function buildOpenApiSpec() {
    const servers = [
        ...(env_1.env.PUBLIC_API_URL ? [{ url: env_1.env.PUBLIC_API_URL, description: 'Producción (Render)' }] : []),
        { url: `http://localhost:${env_1.env.PORT}`, description: 'Desarrollo local / Docker' },
    ];
    return {
        openapi: '3.0.3',
        info: {
            title: 'CREW — Backend API (Salón de Estudio Colaborativo)',
            version: '1.0.0',
            description: 'API REST oficial de CREW (750018C Proyecto Integrador I - Univalle). ' +
                'Verifica sesiones mediante Firebase Authentication (ID Token Bearer con chequeo de revocación) ' +
                'y persiste datos exclusivamente en Firestore a través de esta API (el frontend nunca accede directamente a Firestore).',
        },
        servers,
        tags: [
            { name: 'System', description: 'Salud del servicio y prueba end-to-end Sprint 0 (FE → API → Firestore)' },
            { name: 'Auth', description: 'Sesiones, cierre de sesión con revocación de refresh tokens' },
            { name: 'Users', description: 'Gestión de identidad y ciclo de vida de perfil (US-01 a US-05)' },
            { name: 'Rooms', description: 'Salas de estudio privadas e historial de chat (US-06 a US-11)' },
        ],
        components: {
            securitySchemes: {
                BearerAuth: {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'Firebase ID Token (JWT)',
                    description: 'Token JWT obtenido en el frontend mediante Firebase Authentication (`await user.getIdToken()`).',
                },
            },
            schemas: {
                ErrorResponse: {
                    type: 'object',
                    properties: {
                        error: {
                            type: 'object',
                            properties: {
                                code: { type: 'string', example: 'VALIDATION_ERROR' },
                                message: { type: 'string', example: 'Elige un nombre de usuario único.' },
                                details: {
                                    type: 'object',
                                    additionalProperties: { type: 'array', items: { type: 'string' } },
                                },
                            },
                            required: ['code', 'message'],
                        },
                    },
                },
                UserProfile: {
                    type: 'object',
                    properties: {
                        uid: { type: 'string', example: 'firebase-uid-123' },
                        email: { type: 'string', format: 'email', example: 'estudiante@correounivalle.edu.co' },
                        firstName: { type: 'string', example: 'Ana María' },
                        lastName: { type: 'string', example: 'Torres Gómez' },
                        fullName: { type: 'string', example: 'Ana María Torres Gómez' },
                        username: { type: 'string', example: 'ana_torres' },
                        avatarUrl: { type: 'string', description: 'Data URL JPG/PNG/WebP validada o URL verificada de Google' },
                        authProvider: { type: 'string', example: 'password' },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
                RegisterProfileRequest: {
                    type: 'object',
                    required: ['firstName', 'lastName', 'username', 'avatarUrl'],
                    properties: {
                        firstName: { type: 'string', minLength: 2, maxLength: 80, example: 'Ana María' },
                        lastName: { type: 'string', minLength: 2, maxLength: 80, example: 'Torres Gómez' },
                        username: {
                            type: 'string',
                            pattern: '^[a-z0-9._]{3,30}$',
                            example: 'ana_torres',
                        },
                        avatarUrl: {
                            type: 'string',
                            description: 'Imagen codificada en Data URL (image/jpeg, image/png, image/webp <= 500 KB) con verificación de magic bytes.',
                        },
                    },
                },
                GoogleOnboardingRequest: {
                    type: 'object',
                    required: ['firstName', 'lastName', 'username'],
                    properties: {
                        firstName: { type: 'string', example: 'Carlos' },
                        lastName: { type: 'string', example: 'Ramírez' },
                        username: { type: 'string', pattern: '^[a-z0-9._]{3,30}$', example: 'carlos_dev' },
                        avatarUrl: { type: 'string', description: 'Opcional; si se omite usa la foto verificada del token de Google.' },
                    },
                },
                UpdateProfileRequest: {
                    type: 'object',
                    properties: {
                        firstName: { type: 'string' },
                        lastName: { type: 'string' },
                        username: { type: 'string', pattern: '^[a-z0-9._]{3,30}$' },
                        avatarUrl: { type: 'string' },
                    },
                },
                StudyRoom: {
                    type: 'object',
                    properties: {
                        id: { type: 'string', example: 'crew-9a1b2c3d' },
                        name: { type: 'string', example: 'Cálculo Multivariable — Parcial 2' },
                        description: { type: 'string', example: 'Repaso de integrales triples y ejercicios.' },
                        hostUid: { type: 'string' },
                        hostUsername: { type: 'string', example: 'ana_torres' },
                        isPrivate: { type: 'boolean', example: true },
                        maxParticipants: { type: 'integer', example: 12 },
                        participants: { type: 'array', items: { type: 'string' } },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                    },
                },
                ChatMessage: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        roomId: { type: 'string' },
                        senderUid: { type: 'string' },
                        senderUsername: { type: 'string' },
                        senderFullName: { type: 'string' },
                        content: { type: 'string' },
                        createdAt: { type: 'string', format: 'date-time' },
                    },
                },
            },
        },
        paths: {
            '/api/health': {
                get: {
                    tags: ['System'],
                    summary: 'Estado del servicio backend-api',
                    responses: {
                        '200': { description: 'Servicio saludable' },
                    },
                },
            },
            '/api/ping': {
                get: {
                    tags: ['System'],
                    summary: 'Sprint 0 (TS-00): Lectura/escritura end-to-end contra Firestore',
                    responses: {
                        '200': { description: 'Dato leído exitosamente desde Firestore' },
                        '503': { description: 'Firebase Admin / Firestore sin configurar' },
                    },
                },
            },
            '/api/auth/logout': {
                post: {
                    tags: ['Auth'],
                    summary: 'US-03: Cierra sesión revocando los refresh tokens del usuario en Firebase Admin',
                    security: [{ BearerAuth: [] }],
                    responses: {
                        '200': { description: 'Sesión revocada en servidor' },
                        '401': { description: 'Token ausente, expirado o revocado', content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } } },
                    },
                },
            },
            '/api/users/check-username/{username}': {
                get: {
                    tags: ['Users'],
                    summary: 'Verifica disponibilidad y formato válido de un nombre de usuario',
                    parameters: [
                        { name: 'username', in: 'path', required: true, schema: { type: 'string' } },
                    ],
                    responses: {
                        '200': { description: 'Disponibilidad verificada' },
                        '400': { description: 'Formato inválido o reservado' },
                        '429': { description: 'Límite de peticiones excedido' },
                    },
                },
            },
            '/api/users/register': {
                post: {
                    tags: ['Users'],
                    summary: 'US-01: Persiste perfil completo en Firestore tras registro en Firebase Auth (transacción atómica)',
                    security: [{ BearerAuth: [] }],
                    requestBody: {
                        required: true,
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/RegisterProfileRequest' } } },
                    },
                    responses: {
                        '201': { description: 'Perfil creado', content: { 'application/json': { schema: { $ref: '#/components/schemas/UserProfile' } } } },
                        '400': { description: 'Error de validación (incluye magic bytes de avatar)' },
                        '401': { description: 'No autenticado' },
                        '409': { description: 'Perfil ya existente o username ocupado' },
                    },
                },
            },
            '/api/users/google-onboarding': {
                post: {
                    tags: ['Users'],
                    summary: 'US-02: Completa registro con Google asignando username obligatorio único',
                    security: [{ BearerAuth: [] }],
                    requestBody: {
                        required: true,
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/GoogleOnboardingRequest' } } },
                    },
                    responses: {
                        '201': { description: 'Perfil Google creado con username único' },
                        '400': { description: 'Datos inválidos' },
                        '401': { description: 'No autenticado' },
                        '409': { description: 'Username ocupado o perfil existente' },
                    },
                },
            },
            '/api/users/me': {
                get: {
                    tags: ['Users'],
                    summary: 'US-03 / US-04: Obtiene el perfil autenticado desde Firestore',
                    security: [{ BearerAuth: [] }],
                    responses: {
                        '200': { description: 'Perfil del usuario', content: { 'application/json': { schema: { $ref: '#/components/schemas/UserProfile' } } } },
                        '401': { description: 'Token inválido o revocado' },
                        '404': { description: 'Perfil no completado (requiere onboarding US-02)' },
                    },
                },
                patch: {
                    tags: ['Users'],
                    summary: 'US-04: Actualiza perfil propio (con cambio atómico de username si aplica)',
                    security: [{ BearerAuth: [] }],
                    requestBody: {
                        required: true,
                        content: { 'application/json': { schema: { $ref: '#/components/schemas/UpdateProfileRequest' } } },
                    },
                    responses: {
                        '200': { description: 'Perfil actualizado' },
                        '400': { description: 'Error de validación' },
                        '401': { description: 'No autenticado' },
                        '409': { description: 'Username ocupado' },
                    },
                },
                delete: {
                    tags: ['Users'],
                    summary: 'US-05: Elimina cuenta completa (Firestore, reserva de username y Firebase Auth)',
                    security: [{ BearerAuth: [] }],
                    responses: {
                        '200': { description: 'Cuenta eliminada permanentemente' },
                        '401': { description: 'No autenticado' },
                    },
                },
            },
            '/api/rooms': {
                get: {
                    tags: ['Rooms'],
                    summary: 'US-06: Lista salas de estudio donde el usuario es anfitrión o participante',
                    security: [{ BearerAuth: [] }],
                    responses: { '200': { description: 'Lista de salas' }, '401': { description: 'No autenticado' } },
                },
                post: {
                    tags: ['Rooms'],
                    summary: 'US-06: Crea una nueva sala de estudio privada',
                    security: [{ BearerAuth: [] }],
                    responses: { '201': { description: 'Sala creada' }, '400': { description: 'Datos inválidos' }, '401': { description: 'No autenticado' } },
                },
            },
            '/api/rooms/{roomId}': {
                get: {
                    tags: ['Rooms'],
                    summary: 'Obtiene detalle de una sala de estudio',
                    security: [{ BearerAuth: [] }],
                    parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { '200': { description: 'Detalle de sala' }, '404': { description: 'Sala no encontrada' } },
                },
                patch: {
                    tags: ['Rooms'],
                    summary: 'US-07: Edita una sala (autorizado únicamente para el anfitrión)',
                    security: [{ BearerAuth: [] }],
                    parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { '200': { description: 'Sala actualizada' }, '403': { description: 'Solo anfitrión' }, '404': { description: 'No encontrada' } },
                },
                delete: {
                    tags: ['Rooms'],
                    summary: 'US-07: Elimina una sala (autorizado únicamente para el anfitrión)',
                    security: [{ BearerAuth: [] }],
                    parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { '200': { description: 'Sala eliminada' }, '403': { description: 'Solo anfitrión' }, '404': { description: 'No encontrada' } },
                },
            },
            '/api/rooms/{roomId}/join': {
                post: {
                    tags: ['Rooms'],
                    summary: 'US-08: Unirse a una sala de estudio por ID',
                    security: [{ BearerAuth: [] }],
                    parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { '200': { description: 'Unido a la sala' }, '404': { description: 'No encontrada' }, '409': { description: 'Sala llena' } },
                },
            },
            '/api/rooms/{roomId}/messages': {
                get: {
                    tags: ['Rooms'],
                    summary: 'US-11: Recupera historial persistente de chat desde Firestore (solo participantes)',
                    security: [{ BearerAuth: [] }],
                    parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
                    responses: { '200': { description: 'Historial de mensajes' }, '403': { description: 'No perteneces a esta sala' } },
                },
            },
        },
    };
}
//# sourceMappingURL=swagger.js.map