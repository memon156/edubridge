import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const portFlagIdx = process.argv.indexOf('--port');
const cliPort = portFlagIdx !== -1 ? Number(process.argv[portFlagIdx + 1]) : NaN;
const envPort =
  process.env.NGINX_PORT && process.env.PORT === process.env.NGINX_PORT
    ? Number(process.env.DEFAULT_APP_PORT || 3000)
    : Number(process.env.PORT || 3000);
const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : envPort;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'papers');
const PAPERS_TMP_DIR = path.resolve(UPLOAD_DIR, '.tmp');
const TEXTBOOK_DIR = path.resolve(process.cwd(), 'uploads', 'textbooks');
const TEXTBOOK_TMP_DIR = path.resolve(TEXTBOOK_DIR, '.tmp');
const MAX_TEXTBOOK_PDF_BYTES = 500 * 1024 * 1024; // 500 MB
const MAX_UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024; // Must match the browser uploader.

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(PAPERS_TMP_DIR, { recursive: true });
fs.mkdirSync(TEXTBOOK_DIR, { recursive: true });
fs.mkdirSync(TEXTBOOK_TMP_DIR, { recursive: true });

interface ChunkUploadSession {
  id: string;
  target: 'textbook' | 'paper';
  tempPath: string;
  safeOriginal: string;
  totalSize: number;
  totalChunks: number;
  nextChunkIndex: number;
  receivedBytes: number;
  createdAt: number;
  clientIp: string;
}
const chunkUploadSessions = new Map<string, ChunkUploadSession>();

function cleanupStaleChunkSessions() {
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

// Session signing secret must remain stable across restarts in production.
// A missing/weak production secret should fail fast instead of silently invalidating sessions.
const configuredSessionSecret = process.env.SESSION_SECRET;
if (process.env.NODE_ENV === 'production' && (!configuredSessionSecret || configuredSessionSecret.length < 32)) {
  throw new Error('SESSION_SECRET must be configured with at least 32 characters in production.');
}
const SESSION_SECRET = configuredSessionSecret || crypto.randomBytes(32).toString('hex');

const SESSION_COOKIE_NAME = 'eb_session';

interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: 'student' | 'admin';
  passwordHash: string;
  recoveryHash?: string;
  classLevel: '9' | '10';
  board: string;
  avatarUrl?: string;
  targetExamDate?: string;
  dailyGoalMinutes?: number;
  createdAt: string;
  updatedAt?: string;
  state: Record<string, unknown>;
}

type ContentStatus = 'draft' | 'under-review' | 'verified' | 'published';

interface StoredPaperRecord {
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
  fileSizeBytes?: number;
  language?: string;
  solutionStatus?: string;
  isRepeated?: boolean;
  contentStatus?: ContentStatus;
  tags: string[];
  createdAt: string;
  uploadedBy?: string;
}

interface StoredConversation {
  id: string;
  userId: string;
  title: string;
  subject: string;
  classLevel: '9' | '10' | 'general';
  messages: Array<{ role: 'user' | 'assistant'; content: string; createdAt?: string; source?: string }>;
  updatedAt: string;
}

interface AdminSettings {
  platformAnnouncement: string;
  allowStudentUploads: boolean;
  maxAiRequestsPerMinute: number;
  maintenanceNotice: string;
  updatedAt: string;
}

interface StoredAchievementRule {
  id: string;
  title: string;
  description: string;
  xpBonus: number;
  icon: 'award' | 'microscope' | 'calculator' | 'flask' | 'book' | 'star';
  enabled: boolean;
}

interface GamificationConfig {
  xpPerChapter: number;
  xpPerQuizCorrect: number;
  xpPerDailyCorrect: number;
  weeklyXpGoalDefault: number;
  achievementRules: StoredAchievementRule[];
}

interface StoredMcqRecord {
  id: string;
  classLevel: '9' | '10';
  subject: string;
  chapterId: string;
  chapterTitle: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  diagramId?: string;
  contentStatus?: ContentStatus;
}

interface StoredChapterResource {
  id: string;
  chapterId: string;
  title: string;
  description: string;
  url?: string;
  createdAt: string;
}

interface StoredDiagramNote {
  id: string;
  diagramId: string;
  title: string;
  content: string;
  createdAt: string;
}

interface AiUsageStats {
  totalRequests: number;
  lastRequestAt: string | null;
  bySubject: Record<string, number>;
}

interface StoredSystemError {
  id: string;
  timestamp: string;
  route: string;
  message: string;
  severity: 'warn' | 'error';
}

interface StoreSchema {
  users: StoredUser[];
  subjects: Array<Record<string, unknown>>;
  chapters: Array<Record<string, unknown>>;
  textbooks: Array<Record<string, unknown>>;
  adminNotes: Array<Record<string, unknown>>;
  shortLongQuestions: Array<Record<string, unknown>>;
  adminDiagrams: Array<Record<string, unknown>>;
  notes: Array<Record<string, unknown> & { userId: string }>;
  customPapers: StoredPaperRecord[];
  quizzes: Array<Record<string, unknown>>;
  adminMcqs: StoredMcqRecord[];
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
  contactMessages: Array<{
    id: string;
    name: string;
    email: string;
    message: string;
    createdAt: string;
  }>;
}

const DEFAULT_ACHIEVEMENT_RULES: StoredAchievementRule[] = [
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

const DEFAULT_GAMIFICATION_CONFIG: GamificationConfig = {
  xpPerChapter: 25,
  xpPerQuizCorrect: 5,
  xpPerDailyCorrect: 10,
  weeklyXpGoalDefault: 250,
  achievementRules: DEFAULT_ACHIEVEMENT_RULES,
};

const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  platformAnnouncement: '',
  allowStudentUploads: true,
  maxAiRequestsPerMinute: 25,
  maintenanceNotice: '',
  updatedAt: new Date(0).toISOString(),
};

function readStore(): StoreSchema {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreSchema>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
        chapters: Array.isArray(parsed.chapters) ? parsed.chapters : [],
        textbooks: Array.isArray(parsed.textbooks) ? parsed.textbooks : [],
        adminNotes: Array.isArray(parsed.adminNotes) ? parsed.adminNotes : [],
        shortLongQuestions: Array.isArray(parsed.shortLongQuestions) ? parsed.shortLongQuestions : [],
        adminDiagrams: Array.isArray(parsed.adminDiagrams) ? parsed.adminDiagrams : [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
        customPapers: Array.isArray(parsed.customPapers) ? parsed.customPapers : [],
        quizzes: Array.isArray(parsed.quizzes) ? parsed.quizzes : [],
        adminMcqs: Array.isArray(parsed.adminMcqs) ? parsed.adminMcqs : [],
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
                bySubject: parsed.aiUsage.bySubject && typeof parsed.aiUsage.bySubject === 'object' ? parsed.aiUsage.bySubject : {},
              }
            : { totalRequests: 0, lastRequestAt: null, bySubject: {} },
        systemErrors: Array.isArray(parsed.systemErrors) ? parsed.systemErrors : [],
        adminSettings:
          parsed.adminSettings && typeof parsed.adminSettings === 'object'
            ? { ...DEFAULT_ADMIN_SETTINGS, ...parsed.adminSettings }
            : { ...DEFAULT_ADMIN_SETTINGS },
        adminHash: typeof parsed.adminHash === 'string' ? parsed.adminHash : null,
        contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
      };
    }
  } catch (err) {
    console.error('Failed to read local store:', err);
  }
  return {
    users: [],
    subjects: [],
    chapters: [],
    textbooks: [],
    adminNotes: [],
    shortLongQuestions: [],
    adminDiagrams: [],
    notes: [],
    customPapers: [],
    quizzes: [],
    adminMcqs: [],
    dailyChallengeOverrides: {},
    gamificationConfig: { ...DEFAULT_GAMIFICATION_CONFIG },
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
    contactMessages: [],
  };
}

function writeStore(data: StoreSchema): void {
  // Write to a sibling temp file and rename atomically so an interrupted write
  // cannot leave store.json truncated or unreadable after a restart.
  const tempPath = path.join(DATA_DIR, `.store-${process.pid}-${crypto.randomUUID()}.tmp`);
  try {
    fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(tempPath, STORE_PATH);
  } finally {
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  }
}

