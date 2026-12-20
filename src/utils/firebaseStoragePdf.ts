import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
  type UploadTask,
} from 'firebase/storage';
import { storage } from '../lib/firebase';
import type { PdfDocumentType } from '../types/edu';
import type { UploadProgressInfo } from './uploadTextbookPdf';

export interface FirebaseStorageUploadResult {
  pdfUrl: string;
  storagePath: string;
  fileSizeBytes: number;
}

export interface FirebaseStorageErrorClassification {
  code: string;
  userMessage: string;
  isConfigurationIssue: boolean;
  isAuthIssue: boolean;
  isCancelled: boolean;
}

export function isFirebaseStorageUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://')) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return host === 'firebasestorage.googleapis.com' || host === 'storage.googleapis.com';
  } catch {
    return false;
  }
}

export type PdfStorageKind = 'firebase-storage' | 'local-disk' | 'external' | 'none';

export function isLocalDiskPdfUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  return (
    trimmed.startsWith('/api/textbooks/file/') ||
    trimmed.startsWith('/api/papers/file/') ||
    trimmed.startsWith('/api/notes/file/')
  );
}

export function classifyPdfStorageLocation(rawUrl?: string): PdfStorageKind {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) return 'none';
  if (isFirebaseStorageUrl(rawUrl)) return 'firebase-storage';
  if (isLocalDiskPdfUrl(rawUrl)) return 'local-disk';
  if (/^https?:\/\//i.test(rawUrl.trim())) return 'external';
  return 'none';
}

export type PdfHealthStatus = 'ok' | 'missing' | 'forbidden' | 'error' | 'cors-or-network' | 'timeout' | 'none';

export interface PdfHealthResult {
  status: PdfHealthStatus;
  httpStatus?: number;
  message: string;
  latencyMs: number;
}

export interface FirebaseStorageAvailability {
  available: boolean;
  checked: boolean;
  lastErrorCode?: string;
  lastErrorMessage?: string;
}

let cachedStorageAvailability: FirebaseStorageAvailability = {
  available: true,
  checked: false,
};

export function markFirebaseStorageUnavailable(code?: string, message?: string): void {
  cachedStorageAvailability = {
    available: false,
    checked: true,
    lastErrorCode: code,
    lastErrorMessage: message,
  };
}

export function markFirebaseStorageAvailable(): void {
  cachedStorageAvailability = {
    available: true,
    checked: true,
  };
}

export function isFirebaseStorageUnavailable(): boolean {
  return cachedStorageAvailability.checked && !cachedStorageAvailability.available;
}

export function getFirebaseStorageAvailability(): FirebaseStorageAvailability {
  return { ...cachedStorageAvailability };
}

export function resetFirebaseStorageStatus(): void {
  cachedStorageAvailability = { available: true, checked: false };
}

export function validateExternalPdfUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter a PDF link URL.' };
  }
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { valid: false, error: 'Only http:// or https:// links are allowed.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'Only http:// or https:// links are allowed.' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { valid: false, error: 'Please enter a valid web address (for example https://example.org/book.pdf).' };
    }
    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, error: 'Please enter a valid URL starting with https:// or http://.' };
  }
}

export interface PdfInventoryRecord {
  kind: 'textbook' | 'paper' | 'note';
  id: string;
  title: string;
  classLevel: string;
  subject: string;
  storageKind: PdfStorageKind;
  url?: string;
  fileSizeBytes?: number;
  healthStatus?: PdfHealthStatus;
}

export function buildPdfInventoryExport(records: PdfInventoryRecord[]) {
  const counts = { total: records.length, cloud: 0, localDisk: 0, external: 0, none: 0 };
  for (const r of records) {
    if (r.storageKind === 'firebase-storage') counts.cloud += 1;
    else if (r.storageKind === 'local-disk') counts.localDisk += 1;
    else if (r.storageKind === 'external') counts.external += 1;
    else counts.none += 1;
  }
  return {
    exportedAt: new Date().toISOString(),
    counts,
    records,
  };
}

export async function probePdfUrlHealth(
  rawUrl?: string,
  timeoutMs = 8000
): Promise<PdfHealthResult> {
  if (!rawUrl || !rawUrl.trim()) {
    return { status: 'none', message: 'No PDF URL attached', latencyMs: 0 };
  }
  const url = rawUrl.trim();
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Range: 'bytes=0-0' },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - started;
    if (res.ok || res.status === 206 || res.status === 304) {
      return {
        status: 'ok',
        httpStatus: res.status,
        message: res.status === 206 ? 'Reachable (range OK)' : 'Reachable',
        latencyMs,
      };
    }
    if (res.status === 404 || res.status === 410) {
      return { status: 'missing', httpStatus: res.status, message: `Not found (HTTP ${res.status})`, latencyMs };
    }
    if (res.status === 401 || res.status === 403) {
      return { status: 'forbidden', httpStatus: res.status, message: `Access denied (HTTP ${res.status})`, latencyMs };
    }
    return { status: 'error', httpStatus: res.status, message: `HTTP ${res.status}`, latencyMs };
  } catch (err: unknown) {
    const latencyMs = Date.now() - started;
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'timeout', message: 'Timed out', latencyMs };
    }
    return {
      status: 'cors-or-network',
      message: 'Blocked by CORS or unreachable',
      latencyMs,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function storageFolderForDocType(
  docType: PdfDocumentType
): 'textbooks' | 'papers' | 'notes' {
  if (docType === 'past-paper') return 'papers';
  if (docType === 'notes') return 'notes';
  return 'textbooks';
}

export function sanitizeStorageFileName(rawName: string, fallback = 'document.pdf'): string {
  const base = rawName.split(/[\\/]/).pop() || fallback;
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  const withExt = cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned || 'document'}.pdf`;
  return withExt.slice(0, 120);
}

export function buildPdfStoragePath(
  docType: PdfDocumentType,
  fileName: string,
  docId?: string
): string {
  const folder = storageFolderForDocType(docType);
  const safeName = sanitizeStorageFileName(fileName);
  const safeId = (docId || `pdf-${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 48);
  return `pdfs/${folder}/${safeId}-${safeName}`;
}

