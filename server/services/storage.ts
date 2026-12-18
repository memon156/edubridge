import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { CHUNKS_ROOT, NOTES_DIR, TEXTBOOK_DIR, UPLOAD_DIR } from '../config/env';
import type { PdfDocumentType } from './store';

export interface ChunkUploadSession {
  id: string;
  target: 'textbook' | 'paper';
  tempPath: string;
  safeOriginal: string;
  totalSize: number;
  totalChunks: number;
  nextChunkIndex: number;
  receivedBytes: number;
  createdAt: number;
}

export const chunkUploadSessions = new Map<string, ChunkUploadSession>();

export function cleanupStaleChunkSessions(): void {
  const cutoff = Date.now() - 30 * 60_000;
  for (const [id, sess] of chunkUploadSessions.entries()) {
    if (sess.createdAt < cutoff) {
      try {
        if (fs.existsSync(sess.tempPath)) fs.unlinkSync(sess.tempPath);
      } catch {
        // ignore cleanup error
      }
      chunkUploadSessions.delete(id);
    }
  }
}

export function getJobChunksDir(jobId: string): string {
  const safe = path.basename(jobId).replace(/[^a-zA-Z0-9_-]/g, '');
  return path.resolve(CHUNKS_ROOT, safe);
}

export function readReceivedChunksFromDisk(
  jobId: string,
  totalChunks: number
): { indices: number[]; bytes: number } {
  const dir = getJobChunksDir(jobId);
  if (!dir.startsWith(CHUNKS_ROOT + path.sep) || !fs.existsSync(dir)) {
    return { indices: [], bytes: 0 };
  }
  const indices: number[] = [];
  let bytes = 0;
  try {
    for (const entry of fs.readdirSync(dir)) {
      const m = entry.match(/^(\d+)\.bin$/);
      if (!m) continue;
      const idx = Number(m[1]);
      if (Number.isInteger(idx) && idx >= 0 && idx < totalChunks) {
        const st = fs.statSync(path.join(dir, entry));
        if (st.size > 0) {
          indices.push(idx);
          bytes += st.size;
        }
      }
    }
  } catch {
    // ignore partial scan error
  }
  indices.sort((a, b) => a - b);
  return { indices, bytes };
}

export function removeJobChunksDir(jobId: string): void {
  const dir = getJobChunksDir(jobId);
  if (dir.startsWith(CHUNKS_ROOT + path.sep) && fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function resolveStoredPdfPath(
  storedFileName: string
): { dir: string; filePath: string; type: PdfDocumentType } | null {
  const safeName = path.basename(storedFileName);
  if (!safeName || safeName.startsWith('.')) return null;
  const candidates: Array<{ dir: string; type: PdfDocumentType }> = [
    { dir: TEXTBOOK_DIR, type: 'textbook' },
    { dir: UPLOAD_DIR, type: 'past-paper' },
    { dir: NOTES_DIR, type: 'notes' },
  ];
  for (const cand of candidates) {
    const resolved = path.resolve(cand.dir, safeName);
    if (resolved.startsWith(cand.dir + path.sep) && fs.existsSync(resolved)) {
      return { dir: cand.dir, filePath: resolved, type: cand.type };
    }
  }
  return null;
}

export function dirForDocType(docType: PdfDocumentType): { dir: string; routeBase: string } {
  if (docType === 'past-paper') return { dir: UPLOAD_DIR, routeBase: '/api/papers/file' };
  if (docType === 'notes') return { dir: NOTES_DIR, routeBase: '/api/notes/file' };
  return { dir: TEXTBOOK_DIR, routeBase: '/api/textbooks/file' };
}

export function streamPdfWithRanges(
  baseDir: string,
  rawFilename: string,
  res: Response,
  req: Request,
  notFoundMsg: string
): void {
  const safeName = path.basename(rawFilename);
  if (!safeName || safeName.startsWith('.')) {
    res.status(404).json({ error: notFoundMsg });
    return;
  }
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: notFoundMsg });
    return;
  }
  const stat = fs.statSync(resolved);
  const total = stat.size;
  const etag = `W/"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
  const lastModified = stat.mtime.toUTCString();
  const isLowBandwidth = String(req.query?.mode || '') === 'low-bandwidth';
  const maxChunkBytes = isLowBandwidth ? 512 * 1024 : 2 * 1024 * 1024;
  const isDownload = String(req.query?.download || '') === '1';

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${isDownload ? 'attachment' : 'inline'}; filename="${safeName.replace(/"/g, '')}"`
  );
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Content-Length');
  res.setHeader('ETag', etag);
  res.setHeader('Last-Modified', lastModified);
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');

  const rangeHeader = req.headers.range;
  if (!rangeHeader && req.headers['if-none-match'] === etag) {
    res.status(304).end();
    return;
  }

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(total));
    res.status(200).end();
    return;
  }

  if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
    const start = startStr ? Math.max(0, parseInt(startStr, 10)) : 0;
    const requestedEnd = endStr
      ? Math.min(total - 1, parseInt(endStr, 10))
      : isLowBandwidth
      ? start + maxChunkBytes - 1
      : total - 1;
    const end = Math.min(total - 1, requestedEnd);
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(resolved, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(total));
  fs.createReadStream(resolved).pipe(res);
}
