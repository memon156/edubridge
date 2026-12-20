import crypto from 'crypto';
import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { NOTES_DIR, TEXTBOOK_DIR, UPLOAD_DIR } from '../config/env';
import { type AuthRequest, parseAdminEmails, requireAdmin } from '../middleware/auth';
import {
  normalizeStatus,
  readPdfJobs,
  readStore,
  type StoredChapterResource,
  type StoredDiagramNote,
  type StoredMcqRecord,
  writePdfJobs,
  writeStore,
} from '../services/store';
import {
  clampInt,
  hasPdfMagicHeader,
  isValidHttpUrl,
  isValidIsoDate,
  isValidPdfExtension,
  isValidSafeId,
  sanitizePdfFilename,
  validateBoundedString,
} from '../utils/validation';

export const adminRouter = Router();

adminRouter.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const store = readStore();
  const totalStudyMinutes = store.studyProgress.reduce((acc, sp) => {
    const mins = Array.isArray(sp.studySessions)
      ? sp.studySessions.reduce<number>((s, x) => s + (Number((x as { minutes?: unknown }).minutes) || 0), 0)
      : 0;
    return acc + mins;
  }, 0);
  res.json({
    totalUsers: store.users.length,
    customPaperCount: store.customPapers.length,
    contactMessageCount: store.contactMessages.length,
    users: store.users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      classLevel: u.classLevel,
      board: u.board,
      createdAt: u.createdAt,
    })),
    customPapers: store.customPapers,
    contactMessages: store.contactMessages,
    adminMcqs: store.adminMcqs,
    customSubjects: store.subjects,
    customChapters: store.chapters,
    textbooks: store.textbooks,
    uploadedNotes: store.uploadedNotes,
    adminNotes: store.adminNotes,
    shortLongQuestions: store.shortLongQuestions,
    adminDiagrams: store.adminDiagrams,
    dailyChallengeOverrides: store.dailyChallengeOverrides,
    gamificationConfig: store.gamificationConfig,
    chapterResources: store.chapterResources,
    diagramNotes: store.diagramNotes,
    aiUsage: store.aiUsage,
    systemErrors: store.systemErrors,
    studentActivity: {
      totalQuizResults: store.quizResults.length,
      totalSavedNotes: store.notes.length,
      activeLearners: store.studyProgress.length,
      totalStudyMinutes,
      totalConversations: store.aiConversations.length,
    },
    adminSettings: store.adminSettings,
  });
});

function classifyServerPdfUrl(url?: unknown): 'cloud' | 'localDisk' | 'external' | 'none' {
  if (typeof url !== 'string' || !url.trim()) return 'none';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://firebasestorage.googleapis.com/') ||
    trimmed.startsWith('https://storage.googleapis.com/')
  ) {
    return 'cloud';
  }
  if (
    trimmed.startsWith('/api/textbooks/file/') ||
    trimmed.startsWith('/api/papers/file/') ||
    trimmed.startsWith('/api/notes/file/')
  ) {
    return 'localDisk';
  }
  if (/^https?:\/\//i.test(trimmed)) return 'external';
  return 'none';
}

adminRouter.get('/api/admin/system-status', requireAdmin, (req: AuthRequest, res) => {
  const store = readStore();
  let cloud = 0;
  let localDisk = 0;
  let external = 0;
  const urls: unknown[] = [
    ...store.textbooks.map((tb) => tb.pdfUrl),
    ...store.customPapers.map((p) => p.url),
    ...store.uploadedNotes.map((n) => n.pdfUrl),
  ];
  for (const u of urls) {
    const kind = classifyServerPdfUrl(u);
    if (kind === 'cloud') cloud += 1;
    else if (kind === 'localDisk') localDisk += 1;
    else if (kind === 'external') external += 1;
  }

  res.json({
    adminAccessMethod: req.authUser?.adminMethod || 'passcode',
    allowlistConfigured: parseAdminEmails(process.env.ADMIN_EMAILS).length > 0,
    passcodeConfigured: Boolean((process.env.ADMIN_PASSCODE || '').trim() || store.adminHash),
    firebaseConfigured: fs.existsSync(path.resolve(process.cwd(), 'firebase-applet-config.json')),
    pdfCounts: {
      total: cloud + localDisk + external,
      cloud,
      localDisk,
      external,
    },
  });
});

