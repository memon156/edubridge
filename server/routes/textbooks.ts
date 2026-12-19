import crypto from 'crypto';
import type { Request, Response } from 'express';
import express, { Router } from 'express';
import fs from 'fs';
import path from 'path';
import {
  MAX_DIRECT_PDF_BYTES,
  MAX_TEXTBOOK_PDF_BYTES,
  NOTES_DIR,
  PAPERS_TMP_DIR,
  TEXTBOOK_DIR,
  TEXTBOOK_TMP_DIR,
  UPLOAD_DIR,
} from '../config/env';
import { type AuthRequest, requireAdmin } from '../middleware/auth';
import { rateLimitUpload } from '../middleware/rateLimit';
import {
  chunkUploadSessions,
  cleanupStaleChunkSessions,
  streamPdfWithRanges,
} from '../services/storage';
import { readStore, writeStore } from '../services/store';
import {
  hasPdfMagicHeader,
  isValidPdfExtension,
  isValidPdfMimeType,
  isValidSafeId,
  sanitizePdfFilename,
  validateBoundedString,
} from '../utils/validation';

export const textbooksRouter = Router();

function isCloudStorageUrl(url?: string): boolean {
  if (!url) return false;
  return (
    url.startsWith('https://firebasestorage.googleapis.com/') ||
    url.startsWith('https://storage.googleapis.com/')
  );
}

textbooksRouter.get('/api/textbooks/file/:filename', (req, res) => {
  const rawName = String(req.params.filename || '');
  const store = readStore();
  const match = store.textbooks.find(
    (tb) =>
      tb.fileName === rawName ||
      tb.storedFileName === rawName ||
      (typeof tb.pdfUrl === 'string' && tb.pdfUrl.includes(encodeURIComponent(rawName)))
  );
  const matchUrl = match && typeof match.pdfUrl === 'string' ? match.pdfUrl : undefined;
  if (matchUrl && isCloudStorageUrl(matchUrl)) {
    res.redirect(302, matchUrl);
    return;
  }
  streamPdfWithRanges(TEXTBOOK_DIR, rawName, res, req, 'Textbook PDF not found.');
});

textbooksRouter.get('/api/notes/file/:filename', (req, res) => {
  const rawName = String(req.params.filename || '');
  const store = readStore();
  const match = store.uploadedNotes?.find(
    (n: { fileName?: string; storedFileName?: string; pdfUrl?: string }) =>
      n.fileName === rawName ||
      n.storedFileName === rawName ||
      (typeof n.pdfUrl === 'string' && n.pdfUrl.includes(encodeURIComponent(rawName)))
  );
  if (match && isCloudStorageUrl(match.pdfUrl)) {
    res.redirect(302, match.pdfUrl);
    return;
  }
  streamPdfWithRanges(NOTES_DIR, rawName, res, req, 'Study notes PDF not found.');
});

async function handleChunkUploadInit(req: AuthRequest, res: Response) {
  cleanupStaleChunkSessions();
  if (req.authUser?.role !== 'admin') {
    res.status(403).json({ error: 'Administrator permission required.' });
    return;
  }

  const { fileName, mimeType, totalSize, totalChunks, target } = req.body || {};
  const uploadTarget: 'textbook' | 'paper' = target === 'paper' ? 'paper' : 'textbook';
  const tmpDir = uploadTarget === 'paper' ? PAPERS_TMP_DIR : TEXTBOOK_TMP_DIR;

  if (fileName !== undefined && !isValidPdfExtension(fileName)) {
    res.status(400).json({ error: 'Only .pdf files are supported.' });
    return;
  }
  if (!isValidPdfMimeType(mimeType)) {
    res.status(400).json({ error: 'Invalid MIME type. Only application/pdf is allowed.' });
    return;
  }

  const sizeNum = Number(totalSize);
  const chunksNum = Number(totalChunks);

  if (!Number.isFinite(sizeNum) || sizeNum < 5) {
    res.status(400).json({ error: 'Please select a valid non-empty PDF file.' });
    return;
  }
  if (sizeNum > MAX_TEXTBOOK_PDF_BYTES) {
    res.status(413).json({ error: 'PDF size must be 500 MB or smaller.' });
    return;
  }
  if (!Number.isInteger(chunksNum) || chunksNum < 1 || chunksNum > 250) {
    res.status(400).json({ error: 'Invalid upload chunk count.' });
    return;
  }

  const safeOriginal = sanitizePdfFilename(fileName, uploadTarget === 'paper' ? 'past-paper.pdf' : 'textbook.pdf');
  const uploadId = `up-${crypto.randomUUID().slice(0, 12)}`;
  const tempPath = path.resolve(tmpDir, `${uploadId}.part`);
  if (!tempPath.startsWith(tmpDir + path.sep)) {
    res.status(400).json({ error: 'Invalid upload session path.' });
    return;
  }

  fs.writeFileSync(tempPath, Buffer.alloc(0));
  chunkUploadSessions.set(uploadId, {
    id: uploadId,
    target: uploadTarget,
    tempPath,
    safeOriginal,
    totalSize: sizeNum,
    totalChunks: chunksNum,
    nextChunkIndex: 0,
    receivedBytes: 0,
    createdAt: Date.now(),
  });

  res.status(201).json({ uploadId, target: uploadTarget, maxChunkBytes: 4 * 1024 * 1024 });
}

