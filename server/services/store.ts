import crypto from 'crypto';
import fs from 'fs';
import { DATA_DIR, PDF_JOBS_PATH, STORE_PATH } from '../config/env';
import type { CustomExamPaper } from '../../src/types/edu';
import { clampInt } from '../utils/validation';

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: 'student' | 'admin';
  passwordHash: string;
  recoveryHash?: string;
  tokenVersion: number;
  classLevel: '9' | '10';
  board: string;
  avatarUrl?: string;
  targetExamDate?: string;
  dailyGoalMinutes?: number;
  createdAt: string;
  updatedAt?: string;
  state: Record<string, unknown>;
}

export type ContentStatus = 'draft' | 'under-review' | 'verified' | 'published';

export interface StoredPaperRecord {
  id: string;
  title: string;
  subject: string;
  classLevel: '9' | '10';
  board: string;
  year: number;
  examType: string;
  verificationStatus: string;
  sourceLabel: string;
  description: string;
  url?: string;
  fileName?: string;
  storedFileName?: string;
  fileSizeBytes?: number;
  pageCount?: number;
  extractedText?: string;
  extractedSnippet?: string;
  fileHash?: string;
  jobId?: string;
  language?: string;
  solutionStatus?: string;
  isRepeated?: boolean;
  contentStatus?: ContentStatus;
  tags: string[];
  createdAt: string;
  uploadedBy?: string;
}

