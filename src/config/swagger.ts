import { env } from './env';

export function buildOpenApiSpec() {
  const localUrl = `http://localhost:${env.PORT}`;
  const publicUrl = env.PUBLIC_API_URL?.trim();
  const isRemotePublicUrl =
    Boolean(publicUrl) &&
    !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(publicUrl ?? '');

  const servers = [
    ...(isRemotePublicUrl && publicUrl
      ? [{ url: publicUrl, description: 'Producción (Render / Docker)' }]
      : []),
    { url: localUrl, description: 'Desarrollo local / Docker Compose' },
  ];

  return {
    openapi: '3.0.3',
    info: {
      title: 'CREW — Backend API (Salón de Estudio Colaborativo)',
      version: '1.3.0',
      description:
        'API REST oficial de **CREW** (`750018C Proyecto Integrador I - 2026-I`, Universidad del Valle).\n\n' +
        '### Regla de Arquitectura y Seguridad\n' +
        '- El frontend **NUNCA** accede directamente a Firestore (`firestore.rules` bloquea todo acceso directo).\n' +
        '- Toda ruta protegida exige `Authorization: Bearer <Firebase ID Token>` verificado en servidor mediante `admin.auth().verifyIdToken(token, true)` (incluyendo chequeo de revocación).\n' +
        '- Validación estricta de entrada con **Zod `.strict()`**, verificación binaria de **magic bytes** en avatares y transacciones atómicas en Firestore para nombres de usuario únicos.\n\n' +
        '### Evolución documentada por Sprint\n' +
        '- **Sprint 0 (`TS-00`):** `GET /api/health`, `GET /api/ping` (prueba E2E Frontend → API → Firestore → Frontend) y esta documentación Swagger (`/api/docs` y `/api/docs.json`).\n' +
        '- **Sprint 1 (`US-01` a `US-05`):** Registro manual con avatar, onboarding obligatorio de Google con `@usuario`, consulta/edición de perfil, cierre de sesión con revocación y eliminado lógico de cuenta con ventana de restauración de 30 días.\n' +
        '- **Sprint 2 y 3 (`US-06` a `US-11`):** Salas de estudio privadas, lista blanca (whitelist), horario libre/programado con extensión +30 min, finalización/reapertura en vivo, papelera de 30 días, `#subcanales` e historial persistente de chat.',
    },
    servers,
    tags: [
      {
        name: 'System (Sprint 0)',
        description:
          'TS-00: Salud del servicio y prueba end-to-end contra Firestore (Frontend → API → Firestore → Frontend)',
      },
      {
        name: 'Auth (Sprint 1)',
        description: 'US-03: Cierre de sesión con revocación de refresh tokens en Firebase Admin',
      },
      {
        name: 'Users (Sprint 1)',
        description:
          'US-01 a US-05: Identidad, disponibilidad de @usuario, onboarding Google, perfil y eliminado lógico/restauración (30 días)',
      },
      {
        name: 'Rooms (Sprints 2–3)',
        description:
          'US-06 a US-11: Salas de estudio, lista blanca, horario en vivo, #subcanales, papelera (30 días) e historial de chat',
      },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'Firebase ID Token (JWT)',
          description:
            'Token JWT emitido por Firebase Authentication en el frontend (`await firebaseUser.getIdToken()`).',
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
        HealthResponse: {
          type: 'object',
          properties: {
            status: { type: 'string', example: 'ok' },
            service: { type: 'string', example: 'crew-backend-api' },
            firebaseConfigured: { type: 'boolean', example: true },
            timestamp: { type: 'string', format: 'date-time' },
          },
        },
        PingResponse: {
          type: 'object',
          description: 'Respuesta E2E del Sprint 0 (TS-00) leída desde la colección Firestore `system_health/ping`.',
          properties: {
            status: { type: 'string', example: 'ok' },
            source: { type: 'string', example: 'firestore' },
            message: { type: 'string', example: 'CREW API ↔ Firestore operativo' },
            projectId: { type: 'string', example: 'crew-c3899' },
            timestamp: { type: 'string', format: 'date-time' },
          },
        },
        DeactivatedAccountResponse: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: {
                code: { type: 'string', example: 'ACCOUNT_DEACTIVATED' },
                message: {
                  type: 'string',
                  example:
                    'Tu cuenta está desactivada temporalmente. Puedes restaurarla durante los próximos 29 días.',
                },
              },
            },
            recovery: {
              type: 'object',
              properties: {
                deletedAt: { type: 'string', format: 'date-time' },
                purgeAt: { type: 'string', format: 'date-time' },
                daysRemaining: { type: 'integer', example: 29 },
                email: { type: 'string', format: 'email' },
                username: { type: 'string', example: 'ana_torres' },
              },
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
            avatarUrl: {
              type: 'string',
              description: 'Data URL JPG/PNG/WebP validada por magic bytes o URL verificada de Google.',
            },
            authProvider: { type: 'string', example: 'password' },
            deletedAt: { type: 'string', format: 'date-time', nullable: true },
            purgeAt: { type: 'string', format: 'date-time', nullable: true },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        RegisterProfileRequest: {
          type: 'object',
          required: ['firstName', 'lastName', 'username', 'avatarUrl'],
          additionalProperties: false,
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
              description:
                'Imagen codificada en Data URL (`image/jpeg`, `image/png`, `image/webp` <= 500 KB decodificados) con verificación de magic bytes.',
            },
          },
        },
        GoogleOnboardingRequest: {
          type: 'object',
          required: ['firstName', 'lastName', 'username'],
          additionalProperties: false,
          properties: {
            firstName: { type: 'string', minLength: 2, maxLength: 80, example: 'Carlos' },
            lastName: { type: 'string', minLength: 2, maxLength: 80, example: 'Ramírez' },
            username: { type: 'string', pattern: '^[a-z0-9._]{3,30}$', example: 'carlos_dev' },
            avatarUrl: {
              type: 'string',
              description: 'Opcional; si se omite usa la foto verificada del token de Google.',
            },
          },
        },
        UpdateProfileRequest: {
          type: 'object',
          additionalProperties: false,
          properties: {
            firstName: { type: 'string', minLength: 2, maxLength: 80 },
            lastName: { type: 'string', minLength: 2, maxLength: 80 },
            username: { type: 'string', pattern: '^[a-z0-9._]{3,30}$' },
            email: { type: 'string', format: 'email', maxLength: 160 },
            avatarUrl: { type: 'string' },
          },
        },
        RoomSubchannel: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'apuntes' },
            name: { type: 'string', example: 'apuntes' },
            createdBy: { type: 'string', example: 'firebase-uid-123' },
            createdAt: { type: 'string', format: 'date-time' },
            deletedAt: { type: 'string', format: 'date-time', nullable: true },
            purgeAt: { type: 'string', format: 'date-time', nullable: true },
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
            maxParticipants: { type: 'integer', minimum: 2, maximum: 20, example: 12 },
            participants: { type: 'array', items: { type: 'string' } },
            subchannels: {
              type: 'array',
              items: { $ref: '#/components/schemas/RoomSubchannel' },
            },
            whitelistEnabled: { type: 'boolean', example: true },
            whitelist: {
              type: 'array',
              items: { type: 'string' },
              example: ['carlos@correounivalle.edu.co', 'laura_dev'],
            },
            scheduleMode: { type: 'string', enum: ['free', 'scheduled'], example: 'scheduled' },
            scheduledStartAt: { type: 'string', format: 'date-time', nullable: true },
            scheduledEndAt: { type: 'string', format: 'date-time', nullable: true },
            meetingStatus: { type: 'string', enum: ['active', 'ended'], example: 'active' },
            endedAt: { type: 'string', format: 'date-time', nullable: true },
            deletedAt: { type: 'string', format: 'date-time', nullable: true },
            purgeAt: { type: 'string', format: 'date-time', nullable: true },
            createdAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        CreateRoomRequest: {
          type: 'object',
          required: ['name'],
          additionalProperties: false,
          properties: {
            name: { type: 'string', minLength: 3, maxLength: 80, example: 'Proyecto Integrador I' },
            description: { type: 'string', maxLength: 300, example: 'Revisión de entregables Sprint 0' },
            isPrivate: { type: 'boolean', default: true },
            maxParticipants: { type: 'integer', minimum: 2, maximum: 20, default: 12 },
            whitelistEnabled: { type: 'boolean', default: false },
            whitelist: {
              type: 'array',
              maxItems: 50,
              items: { type: 'string' },
              example: ['companero@correounivalle.edu.co', 'carlos_dev'],
            },
            scheduleMode: { type: 'string', enum: ['free', 'scheduled'], default: 'free' },
            scheduledStartAt: { type: 'string', format: 'date-time', nullable: true },
            scheduledEndAt: { type: 'string', format: 'date-time', nullable: true },
          },
        },
        UpdateRoomRequest: {
          type: 'object',
          additionalProperties: false,
          description: 'Solo el anfitrión puede actualizar al menos uno de estos campos (en vivo).',
          properties: {
            name: { type: 'string', minLength: 3, maxLength: 80 },
            description: { type: 'string', maxLength: 300 },
            isPrivate: { type: 'boolean' },
            maxParticipants: { type: 'integer', minimum: 2, maximum: 20 },
            whitelistEnabled: { type: 'boolean' },
            whitelist: { type: 'array', maxItems: 50, items: { type: 'string' } },
            scheduleMode: { type: 'string', enum: ['free', 'scheduled'] },
            scheduledStartAt: { type: 'string', format: 'date-time', nullable: true },
            scheduledEndAt: { type: 'string', format: 'date-time', nullable: true },
          },
        },
        ExtendRoomRequest: {
          type: 'object',
          additionalProperties: false,
          properties: {
            minutes: { type: 'integer', minimum: 5, maximum: 180, default: 30, example: 30 },
          },
        },
        CreateSubchannelRequest: {
          type: 'object',
          required: ['name'],
          additionalProperties: false,
          properties: {
            name: {
              type: 'string',
              minLength: 2,
              maxLength: 28,
              pattern: '^[a-z0-9-_]+$',
              example: 'apuntes-sprint0',
            },
          },
        },
        ChatMessage: {
          type: 'object',
          properties: {
            id: { type: 'string', example: 'msg-8172ab' },
            roomId: { type: 'string', example: 'crew-9a1b2c3d' },
            subchannel: { type: 'string', example: 'general' },
            senderUid: { type: 'string' },
            senderUsername: { type: 'string', example: 'ana_torres' },
            senderFullName: { type: 'string', example: 'Ana María Torres Gómez' },
            content: { type: 'string', example: 'Compartí el enlace del tablero en #general.' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
      },
    },
    paths: {
      '/api/health': {
        get: {
          tags: ['System (Sprint 0)'],
          summary: '[Sprint 0 · TS-00] Estado del servicio backend-api y configuración Firebase',
          responses: {
            '200': {
              description: 'Servicio saludable',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/HealthResponse' } },
              },
            },
          },
        },
      },
      '/api/ping': {
        get: {
          tags: ['System (Sprint 0)'],
          summary: '[Sprint 0 · TS-00] Verificación End-to-End (Frontend → API → Firestore → Frontend)',
          description:
            'Escribe y lee el documento `system_health/ping` en Firestore usando Firebase Admin SDK y retorna el dato renderizable por el frontend.',
          responses: {
            '200': {
              description: 'Dato leído exitosamente desde Firestore',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/PingResponse' } },
              },
            },
            '503': {
              description: 'Firebase Admin / Firestore sin configurar',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
              },
            },
          },
        },
      },
      '/api/auth/logout': {
        post: {
          tags: ['Auth (Sprint 1)'],
          summary: '[Sprint 1 · US-03] Cierra sesión revocando refresh tokens en Firebase Admin',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': {
              description: 'Sesión revocada en servidor',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      message: {
                        type: 'string',
                        example: 'Sesión cerrada y tokens revocados correctamente.',
                      },
                    },
                  },
                },
              },
            },
            '401': {
              description: 'Token ausente, expirado o revocado',
              content: {
                'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
              },
            },
          },
        },
      },
      '/api/users/check-username/{username}': {
        get: {
          tags: ['Users (Sprint 1)'],
          summary: '[Sprint 1 · US-01/02] Verifica disponibilidad y formato de un @usuario',
          parameters: [
            {
              name: 'username',
              in: 'path',
              required: true,
              schema: { type: 'string', pattern: '^[a-z0-9._]{3,30}$', example: 'ana_torres' },
            },
          ],
          responses: {
            '200': {
              description: 'Disponibilidad verificada',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      username: { type: 'string', example: 'ana_torres' },
                      available: { type: 'boolean', example: true },
                    },
                  },
                },
              },
            },
            '400': { description: 'Formato inválido o nombre reservado' },
            '429': { description: 'Límite de peticiones excedido (protección contra enumeración)' },
          },
        },
      },
      '/api/users/register': {
        post: {
          tags: ['Users (Sprint 1)'],
          summary: '[Sprint 1 · US-01] Persiste perfil en Firestore tras registro en Firebase Auth',
          description:
            'Ejecuta transacción atómica sobre `users/{uid}` y `usernames/{username}`. Valida magic bytes del avatar (JPG/PNG/WebP <= 500 KB).',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/RegisterProfileRequest' } },
            },
          },
          responses: {
            '201': {
              description: 'Perfil creado',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { user: { $ref: '#/components/schemas/UserProfile' } },
                  },
                },
              },
            },
            '400': { description: 'Error de validación (incluye magic bytes de avatar)' },
            '401': { description: 'No autenticado' },
            '409': { description: 'Perfil ya existente o username ocupado' },
          },
        },
      },
      '/api/users/google-onboarding': {
        post: {
          tags: ['Users (Sprint 1)'],
          summary: '[Sprint 1 · US-02] Completa registro con Google asignando @usuario único obligatorio',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/GoogleOnboardingRequest' },
              },
            },
          },
          responses: {
            '201': {
              description: 'Perfil Google creado con username único',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { user: { $ref: '#/components/schemas/UserProfile' } },
                  },
                },
              },
            },
            '400': { description: 'Datos inválidos' },
            '401': { description: 'No autenticado' },
            '409': { description: 'Username ocupado o perfil existente' },
          },
        },
      },
      '/api/users/me': {
        get: {
          tags: ['Users (Sprint 1)'],
          summary: '[Sprint 1 · US-03/04] Obtiene el perfil del usuario autenticado desde Firestore',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': {
              description: 'Perfil activo del usuario',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { user: { $ref: '#/components/schemas/UserProfile' } },
                  },
                },
              },
            },
            '401': { description: 'Token inválido o revocado' },
            '403': {
              description: 'Cuenta desactivada temporalmente (eliminado lógico restaurable en 30 días)',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/DeactivatedAccountResponse' },
                },
              },
            },
            '404': { description: 'Perfil no completado (`PROFILE_INCOMPLETE`, requiere onboarding US-02)' },
          },
        },
        patch: {
          tags: ['Users (Sprint 1)'],
          summary: '[Sprint 1 · US-04] Actualiza perfil propio (con cambio atómico de @usuario)',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/UpdateProfileRequest' } },
            },
          },
          responses: {
            '200': {
              description: 'Perfil actualizado',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { user: { $ref: '#/components/schemas/UserProfile' } },
                  },
                },
              },
            },
            '400': { description: 'Error de validación' },
            '401': { description: 'No autenticado' },
            '409': { description: 'Username ocupado' },
          },
        },
        delete: {
          tags: ['Users (Sprint 1)'],
          summary: '[Sprint 1 · US-05] Eliminado lógico de cuenta (retención 30 días + revocación de tokens)',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': {
              description: 'Cuenta desactivada temporalmente por 30 días antes de purga definitiva',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      message: { type: 'string' },
                      deletedAt: { type: 'string', format: 'date-time' },
                      purgeAt: { type: 'string', format: 'date-time' },
                    },
                  },
                },
              },
            },
            '401': { description: 'No autenticado' },
          },
        },
      },
      '/api/users/me/restore': {
        post: {
          tags: ['Users (Sprint 1)'],
          summary: '[Sprint 1 · US-05] Restaura una cuenta desactivada dentro del plazo de 30 días',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': {
              description: 'Cuenta restaurada',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      message: { type: 'string' },
                      user: { $ref: '#/components/schemas/UserProfile' },
                    },
                  },
                },
              },
            },
            '410': { description: 'Plazo de 30 días expirado' },
          },
        },
      },
      '/api/rooms': {
        get: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-06] Lista salas activas donde el usuario es anfitrión o participante',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': {
              description: 'Lista de salas activas',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      rooms: { type: 'array', items: { $ref: '#/components/schemas/StudyRoom' } },
                    },
                  },
                },
              },
            },
            '401': { description: 'No autenticado' },
          },
        },
        post: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-06] Crea una sala con lista blanca y horario libre o programado',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/CreateRoomRequest' } },
            },
          },
          responses: {
            '201': {
              description: 'Sala creada',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { room: { $ref: '#/components/schemas/StudyRoom' } },
                  },
                },
              },
            },
            '400': { description: 'Datos inválidos' },
            '401': { description: 'No autenticado' },
          },
        },
      },
      '/api/rooms/trash': {
        get: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-07] Lista salas en papelera (eliminado lógico) restaurables por 30 días',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': {
              description: 'Salas en papelera del anfitrión',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      rooms: { type: 'array', items: { $ref: '#/components/schemas/StudyRoom' } },
                      retentionDays: { type: 'integer', example: 30 },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/rooms/{roomId}': {
        get: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-06] Obtiene detalle de una sala de estudio',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': {
              description: 'Detalle de sala',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { room: { $ref: '#/components/schemas/StudyRoom' } },
                  },
                },
              },
            },
            '404': { description: 'Sala no encontrada' },
          },
        },
        patch: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-07] Edita nombre, lista blanca o horario en vivo (solo anfitrión)',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/UpdateRoomRequest' } },
            },
          },
          responses: {
            '200': {
              description: 'Sala actualizada',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { room: { $ref: '#/components/schemas/StudyRoom' } },
                  },
                },
              },
            },
            '403': { description: 'Solo anfitrión' },
            '404': { description: 'No encontrada' },
          },
        },
        delete: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-07] Eliminado lógico de sala con retención de 30 días (solo anfitrión)',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Sala movida a papelera por 30 días' },
            '403': { description: 'Solo anfitrión' },
          },
        },
      },
      '/api/rooms/{roomId}/restore': {
        post: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-07] Restaura una sala desde papelera dentro de los 30 días (solo anfitrión)',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Sala restaurada' },
            '403': { description: 'Solo anfitrión' },
            '410': { description: 'Plazo de 30 días expirado' },
          },
        },
      },
      '/api/rooms/{roomId}/end': {
        post: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 3] Finaliza la reunión activa para todos los participantes (solo anfitrión)',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Reunión finalizada' },
            '403': { description: 'Solo anfitrión' },
          },
        },
      },
      '/api/rooms/{roomId}/reopen': {
        post: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 3] Reabre una reunión finalizada (solo anfitrión)',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Reunión reabierta' },
            '403': { description: 'Solo anfitrión' },
          },
        },
      },
      '/api/rooms/{roomId}/extend': {
        post: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 3] Extiende la hora de finalización (+30 min sugerido, solo anfitrión)',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: false,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/ExtendRoomRequest' } },
            },
          },
          responses: {
            '200': { description: 'Reunión extendida' },
            '403': { description: 'Solo anfitrión' },
          },
        },
      },
      '/api/rooms/{roomId}/join': {
        post: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-08] Unirse a una sala por ID (valida lista blanca estricta)',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Unido a la sala' },
            '403': { description: 'No autorizado en la lista blanca (`FORBIDDEN_NOT_WHITELISTED`)' },
            '404': { description: 'No encontrada' },
          },
        },
      },
      '/api/rooms/{roomId}/subchannels': {
        post: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-10] Crea un #subcanal / rama dentro de una sala',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/CreateSubchannelRequest' },
              },
            },
          },
          responses: { '201': { description: 'Subcanal creado' } },
        },
      },
      '/api/rooms/{roomId}/subchannels/{subchannelId}': {
        delete: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2] Eliminado lógico de un #subcanal (30 días; #general protegido)',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'roomId', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'subchannelId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Subcanal movido a papelera' } },
        },
      },
      '/api/rooms/{roomId}/subchannels/{subchannelId}/restore': {
        post: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2] Restaura un #subcanal eliminado lógicamente dentro de los 30 días',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'roomId', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'subchannelId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Subcanal restaurado' } },
        },
      },
      '/api/rooms/{roomId}/messages': {
        get: {
          tags: ['Rooms (Sprints 2–3)'],
          summary: '[Sprint 2 · US-11] Recupera historial persistente de chat desde Firestore',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'roomId', in: 'path', required: true, schema: { type: 'string' } },
            {
              name: 'subchannel',
              in: 'query',
              required: false,
              schema: { type: 'string', example: 'general' },
              description: 'Filtra mensajes por #subcanal específico.',
            },
            {
              name: 'limit',
              in: 'query',
              required: false,
              schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
              description: 'Número máximo de mensajes recientes a retornar.',
            },
          ],
          responses: {
            '200': {
              description: 'Historial de mensajes',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      messages: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/ChatMessage' },
                      },
                    },
                  },
                },
              },
            },
            '403': { description: 'No perteneces a esta sala (`FORBIDDEN_NOT_PARTICIPANT`)' },
          },
        },
      },
    },
  };
}
