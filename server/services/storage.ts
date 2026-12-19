import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { CHUNKS_ROOT, NOTES_DIR, TEXTBOOK_DIR, UPLOAD_DIR } from '../config/env';
import { logger } from '../utils/logger';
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

export type ParsedByteRange =
  | { kind: 'range'; start: number; end: number }
  | { kind: 'unsatisfiable' }
  | { kind: 'ignore' };

export function parseByteRangeHeader(
  rangeHeader: string | undefined,
  total: number,
  opts?: { maxChunkBytes?: number; capOpenEnded?: boolean }
): ParsedByteRange {
  if (!rangeHeader || typeof rangeHeader !== 'string') {
    return { kind: 'ignore' };
  }
  const trimmed = rangeHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bytes=')) {
    return { kind: 'ignore' };
  }
  // If multiple ranges are supplied, inspect the first byte-range-spec cleanly
  const firstSpec = trimmed.slice('bytes='.length).split(',')[0].trim();
  const match = /^(\d*)-(\d*)$/.exec(firstSpec);
  if (!match) {
    return { kind: 'unsatisfiable' };
  }

  const [, startStr, endStr] = match;
  if (!startStr && !endStr) {
    return { kind: 'unsatisfiable' };
  }

  if (total <= 0) {
    return { kind: 'unsatisfiable' };
  }

  // Suffix byte-range-spec: bytes=-<suffix-length>
  if (!startStr && endStr) {
    const suffixLength = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return { kind: 'unsatisfiable' };
    }
    const start = Math.max(0, total - suffixLength);
    return { kind: 'range', start, end: total - 1 };
  }

  // Explicit or open-ended byte-range-spec: bytes=<first>-<last?>
  const start = Number.parseInt(startStr, 10);
  if (!Number.isFinite(start) || start < 0 || start >= total) {
    return { kind: 'unsatisfiable' };
  }

  if (endStr) {
    const requestedEnd = Number.parseInt(endStr, 10);
    if (!Number.isFinite(requestedEnd) || requestedEnd < start) {
      return { kind: 'unsatisfiable' };
    }
    return { kind: 'range', start, end: Math.min(total - 1, requestedEnd) };
  }

  const end =
    opts?.capOpenEnded && opts.maxChunkBytes && opts.maxChunkBytes > 0
      ? Math.min(total - 1, start + opts.maxChunkBytes - 1)
      : total - 1;
  return { kind: 'range', start, end };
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
    logger.warn('pdf_stream_not_found', { fileName: safeName, method: req.method });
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
  res.setHeader('Vary', 'Range');
  res.setHeader('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Content-Length, ETag, Last-Modified');
  res.setHeader('ETag', etag);
  res.setHeader('Last-Modified', lastModified);
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800, no-transform');

  const rawRangeHeader = typeof req.headers.range === 'string' ? req.headers.range : undefined;
  const ifRange = typeof req.headers['if-range'] === 'string' ? req.headers['if-range'].trim() : undefined;
  const ifRangeMatches = !ifRange || ifRange === etag || ifRange === lastModified;
  const rangeHeader = ifRangeMatches ? rawRangeHeader : undefined;

  if (!rangeHeader && req.headers['if-none-match'] === etag) {
    logger.info('pdf_stream_not_modified', { fileName: safeName, fileSizeBytes: total, statusCode: 304 });
    res.status(304).end();
    return;
  }

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(total));
    res.status(200).end();
    logger.info('pdf_stream_head', { fileName: safeName, fileSizeBytes: total, statusCode: 200 });
    return;
  }

  const parsedRange = parseByteRangeHeader(rangeHeader, total, {
    maxChunkBytes,
    capOpenEnded: isLowBandwidth,
  });

  if (parsedRange.kind === 'unsatisfiable') {
    logger.warn('pdf_range_unsatisfiable', {
      fileName: safeName,
      fileSizeBytes: total,
      rangeHeader: rangeHeader || '',
      statusCode: 416,
    });
    res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
    return;
  }

  if (parsedRange.kind === 'range') {
    const { start, end } = parsedRange;
    const chunkBytes = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', String(chunkBytes));

    let bytesSent = 0;
    const stream = fs.createReadStream(resolved, { start, end, highWaterMark: 256 * 1024 });
    stream.on('data', (chunk) => {
      bytesSent += chunk.length;
    });
    stream.on('error', (err) => {
      logger.error('pdf_range_stream_error', {
        fileName: safeName,
        fileSizeBytes: total,
        rangeHeader,
        start,
        end,
        message: err.message,
      });
      if (!res.headersSent) {
        res.status(500).json({ error: 'Unable to stream PDF byte range.' });
      } else {
        res.end();
      }
    });
    res.on('close', () => {
      const completed = res.writableEnded;
      if (!completed) {
        stream.destroy();
      }
      logger.info('pdf_range_served', {
        fileName: safeName,
        fileSizeBytes: total,
        rangeHeader,
        start,
        end,
        chunkBytes,
        bytesSent,
        statusCode: 206,
        aborted: !completed,
      });
    });
    stream.pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(total));
  if (total === 0) {
    res.status(200).end();
    return;
  }

  let bytesSent = 0;
  const stream = fs.createReadStream(resolved, { highWaterMark: 256 * 1024 });
  stream.on('data', (chunk) => {
    bytesSent += chunk.length;
  });
  stream.on('error', (err) => {
    logger.error('pdf_full_stream_error', {
      fileName: safeName,
      fileSizeBytes: total,
      message: err.message,
    });
    if (!res.headersSent) {
      res.status(500).json({ error: 'Unable to stream PDF file.' });
    } else {
      res.end();
    }
  });
  res.on('close', () => {
    const completed = res.writableEnded;
    if (!completed) {
      stream.destroy();
    }
    logger.info('pdf_stream_response', {
      fileName: safeName,
      fileSizeBytes: total,
      bytesSent,
      statusCode: 200,
      aborted: !completed,
    });
  });
  stream.pipe(res);
}
