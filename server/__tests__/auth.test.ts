import type { NextFunction, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_COOKIE_NAME, resolveSessionSecret } from '../config/env';
import * as storeModule from '../services/store';
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  signToken,
  verifyAdminPasscode,
  verifyPassword,
  verifyToken,
  type AuthRequest,
} from '../middleware/auth';

function createMockReq(opts: {
  method?: string;
  headers?: Record<string, string>;
} = {}): AuthRequest {
  return {
    method: opts.method || 'GET',
    headers: opts.headers || {},
  } as unknown as AuthRequest;
}

function createMockRes() {
  const result = {
    statusCode: 200,
    body: null as unknown,
    status(code: number) {
      result.statusCode = code;
      return result;
    },
    json(payload: unknown) {
      result.body = payload;
      return result;
    },
  };
  return result as unknown as Response & { statusCode: number; body: unknown };
}

function invokeMiddleware(
  mw: (req: AuthRequest, res: Response, next: NextFunction) => void,
  req: AuthRequest
) {
  return new Promise<{ nextCalled: boolean; res: ReturnType<typeof createMockRes> }>((resolve) => {
    const res = createMockRes();
    let nextCalled = false;
    const origJson = res.json.bind(res);
    (res as { json: (payload: unknown) => unknown }).json = (payload: unknown) => {
      origJson(payload);
      resolve({ nextCalled, res });
      return res;
    };
    const next: NextFunction = () => {
      nextCalled = true;
      resolve({ nextCalled, res });
    };
    mw(req, res, next);
  });
}

describe('auth middleware and crypto primitives', () => {
  const mockStore = {
    adminTokenVersion: 1,
    users: [
      { id: 'stu-1', email: 'ali@edubridge.pk', name: 'Ali', role: 'student' as const, tokenVersion: 2 },
    ],
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(storeModule, 'readStore').mockReturnValue(mockStore as ReturnType<typeof storeModule.readStore>);
  });

  it('hashes and verifies passwords with unique random salts', async () => {
    const h1 = await hashPassword('SindhBoard2026');
    const h2 = await hashPassword('SindhBoard2026');
    expect(h1).not.toBe(h2);
    expect(await verifyPassword('SindhBoard2026', h1)).toBe(true);
    expect(await verifyPassword('WrongPass2026', h1)).toBe(false);
    expect(await verifyPassword('SindhBoard2026', 'broken')).toBe(false);
  });

  it('verifies admin passcode against env secret or stored hash', async () => {
    expect(await verifyAdminPasscode('RootPass#2026', 'RootPass#2026', null)).toBe(true);
    expect(await verifyAdminPasscode('WrongPass', 'RootPass#2026', null)).toBe(false);

    const hash = await hashPassword('StoredAdmin#1');
    expect(await verifyAdminPasscode('StoredAdmin#1', '', hash)).toBe(true);
    expect(await verifyAdminPasscode('WrongAdmin#1', '', hash)).toBe(false);
    expect(await verifyAdminPasscode('', 'RootPass#2026', null)).toBe(false);
  });

  it('signs and verifies tokens while rejecting tampered, expired, and mismatched tokenVersion', () => {
    const secret = 'unit-test-secret-with-at-least-thirty-two-characters';
    const token = signToken(
      { uid: 'stu-1', email: 'ali@edubridge.pk', role: 'student', tv: 2 },
      { secret, ttlMs: 30_000 }
    );

    const valid = verifyToken(token, { secret, resolveTokenVersion: () => 2 });
    expect(valid).toMatchObject({ uid: 'stu-1', role: 'student', tv: 2 });

    // Tampered payload
    const [enc, sig] = token.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ uid: 'stu-1', email: 'ali@edubridge.pk', role: 'admin', tv: 2, exp: Date.now() + 30_000 })
    ).toString('base64url');
    expect(verifyToken(`${forgedPayload}.${sig}`, { secret, resolveTokenVersion: () => 2 })).toBeNull();

    // Tampered signature
    const badSig = `${sig.slice(0, -1)}${sig.endsWith('x') ? 'y' : 'x'}`;
    expect(verifyToken(`${enc}.${badSig}`, { secret, resolveTokenVersion: () => 2 })).toBeNull();

    // Expired token
    expect(verifyToken(token, { secret, now: Date.now() + 60_000, resolveTokenVersion: () => 2 })).toBeNull();

    // Wrong token version
    expect(verifyToken(token, { secret, resolveTokenVersion: () => 3 })).toBeNull();
  });

  it('requireAuth rejects missing token with 401', async () => {
    const { nextCalled, res } = await invokeMiddleware(requireAuth, createMockReq({ method: 'GET' }));
    expect(nextCalled).toBe(false);
    expect(res.statusCode).toBe(401);
  });

  it('requireAuth rejects cookie-authenticated POST without valid origin or CSRF header', async () => {
    const token = signToken({ uid: 'stu-1', email: 'ali@edubridge.pk', role: 'student', tv: 2 });
    const req = createMockReq({
      method: 'POST',
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        host: 'edubridge.local:3000',
        origin: 'https://evil.example.com',
      },
    });
    const { nextCalled, res } = await invokeMiddleware(requireAuth, req);
    expect(nextCalled).toBe(false);
    expect(res.statusCode).toBe(403);
  });

  it('requireAuth accepts valid Bearer token and populates req.authUser', async () => {
    const token = signToken({ uid: 'stu-1', email: 'ali@edubridge.pk', role: 'student', tv: 2 });
    const req = createMockReq({
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
    });
    const { nextCalled } = await invokeMiddleware(requireAuth, req);
    expect(nextCalled).toBe(true);
    expect(req.authUser).toMatchObject({ uid: 'stu-1', role: 'student', tv: 2 });
  });

  it('requireAdmin rejects student token with 403 and accepts admin token', async () => {
    const studentToken = signToken({ uid: 'stu-1', email: 'ali@edubridge.pk', role: 'student', tv: 2 });
    const stuRes = await invokeMiddleware(
      requireAdmin,
      createMockReq({ headers: { authorization: `Bearer ${studentToken}` } })
    );
    expect(stuRes.nextCalled).toBe(false);
    expect(stuRes.res.statusCode).toBe(403);

    const adminToken = signToken({ uid: 'admin-root', email: 'admin@edubridge.pk', role: 'admin', tv: 1 });
    const adminReq = createMockReq({ headers: { authorization: `Bearer ${adminToken}` } });
    const adminRes = await invokeMiddleware(requireAdmin, adminReq);
    expect(adminRes.nextCalled).toBe(true);
    expect(adminReq.authUser?.role).toBe('admin');
  });

  it('resolveSessionSecret rejects missing or short secret in production (non-Cloud Run)', () => {
    expect(() => resolveSessionSecret({ isProduction: true, envSecret: '' })).toThrow(/SESSION_SECRET/);
    expect(() => resolveSessionSecret({ isProduction: true, envSecret: 'too-short' })).toThrow(/SESSION_SECRET/);
    const strong = 'super-strong-production-secret-at-least-32-chars';
    expect(resolveSessionSecret({ isProduction: true, envSecret: strong })).toBe(strong);
  });
});
