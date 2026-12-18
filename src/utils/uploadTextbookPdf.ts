import type {
  BoardName,
  ClassLevel,
  MediumLanguage,
  PdfDocumentType,
  PdfUploadJob,
  SubjectId,
} from '../types/edu';

export const MAX_TEXTBOOK_PDF_BYTES = 500 * 1024 * 1024; // 500 MB
export const RESUMABLE_CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB chunks for mobile reliability
const MAX_IDB_CACHE_BYTES = 150 * 1024 * 1024; // Guard mobile browser IndexedDB quota

const IDB_NAME = 'edubridge_pdf_queue_db';
const IDB_STORE = 'blobs';

export interface UploadedTextbookPdfResult {
  storedFileName: string;
  pdfUrl: string;
  fileSizeBytes: number;
}

export interface UploadProgressInfo {
  percent: number;
  uploadedBytes: number;
  totalBytes: number;
  speedMbps: number;
  phase: 'uploading' | 'finalizing';
}

export interface PdfJobMetadataRequest {
  requestedType?: PdfDocumentType | 'auto';
  requestedClass?: ClassLevel | 'auto';
  requestedSubject?: SubjectId | 'auto';
  requestedYear?: number | null;
  requestedTitle?: string;
  requestedBoard?: BoardName;
  requestedLanguage?: MediumLanguage;
  requestedChapter?: string;
  requestedDescription?: string;
  targetDocId?: string;
}

export function isValidPdfSelection(file: File): string | null {
  const isPdfType = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfType) {
    return 'Please select a valid .pdf file.';
  }
  if (file.size < 5) {
    return 'The selected PDF file appears to be empty.';
  }
  if (file.size > MAX_TEXTBOOK_PDF_BYTES) {
    return 'PDF file size must be 500 MB or smaller.';
  }
  return null;
}

export function formatFileSizeMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0 MB';
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function computePdfFingerprint(file: File): string {
  return `${file.name}::${file.size}::${file.lastModified}`;
}

export async function verifyPdfMagicHeader(file: File): Promise<boolean> {
  try {
    const header = await file.slice(0, 5).text();
    return header === '%PDF-';
  } catch {
    return true;
  }
}

function openBlobDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveQueuedPdfBlob(key: string, file: File): Promise<boolean> {
  if (file.size > MAX_IDB_CACHE_BYTES) return false;
  const db = await openBlobDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(
        {
          blob: file,
          name: file.name,
          type: file.type || 'application/pdf',
          lastModified: file.lastModified,
          savedAt: Date.now(),
        },
        key
      );
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getQueuedPdfBlob(key: string): Promise<File | null> {
  const db = await openBlobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result as
          | { blob?: Blob; name?: string; type?: string; lastModified?: number }
          | undefined;
        db.close();
        if (!val?.blob) {
          resolve(null);
          return;
        }
        if (val.blob instanceof File) {
          resolve(val.blob);
          return;
        }
        resolve(
          new File([val.blob], val.name || 'document.pdf', {
            type: val.type || 'application/pdf',
            lastModified: val.lastModified || Date.now(),
          })
        );
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteQueuedPdfBlob(key: string): Promise<void> {
  const db = await openBlobDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

function createHttpError(message: string, status?: number): Error & { status?: number } {
  const err = new Error(message) as Error & { status?: number };
  err.status = status;
  return err;
}

function sendJobChunkWithProgress(
  chunk: Blob,
  jobId: string,
  chunkIndex: number,
  token: string | null | undefined,
  signal: AbortSignal | undefined,
  onChunkLoaded: (loadedBytes: number) => void
): Promise<PdfUploadJob | null> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Upload paused or cancelled.', 'AbortError'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/pdf-jobs/${encodeURIComponent(jobId)}/chunk`, true);
    xhr.withCredentials = true;
    xhr.timeout = 60_000;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-Chunk-Index', String(chunkIndex));
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException('Upload paused or cancelled.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onChunkLoaded(ev.loaded);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      let parsed: { job?: PdfUploadJob; error?: string } = {};
      try {
        parsed = JSON.parse(xhr.responseText || '{}');
      } catch {
        // ignore JSON parse errors
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(parsed.job || null);
        return;
      }
      reject(createHttpError(parsed.error || `Chunk upload failed (status ${xhr.status}).`, xhr.status));
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(createHttpError('Network connection interrupted while uploading chunk.'));
    };

    xhr.ontimeout = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(createHttpError('Chunk upload timed out on slow connection.'));
    };

    xhr.send(chunk);
  });
}

async function resolveBearerToken(
  getToken?: () => Promise<string | null | undefined>,
  fallback?: string | null
): Promise<string | null> {
  if (getToken) {
    try {
      const fresh = await getToken();
      if (fresh) return fresh;
    } catch {
      // fall through
    }
  }
  return fallback || null;
}

