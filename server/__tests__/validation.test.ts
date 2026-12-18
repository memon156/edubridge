import { describe, expect, it } from 'vitest';
import { resolveSessionSecret } from '../config/env';
import { hashPassword, verifyAdminPasscode, verifyPassword } from '../middleware/auth';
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
  it('validates emails, passwords, recovery PINs, safe IDs, and HTTP URLs', () => {
    expect(isValidEmail('student@edubridge.pk')).toBe(true);
    expect(isValidEmail('invalid-email')).toBe(false);
    expect(isValidEmail(123)).toBe(false);

    expect(isValidPassword('secret12')).toBe(true);
    expect(isValidPassword('123')).toBe(false);

    expect(isValidRecoveryPin('')).toBe(true);
    expect(isValidRecoveryPin('1234')).toBe(true);
    expect(isValidRecoveryPin('12')).toBe(false);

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

describe('server auth hashing and production SESSION_SECRET guard', () => {
  it('hashes and verifies passwords with per-user salts using scrypt', () => {
    const hash1 = hashPassword('Matric2026!');
    const hash2 = hashPassword('Matric2026!');
    expect(hash1).not.toBe(hash2);
    expect(verifyPassword('Matric2026!', hash1)).toBe(true);
    expect(verifyPassword('WrongPass', hash1)).toBe(false);
  });

  it('verifies admin passcode against env or stored hash in constant time', () => {
    expect(verifyAdminPasscode('AdminSecret99', 'AdminSecret99', null)).toBe(true);
    expect(verifyAdminPasscode('WrongSecret', 'AdminSecret99', null)).toBe(false);
    const storedHash = hashPassword('LocalAdmin2026');
    expect(verifyAdminPasscode('LocalAdmin2026', '', storedHash)).toBe(true);
    expect(verifyAdminPasscode('BadLocalPass', '', storedHash)).toBe(false);
  });

  it('rejects weak SESSION_SECRET, enforces strict mode, and safely generates fallback secret when unset', () => {
    expect(() => resolveSessionSecret({ isProduction: true, envSecret: 'short-secret' })).toThrow(/SESSION_SECRET/);
    expect(() => resolveSessionSecret({ isProduction: true, envSecret: '', strict: true })).toThrow(/SESSION_SECRET/);
    const generated = resolveSessionSecret({ isProduction: true, envSecret: '' });
    expect(generated.length).toBeGreaterThanOrEqual(32);
    const prodSecret = 'a-very-strong-production-secret-at-least-32-chars';
    expect(resolveSessionSecret({ isProduction: true, envSecret: prodSecret })).toBe(prodSecret);
  });
});
