import { GoogleGenAI } from '@google/genai';
import { GEMINI_FALLBACK_MODEL, GEMINI_MODEL, GEMINI_TIMEOUT_MS } from '../config/env';
import { logger } from '../utils/logger';

let primaryModelCooldownUntil = 0;

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: GEMINI_TIMEOUT_MS,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isDailyQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /requests per day|PerDay|per_day|limit:\s*20|limit:\s*0|billing/i.test(msg);
}

export function isLongRateLimitRetry(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (!/429|RESOURCE_EXHAUSTED|Rate limit|Too Many Requests/i.test(msg)) return false;
  if (/per minute on Free Tier/i.test(msg)) return true;
  const retryMatch = msg.match(/retry in\s+([\d.]+)s/i);
  if (retryMatch && Number(retryMatch[1]) >= 5) return true;
  return false;
}

export function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('Too Many Requests') ||
    msg.includes('Rate limit') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('timeout') ||
    msg.includes('Timeout') ||
    msg.includes('aborted') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET') ||
    msg.includes('fetch failed')
  );
}

export function isFallbackWorthyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    isTransientGeminiError(err) ||
    msg.includes('Empty stream') ||
    msg.includes('404') ||
    msg.includes('NOT_FOUND')
  );
}

export function computeCooldownMs(err: unknown): number {
  if (isDailyQuotaError(err)) {
    return 6 * 60 * 60_000;
  }
  return 120_000;
}

export function formatBilingualGeminiError(err: unknown): { status: number; message: string } {
  const rawMsg = err instanceof Error ? err.message : String(err || 'Gemini request failed.');
  const isRateLimit =
    rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('Too Many Requests');
  const isBusy =
    rawMsg.includes('503') ||
    rawMsg.includes('UNAVAILABLE') ||
    rawMsg.includes('high demand') ||
    rawMsg.includes('overloaded');
  const isAuthErr =
    rawMsg.includes('403') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID');
  const isTimeout = /timeout|timed out|aborted|ETIMEDOUT/i.test(rawMsg);
  const isDailyQuota = isDailyQuotaError(err);
  const retryMatch = rawMsg.match(/retry in\s+([\d.]+)s/i);
  const retrySecs = retryMatch ? Math.max(5, Math.ceil(Number(retryMatch[1]))) : 20;

  const status = isRateLimit ? 429 : isBusy ? 503 : isAuthErr ? 403 : isTimeout ? 504 : 502;
  const message = isAuthErr
    ? 'AI service credentials could not be verified right now. / اے آئی سروس کی تصدیق اس وقت ممکن نہیں، براہِ کرم بعد میں دوبارہ کوشش کریں۔'
    : isRateLimit
    ? isDailyQuota
      ? 'AI Tutor daily limit has been reached. Please try again later or review offline notes. / اے آئی ٹیوٹر کی آج کی حد پوری ہو گئی ہے، براہِ کرم بعد میں کوشش کریں یا آف لائن نوٹس دیکھیں۔'
      : `AI Tutor is busy (rate limit). Please wait ~${retrySecs}s and click Retry. / اے آئی ٹیوٹر مصروف ہے، تقریباً ${retrySecs} سیکنڈ انتظار کر کے دوبارہ کوشش کریں۔`
    : isBusy || isTimeout
    ? 'AI Tutor servers are temporarily busy. Please try again in a few seconds. / اے آئی سرورز فی الحال مصروف ہیں، براہِ کرم چند سیکنڈ بعد دوبارہ کوشش کریں۔'
    : 'Unable to complete the AI request right now. Please click Retry. / اس وقت اے آئی جواب مکمل نہیں ہو سکا، براہِ کرم دوبارہ کوشش کریں۔';

  return { status, message };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function computeBackoffDelayMs(attempt: number): number {
  const baseMs = 600 * Math.pow(2, attempt);
  const jitterMs = Math.floor(Math.random() * 300);
  return Math.min(4_500, baseMs + jitterMs);
}

export async function withExponentialBackoff<T>(
  operation: () => Promise<T>,
  opts?: { maxRetries?: number; modelName?: string }
): Promise<T> {
  const maxRetries = opts?.maxRetries ?? 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      const shouldRetry =
        attempt < maxRetries &&
        isTransientGeminiError(err) &&
        !isDailyQuotaError(err) &&
        !isLongRateLimitRetry(err);
      if (!shouldRetry) {
        throw err;
      }
      const delayMs = computeBackoffDelayMs(attempt);
      logger.warn('gemini_transient_retry', {
        model: opts?.modelName,
        attempt: attempt + 1,
        delayMs,
        reason: err instanceof Error ? err.message : String(err),
      });
      await sleep(delayMs);
    }
  }

  throw lastError;
}

export function getPreferredPrimaryModel(): string {
  return Date.now() < primaryModelCooldownUntil ? GEMINI_FALLBACK_MODEL : GEMINI_MODEL;
}

export function markPrimaryModelCooldown(err: unknown): void {
  primaryModelCooldownUntil = Date.now() + computeCooldownMs(err);
}

export function extractInteractionText(interaction: { output_text?: string; steps?: Array<unknown> }): string {
  const direct = typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
  if (direct) return direct;
  if (!Array.isArray(interaction.steps)) return '';
  const collected: string[] = [];
  for (const step of interaction.steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: unknown; content?: unknown };
    if (s.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block && typeof block === 'object' && (block as { type?: unknown }).type === 'text') {
          const t = (block as { text?: unknown }).text;
          if (typeof t === 'string' && t.trim()) collected.push(t.trim());
        }
      }
    }
  }
  return collected.join('\n').trim();
}

export async function generateWithFallback(
  ai: GoogleGenAI,
  params: {
    input: unknown;
    system_instruction?: string;
    thinkingLevel?: 'low' | 'medium';
    response_format?: {
      type: 'text';
      mime_type: 'application/json';
      schema?: Record<string, unknown>;
    };
  }
) {
  const primaryModel = getPreferredPrimaryModel();
  const buildRequest = (modelName: string) => ({
    model: modelName,
    store: false as const,
    input: params.input as string,
    ...(params.system_instruction ? { system_instruction: params.system_instruction } : {}),
    ...(params.response_format ? { response_format: params.response_format } : {}),
    ...(modelName === 'gemini-helium' || modelName === 'gemini-4-hydrogen'
      ? { generation_config: { thinking_level: params.thinkingLevel || ('low' as const) } }
      : {}),
  });

  const primaryRetries = primaryModel !== GEMINI_FALLBACK_MODEL ? 0 : 1;

  try {
    return await withExponentialBackoff(
      () => ai.interactions.create(buildRequest(primaryModel)),
      { maxRetries: primaryRetries, modelName: primaryModel }
    );
  } catch (primaryErr: unknown) {
    if (primaryModel !== GEMINI_FALLBACK_MODEL && isFallbackWorthyError(primaryErr)) {
      markPrimaryModelCooldown(primaryErr);
      logger.warn('gemini_fallback_model', {
        fromModel: primaryModel,
        toModel: GEMINI_FALLBACK_MODEL,
        reason: primaryErr instanceof Error ? primaryErr.message : String(primaryErr),
      });
      return await withExponentialBackoff(
        () => ai.interactions.create(buildRequest(GEMINI_FALLBACK_MODEL)),
        { maxRetries: 1, modelName: GEMINI_FALLBACK_MODEL }
      );
    }
    throw primaryErr;
  }
}