adminRouter.patch('/api/admin/papers/:id/verify', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid paper ID.' });
    return;
  }
  const { verificationStatus, contentStatus } = req.body || {};
  const store = readStore();
  const idx = store.customPapers.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Paper not found.' });
    return;
  }
  if (typeof verificationStatus === 'string' && verificationStatus.trim()) {
    store.customPapers[idx].verificationStatus = verificationStatus.trim().slice(0, 60);
  }
  if (contentStatus) {
    store.customPapers[idx].contentStatus = normalizeStatus(contentStatus, 'published');
  }
  writeStore(store);
  res.json({ paper: store.customPapers[idx] });
});

adminRouter.delete('/api/admin/papers/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid paper ID.' });
    return;
  }
  const store = readStore();
  const target = store.customPapers.find((p) => p.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Paper not found.' });
    return;
  }
  const fileRef = target.storedFileName || target.fileName;
  if (fileRef) {
    const resolved = path.resolve(UPLOAD_DIR, path.basename(fileRef));
    if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }
  store.customPapers = store.customPapers.filter((p) => p.id !== req.params.id);
  writeStore(store);
  writePdfJobs(readPdfJobs().filter((j) => j.publishedDocId !== req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/api/admin/subjects', requireAdmin, (req, res) => {
  const { name, nameUr, code, accent, classLevels, category, electiveGroup, contentStatus } = req.body || {};
  const cleanName = validateBoundedString(name, { min: 1, max: 80 });
  if (!cleanName) {
    res.status(400).json({ error: 'Subject name (1–80 chars) is required.' });
    return;
  }
  const cleanId =
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || `subj-${crypto.randomUUID().slice(0, 6)}`;
  const record = {
    id: cleanId,
    name: cleanName,
    nameUr: validateBoundedString(nameUr, { min: 1, max: 80 }) || cleanName,
    code:
      typeof code === 'string' && code.trim()
        ? code.trim().toUpperCase().slice(0, 6)
        : cleanId.slice(0, 3).toUpperCase(),
    accent: typeof accent === 'string' ? accent.slice(0, 24) : '#28C7F7',
    classLevels: (() => {
      if (!Array.isArray(classLevels)) return ['9', '10'];
      const valid = Array.from(new Set(classLevels.filter((v) => v === '9' || v === '10')));
      return valid.length > 0 ? valid : ['9', '10'];
    })(),
    category: category === 'science' || category === 'compulsory' ? category : 'math-lang',
    ...(typeof electiveGroup === 'string' && electiveGroup.trim()
      ? { electiveGroup: electiveGroup.trim().slice(0, 40) }
      : {}),
    isCustom: true,
    contentStatus: normalizeStatus(contentStatus, 'published'),
    createdAt: new Date().toISOString(),
  };
  const store = readStore();
  store.subjects = [record, ...store.subjects.filter((s) => s.id !== record.id)];
  writeStore(store);
  res.status(201).json({ subject: record });
});

adminRouter.delete('/api/admin/subjects/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 1, 100)) {
    res.status(400).json({ error: 'Invalid subject ID.' });
    return;
  }
  const store = readStore();
  store.subjects = store.subjects.filter((s) => s.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true });
});

