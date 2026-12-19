import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, RequestHandler } from 'express';
import { GoogleGenAI } from '@google/genai';
import { CHAPTERS, MCQ_BANK, SOLVED_QA, SUBJECT_META } from '../src/data/curriculum';
import { generateWithFallback } from './services/gemini';
import {
  buildExamPaperAssembly,
  calculateBiseGrade,
  computeBankCoverageAudit,
  getSubjectExamBlueprint,
  nextAdaptiveDifficulty,
  selectAdaptiveMcq,
  type ExamDifficultyMode,
} from '../src/data/examBlueprints';
import type {
  BoardExamMode,
  BoardName,
  ChapterInfo,
  ClassLevel,
  ContentStatus,
  CustomExamPaper,
  MCQQuestion,
  PastPaper,
  QuestionDifficulty,
  QuestionSourceTier,
  SolvedQuestion,
  SubjectId,
  SubjectMetaItem,
} from '../src/types/edu';

export interface ExamSessionRecord {
  token: string;
  createdAt: string;
  expiresAt: number;
  durationMinutes: number;
  classLevel: ClassLevel;
  subject: SubjectId;
  board: BoardName;
  examTypeMode: BoardExamMode;
  difficultyMode: ExamDifficultyMode;
  adaptiveMode: boolean;
  customExamId?: string;
  mcqs: MCQQuestion[];
  shorts: SolvedQuestion[];
  longs: SolvedQuestion[];
  shortAttemptTarget: number;
  longAttemptTarget: number;
  adaptivePool: MCQQuestion[];
  adaptiveAnswers: Record<string, number>;
  currentDifficulty: QuestionDifficulty;
  consecutiveCorrect: number;
  maxAdaptiveMcqs: number;
  difficultyTrajectory: Array<{ step: number; difficulty: QuestionDifficulty; wasCorrect: boolean }>;
  submittedAt?: string;
}

export interface ExamEngineStoreSlice {
  subjects: Array<Record<string, unknown>>;
  chapters: Array<Record<string, unknown>>;
  textbooks: Array<Record<string, unknown>>;
  uploadedNotes: Array<{ id: string; title: string; storedFileName?: string; extractedText?: string }>;
  customPapers: Array<{ id: string; title: string; storedFileName?: string; extractedText?: string; verificationStatus?: string; classLevel?: string; subject?: string }>;
  adminMcqs: Array<Record<string, unknown>>;
  shortLongQuestions: Array<Record<string, unknown>>;
  customExams: CustomExamPaper[];
}

export interface ExamEngineDeps {
  dataDir: string;
  readStore: () => ExamEngineStoreSlice;
  writeStore: (next: ExamEngineStoreSlice) => void;
  requireAdmin: RequestHandler;
  rateLimitAi: RequestHandler;
  getGeminiClient: () => GoogleGenAI | null;
  resolveStoredPdfPath: (storedFileName: string) => { filePath: string } | null;
  extractReadablePdfText: (filePath: string, fileSizeBytes: number) => Promise<{ pageCount: number; extractedText: string; extractedSnippet: string }>;
  normalizeStatus: (status?: unknown, fallback?: ContentStatus) => ContentStatus;
  isPublicStatus: (status?: unknown) => boolean;
  logSystemError: (route: string, message: string, severity?: 'warn' | 'error') => void;
}

const VALID_DIFFICULTIES: QuestionDifficulty[] = ['easy', 'medium', 'hard', 'board-challenge'];
const VALID_SOURCE_TIERS: QuestionSourceTier[] = [
  'stbb-textbook',
  'bise-pattern',
  'verified-past-paper',
  'textbook-exercise',
  'ai-conceptual-practice',
];
const VALID_EXAM_MODES: BoardExamMode[] = [
  'full-board',
  'subject',
  'chapter',
  'half-book',
  'full-book',
  'monthly',
  'conceptual-hard',
  'past-paper',
];

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1500) return undefined;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/api/')) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed;
  } catch {
    return undefined;
  }
  return undefined;
}

function normalizeStemKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function sanitizeMcqForStudent(m: MCQQuestion) {
  return {
    id: m.id,
    classLevel: m.classLevel,
    subject: m.subject,
    chapterId: m.chapterId,
    chapterTitle: m.chapterTitle,
    topic: m.topic,
    difficulty: m.difficulty || 'medium',
    question: m.question,
    options: m.options,
    marks: m.marks || 1,
    diagramId: m.diagramId,
    diagramImageUrl: m.diagramImageUrl,
    isBoardImportant: m.isBoardImportant,
    questionSubType: m.questionSubType,
    passageText: m.passageText,
    sourceTier: m.sourceTier || 'stbb-textbook',
    sourceReference: m.sourceReference,
    syllabusVersion: m.syllabusVersion,
    syllabusStatus: m.syllabusStatus,
  };
}

function sanitizeQaForStudent(q: SolvedQuestion) {
  return {
    id: q.id,
    classLevel: q.classLevel,
    subject: q.subject,
    chapterId: q.chapterId,
    chapterTitle: q.chapterTitle,
    type: q.type,
    difficulty: q.difficulty || (q.type === 'long' ? 'hard' : 'medium'),
    question: q.question,
    marks: q.marks,
    language: q.language,
    isBoardImportant: q.isBoardImportant,
    questionSubType: q.questionSubType,
    passageText: q.passageText,
    diagramId: q.diagramId,
    diagramImageUrl: q.diagramImageUrl,
    sourceTier: q.sourceTier || 'stbb-textbook',
    sourceReference: q.sourceReference,
    syllabusVersion: q.syllabusVersion,
    boardStyleTip: q.boardStyleTip,
    syllabusStatus: q.syllabusStatus,
  };
}

