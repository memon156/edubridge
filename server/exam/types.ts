import type { RequestHandler } from 'express';
import { GoogleGenAI } from '@google/genai';
import type { ExamDifficultyMode } from '../../src/data/examBlueprints';
import type {
  BoardExamMode,
  BoardName,
  ClassLevel,
  ContentStatus,
  CustomExamPaper,
  MCQQuestion,
  QuestionDifficulty,
  QuestionSourceTier,
  SolvedQuestion,
  SubjectId,
} from '../../src/types/edu';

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
  customPapers: Array<{
    id: string;
    title: string;
    storedFileName?: string;
    extractedText?: string;
    verificationStatus?: string;
    classLevel?: string;
    subject?: string;
  }>;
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
  extractReadablePdfText: (
    filePath: string,
    fileSizeBytes: number
  ) => Promise<{ pageCount: number; extractedText: string; extractedSnippet: string }>;
  normalizeStatus: (status?: unknown, fallback?: ContentStatus) => ContentStatus;
  isPublicStatus: (status?: unknown) => boolean;
  logSystemError: (route: string, message: string, severity?: 'warn' | 'error') => void;
}

export const VALID_DIFFICULTIES: QuestionDifficulty[] = ['easy', 'medium', 'hard', 'board-challenge'];

export const VALID_SOURCE_TIERS: QuestionSourceTier[] = [
  'stbb-textbook',
  'bise-pattern',
  'verified-past-paper',
  'textbook-exercise',
  'ai-conceptual-practice',
];

export const VALID_EXAM_MODES: BoardExamMode[] = [
  'full-board',
  'subject',
  'chapter',
  'half-book',
  'full-book',
  'monthly',
  'conceptual-hard',
  'past-paper',
];
