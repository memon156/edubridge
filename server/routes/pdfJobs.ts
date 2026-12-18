import crypto from 'crypto';
import express, { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { MAX_TEXTBOOK_PDF_BYTES } from '../config/env';
import { type AuthRequest, requireAdmin } from '../middleware/auth';
import { rateLimitUpload } from '../middleware/rateLimit';
import { enqueuePdfJob } from '../services/pdfWorker';
import {
  dirForDocType,
  getJobChunksDir,
  readReceivedChunksFromDisk,
  removeJobChunksDir,
  resolveStoredPdfPath,
} from '../services/storage';
import {
  type PdfDocumentType,
  readPdfJobs,
  readStore,
  type StoredPdfUploadJob,
  upsertPdfJob,
  writePdfJobs,
  writeStore,
} from '../services/store';
import {
  clampInt,
  hasPdfMagicHeader,
  isValidPdfExtension,
  isValidPdfMimeType,
  isValidSafeId,
  sanitizePdfFilename,
  sanitizeQuerySearch,
  validateEnumValue,
} from '../utils/validation';

export const pdfJobsRouter = Router();

pdfJobsRouter.get('/api/pdf-jobs', requireAdmin, (req, res) => {
  const { type, classLevel, subject, year, status, q } = req.query || {};
  let jobs = readPdfJobs().sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const stats = {
    total: jobs.length,
    completed: jobs.filter((j) => j.status === 'Completed').length,
    processing: jobs.filter(
      (j) =>
        j.status === 'Pending' ||
        j.status === 'Uploading' ||
        j.status === 'Uploaded' ||
        j.status === 'Processing'
    ).length,
    failed: jobs.filter((j) => j.status === 'Failed').length,
  };

  const validType = validateEnumValue(type, ['all', 'textbook', 'notes', 'past-paper'] as const, 'all');
  if (validType !== 'all') {
    jobs = jobs.filter((j) => (j.detectedType || j.requestedType) === validType);
  }
  if (classLevel === '9' || classLevel === '10') {
    jobs = jobs.filter((j) => (j.detectedClass || j.requestedClass) === classLevel);
  }
  if (typeof subject === 'string' && subject.trim() && subject !== 'all') {
    const cleanSubject = subject.trim().slice(0, 40);
    jobs = jobs.filter((j) => (j.detectedSubject || j.requestedSubject) === cleanSubject);
  }
  if (typeof year === 'string' && year && year !== 'all') {
    const yNum = Number(year);
    if (Number.isInteger(yNum) && yNum >= 2000 && yNum <= 2035) {
      jobs = jobs.filter((j) => (j.detectedYear || j.requestedYear) === yNum);
    }
  }
  const validStatus = validateEnumValue(
    status,
    ['all', 'Pending', 'Uploading', 'Uploaded', 'Processing', 'Completed', 'Failed'] as const,
    'all'
  );
  if (validStatus !== 'all') {
    jobs = jobs.filter((j) => j.status === validStatus);
  }
  const searchTerm = sanitizeQuerySearch(q, 120).toLowerCase();
  if (searchTerm) {
    jobs = jobs.filter(
      (j) =>
        j.fileName.toLowerCase().includes(searchTerm) ||
        (j.requestedTitle || '').toLowerCase().includes(searchTerm) ||
        (j.extractedSnippet || '').toLowerCase().includes(searchTerm)
    );
  }

  res.json({ jobs, stats });
});

pdfJobsRouter.get('/api/pdf-jobs/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 3, 100)) {
    res.status(400).json({ error: 'Invalid PDF job ID.' });
    return;
  }
  const jobs = readPdfJobs();
  const job = jobs.find((j) => j.id === req.params.id);
  if (!job) {
    res.status(404).json({ error: 'PDF upload job not found.' });
    return;
  }
  if (job.status === 'Pending' || job.status === 'Uploading') {
    const disk = readReceivedChunksFromDisk(job.id, job.totalChunks);
    if (disk.indices.length !== job.receivedChunks.length || disk.bytes !== job.uploadedBytes) {
      const synced = {
        ...job,
        receivedChunks: disk.indices,
        uploadedBytes: disk.bytes,
        updatedAt: new Date().toISOString(),
      };
      upsertPdfJob(synced);
      res.json({ job: synced });
      return;
    }
  }
  res.json({ job });
});

