import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { IS_PRODUCTION, SESSION_COOKIE_NAME, SESSION_SECRET } from '../config/env';

export interface TokenPayload {
  uid: string;
  email: string;
  role: 'student' | 'admin';
  exp: number;
}

export interface AuthRequest extends Request {
  authUser?: TokenPayload;
}

interface FirebaseRuntimeConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function verifyAdminPasscode(
  inputPasscode: string,
  envPasscode?: string,
  storedAdminHash?: string | null
): boolean {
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

export function signToken(payload: Omit<TokenPayload, 'exp'>): string {
  const fullPayload: TokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed.uid || parsed.exp < Date.now()) return null;
    return parsed;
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

const FIREBASE_CFG = loadFirebaseRuntimeConfig();
let firebaseCertCache: { certs: Record<string, string>; expiresAt: number } = { certs: {}, expiresAt: 0 };
const firebaseAdminCache = new Map<string, { isAdmin: boolean; expiresAt: number }>();

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (Date.now() < firebaseCertCache.expiresAt && Object.keys(firebaseCertCache.certs).length > 0) {
    return firebaseCertCache.certs;
  }
  const resp = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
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
    let isAdmin = false;
    const cached = firebaseAdminCache.get(uid);
    if (cached && Date.now() < cached.expiresAt) {
      isAdmin = cached.isAdmin;
    } else if (payload.email_verified) {
      try {
        const dbId = encodeURIComponent(FIREBASE_CFG.firestoreDatabaseId);
        const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE_CFG.projectId)}/databases/${dbId}/documents/admins/${encodeURIComponent(uid)}`;
        const adminRes = await fetch(url, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        isAdmin = adminRes.ok;
        firebaseAdminCache.set(uid, { isAdmin, expiresAt: Date.now() + 60_000 });
      } catch {
        isAdmin = false;
      }
    }

    return {
      uid,
      email: payload.email || '',
      role: isAdmin ? 'admin' : 'student',
      exp: payload.exp * 1000,
    };
  } catch {
    return null;
  }
}

export function extractUserKeyForRateLimit(req: AuthRequest): string | null {
  if (req.authUser?.uid) return req.authUser.uid;
  const extracted = extractAuthToken(req);
  if (!extracted) return null;
  const local = verifyToken(extracted.token);
  if (local?.uid) return local.uid;
  // Best-effort lightweight JWT sub extraction for Firebase tokens without blocking rate limiter
  const parts = extracted.token.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { sub?: unknown };
      if (typeof payload.sub === 'string' && payload.sub.trim()) {
        return `fb:${payload.sub.trim()}`;
      }
    } catch {
      return null;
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
  const payload = verifyToken(extracted.token);
  if (payload) {
    req.authUser = payload;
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
