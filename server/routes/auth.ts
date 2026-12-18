import crypto from 'crypto';
import { Router } from 'express';
import {
  type AuthRequest,
  clearSessionCookie,
  extractAuthToken,
  hashPassword,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  signToken,
  verifyAdminPasscode,
  verifyPassword,
  verifyToken,
} from '../middleware/auth';
import { rateLimitAuth } from '../middleware/rateLimit';
import { readStore, serializeUser, type StoredUser, writeStore } from '../services/store';
import {
  isValidEmail,
  isValidPassword,
  isValidRecoveryPin,
  validateBoundedString,
} from '../utils/validation';

export const authRouter = Router();

authRouter.post('/api/auth/register', rateLimitAuth, (req, res) => {
  const { email, password, name, classLevel, board, recoveryPin } = req.body || {};
  if (!isValidEmail(email) || !isValidPassword(password, 6, 128)) {
    res.status(400).json({ error: 'Valid email and password (6–128 chars) are required.' });
    return;
  }
  if (!isValidRecoveryPin(recoveryPin)) {
    res.status(400).json({ error: 'Recovery PIN must be 4–32 characters if provided.' });
    return;
  }
  const cleanPin = typeof recoveryPin === 'string' ? recoveryPin.trim() : '';

  const normalizedEmail = email.trim().toLowerCase();
  const store = readStore();
  if (store.users.some((u) => u.email === normalizedEmail)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const now = new Date().toISOString();
  const cleanName = validateBoundedString(name, { min: 1, max: 80 }) || 'Student';
  const cleanBoard = validateBoundedString(board, { min: 2, max: 60 }) || 'BISE Hyderabad';

  const user: StoredUser = {
    id: crypto.randomUUID(),
    email: normalizedEmail,
    name: cleanName,
    role: 'student',
    passwordHash: hashPassword(password),
    ...(cleanPin ? { recoveryHash: hashPassword(cleanPin) } : {}),
    classLevel: classLevel === '10' ? '10' : '9',
    board: cleanBoard,
    createdAt: now,
    updatedAt: now,
    state: {},
  };
  store.users.push(user);
  writeStore(store);

  const token = signToken({ uid: user.id, email: user.email, role: user.role });
  setSessionCookie(req, res, token);
  res.status(201).json({
    token,
    user: serializeUser(user),
  });
});

authRouter.post('/api/auth/login', rateLimitAuth, (req, res) => {
  const { email, password } = req.body || {};
  if (!isValidEmail(email) || typeof password !== 'string' || password.length === 0 || password.length > 128) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  const store = readStore();
  const user = store.users.find((u) => u.email === normalizedEmail);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const token = signToken({ uid: user.id, email: user.email, role: user.role });
  setSessionCookie(req, res, token);
  res.json({
    token,
    user: serializeUser(user),
    state: user.state,
  });
});

authRouter.get('/api/auth/me', (req, res) => {
  const extracted = extractAuthToken(req);
  if (!extracted) {
    res.json({ authenticated: false, user: null, storageMode: 'express-json-offline-sync' });
    return;
  }
  const payload = verifyToken(extracted.token);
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
  const refreshedToken = signToken({ uid: user.id, email: user.email, role: user.role });
  setSessionCookie(req, res, refreshedToken);
  res.json({
    authenticated: true,
    token: refreshedToken,
    user: serializeUser(user),
    state: user.state,
    storageMode: 'express-json-offline-sync',
  });
});

authRouter.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

authRouter.post('/api/auth/recover-password', rateLimitAuth, (req, res) => {
  const { email, recoveryPin, newPassword } = req.body || {};
  if (
    !isValidEmail(email) ||
    typeof recoveryPin !== 'string' ||
    recoveryPin.trim().length < 4 ||
    recoveryPin.trim().length > 32 ||
    !isValidPassword(newPassword, 6, 128)
  ) {
    res.status(400).json({
      error: 'Valid email, recovery PIN (4–32 chars), and new password (6–128 chars) are required.',
    });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const store = readStore();
  const idx = store.users.findIndex((u) => u.email === normalizedEmail);
  const user = idx !== -1 ? store.users[idx] : null;
  if (!user || !user.recoveryHash || !verifyPassword(recoveryPin.trim(), user.recoveryHash)) {
    res.status(401).json({ error: 'Invalid email or recovery PIN.' });
    return;
  }

  store.users[idx].passwordHash = hashPassword(newPassword);
  store.users[idx].updatedAt = new Date().toISOString();
  writeStore(store);

  const token = signToken({ uid: user.id, email: user.email, role: user.role });
  setSessionCookie(req, res, token);
  res.json({
    ok: true,
    token,
    user: serializeUser(store.users[idx]),
    state: store.users[idx].state,
  });
});

authRouter.post('/api/auth/change-password', requireAuth, rateLimitAuth, (req: AuthRequest, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (
    typeof currentPassword !== 'string' ||
    currentPassword.length === 0 ||
    !isValidPassword(newPassword, 6, 128)
  ) {
    res.status(400).json({ error: 'Current password and new password (6–128 chars) are required.' });
    return;
  }
  const store = readStore();
  const idx = store.users.findIndex((u) => u.id === req.authUser?.uid);
  if (idx === -1) {
    res.status(404).json({ error: 'User profile not found.' });
    return;
  }
  if (!verifyPassword(currentPassword, store.users[idx].passwordHash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  store.users[idx].passwordHash = hashPassword(newPassword);
  store.users[idx].updatedAt = new Date().toISOString();
  writeStore(store);
  res.json({ ok: true });
});

authRouter.post('/api/auth/recovery-pin', requireAuth, rateLimitAuth, (req: AuthRequest, res) => {
  const { currentPassword, recoveryPin } = req.body || {};
  if (
    typeof currentPassword !== 'string' ||
    currentPassword.length === 0 ||
    typeof recoveryPin !== 'string' ||
    recoveryPin.trim().length < 4 ||
    recoveryPin.trim().length > 32
  ) {
    res.status(400).json({ error: 'Current password and recovery PIN (4–32 chars) are required.' });
    return;
  }
  const store = readStore();
  const idx = store.users.findIndex((u) => u.id === req.authUser?.uid);
  if (idx === -1) {
    res.status(404).json({ error: 'User profile not found.' });
    return;
  }
  if (!verifyPassword(currentPassword, store.users[idx].passwordHash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  store.users[idx].recoveryHash = hashPassword(recoveryPin.trim());
  store.users[idx].updatedAt = new Date().toISOString();
  writeStore(store);
  res.json({ ok: true, hasRecoveryPin: true });
});

authRouter.get('/api/auth/admin-status', (_req, res) => {
  const store = readStore();
  const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  res.json({
    configured: envConfigured || Boolean(store.adminHash),
    usesEnvPasscode: envConfigured,
  });
});

authRouter.post('/api/auth/admin-bootstrap', rateLimitAuth, (req, res) => {
  const { passcode } = req.body || {};
  if (typeof passcode !== 'string' || passcode.trim().length < 6 || passcode.trim().length > 128) {
    res.status(400).json({ error: 'Passcode must be between 6 and 128 characters.' });
    return;
  }
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    res.status(403).json({ error: 'Admin passcode is managed via server environment.' });
    return;
  }
  const store = readStore();
  if (store.adminHash) {
    res.status(409).json({ error: 'Admin passcode is already claimed.' });
    return;
  }
  store.adminHash = hashPassword(passcode.trim());
  writeStore(store);
  const token = signToken({ uid: 'admin-root', email: 'admin@edubridge.local', role: 'admin' });
  setSessionCookie(req, res, token);
  res.json({ token, role: 'admin' });
});

authRouter.post('/api/auth/admin-login', rateLimitAuth, (req, res) => {
  const { passcode } = req.body || {};
  if (typeof passcode !== 'string' || !passcode || passcode.length > 128) {
    res.status(400).json({ error: 'Admin passcode is required.' });
    return;
  }
  const store = readStore();
  const valid = verifyAdminPasscode(passcode, process.env.ADMIN_PASSCODE, store.adminHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid administrator passcode.' });
    return;
  }
  const token = signToken({ uid: 'admin-root', email: 'admin@edubridge.local', role: 'admin' });
  setSessionCookie(req, res, token);
  res.json({ token, role: 'admin' });
});

authRouter.get('/api/auth/admin-session', requireAdmin, (req: AuthRequest, res) => {
  res.json({
    authenticated: true,
    role: 'admin',
    uid: req.authUser?.uid || 'admin-root',
    email: req.authUser?.email || 'admin@edubridge.local',
  });
});