export function registerExamEngineRoutes(app: Express, deps: ExamEngineDeps): void {
  const sessionsPath = path.join(deps.dataDir, 'exam-sessions.json');
  const sessions = new Map<string, ExamSessionRecord>();

  try {
    if (fs.existsSync(sessionsPath)) {
      const parsed = JSON.parse(fs.readFileSync(sessionsPath, 'utf-8')) as ExamSessionRecord[];
      if (Array.isArray(parsed)) {
        const now = Date.now();
        for (const s of parsed) {
          if (s && s.token && s.expiresAt > now) {
            sessions.set(s.token, s);
          }
        }
      }
    }
  } catch {
    // Ignore stale session file errors cleanly
  }

  const persistSessions = () => {
    try {
      const now = Date.now();
      const active = Array.from(sessions.values())
        .filter((s) => s.expiresAt > now)
        .slice(-200);
      const tmpPath = `${sessionsPath}.${process.pid}.${crypto.randomUUID()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(active, null, 2));
      fs.renameSync(tmpPath, sessionsPath);
    } catch {
      // Non-fatal
    }
  };

  const getMergedContent = (includeUnpublished = false) => {
    const store = deps.readStore();
    const customSubjects = (store.subjects as unknown as SubjectMetaItem[]).filter(
      (s) => includeUnpublished || deps.isPublicStatus(s.contentStatus)
    );
    const subjects: SubjectMetaItem[] = [
      ...SUBJECT_META,
      ...customSubjects.filter((cs) => !SUBJECT_META.some((s) => s.id === cs.id)),
    ];

    const customChapters = (store.chapters as unknown as ChapterInfo[]).filter(
      (c) => includeUnpublished || deps.isPublicStatus(c.contentStatus)
    );
    const chapters: ChapterInfo[] = [...CHAPTERS, ...customChapters];

    const adminMcqs = (store.adminMcqs as unknown as MCQQuestion[]).filter(
      (m) => includeUnpublished || deps.isPublicStatus(m.contentStatus)
    );
    const adminQa = (store.shortLongQuestions as unknown as SolvedQuestion[]).filter(
      (q) => includeUnpublished || deps.isPublicStatus(q.contentStatus)
    );

    const mcqs: MCQQuestion[] = [...adminMcqs, ...MCQ_BANK];
    const qa: SolvedQuestion[] = [...adminQa, ...SOLVED_QA];
    const papers = (store.customPapers as unknown as PastPaper[]) || [];

    return { store, subjects, chapters, mcqs, qa, papers, adminMcqs, adminQa };
  };

  const resolveScheduleStatus = (exam: CustomExamPaper): 'upcoming' | 'active' | 'closed' => {
    const now = Date.now();
    if (exam.startsAt) {
      const startMs = Date.parse(exam.startsAt);
      if (Number.isFinite(startMs) && now < startMs) return 'upcoming';
    }
    if (exam.endsAt) {
      const endMs = Date.parse(exam.endsAt);
      if (Number.isFinite(endMs) && now > endMs) return 'closed';
    }
    return 'active';
  };

  // ==================== STUDENT SCHEDULED & ACTIVE EXAM ENDPOINTS ====================

  app.get('/api/exams/scheduled', (_req, res) => {
    const store = deps.readStore();
    const exams = (store.customExams || [])
      .filter((e) => e.isPublished && deps.isPublicStatus(e.contentStatus))
      .map((e) => ({
        id: e.id,
        title: e.title,
        classLevel: e.classLevel,
        subject: e.subject,
        board: e.board,
        examTypeMode: e.examTypeMode,
        difficultyMode: e.difficultyMode,
        chapterIds: e.chapterIds,
        durationMinutes: e.durationMinutes,
        passingPercentage: e.passingPercentage,
        mcqCount: e.mcqIds.length,
        shortCount: e.shortIds.length,
        longCount: e.longIds.length,
        totalMarks: e.totalMarks,
        instructions: e.instructions,
        startsAt: e.startsAt,
        endsAt: e.endsAt,
        scheduleStatus: resolveScheduleStatus(e),
        createdAt: e.createdAt,
      }));
    res.json({ exams });
  });

  app.post('/api/exams/start', (req, res) => {
    const b = req.body || {};
    const { mcqs: allMcqs, qa: allQa, chapters: allChapters, store } = getMergedContent(false);

    if (typeof b.customExamId === 'string' && b.customExamId.trim()) {
      const custom = (store.customExams || []).find((e) => e.id === b.customExamId.trim());
      if (!custom || !custom.isPublished || !deps.isPublicStatus(custom.contentStatus)) {
        res.status(404).json({ error: 'Scheduled examination was not found or is not published yet.' });
        return;
      }
      const sched = resolveScheduleStatus(custom);
      if (sched === 'upcoming') {
        res.status(403).json({
          error: `This scheduled examination opens on ${new Date(custom.startsAt!).toLocaleString()}.`,
          scheduleStatus: sched,
        });
        return;
      }
      if (sched === 'closed') {
        res.status(403).json({
          error: `This scheduled examination window closed on ${new Date(custom.endsAt!).toLocaleString()}.`,
          scheduleStatus: sched,
        });
        return;
      }

      const mcqMap = new Map(allMcqs.map((m) => [m.id, m]));
      const qaMap = new Map(allQa.map((q) => [q.id, q]));
      const mcqs = custom.mcqIds.map((id) => mcqMap.get(id)).filter((x): x is MCQQuestion => Boolean(x));
      const shorts = custom.shortIds.map((id) => qaMap.get(id)).filter((x): x is SolvedQuestion => Boolean(x));
      const longs = custom.longIds.map((id) => qaMap.get(id)).filter((x): x is SolvedQuestion => Boolean(x));
      const blueprint = getSubjectExamBlueprint(custom.classLevel, custom.subject);
      const token = `exm-${crypto.randomUUID()}`;
      const record: ExamSessionRecord = {
        token,
        createdAt: new Date().toISOString(),
        expiresAt: Date.now() + Math.max(custom.durationMinutes + 30, 120) * 60_000,
        durationMinutes: custom.durationMinutes,
        classLevel: custom.classLevel,
        subject: custom.subject,
        board: custom.board,
        examTypeMode: custom.examTypeMode,
        difficultyMode: custom.difficultyMode === 'adaptive' ? 'medium' : custom.difficultyMode,
        adaptiveMode: custom.difficultyMode === 'adaptive',
        customExamId: custom.id,
        mcqs,
        shorts,
        longs,
        shortAttemptTarget: shorts.length,
        longAttemptTarget: longs.length,
        adaptivePool: [],
        adaptiveAnswers: {},
        currentDifficulty: 'medium',
        consecutiveCorrect: 0,
        maxAdaptiveMcqs: mcqs.length,
        difficultyTrajectory: [],
      };
      sessions.set(token, record);
      persistSessions();

      res.json({
        examSessionToken: token,
        customExam: {
          id: custom.id,
          title: custom.title,
          instructions: custom.instructions,
          passingPercentage: custom.passingPercentage,
          totalMarks: custom.totalMarks,
        },
        blueprint,
        durationMinutes: custom.durationMinutes,
        shortAttemptTarget: shorts.length,
        longAttemptTarget: longs.length,
        provenanceSummary: {
          verifiedPastPaperCount: [...mcqs, ...shorts, ...longs].filter((x) => x.sourceTier === 'verified-past-paper').length,
          stbbAlignedCount: [...mcqs, ...shorts, ...longs].length,
          practiceGeneratedCount: 0,
          usedFallbackChapters: false,
        },
        mcqs: mcqs.map(sanitizeMcqForStudent),
        shorts: shorts.map(sanitizeQaForStudent),
        longs: longs.map(sanitizeQaForStudent),
        adaptiveState: null,
      });
      return;
    }

    const classLevel: ClassLevel = b.classLevel === '9' ? '9' : '10';
    const subject = (typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim() : 'biology') as SubjectId;
    const examTypeMode: BoardExamMode = VALID_EXAM_MODES.includes(b.examTypeMode) ? b.examTypeMode : 'full-board';
    const difficultyMode: ExamDifficultyMode =
      b.difficultyMode === 'easy' ||
      b.difficultyMode === 'medium' ||
      b.difficultyMode === 'hard' ||
      b.difficultyMode === 'board-challenge' ||
      b.difficultyMode === 'full-board'
        ? b.difficultyMode
        : 'medium';
    const adaptiveMode = Boolean(b.adaptiveMode);
    const board: BoardName =
      typeof b.board === 'string' && b.board.trim() ? (b.board.trim() as BoardName) : 'BISE Hyderabad';

    const assembled = buildExamPaperAssembly({
      allChapters,
      allMcqs,
      allQa,
      classLevel,
      subject,
      examMode: examTypeMode,
      difficultyMode,
      adaptiveMode,
      chapterId: typeof b.chapterId === 'string' ? b.chapterId : undefined,
      halfPart: b.halfPart === 'second' ? 'second' : 'first',
      monthUnit: b.monthUnit === 2 ? 2 : b.monthUnit === 3 ? 3 : 1,
    });

    const blueprint = getSubjectExamBlueprint(classLevel, subject);
    const token = `exm-${crypto.randomUUID()}`;

    // In Adaptive Mode, start with Question 1 at 'medium' (or 'easy' if selected) and pull remaining from adaptivePool
    const subjectMcqPool = allMcqs.filter((m) => m.classLevel === classLevel && m.subject === subject);
    let initialMcqs = assembled.mcqs;
    let currentDiff: QuestionDifficulty =
      difficultyMode === 'easy' || difficultyMode === 'hard' || difficultyMode === 'board-challenge'
        ? difficultyMode
        : 'medium';
    const maxAdaptiveMcqs = Math.min(Math.max(assembled.mcqs.length, 8), subjectMcqPool.length);

    if (adaptiveMode && subjectMcqPool.length > 0) {
      const first = selectAdaptiveMcq({
        pool: subjectMcqPool,
        askedIds: new Set<string>(),
        targetDifficulty: currentDiff,
      });
      initialMcqs = first ? [first] : assembled.mcqs.slice(0, 1);
      if (first) currentDiff = first.difficulty || currentDiff;
    }

    const session: ExamSessionRecord = {
      token,
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + Math.max(assembled.durationMinutes + 30, 120) * 60_000,
      durationMinutes: assembled.durationMinutes,
      classLevel,
      subject,
      board,
      examTypeMode,
      difficultyMode,
      adaptiveMode,
      mcqs: initialMcqs,
      shorts: assembled.shorts,
      longs: assembled.longs,
      shortAttemptTarget: assembled.shortAttemptTarget,
      longAttemptTarget: assembled.longAttemptTarget,
      adaptivePool: adaptiveMode ? subjectMcqPool : [],
      adaptiveAnswers: {},
      currentDifficulty: currentDiff,
      consecutiveCorrect: 0,
      maxAdaptiveMcqs,
      difficultyTrajectory: [],
    };
    sessions.set(token, session);
    persistSessions();

    res.json({
      examSessionToken: token,
      blueprint,
      durationMinutes: assembled.durationMinutes,
      shortAttemptTarget: assembled.shortAttemptTarget,
      longAttemptTarget: assembled.longAttemptTarget,
      provenanceSummary: assembled.provenanceSummary,
      mcqs: initialMcqs.map(sanitizeMcqForStudent),
      shorts: assembled.shorts.map(sanitizeQaForStudent),
      longs: assembled.longs.map(sanitizeQaForStudent),
      adaptiveState: adaptiveMode
        ? {
            currentDifficulty: currentDiff,
            askedCount: initialMcqs.length,
            maxAdaptiveMcqs,
            trajectory: [],
          }
        : null,
    });
  });

  app.post('/api/exams/adaptive-next', (req, res) => {
    const { examSessionToken, mcqId, selectedIndex } = req.body || {};
    if (typeof examSessionToken !== 'string' || !sessions.has(examSessionToken)) {
      res.status(404).json({ error: 'Active exam session not found or expired.' });
      return;
    }
    const session = sessions.get(examSessionToken)!;
    if (session.submittedAt) {
      res.status(400).json({ error: 'This exam has already been submitted.' });
      return;
    }
    if (!session.adaptiveMode) {
      res.status(400).json({ error: 'Session is not in Adaptive Mode.' });
      return;
    }

    const currentMcq = session.mcqs.find((m) => m.id === mcqId);
    if (!currentMcq) {
      res.status(400).json({ error: 'Question does not belong to this exam session.' });
      return;
    }

    const prevDifficulty = session.currentDifficulty;
    const chosen = typeof selectedIndex === 'number' ? selectedIndex : -1;
    const alreadyAnswered = Object.prototype.hasOwnProperty.call(session.adaptiveAnswers, currentMcq.id);
    if (!alreadyAnswered) {
      session.adaptiveAnswers[currentMcq.id] = chosen;
      const wasCorrect = chosen === currentMcq.correctIndex;
      session.consecutiveCorrect = wasCorrect ? session.consecutiveCorrect + 1 : 0;
      session.currentDifficulty = nextAdaptiveDifficulty(
        prevDifficulty,
        wasCorrect,
        session.consecutiveCorrect
      );
      session.difficultyTrajectory.push({
        step: session.mcqs.length,
        difficulty: currentMcq.difficulty || prevDifficulty,
        wasCorrect,
      });
    }

    let nextMcq: MCQQuestion | null = null;
    if (session.mcqs.length < session.maxAdaptiveMcqs) {
      const askedIds = new Set(session.mcqs.map((m) => m.id));
      nextMcq = selectAdaptiveMcq({
        pool: session.adaptivePool,
        askedIds,
        targetDifficulty: session.currentDifficulty,
      });
      if (nextMcq) {
        session.mcqs.push(nextMcq);
      }
    }

    persistSessions();
    res.json({
      nextMcq: nextMcq ? sanitizeMcqForStudent(nextMcq) : null,
      currentDifficulty: session.currentDifficulty,
      previousDifficulty: prevDifficulty,
      askedCount: session.mcqs.length,
      maxAdaptiveMcqs: session.maxAdaptiveMcqs,
      completedAllMcqs: nextMcq === null,
      trajectory: session.difficultyTrajectory.map((t) => ({ step: t.step, difficulty: t.difficulty })),
    });
  });

  app.post('/api/exams/submit', (req, res) => {
    const {
      examSessionToken,
      mcqAnswers,
      selectedShortIds,
      selectedLongIds,
      writtenAnswers,
      elapsedSeconds,
    } = req.body || {};
    if (typeof examSessionToken !== 'string' || !sessions.has(examSessionToken)) {
      res.status(404).json({ error: 'Exam session expired or not found.' });
      return;
    }
    const session = sessions.get(examSessionToken)!;
    const answerMap: Record<string, number> = {
      ...session.adaptiveAnswers,
      ...(mcqAnswers && typeof mcqAnswers === 'object' ? (mcqAnswers as Record<string, number>) : {}),
    };

    const mcqBreakdown = session.mcqs.map((m) => {
      const selected = typeof answerMap[m.id] === 'number' ? answerMap[m.id] : -1;
      const isCorrect = selected === m.correctIndex;
      const marks = m.marks || 1;
      return {
        id: m.id,
        selectedIndex: selected,
        correctIndex: m.correctIndex,
        isCorrect,
        marks,
        obtainedMarks: isCorrect ? marks : 0,
        explanation: m.explanation,
        topic: m.topic,
        chapterId: m.chapterId,
        chapterTitle: m.chapterTitle,
        difficulty: m.difficulty,
      };
    });

    const mcqTotalMarks = mcqBreakdown.reduce((s, r) => s + r.marks, 0);
    const mcqObtainedMarks = mcqBreakdown.reduce((s, r) => s + r.obtainedMarks, 0);
    const mcqCorrectCount = mcqBreakdown.filter((r) => r.isCorrect).length;

    const missedTopics = Array.from(
      new Set(mcqBreakdown.filter((r) => !r.isCorrect && r.topic).map((r) => r.topic))
    ).slice(0, 20);
    const weakChapters = Array.from(
      new Set(mcqBreakdown.filter((r) => !r.isCorrect).map((r) => r.chapterTitle || r.chapterId))
    ).slice(0, 20);

    const chosenShorts = Array.isArray(selectedShortIds) ? selectedShortIds.map(String) : session.shorts.slice(0, session.shortAttemptTarget).map((q) => q.id);
    const chosenLongs = Array.isArray(selectedLongIds) ? selectedLongIds.map(String) : session.longs.slice(0, session.longAttemptTarget).map((q) => q.id);
    const shortMaxMarks = session.shorts
      .filter((q) => chosenShorts.includes(q.id))
      .reduce((s, q) => s + q.marks, 0);
    const longMaxMarks = session.longs
      .filter((q) => chosenLongs.includes(q.id))
      .reduce((s, q) => s + q.marks, 0);
    const totalPaperMarks = mcqTotalMarks + shortMaxMarks + longMaxMarks;

    const writtenMap = writtenAnswers && typeof writtenAnswers === 'object' ? (writtenAnswers as Record<string, string>) : {};
    const writtenAttemptedCount = [...chosenShorts, ...chosenLongs].filter(
      (id) => typeof writtenMap[id] === 'string' && writtenMap[id].trim().length >= 10
    ).length;

    const safeElapsed = Math.max(1, Math.min(28800, Number(elapsedSeconds) || 60));
    const totalAnsweredUnits = Math.max(1, session.mcqs.length + writtenAttemptedCount);
    const avgSecondsPerQuestion = Math.round(safeElapsed / totalAnsweredUnits);

    if (!session.submittedAt) {
      session.submittedAt = new Date().toISOString();
      persistSessions();
    }

    const mcqPct = totalPaperMarks > 0 ? Math.round((mcqObtainedMarks / totalPaperMarks) * 100) : 0;
    const gradeInfo = calculateBiseGrade(mcqPct);

    res.json({
      submittedAt: session.submittedAt,
      mcqCorrectCount,
      mcqCount: session.mcqs.length,
      mcqObtainedMarks,
      mcqTotalMarks,
      shortMaxMarks,
      longMaxMarks,
      totalPaperMarks,
      writtenAttemptedCount,
      avgSecondsPerQuestion,
      missedTopics,
      weakChapters,
      gradeInfo,
      mcqBreakdown,
      revealedMcqs: session.mcqs,
      revealedShorts: session.shorts,
      revealedLongs: session.longs,
      difficultyTrajectory: session.difficultyTrajectory,
    });
  });

  // ==================== ADMIN QUESTION BANK MANAGEMENT ====================

  app.get('/api/admin/questions', deps.requireAdmin, (req, res) => {
    const { subjects, chapters, mcqs, qa, papers, adminMcqs, adminQa } = getMergedContent(true);
    const adminMcqIds = new Set(adminMcqs.map((m) => m.id));
    const adminQaIds = new Set(adminQa.map((q) => q.id));

    const kindFilter = String(req.query.kind || 'all');
    const classFilter = String(req.query.classLevel || 'all');
    const subjectFilter = String(req.query.subject || 'all');
    const chapterFilter = String(req.query.chapterId || 'all');
    const diffFilter = String(req.query.difficulty || 'all');
    const sourceFilter = String(req.query.sourceTier || 'all');
    const originFilter = String(req.query.origin || 'all');
    const search = String(req.query.search || '').trim().toLowerCase();

    const rows: Array<Record<string, unknown>> = [];
    if (kindFilter === 'all' || kindFilter === 'mcq') {
      for (const m of mcqs) {
        const origin = adminMcqIds.has(m.id) ? 'admin' : 'builtin';
        if (originFilter !== 'all' && origin !== originFilter) continue;
        if (classFilter !== 'all' && m.classLevel !== classFilter) continue;
        if (subjectFilter !== 'all' && m.subject !== subjectFilter) continue;
        if (chapterFilter !== 'all' && m.chapterId !== chapterFilter) continue;
        if (diffFilter !== 'all' && (m.difficulty || 'medium') !== diffFilter) continue;
        if (sourceFilter !== 'all' && (m.sourceTier || 'stbb-textbook') !== sourceFilter) continue;
        if (search && !`${m.question} ${m.topic} ${m.chapterTitle}`.toLowerCase().includes(search)) continue;
        rows.push({ ...m, kind: 'mcq', origin });
      }
    }
    if (kindFilter === 'all' || kindFilter === 'short' || kindFilter === 'long') {
      for (const q of qa) {
        if (kindFilter !== 'all' && q.type !== kindFilter) continue;
        const origin = adminQaIds.has(q.id) ? 'admin' : 'builtin';
        if (originFilter !== 'all' && origin !== originFilter) continue;
        if (classFilter !== 'all' && q.classLevel !== classFilter) continue;
        if (subjectFilter !== 'all' && q.subject !== subjectFilter) continue;
        if (chapterFilter !== 'all' && q.chapterId !== chapterFilter) continue;
        if (diffFilter !== 'all' && (q.difficulty || (q.type === 'long' ? 'hard' : 'medium')) !== diffFilter) continue;
        if (sourceFilter !== 'all' && (q.sourceTier || 'stbb-textbook') !== sourceFilter) continue;
        if (search && !`${q.question} ${q.answer} ${q.chapterTitle}`.toLowerCase().includes(search)) continue;
        rows.push({ ...q, kind: q.type, origin });
      }
    }

    const coverageAudit = computeBankCoverageAudit(subjects, chapters, mcqs, qa, papers);
    res.json({
      totalMatching: rows.length,
      items: rows.slice(0, 250),
      coverageAudit,
      summaryCounts: {
        totalMcqs: mcqs.length,
        totalShort: qa.filter((q) => q.type === 'short').length,
        totalLong: qa.filter((q) => q.type === 'long').length,
        adminCustomCount: adminMcqs.length + adminQa.length,
      },
    });
  });

  app.post('/api/admin/questions', deps.requireAdmin, (req, res) => {
    const b = req.body || {};
    const kind = b.kind === 'short' || b.kind === 'long' ? b.kind : 'mcq';
    const classLevel: ClassLevel = b.classLevel === '9' ? '9' : '10';
    const subject = typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim().slice(0, 40) : 'biology';
    const chapterId = typeof b.chapterId === 'string' && b.chapterId.trim() ? b.chapterId.trim().slice(0, 80) : 'custom-chapter';
    const chapterTitle = typeof b.chapterTitle === 'string' && b.chapterTitle.trim() ? b.chapterTitle.trim().slice(0, 140) : 'Curriculum Chapter';
    const questionText = typeof b.question === 'string' ? b.question.trim() : '';
    const difficulty: QuestionDifficulty = VALID_DIFFICULTIES.includes(b.difficulty) ? b.difficulty : kind === 'long' ? 'hard' : 'medium';
    const sourceTier: QuestionSourceTier = VALID_SOURCE_TIERS.includes(b.sourceTier) ? b.sourceTier : 'stbb-textbook';
    const sourceReference = typeof b.sourceReference === 'string' ? b.sourceReference.trim().slice(0, 160) : undefined;
    const syllabusVersion = typeof b.syllabusVersion === 'string' && b.syllabusVersion.trim() ? b.syllabusVersion.trim().slice(0, 40) : 'STBB-2025-26';
    const diagramId = typeof b.diagramId === 'string' && b.diagramId.trim() ? b.diagramId.trim().slice(0, 80) : undefined;
    const diagramImageUrl = sanitizeImageUrl(b.diagramImageUrl);
    const contentStatus = deps.normalizeStatus(b.contentStatus, 'published');

    if (questionText.length < 6) {
      res.status(400).json({ error: 'Question text must be at least 6 characters.' });
      return;
    }

    const { store, mcqs, qa } = getMergedContent(true);
    const norm = normalizeStemKey(questionText);

    if (!b.allowDuplicate) {
      const existingList = kind === 'mcq' ? mcqs : qa;
      const dup = existingList.find(
        (item) => item.classLevel === classLevel && item.subject === subject && normalizeStemKey(item.question) === norm
      );
      if (dup) {
        res.status(409).json({
          error: `Duplicate question detected in Class ${classLevel} ${subject} (${dup.id}). Edit the existing question or confirm override.`,
          duplicateId: dup.id,
        });
        return;
      }
    }

    if (kind === 'mcq') {
      const options = Array.isArray(b.options) ? b.options.map((o: unknown) => String(o || '').trim()) : [];
      if (options.length !== 4 || options.some((o: string) => !o)) {
        res.status(400).json({ error: 'All 4 MCQ options (A, B, C, D) are required.' });
        return;
      }
      const uniqueOpts = new Set(options.map((o: string) => o.toLowerCase()));
      if (uniqueOpts.size < 4) {
        res.status(400).json({ error: 'All 4 MCQ options must be distinct.' });
        return;
      }
      const correctIndex = Number(b.correctIndex);
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
        res.status(400).json({ error: 'Correct option index must be between 0 (A) and 3 (D).' });
        return;
      }

      const record: MCQQuestion = {
        id: `admin-mcq-${crypto.randomUUID().slice(0, 8)}`,
        classLevel,
        subject: subject as SubjectId,
        chapterId,
        chapterTitle,
        topic: typeof b.topic === 'string' && b.topic.trim() ? b.topic.trim().slice(0, 80) : 'Core Syllabus',
        difficulty,
        question: questionText.slice(0, 800),
        options: [options[0], options[1], options[2], options[3]],
        correctIndex,
        explanation: typeof b.explanation === 'string' ? b.explanation.trim().slice(0, 800) : '',
        marks: Math.max(1, Math.min(5, Number(b.marks) || 1)),
        sourceTier,
        ...(sourceReference ? { sourceReference } : {}),
        syllabusVersion,
        ...(diagramId ? { diagramId } : {}),
        ...(diagramImageUrl ? { diagramImageUrl } : {}),
        isBoardImportant: Boolean(b.isBoardImportant),
        contentStatus,
      };
      store.adminMcqs.unshift(record as unknown as Record<string, unknown>);
      deps.writeStore(store);
      res.status(201).json({ question: { ...record, kind: 'mcq', origin: 'admin' } });
      return;
    }

    const answerText = typeof b.answer === 'string' ? b.answer.trim() : '';
    if (answerText.length < 4) {
      res.status(400).json({ error: 'Model answer is required for Short/Long questions.' });
      return;
    }
    const rubricCriteria = Array.isArray(b.rubricCriteria)
      ? b.rubricCriteria.map(String).map((s: string) => s.trim()).filter(Boolean).slice(0, 12)
      : [];
    const keyPoints = Array.isArray(b.keyPoints)
      ? b.keyPoints.map(String).map((s: string) => s.trim()).filter(Boolean).slice(0, 12)
      : rubricCriteria;

    const record: SolvedQuestion = {
      id: `admin-qa-${crypto.randomUUID().slice(0, 8)}`,
      classLevel,
      subject: subject as SubjectId,
      chapterId,
      chapterTitle,
      type: kind,
      difficulty,
      question: questionText.slice(0, 1200),
      answer: answerText.slice(0, 6000),
      keyPoints,
      rubricCriteria,
      marks: Math.max(1, Math.min(25, Number(b.marks) || (kind === 'long' ? 10 : 3))),
      sourceTier,
      ...(sourceReference ? { sourceReference } : {}),
      syllabusVersion,
      ...(diagramId ? { diagramId } : {}),
      ...(diagramImageUrl ? { diagramImageUrl } : {}),
      isBoardImportant: Boolean(b.isBoardImportant),
      language: b.language === 'Urdu' || b.language === 'Sindhi' ? b.language : 'English',
      contentStatus,
    };
    store.shortLongQuestions.unshift(record as unknown as Record<string, unknown>);
    deps.writeStore(store);
    res.status(201).json({ question: { ...record, kind, origin: 'admin' } });
  });

  app.patch('/api/admin/questions/:kind/:id', deps.requireAdmin, (req, res) => {
    const kind = req.params.kind === 'short' || req.params.kind === 'long' || req.params.kind === 'qa' ? 'qa' : 'mcq';
    const b = req.body || {};
    const store = deps.readStore();

    if (kind === 'mcq') {
      const idx = store.adminMcqs.findIndex((m) => m.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Admin MCQ not found (built-in syllabus items cannot be overwritten directly; add a custom override instead).' });
        return;
      }
      const existing = store.adminMcqs[idx] as unknown as MCQQuestion;
      const updated: MCQQuestion = {
        ...existing,
        ...(b.classLevel === '9' || b.classLevel === '10' ? { classLevel: b.classLevel } : {}),
        ...(typeof b.subject === 'string' && b.subject.trim() ? { subject: b.subject.trim() as SubjectId } : {}),
        ...(typeof b.chapterId === 'string' && b.chapterId.trim() ? { chapterId: b.chapterId.trim() } : {}),
        ...(typeof b.chapterTitle === 'string' && b.chapterTitle.trim() ? { chapterTitle: b.chapterTitle.trim() } : {}),
        ...(typeof b.topic === 'string' && b.topic.trim() ? { topic: b.topic.trim() } : {}),
        ...(VALID_DIFFICULTIES.includes(b.difficulty) ? { difficulty: b.difficulty } : {}),
        ...(typeof b.question === 'string' && b.question.trim() ? { question: b.question.trim().slice(0, 800) } : {}),
        ...(Array.isArray(b.options) && b.options.length === 4
          ? { options: [String(b.options[0]).trim(), String(b.options[1]).trim(), String(b.options[2]).trim(), String(b.options[3]).trim()] }
          : {}),
        ...(Number.isInteger(Number(b.correctIndex)) && Number(b.correctIndex) >= 0 && Number(b.correctIndex) <= 3
          ? { correctIndex: Number(b.correctIndex) }
          : {}),
        ...(typeof b.explanation === 'string' ? { explanation: b.explanation.trim().slice(0, 800) } : {}),
        ...(VALID_SOURCE_TIERS.includes(b.sourceTier) ? { sourceTier: b.sourceTier } : {}),
        ...(typeof b.sourceReference === 'string' ? { sourceReference: b.sourceReference.trim().slice(0, 160) } : {}),
        ...(typeof b.isBoardImportant === 'boolean' ? { isBoardImportant: b.isBoardImportant } : {}),
        ...(b.contentStatus ? { contentStatus: deps.normalizeStatus(b.contentStatus, 'published') } : {}),
        ...(b.diagramId !== undefined ? { diagramId: typeof b.diagramId === 'string' && b.diagramId.trim() ? b.diagramId.trim() : undefined } : {}),
        ...(b.diagramImageUrl !== undefined ? { diagramImageUrl: sanitizeImageUrl(b.diagramImageUrl) } : {}),
      };
      store.adminMcqs[idx] = updated as unknown as Record<string, unknown>;
      deps.writeStore(store);
      res.json({ question: { ...updated, kind: 'mcq', origin: 'admin' } });
      return;
    }

    const idx = store.shortLongQuestions.findIndex((q) => q.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Admin written question not found.' });
      return;
    }
    const existing = store.shortLongQuestions[idx] as unknown as SolvedQuestion;
    const updated: SolvedQuestion = {
      ...existing,
      ...(b.classLevel === '9' || b.classLevel === '10' ? { classLevel: b.classLevel } : {}),
      ...(typeof b.subject === 'string' && b.subject.trim() ? { subject: b.subject.trim() as SubjectId } : {}),
      ...(typeof b.chapterId === 'string' && b.chapterId.trim() ? { chapterId: b.chapterId.trim() } : {}),
      ...(typeof b.chapterTitle === 'string' && b.chapterTitle.trim() ? { chapterTitle: b.chapterTitle.trim() } : {}),
      ...(b.type === 'short' || b.type === 'long' ? { type: b.type } : {}),
      ...(VALID_DIFFICULTIES.includes(b.difficulty) ? { difficulty: b.difficulty } : {}),
      ...(typeof b.question === 'string' && b.question.trim() ? { question: b.question.trim().slice(0, 1200) } : {}),
      ...(typeof b.answer === 'string' && b.answer.trim() ? { answer: b.answer.trim().slice(0, 6000) } : {}),
      ...(typeof b.marks === 'number' ? { marks: Math.max(1, Math.min(25, b.marks)) } : {}),
      ...(Array.isArray(b.rubricCriteria) ? { rubricCriteria: b.rubricCriteria.map(String).filter(Boolean), keyPoints: b.rubricCriteria.map(String).filter(Boolean) } : {}),
      ...(VALID_SOURCE_TIERS.includes(b.sourceTier) ? { sourceTier: b.sourceTier } : {}),
      ...(typeof b.sourceReference === 'string' ? { sourceReference: b.sourceReference.trim().slice(0, 160) } : {}),
      ...(typeof b.isBoardImportant === 'boolean' ? { isBoardImportant: b.isBoardImportant } : {}),
      ...(b.contentStatus ? { contentStatus: deps.normalizeStatus(b.contentStatus, 'published') } : {}),
      ...(b.diagramId !== undefined ? { diagramId: typeof b.diagramId === 'string' && b.diagramId.trim() ? b.diagramId.trim() : undefined } : {}),
      ...(b.diagramImageUrl !== undefined ? { diagramImageUrl: sanitizeImageUrl(b.diagramImageUrl) } : {}),
    };
    store.shortLongQuestions[idx] = updated as unknown as Record<string, unknown>;
    deps.writeStore(store);
    res.json({ question: { ...updated, kind: updated.type, origin: 'admin' } });
  });

  app.delete('/api/admin/questions/:kind/:id', deps.requireAdmin, (req, res) => {
    const kind = req.params.kind === 'mcq' ? 'mcq' : 'qa';
    const store = deps.readStore();
    if (kind === 'mcq') {
      const before = store.adminMcqs.length;
      store.adminMcqs = store.adminMcqs.filter((m) => m.id !== req.params.id);
      if (store.adminMcqs.length === before) {
        res.status(404).json({ error: 'Admin MCQ not found.' });
        return;
      }
    } else {
      const before = store.shortLongQuestions.length;
      store.shortLongQuestions = store.shortLongQuestions.filter((q) => q.id !== req.params.id);
      if (store.shortLongQuestions.length === before) {
        res.status(404).json({ error: 'Admin Short/Long question not found.' });
        return;
      }
    }
    deps.writeStore(store);
    res.json({ ok: true });
  });

  app.post('/api/admin/questions/bulk', deps.requireAdmin, (req, res) => {
    const b = req.body || {};
    const dryRun = Boolean(b.dryRun);
    const defaultClass: ClassLevel = b.defaultClassLevel === '9' ? '9' : '10';
    const defaultSubject = typeof b.defaultSubject === 'string' && b.defaultSubject.trim() ? b.defaultSubject.trim() : 'biology';
    const defaultChapterId = typeof b.defaultChapterId === 'string' && b.defaultChapterId.trim() ? b.defaultChapterId.trim() : 'custom-chapter';

    let rawItems: Array<Record<string, unknown>> = [];
    if (Array.isArray(b.items)) {
      rawItems = b.items;
    } else if (typeof b.rawText === 'string' && b.rawText.trim()) {
      const text = b.rawText.trim();
      if (b.format === 'json' || text.startsWith('[')) {
        try {
          const parsed = JSON.parse(text);
          if (!Array.isArray(parsed)) {
            res.status(400).json({ error: 'JSON bulk import must be an array of question objects.' });
            return;
          }
          rawItems = parsed;
        } catch {
          res.status(400).json({ error: 'Invalid JSON syntax in bulk upload payload.' });
          return;
        }
      } else {
        const lines = text.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean);
        if (lines.length === 0) {
          res.status(400).json({ error: 'CSV payload is empty.' });
          return;
        }
        const firstCols = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
        const hasHeader = firstCols.includes('question');
        const dataLines = hasHeader ? lines.slice(1) : lines;
        for (const line of dataLines) {
          const cols = parseCsvLine(line);
          if (hasHeader) {
            const obj: Record<string, unknown> = {};
            firstCols.forEach((h, idx) => {
              obj[h] = cols[idx] ?? '';
            });
            rawItems.push(obj);
          } else {
            // Positional fallback: kind,classLevel,subject,chapterId,difficulty,marks,question,optionA,optionB,optionC,optionD,correctIndex,explanation,answer
            rawItems.push({
              kind: cols[0] || 'mcq',
              classLevel: cols[1] || defaultClass,
              subject: cols[2] || defaultSubject,
              chapterId: cols[3] || defaultChapterId,
              difficulty: cols[4] || 'medium',
              marks: Number(cols[5]) || 1,
              question: cols[6] || '',
              options: [cols[7] || '', cols[8] || '', cols[9] || '', cols[10] || ''],
              correctIndex: Number(cols[11] || 0),
              explanation: cols[12] || '',
              answer: cols[13] || '',
            });
          }
        }
      }
    }

    if (rawItems.length === 0) {
      res.status(400).json({ error: 'No valid questions provided for bulk import.' });
      return;
    }

    const { store, mcqs, qa } = getMergedContent(true);
    const seenKeys = new Set<string>([
      ...mcqs.map((m) => `mcq:${m.classLevel}:${m.subject}:${normalizeStemKey(m.question)}`),
      ...qa.map((q) => `qa:${q.classLevel}:${q.subject}:${normalizeStemKey(q.question)}`),
    ]);

    const errors: Array<{ row: number; reason: string }> = [];
    const createdMcqs: MCQQuestion[] = [];
    const createdQa: SolvedQuestion[] = [];
    let skippedDuplicateCount = 0;

    rawItems.slice(0, 200).forEach((item, idx) => {
      const rowNum = idx + 1;
      const rawKind = String(item.kind || item.type || 'mcq').toLowerCase();
      const kind = rawKind === 'short' || rawKind === 'long' ? rawKind : 'mcq';
      const classLevel: ClassLevel = String(item.classLevel || defaultClass) === '9' ? '9' : '10';
      const subject = String(item.subject || defaultSubject).trim().slice(0, 40) as SubjectId;
      const chapterId = String(item.chapterId || defaultChapterId).trim().slice(0, 80);
      const chapterTitle = String(item.chapterTitle || 'Imported Chapter').trim().slice(0, 140);
      const questionText = String(item.question || '').trim();
      const difficultyRaw = String(item.difficulty || 'medium').toLowerCase() as QuestionDifficulty;
      const difficulty: QuestionDifficulty = VALID_DIFFICULTIES.includes(difficultyRaw) ? difficultyRaw : 'medium';
      const sourceRaw = String(item.sourceTier || 'stbb-textbook') as QuestionSourceTier;
      const sourceTier: QuestionSourceTier = VALID_SOURCE_TIERS.includes(sourceRaw) ? sourceRaw : 'stbb-textbook';

      if (questionText.length < 6) {
        errors.push({ row: rowNum, reason: 'Question text is missing or shorter than 6 characters.' });
        return;
      }

      const dupKey = `${kind === 'mcq' ? 'mcq' : 'qa'}:${classLevel}:${subject}:${normalizeStemKey(questionText)}`;
      if (seenKeys.has(dupKey)) {
        skippedDuplicateCount += 1;
        return;
      }

      if (kind === 'mcq') {
        const opts = Array.isArray(item.options)
          ? item.options.map((x) => String(x || '').trim())
          : [
              String(item.optionA || item.optiona || '').trim(),
              String(item.optionB || item.optionb || '').trim(),
              String(item.optionC || item.optionc || '').trim(),
              String(item.optionD || item.optiond || '').trim(),
            ];
        if (opts.length !== 4 || opts.some((o) => !o)) {
          errors.push({ row: rowNum, reason: 'MCQ row must include 4 non-empty options.' });
          return;
        }
        const correctIdx = Number(item.correctIndex ?? item.correctindex ?? 0);
        if (!Number.isInteger(correctIdx) || correctIdx < 0 || correctIdx > 3) {
          errors.push({ row: rowNum, reason: 'MCQ correctIndex must be 0, 1, 2, or 3.' });
          return;
        }
        seenKeys.add(dupKey);
        createdMcqs.push({
          id: `admin-mcq-${crypto.randomUUID().slice(0, 8)}`,
          classLevel,
          subject,
          chapterId,
          chapterTitle,
          topic: String(item.topic || 'Bulk Import').trim().slice(0, 80),
          difficulty,
          question: questionText.slice(0, 800),
          options: [opts[0], opts[1], opts[2], opts[3]],
          correctIndex: correctIdx,
          explanation: String(item.explanation || '').trim().slice(0, 800),
          marks: Math.max(1, Math.min(5, Number(item.marks) || 1)),
          sourceTier,
          syllabusVersion: 'STBB-2025-26',
          contentStatus: 'published',
        });
      } else {
        const answerText = String(item.answer || '').trim();
        if (answerText.length < 4) {
          errors.push({ row: rowNum, reason: 'Short/Long question row must include a model answer.' });
          return;
        }
        seenKeys.add(dupKey);
        createdQa.push({
          id: `admin-qa-${crypto.randomUUID().slice(0, 8)}`,
          classLevel,
          subject,
          chapterId,
          chapterTitle,
          type: kind,
          difficulty,
          question: questionText.slice(0, 1200),
          answer: answerText.slice(0, 6000),
          marks: Math.max(1, Math.min(25, Number(item.marks) || (kind === 'long' ? 10 : 3))),
          sourceTier,
          syllabusVersion: 'STBB-2025-26',
          contentStatus: 'published',
        });
      }
    });

    if (!dryRun && (createdMcqs.length > 0 || createdQa.length > 0)) {
      store.adminMcqs = [...(createdMcqs as unknown as Array<Record<string, unknown>>), ...store.adminMcqs];
      store.shortLongQuestions = [...(createdQa as unknown as Array<Record<string, unknown>>), ...store.shortLongQuestions];
      deps.writeStore(store);
    }

    res.status(dryRun ? 200 : 201).json({
      dryRun,
      totalRows: rawItems.length,
      createdCount: createdMcqs.length + createdQa.length,
      skippedDuplicateCount,
      errorCount: errors.length,
      errors: errors.slice(0, 25),
      previewMcqs: createdMcqs.slice(0, 12),
      previewWritten: createdQa.slice(0, 12),
    });
  });

  app.post('/api/admin/questions/import-pdf', deps.requireAdmin, deps.rateLimitAi, async (req, res) => {
    const { sourceType, docId, fileBase64, classLevel, subject, chapterId, chapterTitle, targetType, count } = req.body || {};
    const store = deps.readStore();

    let sourceText: string;
    let sourceLabel = 'Uploaded PDF Document';

    try {
      if (sourceType === 'base64' && typeof fileBase64 === 'string' && fileBase64.trim()) {
        const cleaned = fileBase64.replace(/^data:application\/pdf;base64,/, '').trim();
        const buf = Buffer.from(cleaned, 'base64');
        if (buf.length > 12 * 1024 * 1024) {
          res.status(400).json({ error: 'Direct PDF extraction supports files up to 12 MB. For larger textbooks, upload via Admin PDF Manager first and select it from the archive list.' });
          return;
        }
        if (buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
          res.status(400).json({ error: 'Invalid PDF header.' });
          return;
        }
        const { extractText } = await import('unpdf');
        const parsed = await extractText(new Uint8Array(buf), { mergePages: true });
        sourceText = (Array.isArray(parsed.text) ? parsed.text.join('\n') : String(parsed.text || '')).trim();
        sourceLabel = 'Direct PDF Upload';
      } else if (typeof docId === 'string' && docId.trim()) {
        const paper = store.customPapers.find((p) => p.id === docId.trim());
        const tb = (store.textbooks as Array<{ id?: string; title?: string; storedFileName?: string; extractedText?: string }>).find((t) => t.id === docId.trim());
        const note = store.uploadedNotes.find((n) => n.id === docId.trim());
        const match = paper || tb || note;
        if (!match) {
          res.status(404).json({ error: 'Selected PDF document was not found in server library.' });
          return;
        }
        sourceLabel = String(match.title || 'Library PDF');
        sourceText = String(match.extractedText || '').trim();
        if (!sourceText && match.storedFileName) {
          const located = deps.resolveStoredPdfPath(match.storedFileName);
          if (located) {
            const st = fs.statSync(located.filePath);
            const extracted = await deps.extractReadablePdfText(located.filePath, st.size);
            sourceText = extracted.extractedText;
          }
        }
      } else {
        res.status(400).json({ error: 'Select a library PDF or upload a PDF file to extract questions.' });
        return;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'PDF text extraction failed.';
      res.status(400).json({ error: msg });
      return;
    }

    if (sourceText.length < 60) {
      res.status(422).json({
        error: 'This PDF appears to be a scanned image without selectable text. OCR/text extraction found fewer than 60 characters.',
      });
      return;
    }

    const ai = deps.getGeminiClient();
    if (!ai) {
      res.status(503).json({
        aiUnconfigured: true,
        extractedSnippet: sourceText.slice(0, 1200),
        error: 'AI question extraction service is currently unavailable on the server. Extracted PDF text is shown below.',
      });
      return;
    }

    const safeCount = Math.max(2, Math.min(12, Number(count) || 6));
    const safeClass: ClassLevel = classLevel === '9' ? '9' : '10';
    const safeSubject = typeof subject === 'string' && subject.trim() ? subject.trim() : 'biology';
    const safeChapterId = typeof chapterId === 'string' && chapterId.trim() ? chapterId.trim() : 'custom-chapter';
    const safeChapterTitle = typeof chapterTitle === 'string' && chapterTitle.trim() ? chapterTitle.trim() : sourceLabel;
    const modePrompt =
      targetType === 'mcq'
        ? `Extract or formulate up to ${safeCount} Sindh Board Class ${safeClass} ${safeSubject} MCQs (4 distinct options, correctIndex 0-3, topic, difficulty easy|medium|hard|board-challenge, explanation).`
        : targetType === 'short' || targetType === 'long'
        ? `Extract or formulate up to ${safeCount} Section ${targetType === 'long' ? 'C Long' : 'B Short'} questions with model answers, marks (${targetType === 'long' ? 10 : 3}), rubricCriteria array, and difficulty.`
        : `Extract or formulate a balanced set of up to ${safeCount} items mixing MCQs and Short/Long questions faithful strictly to the PDF excerpt provided.`;

    try {
      const response = await generateWithFallback(ai, {
        input: [
          `Source Document: "${sourceLabel}" (Class ${safeClass} ${safeSubject} — ${safeChapterTitle})`,
          modePrompt,
          'Return valid JSON matching the schema. Use clean Unicode symbols (never raw LaTeX $...$). Set sourceTier to "bise-pattern" or "stbb-textbook" based strictly on content.',
          `PDF EXCERPT:\n${sourceText.slice(0, 14000)}`,
        ].join('\n\n'),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              mcqs: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctIndex: { type: 'integer' },
                    explanation: { type: 'string' },
                    topic: { type: 'string' },
                    difficulty: { type: 'string' },
                  },
                },
              },
              written: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string' },
                    question: { type: 'string' },
                    answer: { type: 'string' },
                    marks: { type: 'integer' },
                    rubricCriteria: { type: 'array', items: { type: 'string' } },
                    difficulty: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      });
      const cleanedJson = (response.output_text || '{}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed = JSON.parse(cleanedJson || '{}') as {
        mcqs?: Array<Record<string, unknown>>;
        written?: Array<Record<string, unknown>>;
      };

      const draftMcqs = (Array.isArray(parsed.mcqs) ? parsed.mcqs : []).map((m) => ({
        kind: 'mcq',
        classLevel: safeClass,
        subject: safeSubject,
        chapterId: safeChapterId,
        chapterTitle: safeChapterTitle,
        topic: String(m.topic || 'PDF Extraction'),
        difficulty: VALID_DIFFICULTIES.includes(String(m.difficulty) as QuestionDifficulty)
          ? String(m.difficulty)
          : 'medium',
        question: String(m.question || '').trim(),
        options: Array.isArray(m.options) && m.options.length === 4 ? m.options.map(String) : ['', '', '', ''],
        correctIndex: Math.min(3, Math.max(0, Number(m.correctIndex) || 0)),
        explanation: String(m.explanation || ''),
        sourceTier: 'bise-pattern' as QuestionSourceTier,
        sourceReference: sourceLabel.slice(0, 140),
      }));

      const draftWritten = (Array.isArray(parsed.written) ? parsed.written : []).map((w) => ({
        kind: String(w.type) === 'long' ? 'long' : 'short',
        classLevel: safeClass,
        subject: safeSubject,
        chapterId: safeChapterId,
        chapterTitle: safeChapterTitle,
        difficulty: VALID_DIFFICULTIES.includes(String(w.difficulty) as QuestionDifficulty)
          ? String(w.difficulty)
          : String(w.type) === 'long'
          ? 'hard'
          : 'medium',
        question: String(w.question || '').trim(),
        answer: String(w.answer || '').trim(),
        marks: Math.max(1, Math.min(20, Number(w.marks) || (String(w.type) === 'long' ? 10 : 3))),
        rubricCriteria: Array.isArray(w.rubricCriteria) ? w.rubricCriteria.map(String) : [],
        sourceTier: 'bise-pattern' as QuestionSourceTier,
        sourceReference: sourceLabel.slice(0, 140),
      }));

      res.json({
        sourceLabel,
        extractedSnippet: sourceText.slice(0, 600),
        drafts: {
          mcqs: draftMcqs.filter((m) => m.question.length >= 6),
          written: draftWritten.filter((w) => w.question.length >= 6 && w.answer.length >= 4),
        },
      });
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'PDF question extraction failed.';
      deps.logSystemError('/api/admin/questions/import-pdf', rawMsg, 'warn');
      res.status(502).json({ error: 'Gemini AI failed to parse questions from the PDF excerpt. Please retry or use CSV/JSON import.' });
    }
  });

  // ==================== ADMIN CUSTOM & SCHEDULED EXAMINATIONS ====================

  app.get('/api/admin/exams', deps.requireAdmin, (_req, res) => {
    const store = deps.readStore();
    const exams = (store.customExams || []).map((e) => ({
      ...e,
      scheduleStatus: resolveScheduleStatus(e),
    }));
    res.json({ exams });
  });

  app.get('/api/admin/exams/:id/preview', deps.requireAdmin, (req, res) => {
    const { store, mcqs, qa } = getMergedContent(true);
    const exam = (store.customExams || []).find((e) => e.id === req.params.id);
    if (!exam) {
      res.status(404).json({ error: 'Custom examination not found.' });
      return;
    }
    const mcqMap = new Map(mcqs.map((m) => [m.id, m]));
    const qaMap = new Map(qa.map((q) => [q.id, q]));
    res.json({
      exam,
      mcqs: exam.mcqIds.map((id) => mcqMap.get(id)).filter(Boolean),
      shorts: exam.shortIds.map((id) => qaMap.get(id)).filter(Boolean),
      longs: exam.longIds.map((id) => qaMap.get(id)).filter(Boolean),
    });
  });

  app.post('/api/admin/exams', deps.requireAdmin, (req, res) => {
    const b = req.body || {};
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    if (title.length < 4) {
      res.status(400).json({ error: 'Examination title must be at least 4 characters.' });
      return;
    }
    const { store, mcqs, qa } = getMergedContent(true);
    const mcqIds = Array.isArray(b.mcqIds) ? b.mcqIds.map(String).filter(Boolean) : [];
    const shortIds = Array.isArray(b.shortIds) ? b.shortIds.map(String).filter(Boolean) : [];
    const longIds = Array.isArray(b.longIds) ? b.longIds.map(String).filter(Boolean) : [];
    if (mcqIds.length + shortIds.length + longIds.length === 0) {
      res.status(400).json({ error: 'Select at least one MCQ, Short, or Long question for this examination.' });
      return;
    }

    const mcqMap = new Map(mcqs.map((m) => [m.id, m]));
    const qaMap = new Map(qa.map((q) => [q.id, q]));
    const totalMarks =
      mcqIds.reduce((s: number, id: string) => s + (mcqMap.get(id)?.marks || 1), 0) +
      shortIds.reduce((s: number, id: string) => s + (qaMap.get(id)?.marks || 3), 0) +
      longIds.reduce((s: number, id: string) => s + (qaMap.get(id)?.marks || 10), 0);

    const now = new Date().toISOString();
    const record: CustomExamPaper = {
      id: `cexam-${crypto.randomUUID().slice(0, 8)}`,
      title: title.slice(0, 160),
      classLevel: b.classLevel === '9' ? '9' : '10',
      subject: (typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim() : 'biology') as SubjectId,
      board: (typeof b.board === 'string' && b.board.trim() ? b.board.trim() : 'BISE Hyderabad') as BoardName,
      examTypeMode: VALID_EXAM_MODES.includes(b.examTypeMode) ? b.examTypeMode : 'subject',
      difficultyMode:
        b.difficultyMode === 'adaptive' || VALID_DIFFICULTIES.includes(b.difficultyMode) || b.difficultyMode === 'full-board'
          ? b.difficultyMode
          : 'medium',
      chapterIds: Array.isArray(b.chapterIds) ? b.chapterIds.map(String).slice(0, 30) : [],
      durationMinutes: Math.max(10, Math.min(240, Number(b.durationMinutes) || 60)),
      passingPercentage: Math.max(20, Math.min(90, Number(b.passingPercentage) || 33)),
      mcqIds,
      shortIds,
      longIds,
      totalMarks: Math.max(1, totalMarks),
      instructions: typeof b.instructions === 'string' ? b.instructions.trim().slice(0, 1000) : '',
      ...(typeof b.startsAt === 'string' && b.startsAt.trim() ? { startsAt: b.startsAt.trim() } : {}),
      ...(typeof b.endsAt === 'string' && b.endsAt.trim() ? { endsAt: b.endsAt.trim() } : {}),
      isPublished: Boolean(b.isPublished),
      contentStatus: b.isPublished ? 'published' : 'draft',
      createdAt: now,
      updatedAt: now,
    };
    store.customExams = [record, ...(store.customExams || [])];
    deps.writeStore(store);
    res.status(201).json({ exam: { ...record, scheduleStatus: resolveScheduleStatus(record) } });
  });

  app.patch('/api/admin/exams/:id', deps.requireAdmin, (req, res) => {
    const b = req.body || {};
    const store = deps.readStore();
    const idx = (store.customExams || []).findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Custom examination not found.' });
      return;
    }
    const existing = store.customExams[idx];
    const nextPublished = typeof b.isPublished === 'boolean' ? b.isPublished : existing.isPublished;
    const updated: CustomExamPaper = {
      ...existing,
      ...(typeof b.title === 'string' && b.title.trim() ? { title: b.title.trim().slice(0, 160) } : {}),
      ...(typeof b.durationMinutes === 'number' ? { durationMinutes: Math.max(10, Math.min(240, b.durationMinutes)) } : {}),
      ...(typeof b.passingPercentage === 'number' ? { passingPercentage: Math.max(20, Math.min(90, b.passingPercentage)) } : {}),
      ...(typeof b.instructions === 'string' ? { instructions: b.instructions.trim().slice(0, 1000) } : {}),
      ...(b.startsAt !== undefined ? { startsAt: typeof b.startsAt === 'string' && b.startsAt.trim() ? b.startsAt.trim() : undefined } : {}),
      ...(b.endsAt !== undefined ? { endsAt: typeof b.endsAt === 'string' && b.endsAt.trim() ? b.endsAt.trim() : undefined } : {}),
      isPublished: nextPublished,
      contentStatus: nextPublished ? 'published' : 'draft',
      updatedAt: new Date().toISOString(),
    };
    store.customExams[idx] = updated;
    deps.writeStore(store);
    res.json({ exam: { ...updated, scheduleStatus: resolveScheduleStatus(updated) } });
  });

  app.delete('/api/admin/exams/:id', deps.requireAdmin, (req, res) => {
    const store = deps.readStore();
    const before = (store.customExams || []).length;
    store.customExams = (store.customExams || []).filter((e) => e.id !== req.params.id);
    if (store.customExams.length === before) {
      res.status(404).json({ error: 'Custom examination not found.' });
      return;
    }
    deps.writeStore(store);
    res.json({ ok: true });
  });
}
