import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveVerifiedUserKey, signToken } from '../middleware/auth';
import { createRateLimiter, type RateLimiterMiddleware } from '../middleware/rateLimit';

function createMockReq(opts: { ip?: string; headers?: Record<string, string> } = {}): Request {
  return {
    ip: opts.ip || '127.0.0.1',
    headers: opts.headers || {},
    socket: { remoteAddress: opts.ip || '127.0.0.1' },
  } as unknown as Request;
}

function createMockRes() {
  const headers: Record<string, string> = {};
  const result = {
    statusCode: 200,
    body: null as unknown,
    headers,
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = v;
    },
    status(code: number) {
      result.statusCode = code;
      return result;
    },
    json(payload: unknown) {
      result.body = payload;
      return result;
    },
  };
  return result as unknown as Response & {
    statusCode: number;
    body: unknown;
    headers: Record<string, string>;
  };
}

function invokeLimiter(limiter: RateLimiterMiddleware, req: Request) {
  return new Promise<{ nextCalled: boolean; res: ReturnType<typeof createMockRes> }>((resolve, reject) => {
    const res = createMockRes();
    let nextCalled = false;
    const origJson = res.json.bind(res);
    (res as { json: (payload: unknown) => unknown }).json = (payload: unknown) => {
      origJson(payload);
      resolve({ nextCalled, res });
      return res;
    };

    const next: NextFunction = (err?: unknown) => {
      if (err) {
        reject(err);
        return;
      }
      nextCalled = true;
      resolve({ nextCalled, res });
    };

    limiter(req, res, next);
  });
}

describe('rate limiter middleware', () => {
  const limiters: RateLimiterMiddleware[] = [];

  afterEach(() => {
    vi.useRealTimers();
    while (limiters.length) {
      limiters.pop()?.stopCleanup();
    }
  });

  it('enforces IP rate limits and sends Retry-After on 429', async () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      errorMessage: 'Too many requests',
      resolveUserKey: () => null,
    });
    limiters.push(limiter);

    const r1 = await invokeLimiter(limiter, createMockReq({ ip: '10.0.0.1' }));
    const r2 = await invokeLimiter(limiter, createMockReq({ ip: '10.0.0.1' }));
    const r3 = await invokeLimiter(limiter, createMockReq({ ip: '10.0.0.1' }));

    expect(r1.nextCalled).toBe(true);
    expect(r2.nextCalled).toBe(true);
    expect(r3.nextCalled).toBe(false);
    expect(r3.res.statusCode).toBe(429);
    expect(r3.res.headers['retry-after']).toBe('60');
  });

  it('keys user buckets only on verified tokens and never trusts unverified JWT sub payloads', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'fake-kid' })).toString('base64url');
    const spoofedPayload = Buffer.from(JSON.stringify({ sub: 'victim-uid' })).toString('base64url');
    const forgedJwt = `${header}.${spoofedPayload}.invalid-sig`;

    const forgedReq = createMockReq({ headers: { authorization: `Bearer ${forgedJwt}` } });
    expect(await resolveVerifiedUserKey(forgedReq)).toBeNull();

    const validToken = signToken({ uid: 'verified-student-42', email: 's@edubridge.pk', role: 'student' });
    const validReq = createMockReq({ headers: { authorization: `Bearer ${validToken}` } });
    expect(await resolveVerifiedUserKey(validReq)).toBe('verified-student-42');

    // Sending two requests from different IPs with the same verified user hits the user bucket
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 1,
      errorMessage: 'User limit exceeded',
    });
    limiters.push(limiter);

    const first = await invokeLimiter(
      limiter,
      createMockReq({ ip: '10.0.0.5', headers: { authorization: `Bearer ${validToken}` } })
    );
    const secondDifferentIp = await invokeLimiter(
      limiter,
      createMockReq({ ip: '10.0.0.6', headers: { authorization: `Bearer ${validToken}` } })
    );
    expect(first.nextCalled).toBe(true);
    expect(secondDifferentIp.nextCalled).toBe(false);
    expect(secondDifferentIp.res.statusCode).toBe(429);
  });

  it('periodically cleans up expired buckets', async () => {
    vi.useFakeTimers();
    const limiter = createRateLimiter({
      windowMs: 1_000,
      maxRequests: 5,
      errorMessage: 'Rate limited',
      cleanupIntervalMs: 1_000,
      resolveUserKey: () => 'user-cleanup-test',
    });
    limiters.push(limiter);

    await invokeLimiter(limiter, createMockReq({ ip: '10.0.0.99' }));
    expect(limiter.getBucketCounts()).toEqual({ ipBuckets: 1, userBuckets: 1 });

    vi.advanceTimersByTime(1_500);
    expect(limiter.getBucketCounts()).toEqual({ ipBuckets: 0, userBuckets: 0 });
  });
});