adminRouter.post('/api/admin/chapters', requireAdmin, (req, res) => {
  const {
    number,
    classLevel,
    subject,
    title,
    titleUr,
    summary,
    keyObjectives,
    estimatedMinutes,
    diagramId,
    contentStatus,
  } = req.body || {};
  const cleanTitle = validateBoundedString(title, { min: 1, max: 140 });
  if (!cleanTitle) {
    res.status(400).json({ error: 'Chapter title (1–140 chars) is required.' });
    return;
  }
  const record = {
    id: `ch-${crypto.randomUUID().slice(0, 8)}`,
    number: clampInt(number, 1, 50, 1),
    classLevel: classLevel === '10' ? '10' : '9',
    subject: validateBoundedString(subject, { min: 1, max: 40 }) || 'biology',
    title: cleanTitle,
    titleUr: validateBoundedString(titleUr, { min: 1, max: 140 }) || cleanTitle,
    summary: typeof summary === 'string' ? summary.trim().slice(0, 500) : '',
    keyObjectives: Array.isArray(keyObjectives)
      ? keyObjectives.map(String).filter(Boolean).slice(0, 8)
      : [],
    estimatedMinutes: clampInt(estimatedMinutes, 10, 240, 45),
    ...(typeof diagramId === 'string' && diagramId.trim() ? { diagramId: diagramId.trim().slice(0, 80) } : {}),
    contentStatus: normalizeStatus(contentStatus, 'published'),
    isCustom: true,
    createdAt: new Date().toISOString(),
  };
  const store = readStore();
  store.chapters.unshift(record);
  writeStore(store);
  res.status(201).json({ chapter: record });
});

adminRouter.patch('/api/admin/chapters/:id/status', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid chapter ID.' });
    return;
  }
  const store = readStore();
  const target = store.chapters.find((c) => c.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Chapter not found.' });
    return;
  }
  target.contentStatus = normalizeStatus(req.body?.contentStatus, 'published');
  writeStore(store);
  res.json({ chapter: target });
});

adminRouter.delete('/api/admin/chapters/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid chapter ID.' });
    return;
  }
  const store = readStore();
  store.chapters = store.chapters.filter((c) => c.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true });
});

