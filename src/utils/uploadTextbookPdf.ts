export const MAX_TEXTBOOK_PDF_BYTES = 500 * 1024 * 1024; // 500 MB
const CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB chunks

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

export function isValidPdfSelection(file: File): string | null {
  const isPdfType = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfType) {
    return 'Please select a valid .pdf file.';
  }
  if (file.size === 0) {
    return 'The selected PDF file appears to be empty.';
  }
  if (file.size > MAX_TEXTBOOK_PDF_BYTES) {
    return 'PDF file size must be 500 MB or smaller.';
  }
  return null;
}

export function formatFileSizeMb(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function verifyPdfMagicHeader(file: File): Promise<boolean> {
  try {
    const header = await file.slice(0, 5).text();
    return header === '%PDF-';
  } catch {
    return true;
  }
}

export type UploadPdfTarget = 'textbook' | 'paper';

function sendChunkWithProgress(
  chunk: Blob,
  uploadId: string,
  chunkIndex: number,
  token: string | null | undefined,
  signal: AbortSignal | undefined,
  onChunkLoaded: (loadedBytes: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Upload cancelled.', 'AbortError'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads/chunk', true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.setRequestHeader('X-Upload-Id', uploadId);
    xhr.setRequestHeader('X-Chunk-Index', String(chunkIndex));
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException('Upload cancelled.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onChunkLoaded(ev.loaded);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      let msg = `Chunk upload failed (status ${xhr.status}).`;
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (parsed?.error) msg = parsed.error;
      } catch {
        // ignore parse errors
      }
      const err = new Error(msg) as Error & { status?: number };
      err.status = xhr.status;
      reject(err);
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Network error while uploading PDF chunk. Please retry.'));
    };

    xhr.send(chunk);
  });
}

export async function uploadChunkedPdfFile(
  file: File,
  options?: {
    target?: UploadPdfTarget;
    token?: string | null;
    signal?: AbortSignal;
    onProgress?: (info: UploadProgressInfo) => void;
  }
): Promise<UploadedTextbookPdfResult> {
  const validationErr = isValidPdfSelection(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const validHeader = await verifyPdfMagicHeader(file);
  if (!validHeader) {
    throw new Error('This file is not an authentic PDF document (%PDF- header missing).');
  }

  const target: UploadPdfTarget = options?.target === 'paper' ? 'paper' : 'textbook';
  const totalBytes = file.size;
  const totalChunks = Math.max(1, Math.ceil(totalBytes / CHUNK_SIZE_BYTES));
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options?.token) headers.Authorization = `Bearer ${options.token}`;

  const initRes = await fetch('/api/uploads/init', {
    method: 'POST',
    credentials: 'include',
    signal: options?.signal,
    headers,
    body: JSON.stringify({
      target,
      fileName: file.name,
      totalSize: totalBytes,
      totalChunks,
    }),
  });
  const initJson = await initRes.json().catch(() => ({}));
  if (!initRes.ok || !initJson?.uploadId) {
    throw new Error(initJson?.error || `Could not start upload (status ${initRes.status}).`);
  }

  const uploadId: string = initJson.uploadId;
  const startMs = Date.now();
  let completedBytes = 0;

  try {
    for (let idx = 0; idx < totalChunks; idx++) {
      if (options?.signal?.aborted) {
        throw new DOMException('Upload cancelled.', 'AbortError');
      }
      const start = idx * CHUNK_SIZE_BYTES;
      const end = Math.min(totalBytes, start + CHUNK_SIZE_BYTES);
      const chunk = file.slice(start, end);

      let attempt = 0;
      while (true) {
        try {
          await sendChunkWithProgress(chunk, uploadId, idx, options?.token, options?.signal, (loadedInChunk) => {
            const uploadedBytes = Math.min(totalBytes, completedBytes + loadedInChunk);
            const elapsedSec = Math.max(0.2, (Date.now() - startMs) / 1000);
            const speedMbps = uploadedBytes / (1024 * 1024) / elapsedSec;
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
          // Retry only transient network/5xx errors, never client 4xx validation errors
          if (attempt < 2 && (!status || status >= 500)) {
            attempt += 1;
            await new Promise((r) => setTimeout(r, 700 * attempt));
            continue;
          }
          throw chunkErr;
        }
      }

      completedBytes = end;
    }

    options?.onProgress?.({
      percent: 99,
      uploadedBytes: totalBytes,
      totalBytes,
      speedMbps: totalBytes / (1024 * 1024) / Math.max(0.2, (Date.now() - startMs) / 1000),
      phase: 'finalizing',
    });

    const completeRes = await fetch('/api/uploads/complete', {
      method: 'POST',
      credentials: 'include',
      signal: options?.signal,
      headers,
      body: JSON.stringify({ uploadId }),
    });
    const completeJson = await completeRes.json().catch(() => ({}));
    if (!completeRes.ok || !completeJson?.storedFileName || !completeJson?.pdfUrl) {
      throw new Error(completeJson?.error || 'Could not finalize PDF upload.');
    }

    options?.onProgress?.({
      percent: 100,
      uploadedBytes: totalBytes,
      totalBytes,
      speedMbps: totalBytes / (1024 * 1024) / Math.max(0.2, (Date.now() - startMs) / 1000),
      phase: 'finalizing',
    });

    return {
      storedFileName: completeJson.storedFileName,
      pdfUrl: completeJson.pdfUrl,
      fileSizeBytes: completeJson.fileSizeBytes || totalBytes,
    };
  } catch (err) {
    // Clean up temp server file on error or cancel
    const cancelHeaders: Record<string, string> = {};
    if (options?.token) cancelHeaders.Authorization = `Bearer ${options.token}`;
    fetch(`/api/uploads/cancel/${encodeURIComponent(uploadId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: cancelHeaders,
    }).catch(() => {});
    throw err;
  }
}

export const uploadTextbookPdfFile = uploadChunkedPdfFile;
