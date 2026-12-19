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
    return {
      pdfUrl,
      storagePath,
      fileSizeBytes: file.size,
    };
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
