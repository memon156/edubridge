import crypto from 'crypto';
import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { UPLOAD_DIR } from '../config/env';
import { type AuthRequest, requireAdmin } from '../middleware/auth';
import { rateLimitUpload } from '../middleware/rateLimit';
import { streamPdfWithRanges } from '../services/storage';
import { isPublicStatus, readStore, type StoredPaperRecord, writeStore } from '../services/store';
import {
  clampInt,
  hasPdfMagicHeader,
  isValidHttpUrl,
  isValidPdfExtension,
  isValidPdfMimeType,
  isValidSafeId,
  sanitizePdfFilename,
  validateBoundedString,
} from '../utils/validation';

export const papersRouter = Router();

papersRouter.get('/api/papers', (_req, res) => {
  const store = readStore();
  res.json({ papers: store.customPapers.filter((p) => isPublicStatus(p.contentStatus)) });
});

papersRouter.post('/api/papers/upload', requireAdmin, rateLimitUpload, async (req: AuthRequest, res) => {
  const store = readStore();
  const isAdmin = req.authUser?.role === 'admin';

  const {
    targetPaperId,
    title,
    subject,
    classLevel,
    board,
    year,
    examType,
    verificationStatus,
    description,
    fileName,
    mimeType,
    pdfBase64,
    storedFileName: chunkedStoredName,
    url,
    language,
    solutionStatus,
    isRepeated,
  } = req.body || {};

  const cleanTitle = validateBoundedString(title, { min: 1, max: 160 });
  if (!cleanTitle) {
    res.status(400).json({ error: 'Paper title (1–160 chars) is required.' });
    return;
  }

  const cleanTargetId = isValidSafeId(targetPaperId, 3, 80) ? targetPaperId.trim() : '';
  const existingRecord = cleanTargetId ? store.customPapers.find((p) => p.id === cleanTargetId) : undefined;
  const id = cleanTargetId || `paper-${crypto.randomUUID().slice(0, 8)}`;

  let storedFileName: string | undefined;
  let fileSizeBytes: number | undefined;

  if (typeof chunkedStoredName === 'string' && chunkedStoredName.trim()) {
    const safeStored = path.basename(chunkedStoredName.trim());
    if (!safeStored || safeStored.startsWith('.')) {
      res.status(400).json({ error: 'Invalid uploaded past paper reference.' });
      return;
    }
    const resolvedFile = path.resolve(UPLOAD_DIR, safeStored);
    if (!resolvedFile.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedFile)) {
      res.status(400).json({ error: 'Uploaded PDF file was not found on the server.' });
      return;
    }
    storedFileName = safeStored;
    fileSizeBytes = fs.statSync(resolvedFile).size;
  } else if (typeof pdfBase64 === 'string' && pdfBase64.length > 0) {
    if (fileName !== undefined && !isValidPdfExtension(fileName)) {
      res.status(400).json({ error: 'Invalid file extension. Only .pdf files are allowed.' });
      return;
    }
    if (!isValidPdfMimeType(mimeType)) {
      res.status(400).json({ error: 'Invalid MIME type. Only application/pdf is allowed.' });
      return;
    }
    const prefixMatch = pdfBase64.match(/^data:([^;]+);base64,/i);
    if (prefixMatch && !isValidPdfMimeType(prefixMatch[1])) {
      res.status(400).json({ error: 'Invalid data URI MIME type. Only application/pdf is allowed.' });
      return;
    }
    const cleaned = pdfBase64.replace(/^data:application\/(?:x-)?pdf;base64,/i, '');
    const buffer = Buffer.from(cleaned, 'base64');
    if (!hasPdfMagicHeader(buffer)) {
      res.status(400).json({ error: 'Invalid file format. Only authentic PDF files (%PDF-) are supported.' });
      return;
    }
    if (buffer.length > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'Use chunked upload for past paper PDFs larger than 10 MB.' });
      return;
    }
    const safeOriginal = sanitizePdfFilename(fileName, 'paper.pdf');
    storedFileName = `${id}-${safeOriginal}`;
    const targetPath = path.resolve(UPLOAD_DIR, storedFileName);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid file name.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    fileSizeBytes = buffer.length;
  } else if (url !== undefined && String(url).trim() !== '') {
    if (!isValidHttpUrl(url)) {
      res.status(400).json({ error: 'External URL must be a valid http or https URL.' });
      return;
    }
  }

  const safeVerificationStatus = isAdmin
    ? validateBoundedString(verificationStatus, { min: 1, max: 60 }) || 'practice-paper'
    : verificationStatus === 'independent-archive'
    ? 'independent-archive'
    : 'practice-paper';

  const cleanSubject = validateBoundedString(subject, { min: 1, max: 40 }) || existingRecord?.subject || 'biology';
  const cleanBoard = validateBoundedString(board, { min: 1, max: 80 }) || existingRecord?.board || 'BISE Hyderabad';
  const cleanExamType = validateBoundedString(examType, { min: 1, max: 60 }) || existingRecord?.examType || 'Practice Paper';
  const cleanDesc = validateBoundedString(description, { min: 1, max: 600 }) || existingRecord?.description || '';

  const record: StoredPaperRecord = {
    id,
    title: cleanTitle,
    subject: cleanSubject,
    classLevel: classLevel === '10' ? '10' : '9',
    board: cleanBoard,
    year: clampInt(year, 2000, 2035, existingRecord?.year || 2024),
    examType: cleanExamType,
    verificationStatus: safeVerificationStatus,
    sourceLabel: storedFileName
      ? isAdmin
        ? 'Educator / Admin Uploaded PDF'
        : 'Student / Educator Uploaded PDF'
      : 'Added External Link',
    description: cleanDesc,
    url: storedFileName
      ? `/api/papers/file/${encodeURIComponent(storedFileName)}`
      : typeof url === 'string' && url.trim()
      ? url.trim()
      : existingRecord?.url,
    fileName: storedFileName || existingRecord?.fileName,
    fileSizeBytes: fileSizeBytes ?? existingRecord?.fileSizeBytes,
    language: language === 'Urdu' || language === 'Sindhi' ? language : 'English',
    solutionStatus: solutionStatus === 'Solved' || solutionStatus === 'Marking Scheme' ? solutionStatus : 'Unsolved',
    isRepeated: Boolean(isRepeated),
    contentStatus: 'published',
    tags: [cleanBoard, `Class ${classLevel === '10' ? '10' : '9'}`],
    createdAt: existingRecord?.createdAt || new Date().toISOString(),
  };

  store.customPapers = [record, ...store.customPapers.filter((p) => p.id !== id)];
  writeStore(store);
  res.status(201).json({ paper: record });
});

papersRouter.get('/api/papers/file/:filename', (req, res) => {
  const rawName = String(req.params.filename || '');
  const store = readStore();
  const match = store.customPapers.find(
    (p) =>
      p.fileName === rawName ||
      (typeof p.url === 'string' &&
        (p.url.startsWith('https://firebasestorage.googleapis.com/') ||
          p.url.startsWith('https://storage.googleapis.com/')) &&
        p.fileName === rawName)
  );
  if (
    match &&
    typeof match.url === 'string' &&
    (match.url.startsWith('https://firebasestorage.googleapis.com/') ||
      match.url.startsWith('https://storage.googleapis.com/'))
  ) {
    res.redirect(302, match.url);
    return;
  }
  streamPdfWithRanges(UPLOAD_DIR, rawName, res, req, 'PDF file not found.');
});