adminRouter.post('/api/admin/textbooks', requireAdmin, (req, res) => {
  const {
    title,
    titleUr,
    subject,
    classLevel,
    edition,
    language,
    description,
    chaptersList,
    exercisesCount,
    fileName,
    storedFileName: preUploadedFileName,
    pdfBase64,
    url,
    contentStatus,
  } = req.body || {};
  const cleanTitle = validateBoundedString(title, { min: 1, max: 160 });
  if (!cleanTitle) {
    res.status(400).json({ error: 'Textbook title (1–160 chars) is required.' });
    return;
  }
  const id = `tb-${crypto.randomUUID().slice(0, 8)}`;
  let storedFileName: string | undefined;

  if (typeof preUploadedFileName === 'string' && preUploadedFileName.trim().length > 0) {
    const safeName = path.basename(preUploadedFileName.trim());
    const resolvedFile = path.resolve(TEXTBOOK_DIR, safeName);
    if (!resolvedFile.startsWith(TEXTBOOK_DIR + path.sep) || !fs.existsSync(resolvedFile)) {
      res.status(400).json({ error: 'Uploaded textbook PDF file was not found on the server.' });
      return;
    }
    storedFileName = safeName;
  } else if (typeof pdfBase64 === 'string' && pdfBase64.length > 0) {
    if (fileName !== undefined && !isValidPdfExtension(fileName)) {
      res.status(400).json({ error: 'Only .pdf files are supported.' });
      return;
    }
    const prefixMatch = pdfBase64.match(/^data:([^;]+);base64,/i);
    if (prefixMatch && !['application/pdf', 'application/x-pdf'].includes(prefixMatch[1].toLowerCase())) {
      res.status(400).json({ error: 'Invalid data URI MIME type. Only application/pdf is allowed.' });
      return;
    }
    const cleaned = pdfBase64.replace(/^data:application\/(?:x-)?pdf;base64,/i, '');
    const buffer = Buffer.from(cleaned, 'base64');
    if (buffer.length > 12 * 1024 * 1024) {
      res.status(413).json({ error: 'Use binary upload for textbook PDFs larger than 12 MB.' });
      return;
    }
    if (!hasPdfMagicHeader(buffer)) {
      res.status(400).json({ error: 'Invalid PDF file.' });
      return;
    }
    const safeOriginal = sanitizePdfFilename(fileName, 'textbook.pdf');
    storedFileName = `${id}-${safeOriginal}`;
    const targetPath = path.resolve(TEXTBOOK_DIR, storedFileName);
    if (!targetPath.startsWith(TEXTBOOK_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid textbook file name.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
  } else if (url !== undefined && String(url).trim() !== '') {
    if (!isValidHttpUrl(url)) {
      res.status(400).json({ error: 'Textbook external URL must use http or https.' });
      return;
    }
  }

  const finalPdfUrl = storedFileName
    ? `/api/textbooks/file/${encodeURIComponent(storedFileName)}`
    : typeof url === 'string' && url.trim()
    ? url.trim()
    : undefined;
  const fileSizeBytes = storedFileName
    ? (() => {
        try {
          return fs.statSync(path.resolve(TEXTBOOK_DIR, storedFileName)).size;
        } catch {
          return undefined;
        }
      })()
    : undefined;

  const record = {
    id,
    title: cleanTitle,
    titleUr: validateBoundedString(titleUr, { min: 1, max: 160 }) || cleanTitle,
    subject: validateBoundedString(subject, { min: 1, max: 40 }) || 'biology',
    classLevel: classLevel === '10' ? '10' : '9',
    board: 'Sindh Textbook Board',
    edition: validateBoundedString(edition, { min: 1, max: 100 }) || 'Uploaded Study Edition',
    language: language === 'Urdu' || language === 'Sindhi' ? language : 'English',
    description: typeof description === 'string' ? description.trim().slice(0, 800) : '',
    ...(finalPdfUrl ? { pdfUrl: finalPdfUrl } : {}),
    ...(storedFileName ? { fileName: storedFileName } : {}),
    ...(fileSizeBytes ? { fileSizeBytes } : {}),
    chaptersList: Array.isArray(chaptersList) ? chaptersList.map(String).filter(Boolean).slice(0, 40) : [],
    definitions: [],
    exercisesCount: clampInt(exercisesCount, 0, 500, 0),
    availability: finalPdfUrl ? 'uploaded-pdf' : 'chapter-guide',
    contentStatus: normalizeStatus(contentStatus, 'published'),
    updatedAt: new Date().toISOString(),
  };
  const store = readStore();
  store.textbooks.unshift(record);
  writeStore(store);
  res.status(201).json({ textbook: record });
});

adminRouter.patch('/api/admin/textbooks/:id/status', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid textbook ID.' });
    return;
  }
  const store = readStore();
  const target = store.textbooks.find((tb) => tb.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Textbook not found.' });
    return;
  }
  target.contentStatus = normalizeStatus(req.body?.contentStatus, 'published');
  target.updatedAt = new Date().toISOString();
  writeStore(store);
  res.json({ textbook: target });
});

adminRouter.delete('/api/admin/textbooks/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid textbook ID.' });
    return;
  }
  const store = readStore();
  const target = store.textbooks.find((tb) => tb.id === req.params.id);
  const fileRef =
    target && typeof target.storedFileName === 'string'
      ? target.storedFileName
      : target && typeof target.fileName === 'string'
      ? target.fileName
      : '';
  if (fileRef) {
    const resolved = path.resolve(TEXTBOOK_DIR, path.basename(fileRef));
    if (resolved.startsWith(TEXTBOOK_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }
  store.textbooks = store.textbooks.filter((tb) => tb.id !== req.params.id);
  writeStore(store);
  writePdfJobs(readPdfJobs().filter((j) => j.publishedDocId !== req.params.id));
  res.json({ ok: true });
});

adminRouter.delete('/api/admin/uploaded-notes/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid uploaded note ID.' });
    return;
  }
  const store = readStore();
  const target = store.uploadedNotes.find((n) => n.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Uploaded note PDF not found.' });
    return;
  }
  const fileRef = target.storedFileName || target.fileName;
  if (fileRef) {
    const resolved = path.resolve(NOTES_DIR, path.basename(fileRef));
    if (resolved.startsWith(NOTES_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  }
  store.uploadedNotes = store.uploadedNotes.filter((n) => n.id !== req.params.id);
  writeStore(store);
  writePdfJobs(readPdfJobs().filter((j) => j.publishedDocId !== req.params.id));
  res.json({ ok: true });
});