function handleChunkUploadPart(req: Request, res: Response) {
  const uploadId = String(req.headers['x-upload-id'] || '').trim();
  const chunkIndex = Number(req.headers['x-chunk-index']);
  const session = chunkUploadSessions.get(uploadId);

  if (!session) {
    res.status(404).json({ error: 'Upload session not found or expired. Please retry.' });
    return;
  }
  if (!Number.isInteger(chunkIndex) || chunkIndex !== session.nextChunkIndex) {
    res.status(400).json({ error: 'Out-of-order upload chunk received. Please retry.' });
    return;
  }
  const chunkBuf = req.body;
  if (!Buffer.isBuffer(chunkBuf) || chunkBuf.length === 0) {
    res.status(400).json({ error: 'Empty upload chunk.' });
    return;
  }
  if (chunkIndex === 0 && !hasPdfMagicHeader(chunkBuf)) {
    try {
      if (fs.existsSync(session.tempPath)) fs.unlinkSync(session.tempPath);
    } catch {
      // ignore
    }
    chunkUploadSessions.delete(uploadId);
    res.status(400).json({ error: 'Invalid file format. Only authentic PDF files are supported.' });
    return;
  }
  if (session.receivedBytes + chunkBuf.length > MAX_TEXTBOOK_PDF_BYTES) {
    try {
      if (fs.existsSync(session.tempPath)) fs.unlinkSync(session.tempPath);
    } catch {
      // ignore
    }
    chunkUploadSessions.delete(uploadId);
    res.status(413).json({ error: 'PDF size must be 500 MB or smaller.' });
    return;
  }

  fs.appendFileSync(session.tempPath, chunkBuf);
  session.receivedBytes += chunkBuf.length;
  session.nextChunkIndex += 1;

  res.json({ receivedBytes: session.receivedBytes, nextChunkIndex: session.nextChunkIndex });
}

function handleChunkUploadComplete(req: Request, res: Response) {
  const { uploadId } = req.body || {};
  const session = typeof uploadId === 'string' ? chunkUploadSessions.get(uploadId.trim()) : undefined;
  if (!session) {
    res.status(404).json({ error: 'Upload session expired or not found.' });
    return;
  }
  if (session.nextChunkIndex !== session.totalChunks) {
    res.status(400).json({ error: 'Upload is incomplete. Missing file chunks.' });
    return;
  }

  const destDir = session.target === 'paper' ? UPLOAD_DIR : TEXTBOOK_DIR;
  const prefix = session.target === 'paper' ? 'paper' : 'tb';
  const storedFileName = `${prefix}-${crypto.randomUUID().slice(0, 8)}-${session.safeOriginal}`;
  const finalPath = path.resolve(destDir, storedFileName);
  if (!finalPath.startsWith(destDir + path.sep)) {
    res.status(400).json({ error: 'Invalid target filename.' });
    return;
  }

  fs.renameSync(session.tempPath, finalPath);
  const finalSize = fs.statSync(finalPath).size;
  chunkUploadSessions.delete(session.id);

  const routeBase = session.target === 'paper' ? '/api/papers/file' : '/api/textbooks/file';
  res.status(201).json({
    storedFileName,
    pdfUrl: `${routeBase}/${encodeURIComponent(storedFileName)}`,
    fileSizeBytes: finalSize,
  });
}

function handleChunkUploadCancel(req: Request, res: Response) {
  const session = chunkUploadSessions.get(String(req.params.uploadId || '').trim());
  if (session) {
    try {
      if (fs.existsSync(session.tempPath)) fs.unlinkSync(session.tempPath);
    } catch {
      // ignore
    }
    chunkUploadSessions.delete(session.id);
  }
  res.json({ ok: true });
}

const rawChunkParser = express.raw({ type: 'application/octet-stream', limit: '8mb' });
textbooksRouter.post('/api/uploads/init', requireAdmin, rateLimitUpload, handleChunkUploadInit);
textbooksRouter.post('/api/uploads/chunk', requireAdmin, rateLimitUpload, rawChunkParser, handleChunkUploadPart);
textbooksRouter.post('/api/uploads/complete', requireAdmin, handleChunkUploadComplete);
textbooksRouter.delete('/api/uploads/cancel/:uploadId', requireAdmin, handleChunkUploadCancel);

textbooksRouter.post('/api/textbooks/upload-init', requireAdmin, rateLimitUpload, handleChunkUploadInit);
textbooksRouter.post('/api/textbooks/upload-chunk', requireAdmin, rateLimitUpload, rawChunkParser, handleChunkUploadPart);
textbooksRouter.post('/api/textbooks/upload-complete', requireAdmin, handleChunkUploadComplete);
textbooksRouter.delete('/api/textbooks/upload-cancel/:uploadId', requireAdmin, handleChunkUploadCancel);

