"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const env_1 = require("./config/env");
const firebase_1 = require("./config/firebase");
const app_1 = require("./app");
(0, firebase_1.initFirebaseAdmin)();
const app = (0, app_1.createApp)();
const server = app.listen(env_1.env.PORT, '0.0.0.0', () => {
    console.log(`[crew-backend-api] Listening on http://0.0.0.0:${env_1.env.PORT}`);
    console.log(`[crew-backend-api] Swagger UI available at http://localhost:${env_1.env.PORT}/api/docs`);
});
function shutdown(signal) {
    console.log(`[crew-backend-api] Received ${signal}, closing gracefully...`);
    server.close(() => process.exit(0));
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
//# sourceMappingURL=index.js.map