adminRouter.post('/api/admin/notes', requireAdmin, (req, res) => {
  const b = req.body || {};
  const cleanTitle = validateBoundedString(b.title, { min: 1, max: 160 });
  if (!cleanTitle) {
    res.status(400).json({ error: 'Structured note title (1–160 chars) is required.' });
    return;
  }
  const record = {
    id: `anote-${crypto.randomUUID().slice(0, 8)}`,
    title: cleanTitle,
    classLevel: b.classLevel === '10' ? '10' : '9',
    subject: validateBoundedString(b.subject, { min: 1, max: 40 }) || 'biology',
    chapterId: validateBoundedString(b.chapterId, { min: 1, max: 60 }) || 'custom-chapter',
    chapter: validateBoundedString(b.chapter, { min: 1, max: 120 }) || 'Chapter 1',
    language: b.language === 'Urdu' || b.language === 'Sindhi' ? b.language : 'English',
    overview: String(b.overview || '').slice(0, 1500),
    keyConcepts: Array.isArray(b.keyConcepts) ? b.keyConcepts.map(String).filter(Boolean).slice(0, 30) : [],
    definitions: Array.isArray(b.definitions) ? b.definitions.slice(0, 30) : [],
    explanations: String(b.explanations || '').slice(0, 6000),
    formulas: Array.isArray(b.formulas) ? b.formulas.map(String).filter(Boolean).slice(0, 30) : [],
    solvedExamples: String(b.solvedExamples || '').slice(0, 3000),
    shortQuestions: Array.isArray(b.shortQuestions) ? b.shortQuestions.slice(0, 30) : [],
    longQuestions: Array.isArray(b.longQuestions) ? b.longQuestions.slice(0, 20) : [],
    mcqsSummary: Array.isArray(b.mcqsSummary) ? b.mcqsSummary.map(String).filter(Boolean).slice(0, 30) : [],
    diagramsToPractice: Array.isArray(b.diagramsToPractice)
      ? b.diagramsToPractice.map(String).filter(Boolean).slice(0, 20)
      : [],
    commonMistakes: Array.isArray(b.commonMistakes) ? b.commonMistakes.map(String).filter(Boolean).slice(0, 20) : [],
    quickRevisionSheet: String(b.quickRevisionSheet || '').slice(0, 2000),
    contentStatus: normalizeStatus(b.contentStatus, 'published'),
    updatedAt: new Date().toISOString(),
  };
  const store = readStore();
  store.adminNotes.unshift(record);
  writeStore(store);
  res.status(201).json({ note: record });
});

adminRouter.patch('/api/admin/notes/:id/status', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid note ID.' });
    return;
  }
  const store = readStore();
  const target = store.adminNotes.find((n) => n.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Note not found.' });
    return;
  }
  target.contentStatus = normalizeStatus(req.body?.contentStatus, 'published');
  target.updatedAt = new Date().toISOString();
  writeStore(store);
  res.json({ note: target });
});

adminRouter.delete('/api/admin/notes/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid note ID.' });
    return;
  }
  const store = readStore();
  store.adminNotes = store.adminNotes.filter((n) => n.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true });
});

adminRouter.post('/api/admin/short-long', requireAdmin, (req, res) => {
  const b = req.body || {};
  const cleanQ = validateBoundedString(b.question, { min: 1, max: 800 });
  const cleanAns = validateBoundedString(b.answer, { min: 1, max: 5000 });
  if (!cleanQ || !cleanAns) {
    res.status(400).json({ error: 'Question and model answer are required.' });
    return;
  }
  const record = {
    id: `admin-qa-${crypto.randomUUID().slice(0, 8)}`,
    classLevel: b.classLevel === '10' ? '10' : '9',
    subject: validateBoundedString(b.subject, { min: 1, max: 40 }) || 'biology',
    chapterId: validateBoundedString(b.chapterId, { min: 1, max: 60 }) || 'custom-chapter',
    chapterTitle: validateBoundedString(b.chapterTitle, { min: 1, max: 120 }) || 'Chapter Q&A',
    type: b.type === 'long' ? 'long' : 'short',
    question: cleanQ,
    answer: cleanAns,
    keyPoints: Array.isArray(b.keyPoints) ? b.keyPoints.map(String).filter(Boolean).slice(0, 12) : [],
    marks: clampInt(b.marks, 1, 20, b.type === 'long' ? 8 : 3),
    ...(typeof b.boardStyleTip === 'string' && b.boardStyleTip.trim()
      ? { boardStyleTip: b.boardStyleTip.trim().slice(0, 300) }
      : {}),
    language: b.language === 'Urdu' || b.language === 'Sindhi' ? b.language : 'English',
    contentStatus: normalizeStatus(b.contentStatus, 'published'),
  };
  const store = readStore();
  store.shortLongQuestions.unshift(record);
  writeStore(store);
  res.status(201).json({ item: record });
});

