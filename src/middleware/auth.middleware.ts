import type { NextFunction, Request, Response } from 'express';
import { ApiError, type AuthService, type VerifiedAuthUser } from '../services/firestore.store';

declare global {
  namespace Express {
    interface Request {
      authUser?: VerifiedAuthUser;
    }
  }
}

export function createAuthMiddleware(authService: AuthService) {
  return async function verifyFirebaseToken(
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        throw new ApiError(
          401,
          'Se requiere un token Bearer de Firebase Authentication.',
          'MISSING_AUTH_TOKEN'
        );
      }

      const token = header.slice('Bearer '.length).trim();
      if (!token || token.length < 20) {
        throw new ApiError(401, 'Token de autenticación malformado.', 'MALFORMED_AUTH_TOKEN');
      }

      req.authUser = await authService.verifyIdToken(token);
      next();
    } catch (err) {
      next(err);
    }
  };
}
