import type { NextFunction, Response } from 'express';
import { readStore } from '../services/store';
import { clampInt } from '../utils/validation';
import { type AuthRequest, resolveVerifiedUserKey } from './auth';

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number | (() => number);
  errorMessage: string;
  cleanupIntervalMs?: number;
  resolveUserKey?: (req: AuthRequest) => Promise<string | null> | string | null;
}

export interface RateLimiterMiddleware {
  (req: AuthRequest, res: Response, next: NextFunction): void;
  pruneExpired: (now?: number) => void;
  stopCleanup: () => void;
  getBucketCounts: () => { ipBuckets: number; userBuckets: number };
}

function pruneBucketMap(buckets: Map<string, number[]>, windowMs: number, now: number): void {
  for (const [key, timestamps] of buckets.entries()) {
    const active = timestamps.filter((t) => now - t < windowMs);
    if (active.length === 0) {
      buckets.delete(key);
    } else if (active.length !== timestamps.length) {
      buckets.set(key, active);
    }
  }
}

export function createRateLimiter(opts: RateLimiterOptions): RateLimiterMiddleware {
  const ipBuckets = new Map<string, number[]>();
  const userBuckets = new Map<string, number[]>();
  const getUserKey = opts.resolveUserKey ?? resolveVerifiedUserKey;
  const cleanupIntervalMs = opts.cleanupIntervalMs ?? Math.max(30_000, opts.windowMs);

  const pruneExpired = (now = Date.now()): void => {
    pruneBucketMap(ipBuckets, opts.windowMs, now);
    pruneBucketMap(userBuckets, opts.windowMs, now);
  };

  const cleanupTimer = setInterval(() => {
    pruneExpired();
  }, cleanupIntervalMs);
  cleanupTimer.unref?.();

  const middleware = (req: AuthRequest, res: Response, next: NextFunction): void => {
    Promise.resolve(getUserKey(req))
      .then((verifiedUserKey) => {
        const now = Date.now();
        const limit = typeof opts.maxRequests === 'function' ? opts.maxRequests() : opts.maxRequests;
        const ip = req.ip || req.socket?.remoteAddress || 'unknown';

        const ipTimestamps = (ipBuckets.get(ip) || []).filter((t) => now - t < opts.windowMs);
        if (ipTimestamps.length === 0) {
          ipBuckets.delete(ip);
        }
        if (ipTimestamps.length >= limit) {
          res.setHeader('Retry-After', String(Math.ceil(opts.windowMs / 1000)));
          res.status(429).json({ error: opts.errorMessage });
          return;
        }

        if (verifiedUserKey) {
          const userTimestamps = (userBuckets.get(verifiedUserKey) || []).filter(
            (t) => now - t < opts.windowMs
          );
          if (userTimestamps.length === 0) {
            userBuckets.delete(verifiedUserKey);
          }
          if (userTimestamps.length >= limit) {
            res.setHeader('Retry-After', String(Math.ceil(opts.windowMs / 1000)));
            res.status(429).json({ error: opts.errorMessage });
            return;
          }
          userTimestamps.push(now);
          userBuckets.set(verifiedUserKey, userTimestamps);
        }

        ipTimestamps.push(now);
        ipBuckets.set(ip, ipTimestamps);
        next();
      })
      .catch(next);
  };

  middleware.pruneExpired = pruneExpired;
  middleware.stopCleanup = () => clearInterval(cleanupTimer);
  middleware.getBucketCounts = () => ({
    ipBuckets: ipBuckets.size,
    userBuckets: userBuckets.size,
  });

  return middleware;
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