adminRouter.patch('/api/admin/short-long/:id/status', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid question ID.' });
    return;
  }
  const store = readStore();
  const target = store.shortLongQuestions.find((q) => q.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'Question not found.' });
    return;
  }
  target.contentStatus = normalizeStatus(req.body?.contentStatus, 'published');
  writeStore(store);
  res.json({ item: target });
});

adminRouter.delete('/api/admin/short-long/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid question ID.' });
    return;
  }
  const store = readStore();
  store.shortLongQuestions = store.shortLongQuestions.filter((q) => q.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true });
});

adminRouter.post('/api/admin/mcqs', requireAdmin, (req, res) => {
  const {
    classLevel,
    subject,
    chapterId,
    chapterTitle,
    topic,
    difficulty,
    question,
    options,
    correctIndex,
    explanation,
    diagramId,
    contentStatus,
  } = req.body || {};
  const cleanQ = validateBoundedString(question, { min: 1, max: 600 });
  if (!cleanQ || !Array.isArray(options) || options.length !== 4 || options.some((o) => typeof o !== 'string' || !o.trim())) {
    res.status(400).json({ error: 'Question text and 4 non-empty options are required.' });
    return;
  }
  const record: StoredMcqRecord = {
    id: `admin-mcq-${crypto.randomUUID().slice(0, 8)}`,
    classLevel: classLevel === '10' ? '10' : '9',
    subject: validateBoundedString(subject, { min: 1, max: 32 }) || 'biology',
    chapterId: validateBoundedString(chapterId, { min: 1, max: 60 }) || 'custom-chapter',
    chapterTitle: validateBoundedString(chapterTitle, { min: 1, max: 120 }) || 'Admin Practice Question',
    topic: validateBoundedString(topic, { min: 1, max: 80 }) || 'Core Syllabus',
    difficulty:
      difficulty === 'easy' || difficulty === 'hard' || difficulty === 'board-challenge' ? difficulty : 'medium',
    question: cleanQ,
    options: [
      options[0].trim().slice(0, 240),
      options[1].trim().slice(0, 240),
      options[2].trim().slice(0, 240),
      options[3].trim().slice(0, 240),
    ],
    correctIndex: clampInt(correctIndex, 0, 3, 0),
    explanation: typeof explanation === 'string' ? explanation.trim().slice(0, 600) : '',
    ...(typeof diagramId === 'string' && diagramId.trim() ? { diagramId: diagramId.trim().slice(0, 80) } : {}),
    contentStatus: normalizeStatus(contentStatus, 'published'),
  };
  const store = readStore();
  store.adminMcqs.unshift(record);
  writeStore(store);
  res.status(201).json({ mcq: record });
});

adminRouter.patch('/api/admin/mcqs/:id/status', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid MCQ ID.' });
    return;
  }
  const store = readStore();
  const target = store.adminMcqs.find((m) => m.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'MCQ not found.' });
    return;
  }
  target.contentStatus = normalizeStatus(req.body?.contentStatus, 'published');
  writeStore(store);
  res.json({ mcq: target });
});

adminRouter.delete('/api/admin/mcqs/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid MCQ ID.' });
    return;
  }
  const store = readStore();
  store.adminMcqs = store.adminMcqs.filter((m) => m.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true });
});