function logSystemError(route: string, message: string, severity: 'warn' | 'error' = 'error'): void {
  try {
    const store = readStore();
    store.systemErrors.unshift({
      id: `err-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      route: route.slice(0, 80),
      message: message.slice(0, 320),
      severity,
    });
    store.systemErrors = store.systemErrors.slice(0, 100);
    writeStore(store);
  } catch {
    // Logging should never throw
  }
}

function isPublicStatus(status?: unknown): boolean {
  return !status || status === 'verified' || status === 'published';
}

function normalizeStatus(status?: unknown, fallback: ContentStatus = 'published'): ContentStatus {
  if (status === 'draft' || status === 'under-review' || status === 'verified' || status === 'published') {
    return status;
  }
  return fallback;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

interface TokenPayload {
  uid: string;
  email: string;
  role: 'student' | 'admin';
  exp: number;
}

function signToken(payload: Omit<TokenPayload, 'exp'>): string {
  const fullPayload: TokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed.uid || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'Max-Age=604800',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function extractAuthToken(req: Request): { token: string; viaCookie: boolean } | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], viaCookie: true };
  }
  return null;
}

function isValidSameOriginOrHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'EduBridge') return true;
  const origin = req.headers.origin;
  if (typeof origin === 'string') {
    try {
      const originHost = new URL(origin).host;
      const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      if (originHost && expectedHost && originHost === expectedHost) return true;
    } catch {
      return false;
    }
  }
  return false;
}

interface AuthRequest extends Request {
  authUser?: TokenPayload;
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const extracted = extractAuthToken(req);
  if (!extracted) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (extracted.viaCookie && isMutation && !isValidSameOriginOrHeader(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  const payload = verifyToken(extracted.token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  req.authUser = payload;
  next();
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator permission required.' });
      return;
    }
    next();
  });
}

function serializeUser(user: StoredUser) {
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

function syncUserCollections(store: StoreSchema, user: StoredUser, state: Record<string, unknown>): void {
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

// Sliding window rate limiter for auth endpoints
const authRateBucket = new Map<string, number[]>();
function rateLimitAuth(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 20;
  const timestamps = (authRateBucket.get(ip) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    res.status(429).json({ error: 'Too many authentication attempts. Please wait a minute.' });
    return;
  }
  timestamps.push(now);
  authRateBucket.set(ip, timestamps);
  next();
}

// Simple per-IP sliding window rate limiter for AI endpoints
const aiRateBucket = new Map<string, number[]>();
function rateLimitAi(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 25;
  const timestamps = (aiRateBucket.get(ip) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    res.status(429).json({ error: 'Too many AI requests. Please wait a minute and try again.' });
    return;
  }
  timestamps.push(now);
  aiRateBucket.set(ip, timestamps);
  next();
}

const uploadRateBucket = new Map<string, number[]>();
function rateLimitUpload(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 15;
  const timestamps = (uploadRateBucket.get(ip) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    res.status(429).json({ error: 'Too many file upload requests. Please wait a minute and retry.' });
    return;
  }
  timestamps.push(now);
  uploadRateBucket.set(ip, timestamps);
  next();
}

let primaryModelCooldownUntil = 0;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    const aiReady = Boolean(getGeminiClient());
    res.json({
      status: 'ok',
      aiConfigured: aiReady,
      storageMode: 'express-json-offline-sync',
    });
  });

  app.get('/api/settings', (_req, res) => {
    const store = readStore();
    res.json({
      settings: {
        platformAnnouncement: store.adminSettings.platformAnnouncement,
        allowStudentUploads: store.adminSettings.allowStudentUploads,
        maintenanceNotice: store.adminSettings.maintenanceNotice,
        updatedAt: store.adminSettings.updatedAt,
      },
    });
  });

  // Auth routes
  app.post('/api/auth/register', rateLimitAuth, (req, res) => {
    const { email, password, name, classLevel, board, recoveryPin } = req.body || {};
    if (typeof email !== 'string' || !email.includes('@') || typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Valid email and password (min 6 chars) are required.' });
      return;
    }
    const cleanPin = typeof recoveryPin === 'string' ? recoveryPin.trim() : '';
    if (cleanPin.length > 0 && cleanPin.length < 4) {
      res.status(400).json({ error: 'Recovery PIN must be at least 4 characters if provided.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const store = readStore();
    if (store.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const now = new Date().toISOString();
    const user: StoredUser = {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : 'Student',
      role: 'student',
      passwordHash: hashPassword(password),
      ...(cleanPin ? { recoveryHash: hashPassword(cleanPin) } : {}),
      classLevel: classLevel === '10' ? '10' : '9',
      board: typeof board === 'string' && board.trim() ? board.slice(0, 60) : 'BISE Hyderabad',
      createdAt: now,
      updatedAt: now,
      state: {},
    };
    store.users.push(user);
    writeStore(store);

    const token = signToken({ uid: user.id, email: user.email, role: user.role });
    setSessionCookie(req, res, token);
    res.status(201).json({
      token,
      user: serializeUser(user),
    });
  });

  app.post('/api/auth/login', rateLimitAuth, (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const store = readStore();
    const user = store.users.find((u) => u.email === normalizedEmail);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signToken({ uid: user.id, email: user.email, role: user.role });
    setSessionCookie(req, res, token);
    res.json({
      token,
      user: serializeUser(user),
      state: user.state,
    });
  });

  app.get('/api/auth/me', (req, res) => {
    const extracted = extractAuthToken(req);
    if (!extracted) {
      res.json({ authenticated: false, user: null, storageMode: 'express-json-offline-sync' });
      return;
    }
    const payload = verifyToken(extracted.token);
    if (!payload) {
      clearSessionCookie(req, res);
      res.json({ authenticated: false, user: null, storageMode: 'express-json-offline-sync' });
      return;
    }
    if (payload.role === 'admin') {
      res.json({
        authenticated: true,
        user: {
          id: payload.uid,
          email: payload.email,
          name: 'Administrator',
          role: 'admin',
        },
        storageMode: 'express-json-offline-sync',
      });
      return;
    }
    const store = readStore();
    const user = store.users.find((u) => u.id === payload.uid);
    if (!user) {
      clearSessionCookie(req, res);
      res.json({ authenticated: false, user: null, storageMode: 'express-json-offline-sync' });
      return;
    }
    const refreshedToken = signToken({ uid: user.id, email: user.email, role: user.role });
    setSessionCookie(req, res, refreshedToken);
    res.json({
      authenticated: true,
      token: refreshedToken,
      user: serializeUser(user),
      state: user.state,
      storageMode: 'express-json-offline-sync',
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/recover-password', rateLimitAuth, (req, res) => {
    const { email, recoveryPin, newPassword } = req.body || {};
    if (
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof recoveryPin !== 'string' ||
      recoveryPin.trim().length < 4 ||
      typeof newPassword !== 'string' ||
      newPassword.length < 6
    ) {
      res.status(400).json({
        error: 'Valid email, recovery PIN (min 4 chars), and new password (min 6 chars) are required.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const store = readStore();
    const idx = store.users.findIndex((u) => u.email === normalizedEmail);
    const user = idx !== -1 ? store.users[idx] : null;
    if (!user || !user.recoveryHash || !verifyPassword(recoveryPin.trim(), user.recoveryHash)) {
      res.status(401).json({ error: 'Invalid email or recovery PIN.' });
      return;
    }

    store.users[idx].passwordHash = hashPassword(newPassword);
    store.users[idx].updatedAt = new Date().toISOString();
    writeStore(store);

    const token = signToken({ uid: user.id, email: user.email, role: user.role });
    setSessionCookie(req, res, token);
    res.json({
      ok: true,
      token,
      user: serializeUser(store.users[idx]),
      state: store.users[idx].state,
    });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthRequest, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({ error: 'Current password and new password (min 6 chars) are required.' });
      return;
    }
    const store = readStore();
    const idx = store.users.findIndex((u) => u.id === req.authUser?.uid);
    if (idx === -1) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    if (!verifyPassword(currentPassword, store.users[idx].passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    store.users[idx].passwordHash = hashPassword(newPassword);
    store.users[idx].updatedAt = new Date().toISOString();
    writeStore(store);
    res.json({ ok: true });
  });

  app.post('/api/auth/recovery-pin', requireAuth, (req: AuthRequest, res) => {
    const { currentPassword, recoveryPin } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof recoveryPin !== 'string' || recoveryPin.trim().length < 4) {
      res.status(400).json({ error: 'Current password and recovery PIN (min 4 chars) are required.' });
      return;
    }
    const store = readStore();
    const idx = store.users.findIndex((u) => u.id === req.authUser?.uid);
    if (idx === -1) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    if (!verifyPassword(currentPassword, store.users[idx].passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    store.users[idx].recoveryHash = hashPassword(recoveryPin.trim());
    store.users[idx].updatedAt = new Date().toISOString();
    writeStore(store);
    res.json({ ok: true, hasRecoveryPin: true });
  });

  app.get('/api/auth/admin-status', (_req, res) => {
    const store = readStore();
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      configured: envConfigured || Boolean(store.adminHash),
      usesEnvPasscode: envConfigured,
    });
  });

  app.post('/api/auth/admin-bootstrap', rateLimitAuth, (req, res) => {
    const { passcode } = req.body || {};
    if (typeof passcode !== 'string' || passcode.trim().length < 6) {
      res.status(400).json({ error: 'Passcode must be at least 6 characters.' });
      return;
    }
    if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
      res.status(403).json({ error: 'Admin passcode is managed via server environment.' });
      return;
    }
    const store = readStore();
    if (store.adminHash) {
      res.status(409).json({ error: 'Admin passcode is already claimed.' });
      return;
    }
    store.adminHash = hashPassword(passcode.trim());
    writeStore(store);
    const token = signToken({ uid: 'admin-root', email: 'admin@edubridge.local', role: 'admin' });
    res.json({ token, role: 'admin' });
  });

  app.post('/api/auth/admin-login', rateLimitAuth, (req, res) => {
    const { passcode } = req.body || {};
    if (typeof passcode !== 'string' || !passcode) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const store = readStore();
    let valid = false;
    if (envPasscode) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (store.adminHash) {
      valid = verifyPassword(passcode, store.adminHash);
    }
    if (!valid) {
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }
    const token = signToken({ uid: 'admin-root', email: 'admin@edubridge.local', role: 'admin' });
    res.json({ token, role: 'admin' });
  });

  // Student Account Sync & Structured Collections
  app.get('/api/student/state', requireAuth, (req: AuthRequest, res) => {
    const store = readStore();
    const user = store.users.find((u) => u.id === req.authUser?.uid);
    if (!user) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    res.json({ state: user.state, user: serializeUser(user) });
  });

  app.put('/api/student/state', requireAuth, (req: AuthRequest, res) => {
    const { state } = req.body || {};
    if (!state || typeof state !== 'object') {
      res.status(400).json({ error: 'Valid state payload is required.' });
      return;
    }
    const store = readStore();
    const idx = store.users.findIndex((u) => u.id === req.authUser?.uid);
    if (idx === -1) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    const incomingState = state as Record<string, unknown>;
    store.users[idx].state = incomingState;
    syncUserCollections(store, store.users[idx], incomingState);
    writeStore(store);
    res.json({ ok: true, syncedAt: new Date().toISOString() });
  });

  app.get('/api/student/conversations', requireAuth, (req: AuthRequest, res) => {
    const store = readStore();
    const list = store.aiConversations
      .filter((c) => c.userId === req.authUser?.uid)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ conversations: list });
  });

  app.post('/api/student/conversations', requireAuth, (req: AuthRequest, res) => {
    const { id, title, subject, classLevel, messages } = req.body || {};
    if (!Array.isArray(messages)) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }
    const store = readStore();
    const userId = req.authUser!.uid;
    const convId = typeof id === 'string' && id.trim() ? id.trim() : `conv-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const cleanMessages = messages.slice(-50).map((m: { role?: unknown; content?: unknown; createdAt?: unknown; source?: unknown }) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: String(m.content || '').slice(0, 12000),
      createdAt: typeof m.createdAt === 'string' ? m.createdAt : now,
      ...(typeof m.source === 'string' ? { source: m.source.slice(0, 24) } : {}),
    }));
    const existingIdx = store.aiConversations.findIndex((c) => c.id === convId);
    if (existingIdx !== -1 && store.aiConversations[existingIdx].userId !== userId) {
      res.status(403).json({ error: 'Cannot modify another student conversation.' });
      return;
    }
    const record: StoredConversation = {
      id: convId,
      userId,
      title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : 'Study Session',
      subject: typeof subject === 'string' ? subject.slice(0, 40) : 'general-knowledge',
      classLevel: classLevel === '10' ? '10' : classLevel === 'general' ? 'general' : '9',
      messages: cleanMessages,
      updatedAt: now,
    };
    if (existingIdx !== -1) {
      store.aiConversations[existingIdx] = record;
    } else {
      store.aiConversations.unshift(record);
    }
    writeStore(store);
    res.status(201).json({ conversation: record });
  });

  app.delete('/api/student/conversations/:id', requireAuth, (req: AuthRequest, res) => {
    const store = readStore();
    const existing = store.aiConversations.find((c) => c.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    if (existing.userId !== req.authUser?.uid) {
      res.status(403).json({ error: 'Cannot delete another student conversation.' });
      return;
    }
    store.aiConversations = store.aiConversations.filter((c) => c.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  // Past papers custom server records & PDF upload/download
  app.get('/api/papers', (_req, res) => {
    const store = readStore();
    res.json({ papers: store.customPapers.filter((p) => isPublicStatus(p.contentStatus)) });
  });

  app.post('/api/papers/upload', rateLimitUpload, (req, res) => {
    const store = readStore();
    const extracted = extractAuthToken(req);
    const payload = extracted ? verifyToken(extracted.token) : null;
    const isAdmin = payload?.role === 'admin';

    if (!store.adminSettings.allowStudentUploads && !isAdmin) {
      res.status(403).json({ error: 'Student past-paper uploads are currently disabled by the administrator.' });
      return;
    }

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
      pdfBase64,
      storedFileName: chunkedStoredName,
      url,
      language,
      solutionStatus,
      isRepeated,
    } = req.body || {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Paper title is required.' });
      return;
    }

    const cleanTargetId =
      typeof targetPaperId === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(targetPaperId.trim())
        ? targetPaperId.trim()
        : '';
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
      const cleaned = pdfBase64.replace(/^data:application\/pdf;base64,/, '');
      const buffer = Buffer.from(cleaned, 'base64');
      if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({ error: 'Invalid file format. Only authentic PDF files are supported.' });
        return;
      }
      if (buffer.length > 10 * 1024 * 1024) {
        res.status(400).json({ error: 'Use chunked upload for past paper PDFs larger than 10 MB.' });
        return;
      }
      const baseClean = path
        .basename(String(fileName || 'paper.pdf'))
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 80);
      const safeOriginal = baseClean.toLowerCase().endsWith('.pdf') ? baseClean : `${baseClean || 'paper'}.pdf`;
      storedFileName = `${id}-${safeOriginal}`;
      const targetPath = path.resolve(UPLOAD_DIR, storedFileName);
      if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid file name.' });
        return;
      }
      fs.writeFileSync(targetPath, buffer);
      fileSizeBytes = buffer.length;
    } else if (typeof url === 'string' && url.trim()) {
      try {
        const parsed = new URL(url.trim());
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          res.status(400).json({ error: 'External URL must use http or https.' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'Invalid external URL format.' });
        return;
      }
    }

    const safeVerificationStatus = isAdmin
      ? typeof verificationStatus === 'string' && verificationStatus.trim()
        ? verificationStatus.trim()
        : 'practice-paper'
      : verificationStatus === 'independent-archive'
      ? 'independent-archive'
      : 'practice-paper';

    const record: StoredPaperRecord = {
      id,
      title: title.trim().slice(0, 160),
      subject: typeof subject === 'string' && subject.trim() ? subject.trim().slice(0, 40) : existingRecord?.subject || 'biology',
      classLevel: classLevel === '10' ? '10' : '9',
      board: typeof board === 'string' && board.trim() ? board.trim().slice(0, 80) : existingRecord?.board || 'BISE Hyderabad',
      year: Number(year) || existingRecord?.year || 2024,
      examType: typeof examType === 'string' && examType.trim() ? examType.trim().slice(0, 60) : existingRecord?.examType || 'Practice Paper',
      verificationStatus: safeVerificationStatus,
      sourceLabel: storedFileName
        ? isAdmin
          ? 'Educator / Admin Uploaded PDF'
          : 'Student / Educator Uploaded PDF'
        : 'Added External Link',
      description:
        typeof description === 'string' && description.trim()
          ? description.trim().slice(0, 600)
          : existingRecord?.description || '',
      url: storedFileName
        ? `/api/papers/file/${encodeURIComponent(storedFileName)}`
        : typeof url === 'string' && url.trim()
        ? url.trim()
        : existingRecord?.url,
      fileName: storedFileName || existingRecord?.fileName,
      fileSizeBytes: fileSizeBytes ?? existingRecord?.fileSizeBytes,
      language: language === 'Urdu' || language === 'Sindhi' ? language : 'English',
      solutionStatus:
        solutionStatus === 'Solved' || solutionStatus === 'Marking Scheme' ? solutionStatus : 'Unsolved',
      isRepeated: Boolean(isRepeated),
      contentStatus: 'published',
      tags: [String(board || 'Sindh Board'), `Class ${classLevel === '10' ? '10' : '9'}`],
      createdAt: existingRecord?.createdAt || new Date().toISOString(),
    };

    store.customPapers = [record, ...store.customPapers.filter((p) => p.id !== id)];
    writeStore(store);
    res.status(201).json({ paper: record });
  });

  function streamPdfWithRanges(baseDir: string, rawFilename: string, res: Response, req: Request, notFoundMsg: string) {
    const safeName = path.basename(rawFilename);
    if (!safeName || safeName.startsWith('.')) {
      res.status(404).json({ error: notFoundMsg });
      return;
    }
    const resolved = path.resolve(baseDir, safeName);
    if (!resolved.startsWith(baseDir + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: notFoundMsg });
      return;
    }
    const stat = fs.statSync(resolved);
    const total = stat.size;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeName.replace(/"/g, '')}"`);
    res.setHeader('Accept-Ranges', 'bytes');

    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
      const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
      const start = startStr ? Math.max(0, parseInt(startStr, 10)) : 0;
      const end = endStr ? Math.min(total - 1, parseInt(endStr, 10)) : Math.min(total - 1, start + 2 * 1024 * 1024 - 1);
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(end - start + 1));
      fs.createReadStream(resolved, { start, end }).pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(total));
    fs.createReadStream(resolved).pipe(res);
  }

  app.get('/api/papers/file/:filename', (req, res) => {
    streamPdfWithRanges(UPLOAD_DIR, req.params.filename, res, req, 'PDF file not found.');
  });

  app.get('/api/textbooks/file/:filename', (req, res) => {
    streamPdfWithRanges(TEXTBOOK_DIR, req.params.filename, res, req, 'Textbook PDF not found.');
  });

  // Shared chunked PDF upload handlers (supports textbooks & past papers > 200 MB up to 500 MB)
  function handleChunkUploadInit(req: Request, res: Response) {
    cleanupStaleChunkSessions();
    const store = readStore();
    const extracted = extractAuthToken(req);
    const payload = extracted ? verifyToken(extracted.token) : null;
    const isAdmin = payload?.role === 'admin';

    if (!store.adminSettings.allowStudentUploads && !isAdmin) {
      res.status(403).json({ error: 'PDF uploads are currently disabled by the administrator.' });
      return;
    }

    const { fileName, totalSize, totalChunks, target } = req.body || {};
    const uploadTarget: 'textbook' | 'paper' = target === 'paper' ? 'paper' : 'textbook';
    const tmpDir = uploadTarget === 'paper' ? PAPERS_TMP_DIR : TEXTBOOK_TMP_DIR;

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
    const expectedChunks = Math.ceil(sizeNum / MAX_UPLOAD_CHUNK_BYTES);
    if (!Number.isInteger(chunksNum) || chunksNum !== expectedChunks || chunksNum < 1 || chunksNum > 250) {
      res.status(400).json({ error: 'Invalid upload chunk count for the selected file size.' });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const activeUploadsForIp = Array.from(chunkUploadSessions.values()).filter((session) => session.clientIp === clientIp).length;
    if (activeUploadsForIp >= 3) {
      res.status(429).json({ error: 'You already have 3 active PDF uploads. Finish or cancel one before starting another.' });
      return;
    }

    const baseClean = path
      .basename(String(fileName || (uploadTarget === 'paper' ? 'past-paper.pdf' : 'textbook.pdf')))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 80);
    const safeOriginal = baseClean.toLowerCase().endsWith('.pdf')
      ? baseClean
      : `${baseClean || (uploadTarget === 'paper' ? 'past-paper' : 'textbook')}.pdf`;
    // The upload ID is a temporary bearer capability for chunk/finalize requests.
    // Keep the full UUID entropy; a short prefix is unnecessarily guessable.
    const uploadId = `up-${crypto.randomUUID().replace(/-/g, '')}`;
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
      clientIp,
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
    if (!Buffer.isBuffer(chunkBuf) || chunkBuf.length === 0 || chunkBuf.length > MAX_UPLOAD_CHUNK_BYTES) {
      res.status(400).json({ error: 'Upload chunks must be between 1 byte and 4 MB.' });
      return;
    }
    const expectedChunkBytes = Math.min(MAX_UPLOAD_CHUNK_BYTES, session.totalSize - session.receivedBytes);
    if (chunkBuf.length !== expectedChunkBytes) {
      res.status(400).json({ error: 'Upload chunk size does not match the expected file size.' });
      return;
    }
    if (chunkIndex === 0 && (chunkBuf.length < 5 || chunkBuf.subarray(0, 5).toString('ascii') !== '%PDF-')) {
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
    if (session.receivedBytes !== session.totalSize || fs.statSync(session.tempPath).size !== session.totalSize) {
      try {
        if (fs.existsSync(session.tempPath)) fs.unlinkSync(session.tempPath);
      } catch {
        // ignore cleanup errors
      }
      chunkUploadSessions.delete(session.id);
      res.status(400).json({ error: 'Uploaded file size does not match the declared size. Please restart the upload.' });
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
  app.post('/api/uploads/init', rateLimitUpload, handleChunkUploadInit);
  app.post('/api/uploads/chunk', rawChunkParser, handleChunkUploadPart);
  app.post('/api/uploads/complete', rateLimitUpload, handleChunkUploadComplete);
  app.delete('/api/uploads/cancel/:uploadId', rateLimitUpload, handleChunkUploadCancel);

  app.post('/api/textbooks/upload-init', rateLimitUpload, handleChunkUploadInit);
  app.post('/api/textbooks/upload-chunk', rawChunkParser, handleChunkUploadPart);
  app.post('/api/textbooks/upload-complete', rateLimitUpload, handleChunkUploadComplete);
  app.delete('/api/textbooks/upload-cancel/:uploadId', rateLimitUpload, handleChunkUploadCancel);

  // Single-request binary PDF upload endpoint (kept for smaller direct PDF uploads up to 50 MB)
  app.post(
    '/api/textbooks/upload-file',
    rateLimitUpload,
    express.raw({ type: 'application/pdf', limit: '50mb' }),
    (req, res) => {
      const store = readStore();
      const extracted = extractAuthToken(req);
      const payload = extracted ? verifyToken(extracted.token) : null;
      const isAdmin = payload?.role === 'admin';

      if (!store.adminSettings.allowStudentUploads && !isAdmin) {
        res.status(403).json({ error: 'Textbook PDF uploads are currently disabled by the administrator.' });
        return;
      }

      const buffer = req.body;
      if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
        res.status(400).json({ error: 'Please select a valid PDF file.' });
        return;
      }
      if (buffer.length > 50 * 1024 * 1024) {
        res.status(413).json({ error: 'Use chunked upload for textbook PDFs larger than 50 MB.' });
        return;
      }
      if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({ error: 'Invalid file format. Only authentic PDF files are supported.' });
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
      }
      const baseClean = path
        .basename(rawHeaderName)
        .replace(/[^a-zA-Z0-9._-]/g, '_')
        .slice(0, 80);
      const safeOriginal = baseClean.toLowerCase().endsWith('.pdf') ? baseClean : `${baseClean || 'textbook'}.pdf`;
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

  // Error handler for oversized binary textbook uploads
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (
      (req.path === '/api/textbooks/upload-file' ||
        req.path === '/api/textbooks/upload-chunk' ||
        req.path === '/api/uploads/chunk') &&
      typeof err === 'object' &&
      err !== null &&
      (err as { type?: string }).type === 'entity.too.large'
    ) {
      res.status(413).json({ error: 'Upload payload exceeded limit.' });
      return;
    }
    next(err);
  });

  // Create or attach PDF to Book Library record
  app.post('/api/textbooks', rateLimitUpload, (req, res) => {
    const store = readStore();
    const extracted = extractAuthToken(req);
    const payload = extracted ? verifyToken(extracted.token) : null;
    const isAdmin = payload?.role === 'admin';

    if (!store.adminSettings.allowStudentUploads && !isAdmin) {
      res.status(403).json({ error: 'Book Library uploads are currently disabled by the administrator.' });
      return;
    }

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

    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Book title is required.' });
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

    const cleanTargetId =
      typeof targetBookId === 'string' && /^[a-zA-Z0-9_-]{3,80}$/.test(targetBookId.trim())
        ? targetBookId.trim()
        : '';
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
      title: title.trim().slice(0, 160),
      titleUr: typeof titleUr === 'string' && titleUr.trim() ? titleUr.trim().slice(0, 160) : title.trim().slice(0, 160),
      subject: typeof subject === 'string' && subject.trim() ? subject.trim().slice(0, 40) : 'biology',
      classLevel: classLevel === '10' ? '10' : '9',
      board: 'Sindh Textbook Board',
      edition: typeof edition === 'string' && edition.trim() ? edition.trim().slice(0, 100) : 'Uploaded PDF Book',
      language: language === 'Urdu' || language === 'Sindhi' ? language : 'English',
      description:
        typeof description === 'string' && description.trim()
          ? description.trim().slice(0, 800)
          : 'PDF textbook uploaded directly to the EduBridge Book Library.',
      pdfUrl: `/api/textbooks/file/${encodeURIComponent(safeStoredName)}`,
      fileName: safeStoredName,
      fileSizeBytes,
      chaptersList: Array.isArray(chaptersList) ? chaptersList.map(String).map((x) => x.trim()).filter(Boolean).slice(0, 40) : [],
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

  // Public dynamic content managed by Admin (only verified/published items exposed publicly)
  app.get('/api/content', (_req, res) => {
    const store = readStore();
    res.json({
      adminMcqs: store.adminMcqs.filter((m) => isPublicStatus(m.contentStatus)),
      dailyChallengeOverrides: store.dailyChallengeOverrides,
      gamificationConfig: store.gamificationConfig,
      chapterResources: store.chapterResources,
      diagramNotes: store.diagramNotes,
      customSubjects: store.subjects.filter((s) => isPublicStatus(s.contentStatus)),
      customChapters: store.chapters.filter((c) => isPublicStatus(c.contentStatus)),
      textbooks: store.textbooks.filter((tb) => isPublicStatus(tb.contentStatus)),
      adminNotes: store.adminNotes.filter((n) => isPublicStatus(n.contentStatus)),
      shortLongQuestions: store.shortLongQuestions.filter((q) => isPublicStatus(q.contentStatus)),
      adminDiagrams: store.adminDiagrams.filter((d) => isPublicStatus(d.contentStatus)),
    });
  });

  // Admin routes
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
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

  app.patch('/api/admin/papers/:id/verify', requireAdmin, (req, res) => {
    const { verificationStatus, contentStatus } = req.body || {};
    const store = readStore();
    const idx = store.customPapers.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Paper not found.' });
      return;
    }
    if (typeof verificationStatus === 'string' && verificationStatus.trim()) {
      store.customPapers[idx].verificationStatus = verificationStatus.trim();
    }
    if (contentStatus) {
      store.customPapers[idx].contentStatus = normalizeStatus(contentStatus, 'published');
    }
    writeStore(store);
    res.json({ paper: store.customPapers[idx] });
  });

  app.delete('/api/admin/papers/:id', requireAdmin, (req, res) => {
    const store = readStore();
    const target = store.customPapers.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Paper not found.' });
      return;
    }
    if (target.fileName) {
      const resolved = path.resolve(UPLOAD_DIR, path.basename(target.fileName));
      if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    }
    store.customPapers = store.customPapers.filter((p) => p.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  // Admin Subjects CRUD
  app.post('/api/admin/subjects', requireAdmin, (req, res) => {
    const { name, nameUr, code, accent, classLevels, category, electiveGroup, contentStatus } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Subject name is required.' });
      return;
    }
    const cleanId =
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || `subj-${crypto.randomUUID().slice(0, 6)}`;
    const record = {
      id: cleanId,
      name: name.trim().slice(0, 80),
      nameUr: typeof nameUr === 'string' && nameUr.trim() ? nameUr.trim().slice(0, 80) : name.trim(),
      code: typeof code === 'string' && code.trim() ? code.trim().toUpperCase().slice(0, 6) : cleanId.slice(0, 3).toUpperCase(),
      accent: typeof accent === 'string' ? accent : '#28C7F7',
      classLevels: Array.isArray(classLevels) && classLevels.length > 0 ? classLevels : ['9', '10'],
      category: category === 'science' || category === 'compulsory' ? category : 'math-lang',
      ...(typeof electiveGroup === 'string' && electiveGroup.trim() ? { electiveGroup: electiveGroup.trim() } : {}),
      isCustom: true,
      contentStatus: normalizeStatus(contentStatus, 'published'),
      createdAt: new Date().toISOString(),
    };
    const store = readStore();
    store.subjects = [record, ...store.subjects.filter((s) => s.id !== record.id)];
    writeStore(store);
    res.status(201).json({ subject: record });
  });

  app.delete('/api/admin/subjects/:id', requireAdmin, (req, res) => {
    const store = readStore();
    store.subjects = store.subjects.filter((s) => s.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  // Admin Chapters CRUD
  app.post('/api/admin/chapters', requireAdmin, (req, res) => {
    const { number, classLevel, subject, title, titleUr, summary, keyObjectives, estimatedMinutes, diagramId, contentStatus } =
      req.body || {};
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Chapter title is required.' });
      return;
    }
    const record = {
      id: `ch-${crypto.randomUUID().slice(0, 8)}`,
      number: Math.max(1, Number(number) || 1),
      classLevel: classLevel === '10' ? '10' : '9',
      subject: typeof subject === 'string' ? subject.slice(0, 40) : 'biology',
      title: title.trim().slice(0, 140),
      titleUr: typeof titleUr === 'string' && titleUr.trim() ? titleUr.trim().slice(0, 140) : title.trim(),
      summary: typeof summary === 'string' ? summary.trim().slice(0, 500) : '',
      keyObjectives: Array.isArray(keyObjectives) ? keyObjectives.map(String).filter(Boolean).slice(0, 8) : [],
      estimatedMinutes: Math.max(10, Math.min(240, Number(estimatedMinutes) || 45)),
      ...(typeof diagramId === 'string' && diagramId.trim() ? { diagramId: diagramId.trim() } : {}),
      contentStatus: normalizeStatus(contentStatus, 'published'),
      isCustom: true,
      createdAt: new Date().toISOString(),
    };
    const store = readStore();
    store.chapters.unshift(record);
    writeStore(store);
    res.status(201).json({ chapter: record });
  });

  app.patch('/api/admin/chapters/:id/status', requireAdmin, (req, res) => {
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

  app.delete('/api/admin/chapters/:id', requireAdmin, (req, res) => {
    const store = readStore();
    store.chapters = store.chapters.filter((c) => c.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  // Admin Textbooks CRUD (+ 50 MB binary upload or optional URL/base64)
  app.post('/api/admin/textbooks', requireAdmin, (req, res) => {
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
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Textbook title is required.' });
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
      const cleaned = pdfBase64.replace(/^data:application\/pdf;base64,/, '');
      const buffer = Buffer.from(cleaned, 'base64');
      if (buffer.length > 12 * 1024 * 1024) {
        res.status(400).json({ error: 'Use binary upload for textbook PDFs larger than 12 MB.' });
        return;
      }
      if (buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        res.status(400).json({ error: 'Invalid PDF file.' });
        return;
      }
      const safeOriginal = String(fileName || 'textbook.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
      storedFileName = `${id}-${safeOriginal}`;
      const targetPath = path.resolve(TEXTBOOK_DIR, storedFileName);
      if (!targetPath.startsWith(TEXTBOOK_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid textbook file name.' });
        return;
      }
      fs.writeFileSync(targetPath, buffer);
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
      title: title.trim().slice(0, 160),
      titleUr: typeof titleUr === 'string' && titleUr.trim() ? titleUr.trim().slice(0, 160) : title.trim(),
      subject: typeof subject === 'string' ? subject.slice(0, 40) : 'biology',
      classLevel: classLevel === '10' ? '10' : '9',
      board: 'Sindh Textbook Board',
      edition: typeof edition === 'string' && edition.trim() ? edition.trim() : 'STBB Official Syllabus',
      language: language === 'Urdu' || language === 'Sindhi' ? language : 'English',
      description: typeof description === 'string' ? description.trim().slice(0, 800) : '',
      ...(finalPdfUrl ? { pdfUrl: finalPdfUrl } : {}),
      ...(storedFileName ? { fileName: storedFileName } : {}),
      ...(fileSizeBytes ? { fileSizeBytes } : {}),
      chaptersList: Array.isArray(chaptersList) ? chaptersList.map(String).filter(Boolean) : [],
      definitions: [],
      exercisesCount: Math.max(0, Number(exercisesCount) || 0),
      availability: finalPdfUrl ? 'uploaded-pdf' : 'chapter-guide',
      contentStatus: normalizeStatus(contentStatus, 'published'),
      updatedAt: new Date().toISOString(),
    };
    const store = readStore();
    store.textbooks.unshift(record);
    writeStore(store);
    res.status(201).json({ textbook: record });
  });

  app.patch('/api/admin/textbooks/:id/status', requireAdmin, (req, res) => {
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

  app.delete('/api/admin/textbooks/:id', requireAdmin, (req, res) => {
    const store = readStore();
    const target = store.textbooks.find((tb) => tb.id === req.params.id);
    if (target && typeof target.fileName === 'string') {
      const resolved = path.resolve(TEXTBOOK_DIR, path.basename(target.fileName));
      if (resolved.startsWith(TEXTBOOK_DIR + path.sep) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    }
    store.textbooks = store.textbooks.filter((tb) => tb.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  // Admin 12-Part Structured Notes CRUD
  app.post('/api/admin/notes', requireAdmin, (req, res) => {
    const b = req.body || {};
    if (typeof b.title !== 'string' || !b.title.trim()) {
      res.status(400).json({ error: 'Structured note title is required.' });
      return;
    }
    const record = {
      id: `anote-${crypto.randomUUID().slice(0, 8)}`,
      title: b.title.trim().slice(0, 160),
      classLevel: b.classLevel === '10' ? '10' : '9',
      subject: typeof b.subject === 'string' ? b.subject.slice(0, 40) : 'biology',
      chapterId: typeof b.chapterId === 'string' ? b.chapterId.slice(0, 60) : 'custom-chapter',
      chapter: typeof b.chapter === 'string' ? b.chapter.slice(0, 120) : 'Chapter 1',
      language: b.language === 'Urdu' || b.language === 'Sindhi' ? b.language : 'English',
      overview: String(b.overview || '').slice(0, 1500),
      keyConcepts: Array.isArray(b.keyConcepts) ? b.keyConcepts.map(String).filter(Boolean) : [],
      definitions: Array.isArray(b.definitions) ? b.definitions : [],
      explanations: String(b.explanations || '').slice(0, 6000),
      formulas: Array.isArray(b.formulas) ? b.formulas.map(String).filter(Boolean) : [],
      solvedExamples: String(b.solvedExamples || '').slice(0, 3000),
      shortQuestions: Array.isArray(b.shortQuestions) ? b.shortQuestions : [],
      longQuestions: Array.isArray(b.longQuestions) ? b.longQuestions : [],
      mcqsSummary: Array.isArray(b.mcqsSummary) ? b.mcqsSummary.map(String).filter(Boolean) : [],
      diagramsToPractice: Array.isArray(b.diagramsToPractice) ? b.diagramsToPractice.map(String).filter(Boolean) : [],
      commonMistakes: Array.isArray(b.commonMistakes) ? b.commonMistakes.map(String).filter(Boolean) : [],
      quickRevisionSheet: String(b.quickRevisionSheet || '').slice(0, 2000),
      contentStatus: normalizeStatus(b.contentStatus, 'published'),
      updatedAt: new Date().toISOString(),
    };
    const store = readStore();
    store.adminNotes.unshift(record);
    writeStore(store);
    res.status(201).json({ note: record });
  });

  app.patch('/api/admin/notes/:id/status', requireAdmin, (req, res) => {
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

  app.delete('/api/admin/notes/:id', requireAdmin, (req, res) => {
    const store = readStore();
    store.adminNotes = store.adminNotes.filter((n) => n.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  // Admin Short & Long Questions CRUD
  app.post('/api/admin/short-long', requireAdmin, (req, res) => {
    const b = req.body || {};
    if (typeof b.question !== 'string' || !b.question.trim() || typeof b.answer !== 'string' || !b.answer.trim()) {
      res.status(400).json({ error: 'Question and model answer are required.' });
      return;
    }
    const record = {
      id: `admin-qa-${crypto.randomUUID().slice(0, 8)}`,
      classLevel: b.classLevel === '10' ? '10' : '9',
      subject: typeof b.subject === 'string' ? b.subject.slice(0, 40) : 'biology',
      chapterId: typeof b.chapterId === 'string' && b.chapterId.trim() ? b.chapterId.trim() : 'custom-chapter',
      chapterTitle: typeof b.chapterTitle === 'string' && b.chapterTitle.trim() ? b.chapterTitle.trim() : 'Chapter Q&A',
      type: b.type === 'long' ? 'long' : 'short',
      question: b.question.trim().slice(0, 800),
      answer: b.answer.trim().slice(0, 5000),
      keyPoints: Array.isArray(b.keyPoints) ? b.keyPoints.map(String).filter(Boolean) : [],
      marks: Math.max(1, Math.min(20, Number(b.marks) || (b.type === 'long' ? 8 : 3))),
      ...(typeof b.boardStyleTip === 'string' && b.boardStyleTip.trim() ? { boardStyleTip: b.boardStyleTip.trim() } : {}),
      language: b.language === 'Urdu' || b.language === 'Sindhi' ? b.language : 'English',
      contentStatus: normalizeStatus(b.contentStatus, 'published'),
    };
    const store = readStore();
    store.shortLongQuestions.unshift(record);
    writeStore(store);
    res.status(201).json({ item: record });
  });

  app.patch('/api/admin/short-long/:id/status', requireAdmin, (req, res) => {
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

  app.delete('/api/admin/short-long/:id', requireAdmin, (req, res) => {
    const store = readStore();
    store.shortLongQuestions = store.shortLongQuestions.filter((q) => q.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  app.post('/api/admin/mcqs', requireAdmin, (req, res) => {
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
    if (
      typeof question !== 'string' ||
      !question.trim() ||
      !Array.isArray(options) ||
      options.length !== 4 ||
      options.some((o) => typeof o !== 'string' || !o.trim())
    ) {
      res.status(400).json({ error: 'Question text and 4 non-empty options are required.' });
      return;
    }
    const record: StoredMcqRecord = {
      id: `admin-mcq-${crypto.randomUUID().slice(0, 8)}`,
      classLevel: classLevel === '10' ? '10' : '9',
      subject: typeof subject === 'string' ? subject.slice(0, 32) : 'biology',
      chapterId: typeof chapterId === 'string' && chapterId.trim() ? chapterId.trim() : 'custom-chapter',
      chapterTitle: typeof chapterTitle === 'string' && chapterTitle.trim() ? chapterTitle.trim() : 'Admin Practice Question',
      topic: typeof topic === 'string' && topic.trim() ? topic.trim() : 'Core Syllabus',
      difficulty: difficulty === 'easy' || difficulty === 'hard' ? difficulty : 'medium',
      question: question.trim().slice(0, 600),
      options: [options[0].trim(), options[1].trim(), options[2].trim(), options[3].trim()],
      correctIndex: Math.min(3, Math.max(0, Number(correctIndex) || 0)),
      explanation: typeof explanation === 'string' ? explanation.trim().slice(0, 600) : '',
      ...(typeof diagramId === 'string' && diagramId.trim() ? { diagramId: diagramId.trim() } : {}),
      contentStatus: normalizeStatus(contentStatus, 'published'),
    };
    const store = readStore();
    store.adminMcqs.unshift(record);
    writeStore(store);
    res.status(201).json({ mcq: record });
  });

  app.patch('/api/admin/mcqs/:id/status', requireAdmin, (req, res) => {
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

  app.delete('/api/admin/mcqs/:id', requireAdmin, (req, res) => {
    const store = readStore();
    store.adminMcqs = store.adminMcqs.filter((m) => m.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  // Admin Diagrams CRUD
  app.post('/api/admin/diagrams', requireAdmin, (req, res) => {
    const b = req.body || {};
    if (typeof b.title !== 'string' || !b.title.trim()) {
      res.status(400).json({ error: 'Diagram title is required.' });
      return;
    }
    const record = {
      id: `adm-diag-${crypto.randomUUID().slice(0, 8)}`,
      title: b.title.trim().slice(0, 120),
      titleUr: typeof b.titleUr === 'string' && b.titleUr.trim() ? b.titleUr.trim() : b.title.trim(),
      subject: typeof b.subject === 'string' ? b.subject : 'biology',
      classLevel: b.classLevel === '10' ? '10' : '9',
      chapterTitle: typeof b.chapterTitle === 'string' && b.chapterTitle.trim() ? b.chapterTitle.trim() : 'Curriculum Visual',
      summary: typeof b.summary === 'string' ? b.summary.trim() : '',
      keyTakeaways: Array.isArray(b.keyTakeaways) ? b.keyTakeaways.map(String).filter(Boolean) : [],
      viewBox: '0 0 760 520',
      renderType: typeof b.renderType === 'string' ? b.renderType : 'plant-cell',
      annotations: Array.isArray(b.annotations) ? b.annotations : [],
      contentStatus: normalizeStatus(b.contentStatus, 'published'),
    };
    const store = readStore();
    store.adminDiagrams.unshift(record);
    writeStore(store);
    res.status(201).json({ diagram: record });
  });

  app.delete('/api/admin/diagrams/:id', requireAdmin, (req, res) => {
    const store = readStore();
    store.adminDiagrams = store.adminDiagrams.filter((d) => d.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  app.delete('/api/admin/system-errors', requireAdmin, (_req, res) => {
    const store = readStore();
    store.systemErrors = [];
    writeStore(store);
    res.json({ ok: true });
  });

  app.put('/api/admin/daily-challenge', requireAdmin, (req, res) => {
    const { date, title, questionIds } = req.body || {};
    const targetDate = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
    const ids = Array.isArray(questionIds) ? questionIds.map(String).filter(Boolean).slice(0, 10) : [];
    const store = readStore();
    if (ids.length === 0) {
      delete store.dailyChallengeOverrides[targetDate];
    } else {
      store.dailyChallengeOverrides[targetDate] = {
        date: targetDate,
        title: typeof title === 'string' ? title.trim().slice(0, 120) : 'Featured Daily Challenge',
        questionIds: ids,
      };
    }
    writeStore(store);
    res.json({ dailyChallengeOverrides: store.dailyChallengeOverrides });
  });

  app.put('/api/admin/gamification', requireAdmin, (req, res) => {
    const { xpPerChapter, xpPerQuizCorrect, xpPerDailyCorrect, weeklyXpGoalDefault, achievementRules } = req.body || {};
    const store = readStore();
    store.gamificationConfig = {
      xpPerChapter: Math.min(200, Math.max(5, Number(xpPerChapter) || store.gamificationConfig.xpPerChapter)),
      xpPerQuizCorrect: Math.min(100, Math.max(1, Number(xpPerQuizCorrect) || store.gamificationConfig.xpPerQuizCorrect)),
      xpPerDailyCorrect: Math.min(100, Math.max(1, Number(xpPerDailyCorrect) || store.gamificationConfig.xpPerDailyCorrect)),
      weeklyXpGoalDefault: Math.min(2000, Math.max(50, Number(weeklyXpGoalDefault) || store.gamificationConfig.weeklyXpGoalDefault)),
      achievementRules: Array.isArray(achievementRules) ? achievementRules : store.gamificationConfig.achievementRules,
    };
    writeStore(store);
    res.json({ gamificationConfig: store.gamificationConfig });
  });

  app.post('/api/admin/chapter-resources', requireAdmin, (req, res) => {
    const { chapterId, title, description, url } = req.body || {};
    if (typeof chapterId !== 'string' || !chapterId.trim() || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Chapter ID and resource title are required.' });
      return;
    }
    if (typeof url === 'string' && url.trim()) {
      try {
        const parsed = new URL(url.trim());
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          res.status(400).json({ error: 'Resource URL must use http or https.' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'Invalid resource URL format.' });
        return;
      }
    }
    const record: StoredChapterResource = {
      id: `cres-${crypto.randomUUID().slice(0, 8)}`,
      chapterId: chapterId.trim(),
      title: title.trim().slice(0, 140),
      description: typeof description === 'string' ? description.trim().slice(0, 500) : '',
      ...(typeof url === 'string' && url.trim() ? { url: url.trim() } : {}),
      createdAt: new Date().toISOString(),
    };
    const store = readStore();
    store.chapterResources.unshift(record);
    writeStore(store);
    res.status(201).json({ resource: record });
  });

  app.delete('/api/admin/chapter-resources/:id', requireAdmin, (req, res) => {
    const store = readStore();
    store.chapterResources = store.chapterResources.filter((r) => r.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  app.post('/api/admin/diagram-notes', requireAdmin, (req, res) => {
    const { diagramId, title, content } = req.body || {};
    if (typeof diagramId !== 'string' || !diagramId.trim() || typeof title !== 'string' || !title.trim() || typeof content !== 'string' || !content.trim()) {
      res.status(400).json({ error: 'Diagram ID, title, and study note content are required.' });
      return;
    }
    const record: StoredDiagramNote = {
      id: `dnote-${crypto.randomUUID().slice(0, 8)}`,
      diagramId: diagramId.trim(),
      title: title.trim().slice(0, 120),
      content: content.trim().slice(0, 800),
      createdAt: new Date().toISOString(),
    };
    const store = readStore();
    store.diagramNotes.unshift(record);
    writeStore(store);
    res.status(201).json({ note: record });
  });

  app.delete('/api/admin/diagram-notes/:id', requireAdmin, (req, res) => {
    const store = readStore();
    store.diagramNotes = store.diagramNotes.filter((n) => n.id !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  app.put('/api/admin/settings', requireAdmin, (req, res) => {
    const { platformAnnouncement, allowStudentUploads, maintenanceNotice } = req.body || {};
    const store = readStore();
    store.adminSettings = {
      ...store.adminSettings,
      platformAnnouncement: typeof platformAnnouncement === 'string' ? platformAnnouncement.slice(0, 300) : store.adminSettings.platformAnnouncement,
      allowStudentUploads: typeof allowStudentUploads === 'boolean' ? allowStudentUploads : store.adminSettings.allowStudentUploads,
      maintenanceNotice: typeof maintenanceNotice === 'string' ? maintenanceNotice.slice(0, 300) : store.adminSettings.maintenanceNotice,
      updatedAt: new Date().toISOString(),
    };
    writeStore(store);
    res.json({ adminSettings: store.adminSettings });
  });

  app.post('/api/contact', (req, res) => {
    const { name, email, message } = req.body || {};
    if (typeof name !== 'string' || typeof email !== 'string' || typeof message !== 'string' || !email.includes('@') || message.trim().length < 5) {
      res.status(400).json({ error: 'Please provide your name, valid email, and message.' });
      return;
    }
    const store = readStore();
    store.contactMessages.unshift({
      id: crypto.randomUUID(),
      name: name.trim().slice(0, 80),
      email: email.trim().slice(0, 120),
      message: message.trim().slice(0, 1200),
      createdAt: new Date().toISOString(),
    });
    writeStore(store);
    res.status(201).json({ ok: true });
  });

  // Real Gemini AI Tutor & Academic Endpoints
  app.post('/api/ai/tutor', rateLimitAi, async (req, res) => {
    const { prompt, classLevel, subject, style, language, history, contextNotes, imageBase64, imageMimeType, stream } =
      req.body || {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Please type a question or study request before sending.' });
      return;
    }
    if (prompt.length > 6000) {
      res.status(400).json({ error: 'Your question exceeds the 6,000-character limit. Please shorten it slightly.' });
      return;
    }

    let validImagePart: { inlineData: { mimeType: string; data: string } } | null = null;
    if (typeof imageBase64 === 'string' && imageBase64.trim().length > 0) {
      const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
      const mime = allowedMimes.includes(String(imageMimeType)) ? String(imageMimeType) : 'image/png';
      const cleaned = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
      if (cleaned.length > 5_600_000) {
        res.status(400).json({ error: 'Attached image must be 4 MB or smaller.' });
        return;
      }
      validImagePart = { inlineData: { mimeType: mime, data: cleaned } };
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini AI is not configured on the server. Set GEMINI_API_KEY in server secrets to enable live AI tutoring.',
      });
      return;
    }

    const subjectLabel = String(subject || 'general-knowledge');
    const levelLabel = classLevel === '10' ? 'Class 10 (Matric Part II)' : classLevel === 'general' ? 'General / Open Study' : 'Class 9 (Matric Part I)';
    const styleLabel = String(style || 'auto');
    const effectiveLang = styleLabel === 'urdu' ? 'ur' : styleLabel === 'roman-urdu' ? 'roman-ur' : language;
    const langInstruction =
      effectiveLang === 'ur'
        ? 'Respond primarily in clean, respectful academic Urdu script (اردو) with key English scientific/board terms in parentheses.'
        : effectiveLang === 'roman-ur'
        ? 'Respond in clear, natural Roman Urdu blended with accurate English scientific terminology.'
        : 'Match the user’s language automatically (English, Urdu script, Roman Urdu, or mixed Urdu-English). Keep Urdu script clean and properly punctuated.';

    const modeGuidance: Record<string, string> = {
      simple: 'Mode = Simple Explanation: Use plain language and everyday analogies. Keep it concise.',
      detailed: 'Mode = Detailed Explanation: Provide full conceptual depth, mechanisms, formulas, and examples.',
      'board-exam': 'Mode = Board Exam Answer (BISE Hyderabad / BSEK Karachi): Structure with Definition, Core Principle/Mechanism, Equations/Diagram points, and Key Takeaways.',
      short: 'Mode = Short Answer (Section B, 3–4 marks): Keep crisp, direct, bulleted or 4–6 sentences hitting exact marking keywords.',
      long: 'Mode = Long Answer (Section C, 6–10 marks): Provide sectioned headings, balanced equations or derivations, sub-points, and labeled diagram instructions.',
      mcq: 'Mode = MCQ Practice: Generate clean Sindh Board MCQs with options A–D and place a concise Answer Key + 1-line explanation at the end.',
      numerical: 'Mode = Step-by-Step Numerical / Derivation: Strictly format with 1. Given Data, 2. Required, 3. Formula / Equation of Motion, 4. Substitution, 5. Calculation, 6. Final Answer with exact SI units.',
      'step-by-step': 'Mode = Step-by-Step Numerical / Proof: Show logical sequential steps and derivations with exact SI units.',
      differences: 'Mode = Comparison / Differences Table: Present side-by-side differences in a clean 2-column (or 3-column with Basis) Markdown table with precise exam points and 1 example per side.',
      equations: 'Mode = Chemical Equations & Molar Mass: Balance chemical equations step-by-step showing atom counts on LHS/RHS, compute formula/molecular mass (a.m.u.), or solve mole / Avogadro (Nₐ = 6.02 × 10²³) problems cleanly.',
      definitions: 'Mode = Definitions & Fill-in-the-Blanks: Give exact 1–2 sentence textbook definitions, scientific names/SI units, or clean fill-in-the-blank practice items with a short Answer Key.',
      'exam-prep': 'Mode = Most Important Board Questions: Provide high-yield BISE/BSEK Section A (MCQs), Section B (Short Qs / Differences), and Section C (Long Qs / Numericals / Derivations) concisely with model answers.',
      urdu: 'Mode = Urdu Explanation: Write clear, accurate academic Urdu (اردو) with key English scientific terms retained in parentheses.',
      'roman-urdu': 'Mode = Roman Urdu Explanation: Explain clearly in everyday Roman Urdu with accurate English scientific terms.',
      auto: 'Mode = Smart Auto-Adapt: Detect whether the student asks for MCQs, short/long Qs, comparison table, equation balancing, numerical, derivation, definition, or general knowledge and format accordingly.',
    };

    const systemInstruction = [
      'You are the EduBridge Pakistan AI Study Assistant, a warm, knowledgeable human-like Pakistani tutor specializing in Sindh Textbook Board (STBB), BISE Hyderabad, and BSEK Karachi Class 9 and Class 10 curricula while also answering general educational, technology, programming, general science, Urdu, Sindhi, Pakistan Studies, Islamiat, and everyday knowledge questions.',
      `Active Student Selector Context: Level=${levelLabel}, Subject=${subjectLabel}, Requested Style=${styleLabel}.`,
      modeGuidance[styleLabel] || modeGuidance.auto,
      `Language Rule: ${langInstruction}`,
      'Human-Like Tone & Natural Readability Rules:',
      '- Write like a friendly, clear school teacher talking directly to a student—natural, clear, and easy to read.',
      '- NEVER output raw LaTeX/TeX code or computer-like markup such as $...$, $$...$$, \\(...\\), \\[...\\], \\text{...}, \\frac{...}{...}, \\rightarrow, \\times, or \\ce{...}.',
      '- Instead of LaTeX, write clean textbook Unicode directly: subscripts/superscripts like H₂O, NH₃, CO₂, H₂SO₄, C₆H₁₂O₆, 10²³, m/s², at², Na⁺, SO₄²⁻, arrows → and ⇌, math symbols ×, ÷, ±, ≈, √, Δ, ρ, π, θ, °C, and simple readable fractions like ½at² or Mass / Molar Mass.',
      '- Only use code blocks (```) when the student actually asks a Computer Science or programming question.',
      '- Start directly with the helpful educational answer—no robotic preambles, meta-commentary, or unnecessary filler.',
      '- Adapt dynamically: Markdown comparison tables (`| Term A | Term B |`) for differences; numbered Given/Required/Formula/Result steps for Physics/Chemistry numericals and Equations of Motion; clean atom-count steps for balancing equations; Answer Key for MCQs and fill-in-the-blanks.',
      '- Follow-ups ("make it shorter", "explain point 2 again", "give another example", "continue"): build directly on prior conversation turns.',
      '- Formatting: Use clean Markdown headings (##, ###), bold key terms, numbered/bulleted lists, and Markdown tables (`| ... | ... |`).',
      '- Integrity & Accuracy: Never invent official Sindh Textbook page numbers or fake past-paper years. When Saved Notes / Textbook Context is provided below, follow its exact Sindh Board definitions, formulas, and numerical conventions.',
      contextNotes
        ? `\n[STUDENT SAVED NOTES / TEXTBOOK CONTEXT — use when relevant]:\n${String(contextNotes).slice(0, 4200)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    // Build real alternating multi-turn contents array
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> }> = [];
    if (Array.isArray(history)) {
      for (const item of history.slice(-12)) {
        if (!item || typeof item !== 'object') continue;
        const txt = String((item as { content?: unknown }).content || '').trim();
        if (!txt) continue;
        const role: 'user' | 'model' = (item as { role?: unknown }).role === 'assistant' ? 'model' : 'user';
        if (contents.length === 0 && role === 'model') continue;
        if (contents.length > 0 && contents[contents.length - 1].role === role) {
          contents[contents.length - 1].parts.push({ text: `\n\n${txt.slice(0, 3000)}` });
        } else {
          contents.push({ role, parts: [{ text: txt.slice(0, 3000) }] });
        }
      }
    }
    // Ensure last history turn isn't also 'user' right before final user prompt
    if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
      contents.pop();
    }
    const finalParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    if (validImagePart) finalParts.push(validImagePart);
    finalParts.push({ text: prompt.trim() });
    contents.push({ role: 'user', parts: finalParts });

    // Record privacy-safe aggregate count
    try {
      const store = readStore();
      store.aiUsage.totalRequests += 1;
      store.aiUsage.lastRequestAt = new Date().toISOString();
      store.aiUsage.bySubject[subjectLabel] = (store.aiUsage.bySubject[subjectLabel] || 0) + 1;
      writeStore(store);
    } catch {
      // Non-fatal metric update
    }

    const runStreamWithModel = async (modelName: string) => {
      const responseStream = await ai.models.generateContentStream({
        model: modelName,
        contents,
        config: { systemInstruction },
      });

      let emitted = false;
      let headersPrepared = false;
      const ensureStreamHeaders = () => {
        if (headersPrepared || res.headersSent) return;
        headersPrepared = true;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        if (typeof res.flushHeaders === 'function') res.flushHeaders();
      };

      for await (const chunk of responseStream) {
        if (chunk.text) {
          ensureStreamHeaders();
          emitted = true;
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
        }
      }
      if (!emitted) {
        if (!res.headersSent) {
          throw new Error('Empty stream response from Gemini model.');
        }
        res.write(`data: ${JSON.stringify({ error: 'No response was returned by Gemini AI. Please retry.' })}\n\n`);
      }
      ensureStreamHeaders();
      res.write('data: [DONE]\n\n');
      res.end();
    };

    const runUnaryWithModel = async (modelName: string) => {
      const response = await ai.models.generateContent({
        model: modelName,
        contents,
        config: { systemInstruction },
      });
      if (!response.text) {
        res.status(502).json({ error: 'Gemini AI returned an empty response. Please try rephrasing or retry.' });
        return;
      }
      res.json({ text: response.text, source: 'gemini', model: modelName });
    };

    const isFallbackWorthyError = (err: unknown): boolean => {
      const msg = err instanceof Error ? err.message : String(err || '');
      return (
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('Too Many Requests') ||
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('overloaded') ||
        msg.includes('404') ||
        msg.includes('NOT_FOUND')
      );
    };

    const formatGeminiError = (err: unknown): { status: number; message: string } => {
      const rawMsg = err instanceof Error ? err.message : String(err || 'Gemini request failed.');
      const isRateLimit =
        rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('Too Many Requests');
      const isBusy = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand');
      const isAuthErr =
        rawMsg.includes('403') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('API_KEY_INVALID');
      const isDailyQuota =
        rawMsg.includes('PerDay') ||
        rawMsg.includes('per_day') ||
        rawMsg.includes('limit: 0') ||
        rawMsg.includes('billing');
      const retryMatch = rawMsg.match(/retry in\s+([\d.]+)s/i);
      const retrySecs = retryMatch ? Math.max(5, Math.ceil(Number(retryMatch[1]))) : 20;

      const status = isRateLimit ? 429 : isBusy ? 503 : isAuthErr ? 403 : 502;
      const message = isAuthErr
        ? 'Gemini API key permission or validation error. Please check your GEMINI_API_KEY in Settings > Secrets.'
        : isRateLimit
        ? isDailyQuota
          ? 'Your Gemini API free-tier daily quota has been exhausted. Please wait for daily reset or configure a billing-enabled API key in Settings > Secrets.'
          : `Gemini AI temporary rate limit reached. Please wait ~${retrySecs} seconds and click Retry.`
        : isBusy
        ? 'Gemini AI servers are temporarily busy due to high demand. Please click Retry in a few seconds.'
        : 'Unable to complete the AI request right now. Please wait a moment and click Retry.';
      return { status, message };
    };

    const preferredPrimary = Date.now() < primaryModelCooldownUntil ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';

    try {
      if (stream === true) {
        try {
          await runStreamWithModel(preferredPrimary);
        } catch (primaryErr: unknown) {
          if (preferredPrimary === 'gemini-4-hydrogen' && isFallbackWorthyError(primaryErr) && !res.headersSent) {
            primaryModelCooldownUntil = Date.now() + 120_000;
            console.warn('gemini-4-hydrogen unavailable/quota hit, falling back to gemini-3.5-flash-lite for 2m');
            await runStreamWithModel('gemini-3.5-flash-lite');
          } else {
            throw primaryErr;
          }
        }
        return;
      }

      try {
        await runUnaryWithModel(preferredPrimary);
      } catch (primaryErr: unknown) {
        if (preferredPrimary === 'gemini-4-hydrogen' && isFallbackWorthyError(primaryErr)) {
          primaryModelCooldownUntil = Date.now() + 120_000;
          console.warn('gemini-4-hydrogen unavailable/quota hit, falling back to gemini-3.5-flash-lite for 2m');
          await runUnaryWithModel('gemini-3.5-flash-lite');
        } else {
          throw primaryErr;
        }
      }
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Gemini request failed.';
      console.error('Gemini tutor error:', rawMsg);
      logSystemError('/api/ai/tutor', rawMsg, 'warn');
      const { status, message: friendlyMsg } = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(status).json({ error: friendlyMsg });
      } else {
        res.write(`data: ${JSON.stringify({ error: friendlyMsg })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/ai/evaluate-written', rateLimitAi, async (req, res) => {
    const { question, modelAnswer, studentAnswer, marks, classLevel, subject, language } = req.body || {};
    if (typeof question !== 'string' || typeof studentAnswer !== 'string' || studentAnswer.trim().length < 5) {
      res.status(400).json({ error: 'Please write at least a brief answer before requesting AI rubric review.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini AI is not configured on the server.' });
      return;
    }
    const totalMarks = Math.max(1, Math.min(20, Number(marks) || 4));
    try {
      const response = await generateWithFallback(ai, {
        contents: [
          `Evaluate this Class ${classLevel === '10' ? '10' : '9'} ${String(subject || '')} written answer according to Sindh Board (BISE/BSEK) marking criteria (Total Marks: ${totalMarks}).`,
          `Question: ${question.slice(0, 800)}`,
          modelAnswer ? `Reference Model Answer:\n${String(modelAnswer).slice(0, 2000)}` : '',
          `Student Answer:\n${studentAnswer.slice(0, 2500)}`,
          `Provide: 1) Estimated Marks out of ${totalMarks}, 2) Key Points Covered, 3) Missing Points for Full Marks, 4) One Improvement Tip.`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        config: {
          systemInstruction:
            language === 'ur'
              ? 'Give encouraging, constructive Sindh Board exam feedback in clear Urdu script using plain Unicode symbols (no raw LaTeX $...$ or backslash commands).'
              : 'Give encouraging, constructive Sindh Board exam rubric feedback in natural, plain human English using readable Unicode symbols (no raw LaTeX $...$ or backslash commands).',
        },
      });
      res.json({ feedback: response.text || '' });
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Written evaluation failed.';
      logSystemError('/api/ai/evaluate-written', rawMsg, 'warn');
      res.status(502).json({ error: 'Unable to evaluate answer right now. Use the self-check rubric below.' });
    }
  });

  const generateWithFallback = async (
    ai: GoogleGenAI,
    params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
  ) => {
    const model = Date.now() < primaryModelCooldownUntil ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
    try {
      return await ai.models.generateContent({ model, ...params });
    } catch (primaryErr: unknown) {
      const msg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr || '');
      if (
        model === 'gemini-4-hydrogen' &&
        (msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('Too Many Requests') ||
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('404'))
      ) {
        primaryModelCooldownUntil = Date.now() + 120_000;
        console.warn('gemini-4-hydrogen unavailable/quota hit on helper route, falling back to gemini-3.5-flash-lite for 2m');
        return await ai.models.generateContent({ model: 'gemini-3.5-flash-lite', ...params });
      }
      throw primaryErr;
    }
  };

  app.post('/api/ai/summarize-note', rateLimitAi, async (req, res) => {
    const { title, subject, classLevel, content } = req.body || {};
    if (typeof content !== 'string' || content.trim().length < 10) {
      res.status(400).json({ error: 'Note content must be at least 10 characters.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.', fallbackRecommended: true });
      return;
    }
    try {
      const response = await generateWithFallback(ai, {
        contents: `Create concise Sindh Board Matric Class ${classLevel === '10' ? '10' : '9'} revision bullet points and 2 quick self-check questions for this ${String(subject || '')} note titled "${String(title || 'Study Note')}":\n\n${content.slice(0, 6000)}`,
        config: {
          systemInstruction:
            'Produce crisp, natural-language exam revision notes suitable for BISE Hyderabad and BSEK Karachi Class 9-10 students using readable Unicode symbols (no raw LaTeX $...$ or backslash syntax).',
        },
      });
      res.json({ summary: response.text || '' });
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'AI summarization failed.';
      console.error('Gemini summarize-note error:', rawMsg);
      const isQuota = rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('Too Many Requests');
      res.status(isQuota ? 429 : 502).json({
        error: isQuota
          ? 'Gemini API quota exhausted right now. Please retry shortly or configure a billing-enabled key in Settings > Secrets.'
          : 'AI summarization failed. Please retry.',
      });
    }
  });

  app.post('/api/ai/generate-questions', rateLimitAi, async (req, res) => {
    const { classLevel, subject, chapterTitle, count } = req.body || {};
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.', fallbackRecommended: true });
      return;
    }
    const safeCount = Math.min(Math.max(Number(count) || 3, 1), 6);
    try {
      const response = await generateWithFallback(ai, {
        contents: `Generate ${safeCount} Sindh Textbook Board Class ${classLevel === '10' ? '10' : '9'} ${String(subject || 'biology')} multiple-choice practice questions on "${String(chapterTitle || 'Core Syllabus')}" with 4 options each, correctIndex (0-3), and concise explanation.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING },
                topic: { type: Type.STRING },
              },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text || '[]').trim());
      res.json({ questions: Array.isArray(parsed) ? parsed : [] });
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Question generation failed.';
      console.error('Gemini generate-questions error:', rawMsg);
      const isQuota = rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('Too Many Requests');
      res.status(isQuota ? 429 : 502).json({
        error: isQuota
          ? 'Gemini API quota exhausted right now. Please retry shortly or configure a billing-enabled key in Settings > Secrets.'
          : 'Question generation failed. Please retry.',
      });
    }
  });

  app.post('/api/ai/revision-plan', rateLimitAi, async (req, res) => {
    const { classLevel, weakTopics, targetExamDate } = req.body || {};
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.', fallbackRecommended: true });
      return;
    }
    try {
      const response = await generateWithFallback(ai, {
        contents: `Create 4 actionable study tasks for a Sindh Board Class ${classLevel === '10' ? '10' : '9'} student targeting exam date ${String(targetExamDate || 'upcoming board exams')}. Focus on weak topics: ${Array.isArray(weakTopics) && weakTopics.length ? weakTopics.join(', ') : 'Core Biology, Physics, Chemistry, and Math chapters'}.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subject: { type: Type.STRING },
                priority: { type: Type.STRING },
                daysFromNow: { type: Type.INTEGER },
                notes: { type: Type.STRING },
              },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text || '[]').trim());
      res.json({ tasks: Array.isArray(parsed) ? parsed : [] });
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Revision plan generation failed.';
      console.error('Gemini revision-plan error:', rawMsg);
      const isQuota = rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('Too Many Requests');
      res.status(isQuota ? 429 : 502).json({
        error: isQuota
          ? 'Gemini API quota exhausted right now. Please retry shortly or configure a billing-enabled key in Settings > Secrets.'
          : 'Revision plan generation failed. Please retry.',
      });
    }
  });

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EduBridge Pakistan server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
