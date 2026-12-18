import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import express from 'express';
import helmet from 'helmet';
import { ALLOWED_ORIGINS } from '../config/env';

export function createHelmetMiddleware() {
  return helmet({
    // Disabled CSP / X-Frame-Options so Vite dev assets, PDF.js blob workers, and AI Studio preview iframes load cleanly.
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    xFrameOptions: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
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