adminRouter.post('/api/admin/diagrams', requireAdmin, (req, res) => {
  const b = req.body || {};
  const cleanTitle = validateBoundedString(b.title, { min: 1, max: 120 });
  if (!cleanTitle) {
    res.status(400).json({ error: 'Diagram title (1–120 chars) is required.' });
    return;
  }
  const record = {
    id: `adm-diag-${crypto.randomUUID().slice(0, 8)}`,
    title: cleanTitle,
    titleUr: validateBoundedString(b.titleUr, { min: 1, max: 120 }) || cleanTitle,
    subject: validateBoundedString(b.subject, { min: 1, max: 40 }) || 'biology',
    classLevel: b.classLevel === '10' ? '10' : '9',
    chapterTitle: validateBoundedString(b.chapterTitle, { min: 1, max: 120 }) || 'Curriculum Visual',
    summary: typeof b.summary === 'string' ? b.summary.trim().slice(0, 600) : '',
    keyTakeaways: Array.isArray(b.keyTakeaways) ? b.keyTakeaways.map(String).filter(Boolean).slice(0, 12) : [],
    viewBox: '0 0 760 520',
    renderType: typeof b.renderType === 'string' ? b.renderType.slice(0, 40) : 'plant-cell',
    annotations: Array.isArray(b.annotations) ? b.annotations.slice(0, 40) : [],
    contentStatus: normalizeStatus(b.contentStatus, 'published'),
  };
  const store = readStore();
  store.adminDiagrams.unshift(record);
  writeStore(store);
  res.status(201).json({ diagram: record });
});

adminRouter.delete('/api/admin/diagrams/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid diagram ID.' });
    return;
  }
  const store = readStore();
  store.adminDiagrams = store.adminDiagrams.filter((d) => d.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true });
});

adminRouter.get('/api/admin/metrics', requireAdmin, (_req, res) => {
  const store = readStore();
  res.json({
    aiUsage: store.aiUsage,
    systemErrors: store.systemErrors,
  });
});

adminRouter.delete('/api/admin/system-errors', requireAdmin, (_req, res) => {
  const store = readStore();
  store.systemErrors = [];
  writeStore(store);
  res.json({ ok: true });
});

adminRouter.put('/api/admin/daily-challenge', requireAdmin, (req, res) => {
  const { date, title, questionIds } = req.body || {};
  const targetDate = isValidIsoDate(date) ? date.trim() : new Date().toISOString().slice(0, 10);
  const ids = Array.isArray(questionIds) ? questionIds.map(String).filter(Boolean).slice(0, 10) : [];
  const store = readStore();
  if (ids.length === 0) {
    delete store.dailyChallengeOverrides[targetDate];
  } else {
    store.dailyChallengeOverrides[targetDate] = {
      date: targetDate,
      title: validateBoundedString(title, { min: 1, max: 120 }) || 'Featured Daily Challenge',
      questionIds: ids,
    };
  }
  writeStore(store);
  res.json({ dailyChallengeOverrides: store.dailyChallengeOverrides });
});

adminRouter.put('/api/admin/gamification', requireAdmin, (req, res) => {
  const { xpPerChapter, xpPerQuizCorrect, xpPerDailyCorrect, weeklyXpGoalDefault, achievementRules } = req.body || {};
  const store = readStore();
  store.gamificationConfig = {
    xpPerChapter: clampInt(xpPerChapter, 5, 200, store.gamificationConfig.xpPerChapter),
    xpPerQuizCorrect: clampInt(xpPerQuizCorrect, 1, 100, store.gamificationConfig.xpPerQuizCorrect),
    xpPerDailyCorrect: clampInt(xpPerDailyCorrect, 1, 100, store.gamificationConfig.xpPerDailyCorrect),
    weeklyXpGoalDefault: clampInt(weeklyXpGoalDefault, 50, 2000, store.gamificationConfig.weeklyXpGoalDefault),
    achievementRules: Array.isArray(achievementRules) ? achievementRules.slice(0, 30) : store.gamificationConfig.achievementRules,
  };
  writeStore(store);
  res.json({ gamificationConfig: store.gamificationConfig });
});

