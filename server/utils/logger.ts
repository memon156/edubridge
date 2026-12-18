import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

const SENSITIVE_KEY_PATTERN =
  /^(password|passcode|currentPassword|newPassword|recoveryPin|recoveryHash|passwordHash|adminHash|token|secret|apiKey|geminiApiKey|authorization|cookie|set-cookie|pdfBase64|imageBase64|x-api-key)$/i;

const SECRET_VALUE_PATTERNS = [
  /AIza[0-9A-Za-z_-]{20,}/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
];

export function redactSecretsInString(input: string): string {
  let out = input;
  for (const pattern of SECRET_VALUE_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out;
}

export function sanitizeLogMeta(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    const clean = redactSecretsInString(value);
    return clean.length > 400 ? `${clean.slice(0, 400)}…` : clean;
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogMeta(item, depth + 1));
  }
  if (typeof value === 'object') {
    const cleanObj: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        cleanObj[key] = '[REDACTED]';
      } else {
        cleanObj[key] = sanitizeLogMeta(val, depth + 1);
      }
    }
    return cleanObj;
  }
  return String(value);
}

type LogLevel = 'info' | 'warn' | 'error';

function emitLog(level: LogLevel, event: string, meta?: Record<string, unknown>): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(meta ? (sanitizeLogMeta(meta) as Record<string, unknown>) : {}),
  };
  const serialized = JSON.stringify(payload);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

export const logger = {
  info: (event: string, meta?: Record<string, unknown>) => emitLog('info', event, meta),
  warn: (event: string, meta?: Record<string, unknown>) => emitLog('warn', event, meta),
  error: (event: string, meta?: Record<string, unknown>) => emitLog('error', event, meta),
};

export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const requestId = crypto.randomUUID().slice(0, 8);
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const path = req.originalUrl ? req.originalUrl.split('?')[0] : req.path;
    if (!path.startsWith('/api')) return;

    const durationMs = Date.now() - start;
    const statusCode = res.statusCode;
    const level: LogLevel = statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info';

    emitLog(level, 'http_request', {
      requestId,
      method: req.method,
      path,
      statusCode,
      durationMs,
      ip: req.ip || req.socket.remoteAddress || 'unknown',
    });
  });

  next();
}
