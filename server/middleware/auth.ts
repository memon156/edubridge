import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { IS_PRODUCTION, SESSION_COOKIE_NAME, SESSION_SECRET } from '../config/env';
import { readStore } from '../services/store';

export type AdminAccessMethod = 'custom-claim' | 'email-allowlist' | 'passcode' | 'none';

export interface TokenPayload {
  uid: string;
  email: string;
  role: 'student' | 'admin';
  adminMethod?: AdminAccessMethod;
  tv: number;
  exp: number;
}

export interface AuthRequest extends Request {
  authUser?: TokenPayload;
}

interface FirebaseRuntimeConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function scryptAsync(password: string, salt: string, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = await scryptAsync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function verifyAdminPasscode(
  inputPasscode: string,
  envPasscode?: string,
  storedAdminHash?: string | null
): Promise<boolean> {
  if (!inputPasscode || typeof inputPasscode !== 'string') return false;
  const cleanEnv = (envPasscode || '').trim();
  if (cleanEnv) {
    // Compare fixed-length salted HMAC digests in constant time so passcode length is never leaked
    const ephemeralKey = crypto.randomBytes(32);
    const inputDigest = crypto.createHmac('sha256', ephemeralKey).update(inputPasscode).digest();
    const envDigest = crypto.createHmac('sha256', ephemeralKey).update(cleanEnv).digest();
    return crypto.timingSafeEqual(inputDigest, envDigest);
  }
  if (storedAdminHash) {
    return verifyPassword(inputPasscode, storedAdminHash);
  }
  return false;
}

export function verifyConstantTimeSecret(input: string, expected: string): boolean {
  if (!input || !expected) return false;
  const ephemeralKey = crypto.randomBytes(32);
  const a = crypto.createHmac('sha256', ephemeralKey).update(input).digest();
  const b = crypto.createHmac('sha256', ephemeralKey).update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function signToken(
  payload: Omit<TokenPayload, 'exp' | 'tv'> & { tv?: number },
  opts?: { ttlMs?: number; secret?: string }
): string {
  const ttlMs = opts?.ttlMs ?? 1000 * 60 * 60 * 24 * 7;
  const secret = opts?.secret ?? SESSION_SECRET;
  const fullPayload: TokenPayload = {
    uid: payload.uid,
    email: payload.email,
    role: payload.role,
    tv: typeof payload.tv === 'number' && Number.isInteger(payload.tv) ? payload.tv : 0,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(
  token: string,
  opts?: {
    secret?: string;
    now?: number;
    checkStoreVersion?: boolean;
    resolveTokenVersion?: (uid: string, role: 'student' | 'admin') => number | null | undefined;
  }
): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const secret = opts?.secret ?? SESSION_SECRET;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as Partial<TokenPayload>;
    const now = opts?.now ?? Date.now();
    if (!parsed.uid || (parsed.role !== 'student' && parsed.role !== 'admin') || typeof parsed.exp !== 'number' || parsed.exp < now) {
      return null;
    }
    const tokenTv = typeof parsed.tv === 'number' && Number.isInteger(parsed.tv) ? parsed.tv : 0;

    if (opts?.resolveTokenVersion) {
      const expectedTv = opts.resolveTokenVersion(parsed.uid, parsed.role);
      if (expectedTv === null) return null;
      if (typeof expectedTv === 'number' && tokenTv !== expectedTv) return null;
    } else if (opts?.checkStoreVersion !== false) {
      const store = readStore();
      if (parsed.role === 'admin' && parsed.uid === 'admin-root') {
        if (tokenTv !== (store.adminTokenVersion ?? 0)) {
          return null;
        }
      } else {
        const user = store.users.find((u) => u.id === parsed.uid);
        if (user && tokenTv !== (user.tokenVersion ?? 0)) {
          return null;
        }
      }
    }

    return {
      uid: parsed.uid,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      role: parsed.role,
      tv: tokenTv,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function setSessionCookie(_req: Request, res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(_req: Request, res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: 'lax',
    path: '/',
  });
}

export function extractAuthToken(req: Request): { token: string; viaCookie: boolean } | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return null;
}

export function isValidSameOriginOrHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'EduBridge') return true;
  const origin = req.headers.origin;
  if (typeof origin === 'string') {
    try {
      const originHost = new URL(origin).host;
      const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim();
      if (originHost && expectedHost && originHost === expectedHost) return true;
    } catch {
      return false;
    }
  }
  return false;
}

function loadFirebaseRuntimeConfig(): FirebaseRuntimeConfig | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    if (typeof raw.projectId === 'string' && raw.projectId.trim()) {
      return {
        projectId: raw.projectId.trim(),
        firestoreDatabaseId:
          typeof raw.firestoreDatabaseId === 'string' && raw.firestoreDatabaseId.trim()
            ? raw.firestoreDatabaseId.trim()
            : '(default)',
      };
    }
  } catch {
    // ignore missing config
  }
  return null;
}

