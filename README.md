# CREW — `backend-api` (Node.js + TypeScript + Express + Firebase Admin + Firestore + Swagger)

API REST principal de **CREW** (`750018C Proyecto Integrador I — Universidad del Valle`). Es la **única** puerta REST autorizada hacia Cloud Firestore y expone documentación interactiva **Swagger / OpenAPI 3.0.3** desde el Sprint 0.

---

## 1. Requisitos Previos

- **Node.js 20+** y **npm 10+** (o **Docker**).
- Proyecto en Firebase con **Authentication** y **Cloud Firestore** activos, más una **clave privada de cuenta de servicio (Firebase Admin SDK)**.

---

## 2. Variables de Entorno

Copia `.env.example` a `.env`:

```bash
cp .env.example .env
```

| Variable | Requerida | Ejemplo | Descripción |
|---|---|---|---|
| `NODE_ENV` | Sí | `development` / `production` | Entorno de ejecución. |
| `PORT` | Sí | `4000` | Puerto HTTP de la API. |
| `CORS_ALLOWED_ORIGINS` | Sí | `http://localhost:5173,https://crew.vercel.app` | Lista blanca de orígenes permitidos separados por coma. |
| `CORS_ALLOW_VERCEL_PREVIEWS` | No | `false` | Permite subdominios preview `*.vercel.app` si es `true`. |
| `PUBLIC_API_URL` | No | `https://crew-backend-api.onrender.com` | URL pública mostrada en el selector de servidores de Swagger UI. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Sí *(Opción A)* | `{"type":"service_account",...}` o Base64 | JSON completo de cuenta de servicio (recomendado en Render). |
| `FIREBASE_PROJECT_ID` | Sí *(Opción B)* | `crew-c3899` | Alternativa por variables separadas si no se usa JSON completo. |
| `FIREBASE_CLIENT_EMAIL` | Sí *(Opción B)* | `firebase-adminsdk-...@...iam.gserviceaccount.com` | Correo de la cuenta de servicio. |
| `FIREBASE_PRIVATE_KEY` | Sí *(Opción B)* | `"-----BEGIN PRIVATE KEY-----\n..."` | Clave privada PEM con saltos de línea `\n`. |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` | Ventana de rate limit global (15 min por defecto). |
| `RATE_LIMIT_MAX_REQUESTS` | No | `150` | Máximo de peticiones globales por IP y ventana. |
| `AUTH_RATE_LIMIT_MAX` | No | `30` | Límite estricto para rutas de autenticación y consulta de `@usuario`. |

---

## 3. Cómo Ejecutar el Servicio

### Modo desarrollo local
```bash
cd backend-api
npm install
npm run dev
```

### Modo producción compilado (Node.js)
```bash
cd backend-api
npm install
npm run build
npm start
```

### Modo contenedor Docker
```bash
cd backend-api
docker build -t crew-backend-api .
docker run -p 4000:4000 --env-file .env crew-backend-api
```

---

## 4. Documentación Swagger / OpenAPI (desde Sprint 0)

Con el servicio activo, la documentación interactiva está disponible en:
- **Swagger UI:** `http://localhost:4000/api/docs`
- **Especificación OpenAPI 3.0.3 (JSON):** `http://localhost:4000/api/docs.json`
- **Verificación de salud:** `http://localhost:4000/api/health`
- **Verificación E2E Sprint 0 (Firestore):** `http://localhost:4000/api/ping`

### Mapa de Endpoints por Sprint

| Sprint | Método y Ruta | Auth | Descripción |
|---|---|---|---|
| **Sprint 0 (`TS-00`)** | `GET /api/health` | Pública | Salud del servicio y estado de inicialización de Firebase Admin. |
| **Sprint 0 (`TS-00`)** | `GET /api/ping` | Pública | Prueba end-to-end contra Firestore (`system_health/ping`). |
| **Sprint 1 (`US-03`)** | `POST /api/auth/logout` | Bearer | Revoca `refreshTokens` del usuario en Firebase Admin. |
| **Sprint 1 (`US-01/02`)** | `GET /api/users/check-username/:username` | Pública (rate-limited) | Verifica formato y disponibilidad de `@usuario`. |
| **Sprint 1 (`US-01`)** | `POST /api/users/register` | Bearer | Crea perfil en transacción atómica (`users` + `usernames`) y valida magic bytes del avatar. |
| **Sprint 1 (`US-02`)** | `POST /api/users/google-onboarding` | Bearer | Asigna `@usuario` único obligatorio tras Google Sign-In. |
| **Sprint 1 (`US-03/04`)** | `GET /api/users/me` / `PATCH /api/users/me` | Bearer | Consulta y actualiza perfil propio (informa `403 ACCOUNT_DEACTIVATED` si está en ventana de 30 días). |
| **Sprint 1 (`US-05`)** | `DELETE /api/users/me` / `POST /api/users/me/restore` | Bearer | Eliminado lógico con ventana de recuperación de 30 días antes de purga física. |
| **Sprint 2 (`US-06/07`)** | `GET/POST /api/rooms`, `GET/PATCH/DELETE /api/rooms/:roomId` | Bearer | CRUD de salas con lista blanca, horario libre/programado y papelera 30d (edición/borrado solo anfitrión). |
| **Sprint 2 (`US-07`)** | `GET /api/rooms/trash`, `POST /api/rooms/:roomId/restore` | Bearer | Consulta y restauración de salas en papelera (30 días). |
| **Sprint 2 (`US-08`)** | `POST /api/rooms/:roomId/join` | Bearer | Ingreso por código validando lista blanca estricta (`403 FORBIDDEN_NOT_WHITELISTED`). |
| **Sprint 2 (`US-10/11`)** | `POST/DELETE /api/rooms/:roomId/subchannels...`, `GET /api/rooms/:roomId/messages` | Bearer | Gestión de `#subcanales` (con papelera 30d) e historial persistente de chat (solo participantes). |
| **Sprint 3** | `POST /api/rooms/:roomId/end`, `/reopen`, `/extend` | Bearer (Anfitrión) | Cierre en vivo de reunión, reapertura y extensión de tiempo (+30 min sugerido). |

---

## 5. Seguridad y Purga Automática

- **Zero Trust:** `verifyIdToken(token, true)` verifica firma y revocación en cada ruta protegida.
- **Zod `.strict()`:** bloquea *mass assignment* (`uid`, `role`, etc.).
- **Avatares seguros:** `avatar.validator.ts` verifica bytes mágicos reales (`JPG`, `PNG`, `WebP`, <= 500 KB) bloqueando `SVG`/`HTML`.
- **Purga automática:** cada 6 horas (`index.ts`) se eliminan físicamente los registros cuyo `purgeAt` (30 días tras eliminado lógico) ya expiró.

---

## 6. Pruebas y Build

```bash
# Suite de seguridad e integración (Vitest + Supertest)
npm test

# Compilación TypeScript (genera dist/)
npm run build
```

---

## 7. Despliegue en Render (Docker)

Definido en [../render.yaml](../render.yaml) (`crew-backend-api`, `runtime: docker`, `dockerfilePath: ./backend-api/Dockerfile`, `healthCheckPath: /api/health`).
Configura en Render las variables `FIREBASE_SERVICE_ACCOUNT_JSON`, `CORS_ALLOWED_ORIGINS` (URL exacta de Vercel) y `PUBLIC_API_URL` (URL pública de Render).