export interface StoredUploadedNoteRecord {
  id: string;
  title: string;
  subject: string;
  classLevel: '9' | '10';
  chapter: string;
  board: string;
  year: number;
  language: string;
  description: string;
  pdfUrl: string;
  fileName: string;
  storedFileName: string;
  fileSizeBytes: number;
  pageCount?: number;
  extractedText?: string;
  extractedSnippet?: string;
  fileHash?: string;
  jobId?: string;
  contentStatus: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

export type PdfUploadStatus = 'Pending' | 'Uploading' | 'Uploaded' | 'Processing' | 'Completed' | 'Failed';
export type PdfDocumentType = 'textbook' | 'notes' | 'past-paper';

export interface StoredPdfUploadJob {
  id: string;
  fileName: string;
  storedFileName?: string;
  pdfUrl?: string;
  fileSizeBytes: number;
  totalChunks: number;
  chunkSizeBytes: number;
  receivedChunks: number[];
  uploadedBytes: number;
  fingerprint: string;
  fileHash?: string;
  status: PdfUploadStatus;
  requestedType: PdfDocumentType | 'auto';
  requestedClass?: '9' | '10' | 'auto';
  requestedSubject?: string;
  requestedYear?: number | null;
  requestedTitle?: string;
  requestedBoard?: string;
  requestedLanguage?: string;
  requestedChapter?: string;
  requestedDescription?: string;
  targetDocId?: string;
  detectedType?: PdfDocumentType;
  detectedClass?: '9' | '10';
  detectedSubject?: string;
  detectedYear?: number;
  pageCount?: number;
  extractedSnippet?: string;
  publishedDocId?: string;
  publishedCollection?: 'textbooks' | 'papers' | 'uploadedNotes';
  retryCount: number;
  nextRetryAt?: string | null;
  errorMessage?: string | null;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
}

export interface StoredConversation {
  id: string;
  userId: string;
  title: string;
  subject: string;
  classLevel: '9' | '10' | 'general';
  messages: Array<{ role: 'user' | 'assistant'; content: string; createdAt?: string; source?: string }>;
  updatedAt: string;
}

export interface AdminSettings {
  platformAnnouncement: string;
  allowStudentUploads: boolean;
  maxAiRequestsPerMinute: number;
  maintenanceNotice: string;
  updatedAt: string;
}

export interface StoredAchievementRule {
  id: string;
  title: string;
  description: string;
  xpBonus: number;
  icon: 'award' | 'microscope' | 'calculator' | 'flask' | 'book' | 'star';
  enabled: boolean;
}

export interface GamificationConfig {
  xpPerChapter: number;
  xpPerQuizCorrect: number;
  xpPerDailyCorrect: number;
  weeklyXpGoalDefault: number;
  achievementRules: StoredAchievementRule[];
}

export interface StoredMcqRecord {
  id: string;
  classLevel: '9' | '10';
  subject: string;
  chapterId: string;
  chapterTitle: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'board-challenge';
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  diagramId?: string;
  contentStatus?: ContentStatus;
}

export interface StoredChapterResource {
  id: string;
  chapterId: string;
  title: string;
  description: string;
  url?: string;
  createdAt: string;
}

export interface StoredDiagramNote {
  id: string;
  diagramId: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface AiUsageStats {
  totalRequests: number;
  lastRequestAt: string | null;
  bySubject: Record<string, number>;
}

export interface StoredSystemError {
  id: string;
  timestamp: string;
  route: string;
  message: string;
  severity: 'warn' | 'error';
}

export interface StoreSchema {
  users: StoredUser[];
  subjects: Array<Record<string, unknown>>;
  chapters: Array<Record<string, unknown>>;
  textbooks: Array<Record<string, unknown>>;
  uploadedNotes: StoredUploadedNoteRecord[];
  adminNotes: Array<Record<string, unknown>>;
  shortLongQuestions: Array<Record<string, unknown>>;
  adminDiagrams: Array<Record<string, unknown>>;
  notes: Array<Record<string, unknown> & { userId: string }>;
  customPapers: StoredPaperRecord[];
  quizzes: Array<Record<string, unknown>>;
  adminMcqs: StoredMcqRecord[];
  customExams: CustomExamPaper[];
  dailyChallengeOverrides: Record<string, { date: string; title?: string; questionIds: string[] }>;
  gamificationConfig: GamificationConfig;
  chapterResources: StoredChapterResource[];
  diagramNotes: StoredDiagramNote[];
  quizResults: Array<Record<string, unknown> & { id: string; userId: string }>;
  studyProgress: Array<{
    userId: string;
    completedChapterIds: string[];
    studySessions: unknown[];
    tasks: unknown[];
    updatedAt: string;
  }>;
  savedMaterials: Array<{
    userId: string;
    savedPaperIds: string[];
    bookmarkedQuestionIds: string[];
    updatedAt: string;
  }>;
  aiConversations: StoredConversation[];
  aiUsage: AiUsageStats;
  systemErrors: StoredSystemError[];
  adminSettings: AdminSettings;
  adminHash: string | null;
  adminTokenVersion: number;
  contactMessages: Array<{
    id: string;
    name: string;
    email: string;
    message: string;
    createdAt: string;
  }>;
}

export const DEFAULT_ACHIEVEMENT_RULES: StoredAchievementRule[] = [
  {
    id: 'first-quiz',
    title: 'First Quiz Completed',
    description: 'Complete your first Sindh Board MCQ practice test or Daily Challenge.',
    xpBonus: 30,
    icon: 'award',
    enabled: true,
  },
  {
    id: 'biology-explorer',
    title: 'Biology Explorer',
    description: 'Finish at least 2 Biology chapters or quizzes.',
    xpBonus: 40,
    icon: 'microscope',
    enabled: true,
  },
  {
    id: 'mathematics-master',
    title: 'Mathematics Master',
    description: 'Score 80% or higher on a Mathematics quiz or complete 2 Math chapters.',
    xpBonus: 50,
    icon: 'calculator',
    enabled: true,
  },
  {
    id: 'science-champion',
    title: 'Science Champion',
    description: 'Attempt quizzes or chapters across Biology, Physics, and Chemistry.',
    xpBonus: 60,
    icon: 'flask',
    enabled: true,
  },
  {
    id: 'five-chapters',
    title: 'Five Chapters Completed',
    description: 'Mark 5 chapters completed in Learning Paths.',
    xpBonus: 50,
    icon: 'book',
    enabled: true,
  },
  {
    id: 'perfect-score',
    title: 'Perfect Quiz Score',
    description: 'Achieve 100% accuracy in any quiz or Daily Challenge.',
    xpBonus: 75,
    icon: 'star',
    enabled: true,
  },
];

export const DEFAULT_GAMIFICATION_CONFIG: GamificationConfig = {
  xpPerChapter: 25,
  xpPerQuizCorrect: 5,
  xpPerDailyCorrect: 10,
  weeklyXpGoalDefault: 250,
  achievementRules: DEFAULT_ACHIEVEMENT_RULES,
};

export const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  platformAnnouncement: '',
  allowStudentUploads: true,
  maxAiRequestsPerMinute: 25,
  maintenanceNotice: '',
  updatedAt: new Date(0).toISOString(),
};

export function createEmptyStore(): StoreSchema {
  return {
    users: [],
    subjects: [],
    chapters: [],
    textbooks: [],
    uploadedNotes: [],
    adminNotes: [],
    shortLongQuestions: [],
    adminDiagrams: [],
    notes: [],
    customPapers: [],
    quizzes: [],
    adminMcqs: [],
    customExams: [],
    dailyChallengeOverrides: {},
    gamificationConfig: { ...DEFAULT_GAMIFICATION_CONFIG, achievementRules: [...DEFAULT_ACHIEVEMENT_RULES] },
    chapterResources: [],
    diagramNotes: [],
    quizResults: [],
    studyProgress: [],
    savedMaterials: [],
    aiConversations: [],
    aiUsage: { totalRequests: 0, lastRequestAt: null, bySubject: {} },
    systemErrors: [],
    adminSettings: { ...DEFAULT_ADMIN_SETTINGS },
    adminHash: null,
    adminTokenVersion: 0,
    contactMessages: [],
  };
}

let cachedStoreSnapshot: StoreSchema | null = null;
let cachedPdfJobsSnapshot: StoredPdfUploadJob[] | null = null;
let storeWriteQueue: Promise<void> = Promise.resolve();
let pdfJobsWriteQueue: Promise<void> = Promise.resolve();

async function atomicWriteFile(targetPath: string, content: string): Promise<void> {
  await fs.promises.mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${crypto.randomUUID()}.tmp`;
  await fs.promises.writeFile(tmpPath, content, 'utf-8');
  await fs.promises.rename(tmpPath, targetPath);
}

function atomicWriteFileSync(targetPath: string, content: string): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf-8');
  fs.renameSync(tmpPath, targetPath);
}

export function initStore(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STORE_PATH)) {
    const empty = createEmptyStore();
    cachedStoreSnapshot = empty;
    atomicWriteFileSync(STORE_PATH, JSON.stringify(empty, null, 2));
  }
  if (!fs.existsSync(PDF_JOBS_PATH)) {
    cachedPdfJobsSnapshot = [];
    atomicWriteFileSync(PDF_JOBS_PATH, '[]');
  }
}

function normalizeStore(parsed: Partial<StoreSchema>): StoreSchema {
  const mergedAdminSettings =
    parsed.adminSettings && typeof parsed.adminSettings === 'object'
      ? {
          ...DEFAULT_ADMIN_SETTINGS,
          ...parsed.adminSettings,
          maxAiRequestsPerMinute: clampInt(parsed.adminSettings.maxAiRequestsPerMinute, 5, 200, 25),
        }
      : { ...DEFAULT_ADMIN_SETTINGS };

  const normalizedUsers = Array.isArray(parsed.users)
    ? parsed.users.map((u) => ({
        ...u,
        tokenVersion:
          typeof u.tokenVersion === 'number' && Number.isInteger(u.tokenVersion) && u.tokenVersion >= 0
            ? u.tokenVersion
            : 0,
      }))
    : [];

  return {
    users: normalizedUsers,
    subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
    chapters: Array.isArray(parsed.chapters) ? parsed.chapters : [],
    textbooks: Array.isArray(parsed.textbooks) ? parsed.textbooks : [],
    uploadedNotes: Array.isArray(parsed.uploadedNotes) ? parsed.uploadedNotes : [],
    adminNotes: Array.isArray(parsed.adminNotes) ? parsed.adminNotes : [],
    shortLongQuestions: Array.isArray(parsed.shortLongQuestions) ? parsed.shortLongQuestions : [],
    adminDiagrams: Array.isArray(parsed.adminDiagrams) ? parsed.adminDiagrams : [],
    notes: Array.isArray(parsed.notes) ? parsed.notes : [],
    customPapers: Array.isArray(parsed.customPapers) ? parsed.customPapers : [],
    quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : [],
    adminMcqs: Array.isArray(parsed.adminMcqs) ? parsed.adminMcqs : [],
    customExams: Array.isArray(parsed.customExams) ? parsed.customExams : [],
    dailyChallengeOverrides:
      parsed.dailyChallengeOverrides && typeof parsed.dailyChallengeOverrides === 'object'
        ? parsed.dailyChallengeOverrides
        : {},
    gamificationConfig:
      parsed.gamificationConfig && typeof parsed.gamificationConfig === 'object'
        ? {
            ...DEFAULT_GAMIFICATION_CONFIG,
            ...parsed.gamificationConfig,
            achievementRules: Array.isArray(parsed.gamificationConfig.achievementRules)
              ? parsed.gamificationConfig.achievementRules
              : DEFAULT_ACHIEVEMENT_RULES,
          }
        : { ...DEFAULT_GAMIFICATION_CONFIG },
    chapterResources: Array.isArray(parsed.chapterResources) ? parsed.chapterResources : [],
    diagramNotes: Array.isArray(parsed.diagramNotes) ? parsed.diagramNotes : [],
    quizResults: Array.isArray(parsed.quizResults) ? parsed.quizResults : [],
    studyProgress: Array.isArray(parsed.studyProgress) ? parsed.studyProgress : [],
    savedMaterials: Array.isArray(parsed.savedMaterials) ? parsed.savedMaterials : [],
    aiConversations: Array.isArray(parsed.aiConversations) ? parsed.aiConversations : [],
    aiUsage:
      parsed.aiUsage && typeof parsed.aiUsage === 'object'
        ? {
            totalRequests: Number(parsed.aiUsage.totalRequests) || 0,
            lastRequestAt: parsed.aiUsage.lastRequestAt || null,
            bySubject:
              parsed.aiUsage.bySubject && typeof parsed.aiUsage.bySubject === 'object'
                ? parsed.aiUsage.bySubject
                : {},
          }
        : { totalRequests: 0, lastRequestAt: null, bySubject: {} },
    systemErrors: Array.isArray(parsed.systemErrors) ? parsed.systemErrors : [],
    adminSettings: mergedAdminSettings,
    adminHash: typeof parsed.adminHash === 'string' ? parsed.adminHash : null,
    adminTokenVersion:
      typeof parsed.adminTokenVersion === 'number' &&
      Number.isInteger(parsed.adminTokenVersion) &&
      parsed.adminTokenVersion >= 0
        ? parsed.adminTokenVersion
        : 0,
    contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
  };
}

function readStoreFromDiskOrCache(): StoreSchema {
  if (cachedStoreSnapshot) {
    return structuredClone(cachedStoreSnapshot);
  }
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreSchema>;
      const normalized = normalizeStore(parsed);
      cachedStoreSnapshot = normalized;
      return structuredClone(normalized);
    }
  } catch (err) {
    console.error('Failed to read local store:', err);
  }
  const empty = createEmptyStore();
  cachedStoreSnapshot = empty;
  return structuredClone(empty);
}

export function resetStoreCacheForTests(): void {
  cachedStoreSnapshot = null;
  cachedPdfJobsSnapshot = null;
}

export function readStore(): StoreSchema {
  return readStoreFromDiskOrCache();
}

export function enqueueStoreTask<T>(task: () => Promise<T>): Promise<T> {
  const run = storeWriteQueue.then(task, task);
  storeWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function writeStoreAsync(data: StoreSchema): Promise<void> {
  return enqueueStoreTask(async () => {
    const normalized = normalizeStore(data);
    const payload = JSON.stringify(normalized, null, 2);
    cachedStoreSnapshot = structuredClone(normalized);
    await atomicWriteFile(STORE_PATH, payload);
  });
}

export async function mutateStore<T>(
  mutator: (store: StoreSchema) => T | Promise<T>
): Promise<T> {
  return enqueueStoreTask(async () => {
    const store = readStoreFromDiskOrCache();
    const result = await mutator(store);
    const normalized = normalizeStore(store);
    const payload = JSON.stringify(normalized, null, 2);
    cachedStoreSnapshot = structuredClone(normalized);
    await atomicWriteFile(STORE_PATH, payload);
    return result;
  });
}

export function writeStore(data: StoreSchema): void {
  const normalized = normalizeStore(data);
  const payload = JSON.stringify(normalized, null, 2);
  cachedStoreSnapshot = structuredClone(normalized);
  void enqueueStoreTask(async () => {
    await atomicWriteFile(STORE_PATH, payload);
  });
}

function readPdfJobsFromDiskOrCache(): StoredPdfUploadJob[] {
  if (cachedPdfJobsSnapshot) {
    return structuredClone(cachedPdfJobsSnapshot);
  }
  try {
    if (fs.existsSync(PDF_JOBS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(PDF_JOBS_PATH, 'utf-8'));
      if (Array.isArray(parsed)) {
        cachedPdfJobsSnapshot = parsed as StoredPdfUploadJob[];
        return structuredClone(cachedPdfJobsSnapshot);
      }
    }
  } catch (err) {
    console.error('Failed to read PDF jobs registry:', err);
  }
  cachedPdfJobsSnapshot = [];
  return [];
}

export function readPdfJobs(): StoredPdfUploadJob[] {
  return readPdfJobsFromDiskOrCache();
}

export function enqueuePdfJobsTask<T>(task: () => Promise<T>): Promise<T> {
  const run = pdfJobsWriteQueue.then(task, task);
  pdfJobsWriteQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export async function writePdfJobsAsync(jobs: StoredPdfUploadJob[]): Promise<void> {
  return enqueuePdfJobsTask(async () => {
    const snapshot = structuredClone(jobs);
    const payload = JSON.stringify(snapshot, null, 2);
    cachedPdfJobsSnapshot = snapshot;
    await atomicWriteFile(PDF_JOBS_PATH, payload);
  });
}

export function writePdfJobs(jobs: StoredPdfUploadJob[]): void {
  const snapshot = structuredClone(jobs);
  const payload = JSON.stringify(snapshot, null, 2);
  cachedPdfJobsSnapshot = snapshot;
  void enqueuePdfJobsTask(async () => {
    await atomicWriteFile(PDF_JOBS_PATH, payload);
  });
}

export async function upsertPdfJobAsync(job: StoredPdfUploadJob): Promise<StoredPdfUploadJob> {
  return enqueuePdfJobsTask(async () => {
    const jobs = readPdfJobsFromDiskOrCache();
    const next = [job, ...jobs.filter((j) => j.id !== job.id)];
    const payload = JSON.stringify(next, null, 2);
    cachedPdfJobsSnapshot = structuredClone(next);
    await atomicWriteFile(PDF_JOBS_PATH, payload);
    return job;
  });
}

export function upsertPdfJob(job: StoredPdfUploadJob): StoredPdfUploadJob {
  const jobs = readPdfJobsFromDiskOrCache();
  const next = [job, ...jobs.filter((j) => j.id !== job.id)];
  writePdfJobs(next);
  return job;
}

export function logSystemError(route: string, message: string, severity: 'warn' | 'error' = 'error'): void {
  void mutateStore((store) => {
    store.systemErrors.unshift({
      id: `err-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      route: route.slice(0, 80),
      message: message.slice(0, 320),
      severity,
    });
    store.systemErrors = store.systemErrors.slice(0, 100);
  }).catch(() => {
    // Logging should never throw
  });
}