export async function initServerPdfJob(
  file: File,
  options?: PdfJobMetadataRequest & {
    token?: string | null;
    getToken?: () => Promise<string | null | undefined>;
    signal?: AbortSignal;
  }
): Promise<{ job: PdfUploadJob; resumed: boolean }> {
  const validationErr = isValidPdfSelection(file);
  if (validationErr) {
    throw createHttpError(validationErr, 400);
  }
  const validHeader = await verifyPdfMagicHeader(file);
  if (!validHeader) {
    throw createHttpError('This file is not an authentic PDF document (%PDF- header missing).', 400);
  }

  const totalBytes = file.size;
  const totalChunks = Math.max(1, Math.ceil(totalBytes / RESUMABLE_CHUNK_SIZE_BYTES));
  const token = await resolveBearerToken(options?.getToken, options?.token);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const initRes = await fetch('/api/pdf-jobs/init', {
    method: 'POST',
    credentials: 'include',
    signal: options?.signal,
    headers,
    body: JSON.stringify({
      fileName: file.name,
      totalSize: totalBytes,
      totalChunks,
      chunkSizeBytes: RESUMABLE_CHUNK_SIZE_BYTES,
      fingerprint: computePdfFingerprint(file),
      requestedType: options?.requestedType || 'auto',
      requestedClass: options?.requestedClass || 'auto',
      requestedSubject: options?.requestedSubject || 'auto',
      requestedYear: options?.requestedYear ?? null,
      requestedTitle: options?.requestedTitle,
      requestedBoard: options?.requestedBoard,
      requestedLanguage: options?.requestedLanguage,
      requestedChapter: options?.requestedChapter,
      requestedDescription: options?.requestedDescription,
      targetDocId: options?.targetDocId,
    }),
  });

  const initJson = (await initRes.json().catch(() => ({}))) as {
    job?: PdfUploadJob;
    resumed?: boolean;
    error?: string;
    duplicateJob?: PdfUploadJob;
  };
  if (!initRes.ok || !initJson?.job) {
    throw createHttpError(initJson?.error || `Could not initialize upload (status ${initRes.status}).`, initRes.status);
  }
  return { job: initJson.job, resumed: Boolean(initJson.resumed) };
}

