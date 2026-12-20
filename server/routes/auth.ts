import crypto from 'crypto';
import { Router } from 'express';
import { IS_PRODUCTION } from '../config/env';
import {
  type AuthRequest,
  clearSessionCookie,
  extractAuthToken,
  hashPassword,
  parseAdminEmails,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  signToken,
  verifyAdminPasscode,
  verifyConstantTimeSecret,
  verifyFirebaseIdToken,
  verifyPassword,
  verifyToken,
} from '../middleware/auth';
import { rateLimitAuth } from '../middleware/rateLimit';
import { authAttemptTracker } from '../services/loginLockout';
import { mutateStore, readStore, serializeUser, type StoredUser } from '../services/store';
import {
  isValidEmail,
  isValidPassword,
  isValidRecoveryPin,
  validateBoundedString,
} from '../utils/validation';

export const authRouter = Router();

// Fixed valid scrypt hash used for constant-time dummy verification when an account does not exist
const DUMMY_SCRYPT_HASH =
  '00000000000000000000000000000000:' +
  '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';

let oneTimeSetupTokenConsumed = false;

function resolveVersionFromStore(uid: string, role: 'student' | 'admin'): number | null {
  const store = readStore();
  if (role === 'admin' && uid === 'admin-root') {
    return store.adminTokenVersion ?? 0;
  }
  const user = store.users.find((u) => u.id === uid);
  return user ? user.tokenVersion ?? 0 : null;
}