textbooksRouter.post(
  '/api/textbooks/upload-file',
  requireAdmin,
  rateLimitUpload,
  express.raw({ type: 'application/pdf', limit: '50mb' }),
  async (req: AuthRequest, res) => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator permission required.' });
      return;
    }

    const buffer = req.body;
    if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
      res.status(400).json({ error: 'Please select a valid PDF file.' });
      return;
    }
    if (buffer.length > MAX_DIRECT_PDF_BYTES) {
      res.status(413).json({ error: 'Use chunked upload for textbook PDFs larger than 50 MB.' });
      return;
    }
    if (!hasPdfMagicHeader(buffer)) {
      res.status(400).json({ error: 'Invalid file format. Only authentic PDF files (%PDF-) are supported.' });
      return;
    }

    let rawHeaderName = 'textbook.pdf';
    const headerVal = req.headers['x-file-name'];
    if (typeof headerVal === 'string' && headerVal.trim()) {
      try {
        rawHeaderName = decodeURIComponent(headerVal.trim());
      } catch {
        rawHeaderName = headerVal.trim();
      }
      if (!isValidPdfExtension(rawHeaderName)) {
        res.status(400).json({ error: 'Invalid file extension. Only .pdf files are supported.' });
        return;
      }
    }

    const safeOriginal = sanitizePdfFilename(rawHeaderName, 'textbook.pdf');
    const storedFileName = `tb-${crypto.randomUUID().slice(0, 8)}-${safeOriginal}`;
    const targetPath = path.resolve(TEXTBOOK_DIR, storedFileName);
    if (!targetPath.startsWith(TEXTBOOK_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid textbook file name.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({
      storedFileName,
      pdfUrl: `/api/textbooks/file/${encodeURIComponent(storedFileName)}`,
      fileSizeBytes: buffer.length,
    });
  }
);

textbooksRouter.post('/api/textbooks', requireAdmin, rateLimitUpload, async (req: AuthRequest, res) => {
  const store = readStore();

  const {
    targetBookId,
    title,
    titleUr,
    subject,
    classLevel,
    edition,
    language,
    description,
    chaptersList,
    definitions,
    storedFileName,
  } = req.body || {};

  const cleanTitle = validateBoundedString(title, { min: 1, max: 160 });
  if (!cleanTitle) {
    res.status(400).json({ error: 'Book title (1–160 chars) is required.' });
    return;
  }
  if (typeof storedFileName !== 'string' || !storedFileName.trim()) {
    res.status(400).json({ error: 'Uploaded PDF file reference is required.' });
    return;
  }

  const safeStoredName = path.basename(storedFileName.trim());
  const resolvedFile = path.resolve(TEXTBOOK_DIR, safeStoredName);
  if (!resolvedFile.startsWith(TEXTBOOK_DIR + path.sep) || !fs.existsSync(resolvedFile)) {
    res.status(400).json({ error: 'Uploaded PDF file was not found on the server.' });
    return;
  }
  const fileSizeBytes = fs.statSync(resolvedFile).size;

  const cleanTargetId = isValidSafeId(targetBookId, 3, 80) ? targetBookId.trim() : '';
  const existingRecord = cleanTargetId ? store.textbooks.find((tb) => tb.id === cleanTargetId) : undefined;
  const id = cleanTargetId || `tb-${crypto.randomUUID().slice(0, 8)}`;

  const safeDefs = Array.isArray(definitions)
    ? definitions
        .filter((d) => d && typeof d.term === 'string' && typeof d.definition === 'string')
        .map((d) => ({ term: String(d.term).slice(0, 120), definition: String(d.definition).slice(0, 500) }))
    : Array.isArray(existingRecord?.definitions)
    ? existingRecord.definitions
    : [];

  const record = {
    id,
    title: cleanTitle,
    titleUr: validateBoundedString(titleUr, { min: 1, max: 160 }) || cleanTitle,
    subject: validateBoundedString(subject, { min: 1, max: 40 }) || 'biology',
    classLevel: classLevel === '10' ? '10' : '9',
    board: 'Sindh Textbook Board',
    edition: validateBoundedString(edition, { min: 1, max: 100 }) || 'Uploaded PDF Book',
    language: language === 'Urdu' || language === 'Sindhi' ? language : 'English',
    description:
      validateBoundedString(description, { min: 1, max: 800 }) ||
      'PDF textbook uploaded directly to the EduBridge Book Library.',
    pdfUrl: `/api/textbooks/file/${encodeURIComponent(safeStoredName)}`,
    fileName: safeStoredName,
    storedFileName: safeStoredName,
    fileSizeBytes,
    chaptersList: Array.isArray(chaptersList)
      ? chaptersList.map(String).map((x) => x.trim()).filter(Boolean).slice(0, 40)
      : [],
    definitions: safeDefs,
    exercisesCount: Number(existingRecord?.exercisesCount) || 0,
    availability: 'uploaded-pdf',
    contentStatus: 'published',
    updatedAt: new Date().toISOString(),
  };

  store.textbooks = [record, ...store.textbooks.filter((tb) => tb.id !== id)];
  writeStore(store);
  res.status(201).json({ textbook: record });
});
