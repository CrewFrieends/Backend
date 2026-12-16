import type { NextFunction, Request, Response } from 'express';
import type { ZodSchema } from 'zod';
import { ApiError } from '../services/firestore.store';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const flattened = parsed.error.flatten();
      const details: Record<string, string[]> = {};
      for (const [key, messages] of Object.entries(flattened.fieldErrors)) {
        if (Array.isArray(messages) && messages.length > 0) {
          details[key] = messages.map(String);
        }
      }
      const firstMessage =
        flattened.formErrors[0] ||
        Object.values(details)[0]?.[0] ||
        'Los datos enviados no cumplen con las validaciones requeridas.';

      return next(new ApiError(400, firstMessage, 'VALIDATION_ERROR', details));
    }

    req.body = parsed.data;
    next();
  };
}

export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      const flattened = parsed.error.flatten();
      const allMessages = Object.values(flattened.fieldErrors).flatMap((v) =>
        Array.isArray(v) ? v.map(String) : []
      );
      const firstMessage = allMessages[0] || 'Parámetros de ruta inválidos.';
      return next(new ApiError(400, firstMessage, 'INVALID_PARAMS'));
    }

    req.params = parsed.data as Record<string, string>;
    next();
  };
}
