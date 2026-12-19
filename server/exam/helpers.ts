import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { CHAPTERS, MCQ_BANK, SOLVED_QA, SUBJECT_META } from '../../src/data/curriculum';
import type {
  ChapterInfo,
  CustomExamPaper,
  MCQQuestion,
  PastPaper,
  SolvedQuestion,
  SubjectMetaItem,
} from '../../src/types/edu';
import type { ExamEngineDeps, ExamSessionRecord } from './types';

export function sanitizeImageUrl(raw: unknown): string | undefined {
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

export function normalizeStemKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function parseCsvLine(line: string): string[] {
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

export function sanitizeMcqForStudent(m: MCQQuestion) {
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

export function sanitizeQaForStudent(q: SolvedQuestion) {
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

export function resolveScheduleStatus(exam: CustomExamPaper): 'upcoming' | 'active' | 'closed' {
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
}

export function createSessionStore(dataDir: string) {
  const sessionsPath = path.join(dataDir, 'exam-sessions.json');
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

  return { sessions, persistSessions };
}

export function createMergedContentLoader(deps: ExamEngineDeps) {
  return (includeUnpublished = false) => {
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
}

export type MergedContentLoader = ReturnType<typeof createMergedContentLoader>;
export type SessionStoreHandle = ReturnType<typeof createSessionStore>;