adminRouter.post('/api/admin/chapter-resources', requireAdmin, (req, res) => {
  const { chapterId, title, description, url } = req.body || {};
  const cleanChapterId = validateBoundedString(chapterId, { min: 1, max: 80 });
  const cleanTitle = validateBoundedString(title, { min: 1, max: 140 });
  if (!cleanChapterId || !cleanTitle) {
    res.status(400).json({ error: 'Chapter ID and resource title are required.' });
    return;
  }
  if (typeof url === 'string' && url.trim() && !isValidHttpUrl(url)) {
    res.status(400).json({ error: 'Resource URL must use http or https.' });
    return;
  }
  const record: StoredChapterResource = {
    id: `cres-${crypto.randomUUID().slice(0, 8)}`,
    chapterId: cleanChapterId,
    title: cleanTitle,
    description: typeof description === 'string' ? description.trim().slice(0, 500) : '',
    ...(typeof url === 'string' && url.trim() ? { url: url.trim() } : {}),
    createdAt: new Date().toISOString(),
  };
  const store = readStore();
  store.chapterResources.unshift(record);
  writeStore(store);
  res.status(201).json({ resource: record });
});

adminRouter.delete('/api/admin/chapter-resources/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid resource ID.' });
    return;
  }
  const store = readStore();
  store.chapterResources = store.chapterResources.filter((r) => r.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true });
});

adminRouter.post('/api/admin/diagram-notes', requireAdmin, (req, res) => {
  const { diagramId, title, content } = req.body || {};
  const cleanDiagramId = validateBoundedString(diagramId, { min: 1, max: 80 });
  const cleanTitle = validateBoundedString(title, { min: 1, max: 120 });
  const cleanContent = validateBoundedString(content, { min: 1, max: 800 });
  if (!cleanDiagramId || !cleanTitle || !cleanContent) {
    res.status(400).json({ error: 'Diagram ID, title, and study note content are required.' });
    return;
  }
  const record: StoredDiagramNote = {
    id: `dnote-${crypto.randomUUID().slice(0, 8)}`,
    diagramId: cleanDiagramId,
    title: cleanTitle,
    content: cleanContent,
    createdAt: new Date().toISOString(),
  };
  const store = readStore();
  store.diagramNotes.unshift(record);
  writeStore(store);
  res.status(201).json({ note: record });
});

adminRouter.delete('/api/admin/diagram-notes/:id', requireAdmin, (req, res) => {
  if (!isValidSafeId(req.params.id, 2, 100)) {
    res.status(400).json({ error: 'Invalid diagram note ID.' });
    return;
  }
  const store = readStore();
  store.diagramNotes = store.diagramNotes.filter((n) => n.id !== req.params.id);
  writeStore(store);
  res.json({ ok: true });
});

adminRouter.put('/api/admin/settings', requireAdmin, (req, res) => {
  const { platformAnnouncement, allowStudentUploads, maintenanceNotice, maxAiRequestsPerMinute } = req.body || {};
  const store = readStore();
  store.adminSettings = {
    ...store.adminSettings,
    platformAnnouncement:
      typeof platformAnnouncement === 'string'
        ? platformAnnouncement.trim().slice(0, 300)
        : store.adminSettings.platformAnnouncement,
    allowStudentUploads:
      typeof allowStudentUploads === 'boolean' ? allowStudentUploads : store.adminSettings.allowStudentUploads,
    maxAiRequestsPerMinute:
      maxAiRequestsPerMinute !== undefined
        ? clampInt(maxAiRequestsPerMinute, 5, 200, store.adminSettings.maxAiRequestsPerMinute)
        : store.adminSettings.maxAiRequestsPerMinute,
    maintenanceNotice:
      typeof maintenanceNotice === 'string'
        ? maintenanceNotice.trim().slice(0, 300)
        : store.adminSettings.maintenanceNotice,
    updatedAt: new Date().toISOString(),
  };
  writeStore(store);
  res.json({ adminSettings: store.adminSettings });
});
