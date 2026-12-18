import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

const portFlagIdx = process.argv.indexOf('--port');
const cliPort = portFlagIdx !== -1 ? Number(process.argv[portFlagIdx + 1]) : NaN;
const envPort =
  process.env.NGINX_PORT && process.env.PORT === process.env.NGINX_PORT
    ? Number(process.env.DEFAULT_APP_PORT || 3000)
    : Number(process.env.PORT || 3000);

export const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : envPort;
export const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const STORE_PATH = path.join(DATA_DIR, 'store.json');
export const PDF_JOBS_PATH = path.join(DATA_DIR, 'pdf-jobs.json');

export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'papers');
export const PAPERS_TMP_DIR = path.resolve(UPLOAD_DIR, '.tmp');
export const TEXTBOOK_DIR = path.resolve(process.cwd(), 'uploads', 'textbooks');
export const TEXTBOOK_TMP_DIR = path.resolve(TEXTBOOK_DIR, '.tmp');
export const NOTES_DIR = path.resolve(process.cwd(), 'uploads', 'notes');
export const CHUNKS_ROOT = path.resolve(process.cwd(), 'uploads', '.chunks');

export const MAX_TEXTBOOK_PDF_BYTES = 500 * 1024 * 1024; // 500 MB
export const MAX_DIRECT_PDF_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_PDF_JOB_RETRIES = 3;
export const PDF_RETRY_DELAYS_MS = [5_000, 15_000, 45_000] as const;

export const SESSION_COOKIE_NAME = 'eb_session';

export const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-4-hydrogen').trim() || 'gemini-4-hydrogen';
export const GEMINI_FALLBACK_MODEL =
  (process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
export const GEMINI_TIMEOUT_MS = 25_000;

export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter((item) => {
      if (!item) return false;
      try {
        const parsed = new URL(item);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    });
}

export const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);

export function ensureRuntimeDirectories(): void {
  for (const dir of [
    DATA_DIR,
    UPLOAD_DIR,
    PAPERS_TMP_DIR,
    TEXTBOOK_DIR,
    TEXTBOOK_TMP_DIR,
    NOTES_DIR,
    CHUNKS_ROOT,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function resolveSessionSecret(opts?: {
  envSecret?: string;
  isProduction?: boolean;
  dataDir?: string;
  strict?: boolean;
}): string {
  const isProd = opts?.isProduction ?? IS_PRODUCTION;
  const strictMode = opts?.strict ?? process.env.REQUIRE_SESSION_SECRET === 'true';
  const configured = (opts?.envSecret ?? process.env.SESSION_SECRET ?? '').trim();

  if (configured.length >= 32) {
    return configured;
  }

  if (configured.length > 0 && configured.length < 32) {
    throw new Error(
      'FATAL: SESSION_SECRET environment variable must be at least 32 characters when set.'
    );
  }

  if (isProd && strictMode) {
    throw new Error(
      'FATAL: SESSION_SECRET environment variable (minimum 32 characters) must be configured when NODE_ENV=production and REQUIRE_SESSION_SECRET=true.'
    );
  }

  if (isProd) {
    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: 'warn',
        event: 'session_secret_auto_generated',
        message:
          'SESSION_SECRET is not configured in production; using an auto-generated signing secret. Set SESSION_SECRET (>=32 chars) for multi-instance session persistence.',
      })
    );
  }

  const targetDir = opts?.dataDir ?? DATA_DIR;
  try {
    fs.mkdirSync(targetDir, { recursive: true });
    const secretPath = path.join(targetDir, '.session-secret');
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

export const SESSION_SECRET = resolveSessionSecret();
