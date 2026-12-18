import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { MAX_PDF_JOB_RETRIES, PDF_RETRY_DELAYS_MS } from '../config/env';
import { logger } from '../utils/logger';
import { dirForDocType, resolveStoredPdfPath } from './storage';
import {
  logSystemError,
  readPdfJobs,
  readStore,
  type PdfDocumentType,
  type PdfUploadStatus,
  type StoredPaperRecord,
  type StoredPdfUploadJob,
  type StoredUploadedNoteRecord,
  upsertPdfJob,
  writePdfJobs,
  writeStore,
} from './store';

const VALID_SINDH_SUBJECTS = [
  'biology',
  'physics',
  'chemistry',
  'mathematics',
  'english',
  'computer-science',
  'urdu',
  'sindhi',
  'islamiat',
  'pakistan-studies',
] as const;

export class PermanentPdfFormatError extends Error {}

export function classifySindhBoardPdf(input: {
  fileName: string;
  extractedText: string;
  requestedType?: PdfDocumentType | 'auto';
  requestedClass?: '9' | '10' | 'auto';
  requestedSubject?: string;
  requestedYear?: number | null;
}): {
  detectedType: PdfDocumentType;
  detectedClass: '9' | '10';
  detectedSubject: string;
  detectedYear: number;
  detectedLanguage: 'English' | 'Urdu' | 'Sindhi';
} {
  const sample = `${input.fileName}\n${input.extractedText.slice(0, 12000)}`.toLowerCase();

  let detectedType: PdfDocumentType;
  if (input.requestedType && input.requestedType !== 'auto') {
    detectedType = input.requestedType;
  } else {
    const paperScore =
      (/(past\s*paper|question\s*paper|model\s*paper|annual\s*exam|supplementary|bise|bsek|section\s*['"a]\s*mcqs?|time\s*allowed|max\.?\s*marks)/i.test(
        sample
      )
        ? 3
        : 0) +
      (/\b20(1\d|2[0-6])\b/.test(input.fileName) && /(paper|bise|bsek|board)/i.test(sample) ? 2 : 0);
    const notesScore =
      /(notes|solved\s*exercise|key\s*points|short\s*questions|long\s*questions|study\s*guide|chapter\s*summary|mcqs\s*bank|handout)/i.test(
        sample
      )
        ? 3
        : 0;
    const textbookScore =
      /(sindh\s*textbook\s*board|stbb|jamshoro|textbook|revised\s*edition|table\s*of\s*contents)/i.test(sample) ? 3 : 0;

    if (paperScore >= notesScore && paperScore >= textbookScore && paperScore > 0) {
      detectedType = 'past-paper';
    } else if (notesScore > textbookScore && notesScore > 0) {
      detectedType = 'notes';
    } else {
      detectedType = 'textbook';
    }
  }

  let detectedClass: '9' | '10';
  if (input.requestedClass === '9' || input.requestedClass === '10') {
    detectedClass = input.requestedClass;
  } else if (
    /(class\s*-?\s*10|10th|matric\s*part\s*-?\s*ii|part\s*-?\s*ii|ssc\s*-?\s*ii|\bclass\s+x\b|\bgrade\s*10\b)/i.test(
      sample
    )
  ) {
    detectedClass = '10';
  } else if (
    /(class\s*-?\s*9|9th|matric\s*part\s*-?\s*i|part\s*-?\s*i|ssc\s*-?\s*i|\bclass\s+ix\b|\bgrade\s*9\b)/i.test(sample)
  ) {
    detectedClass = '9';
  } else {
    detectedClass = '10';
  }

  let detectedSubject: string;
  if (
    input.requestedSubject &&
    input.requestedSubject !== 'auto' &&
    VALID_SINDH_SUBJECTS.includes(input.requestedSubject as (typeof VALID_SINDH_SUBJECTS)[number])
  ) {
    detectedSubject = input.requestedSubject;
  } else {
    const subjectMatchers: Array<{ id: string; re: RegExp }> = [
      {
        id: 'biology',
        re: /(biology|cell|photosynthesis|respiration|alveoli|enzyme|nephron|taxonomy|homeostasis|inheritance)/i,
      },
      {
        id: 'physics',
        re: /(physics|kinematics|newton|ohm|velocity|acceleration|refraction|optics|electricity|thermodynamics|pendulum)/i,
      },
      {
        id: 'chemistry',
        re: /(chemistry|stoichiometry|mole|avogadro|periodic\s*table|covalent|ionic|hydrocarbon|acid|alkali|molar)/i,
      },
      {
        id: 'mathematics',
        re: /(mathematics|math|algebra|quadratic|logarithm|trigonometry|theorem|matrices|geometry|set\s*theory)/i,
      },
      {
        id: 'computer-science',
        re: /(computer\s*science|programming|algorithm|flowchart|html|c\+\+|logic\s*gate|database|binary)/i,
      },
      {
        id: 'english',
        re: /(english|comprehension|grammar|essay|precis|poetry|prose|direct\s*and\s*indirect)/i,
      },
      { id: 'urdu', re: /(\burdu\b|نظم|نثر|تشریح|اردو|مضمون)/i },
      { id: 'sindhi', re: /(\bsindhi\b|سنڌي|سبق|شاعري)/i },
      { id: 'islamiat', re: /(islamiat|islamic\s*studies|quran|hadith|surah|sunnah|اسلامیات)/i },
      {
        id: 'pakistan-studies',
        re: /(pakistan\s*studies|pak\s*studies|ideology\s*of\s*pakistan|1940|lahore\s*resolution|مطالعہ\s*پاکستان)/i,
      },
    ];
    const hit = subjectMatchers.find((m) => m.re.test(sample));
    detectedSubject = hit ? hit.id : 'biology';
  }

  let detectedYear: number;
  if (typeof input.requestedYear === 'number' && input.requestedYear >= 2005 && input.requestedYear <= 2030) {
    detectedYear = Math.round(input.requestedYear);
  } else {
    const yearMatches = sample.match(/\b(201\d|202[0-6])\b/g);
    detectedYear = yearMatches && yearMatches.length > 0 ? Number(yearMatches[0]) : new Date().getFullYear();
  }

  let detectedLanguage: 'English' | 'Urdu' | 'Sindhi' = 'English';
  if (/[\u067B-\u06FF]{2,}/.test(sample) || /\bsindhi\b/i.test(input.fileName)) {
    if (/(سنڌي|سنڌ|ڪلاس|\bsindhi\b)/i.test(sample)) detectedLanguage = 'Sindhi';
    else if (/[\u0600-\u06FF]{4,}/.test(sample)) detectedLanguage = 'Urdu';
  } else if (/[\u0600-\u06FF]{4,}/.test(sample) || /\burdu\b/i.test(input.fileName)) {
    detectedLanguage = 'Urdu';
  }

  return { detectedType, detectedClass, detectedSubject, detectedYear, detectedLanguage };
}

export async function extractReadablePdfText(
  filePath: string,
  fileSizeBytes: number
): Promise<{ pageCount: number; extractedText: string; extractedSnippet: string }> {
  const fd = fs.openSync(filePath, 'r');
  try {
    const headerBuf = Buffer.alloc(8);
    const readLen = fs.readSync(fd, headerBuf, 0, 8, 0);
    if (readLen < 5 || headerBuf.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new PermanentPdfFormatError('File is missing a valid %PDF- header.');
    }
  } finally {
    fs.closeSync(fd);
  }

  if (fileSizeBytes > 150 * 1024 * 1024) {
    return {
      pageCount: 1,
      extractedText: `Large PDF stored safely on server (${(fileSizeBytes / (1024 * 1024)).toFixed(1)} MB).`,
      extractedSnippet: `Large PDF stored safely on server (${(fileSizeBytes / (1024 * 1024)).toFixed(1)} MB).`,
    };
  }

  const fileBuf = fs.readFileSync(filePath);
  try {
    const { extractText } = await import('unpdf');
    const result = await extractText(new Uint8Array(fileBuf), { mergePages: true });
    const rawText = Array.isArray(result.text) ? result.text.join('\n') : String(result.text || '');
    const cleaned = rawText
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    const totalPages = Number(result.totalPages) || 0;
    if (totalPages < 1) {
      throw new PermanentPdfFormatError('PDF contains zero readable pages.');
    }
    const extractedText = cleaned.slice(0, 24000);
    const extractedSnippet = (
      cleaned || `Scanned or graphic PDF (${totalPages} ${totalPages === 1 ? 'page' : 'pages'}).`
    ).slice(0, 420);
    return { pageCount: totalPages, extractedText, extractedSnippet };
  } catch (err: unknown) {
    if (err instanceof PermanentPdfFormatError) throw err;
    const msg = err instanceof Error ? err.message : String(err || 'Unable to parse PDF');
    if (/invalid\s*pdf|missing\s*pdf|password|encrypted|corrupt|unexpected\s*eof/i.test(msg)) {
      throw new PermanentPdfFormatError(`Unreadable or corrupted PDF: ${msg.slice(0, 180)}`);
    }
    throw err;
  }
}

export function cleanHumanTitleFromFileName(fileName: string): string {
  const base = path.basename(fileName, path.extname(fileName));
  return (
    base
      .replace(/^(tb|paper|notes|pdf)-[a-f0-9]{6,10}-/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 150) || 'Uploaded Sindh Board Document'
  );
}

const queuedPdfJobIds: string[] = [];
let pdfWorkerRunning = false;

async function processSinglePdfJob(jobId: string): Promise<void> {
  const jobs = readPdfJobs();
  const currentJob = jobs.find((j) => j.id === jobId);
  if (!currentJob) return;
  if (currentJob.status === 'Completed' || currentJob.status === 'Pending' || currentJob.status === 'Uploading') {
    return;
  }
  if (!currentJob.storedFileName) {
    upsertPdfJob({
      ...currentJob,
      status: 'Failed',
      errorMessage: 'Uploaded PDF file reference is missing.',
      updatedAt: new Date().toISOString(),
    });
    return;
  }

  const located = resolveStoredPdfPath(currentJob.storedFileName);
  if (!located) {
    upsertPdfJob({
      ...currentJob,
      status: 'Failed',
      errorMessage: 'Stored PDF file could not be found on server disk.',
      updatedAt: new Date().toISOString(),
    });
    return;
  }

  const processingJob: StoredPdfUploadJob = {
    ...currentJob,
    status: 'Processing',
    errorMessage: null,
    nextRetryAt: null,
    updatedAt: new Date().toISOString(),
  };
  upsertPdfJob(processingJob);

  try {
    const stat = fs.statSync(located.filePath);
    const { pageCount, extractedText, extractedSnippet } = await extractReadablePdfText(located.filePath, stat.size);

    const classified = classifySindhBoardPdf({
      fileName: currentJob.fileName,
      extractedText,
      requestedType: currentJob.requestedType,
      requestedClass: currentJob.requestedClass,
      requestedSubject: currentJob.requestedSubject,
      requestedYear: currentJob.requestedYear,
    });

    const finalStoredName = currentJob.storedFileName;
    const { dir: destDir, routeBase } = dirForDocType(classified.detectedType);
    if (located.dir !== destDir) {
      const targetPath = path.resolve(destDir, path.basename(finalStoredName));
      if (targetPath.startsWith(destDir + path.sep)) {
        fs.renameSync(located.filePath, targetPath);
      }
    }
    const finalPdfUrl = `${routeBase}/${encodeURIComponent(finalStoredName)}`;

    const store = readStore();
    const nowIso = new Date().toISOString();
    const resolvedTitle =
      currentJob.requestedTitle && currentJob.requestedTitle.trim()
        ? currentJob.requestedTitle.trim().slice(0, 160)
        : cleanHumanTitleFromFileName(currentJob.fileName);
    const resolvedBoard =
      currentJob.requestedBoard?.trim() ||
      (classified.detectedType === 'past-paper' ? 'BISE Hyderabad' : 'Sindh Textbook Board');
    const resolvedLanguage =
      currentJob.requestedLanguage === 'Urdu' ||
      currentJob.requestedLanguage === 'Sindhi' ||
      currentJob.requestedLanguage === 'English'
        ? currentJob.requestedLanguage
        : classified.detectedLanguage;

    let publishedDocId = currentJob.publishedDocId || currentJob.targetDocId || '';
    let publishedCollection: 'textbooks' | 'papers' | 'uploadedNotes';

    if (classified.detectedType === 'past-paper') {
      publishedCollection = 'papers';
      const existing =
        (publishedDocId ? store.customPapers.find((p) => p.id === publishedDocId) : undefined) ||
        (currentJob.fileHash ? store.customPapers.find((p) => p.fileHash === currentJob.fileHash) : undefined);
      publishedDocId = existing?.id || publishedDocId || `paper-${crypto.randomUUID().slice(0, 8)}`;
      const paperRecord: StoredPaperRecord = {
        id: publishedDocId,
        title: resolvedTitle,
        subject: classified.detectedSubject,
        classLevel: classified.detectedClass,
        board: resolvedBoard,
        year: classified.detectedYear,
        examType: existing?.examType || 'Annual Past Paper',
        verificationStatus: existing?.verificationStatus || 'independent-archive',
        sourceLabel: 'Admin Uploaded PDF',
        description:
          currentJob.requestedDescription?.trim() ||
          existing?.description ||
          `Processed PDF past paper (${pageCount} pages) uploaded to EduBridge archive.`,
        url: finalPdfUrl,
        fileName: currentJob.fileName,
        storedFileName: finalStoredName,
        fileSizeBytes: stat.size,
        pageCount,
        extractedText,
        extractedSnippet,
        fileHash: currentJob.fileHash,
        jobId: currentJob.id,
        language: resolvedLanguage,
        solutionStatus: existing?.solutionStatus || 'Unsolved',
        isRepeated: existing?.isRepeated || false,
        contentStatus: 'published',
        tags: [resolvedBoard, `Class ${classified.detectedClass}`, String(classified.detectedYear)],
        createdAt: existing?.createdAt || nowIso,
      };
      store.customPapers = [paperRecord, ...store.customPapers.filter((p) => p.id !== publishedDocId)];
    } else if (classified.detectedType === 'notes') {
      publishedCollection = 'uploadedNotes';
      const existing =
        (publishedDocId ? store.uploadedNotes.find((n) => n.id === publishedDocId) : undefined) ||
        (currentJob.fileHash ? store.uploadedNotes.find((n) => n.fileHash === currentJob.fileHash) : undefined);
      publishedDocId = existing?.id || publishedDocId || `unote-${crypto.randomUUID().slice(0, 8)}`;
      const noteRecord: StoredUploadedNoteRecord = {
        id: publishedDocId,
        title: resolvedTitle,
        subject: classified.detectedSubject,
        classLevel: classified.detectedClass,
        chapter: currentJob.requestedChapter?.trim() || existing?.chapter || 'General Study Notes',
        board: resolvedBoard,
        year: classified.detectedYear,
        language: resolvedLanguage,
        description:
          currentJob.requestedDescription?.trim() ||
          existing?.description ||
          `Processed PDF study notes (${pageCount} pages) searchable across EduBridge.`,
        pdfUrl: finalPdfUrl,
        fileName: currentJob.fileName,
        storedFileName: finalStoredName,
        fileSizeBytes: stat.size,
        pageCount,
        extractedText,
        extractedSnippet,
        fileHash: currentJob.fileHash,
        jobId: currentJob.id,
        contentStatus: 'published',
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      store.uploadedNotes = [noteRecord, ...store.uploadedNotes.filter((n) => n.id !== publishedDocId)];
    } else {
      publishedCollection = 'textbooks';
      const existing =
        (publishedDocId ? store.textbooks.find((tb) => tb.id === publishedDocId) : undefined) ||
        (currentJob.fileHash ? store.textbooks.find((tb) => tb.fileHash === currentJob.fileHash) : undefined);
      publishedDocId =
        (typeof existing?.id === 'string' && existing.id ? existing.id : undefined) ||
        publishedDocId ||
        `tb-${crypto.randomUUID().slice(0, 8)}`;
      const bookRecord = {
        ...(existing || {}),
        id: publishedDocId,
        title: resolvedTitle,
        titleUr: typeof existing?.titleUr === 'string' && existing.titleUr ? existing.titleUr : resolvedTitle,
        subject: classified.detectedSubject,
        classLevel: classified.detectedClass,
        board: resolvedBoard === 'BISE Hyderabad' ? 'Sindh Textbook Board' : resolvedBoard,
        edition:
          typeof existing?.edition === 'string' && existing.edition
            ? existing.edition
            : `${classified.detectedYear} PDF Edition`,
        language: resolvedLanguage,
        description:
          currentJob.requestedDescription?.trim() ||
          (typeof existing?.description === 'string' && existing.description
            ? existing.description
            : `Processed STBB Textbook PDF (${pageCount} pages).`),
        pdfUrl: finalPdfUrl,
        fileName: currentJob.fileName,
        storedFileName: finalStoredName,
        fileSizeBytes: stat.size,
        pageCount,
        extractedText,
        extractedSnippet,
        fileHash: currentJob.fileHash,
        jobId: currentJob.id,
        chaptersList: Array.isArray(existing?.chaptersList) ? existing.chaptersList : [],
        definitions: Array.isArray(existing?.definitions) ? existing.definitions : [],
        exercisesCount: Number(existing?.exercisesCount) || 0,
        availability: 'uploaded-pdf',
        contentStatus: 'published',
        updatedAt: nowIso,
      };
      store.textbooks = [bookRecord, ...store.textbooks.filter((tb) => tb.id !== publishedDocId)];
    }

    writeStore(store);

    upsertPdfJob({
      ...processingJob,
      storedFileName: finalStoredName,
      pdfUrl: finalPdfUrl,
      status: 'Completed',
      detectedType: classified.detectedType,
      detectedClass: classified.detectedClass,
      detectedSubject: classified.detectedSubject,
      detectedYear: classified.detectedYear,
      pageCount,
      extractedSnippet,
      publishedDocId,
      publishedCollection,
      errorMessage: null,
      nextRetryAt: null,
      updatedAt: nowIso,
      completedAt: nowIso,
    });
  } catch (err: unknown) {
    const isPermanent = err instanceof PermanentPdfFormatError;
    const rawMsg = err instanceof Error ? err.message : 'PDF processing failed.';
    const nextRetryCount = currentJob.retryCount + 1;
    const canAutoRetry = !isPermanent && nextRetryCount <= MAX_PDF_JOB_RETRIES;
    const delayMs = PDF_RETRY_DELAYS_MS[Math.min(nextRetryCount - 1, PDF_RETRY_DELAYS_MS.length - 1)];
    const nextRetryAt = canAutoRetry ? new Date(Date.now() + delayMs).toISOString() : null;

    logger.error('pdf_job_failed', { jobId, message: rawMsg, retryCount: nextRetryCount });
    logSystemError('/worker/pdf-process', `Job ${jobId} failed: ${rawMsg}`, 'error');
    upsertPdfJob({
      ...processingJob,
      status: 'Failed',
      retryCount: nextRetryCount,
      nextRetryAt,
      errorMessage: canAutoRetry ? `${rawMsg} (Automatic retry #${nextRetryCount} scheduled)` : rawMsg,
      updatedAt: new Date().toISOString(),
    });
  }
}

async function drainPdfQueue(): Promise<void> {
  if (pdfWorkerRunning) return;
  pdfWorkerRunning = true;
  try {
    while (queuedPdfJobIds.length > 0) {
      const nextId = queuedPdfJobIds.shift();
      if (nextId) {
        await processSinglePdfJob(nextId);
      }
    }
  } finally {
    pdfWorkerRunning = false;
  }
}

export function enqueuePdfJob(jobId: string): void {
  if (!queuedPdfJobIds.includes(jobId)) {
    queuedPdfJobIds.push(jobId);
  }
  void drainPdfQueue();
}

function isMissingLocalUploadUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const cleanUrl = rawUrl.split('?')[0];
  if (
    cleanUrl.startsWith('/api/textbooks/file/') ||
    cleanUrl.startsWith('/api/papers/file/') ||
    cleanUrl.startsWith('/api/notes/file/')
  ) {
    const fileName = cleanUrl.split('/').pop() || '';
    let decodedName = fileName;
    try {
      decodedName = decodeURIComponent(fileName);
    } catch {
      // keep raw
    }
    if (!decodedName) return true;
    return !resolveStoredPdfPath(decodedName);
  }
  return false;
}

export function reconcilePdfRegistryAndStore(): void {
  const store = readStore();
  let changed = false;

  const nextTextbooks = store.textbooks.filter((tb) => {
    const pdfUrl = typeof tb.pdfUrl === 'string' ? tb.pdfUrl : '';
    if (isMissingLocalUploadUrl(pdfUrl)) {
      changed = true;
      return false;
    }
    return true;
  });
  if (nextTextbooks.length !== store.textbooks.length) {
    store.textbooks = nextTextbooks;
  }

  const nextPapers = store.customPapers.filter((p) => {
    if (isMissingLocalUploadUrl(p.url)) {
      changed = true;
      return false;
    }
    return true;
  });
  if (nextPapers.length !== store.customPapers.length) {
    store.customPapers = nextPapers;
  }

  const nextNotes = store.uploadedNotes.filter((n) => {
    if (isMissingLocalUploadUrl(n.pdfUrl)) {
      changed = true;
      return false;
    }
    return true;
  });
  if (nextNotes.length !== store.uploadedNotes.length) {
    store.uploadedNotes = nextNotes;
  }

  const jobs = readPdfJobs();
  for (const job of jobs) {
    if (job.status !== 'Completed' || !job.storedFileName) continue;
    const located = resolveStoredPdfPath(job.storedFileName);
    if (!located || !fs.existsSync(located.filePath)) continue;

    const effectiveType =
      job.detectedType || (job.requestedType && job.requestedType !== 'auto' ? job.requestedType : 'textbook');
    const { routeBase } = dirForDocType(effectiveType);
    const pdfUrl = job.pdfUrl || `${routeBase}/${encodeURIComponent(job.storedFileName)}`;
    const title =
      job.requestedTitle && job.requestedTitle.trim()
        ? job.requestedTitle.trim().slice(0, 160)
        : cleanHumanTitleFromFileName(job.fileName);
    const detectedClass: '9' | '10' = job.detectedClass || (job.requestedClass === '9' ? '9' : '10');
    const detectedSubject =
      job.detectedSubject || (job.requestedSubject && job.requestedSubject !== 'auto' ? job.requestedSubject : 'biology');
    const detectedYear = job.detectedYear || job.requestedYear || new Date().getFullYear();
    const board =
      job.requestedBoard?.trim() || (effectiveType === 'past-paper' ? 'BISE Hyderabad' : 'Sindh Textbook Board');
    const language = job.requestedLanguage || 'English';

    if (effectiveType === 'past-paper') {
      const id = job.publishedDocId || `paper-${crypto.randomUUID().slice(0, 8)}`;
      const exists = store.customPapers.some((p) => p.id === id || (job.fileHash && p.fileHash === job.fileHash));
      if (!exists) {
        store.customPapers.unshift({
          id,
          title,
          subject: detectedSubject,
          classLevel: detectedClass,
          board,
          year: detectedYear,
          examType: 'Annual Past Paper',
          verificationStatus: 'independent-archive',
          sourceLabel: 'Admin Uploaded PDF',
          description:
            job.requestedDescription?.trim() ||
            `Processed PDF past paper (${job.pageCount || 1} pages) uploaded to EduBridge archive.`,
          url: pdfUrl,
          fileName: job.fileName,
          storedFileName: job.storedFileName,
          fileSizeBytes: job.fileSizeBytes,
          pageCount: job.pageCount,
          extractedSnippet: job.extractedSnippet,
          fileHash: job.fileHash,
          jobId: job.id,
          language,
          solutionStatus: 'Unsolved',
          isRepeated: false,
          contentStatus: 'published',
          tags: [board, `Class ${detectedClass}`, String(detectedYear)],
          createdAt: job.completedAt || job.createdAt,
        });
        changed = true;
      }
    } else if (effectiveType === 'notes') {
      const id = job.publishedDocId || `unote-${crypto.randomUUID().slice(0, 8)}`;
      const exists = store.uploadedNotes.some((n) => n.id === id || (job.fileHash && n.fileHash === job.fileHash));
      if (!exists) {
        store.uploadedNotes.unshift({
          id,
          title,
          subject: detectedSubject,
          classLevel: detectedClass,
          chapter: job.requestedChapter?.trim() || 'General Study Notes',
          board,
          year: detectedYear,
          language,
          description:
            job.requestedDescription?.trim() ||
            `Processed PDF study notes (${job.pageCount || 1} pages) searchable across EduBridge.`,
          pdfUrl,
          fileName: job.fileName,
          storedFileName: job.storedFileName,
          fileSizeBytes: job.fileSizeBytes,
          pageCount: job.pageCount,
          extractedSnippet: job.extractedSnippet,
          fileHash: job.fileHash,
          jobId: job.id,
          contentStatus: 'published',
          createdAt: job.completedAt || job.createdAt,
          updatedAt: job.updatedAt,
        });
        changed = true;
      }
    } else {
      const id = job.publishedDocId || `tb-${crypto.randomUUID().slice(0, 8)}`;
      const exists = store.textbooks.some((tb) => tb.id === id || (job.fileHash && tb.fileHash === job.fileHash));
      if (!exists) {
        store.textbooks.unshift({
          id,
          title,
          titleUr: title,
          subject: detectedSubject,
          classLevel: detectedClass,
          board: board === 'BISE Hyderabad' ? 'Sindh Textbook Board' : board,
          edition: `${detectedYear} PDF Edition`,
          language,
          description:
            job.requestedDescription?.trim() || `Processed STBB Textbook PDF (${job.pageCount || 1} pages).`,
          pdfUrl,
          fileName: job.fileName,
          storedFileName: job.storedFileName,
          fileSizeBytes: job.fileSizeBytes,
          pageCount: job.pageCount,
          extractedSnippet: job.extractedSnippet,
          fileHash: job.fileHash,
          jobId: job.id,
          chaptersList: [],
          definitions: [],
          exercisesCount: 0,
          availability: 'uploaded-pdf',
          contentStatus: 'published',
          updatedAt: job.completedAt || job.updatedAt,
        });
        changed = true;
      }
    }
  }

  if (changed) {
    writeStore(store);
  }
}

export function resumeInterruptedPdfJobs(): void {
  reconcilePdfRegistryAndStore();
  const jobs = readPdfJobs();
  let changed = false;
  const nowIso = new Date().toISOString();
  const updated = jobs.map((job) => {
    if (job.status === 'Processing') {
      changed = true;
      return { ...job, status: 'Uploaded' as PdfUploadStatus, updatedAt: nowIso };
    }
    return job;
  });
  if (changed) {
    writePdfJobs(updated);
  }
  for (const job of updated) {
    if (job.status === 'Uploaded') {
      enqueuePdfJob(job.id);
    } else if (
      job.status === 'Failed' &&
      job.storedFileName &&
      job.nextRetryAt &&
      Date.parse(job.nextRetryAt) <= Date.now()
    ) {
      upsertPdfJob({ ...job, status: 'Uploaded', nextRetryAt: null, updatedAt: nowIso });
      enqueuePdfJob(job.id);
    }
  }
}
