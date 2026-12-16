"use strict";
/**
 * Strict avatar validation preventing XSS (SVG/HTML), spoofed MIME types, and oversized payloads.
 * Allows:
 *  1) Base64 data URLs with verified JPG, PNG, or WebP binary magic bytes (<= 500 KB decoded for Firestore safety).
 *  2) Trusted HTTPS Google profile picture URLs (for US-02 Google Sign-In).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateAvatarPayload = validateAvatarPayload;
const ALLOWED_DATA_URL_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
const MAX_AVATAR_BYTES = 500 * 1024; // 500 KB decoded (safely below Firestore 1 MiB document cap)
const TRUSTED_AVATAR_HOSTS = new Set([
    'lh3.googleusercontent.com',
    'lh4.googleusercontent.com',
    'lh5.googleusercontent.com',
    'lh6.googleusercontent.com',
]);
function hasValidMagicBytes(mime, buf) {
    if (buf.length < 12)
        return false;
    if (mime === 'image/jpeg' || mime === 'image/jpg') {
        return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mime === 'image/png') {
        return (buf[0] === 0x89 &&
            buf[1] === 0x50 &&
            buf[2] === 0x4e &&
            buf[3] === 0x47 &&
            buf[4] === 0x0d &&
            buf[5] === 0x0a &&
            buf[6] === 0x1a &&
            buf[7] === 0x0a);
    }
    if (mime === 'image/webp') {
        return (buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buf.subarray(8, 12).toString('ascii') === 'WEBP');
    }
    return false;
}
function validateAvatarPayload(value) {
    const trimmed = value.trim();
    if (!trimmed) {
        return { valid: false, error: 'Selecciona una imagen para crear tu identidad en CREW.' };
    }
    // Allow verified Google OAuth avatar URLs over HTTPS
    if (trimmed.startsWith('https://')) {
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol === 'https:' && TRUSTED_AVATAR_HOSTS.has(parsed.hostname)) {
                return { valid: true };
            }
            return {
                valid: false,
                error: 'Solo se permiten imágenes JPG, PNG, WebP o avatares verificados de Google.',
            };
        }
        catch {
            return { valid: false, error: 'URL de avatar inválida.' };
        }
    }
    const match = trimmed.match(ALLOWED_DATA_URL_REGEX);
    if (!match) {
        return {
            valid: false,
            error: 'Formato no permitido. Usa únicamente imágenes JPG, PNG o WebP.',
        };
    }
    const mime = match[1];
    const base64Body = match[2];
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0) {
        return { valid: false, error: 'La imagen seleccionada está vacía o dañada.' };
    }
    if (buffer.length > MAX_AVATAR_BYTES) {
        return {
            valid: false,
            error: 'La imagen supera el límite máximo permitido (500 KB tras compresión).',
        };
    }
    if (!hasValidMagicBytes(mime, buffer)) {
        return {
            valid: false,
            error: 'El archivo no coincide con una imagen válida JPG, PNG o WebP.',
        };
    }
    return { valid: true };
}
//# sourceMappingURL=avatar.validator.js.map