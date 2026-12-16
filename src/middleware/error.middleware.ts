import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { ApiError } from '../services/firestore.store';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `La ruta ${req.method} ${req.originalUrl} no existe en la API de CREW.`,
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  // Handle malformed JSON bodies safely
  if (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'El cuerpo JSON de la solicitud está malformado.',
      },
    });
    return;
  }

  // Handle oversized request bodies
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'El tamaño de la solicitud supera el límite permitido.',
      },
    });
    return;
  }

  if (env.NODE_ENV !== 'test') {
    console.error('[backend-api error]', err);
  }

  // Never leak stack traces or internal infrastructure details in production
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Error interno en el servidor. Intenta de nuevo más tarde.',
    },
  });
}
