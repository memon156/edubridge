import crypto from 'crypto';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

function parseCliPort(): number {
  const eqArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (eqArg) {
    const parsed = Number(eqArg.slice('--port='.length));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return NaN;
}

export const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const cliPort = parseCliPort();
const envPort = (() => {
  if (!IS_PRODUCTION && process.env.DEFAULT_APP_PORT) {
    const defaultPort = Number(process.env.DEFAULT_APP_PORT);
    if (Number.isFinite(defaultPort) && defaultPort > 0) return defaultPort;
  }
  if (process.env.NGINX_PORT && process.env.PORT === process.env.NGINX_PORT) {
    return Number(process.env.DEFAULT_APP_PORT || 3000);
  }
  return Number(process.env.PORT || 3000);
})();

export const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : envPort;

export const DATA_DIR = path.resolve(process.env.DATA_DIR?.trim() || path.join(process.cwd(), 'data'));
export const STORE_PATH = path.join(DATA_DIR, 'store.json');
export const PDF_JOBS_PATH = path.join(DATA_DIR, 'pdf-jobs.json');

export function isPotentiallyEphemeralDataDir(opts?: {
  dataDir?: string;
  envDataDir?: string;
  isProduction?: boolean;
  isCloudRun?: boolean;
}): { warn: boolean; reason?: string } {
  const isProd = opts?.isProduction ?? IS_PRODUCTION;
  if (!isProd) return { warn: false };

  const configured = (opts?.envDataDir ?? process.env.DATA_DIR ?? '').trim();
  const target = (opts?.dataDir ?? DATA_DIR).replace(/\\/g, '/');
  const isCloudRun = opts?.isCloudRun ?? Boolean(process.env.K_SERVICE && process.env.K_REVISION);

  if (!configured) {
    return {
      warn: true,
      reason: 'DATA_DIR is not set; using default ./data directory which is ephemeral on container platforms.',
    };
  }
  if (/^\/(tmp|var\/tmp)(\/|$)/.test(target)) {
    return {
      warn: true,
      reason: `DATA_DIR (${target}) points to a temporary directory that will be wiped on restart.`,
    };
  }
  if (isCloudRun && /^\/workspace(\/|$)/.test(target)) {
    return {
      warn: true,
      reason: `DATA_DIR (${target}) points to the Cloud Run container filesystem rather than a persistent volume.`,
    };
  }
  return { warn: false };
}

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

export const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-helium').trim() || 'gemini-helium';
export const GEMINI_FALLBACK_MODEL =
  (process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
export const GEMINI_TIMEOUT_MS = 20_000;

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
  allowCloudRunFallback?: boolean;
}): string {
  const isProd = opts?.isProduction ?? IS_PRODUCTION;
  const configured = (opts?.envSecret ?? process.env.SESSION_SECRET ?? '').trim();

  if (configured.length >= 32) {
    return configured;
  }

  const isCloudRunRuntime =
    opts?.allowCloudRunFallback ??
    (opts?.isProduction === undefined && Boolean(process.env.K_SERVICE && process.env.K_REVISION));

  if (isProd && !isCloudRunRuntime) {
    throw new Error(
      'FATAL: SESSION_SECRET environment variable (minimum 32 characters) must be configured when NODE_ENV=production.'
    );
  }

  if (isProd && isCloudRunRuntime) {
    console.warn(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'warn',
        event: 'session_secret_cloud_run_fallback',
        message:
          'SESSION_SECRET is not set in Cloud Run; using an instance-generated ephemeral secret. Configure SESSION_SECRET (>=32 chars) for persistent multi-instance sessions.',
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
