import type { NextFunction, Response } from 'express';
import { readStore } from '../services/store';
import { clampInt } from '../utils/validation';
import { type AuthRequest, extractUserKeyForRateLimit } from './auth';

interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number | (() => number);
  errorMessage: string;
}

export function createRateLimiter(opts: RateLimiterOptions) {
  const ipBuckets = new Map<string, number[]>();
  const userBuckets = new Map<string, number[]>();

  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const limit = typeof opts.maxRequests === 'function' ? opts.maxRequests() : opts.maxRequests;
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const userKey = extractUserKeyForRateLimit(req);

    const ipTimestamps = (ipBuckets.get(ip) || []).filter((t) => now - t < opts.windowMs);
    if (ipTimestamps.length >= limit) {
      res.setHeader('Retry-After', String(Math.ceil(opts.windowMs / 1000)));
      res.status(429).json({ error: opts.errorMessage });
      return;
    }

    if (userKey) {
      const userTimestamps = (userBuckets.get(userKey) || []).filter((t) => now - t < opts.windowMs);
      if (userTimestamps.length >= limit) {
        res.setHeader('Retry-After', String(Math.ceil(opts.windowMs / 1000)));
        res.status(429).json({ error: opts.errorMessage });
        return;
      }
      userTimestamps.push(now);
      userBuckets.set(userKey, userTimestamps);
    }

    ipTimestamps.push(now);
    ipBuckets.set(ip, ipTimestamps);
    next();
  };
}

export const rateLimitAuth = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  errorMessage: 'Too many authentication attempts. Please wait a minute.',
});

export const rateLimitAi = createRateLimiter({
  windowMs: 60_000,
  maxRequests: () => {
    try {
      const store = readStore();
      return clampInt(store.adminSettings?.maxAiRequestsPerMinute, 5, 200, 25);
    } catch {
      return 25;
    }
  },
  errorMessage: 'Too many AI requests. Please wait a minute and try again.',
});

export const rateLimitUpload = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 120,
  errorMessage: 'Too many file upload requests. Please wait a minute and retry.',
});

export const rateLimitContact = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 10,
  errorMessage: 'Too many contact submissions. Please wait a minute before trying again.',
});