export async function fetchServerPdfJob(
  jobId: string,
  options?: { token?: string | null; getToken?: () => Promise<string | null | undefined>; signal?: AbortSignal }
): Promise<PdfUploadJob> {
  const token = await resolveBearerToken(options?.getToken, options?.token);
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api/pdf-jobs/${encodeURIComponent(jobId)}`, {
    credentials: 'include',
    signal: options?.signal,
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as { job?: PdfUploadJob; error?: string };
  if (!res.ok || !data?.job) {
    throw createHttpError(data?.error || `Could not fetch upload job (${res.status}).`, res.status);
  }
  return data.job;
}

export async function resumeChunkedPdfJob(
  serverJob: PdfUploadJob,
  file: File,
  options?: {
    token?: string | null;
    getToken?: () => Promise<string | null | undefined>;
    signal?: AbortSignal;
    onProgress?: (info: UploadProgressInfo) => void;
  }
): Promise<PdfUploadJob> {
  // Always reconcile chunk state with server before sending remaining chunks
  let activeJob = serverJob;
  try {
    activeJob = await fetchServerPdfJob(serverJob.id, options);
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status === 404 || status === 401 || status === 403) throw err;
  }

  if (activeJob.status === 'Uploaded' || activeJob.status === 'Processing' || activeJob.status === 'Completed') {
    return activeJob;
  }

  const totalBytes = file.size;
  const chunkSize = activeJob.chunkSizeBytes || RESUMABLE_CHUNK_SIZE_BYTES;
  const totalChunks = activeJob.totalChunks || Math.max(1, Math.ceil(totalBytes / chunkSize));
  const receivedSet = new Set<number>(activeJob.receivedChunks || []);

  const chunkByteSize = (idx: number) => {
    const start = idx * chunkSize;
    const end = Math.min(totalBytes, start + chunkSize);
    return Math.max(0, end - start);
  };

  let completedBytes = 0;
  for (const idx of receivedSet) {
    completedBytes += chunkByteSize(idx);
  }

  const startMs = Date.now();
  const initialCompletedBytes = completedBytes;

  if (completedBytes > 0) {
    options?.onProgress?.({
      percent: Math.min(99, Math.round((completedBytes / totalBytes) * 100)),
      uploadedBytes: completedBytes,
      totalBytes,
      speedMbps: 0,
      phase: 'uploading',
    });
  }

  for (let idx = 0; idx < totalChunks; idx++) {
    if (receivedSet.has(idx)) continue;
    if (options?.signal?.aborted) {
      throw new DOMException('Upload paused or cancelled.', 'AbortError');
    }

    const start = idx * chunkSize;
    const end = Math.min(totalBytes, start + chunkSize);
    const chunk = file.slice(start, end);

    let attempt = 0;
    let refreshedAfter401 = false;
    while (true) {
      const token = await resolveBearerToken(options?.getToken, options?.token);
      try {
        await sendJobChunkWithProgress(chunk, activeJob.id, idx, token, options?.signal, (loadedInChunk) => {
          const uploadedBytes = Math.min(totalBytes, completedBytes + loadedInChunk);
          const sessionBytes = Math.max(0, uploadedBytes - initialCompletedBytes);
          const elapsedSec = Math.max(0.25, (Date.now() - startMs) / 1000);
          const speedMbps = sessionBytes / (1024 * 1024) / elapsedSec;
          const percent = Math.min(99, Math.round((uploadedBytes / totalBytes) * 100));
          options?.onProgress?.({
            percent,
            uploadedBytes,
            totalBytes,
            speedMbps,
            phase: 'uploading',
          });
        });
        break;
      } catch (chunkErr: unknown) {
        if (chunkErr instanceof DOMException && chunkErr.name === 'AbortError') {
          throw chunkErr;
        }
        const status = (chunkErr as { status?: number })?.status;
        if (status === 401 && !refreshedAfter401 && options?.getToken) {
          refreshedAfter401 = true;
          continue;
        }
        // If another tab or partial recovery already finalized this job on server
        if (status === 409) {
          const latest = await fetchServerPdfJob(activeJob.id, options);
          if (latest.status === 'Uploaded' || latest.status === 'Processing' || latest.status === 'Completed') {
            return latest;
          }
        }
        // Exponential backoff for transient network / 5xx / 429 errors; NEVER delete server chunks!
        const isTransient = !status || status >= 500 || status === 408 || status === 429;
        if (attempt < 3 && isTransient) {
          attempt += 1;
          const delayMs = attempt === 1 ? 1000 : attempt === 2 ? 2500 : 5000;
          await new Promise((r) => setTimeout(r, delayMs));
          continue;
        }
        throw chunkErr;
      }
    }

    receivedSet.add(idx);
    completedBytes += chunk.size;
  }

  options?.onProgress?.({
    percent: 99,
    uploadedBytes: totalBytes,
    totalBytes,
    speedMbps:
      Math.max(0, totalBytes - initialCompletedBytes) / (1024 * 1024) / Math.max(0.25, (Date.now() - startMs) / 1000),
    phase: 'finalizing',
  });

  const token = await resolveBearerToken(options?.getToken, options?.token);
  const finalizeHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) finalizeHeaders.Authorization = `Bearer ${token}`;

  const finalizeRes = await fetch(`/api/pdf-jobs/${encodeURIComponent(activeJob.id)}/finalize`, {
    method: 'POST',
    credentials: 'include',
    signal: options?.signal,
    headers: finalizeHeaders,
  });
  const finalizeJson = (await finalizeRes.json().catch(() => ({}))) as {
    job?: PdfUploadJob;
    error?: string;
  };
  if (!finalizeRes.ok || !finalizeJson?.job) {
    throw createHttpError(finalizeJson?.error || 'Could not finalize PDF upload on server.', finalizeRes.status);
  }

  options?.onProgress?.({
    percent: 100,
    uploadedBytes: totalBytes,
    totalBytes,
    speedMbps: 0,
    phase: 'finalizing',
  });

  return finalizeJson.job;
}

export async function uploadResumablePdfJob(
  file: File,
  options?: PdfJobMetadataRequest & {
    token?: string | null;
    getToken?: () => Promise<string | null | undefined>;
    signal?: AbortSignal;
    onJobCreated?: (job: PdfUploadJob, resumed: boolean) => void;
    onProgress?: (info: UploadProgressInfo) => void;
  }
): Promise<PdfUploadJob> {
  const { job, resumed } = await initServerPdfJob(file, options);
  options?.onJobCreated?.(job, resumed);
  return resumeChunkedPdfJob(job, file, options);
}

// Compatibility helper for single-call textbook/paper upload callers
export async function uploadChunkedPdfFile(
  file: File,
  options?: {
    target?: 'textbook' | 'paper' | 'notes';
    token?: string | null;
    getToken?: () => Promise<string | null | undefined>;
    signal?: AbortSignal;
    onProgress?: (info: UploadProgressInfo) => void;
  }
): Promise<UploadedTextbookPdfResult> {
  const job = await uploadResumablePdfJob(file, {
    requestedType: options?.target === 'paper' ? 'past-paper' : options?.target === 'notes' ? 'notes' : 'textbook',
    token: options?.token,
    getToken: options?.getToken,
    signal: options?.signal,
    onProgress: options?.onProgress,
  });
  return {
    storedFileName: job.storedFileName || '',
    pdfUrl: job.pdfUrl || '',
    fileSizeBytes: job.fileSizeBytes || file.size,
  };
}

export const uploadTextbookPdfFile = uploadChunkedPdfFile;