export function classifyPdfStorageError(err: unknown): FirebaseStorageErrorClassification {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  const rawMessage = err instanceof Error ? err.message : String(err || '');

  if (code === 'storage/canceled' || /cancel/i.test(rawMessage)) {
    return {
      code: code || 'storage/canceled',
      userMessage: 'Cloud PDF upload was cancelled.',
      isConfigurationIssue: false,
      isAuthIssue: false,
      isCancelled: true,
    };
  }
  if (code === 'storage/bucket-not-found' || code === 'storage/project-not-found') {
    return {
      code,
      userMessage:
        'Firebase Storage is not enabled yet for this project. Enable Storage in the Firebase Console and deploy storage.rules to store PDFs in the cloud.',
      isConfigurationIssue: true,
      isAuthIssue: false,
      isCancelled: false,
    };
  }
  if (code === 'storage/unauthorized' || code === 'storage/unauthenticated') {
    return {
      code,
      userMessage:
        'Cloud Storage permission denied. Sign in with a verified administrator Google account and ensure storage.rules are deployed.',
      isConfigurationIssue: false,
      isAuthIssue: true,
      isCancelled: false,
    };
  }
  if (code === 'storage/quota-exceeded') {
    return {
      code,
      userMessage: 'Firebase Storage quota has been exceeded for this project.',
      isConfigurationIssue: true,
      isAuthIssue: false,
      isCancelled: false,
    };
  }
  if (code === 'storage/retry-limit-exceeded') {
    return {
      code,
      userMessage: 'Connection was too slow or dropped while uploading to Firebase Storage. Please retry.',
      isConfigurationIssue: false,
      isAuthIssue: false,
      isCancelled: false,
    };
  }
  if (/cors|network|failed to fetch/i.test(rawMessage)) {
    return {
      code: code || 'storage/network-error',
      userMessage: 'Could not reach Firebase Storage due to network or CORS settings.',
      isConfigurationIssue: true,
      isAuthIssue: false,
      isCancelled: false,
    };
  }
  return {
    code: code || 'storage/unknown',
    userMessage: rawMessage || 'Unable to upload PDF to Firebase Storage.',
    isConfigurationIssue: false,
    isAuthIssue: false,
    isCancelled: false,
  };
}

export async function uploadPdfToFirebaseStorage(
  file: File,
  options: {
    docType: PdfDocumentType;
    docId?: string;
    uploadedBy?: string;
    signal?: AbortSignal;
    onProgress?: (info: UploadProgressInfo) => void;
  }
): Promise<FirebaseStorageUploadResult> {
  if (options.signal?.aborted) {
    throw new DOMException('Upload cancelled.', 'AbortError');
  }

  const storagePath = buildPdfStoragePath(options.docType, file.name, options.docId);
  const storageRef = ref(storage, storagePath);
  const startedAt = Date.now();

  const task: UploadTask = uploadBytesResumable(storageRef, file, {
    contentType: 'application/pdf',
    cacheControl: 'public, max-age=31536000, immutable',
    customMetadata: {
      originalFileName: file.name.slice(0, 120),
      docType: options.docType,
      ...(options.uploadedBy ? { uploadedBy: options.uploadedBy.slice(0, 80) } : {}),
    },
  });

  const onAbort = () => {
    task.cancel();
  };
  options.signal?.addEventListener('abort', onAbort, { once: true });

  try {
    await new Promise<void>((resolve, reject) => {
      task.on(
        'state_changed',
        (snapshot) => {
          const total = snapshot.totalBytes || file.size || 1;
          const loaded = snapshot.bytesTransferred;
          const elapsedSec = Math.max(0.2, (Date.now() - startedAt) / 1000);
          const speedMbps = Number(((loaded * 8) / (elapsedSec * 1_000_000)).toFixed(2));
          options.onProgress?.({
            percent: Math.min(99, Math.round((loaded / total) * 100)),
            uploadedBytes: loaded,
            totalBytes: total,
            speedMbps,
            phase: 'uploading',
          });
        },
        (error) => reject(error),
        () => resolve()
      );
    });

    options.onProgress?.({
      percent: 99,
      uploadedBytes: file.size,
      totalBytes: file.size,
      speedMbps: 0,
      phase: 'finalizing',
    });

    const pdfUrl = await getDownloadURL(task.snapshot.ref);
    markFirebaseStorageAvailable();
    return {
      pdfUrl,
      storagePath,
      fileSizeBytes: file.size,
    };
  } catch (err: unknown) {
    const classified = classifyPdfStorageError(err);
    if (classified.isConfigurationIssue) {
      markFirebaseStorageUnavailable(classified.code, classified.userMessage);
    }
    throw err;
  } finally {
    options.signal?.removeEventListener('abort', onAbort);
  }
}

export async function deletePdfFromFirebaseStorage(pathOrUrl?: string): Promise<boolean> {
  if (!pathOrUrl || typeof pathOrUrl !== 'string') return false;
  const trimmed = pathOrUrl.trim();
  if (!trimmed.startsWith('pdfs/') && !isFirebaseStorageUrl(trimmed)) {
    return false;
  }
  try {
    await deleteObject(ref(storage, trimmed));
    return true;
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    if (code === 'storage/object-not-found') {
      return true;
    }
    return false;
  }
}
