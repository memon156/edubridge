import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import helmet from 'helmet';
import { ALLOWED_ORIGINS, IS_PRODUCTION } from '../config/env';

export function createHelmetMiddleware() {
  if (!IS_PRODUCTION) {
    return helmet({
      // Relaxed only in development so Vite inline HMR scripts and AI Studio preview iframes load smoothly.
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      xFrameOptions: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    });
  }

  return helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-origin' },
    xFrameOptions: { action: 'sameorigin' },
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        objectSrc: ["'self'", 'blob:'],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://apis.google.com',
          'https://www.gstatic.com',
          'https://www.googletagmanager.com',
        ],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://*.googleusercontent.com',
          'https://www.gstatic.com',
          'https://firebasestorage.googleapis.com',
        ],
        workerSrc: ["'self'", 'blob:'],
        childSrc: ["'self'", 'blob:'],
        frameSrc: [
          "'self'",
          'blob:',
          'https://*.firebaseapp.com',
          'https://accounts.google.com',
          'https://apis.google.com',
        ],
        connectSrc: [
          "'self'",
          'blob:',
          'data:',
          'https://*.googleapis.com',
          'https://*.firebaseio.com',
          'wss://*.firebaseio.com',
          'https://*.firebaseapp.com',
          'https://firestore.googleapis.com',
          'https://identitytoolkit.googleapis.com',
          'https://securetoken.googleapis.com',
          'https://firebaseinstallations.googleapis.com',
          'https://www.googleapis.com',
        ],
      },
    },
  });
}

function getRequestHost(req: Pick<Request, 'headers'>): string {
  return String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
}

export function isAllowedCorsOrigin(origin: string | undefined, req: Pick<Request, 'headers'>): boolean {
  if (!origin) return true; // Same-origin navigation or server-to-server requests without Origin header
  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  if (ALLOWED_ORIGINS.includes(normalizedOrigin)) {
    return true;
  }
  try {
    const parsedHost = new URL(normalizedOrigin).host.toLowerCase();
    const requestHost = getRequestHost(req);
    if (requestHost && parsedHost === requestHost) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function createCorsMiddleware() {
  return cors((req, callback) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (isAllowedCorsOrigin(origin, req)) {
      callback(null, {
        origin: origin ? true : false,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Upload-Id', 'X-Chunk-Index', 'X-File-Name', 'Range'],
        exposedHeaders: ['Accept-Ranges', 'Content-Range', 'Content-Length', 'X-Request-Id'],
      });
    } else {
      const corsError = new Error('Origin not allowed by CORS policy.') as Error & { status?: number; code?: string };
      corsError.status = 403;
      corsError.code = 'CORS_NOT_ALLOWED';
      callback(corsError);
    }
  });
}

export const defaultJsonParser = express.json({ limit: '512kb' });
export const largeJsonParser = express.json({ limit: '16mb' });

const LARGE_JSON_PATHS = new Set(['/api/ai/tutor', '/api/papers/upload', '/api/admin/textbooks']);

export function adaptiveJsonParser(req: Request, res: Response, next: NextFunction): void {
  if (LARGE_JSON_PATHS.has(req.path)) {
    largeJsonParser(req, res, next);
    return;
  }
  defaultJsonParser(req, res, next);
}
