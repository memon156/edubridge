import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveSessionSecret } from '../config/env';
import {
  hashPassword,
  signToken,
  verifyAdminPasscode,
  verifyPassword,
  verifyToken,
} from '../middleware/auth';
import { isLongRateLimitRetry } from '../services/gemini';
import { AccountAttemptTracker } from '../services/loginLockout';
import {
  clampInt,
  hasPdfMagicHeader,
  isValidEmail,
  isValidHttpUrl,
  isValidPassword,
  isValidPdfExtension,
  isValidPdfMimeType,
  isValidRecoveryPin,
  isValidSafeId,
  sanitizePdfFilename,
  validateBoundedString,
} from '../utils/validation';

describe('server input validation helpers', () => {
  it('validates emails, passwords (min 8), recovery PINs (min 8), safe IDs, and HTTP URLs', () => {
    expect(isValidEmail('student@edubridge.pk')).toBe(true);
    expect(isValidEmail('invalid-email')).toBe(false);
    expect(isValidEmail(123)).toBe(false);

    expect(isValidPassword('secret1234')).toBe(true);
    expect(isValidPassword('short77')).toBe(false);

    expect(isValidRecoveryPin('')).toBe(true);
    expect(isValidRecoveryPin('12345678')).toBe(true);
    expect(isValidRecoveryPin('1234')).toBe(false);
    expect(isValidRecoveryPin('1234', 4)).toBe(true);

    expect(isValidSafeId('paper-123_abc')).toBe(true);
    expect(isValidSafeId('../etc/passwd')).toBe(false);

    expect(isValidHttpUrl('https://sindhboard.edu.pk/paper.pdf')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
  });

  it('validates and clamps bounded strings and integers', () => {
    expect(validateBoundedString('  Biology Chapter 1  ', { max: 50 })).toBe('Biology Chapter 1');
    expect(validateBoundedString('   ', { max: 50 })).toBeNull();
    expect(validateBoundedString('abcdef', { max: 3 })).toBeNull();

    expect(clampInt('999', 5, 200, 25)).toBe(200);
    expect(clampInt('2', 5, 200, 25)).toBe(5);
    expect(clampInt('abc', 5, 200, 25)).toBe(25);
  });

  it('validates PDF extensions, MIME types, magic %PDF- headers, and sanitizes filenames', () => {
    expect(isValidPdfExtension('Biology_Class_10.pdf')).toBe(true);
    expect(isValidPdfExtension('malware.exe')).toBe(false);

    expect(isValidPdfMimeType('application/pdf')).toBe(true);
    expect(isValidPdfMimeType('text/html')).toBe(false);

    expect(hasPdfMagicHeader(Buffer.from('%PDF-1.7\n'))).toBe(true);
    expect(hasPdfMagicHeader(Buffer.from('<html>not pdf</html>'))).toBe(false);

    expect(sanitizePdfFilename('../../etc/Class 10 Bio!.pdf')).toBe('Class_10_Bio_.pdf');
    expect(sanitizePdfFilename('notes_without_ext', 'fallback.pdf')).toBe('notes_without_ext.pdf');
    expect(sanitizePdfFilename('...', 'fallback.pdf')).toBe('fallback.pdf');
  });
});

describe('server auth hashing, token verification, and production SESSION_SECRET guard', () => {
  it('hashes and verifies passwords asynchronously with per-user salts using scrypt', async () => {
    const hash1 = await hashPassword('Matric2026!');
    const hash2 = await hashPassword('Matric2026!');
    expect(hash1).not.toBe(hash2);
    expect(await verifyPassword('Matric2026!', hash1)).toBe(true);
    expect(await verifyPassword('WrongPass', hash1)).toBe(false);
    expect(await verifyPassword('Matric2026!', 'malformed-hash')).toBe(false);
  });

  it('verifies admin passcode against env or stored hash in constant time', async () => {
    expect(await verifyAdminPasscode('AdminSecret99', 'AdminSecret99', null)).toBe(true);
    expect(await verifyAdminPasscode('WrongSecret', 'AdminSecret99', null)).toBe(false);
    const storedHash = await hashPassword('LocalAdmin2026');
    expect(await verifyAdminPasscode('LocalAdmin2026', '', storedHash)).toBe(true);
    expect(await verifyAdminPasscode('BadLocalPass', '', storedHash)).toBe(false);
  });

  it('signs and verifies tokens while rejecting expired, tampered, and revoked-version tokens', () => {
    const testSecret = 'test-signing-secret-must-be-at-least-32-chars';
    const token = signToken(
      { uid: 'student-1', email: 'ali@edubridge.pk', role: 'student', tv: 2 },
      { secret: testSecret, ttlMs: 60_000 }
    );

    const verified = verifyToken(token, {
      secret: testSecret,
      resolveTokenVersion: () => 2,
    });
    expect(verified).not.toBeNull();
    expect(verified?.uid).toBe('student-1');
    expect(verified?.tv).toBe(2);

    // Expiry check
    expect(
      verifyToken(token, {
        secret: testSecret,
        now: Date.now() + 120_000,
        resolveTokenVersion: () => 2,
      })
    ).toBeNull();

    // Tampered payload check
    const [enc, sig] = token.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({ uid: 'student-1', email: 'ali@edubridge.pk', role: 'admin', tv: 2, exp: Date.now() + 60_000 })
    ).toString('base64url');
    expect(verifyToken(`${tamperedPayload}.${sig}`, { secret: testSecret, resolveTokenVersion: () => 2 })).toBeNull();

    // Tampered signature check
    const flippedSig = `${sig.slice(0, -1)}${sig.endsWith('a') ? 'b' : 'a'}`;
    expect(verifyToken(`${enc}.${flippedSig}`, { secret: testSecret, resolveTokenVersion: () => 2 })).toBeNull();

    // Bumped tokenVersion check (e.g., after logout or password change)
    expect(
      verifyToken(token, {
        secret: testSecret,
        resolveTokenVersion: () => 3,
      })
    ).toBeNull();
  });

  it('always fails fast in production if SESSION_SECRET is missing or shorter than 32 characters, unless managed Cloud Run fallback applies', () => {
    expect(() => resolveSessionSecret({ isProduction: true, envSecret: '' })).toThrow(/SESSION_SECRET/);
    expect(() => resolveSessionSecret({ isProduction: true, envSecret: 'short-secret' })).toThrow(/SESSION_SECRET/);
    const prodSecret = 'a-very-strong-production-secret-at-least-32-chars';
    expect(resolveSessionSecret({ isProduction: true, envSecret: prodSecret })).toBe(prodSecret);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-secret-test-'));
    try {
      const fallbackSecret = resolveSessionSecret({
        isProduction: true,
        envSecret: '',
        allowCloudRunFallback: true,
        dataDir: tmpDir,
      });
      expect(fallbackSecret.length).toBeGreaterThanOrEqual(64);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('AccountAttemptTracker backoff and 15-minute lockout', () => {
  const trackers: AccountAttemptTracker[] = [];
  afterEach(() => {
    while (trackers.length) {
      trackers.pop()?.stop();
    }
  });

  it('applies exponential backoff and locks for 15 minutes after 5 failures', () => {
    const tracker = new AccountAttemptTracker(60_000);
    trackers.push(tracker);
    const t0 = 1_700_000_000_000;

    expect(tracker.check('login:test@pk.edu', t0).allowed).toBe(true);

    // Failure 1 -> 1s backoff
    tracker.recordFailure('login:test@pk.edu', t0);
    expect(tracker.check('login:test@pk.edu', t0 + 500).allowed).toBe(false);
    expect(tracker.check('login:test@pk.edu', t0 + 1_100).allowed).toBe(true);

    // Failures 2, 3, 4
    tracker.recordFailure('login:test@pk.edu', t0 + 1_200); // 2s
    tracker.recordFailure('login:test@pk.edu', t0 + 3_500); // 4s
    tracker.recordFailure('login:test@pk.edu', t0 + 8_000); // 8s
    expect(tracker.check('login:test@pk.edu', t0 + 12_000).allowed).toBe(false);
    expect(tracker.check('login:test@pk.edu', t0 + 16_500).allowed).toBe(true);

    // Failure 5 -> 15 minute lock
    const lockRec = tracker.recordFailure('login:test@pk.edu', t0 + 17_000);
    expect(lockRec.lockedUntil).toBe(t0 + 17_000 + 15 * 60 * 1000);
    const lockedCheck = tracker.check('login:test@pk.edu', t0 + 20_000);
    expect(lockedCheck.allowed).toBe(false);
    expect(lockedCheck.locked).toBe(true);

    // After 15 minutes, account unlocks cleanly
    expect(tracker.check('login:test@pk.edu', t0 + 17_000 + 15 * 60 * 1000 + 1).allowed).toBe(true);

    // Success resets failure counter
    tracker.recordFailure('login:reset@pk.edu', t0);
    tracker.recordSuccess('login:reset@pk.edu');
    expect(tracker.check('login:reset@pk.edu', t0 + 100).allowed).toBe(true);
  });
});

describe('Gemini long rate-limit retry guard', () => {
  it('flags Free Tier 429 errors with long retry delays for immediate fallback', () => {
    expect(
      isLongRateLimitRetry(
        new Error('429 Rate limit exceeded for model gemini-4-hydrogen (limit: 5 requests per minute on Free Tier). Please retry in 36s.')
      )
    ).toBe(true);
    expect(isLongRateLimitRetry(new Error('429 RESOURCE_EXHAUSTED Please retry in 12s'))).toBe(true);
    expect(isLongRateLimitRetry(new Error('429 Too Many Requests. Please retry in 1s'))).toBe(false);
    expect(isLongRateLimitRetry(new Error('503 UNAVAILABLE'))).toBe(false);
  });
});