pdfJobsRouter.post('/api/pdf-jobs/init', requireAdmin, rateLimitUpload, (req: AuthRequest, res) => {
  const {
    fileName,
    mimeType,
    totalSize,
    totalChunks,
    chunkSizeBytes,
    fingerprint,
    requestedType,
    requestedClass,
    requestedSubject,
    requestedYear,
    requestedTitle,
    requestedBoard,
    requestedLanguage,
    requestedChapter,
    requestedDescription,
    targetDocId,
  } = req.body || {};

  if (!isValidPdfExtension(fileName)) {
    res.status(400).json({ error: 'Only .pdf files are supported.' });
    return;
  }
  if (!isValidPdfMimeType(mimeType)) {
    res.status(400).json({ error: 'Invalid MIME type. Only application/pdf is allowed.' });
    return;
  }
  const cleanFileName = sanitizePdfFilename(fileName, 'document.pdf');
  const sizeNum = Number(totalSize);
  const chunksNum = Number(totalChunks);
  const chunkSizeNum = clampInt(chunkSizeBytes, 256 * 1024, 8 * 1024 * 1024, 2 * 1024 * 1024);

  if (!Number.isFinite(sizeNum) || sizeNum < 5) {
    res.status(400).json({ error: 'Please select a valid non-empty PDF file.' });
    return;
  }
  if (sizeNum > MAX_TEXTBOOK_PDF_BYTES) {
    res.status(413).json({ error: 'PDF size must be 500 MB or smaller.' });
    return;
  }
  if (!Number.isInteger(chunksNum) || chunksNum < 1 || chunksNum > 500) {
    res.status(400).json({ error: 'Invalid upload chunk count.' });
    return;
  }

  const cleanFp = typeof fingerprint === 'string' && fingerprint.trim() ? fingerprint.trim().slice(0, 200) : '';
  const existingJobs = readPdfJobs();
  if (cleanFp && !targetDocId) {
    const existing = existingJobs.find((j) => j.fingerprint === cleanFp);
    if (existing) {
      if (existing.status === 'Pending' || existing.status === 'Uploading') {
        const disk = readReceivedChunksFromDisk(existing.id, existing.totalChunks);
        const resumedJob: StoredPdfUploadJob = {
          ...existing,
          receivedChunks: disk.indices,
          uploadedBytes: disk.bytes,
          updatedAt: new Date().toISOString(),
        };
        upsertPdfJob(resumedJob);
        res.status(200).json({ job: resumedJob, resumed: true });
        return;
      }
      if (existing.status === 'Failed' && !existing.storedFileName) {
        const disk = readReceivedChunksFromDisk(existing.id, existing.totalChunks);
        const resumedJob: StoredPdfUploadJob = {
          ...existing,
          status: disk.indices.length > 0 ? 'Uploading' : 'Pending',
          receivedChunks: disk.indices,
          uploadedBytes: disk.bytes,
          errorMessage: null,
          updatedAt: new Date().toISOString(),
        };
        upsertPdfJob(resumedJob);
        res.status(200).json({ job: resumedJob, resumed: true });
        return;
      }
      res.status(409).json({
        error:
          existing.status === 'Failed'
            ? 'This PDF already has a failed processing job in the queue. Use Retry Job instead of re-uploading.'
            : 'This PDF file has already been uploaded or is currently processing.',
        duplicateJob: existing,
      });
      return;
    }
  }

  const jobId = `pdfjob-${crypto.randomUUID().slice(0, 12)}`;
  const chunksDir = getJobChunksDir(jobId);
  fs.mkdirSync(chunksDir, { recursive: true });

  const nowIso = new Date().toISOString();
  const safeReqType: PdfDocumentType | 'auto' =
    requestedType === 'textbook' || requestedType === 'notes' || requestedType === 'past-paper'
      ? requestedType
      : 'auto';
  const safeReqClass: '9' | '10' | 'auto' =
    requestedClass === '9' || requestedClass === '10' ? requestedClass : 'auto';

  const job: StoredPdfUploadJob = {
    id: jobId,
    fileName: cleanFileName,
    fileSizeBytes: sizeNum,
    totalChunks: chunksNum,
    chunkSizeBytes: chunkSizeNum,
    receivedChunks: [],
    uploadedBytes: 0,
    fingerprint: cleanFp || `${cleanFileName}:${sizeNum}:${Date.now()}`,
    status: 'Pending',
    requestedType: safeReqType,
    requestedClass: safeReqClass,
    requestedSubject:
      typeof requestedSubject === 'string' && requestedSubject.trim()
        ? requestedSubject.trim().slice(0, 40)
        : 'auto',
    requestedYear:
      requestedYear && Number.isFinite(Number(requestedYear))
        ? clampInt(requestedYear, 2000, 2035, new Date().getFullYear())
        : null,
    requestedTitle:
      typeof requestedTitle === 'string' && requestedTitle.trim() ? requestedTitle.trim().slice(0, 160) : undefined,
    requestedBoard:
      typeof requestedBoard === 'string' && requestedBoard.trim() ? requestedBoard.trim().slice(0, 80) : undefined,
    requestedLanguage:
      typeof requestedLanguage === 'string' && requestedLanguage.trim()
        ? requestedLanguage.trim().slice(0, 24)
        : undefined,
    requestedChapter:
      typeof requestedChapter === 'string' && requestedChapter.trim()
        ? requestedChapter.trim().slice(0, 120)
        : undefined,
    requestedDescription:
      typeof requestedDescription === 'string' && requestedDescription.trim()
        ? requestedDescription.trim().slice(0, 1200)
        : undefined,
    targetDocId: isValidSafeId(targetDocId, 2, 100) ? targetDocId.trim() : undefined,
    retryCount: 0,
    nextRetryAt: null,
    errorMessage: null,
    createdBy: req.authUser?.uid || 'admin',
    createdAt: nowIso,
    updatedAt: nowIso,
    completedAt: null,
  };

  upsertPdfJob(job);
  res.status(201).json({ job, resumed: false });
});

