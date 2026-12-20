export const PDF_CACHE_NAME = 'edubridge-pdfs-v3';
const LOW_BANDWIDTH_KEY = 'edubridge_low_bandwidth_pdf';
const LITE_MODE_KEY = 'edubridge_lite_mode';
const LOW_BANDWIDTH_PROMPT_DISMISSED_KEY = 'edubridge_low_bandwidth_prompt_dismissed';

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

export interface CachedPdfEntry {
  url: string;
  sizeBytes: number;
  cachedAt: string;
}

export function applyLowBandwidthDocumentFlag(enabled: boolean): void {
  if (typeof document === 'undefined') return;
  if (enabled) {
    document.documentElement.setAttribute('data-low-bandwidth', 'true');
  } else {
    document.documentElement.removeAttribute('data-low-bandwidth');
  }
}

export function applyLiteModeDocumentFlag(enabled: boolean): void {
  if (typeof document === 'undefined') return;
  if (enabled) {
    document.documentElement.setAttribute('data-lite-mode', 'true');
  } else {
    document.documentElement.removeAttribute('data-lite-mode');
  }
}

export function isLiteMode(): boolean {
  try {
    return localStorage.getItem(LITE_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLiteModePreference(enabled: boolean): void {
  try {
    localStorage.setItem(LITE_MODE_KEY, enabled ? '1' : '0');
    applyLiteModeDocumentFlag(enabled);
    window.dispatchEvent(new CustomEvent('edubridge:lite-mode-changed', { detail: enabled }));
  } catch {
    applyLiteModeDocumentFlag(enabled);
  }
}

export function hasLowBandwidthPreference(): boolean {
  try {
    return localStorage.getItem(LOW_BANDWIDTH_KEY) !== null;
  } catch {
    return false;
  }
}

export function isLowBandwidthMode(): boolean {
  try {
    return localStorage.getItem(LOW_BANDWIDTH_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLowBandwidthMode(enabled: boolean): void {
  try {
    localStorage.setItem(LOW_BANDWIDTH_KEY, enabled ? '1' : '0');
    applyLowBandwidthDocumentFlag(enabled);
    window.dispatchEvent(new CustomEvent('edubridge:low-bandwidth-changed', { detail: enabled }));
  } catch {
    applyLowBandwidthDocumentFlag(enabled);
  }
}

export function detectSlowConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (!conn) return false;
  if (conn.saveData === true) return true;
  const t = (conn.effectiveType || '').toLowerCase();
  return t === 'slow-2g' || t === '2g' || t === '3g';
}

export function isLowBandwidthSuggestionDismissed(): boolean {
  try {
    return localStorage.getItem(LOW_BANDWIDTH_PROMPT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissLowBandwidthSuggestion(): void {
  try {
    localStorage.setItem(LOW_BANDWIDTH_PROMPT_DISMISSED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function normalizeCacheUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  try {
    const u = new URL(rawUrl, window.location.origin);
    if (u.origin === window.location.origin) {
      u.searchParams.delete('mode');
      u.searchParams.delete('download');
      return `${u.pathname}${u.search}`;
    }
    return rawUrl;
  } catch {
    return rawUrl.replace(/[?&](mode=low-bandwidth|download=1)/g, '');
  }
}

export function isSameOriginPdfUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  if (
    rawUrl.startsWith('/assets/') ||
    rawUrl.startsWith('/api/papers/file/') ||
    rawUrl.startsWith('/api/textbooks/file/') ||
    rawUrl.startsWith('/api/notes/file/')
  ) {
    return true;
  }
  return false;
}

export function isFirebaseStoragePdfUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl, typeof window !== 'undefined' ? window.location.origin : 'https://localhost');
    const host = parsed.hostname.toLowerCase();
    return host === 'firebasestorage.googleapis.com' || host === 'storage.googleapis.com';
  } catch {
    return false;
  }
}

export function isCacheablePdfUrl(rawUrl?: string): boolean {
  return isSameOriginPdfUrl(rawUrl) || isFirebaseStoragePdfUrl(rawUrl);
}

export function getPdfDeliveryUrl(rawUrl: string, lowBandwidth = isLowBandwidthMode()): string {
  if (!rawUrl) return rawUrl;
  if (
    lowBandwidth &&
    (rawUrl.startsWith('/api/papers/file/') ||
      rawUrl.startsWith('/api/textbooks/file/') ||
      rawUrl.startsWith('/api/notes/file/'))
  ) {
    return rawUrl.includes('?') ? `${rawUrl}&mode=low-bandwidth` : `${rawUrl}?mode=low-bandwidth`;
  }
  return rawUrl;
}

export function getPdfDownloadUrl(rawUrl: string): string {
  if (!rawUrl) return rawUrl;
  const clean = normalizeCacheUrl(rawUrl);
  if (
    clean.startsWith('/api/papers/file/') ||
    clean.startsWith('/api/textbooks/file/') ||
    clean.startsWith('/api/notes/file/')
  ) {
    return clean.includes('?') ? `${clean}&download=1` : `${clean}?download=1`;
  }
  return clean;
}

export async function isPdfCachedOffline(rawUrl?: string): Promise<boolean> {
  if (!rawUrl || !isSameOriginPdfUrl(rawUrl) || typeof window === 'undefined' || !('caches' in window)) {
    return false;
  }
  try {
    const cache = await caches.open(PDF_CACHE_NAME);
    const key = normalizeCacheUrl(rawUrl);
    const hit = await cache.match(key);
    return Boolean(hit);
  } catch {
    return false;
  }
}

export const MAX_OFFLINE_CACHE_PDF_BYTES = 150 * 1024 * 1024;

export async function cachePdfOffline(rawUrl: string): Promise<{ ok: boolean; bytes?: number; error?: string }> {
  if (!isSameOriginPdfUrl(rawUrl)) {
    return { ok: false, error: 'External portal links cannot be cached inside the browser; open the portal directly.' };
  }
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { ok: false, error: 'Offline cache storage is not available in this browser.' };
  }
  try {
    const cleanUrl = normalizeCacheUrl(rawUrl);

    try {
      const headRes = await fetch(cleanUrl, { method: 'HEAD', credentials: 'same-origin' });
      const headLen = Number(headRes.headers.get('content-length') || 0);
      if (Number.isFinite(headLen) && headLen > MAX_OFFLINE_CACHE_PDF_BYTES) {
        const mb = (headLen / (1024 * 1024)).toFixed(1);
        return {
          ok: false,
          error: `This textbook is ${mb} MB, which exceeds the 150 MB browser offline cache limit. Stream it inline or use Download PDF instead.`,
        };
      }
    } catch {
      // Proceed to GET if HEAD is blocked
    }

    const res = await fetch(cleanUrl, { credentials: 'same-origin' });
    if (!res.ok) {
      return { ok: false, error: `Download failed (${res.status}).` };
    }
    const contentLength = Number(res.headers.get('content-length') || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_OFFLINE_CACHE_PDF_BYTES) {
      try {
        await res.body?.cancel();
      } catch {
        // ignore abort
      }
      const mb = (contentLength / (1024 * 1024)).toFixed(1);
      return {
        ok: false,
        error: `This textbook is ${mb} MB, which exceeds the 150 MB browser offline cache limit. Stream it inline or use Download PDF instead.`,
      };
    }

    const headers = new Headers(res.headers);
    headers.set('x-edubridge-cached-at', new Date().toISOString());

    const cache = await caches.open(PDF_CACHE_NAME);
    if (contentLength > 0 && res.body) {
      headers.set('x-edubridge-bytes', String(contentLength));
      headers.set('content-length', String(contentLength));
      const streamedRes = new Response(res.body, {
        status: 200,
        statusText: 'OK',
        headers,
      });
      await cache.put(cleanUrl, streamedRes);
      return { ok: true, bytes: contentLength };
    }

    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_OFFLINE_CACHE_PDF_BYTES) {
      return {
        ok: false,
        error: 'This textbook exceeds the 150 MB browser offline cache limit. Stream it inline or use Download PDF instead.',
      };
    }
    headers.set('x-edubridge-bytes', String(buf.byteLength));
    headers.set('content-length', String(buf.byteLength));
    const storedRes = new Response(buf, {
      status: 200,
      statusText: 'OK',
      headers,
    });
    await cache.put(cleanUrl, storedRes);
    return { ok: true, bytes: buf.byteLength };
  } catch (err: unknown) {
    const name = (err as { name?: string })?.name || '';
    const msg = err instanceof Error ? err.message : '';
    if (name === 'QuotaExceededError' || /quota|storage.*full/i.test(msg)) {
      return {
        ok: false,
        error: 'Device storage is full. Open Saved Offline to remove older items and free up space.',
      };
    }
    return { ok: false, error: msg || 'Unable to save PDF offline.' };
  }
}

export async function removePdfFromOfflineCache(rawUrl: string): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await caches.open(PDF_CACHE_NAME);
    await cache.delete(normalizeCacheUrl(rawUrl));
  } catch {
    // ignore
  }
}

export async function listOfflineCachedPdfs(): Promise<CachedPdfEntry[]> {
  if (typeof window === 'undefined' || !('caches' in window)) return [];
  try {
    const cache = await caches.open(PDF_CACHE_NAME);
    const keys = await cache.keys();
    const out: CachedPdfEntry[] = [];
    for (const req of keys) {
      const res = await cache.match(req);
      if (!res) continue;
      const bytesHdr = Number(res.headers.get('x-edubridge-bytes') || res.headers.get('content-length') || 0);
      const cachedAt = res.headers.get('x-edubridge-cached-at') || new Date().toISOString();
      const pathname = new URL(req.url).pathname;
      out.push({
        url: pathname,
        sizeBytes: Number.isFinite(bytesHdr) ? bytesHdr : 0,
        cachedAt,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function clearAllOfflineCachedPdfs(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    await caches.delete(PDF_CACHE_NAME);
  } catch {
    // ignore
  }
}