authRouter.post('/api/auth/register', rateLimitAuth, async (req, res, next) => {
  try {
    const { email, password, name, classLevel, board, recoveryPin } = req.body || {};
    if (!isValidEmail(email) || !isValidPassword(password, 8, 128)) {
      res.status(400).json({ error: 'Valid email and password (8–128 chars) are required.' });
      return;
    }
    if (!isValidRecoveryPin(recoveryPin, 8, 32)) {
      res.status(400).json({ error: 'Recovery PIN must be 8–32 characters if provided.' });
      return;
    }

    const cleanPin = typeof recoveryPin === 'string' ? recoveryPin.trim() : '';
    const normalizedEmail = email.trim().toLowerCase();
    const now = new Date().toISOString();
    const cleanName = validateBoundedString(name, { min: 1, max: 80 }) || 'Student';
    const cleanBoard = validateBoundedString(board, { min: 2, max: 60 }) || 'BISE Hyderabad';

    // Always hash before checking store so timing never reveals whether an email exists
    const [passwordHash, recoveryHash] = await Promise.all([
      hashPassword(password),
      cleanPin ? hashPassword(cleanPin) : Promise.resolve(undefined),
    ]);

    await mutateStore((store) => {
      if (store.users.some((u) => u.email === normalizedEmail)) {
        return;
      }
      const user: StoredUser = {
        id: crypto.randomUUID(),
        email: normalizedEmail,
        name: cleanName,
        role: 'student',
        passwordHash,
        ...(recoveryHash ? { recoveryHash } : {}),
        tokenVersion: 0,
        classLevel: classLevel === '10' ? '10' : '9',
        board: cleanBoard,
        createdAt: now,
        updatedAt: now,
        state: {},
      };
      store.users.push(user);
    });

    // Uniform non-enumerating response: never disclose whether the email was already registered
    res.status(200).json({
      ok: true,
      message: 'Registration request processed. If eligible, your account is ready — please sign in.',
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/api/auth/login', rateLimitAuth, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0 || password.length > 128) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const attemptKey = `login:${normalizedEmail}`;
    const guard = authAttemptTracker.check(attemptKey);
    if (!guard.allowed) {
      res.setHeader('Retry-After', String(guard.retryAfterSeconds));
      res.status(429).json({
        error: guard.reason || 'Too many failed login attempts. Please wait before trying again.',
        retryAfterSeconds: guard.retryAfterSeconds,
      });
      return;
    }

    const store = readStore();
    const user = store.users.find((u) => u.email === normalizedEmail);
    const valid = user
      ? await verifyPassword(password, user.passwordHash)
      : await verifyPassword(password, DUMMY_SCRYPT_HASH).then(() => false);

    if (!user || !valid) {
      const rec = authAttemptTracker.recordFailure(attemptKey);
      const locked = rec.lockedUntil > Date.now();
      if (locked) {
        const retryAfter = Math.ceil((rec.lockedUntil - Date.now()) / 1000);
        res.setHeader('Retry-After', String(retryAfter));
        res.status(429).json({
          error: 'Too many failed attempts. This account is temporarily locked for 15 minutes.',
          retryAfterSeconds: retryAfter,
        });
        return;
      }
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    authAttemptTracker.recordSuccess(attemptKey);
    const token = signToken({
      uid: user.id,
      email: user.email,
      role: user.role,
      tv: user.tokenVersion ?? 0,
    });
    setSessionCookie(req, res, token);
    res.json({
      token,
      user: serializeUser(user),
      state: user.state,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/api/auth/me', (req, res) => {
  const extracted = extractAuthToken(req);
  if (!extracted) {
    res.json({ authenticated: false, user: null, storageMode: 'express-json-offline-sync' });
    return;
  }
  const payload = verifyToken(extracted.token, {
    resolveTokenVersion: resolveVersionFromStore,
  });
  if (!payload) {
    clearSessionCookie(req, res);
    res.json({ authenticated: false, user: null, storageMode: 'express-json-offline-sync' });
    return;
  }
  if (payload.role === 'admin') {
    res.json({
      authenticated: true,
      user: {
        id: payload.uid,
        email: payload.email,
        name: 'Administrator',
        role: 'admin',
      },
      storageMode: 'express-json-offline-sync',
    });
    return;
  }
  const store = readStore();
  const user = store.users.find((u) => u.id === payload.uid);
  if (!user) {
    clearSessionCookie(req, res);
    res.json({ authenticated: false, user: null, storageMode: 'express-json-offline-sync' });
    return;
  }
  const refreshedToken = signToken({
    uid: user.id,
    email: user.email,
    role: user.role,
    tv: user.tokenVersion ?? 0,
  });
  setSessionCookie(req, res, refreshedToken);
  res.json({
    authenticated: true,
    token: refreshedToken,
    user: serializeUser(user),
    state: user.state,
    storageMode: 'express-json-offline-sync',
  });
});

authRouter.post('/api/auth/logout', async (req, res, next) => {
  try {
    const extracted = extractAuthToken(req);
    if (extracted) {
      const payload = verifyToken(extracted.token, {
        resolveTokenVersion: resolveVersionFromStore,
      });
      if (payload) {
        await mutateStore((store) => {
          if (payload.role === 'admin' && payload.uid === 'admin-root') {
            store.adminTokenVersion = (store.adminTokenVersion ?? 0) + 1;
          } else {
            const target = store.users.find((u) => u.id === payload.uid);
            if (target) {
              target.tokenVersion = (target.tokenVersion ?? 0) + 1;
              target.updatedAt = new Date().toISOString();
            }
          }
        });
      }
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/api/auth/recover-password', rateLimitAuth, async (req, res, next) => {
  try {
    const { email, recoveryPin, newPassword } = req.body || {};
    // Allow >= 4 char PIN verification so existing legacy PINs continue to work while newPassword requires >= 8
    if (
      !isValidEmail(email) ||
      typeof recoveryPin !== 'string' ||
      recoveryPin.trim().length < 4 ||
      recoveryPin.trim().length > 32 ||
      !isValidPassword(newPassword, 8, 128)
    ) {
      res.status(400).json({
        error: 'Valid email, recovery PIN (4–32 chars), and new password (8–128 chars) are required.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const attemptKey = `recover:${normalizedEmail}`;
    const guard = authAttemptTracker.check(attemptKey);
    if (!guard.allowed) {
      res.setHeader('Retry-After', String(guard.retryAfterSeconds));
      res.status(429).json({
        error: guard.reason || 'Too many failed recovery attempts. Please wait before trying again.',
        retryAfterSeconds: guard.retryAfterSeconds,
      });
      return;
    }

    const store = readStore();
    const existingUser = store.users.find((u) => u.email === normalizedEmail);
    const valid =
      existingUser && existingUser.recoveryHash
        ? await verifyPassword(recoveryPin.trim(), existingUser.recoveryHash)
        : await verifyPassword(recoveryPin.trim(), DUMMY_SCRYPT_HASH).then(() => false);

    if (!existingUser || !existingUser.recoveryHash || !valid) {
      const rec = authAttemptTracker.recordFailure(attemptKey);
      if (rec.lockedUntil > Date.now()) {
        const retryAfter = Math.ceil((rec.lockedUntil - Date.now()) / 1000);
        res.setHeader('Retry-After', String(retryAfter));
        res.status(429).json({
          error: 'Too many failed attempts. This account is temporarily locked for 15 minutes.',
          retryAfterSeconds: retryAfter,
        });
        return;
      }
      res.status(401).json({ error: 'Invalid email or recovery PIN.' });
      return;
    }

    authAttemptTracker.recordSuccess(attemptKey);
    const newHash = await hashPassword(newPassword);
    const updatedUser = await mutateStore((liveStore) => {
      const idx = liveStore.users.findIndex((u) => u.id === existingUser.id);
      if (idx === -1) return null;
      liveStore.users[idx].passwordHash = newHash;
      liveStore.users[idx].tokenVersion = (liveStore.users[idx].tokenVersion ?? 0) + 1;
      liveStore.users[idx].updatedAt = new Date().toISOString();
      return liveStore.users[idx];
    });

    if (!updatedUser) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const token = signToken({
      uid: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
      tv: updatedUser.tokenVersion,
    });
    setSessionCookie(req, res, token);
    res.json({
      ok: true,
      token,
      user: serializeUser(updatedUser),
      state: updatedUser.state,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/api/auth/change-password', requireAuth, rateLimitAuth, async (req: AuthRequest, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (
      typeof currentPassword !== 'string' ||
      currentPassword.length === 0 ||
      !isValidPassword(newPassword, 8, 128)
    ) {
      res.status(400).json({ error: 'Current password and new password (8–128 chars) are required.' });
      return;
    }

    const store = readStore();
    const user = store.users.find((u) => u.id === req.authUser?.uid);
    if (!user) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    const updatedUser = await mutateStore((liveStore) => {
      const idx = liveStore.users.findIndex((u) => u.id === user.id);
      if (idx === -1) return null;
      liveStore.users[idx].passwordHash = newHash;
      liveStore.users[idx].tokenVersion = (liveStore.users[idx].tokenVersion ?? 0) + 1;
      liveStore.users[idx].updatedAt = new Date().toISOString();
      return liveStore.users[idx];
    });

    if (!updatedUser) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const freshToken = signToken({
      uid: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
      tv: updatedUser.tokenVersion,
    });
    setSessionCookie(req, res, freshToken);
    res.json({ ok: true, token: freshToken });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/api/auth/recovery-pin', requireAuth, rateLimitAuth, async (req: AuthRequest, res, next) => {
  try {
    const { currentPassword, recoveryPin } = req.body || {};
    if (
      typeof currentPassword !== 'string' ||
      currentPassword.length === 0 ||
      typeof recoveryPin !== 'string' ||
      recoveryPin.trim().length < 8 ||
      recoveryPin.trim().length > 32
    ) {
      res.status(400).json({ error: 'Current password and recovery PIN (8–32 chars) are required.' });
      return;
    }

    const store = readStore();
    const user = store.users.find((u) => u.id === req.authUser?.uid);
    if (!user) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    const valid = await verifyPassword(currentPassword, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const pinHash = await hashPassword(recoveryPin.trim());
    await mutateStore((liveStore) => {
      const idx = liveStore.users.findIndex((u) => u.id === user.id);
      if (idx !== -1) {
        liveStore.users[idx].recoveryHash = pinHash;
        liveStore.users[idx].updatedAt = new Date().toISOString();
      }
    });

    res.json({ ok: true, hasRecoveryPin: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/api/auth/admin-status', (_req, res) => {
  const store = readStore();
  const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  const setupTokenSet = Boolean(
    process.env.ADMIN_SETUP_TOKEN && process.env.ADMIN_SETUP_TOKEN.trim().length > 0 && !oneTimeSetupTokenConsumed
  );
  res.json({
    configured: envPasscodeSet || Boolean(store.adminHash),
    usesEnvPasscode: envPasscodeSet,
    requiresSetupTokenInProd: IS_PRODUCTION,
    bootstrapAllowed:
      !envPasscodeSet && !store.adminHash && (!IS_PRODUCTION || setupTokenSet),
  });
});

authRouter.post('/api/auth/admin-bootstrap', rateLimitAuth, async (req, res, next) => {
  try {
    const { passcode, setupToken } = req.body || {};
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(403).json({ error: 'Admin passcode is managed via server environment.' });
      return;
    }

    if (IS_PRODUCTION) {
      const expectedSetupToken = (process.env.ADMIN_SETUP_TOKEN || '').trim();
      const headerToken = req.headers['x-admin-setup-token'];
      const providedToken =
        typeof setupToken === 'string'
          ? setupToken.trim()
          : typeof headerToken === 'string'
          ? headerToken.trim()
          : '';
      if (
        !expectedSetupToken ||
        oneTimeSetupTokenConsumed ||
        !verifyConstantTimeSecret(providedToken, expectedSetupToken)
      ) {
        res.status(403).json({
          error:
            'Admin bootstrap is disabled in production unless a valid one-time ADMIN_SETUP_TOKEN (or ADMIN_PASSCODE) is configured.',
        });
        return;
      }
    }

    if (typeof passcode !== 'string' || passcode.trim().length < 8 || passcode.trim().length > 128) {
      res.status(400).json({ error: 'Passcode must be between 8 and 128 characters.' });
      return;
    }

    const adminHash = await hashPassword(passcode.trim());
    const outcome = await mutateStore((store) => {
      if (store.adminHash) {
        return { conflict: true as const, adminTokenVersion: store.adminTokenVersion ?? 0 };
      }
      store.adminHash = adminHash;
      return { conflict: false as const, adminTokenVersion: store.adminTokenVersion ?? 0 };
    });

    if (outcome.conflict) {
      res.status(409).json({ error: 'Admin passcode is already claimed.' });
      return;
    }

    if (IS_PRODUCTION) {
      oneTimeSetupTokenConsumed = true;
    }

    const token = signToken({
      uid: 'admin-root',
      email: 'admin@edubridge.local',
      role: 'admin',
      tv: outcome.adminTokenVersion,
    });
    setSessionCookie(req, res, token);
    res.json({ token, role: 'admin' });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/api/auth/admin-login', rateLimitAuth, async (req, res, next) => {
  try {
    const { passcode } = req.body || {};
    if (typeof passcode !== 'string' || !passcode || passcode.length > 128) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }

    const attemptKey = 'admin-login:root';
    const guard = authAttemptTracker.check(attemptKey);
    if (!guard.allowed) {
      res.setHeader('Retry-After', String(guard.retryAfterSeconds));
      res.status(429).json({
        error: guard.reason || 'Too many failed administrator login attempts. Please wait before trying again.',
        retryAfterSeconds: guard.retryAfterSeconds,
      });
      return;
    }

    const store = readStore();
    if (IS_PRODUCTION && !(process.env.ADMIN_PASSCODE || '').trim() && !store.adminHash) {
      res.status(403).json({
        error: 'Administrator login requires ADMIN_PASSCODE or one-time ADMIN_SETUP_TOKEN bootstrap in production.',
      });
      return;
    }

    const valid = await verifyAdminPasscode(passcode, process.env.ADMIN_PASSCODE, store.adminHash);
    if (!valid) {
      const rec = authAttemptTracker.recordFailure(attemptKey);
      if (rec.lockedUntil > Date.now()) {
        const retryAfter = Math.ceil((rec.lockedUntil - Date.now()) / 1000);
        res.setHeader('Retry-After', String(retryAfter));
        res.status(429).json({
          error: 'Too many failed attempts. Administrator login is temporarily locked for 15 minutes.',
          retryAfterSeconds: retryAfter,
        });
        return;
      }
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }

    authAttemptTracker.recordSuccess(attemptKey);
    const token = signToken({
      uid: 'admin-root',
      email: 'admin@edubridge.local',
      role: 'admin',
      tv: store.adminTokenVersion ?? 0,
    });
    setSessionCookie(req, res, token);
    res.json({ token, role: 'admin' });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/api/auth/admin-check', async (req, res) => {
  const extracted = extractAuthToken(req);
  const allowlistConfigured = parseAdminEmails(process.env.ADMIN_EMAILS).length > 0;
  if (!extracted || extracted.token.split('.').length !== 3) {
    res.json({ isAdmin: false, method: 'none', allowlistConfigured });
    return;
  }
  const verified = await verifyFirebaseIdToken(extracted.token);
  if (!verified) {
    res.status(401).json({ isAdmin: false, method: 'none', allowlistConfigured });
    return;
  }
  res.json({
    isAdmin: verified.role === 'admin',
    method: verified.adminMethod || 'none',
    allowlistConfigured,
  });
});

authRouter.get('/api/auth/admin-session', requireAdmin, (req: AuthRequest, res) => {
  res.json({
    authenticated: true,
    role: 'admin',
    adminMethod: req.authUser?.adminMethod || 'passcode',
    uid: req.authUser?.uid || 'admin-root',
    email: req.authUser?.email || 'admin@edubridge.local',
  });
});

export function resetAdminSetupTokenForTests(): void {
  oneTimeSetupTokenConsumed = false;
}