export function isPublicStatus(status?: unknown): boolean {
  return !status || status === 'verified' || status === 'published';
}

export function normalizeStatus(status?: unknown, fallback: ContentStatus = 'published'): ContentStatus {
  if (status === 'draft' || status === 'under-review' || status === 'verified' || status === 'published') {
    return status;
  }
  return fallback;
}

export function serializeUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    classLevel: user.classLevel,
    board: user.board,
    hasRecoveryPin: Boolean(user.recoveryHash),
    createdAt: user.createdAt,
  };
}

export function syncUserCollections(store: StoreSchema, user: StoredUser, state: Record<string, unknown>): void {
  const now = new Date().toISOString();
  user.updatedAt = now;

  if (state.profile && typeof state.profile === 'object') {
    const p = state.profile as Record<string, unknown>;
    if (typeof p.name === 'string' && p.name.trim()) user.name = p.name.trim().slice(0, 80);
    if (p.classLevel === '9' || p.classLevel === '10') user.classLevel = p.classLevel;
    if (typeof p.board === 'string' && p.board.trim()) user.board = p.board.slice(0, 60);
    if (typeof p.targetExamDate === 'string') user.targetExamDate = p.targetExamDate.slice(0, 30);
    if (typeof p.dailyGoalMinutes === 'number') user.dailyGoalMinutes = p.dailyGoalMinutes;
  }

  if (Array.isArray(state.notes)) {
    const otherNotes = store.notes.filter((n) => n.userId !== user.id);
    const userNotes = state.notes
      .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object'))
      .map((n) => ({ ...n, userId: user.id }));
    store.notes = [...userNotes, ...otherNotes];
  }

  if (Array.isArray(state.quizHistory)) {
    const otherResults = store.quizResults.filter((r) => r.userId !== user.id);
    const userResults = state.quizHistory
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
      .map((r, idx) => ({
        ...r,
        id: typeof r.id === 'string' ? r.id : `quiz-${user.id}-${idx}`,
        userId: user.id,
      }));
    store.quizResults = [...userResults, ...otherResults];
  }

  const completedChapterIds = Array.isArray(state.completedChapterIds)
    ? state.completedChapterIds.map(String)
    : [];
  const studySessions = Array.isArray(state.studySessions) ? state.studySessions : [];
  const tasks = Array.isArray(state.tasks) ? state.tasks : [];
  store.studyProgress = [
    { userId: user.id, completedChapterIds, studySessions, tasks, updatedAt: now },
    ...store.studyProgress.filter((sp) => sp.userId !== user.id),
  ];

  if (Array.isArray(state.xpHistory)) {
    const seenKeys = new Set<string>();
    const deduped: Array<Record<string, unknown>> = [];
    for (const item of state.xpHistory) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as Record<string, unknown>;
      const sourceKey = typeof entry.sourceKey === 'string' ? entry.sourceKey : '';
      if (!sourceKey || seenKeys.has(sourceKey)) continue;
      seenKeys.add(sourceKey);
      deduped.push(entry);
    }
    state.xpHistory = deduped;
    state.xp = deduped.reduce((sum, item) => sum + (Number(item.points) || 0), 0);
  }

  const savedPaperIds = Array.isArray(state.savedPaperIds) ? state.savedPaperIds.map(String) : [];
  const bookmarkedQuestionIds = Array.isArray(state.bookmarkedQuestionIds)
    ? state.bookmarkedQuestionIds.map(String)
    : [];
  store.savedMaterials = [
    { userId: user.id, savedPaperIds, bookmarkedQuestionIds, updatedAt: now },
    ...store.savedMaterials.filter((sm) => sm.userId !== user.id),
  ];
}
