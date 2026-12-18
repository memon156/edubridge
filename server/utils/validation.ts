import path from 'path';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;
const SAFE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length <= 160 && EMAIL_RE.test(value.trim());
}

export function isValidPassword(value: unknown, minLen = 8, maxLen = 128): value is string {
  return typeof value === 'string' && value.length >= minLen && value.length <= maxLen;
}

export function isValidRecoveryPin(value: unknown, minLen = 8, maxLen = 32): boolean {
  if (value === undefined || value === null || value === '') return true;
  return typeof value === 'string' && value.trim().length >= minLen && value.trim().length <= maxLen;
}

export function isValidHttpUrl(value: unknown, maxLen = 1000): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidSafeId(value: unknown, minLen = 2, maxLen = 100): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed.length >= minLen && trimmed.length <= maxLen && SAFE_ID_RE.test(trimmed);
}

export function isValidIsoDate(value: unknown): value is string {
  return typeof value === 'string' && SAFE_DATE_RE.test(value.trim());
}

export function validateBoundedString(
  value: unknown,
  opts: { min?: number; max: number; trim?: boolean }
): string | null {
  if (typeof value !== 'string') return null;
  const normalized = opts.trim === false ? value : value.trim();
  const min = opts.min ?? 1;
  if (normalized.length < min || normalized.length > opts.max) return null;
  return normalized;
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function validateEnumValue<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T
): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function isValidPdfExtension(fileName: unknown): boolean {
  if (typeof fileName !== 'string') return false;
  const clean = path.basename(fileName.trim());
  return Boolean(clean) && clean.toLowerCase().endsWith('.pdf') && !clean.startsWith('.');
}

export function isValidPdfMimeType(mimeType: unknown): boolean {
  if (mimeType === undefined || mimeType === null || mimeType === '') return true;
  if (typeof mimeType !== 'string') return false;
  const normalized = mimeType.split(';')[0].trim().toLowerCase();
  return normalized === 'application/pdf' || normalized === 'application/x-pdf';
}

export function hasPdfMagicHeader(buffer: Buffer | Uint8Array): boolean {
  if (!buffer || buffer.length < 5) return false;
  return (
    buffer[0] === 0x25 && // %
    buffer[1] === 0x50 && // P
    buffer[2] === 0x44 && // D
    buffer[3] === 0x46 && // F
    buffer[4] === 0x2d // -
  );
}

export function sanitizePdfFilename(rawName: unknown, fallback = 'document.pdf'): string {
  const raw = typeof rawName === 'string' && rawName.trim() ? rawName.trim() : fallback;
  const base = path.basename(raw).replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
  const trimmed = base.slice(0, 80);
  if (!trimmed || trimmed === '.pdf') {
    const cleanFallback = fallback.toLowerCase().endsWith('.pdf') ? fallback : `${fallback}.pdf`;
    return cleanFallback;
  }
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
}

export function sanitizeQuerySearch(raw: unknown, maxLen = 120): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}