const PLACEHOLDER_ADMIN_EMAIL = 'replace_with_admin_email@example.com';

export function parseAdminEmails(raw?: string): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const email = part.trim().toLowerCase();
    if (!email || !email.includes('@') || email === PLACEHOLDER_ADMIN_EMAIL) continue;
    seen.add(email);
  }
  return Array.from(seen);
}

export function evaluateFirebaseAdminClaim(
  claims: { admin?: unknown; email?: unknown; email_verified?: unknown },
  adminEmailsRaw: string | undefined = process.env.ADMIN_EMAILS
): { isAdmin: boolean; method: 'custom-claim' | 'email-allowlist' | 'none' } {
  if (claims.email_verified !== true) {
    return { isAdmin: false, method: 'none' };
  }
  if (claims.admin === true) {
    return { isAdmin: true, method: 'custom-claim' };
  }
  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (email && parseAdminEmails(adminEmailsRaw).includes(email)) {
    return { isAdmin: true, method: 'email-allowlist' };
  }
  return { isAdmin: false, method: 'none' };
}

const FIREBASE_CFG = loadFirebaseRuntimeConfig();
let firebaseCertCache: { certs: Record<string, string>; expiresAt: number } = { certs: {}, expiresAt: 0 };

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (Date.now() < firebaseCertCache.expiresAt && Object.keys(firebaseCertCache.certs).length > 0) {
    return firebaseCertCache.certs;
  }
  const resp = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com', {
    signal: AbortSignal.timeout(6000),
  });
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${resp.status}).`);
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600_000;
  const certs = (await resp.json()) as Record<string, string>;
  firebaseCertCache = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<TokenPayload | null> {
  if (!FIREBASE_CFG) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      admin?: boolean;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_CFG.projectId ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_CFG.projectId}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      return null;
    }

    const certs = await getGoogleSecureTokenCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureValid = verifier.verify(pem, Buffer.from(sigB64, 'base64url'));
    if (!signatureValid) return null;

    const uid = payload.sub;
    const adminCheck = evaluateFirebaseAdminClaim(payload, process.env.ADMIN_EMAILS);

    return {
      uid,
      email: payload.email || '',
      role: adminCheck.isAdmin ? 'admin' : 'student',
      adminMethod: adminCheck.method,
      tv: 0,
      exp: payload.exp * 1000,
    };
  } catch {
    return null;
  }
}

export async function resolveVerifiedUserKey(req: AuthRequest): Promise<string | null> {
  if (req.authUser?.uid) return req.authUser.uid;
  const extracted = extractAuthToken(req);
  if (!extracted) return null;

  const local = verifyToken(extracted.token);
  if (local?.uid) {
    req.authUser = local;
    return local.uid;
  }

  // Only accept Firebase tokens after full cryptographic RS256 verification — never trust unverified JWT payloads
  if (extracted.token.split('.').length === 3) {
    const verifiedFb = await verifyFirebaseIdToken(extracted.token);
    if (verifiedFb?.uid) {
      req.authUser = verifiedFb;
      return `fb:${verifiedFb.uid}`;
    }
  }
  return null;
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const extracted = extractAuthToken(req);
  if (!extracted) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (extracted.viaCookie && isMutation && !isValidSameOriginOrHeader(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  const localPayload = verifyToken(extracted.token, {
    resolveTokenVersion: (uid, role) => {
      const store = readStore();
      if (role === 'admin' && uid === 'admin-root') {
        return store.adminTokenVersion ?? 0;
      }
      const user = store.users.find((u) => u.id === uid);
      return user ? user.tokenVersion ?? 0 : null;
    },
  });

  if (localPayload) {
    req.authUser = localPayload;
    next();
    return;
  }

  verifyFirebaseIdToken(extracted.token)
    .then((fbPayload) => {
      if (!fbPayload) {
        res.status(401).json({ error: 'Invalid or expired session token.' });
        return;
      }
      req.authUser = fbPayload;
      next();
    })
    .catch(() => {
      res.status(401).json({ error: 'Invalid or expired session token.' });
    });
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator permission required.' });
      return;
    }
    next();
  });
}
