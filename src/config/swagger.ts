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
      version: '1.4.0',
      description:
        'API REST oficial de **CREW** (`750018C Proyecto Integrador I - 2026-I`, Universidad del Valle).\n\n' +
        '### Regla de Arquitectura y Seguridad\n' +
        '- El frontend **NUNCA** accede directamente a Firestore (`firestore.rules` bloquea todo acceso directo).\n' +
        '- Toda ruta privada exige `Authorization: Bearer <Firebase ID Token>` verificado en servidor mediante `admin.auth().verifyIdToken(token, true)` (incluyendo chequeo de revocación).\n' +
        '- Validación estricta de entrada con **Zod `.strict()`**, verificación binaria de **magic bytes** en avatares y transacciones atómicas en Firestore para unicidad de `@usuario` y correo.\n\n' +
        '### Correspondencia exacta por Sprint, Tareas (T1–T3) e Historias (TS / US)\n' +
        '- **Sprint 0 — Base Técnica End-to-End (`TS-00`):** `GET /api/health`, `GET /api/ping` (Frontend → API → Firestore → Frontend) y Swagger (`/api/docs`).\n' +
        '- **Sprint 1 — Identidad y Autenticación (`T1`: `TS-01`, `US-01`, `US-02`, `US-03`):** `GET /api/users/check-username/{username}`, `POST /api/users/register`, `POST /api/users/google-onboarding`, `GET /api/users/me` y `POST /api/auth/logout`.\n' +
        '- **Sprint 2 — Perfil Avanzado y Gestión Base de Salas (`T1 y T2`: `US-04`, `US-05`, `TS-02`, `US-06`):** `GET /api/users/me`, `PATCH /api/users/me`, `DELETE /api/users/me`, `POST /api/users/me/restore`, `POST /api/rooms`, `GET /api/rooms` y `GET /api/rooms/{roomId}`.\n' +
        '- **Sprint 3 — Salas Colaborativas y Mensajería (`T2`: `US-07`, `US-08`, `US-10`, `US-11`):** `PATCH /api/rooms/{roomId}`, `DELETE /api/rooms/{roomId}`, `GET /api/rooms/trash`, `POST /api/rooms/{roomId}/restore`, `POST /api/rooms/{roomId}/end`, `POST /api/rooms/{roomId}/reopen`, `POST /api/rooms/{roomId}/extend`, `POST /api/rooms/{roomId}/join`, subcanales `#rama` y `GET /api/rooms/{roomId}/messages`.\n' +
        '- **Sprint 4 — Infraestructura WebRTC, Video y Control de Medios (`T3`: `TS-03`, `US-09`, `US-12`, `US-13`):** `GET /api/webrtc/config` y `GET /api/rooms/{roomId}/rtc-session` (junto al servidor de señalización Socket.IO + ExpressTURN en `backend-realtime`).',
    },
    servers,
    tags: [
      {
        name: 'Sprint 0 — Base Técnica End-to-End (TS-00)',
        description:
          'TS-00: Salud del servicio API y prueba end-to-end contra Firestore (Frontend → API → Firestore → Frontend).',
      },
      {
        name: 'Sprint 1 — Identidad y Autenticación (T1)',
        description:
          'TS-01, US-01 (Registro Manual), US-02 (Registro con Google + Username Obligatorio) y US-03 (Inicio/Cierre de Sesión).',
      },
      {
        name: 'Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)',
        description:
          'US-04 (Ver y Editar Perfil), US-05 (Eliminar Cuenta), TS-02 (Modelado de Salas/Chat) y US-06 (Crear y Visualizar Salas Propias).',
      },
      {
        name: 'Sprint 3 — Salas Colaborativas y Mensajería (T2)',
        description:
          'US-07 (Editar y Eliminar Salas — solo anfitriones), US-08 (Unirse a una Sala), US-10 (Mensajería Instantánea y #subcanales) y US-11 (Historial de Chat en Firestore).',
      },
      {
        name: 'Sprint 4 — Infraestructura WebRTC, Video y Control de Medios (T3)',
        description:
          'TS-03 (Signaling Server WebRTC), US-09 (Entorno y Grid de Sala), US-12 (Transmisión de Audio y Video) y US-13 (Control de Estados AV).',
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
          description: 'Respuesta E2E del Sprint 0 (TS-00) leída desde la colección Firestore `system/ping`.',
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
            description: { type: 'string', maxLength: 300, example: 'Revisión de entregables Sprint 2' },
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
              example: 'apuntes-sprint3',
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
        WebRtcConfigResponse: {
          type: 'object',
          properties: {
            iceServers: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  urls: {
                    oneOf: [
                      { type: 'string' },
                      { type: 'array', items: { type: 'string' } },
                    ],
                  },
                },
              },
            },
            signalingProtocol: { type: 'string', example: 'Socket.IO + WebRTC (Perfect Negotiation / ICE Restart)' },
            turnRelayProvider: { type: 'string' },
            events: {
              type: 'object',
              properties: {
                presenceAndGrid: { type: 'array', items: { type: 'string' } },
                webrtcSignaling: { type: 'array', items: { type: 'string' } },
                mediaControls: { type: 'array', items: { type: 'string' } },
              },
            },
            stories: {
              type: 'array',
              items: { type: 'string' },
              example: ['TS-03', 'US-09', 'US-12', 'US-13'],
            },
          },
        },
        RoomRtcSessionResponse: {
          type: 'object',
          properties: {
            roomId: { type: 'string', example: 'crew-9a1b2c3d' },
            roomName: { type: 'string', example: 'Cálculo Multivariable — Parcial 2' },
            hostUid: { type: 'string' },
            meetingStatus: { type: 'string', enum: ['active', 'ended'] },
            maxParticipants: { type: 'integer', example: 12 },
            memberCount: { type: 'integer', example: 2 },
            iceServers: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  urls: { type: 'array', items: { type: 'string' } },
                },
              },
            },
            mediaControls: {
              type: 'object',
              properties: {
                micToggleEvent: { type: 'string', example: 'media:toggle' },
                camToggleEvent: { type: 'string', example: 'media:toggle' },
                stateSyncEvent: { type: 'string', example: 'media:state-updated' },
                webrtcSignalEvent: { type: 'string', example: 'webrtc:signal' },
              },
            },
          },
        },
      },
    },
    paths: {
      // ==================== SPRINT 0 (TS-00) ====================
      '/api/health': {
        get: {
          tags: ['Sprint 0 — Base Técnica End-to-End (TS-00)'],
          summary: '[TS-00] Estado del servicio backend-api y configuración Firebase Admin',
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
          tags: ['Sprint 0 — Base Técnica End-to-End (TS-00)'],
          summary: '[TS-00] Base Técnica End-to-End (Frontend → API → Firestore → Frontend)',
          description:
            'Escribe y lee el documento `system/ping` en Firestore usando Firebase Admin SDK y retorna el dato renderizable por el frontend.',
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

      // ==================== SPRINT 1 (TS-01, US-01, US-02, US-03) ====================
      '/api/users/check-username/{username}': {
        get: {
          tags: ['Sprint 1 — Identidad y Autenticación (T1)'],
          summary: '[US-01 · US-02] Verifica disponibilidad y unicidad de @usuario en el servidor',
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
          tags: ['Sprint 1 — Identidad y Autenticación (T1)'],
          summary: '[TS-01 · US-01] Registro Manual de Usuario — persiste perfil en Firestore',
          description:
            'Ejecuta transacción atómica sobre `users/{uid}` y `usernames/{username}` tras la creación en Firebase Auth. Valida magic bytes del avatar (JPG/PNG/WebP <= 500 KB).',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/RegisterProfileRequest' } },
            },
          },
          responses: {
            '201': {
              description: 'Perfil creado en Firestore',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { user: { $ref: '#/components/schemas/UserProfile' } },
                  },
                },
              },
            },
            '400': { description: 'Error de validación (campos inválidos o magic bytes de avatar)' },
            '401': { description: 'No autenticado (sin token Bearer válido)' },
            '409': { description: 'Perfil ya existente o username ocupado (`USERNAME_TAKEN`)' },
          },
        },
      },
      '/api/users/google-onboarding': {
        post: {
          tags: ['Sprint 1 — Identidad y Autenticación (T1)'],
          summary: '[TS-01 · US-02] Registro con Google — completa perfil con @usuario único obligatorio',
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
              description: 'Perfil Google creado en Firestore con username único',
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
      '/api/auth/logout': {
        post: {
          tags: ['Sprint 1 — Identidad y Autenticación (T1)'],
          summary: '[US-03] Cierre de Sesión — revoca refresh tokens activos en Firebase Admin',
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

      // ==================== SPRINT 1 (US-03) & SPRINT 2 (US-04, US-05) ====================
      '/api/users/me': {
        get: {
          tags: [
            'Sprint 1 — Identidad y Autenticación (T1)',
            'Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)',
          ],
          summary: '[US-03 · US-04] Verifica sesión tras Login y obtiene el perfil propio desde Firestore',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': {
              description: 'Perfil activo del usuario autenticado',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { user: { $ref: '#/components/schemas/UserProfile' } },
                  },
                },
              },
            },
            '401': { description: 'Token ausente, inválido o revocado' },
            '403': {
              description: 'Cuenta desactivada temporalmente (eliminado lógico restaurable en 30 días)',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/DeactivatedAccountResponse' },
                },
              },
            },
            '404': { description: 'Perfil incompleto (`PROFILE_INCOMPLETE`, exige onboarding US-02)' },
          },
        },
        patch: {
          tags: ['Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)'],
          summary: '[US-04] Editar Perfil de Usuario (nombres, apellidos, @usuario único, correo único y avatar)',
          description:
            'Actualiza datos personales en Firestore (y correo en Firebase Auth). Bloquea colisiones con `409 USERNAME_TAKEN` o `409 EMAIL_TAKEN`.',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/UpdateProfileRequest' } },
            },
          },
          responses: {
            '200': {
              description: 'Perfil actualizado correctamente',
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
            '409': { description: 'Colisión de username (`USERNAME_TAKEN`) o correo (`EMAIL_TAKEN`)' },
          },
        },
        delete: {
          tags: ['Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)'],
          summary: '[US-05] Eliminar Cuenta de Usuario (eliminado lógico 30 días + revocación de tokens)',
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
          tags: ['Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)'],
          summary: '[US-05] Restaurar cuenta desactivada dentro de la ventana de 30 días',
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

      // ==================== SPRINT 2 (TS-02, US-06) ====================
      '/api/rooms': {
        get: {
          tags: ['Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)'],
          summary: '[TS-02 · US-06] Visualizar Salas Propias — lista salas activas del usuario en su panel',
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
          tags: ['Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)'],
          summary: '[TS-02 · US-06] Crear Sala de Estudio Propia (genera ID único, lista blanca y horario)',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': { schema: { $ref: '#/components/schemas/CreateRoomRequest' } },
            },
          },
          responses: {
            '201': {
              description: 'Sala creada con ID único en Firestore',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { room: { $ref: '#/components/schemas/StudyRoom' } },
                  },
                },
              },
            },
            '400': { description: 'Nombre inválido o datos incorrectos' },
            '401': { description: 'No autenticado' },
          },
        },
      },

      // ==================== SPRINT 2 (US-06) & SPRINT 3 (US-07, US-08) ====================
      '/api/rooms/{roomId}': {
        get: {
          tags: ['Sprint 2 — Perfil Avanzado y Gestión Base de Salas (T1 y T2)'],
          summary: '[TS-02 · US-06] Obtiene detalle y configuración de una sala por ID',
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
            '401': { description: 'No autenticado' },
            '404': { description: 'Sala no encontrada' },
          },
        },
        patch: {
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-07] Editar Sala (nombre, descripción, lista blanca o horario — solo anfitrión)',
          description:
            'Si un usuario que no es el creador intenta editar la sala directamente por la API, responde `403 FORBIDDEN_NOT_HOST`.',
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
              description: 'Sala actualizada en Firestore',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { room: { $ref: '#/components/schemas/StudyRoom' } },
                  },
                },
              },
            },
            '403': { description: 'Prohibido: solo el anfitrión creador puede editar la sala (`403`)' },
            '404': { description: 'Sala no encontrada' },
          },
        },
        delete: {
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-07] Eliminar Sala (eliminado lógico 30 días — solo anfitrión)',
          description:
            'Responde `403 FORBIDDEN_NOT_HOST` si un invitado intenta eliminar la sala por API.',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: 'Sala movida a papelera por 30 días' },
            '403': { description: 'Prohibido: solo el anfitrión creador puede eliminar la sala (`403`)' },
            '404': { description: 'Sala no encontrada' },
          },
        },
      },
      '/api/rooms/trash': {
        get: {
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-07] Lista salas eliminadas lógicamente en papelera (restaurables por 30 días)',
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
            '401': { description: 'No autenticado' },
          },
        },
      },
      '/api/rooms/{roomId}/restore': {
        post: {
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-07] Restaura una sala desde la papelera dentro de los 30 días (solo anfitrión)',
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
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-07] Finaliza la reunión activa para todos los participantes (solo anfitrión)',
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
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-07] Reabre una reunión finalizada (solo anfitrión)',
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
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-07] Extiende la hora de finalización de la reunión (+30 min — solo anfitrión)',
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
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-08] Unirse a una Sala como invitado por ID (valida existencia y lista blanca)',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': {
              description: 'Unido a la sala correctamente',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: { room: { $ref: '#/components/schemas/StudyRoom' } },
                  },
                },
              },
            },
            '401': { description: 'No autenticado' },
            '403': { description: 'No autorizado en la lista blanca (`FORBIDDEN_NOT_WHITELISTED`)' },
            '404': { description: 'Sala no encontrada (`ROOM_NOT_FOUND`)' },
          },
        },
      },
      '/api/rooms/{roomId}/subchannels': {
        post: {
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-10] Crea un #subcanal / rama de mensajería dentro de la sala',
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
          responses: {
            '201': { description: 'Subcanal creado' },
            '403': { description: 'No perteneces a la sala' },
            '409': { description: 'Subcanal ya existe' },
          },
        },
      },
      '/api/rooms/{roomId}/subchannels/{subchannelId}': {
        delete: {
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-10] Eliminado lógico de un #subcanal (30 días; #general protegido)',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'roomId', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'subchannelId', in: 'path', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Subcanal movido a papelera' },
            '403': { description: 'Sin permiso para eliminar este subcanal' },
          },
        },
      },
      '/api/rooms/{roomId}/subchannels/{subchannelId}/restore': {
        post: {
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-10] Restaura un #subcanal eliminado lógicamente dentro de los 30 días',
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
          tags: ['Sprint 3 — Salas Colaborativas y Mensajería (T2)'],
          summary: '[US-11] Historial de Chat — recupera mensajes ordenados cronológicamente desde Firestore',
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
              description: 'Número máximo de mensajes recientes a retornar (paginación de historial extenso).',
            },
          ],
          responses: {
            '200': {
              description: 'Historial de mensajes ordenado cronológicamente',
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
            '401': { description: 'No autenticado' },
            '403': { description: 'No perteneces a esta sala (`FORBIDDEN_NOT_PARTICIPANT`)' },
          },
        },
      },

      // ==================== SPRINT 4 (TS-03, US-09, US-12, US-13) ====================
      '/api/webrtc/config': {
        get: {
          tags: ['Sprint 4 — Infraestructura WebRTC, Video y Control de Medios (T3)'],
          summary: '[TS-03 · US-12] Configuración base WebRTC (STUN/TURN ExpressTURN y contrato de eventos)',
          description:
            'Retorna la configuración de servidores STUN base y el contrato de eventos Socket.IO de señalización WebRTC (`webrtc:signal`), presencia/grid (`room:join`, `room:user-joined`, `room:user-left`) y control AV (`media:toggle`, `media:state-updated`). Las credenciales TURN efímeras se entregan autenticadas en `backend-realtime` (`GET /api/ice-servers` y ack de `room:join`).',
          security: [{ BearerAuth: [] }],
          responses: {
            '200': {
              description: 'Configuración WebRTC y eventos de señalización',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/WebRtcConfigResponse' },
                },
              },
            },
            '401': { description: 'No autenticado' },
          },
        },
      },
      '/api/rooms/{roomId}/rtc-session': {
        get: {
          tags: ['Sprint 4 — Infraestructura WebRTC, Video y Control de Medios (T3)'],
          summary: '[TS-03 · US-09 · US-12 · US-13] Valida acceso y entrega metadatos de sesión AV/WebRTC de la sala',
          description:
            'Verifica que el usuario pertenezca a la sala y devuelve metadatos para el grid de participantes (`US-09`), parámetros ICE/STUN para transmisión P2P (`US-12`) y eventos de sincronización de micrófono/cámara (`US-13`).',
          security: [{ BearerAuth: [] }],
          parameters: [{ name: 'roomId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': {
              description: 'Metadatos de sesión WebRTC autorizados para el participante',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/RoomRtcSessionResponse' },
                },
              },
            },
            '401': { description: 'No autenticado' },
            '403': { description: 'No perteneces a esta sala (`FORBIDDEN_NOT_PARTICIPANT`)' },
            '404': { description: 'Sala no encontrada (`ROOM_NOT_FOUND`)' },
          },
        },
      },
    },
  };
}