const rawJobChunkParser = express.raw({ type: 'application/octet-stream', limit: '8mb' });
pdfJobsRouter.post('/api/pdf-jobs/:id/chunk', requireAdmin, rateLimitUpload, rawJobChunkParser, (req, res) => {
  if (!isValidSafeId(req.params.id, 3, 100)) {
    res.status(400).json({ error: 'Invalid PDF job ID.' });
    return;
  }
  const job = readPdfJobs().find((j) => j.id === req.params.id);
  if (!job) {
    res.status(404).json({ error: 'PDF upload job not found.' });
    return;
  }
  if (job.status === 'Uploaded' || job.status === 'Processing' || job.status === 'Completed') {
    res.status(409).json({ error: 'File upload is already finalized on the server.', job });
    return;
  }

  const chunkIndex = Number(req.headers['x-chunk-index']);
  if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= job.totalChunks) {
    res.status(400).json({ error: 'Invalid chunk index.' });
    return;
  }

  const chunkBuf = req.body;
  if (!Buffer.isBuffer(chunkBuf) || chunkBuf.length === 0) {
    res.status(400).json({ error: 'Empty chunk payload.' });
    return;
  }

  if (chunkIndex === 0 && !hasPdfMagicHeader(chunkBuf)) {
    removeJobChunksDir(job.id);
    const failedJob = upsertPdfJob({
      ...job,
      status: 'Failed',
      errorMessage: 'Invalid file format. Only authentic PDF files (%PDF- header) are supported.',
      updatedAt: new Date().toISOString(),
    });
    res.status(400).json({ error: failedJob.errorMessage, job: failedJob });
    return;
  }

  const chunksDir = getJobChunksDir(job.id);
  fs.mkdirSync(chunksDir, { recursive: true });
  const chunkPath = path.join(chunksDir, `${chunkIndex}.bin`);
  const tmpChunkPath = `${chunkPath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpChunkPath, chunkBuf);
  fs.renameSync(tmpChunkPath, chunkPath);

  const disk = readReceivedChunksFromDisk(job.id, job.totalChunks);
  if (disk.bytes > MAX_TEXTBOOK_PDF_BYTES) {
    removeJobChunksDir(job.id);
    const failedJob = upsertPdfJob({
      ...job,
      status: 'Failed',
      errorMessage: 'PDF size exceeds the 500 MB limit.',
      updatedAt: new Date().toISOString(),
    });
    res.status(413).json({ error: failedJob.errorMessage, job: failedJob });
    return;
  }

  const updated = upsertPdfJob({
    ...job,
    status: 'Uploading',
    receivedChunks: disk.indices,
    uploadedBytes: disk.bytes,
    errorMessage: null,
    updatedAt: new Date().toISOString(),
  });
  res.json({ job: updated, chunkIndex });
});

pdfJobsRouter.post('/api/pdf-jobs/:id/finalize', requireAdmin, async (req, res) => {
  if (!isValidSafeId(req.params.id, 3, 100)) {
    res.status(400).json({ error: 'Invalid PDF job ID.' });
    return;
  }
  const job = readPdfJobs().find((j) => j.id === req.params.id);
  if (!job) {
    res.status(404).json({ error: 'PDF upload job not found.' });
    return;
  }
  if (job.status === 'Uploaded' || job.status === 'Processing' || job.status === 'Completed') {
    res.status(202).json({ job, idempotent: true });
    return;
  }

  const disk = readReceivedChunksFromDisk(job.id, job.totalChunks);
  if (disk.indices.length !== job.totalChunks) {
    const missing: number[] = [];
    const have = new Set(disk.indices);
    for (let i = 0; i < job.totalChunks; i++) {
      if (!have.has(i)) missing.push(i);
    }
    res.status(400).json({
      error: `Upload is incomplete (${missing.length} missing ${missing.length === 1 ? 'chunk' : 'chunks'}).`,
      missingChunks: missing,
      job: { ...job, receivedChunks: disk.indices, uploadedBytes: disk.bytes },
    });
    return;
  }

  const chunksDir = getJobChunksDir(job.id);
  const initialType: PdfDocumentType =
    job.requestedType === 'past-paper' ? 'past-paper' : job.requestedType === 'notes' ? 'notes' : 'textbook';
  const { dir: destDir, routeBase } = dirForDocType(initialType);
  const prefix = initialType === 'past-paper' ? 'paper' : initialType === 'notes' ? 'note' : 'tb';
  const safeOriginal = sanitizePdfFilename(job.fileName, 'document.pdf');
  const storedFileName = `${prefix}-${crypto.randomUUID().slice(0, 8)}-${safeOriginal}`;
  const tempAssembledPath = path.resolve(destDir, `.assembling-${job.id}.tmp`);
  const finalPath = path.resolve(destDir, storedFileName);
  if (!finalPath.startsWith(destDir + path.sep)) {
    res.status(400).json({ error: 'Invalid target PDF path.' });
    return;
  }

  const hash = crypto.createHash('sha256');
  let assembledBytes = 0;
  let hasValidHeader = false;
  const outFd = fs.openSync(tempAssembledPath, 'w');
  try {
    for (let i = 0; i < job.totalChunks; i++) {
      const chunkBuf = fs.readFileSync(path.join(chunksDir, `${i}.bin`));
      if (i === 0) {
        hasValidHeader = hasPdfMagicHeader(chunkBuf);
      }
      hash.update(chunkBuf);
      fs.writeSync(outFd, chunkBuf);
      assembledBytes += chunkBuf.length;
    }
  } finally {
    fs.closeSync(outFd);
  }

  if (assembledBytes < 5 || !hasValidHeader) {
    try {
      if (fs.existsSync(tempAssembledPath)) fs.unlinkSync(tempAssembledPath);
    } catch {
      // ignore
    }
    removeJobChunksDir(job.id);
    const failed = upsertPdfJob({
      ...job,
      status: 'Failed',
      errorMessage: 'Assembled file is not an authentic PDF (%PDF- header missing).',
      updatedAt: new Date().toISOString(),
    });
    res.status(400).json({ error: failed.errorMessage, job: failed });
    return;
  }

  const fileHash = hash.digest('hex');

  if (!job.targetDocId) {
    const store = readStore();
    const dupJob = readPdfJobs().find(
      (j) =>
        j.id !== job.id &&
        j.fileHash === fileHash &&
        (j.status === 'Uploaded' || j.status === 'Processing' || j.status === 'Completed')
    );
    const dupPaper = store.customPapers.find((p) => p.fileHash === fileHash);
    const dupBook = store.textbooks.find((tb) => tb.fileHash === fileHash);
    const dupNote = store.uploadedNotes.find((n) => n.fileHash === fileHash);
    if (dupJob || dupPaper || dupBook || dupNote) {
      try {
        if (fs.existsSync(tempAssembledPath)) fs.unlinkSync(tempAssembledPath);
      } catch {
        // ignore
      }
      removeJobChunksDir(job.id);
      const filteredJobs = readPdfJobs().filter((j) => j.id !== job.id);
      writePdfJobs(filteredJobs);
      res.status(409).json({
        error: 'Duplicate PDF detected: an identical PDF is already uploaded in EduBridge.',
        duplicateJobId: dupJob?.id,
        duplicateDocId: dupPaper?.id || dupBook?.id || dupNote?.id,
      });
      return;
    }
  }

  fs.renameSync(tempAssembledPath, finalPath);
  removeJobChunksDir(job.id);

  const nowIso = new Date().toISOString();
  const uploadedJob = upsertPdfJob({
    ...job,
    storedFileName,
    pdfUrl: `${routeBase}/${encodeURIComponent(storedFileName)}`,
    fileSizeBytes: assembledBytes,
    uploadedBytes: assembledBytes,
    fileHash,
    status: 'Uploaded',
    errorMessage: null,
    updatedAt: nowIso,
  });

  enqueuePdfJob(uploadedJob.id);
  res.status(202).json({ job: uploadedJob });
});

pdfJobsRouter.post('/api/pdf-jobs/:id/retry', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 3, 100)) {
    res.status(400).json({ error: 'Invalid PDF job ID.' });
    return;
  }
  const job = readPdfJobs().find((j) => j.id === req.params.id);
  if (!job) {
    res.status(404).json({ error: 'PDF upload job not found.' });
    return;
  }
  if (job.status === 'Completed') {
    res.status(409).json({ error: 'This job has already completed.', job });
    return;
  }
  if (job.storedFileName) {
    const located = resolveStoredPdfPath(job.storedFileName);
    if (!located) {
      res.status(400).json({ error: 'Original uploaded PDF file was not found on disk.' });
      return;
    }
    const queued = upsertPdfJob({
      ...job,
      status: 'Uploaded',
      errorMessage: null,
      nextRetryAt: null,
      updatedAt: new Date().toISOString(),
    });
    enqueuePdfJob(queued.id);
    res.status(202).json({ job: queued });
    return;
  }
  const disk = readReceivedChunksFromDisk(job.id, job.totalChunks);
  const resumed = upsertPdfJob({
    ...job,
    status: disk.indices.length > 0 ? 'Uploading' : 'Pending',
    receivedChunks: disk.indices,
    uploadedBytes: disk.bytes,
    errorMessage: null,
    nextRetryAt: null,
    updatedAt: new Date().toISOString(),
  });
  res.json({ job: resumed, requiresChunkResume: true });
});

pdfJobsRouter.delete('/api/pdf-jobs/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 3, 100)) {
    res.status(400).json({ error: 'Invalid PDF job ID.' });
    return;
  }
  const jobs = readPdfJobs();
  const job = jobs.find((j) => j.id === req.params.id);
  if (!job) {
    res.status(404).json({ error: 'PDF upload job not found.' });
    return;
  }

  removeJobChunksDir(job.id);

  const keepDoc = req.query.keepDoc === 'true';
  const otherSharesFile = Boolean(
    job.storedFileName && jobs.some((other) => other.id !== job.id && other.storedFileName === job.storedFileName)
  );
  if (!keepDoc && job.storedFileName && !otherSharesFile) {
    const located = resolveStoredPdfPath(job.storedFileName);
    if (located && fs.existsSync(located.filePath)) {
      try {
        fs.unlinkSync(located.filePath);
      } catch {
        // ignore unlink error
      }
    }
  }

  if (!keepDoc && job.publishedDocId) {
    const store = readStore();
    store.customPapers = store.customPapers.filter((p) => p.id !== job.publishedDocId);
    store.textbooks = store.textbooks.filter((tb) => tb.id !== job.publishedDocId);
    store.uploadedNotes = store.uploadedNotes.filter((n) => n.id !== job.publishedDocId);
    writeStore(store);
  }

  writePdfJobs(jobs.filter((j) => j.id !== job.id));
  res.json({
    ok: true,
    deletedDocId: !keepDoc ? job.publishedDocId : undefined,
    deletedCollection: !keepDoc ? job.publishedCollection : undefined,
  });
});
