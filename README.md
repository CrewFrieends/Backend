# CREW — `backend-api` (Node.js + TypeScript + Firebase Admin + Firestore + Swagger)

API principal de CREW siguiendo la arquitectura del curso **750018C Proyecto Integrador I**.

## Seguridad implementada
- Verificación obligatoria de **Firebase ID Token** (`verifyIdToken(token, true)` con chequeo de revocación) en cada ruta privada.
- **Revocación en servidor** al cerrar sesión (`POST /api/auth/logout` → `revokeRefreshTokens`).
- **Transacciones atómicas en Firestore** para garantizar unicidad de `username` sin condiciones de carrera.
- **Validación estricta con Zod** (`.strict()` contra mass-assignment) y verificación de **magic bytes** en imágenes de avatar (`JPG`, `PNG`, `WebP`, bloqueando `SVG/XSS`).
- **Autorización por propietario**: perfil propio vía `uid` del token verificado; edición/eliminación de salas restringida al anfitrión (`403`).
- `helmet`, política CORS con lista blanca y `express-rate-limit` diferenciado para rutas de autenticación.

## Ejecución local
```bash
npm install
cp .env.example .env
# Configura FIREBASE_SERVICE_ACCOUNT_JSON (o FIREBASE_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY)
npm run dev
```

- Salud del servicio: `http://localhost:4000/api/health`
- Prueba end-to-end Sprint 0 (Firestore): `http://localhost:4000/api/ping`
- Documentación Swagger UI: `http://localhost:4000/api/docs`

## Pruebas y build
```bash
npm test
npm run build
```
