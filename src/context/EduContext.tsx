import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CHAPTERS, MCQ_BANK, SOLVED_QA, SUBJECT_META } from '../data/curriculum';
import { SCIENCE_DIAGRAMS } from '../data/diagrams';
import { INITIAL_PAST_PAPERS } from '../data/pastPapers';
import { INITIAL_TEXTBOOKS } from '../data/textbooks';
import { TRANSLATIONS } from '../data/translations';
import type {
  AchievementRule,
  AdminStructuredNote,
  AppNotification,
  ChapterInfo,
  ChapterResourceItem,
  ClassLevel,
  DailyChallengeRecord,
  ExamSimulationAttempt,
  Language,
  MCQQuestion,
  PastPaper,
  QuizAttempt,
  RecentOpenedItem,
  ScienceDiagram,
  ShortLongTestAttempt,
  SolvedQuestion,
  StudentNote,
  StudentProfile,
  StudySessionLog,
  StudyTask,
  SubjectId,
  SubjectMetaItem,
  TextbookRecord,
  UnlockedAchievement,
  XpRewardEntry,
} from '../types/edu';

export interface AuthSession {
  token: string;
  userId: string;
  email: string;
  name: string;
  role: 'student' | 'admin';
  hasRecoveryPin?: boolean;
}

export interface PlatformSettings {
  platformAnnouncement: string;
  allowStudentUploads: boolean;
  maintenanceNotice: string;
  updatedAt: string;
}

export interface DiagramNoteItem {
  id: string;
  diagramId: string;
  title: string;
  content: string;
  createdAt?: string;
}

export interface GamificationConfigState {
  xpPerChapter: number;
  xpPerQuizCorrect: number;
  xpPerDailyCorrect: number;
  weeklyXpGoalDefault: number;
  achievementRules: AchievementRule[];
}

export interface DailyChallengeOverride {
  date: string;
  title?: string;
  questionIds: string[];
}

const DEFAULT_GAMIFICATION_CONFIG: GamificationConfigState = {
  xpPerChapter: 25,
  xpPerQuizCorrect: 5,
  xpPerDailyCorrect: 10,
  weeklyXpGoalDefault: 250,
  achievementRules: [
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
  ],
};

interface PersistedEduState {
  profile: StudentProfile;
  language: Language;
  darkMode: boolean;
  savedPaperIds: string[];
  bookmarkedQuestionIds: string[];
  bookmarkedNoteIds: string[];
  bookmarkedTextbookIds: string[];
  recentOpened: RecentOpenedItem[];
  customPapers: PastPaper[];
  notes: StudentNote[];
  tasks: StudyTask[];
  quizHistory: QuizAttempt[];
  shortLongAttempts: ShortLongTestAttempt[];
  examSimAttempts: ExamSimulationAttempt[];
  studySessions: StudySessionLog[];
  completedChapterIds: string[];
  inProgressChapterIds: string[];
  notifications: AppNotification[];
  xp: number;
  weeklyXpGoal: number;
  xpHistory: XpRewardEntry[];
  unlockedBadges: UnlockedAchievement[];
  dailyChallenges: Record<string, DailyChallengeRecord>;
}

interface EduContextValue extends PersistedEduState {
  t: (key: string) => string;
  isOnline: boolean;
  aiConfigured: boolean;
  isLoadingPapers: boolean;
  contentError: string | null;
  authLoading: boolean;
  authSession: AuthSession | null;
  platformSettings: PlatformSettings;
  allSubjects: SubjectMetaItem[];
  allChapters: ChapterInfo[];
  allTextbooks: TextbookRecord[];
  allPapers: PastPaper[];
  allMcqs: MCQQuestion[];
  adminNotes: AdminStructuredNote[];
  allSolvedQa: SolvedQuestion[];
  allDiagrams: ScienceDiagram[];
  gamificationConfig: GamificationConfigState;
  dailyChallengeOverrides: Record<string, DailyChallengeOverride>;
  chapterResources: ChapterResourceItem[];
  diagramNotes: DiagramNoteItem[];
  syncStatus: 'idle' | 'syncing' | 'synced' | 'offline';
  setLanguage: (lang: Language) => void;
  toggleDarkMode: () => void;
  updateProfile: (patch: Partial<StudentProfile>) => void;
  updateWeeklyXpGoal: (goal: number) => void;
  toggleSavePaper: (paperId: string) => void;
  toggleBookmarkQuestion: (questionId: string) => void;
  toggleBookmarkNote: (noteId: string) => void;
  toggleBookmarkTextbook: (textbookId: string) => void;
  recordRecentOpened: (item: Omit<RecentOpenedItem, 'openedAt'>) => void;
  addCustomPaper: (paper: PastPaper) => void;
  addNote: (note: Omit<StudentNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateNote: (id: string, patch: Partial<StudentNote>) => void;
  deleteNote: (id: string) => void;
  addTask: (task: Omit<StudyTask, 'id' | 'createdAt'>) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  recordQuizAttempt: (attempt: Omit<QuizAttempt, 'id' | 'date'>) => void;
  recordShortLongAttempt: (attempt: Omit<ShortLongTestAttempt, 'id' | 'date'>) => void;
  recordExamSimAttempt: (attempt: Omit<ExamSimulationAttempt, 'id' | 'date'>) => void;
  completeDailyChallenge: (date: string, questionIds: string[], answers: Record<string, number>, score: number) => void;
  logStudySession: (session: Omit<StudySessionLog, 'id' | 'date'>) => void;
  toggleChapterCompleted: (chapterId: string) => void;
  toggleChapterInProgress: (chapterId: string) => void;
  setChapterStatus: (chapterId: string, status: 'remaining' | 'in-progress' | 'completed') => void;
  markAllNotificationsRead: () => void;
  pushNotification: (item: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => void;
  loadDemoData: () => void;
  resetDemoData: () => void;
  setAuthSession: (session: AuthSession | null) => void;
  signOut: () => Promise<void>;
  syncFromCloud: (token?: string) => Promise<void>;
  refreshDynamicContent: () => Promise<void>;
}

const STORAGE_KEY = 'edubridge3_state_v1';

// Keep browser caches separate for every signed-in student. The unscoped legacy
// key is read only for the guest profile so one student's cache cannot be
// displayed or synced into another student's account on a shared device.
function getScopedStorageKey(userId?: string | null): string {
  return `${STORAGE_KEY}:${userId || 'guest'}`;
}

const DEFAULT_PROFILE: StudentProfile = {
  name: 'Student',
  classLevel: '10',
  board: 'BISE Hyderabad',
  avatarUrl: '',
  targetExamDate: new Date(Date.now() + 75 * 86400_000).toISOString().slice(0, 10),
  dailyGoalMinutes: 60,
  studyStreakDays: 0,
  lastActiveDate: '',
};

function createEmptyState(): PersistedEduState {
  return {
    profile: DEFAULT_PROFILE,
    language: 'en',
    darkMode: true,
    savedPaperIds: [],
    bookmarkedQuestionIds: [],
    bookmarkedNoteIds: [],
    bookmarkedTextbookIds: [],
    recentOpened: [],
    customPapers: [],
    notes: [],
    tasks: [],
    quizHistory: [],
    shortLongAttempts: [],
    examSimAttempts: [],
    studySessions: [],
    completedChapterIds: [],
    inProgressChapterIds: [],
    xp: 0,
    weeklyXpGoal: 250,
    xpHistory: [],
    unlockedBadges: [],
    dailyChallenges: {},
    notifications: [
      {
        id: 'notif-welcome',
        title: 'Welcome to EduBridge Pakistan',
        message: 'Select your Class (9 or 10) and start exploring Sindh Board textbooks, notes, and practice tests.',
        createdAt: new Date().toISOString(),
        read: false,
        category: 'system',
      },
    ],
  };
}

function createDemoState(): PersistedEduState {
  const today = new Date();
  const d = (offsetDays: number) => new Date(today.getTime() + offsetDays * 86400_000).toISOString().slice(0, 10);

  return {
    profile: {
      ...DEFAULT_PROFILE,
      name: 'Bilal Shaikh',
      classLevel: '10',
      board: 'BISE Hyderabad',
      studyStreakDays: 6,
      lastActiveDate: d(0),
    },
    language: 'en',
    darkMode: true,
    savedPaperIds: ['bsek-karachi-model-bio-9', 'bsek-karachi-model-phy-10', 'bise-hyd-bio-10-archive'],
    bookmarkedQuestionIds: ['qa-bio10-2', 'qa-phy9-1'],
    bookmarkedNoteIds: ['stb-pdf-bio9-ch1'],
    bookmarkedTextbookIds: ['tb-bio-9-stbb'],
    recentOpened: [],
    customPapers: [],
    shortLongAttempts: [],
    examSimAttempts: [],
    notes: [
      {
        id: 'demo-note-1',
        title: 'Gaseous Exchange — Breathing Mechanism Key Points',
        subject: 'biology',
        classLevel: '10',
        chapter: 'Ch 1: Gaseous Exchange',
        folder: 'Board Revision',
        tags: ['Inhalation', 'Alveoli', 'Section C'],
        content:
          'Inhalation: External intercostal muscles contract -> ribs move up/out -> diaphragm flattens -> thoracic volume rises -> air pressure drops -> air enters alveoli.\nExhalation: Muscles relax -> diaphragm becomes dome-shaped -> CO2 expelled.',
        createdAt: new Date(Date.now() - 86400_000 * 3).toISOString(),
        updatedAt: new Date(Date.now() - 86400_000 * 1).toISOString(),
      },
      {
        id: 'demo-note-2',
        title: "Ohm's Law & Parallel Resistors Quick Sheet",
        subject: 'physics',
        classLevel: '10',
        chapter: 'Ch 14: Current Electricity',
        folder: 'Numericals',
        tags: ['Formula', 'Circuit'],
        content:
          'V = I × R at constant temperature.\nSeries: Req = R1 + R2 (same current).\nParallel: 1/Req = 1/R1 + 1/R2 (same voltage).',
        createdAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
        updatedAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
      },
    ],
    tasks: [
      {
        id: 'demo-task-1',
        title: 'Revise Class 10 Biology Ch 1 Alveoli & Respiratory Disorders',
        subject: 'biology',
        dueDate: d(1),
        completed: false,
        priority: 'high',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'demo-task-2',
        title: 'Solve 5 Quadratic Formula Numericals (Ch 17)',
        subject: 'mathematics',
        dueDate: d(2),
        completed: true,
        priority: 'medium',
        source: 'manual',
        createdAt: new Date(Date.now() - 86400_000).toISOString(),
      },
      {
        id: 'demo-task-3',
        title: 'Review Missed Questions on Ohm’s Law',
        subject: 'physics',
        dueDate: d(-1),
        completed: false,
        priority: 'high',
        source: 'quiz-mistake',
        createdAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
      },
    ],
    quizHistory: [
      {
        id: 'demo-quiz-1',
        date: new Date(Date.now() - 86400_000 * 4).toISOString(),
        classLevel: '10',
        subject: 'biology',
        totalQuestions: 10,
        correctCount: 8,
        percentage: 80,
        durationSeconds: 245,
        timedMode: true,
        missedQuestionIds: ['mcq-bio10-5'],
        weakTopics: ['Respiratory Disorders'],
      },
      {
        id: 'demo-quiz-2',
        date: new Date(Date.now() - 86400_000 * 2).toISOString(),
        classLevel: '10',
        subject: 'physics',
        totalQuestions: 5,
        correctCount: 4,
        percentage: 80,
        durationSeconds: 140,
        timedMode: false,
        missedQuestionIds: ['mcq-phy10-4'],
        weakTopics: ['Electricity'],
      },
      {
        id: 'demo-quiz-3',
        date: new Date(Date.now() - 86400_000 * 1).toISOString(),
        classLevel: '9',
        subject: 'chemistry',
        totalQuestions: 5,
        correctCount: 5,
        percentage: 100,
        durationSeconds: 112,
        timedMode: true,
        missedQuestionIds: [],
        weakTopics: [],
      },
    ],
    studySessions: [
      { id: 's-1', date: d(-4), subject: 'biology', minutes: 45, activity: 'Practice Quiz & Diagrams' },
      { id: 's-2', date: d(-3), subject: 'physics', minutes: 50, activity: "Ohm's Law Numericals" },
      { id: 's-3', date: d(-2), subject: 'chemistry', minutes: 35, activity: 'Mole Concept Notes' },
      { id: 's-4', date: d(-1), subject: 'mathematics', minutes: 60, activity: 'Quadratic Equations' },
      { id: 's-5', date: d(0), subject: 'biology', minutes: 30, activity: 'Solved Q&A Review' },
    ],
    completedChapterIds: ['bio-9-ch1', 'bio-10-ch1', 'phy-10-ch14'],
    inProgressChapterIds: ['bio-10-ch2', 'phy-10-ch12', 'mth-10-ch17'],
    xp: 310,
    weeklyXpGoal: 250,
    xpHistory: [
      { id: 'xp-d1', sourceKey: 'chapter:bio-9-ch1', label: 'Completed Bio Ch 1', points: 25, date: d(-4) },
      { id: 'xp-d2', sourceKey: 'chapter:bio-10-ch1', label: 'Completed Bio Ch 1 (10th)', points: 25, date: d(-3) },
      { id: 'xp-d3', sourceKey: 'chapter:phy-10-ch14', label: 'Completed Physics Ch 14', points: 25, date: d(-2) },
      { id: 'xp-d4', sourceKey: 'quiz:demo-quiz-1', label: 'Biology Practice Test (80%)', points: 50, date: d(-4) },
      { id: 'xp-d5', sourceKey: 'quiz:demo-quiz-2', label: 'Physics Practice Test (80%)', points: 30, date: d(-2) },
      { id: 'xp-d6', sourceKey: 'quiz:demo-quiz-3', label: 'Chemistry Perfect Quiz (100%)', points: 35, date: d(-1) },
      { id: 'xp-b1', sourceKey: 'badge:first-quiz', label: 'Badge: First Quiz Completed', points: 30, date: d(-4) },
      { id: 'xp-b2', sourceKey: 'badge:biology-explorer', label: 'Badge: Biology Explorer', points: 40, date: d(-3) },
      { id: 'xp-b3', sourceKey: 'badge:science-champion', label: 'Badge: Science Champion', points: 60, date: d(-1) },
    ],
    unlockedBadges: [
      { id: 'first-quiz', unlockedAt: new Date(Date.now() - 86400_000 * 4).toISOString() },
      { id: 'biology-explorer', unlockedAt: new Date(Date.now() - 86400_000 * 3).toISOString() },
      { id: 'science-champion', unlockedAt: new Date(Date.now() - 86400_000 * 1).toISOString() },
    ],
    dailyChallenges: {},
    notifications: [
      {
        id: 'notif-demo-1',
        title: 'Demo Learning Workspace Loaded',
        message: 'Sample quiz records, XP badges, notes, saved papers, and study planner tasks are ready to explore.',
        createdAt: new Date().toISOString(),
        read: false,
        category: 'system',
      },
    ],
  };
}

function hydrateState(base: PersistedEduState, partial?: Partial<PersistedEduState> | null): PersistedEduState {
  if (!partial) return base;
  return {
    ...base,
    ...partial,
    profile: { ...base.profile, ...(partial.profile || {}) },
    bookmarkedNoteIds: Array.isArray(partial.bookmarkedNoteIds) ? partial.bookmarkedNoteIds : base.bookmarkedNoteIds,
    bookmarkedTextbookIds: Array.isArray(partial.bookmarkedTextbookIds)
      ? partial.bookmarkedTextbookIds
      : base.bookmarkedTextbookIds,
    recentOpened: Array.isArray(partial.recentOpened) ? partial.recentOpened : base.recentOpened,
    shortLongAttempts: Array.isArray(partial.shortLongAttempts) ? partial.shortLongAttempts : base.shortLongAttempts,
    examSimAttempts: Array.isArray(partial.examSimAttempts) ? partial.examSimAttempts : base.examSimAttempts,
    completedChapterIds: Array.isArray(partial.completedChapterIds)
      ? partial.completedChapterIds
      : base.completedChapterIds,
    inProgressChapterIds: Array.isArray(partial.inProgressChapterIds)
      ? partial.inProgressChapterIds
      : base.inProgressChapterIds,
    xp: typeof partial.xp === 'number' ? partial.xp : base.xp,
    weeklyXpGoal: typeof partial.weeklyXpGoal === 'number' && partial.weeklyXpGoal >= 50 ? partial.weeklyXpGoal : base.weeklyXpGoal,
    xpHistory: Array.isArray(partial.xpHistory) ? partial.xpHistory : base.xpHistory,
    unlockedBadges: Array.isArray(partial.unlockedBadges) ? partial.unlockedBadges : base.unlockedBadges,
    dailyChallenges:
      partial.dailyChallenges && typeof partial.dailyChallenges === 'object' ? partial.dailyChallenges : base.dailyChallenges,
  };
}

function loadInitialState(userId?: string | null): PersistedEduState {
  try {
    const scopedKey = getScopedStorageKey(userId);
    const raw = localStorage.getItem(scopedKey) || (!userId ? localStorage.getItem(STORAGE_KEY) : null);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedEduState>;
      return hydrateState(createEmptyState(), parsed);
    }

    const legacyName = localStorage.getItem('edubridge_student_name') || localStorage.getItem('studentName');
    const legacyLang = localStorage.getItem('edubridge_lang') || localStorage.getItem('language');
    const legacyNotesRaw = localStorage.getItem('edubridge_notes');
    const legacyTasksRaw = localStorage.getItem('edubridge_tasks');
    const legacySavedRaw = localStorage.getItem('edubridge_saved_papers');
    const legacyHistoryRaw = localStorage.getItem('edubridge_quiz_history');

    const migrated = createEmptyState();
    let migratedAnything = false;

    if (legacyName) {
      migrated.profile.name = legacyName;
      migratedAnything = true;
    }
    if (legacyLang === 'ur' || legacyLang === 'en') {
      migrated.language = legacyLang;
      migratedAnything = true;
    }
    if (legacyNotesRaw) {
      const parsedNotes = JSON.parse(legacyNotesRaw);
      if (Array.isArray(parsedNotes)) {
        migrated.notes = parsedNotes.map((n: Record<string, unknown>, i: number) => ({
          id: String(n.id || `migrated-note-${i}`),
          title: String(n.title || 'Migrated Note'),
          subject: (n.subject as SubjectId) || 'biology',
          classLevel: (n.classLevel as ClassLevel) || '9',
          chapter: String(n.chapter || 'General'),
          folder: String(n.folder || 'Migrated'),
          tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
          content: String(n.content || ''),
          createdAt: String(n.createdAt || new Date().toISOString()),
          updatedAt: String(n.updatedAt || new Date().toISOString()),
        }));
        migratedAnything = true;
      }
    }
    if (legacyTasksRaw) {
      const parsedTasks = JSON.parse(legacyTasksRaw);
      if (Array.isArray(parsedTasks)) {
        migrated.tasks = parsedTasks.map((t: Record<string, unknown>, i: number) => ({
          id: String(t.id || `migrated-task-${i}`),
          title: String(t.title || 'Study Task'),
          subject: (t.subject as SubjectId) || 'biology',
          dueDate: String(t.dueDate || new Date().toISOString().slice(0, 10)),
          completed: Boolean(t.completed),
          priority: (t.priority as 'high' | 'medium' | 'low') || 'medium',
          source: 'manual',
          createdAt: String(t.createdAt || new Date().toISOString()),
        }));
        migratedAnything = true;
      }
    }
    if (legacySavedRaw) {
      const parsedSaved = JSON.parse(legacySavedRaw);
      if (Array.isArray(parsedSaved)) {
        migrated.savedPaperIds = parsedSaved.map(String);
        migratedAnything = true;
      }
    }
    if (legacyHistoryRaw) {
      const parsedHist = JSON.parse(legacyHistoryRaw);
      if (Array.isArray(parsedHist)) {
        migrated.quizHistory = parsedHist;
        migratedAnything = true;
      }
    }

    if (migratedAnything) {
      migrated.notifications.unshift({
        id: 'notif-migrated',
        title: 'Previous Study Data Migrated',
        message: 'Your saved notes, tasks, and preferences from earlier EduBridge storage were safely imported.',
        createdAt: new Date().toISOString(),
        read: false,
        category: 'system',
      });
      return migrated;
    }
  } catch (err) {
    console.warn('LocalStorage migration notice:', err);
  }
  return createEmptyState();
}

function evaluateAchievements(
  state: PersistedEduState,
  config: GamificationConfigState,
  chaptersList: ChapterInfo[] = CHAPTERS
): {
  xp: number;
  xpHistory: XpRewardEntry[];
  unlockedBadges: UnlockedAchievement[];
  notifications: AppNotification[];
} {
  const existingKeys = new Set(state.xpHistory.map((x) => x.sourceKey));
  const unlockedIds = new Set(state.unlockedBadges.map((b) => b.id));
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const completedChapters = chaptersList.filter((c) => state.completedChapterIds.includes(c.id));
  const completedDailyList = Object.values(state.dailyChallenges).filter((d) => d.completed);

  const bioCount =
    completedChapters.filter((c) => c.subject === 'biology').length +
    state.quizHistory.filter((q) => q.subject === 'biology').length;
  const mathHighQuiz = state.quizHistory.some((q) => q.subject === 'mathematics' && q.percentage >= 80);
  const mathChapters = completedChapters.filter((c) => c.subject === 'mathematics').length;

  const hasBio = bioCount > 0;
  const hasPhy =
    completedChapters.some((c) => c.subject === 'physics') ||
    state.quizHistory.some((q) => q.subject === 'physics');
  const hasChem =
    completedChapters.some((c) => c.subject === 'chemistry') ||
    state.quizHistory.some((q) => q.subject === 'chemistry');

  const perfectQuiz =
    state.quizHistory.some((q) => q.percentage === 100) ||
    completedDailyList.some((d) => d.questionIds.length > 0 && d.score === d.questionIds.length);

  const criteriaMap: Record<string, boolean> = {
    'first-quiz': state.quizHistory.length >= 1 || completedDailyList.length >= 1,
    'biology-explorer': bioCount >= 2,
    'mathematics-master': mathHighQuiz || mathChapters >= 2,
    'science-champion': hasBio && hasPhy && hasChem,
    'five-chapters': state.completedChapterIds.length >= 5,
    'perfect-score': perfectQuiz,
  };

  let nextXp = state.xp;
  const nextHistory = [...state.xpHistory];
  const nextBadges = [...state.unlockedBadges];
  const nextNotifs = [...state.notifications];

  for (const rule of config.achievementRules) {
    if (!rule.enabled) continue;
    const sourceKey = `badge:${rule.id}`;
    if (unlockedIds.has(rule.id) || existingKeys.has(sourceKey)) continue;
    if (!criteriaMap[rule.id]) continue;

    unlockedIds.add(rule.id);
    existingKeys.add(sourceKey);
    nextBadges.unshift({ id: rule.id, unlockedAt: now });
    nextXp += rule.xpBonus;
    nextHistory.unshift({
      id: `xp-${Date.now()}-${rule.id}`,
      sourceKey,
      label: `Badge: ${rule.title}`,
      points: rule.xpBonus,
      date: today,
    });
    nextNotifs.unshift({
      id: `notif-badge-${rule.id}-${Date.now()}`,
      title: `Achievement Unlocked: ${rule.title}`,
      message: `${rule.description} (+${rule.xpBonus} XP bonus)`,
      createdAt: now,
      read: false,
      category: 'achievement',
    });
  }

  return {
    xp: nextXp,
    xpHistory: nextHistory.slice(0, 200),
    unlockedBadges: nextBadges,
    notifications: nextNotifs.slice(0, 25),
  };
}

const EduContext = createContext<EduContextValue | null>(null);

export const EduProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedEduState>(() => loadInitialState());
  const [serverPapers, setServerPapers] = useState<PastPaper[]>([]);
  const [adminMcqs, setAdminMcqs] = useState<MCQQuestion[]>([]);
  const [customSubjects, setCustomSubjects] = useState<SubjectMetaItem[]>([]);
  const [customChapters, setCustomChapters] = useState<ChapterInfo[]>([]);
  const [serverTextbooks, setServerTextbooks] = useState<TextbookRecord[]>([]);
  const [adminNotes, setAdminNotes] = useState<AdminStructuredNote[]>([]);
  const [adminShortLong, setAdminShortLong] = useState<SolvedQuestion[]>([]);
  const [adminDiagrams, setAdminDiagrams] = useState<ScienceDiagram[]>([]);
  const [dailyChallengeOverrides, setDailyChallengeOverrides] = useState<Record<string, DailyChallengeOverride>>({});
  const [gamificationConfig, setGamificationConfig] = useState<GamificationConfigState>(DEFAULT_GAMIFICATION_CONFIG);
  const [chapterResources, setChapterResources] = useState<ChapterResourceItem[]>([]);
  const [diagramNotes, setDiagramNotes] = useState<DiagramNoteItem[]>([]);
  const [isLoadingPapers, setIsLoadingPapers] = useState<boolean>(true);
  const [contentError, setContentError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [aiConfigured, setAiConfigured] = useState<boolean>(false);
  const [authSession, setAuthSessionState] = useState<AuthSession | null>(null);

  const setAuthSession = useCallback((session: AuthSession | null) => {
    setAuthSessionState(session);
    // Never carry guest or another student's browser state into this account.
    // Cloud state is applied separately after authentication is confirmed.
    setState(session?.role === 'student' ? loadInitialState(session.userId) : createEmptyState());
  }, []);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>({
    platformAnnouncement: '',
    allowStudentUploads: true,
    maintenanceNotice: '',
    updatedAt: '',
  });
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'offline'>('idle');

  const refreshDynamicContent = useCallback(async () => {
    setContentError(null);
    try {
      const [contentRes, settingsRes, papersRes] = await Promise.all([
        fetch('/api/content'),
        fetch('/api/settings'),
        fetch('/api/papers'),
      ]);
      if (contentRes.ok) {
        const c = await contentRes.json();
        if (Array.isArray(c.adminMcqs)) setAdminMcqs(c.adminMcqs);
        if (Array.isArray(c.customSubjects)) setCustomSubjects(c.customSubjects);
        if (Array.isArray(c.customChapters)) setCustomChapters(c.customChapters);
        if (Array.isArray(c.textbooks)) setServerTextbooks(c.textbooks);
        if (Array.isArray(c.adminNotes)) setAdminNotes(c.adminNotes);
        if (Array.isArray(c.shortLongQuestions)) setAdminShortLong(c.shortLongQuestions);
        if (Array.isArray(c.adminDiagrams)) setAdminDiagrams(c.adminDiagrams);
        if (c.dailyChallengeOverrides && typeof c.dailyChallengeOverrides === 'object') {
          setDailyChallengeOverrides(c.dailyChallengeOverrides);
        }
        if (c.gamificationConfig && typeof c.gamificationConfig === 'object') {
          setGamificationConfig({
            xpPerChapter: Number(c.gamificationConfig.xpPerChapter) || 25,
            xpPerQuizCorrect: Number(c.gamificationConfig.xpPerQuizCorrect) || 5,
            xpPerDailyCorrect: Number(c.gamificationConfig.xpPerDailyCorrect) || 10,
            weeklyXpGoalDefault: Number(c.gamificationConfig.weeklyXpGoalDefault) || 250,
            achievementRules: Array.isArray(c.gamificationConfig.achievementRules)
              ? c.gamificationConfig.achievementRules
              : DEFAULT_GAMIFICATION_CONFIG.achievementRules,
          });
        }
        if (Array.isArray(c.chapterResources)) setChapterResources(c.chapterResources);
        if (Array.isArray(c.diagramNotes)) setDiagramNotes(c.diagramNotes);
      } else {
        setContentError('Some updated curriculum data could not load from server. Showing local Sindh Board library.');
      }
      if (settingsRes.ok) {
        const s = await settingsRes.json();
        if (s?.settings) setPlatformSettings(s.settings);
      }
      if (papersRes.ok) {
        const p = await papersRes.json();
        if (Array.isArray(p?.papers)) setServerPapers(p.papers);
      }
    } catch {
      setContentError('Unable to reach server sync right now. Offline Sindh Board syllabus cache is active.');
    }
  }, []);

  // Persist to localStorage
  useEffect(() => {
    try {
      const storageUserId = authSession?.role === 'student' ? authSession.userId : null;
      localStorage.setItem(getScopedStorageKey(storageUserId), JSON.stringify(state));
    } catch (err) {
      console.warn('Unable to persist local cache:', err);
    }
  }, [state, authSession?.userId, authSession?.role]);

  // Apply RTL & Language on document
  useEffect(() => {
    const html = document.documentElement;
    html.dir = state.language === 'ur' ? 'rtl' : 'ltr';
    html.lang = state.language;
  }, [state.language]);

  // Apply Dark/Light theme class on document
  useEffect(() => {
    const html = document.documentElement;
    if (state.darkMode) {
      html.classList.add('dark');
    } else {
      html.classList.remove('dark');
    }
  }, [state.darkMode]);

  // Online/offline listeners, health, content, papers, settings, and session restore
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setIsOnline(true);
          if (typeof d.aiConfigured === 'boolean') setAiConfigured(d.aiConfigured);
        }
      })
      .catch(() => {});

    refreshDynamicContent().finally(() => setIsLoadingPapers(false));

    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.authenticated && d.user && d.user.role === 'student') {
          setAuthSession({
            token: typeof d.token === 'string' ? d.token : '',
            userId: d.user.id,
            email: d.user.email,
            name: d.user.name,
            role: d.user.role,
            hasRecoveryPin: Boolean(d.user.hasRecoveryPin),
          });
          if (d.state && typeof d.state === 'object' && Object.keys(d.state).length > 0) {
            setState((prev) => hydrateState(prev, d.state));
          }
          setSyncStatus('synced');
        }
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false));

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshDynamicContent]);

  // Debounced server sync when authenticated and online
  useEffect(() => {
    if (!authSession || !isOnline) return;
    const timer = window.setTimeout(async () => {
      try {
        setSyncStatus('syncing');
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'EduBridge',
        };
        if (authSession.token) {
          headers.Authorization = `Bearer ${authSession.token}`;
        }
        const res = await fetch('/api/student/state', {
          method: 'PUT',
          credentials: 'include',
          headers,
          body: JSON.stringify({ state }),
        });
        if (res.status === 401) {
          setAuthSession(null);
          setSyncStatus('idle');
          return;
        }
        setSyncStatus(res.ok ? 'synced' : 'idle');
      } catch {
        setSyncStatus('offline');
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [state, authSession, isOnline]);

  const syncFromCloud = useCallback(async (token?: string) => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch('/api/student/state', {
      credentials: 'include',
      headers,
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data?.state && Object.keys(data.state).length > 0) {
      setState((prev) => hydrateState(prev, data.state));
      setSyncStatus('synced');
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'EduBridge' },
      });
    } catch {
      // Ignore network errors when clearing client session
    }
    setAuthSession(null);
    setSyncStatus('idle');
  }, []);

  const t = useCallback(
    (key: string) => TRANSLATIONS[state.language]?.[key] ?? TRANSLATIONS.en[key] ?? key,
    [state.language]
  );

  const setLanguage = useCallback((language: Language) => {
    setState((prev) => ({ ...prev, language }));
  }, []);

  const toggleDarkMode = useCallback(() => {
    setState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
  }, []);

  const updateProfile = useCallback((patch: Partial<StudentProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  }, []);

  const updateWeeklyXpGoal = useCallback((goal: number) => {
    const safeGoal = Math.max(50, Math.min(5000, Math.round(goal)));
    setState((prev) => ({ ...prev, weeklyXpGoal: safeGoal }));
  }, []);

  const toggleSavePaper = useCallback((paperId: string) => {
    setState((prev) => {
      const exists = prev.savedPaperIds.includes(paperId);
      return {
        ...prev,
        savedPaperIds: exists
          ? prev.savedPaperIds.filter((id) => id !== paperId)
          : [paperId, ...prev.savedPaperIds],
      };
    });
  }, []);

  const toggleBookmarkQuestion = useCallback((questionId: string) => {
    setState((prev) => {
      const exists = prev.bookmarkedQuestionIds.includes(questionId);
      return {
        ...prev,
        bookmarkedQuestionIds: exists
          ? prev.bookmarkedQuestionIds.filter((id) => id !== questionId)
          : [questionId, ...prev.bookmarkedQuestionIds],
      };
    });
  }, []);

  const toggleBookmarkNote = useCallback((noteId: string) => {
    setState((prev) => {
      const exists = prev.bookmarkedNoteIds.includes(noteId);
      return {
        ...prev,
        bookmarkedNoteIds: exists
          ? prev.bookmarkedNoteIds.filter((id) => id !== noteId)
          : [noteId, ...prev.bookmarkedNoteIds],
      };
    });
  }, []);

  const toggleBookmarkTextbook = useCallback((textbookId: string) => {
    setState((prev) => {
      const exists = prev.bookmarkedTextbookIds.includes(textbookId);
      return {
        ...prev,
        bookmarkedTextbookIds: exists
          ? prev.bookmarkedTextbookIds.filter((id) => id !== textbookId)
          : [textbookId, ...prev.bookmarkedTextbookIds],
      };
    });
  }, []);

  const recordRecentOpened = useCallback((item: Omit<RecentOpenedItem, 'openedAt'>) => {
    const openedAt = new Date().toISOString();
    setState((prev) => {
      const filtered = prev.recentOpened.filter((x) => !(x.id === item.id && x.type === item.type));
      const shouldMarkInProgress =
        item.type === 'chapter' &&
        !prev.completedChapterIds.includes(item.id) &&
        !prev.inProgressChapterIds.includes(item.id);
      return {
        ...prev,
        recentOpened: [{ ...item, openedAt }, ...filtered].slice(0, 12),
        inProgressChapterIds: shouldMarkInProgress
          ? [...prev.inProgressChapterIds, item.id]
          : prev.inProgressChapterIds,
      };
    });
  }, []);

  const addCustomPaper = useCallback((paper: PastPaper) => {
    setState((prev) => ({
      ...prev,
      customPapers: [paper, ...prev.customPapers],
    }));
  }, []);

  const addNote = useCallback((note: Omit<StudentNote, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      notes: [
        {
          ...note,
          id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: now,
          updatedAt: now,
        },
        ...prev.notes,
      ],
    }));
  }, []);

  const updateNote = useCallback((id: string, patch: Partial<StudentNote>) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n)),
    }));
  }, []);

  const deleteNote = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== id),
    }));
  }, []);

  const addTask = useCallback((task: Omit<StudyTask, 'id' | 'createdAt'>) => {
    setState((prev) => ({
      ...prev,
      tasks: [
        {
          ...task,
          id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
        },
        ...prev.tasks,
      ],
    }));
  }, []);

  const toggleTask = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((tItem) => (tItem.id === id ? { ...tItem, completed: !tItem.completed } : tItem)),
    }));
  }, []);

  const deleteTask = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((tItem) => tItem.id !== id),
    }));
  }, []);

  const recordQuizAttempt = useCallback(
    (attempt: Omit<QuizAttempt, 'id' | 'date'>) => {
      const today = new Date().toISOString().slice(0, 10);
      const attemptId = `quiz-${Date.now()}`;
      setState((prev) => {
        const nextStreak =
          prev.profile.studyStreakDays === 0
            ? 1
            : prev.profile.lastActiveDate === today
            ? prev.profile.studyStreakDays
            : prev.profile.studyStreakDays + 1;
        const sourceKey = `quiz:${attemptId}`;
        const earned = 10 + attempt.correctCount * gamificationConfig.xpPerQuizCorrect;
        const alreadyHas = prev.xpHistory.some((x) => x.sourceKey === sourceKey);

        const updated: PersistedEduState = {
          ...prev,
          profile: {
            ...prev.profile,
            studyStreakDays: nextStreak,
            lastActiveDate: today,
          },
          inProgressChapterIds:
            attempt.chapterId &&
            !prev.completedChapterIds.includes(attempt.chapterId) &&
            !prev.inProgressChapterIds.includes(attempt.chapterId)
              ? [...prev.inProgressChapterIds, attempt.chapterId]
              : prev.inProgressChapterIds,
          quizHistory: [
            {
              ...attempt,
              id: attemptId,
              date: new Date().toISOString(),
            },
            ...prev.quizHistory,
          ],
          studySessions: [
            ...prev.studySessions,
            {
              id: `sess-${Date.now()}`,
              date: today,
              subject: attempt.subject === 'all' ? 'biology' : attempt.subject,
              minutes: Math.max(5, Math.round(attempt.durationSeconds / 60)),
              activity: `Practice Test (${attempt.percentage}%)`,
            },
          ],
          xp: alreadyHas ? prev.xp : prev.xp + earned,
          xpHistory: alreadyHas
            ? prev.xpHistory
            : [
                {
                  id: `xp-${Date.now()}`,
                  sourceKey,
                  label: `Quiz (${attempt.subject === 'all' ? 'Mixed' : attempt.subject}, ${attempt.percentage}%)`,
                  points: earned,
                  date: today,
                },
                ...prev.xpHistory,
              ],
        };

        const evalRes = evaluateAchievements(updated, gamificationConfig);
        return { ...updated, ...evalRes };
      });
    },
    [gamificationConfig]
  );

  const recordShortLongAttempt = useCallback((attempt: Omit<ShortLongTestAttempt, 'id' | 'date'>) => {
    const today = new Date().toISOString().slice(0, 10);
    const id = `sl-${Date.now()}`;
    setState((prev) => {
      const nextStreak =
        prev.profile.studyStreakDays === 0
          ? 1
          : prev.profile.lastActiveDate === today
          ? prev.profile.studyStreakDays
          : prev.profile.studyStreakDays + 1;
      const earned = 12;
      return {
        ...prev,
        profile: {
          ...prev.profile,
          studyStreakDays: nextStreak,
          lastActiveDate: today,
        },
        inProgressChapterIds:
          attempt.chapterId &&
          !prev.completedChapterIds.includes(attempt.chapterId) &&
          !prev.inProgressChapterIds.includes(attempt.chapterId)
            ? [...prev.inProgressChapterIds, attempt.chapterId]
            : prev.inProgressChapterIds,
        shortLongAttempts: [{ ...attempt, id, date: new Date().toISOString() }, ...prev.shortLongAttempts].slice(0, 100),
        studySessions: [
          ...prev.studySessions,
          {
            id: `sess-sl-${Date.now()}`,
            date: today,
            subject: attempt.subject,
            minutes: attempt.type === 'long' ? 12 : 6,
            activity: `${attempt.type === 'long' ? 'Long' : 'Short'} Q&A Practice`,
          },
        ],
        xp: prev.xp + earned,
        xpHistory: [
          {
            id: `xp-sl-${Date.now()}`,
            sourceKey: `shortlong:${id}`,
            label: `${attempt.type === 'long' ? 'Long' : 'Short'} Question Written Practice`,
            points: earned,
            date: today,
          },
          ...prev.xpHistory,
        ].slice(0, 200),
      };
    });
  }, []);

  const recordExamSimAttempt = useCallback(
    (attempt: Omit<ExamSimulationAttempt, 'id' | 'date'>) => {
      const today = new Date().toISOString().slice(0, 10);
      const id = `exam-${Date.now()}`;
      setState((prev) => {
        const nextStreak =
          prev.profile.studyStreakDays === 0
            ? 1
            : prev.profile.lastActiveDate === today
            ? prev.profile.studyStreakDays
            : prev.profile.studyStreakDays + 1;
        const earned = Math.max(25, Math.round(attempt.percentage * 0.8));
        const updated: PersistedEduState = {
          ...prev,
          profile: {
            ...prev.profile,
            studyStreakDays: nextStreak,
            lastActiveDate: today,
          },
          examSimAttempts: [{ ...attempt, id, date: new Date().toISOString() }, ...prev.examSimAttempts].slice(0, 50),
          studySessions: [
            ...prev.studySessions,
            {
              id: `sess-exam-${Date.now()}`,
              date: today,
              subject: attempt.subject,
              minutes: Math.max(10, Math.round(attempt.durationSeconds / 60)),
              activity: `Board Exam Simulation (${attempt.percentage}%)`,
            },
          ],
          xp: prev.xp + earned,
          xpHistory: [
            {
              id: `xp-exam-${Date.now()}`,
              sourceKey: `exam:${id}`,
              label: `Board Exam Simulation (${attempt.subject}, ${attempt.percentage}%)`,
              points: earned,
              date: today,
            },
            ...prev.xpHistory,
          ].slice(0, 200),
        };
        const evalRes = evaluateAchievements(updated, gamificationConfig);
        return { ...updated, ...evalRes };
      });
    },
    [gamificationConfig]
  );

  const completeDailyChallenge = useCallback(
    (date: string, questionIds: string[], answers: Record<string, number>, score: number) => {
      setState((prev) => {
        const sourceKey = `daily:${date}`;
        const existingRecord = prev.dailyChallenges[date];
        if (existingRecord?.completed || prev.xpHistory.some((x) => x.sourceKey === sourceKey)) {
          return prev;
        }
        const earned = 15 + score * gamificationConfig.xpPerDailyCorrect;
        const nextStreak =
          prev.profile.studyStreakDays === 0
            ? 1
            : prev.profile.lastActiveDate === date
            ? prev.profile.studyStreakDays
            : prev.profile.studyStreakDays + 1;

        const updated: PersistedEduState = {
          ...prev,
          profile: {
            ...prev.profile,
            studyStreakDays: nextStreak,
            lastActiveDate: date,
          },
          dailyChallenges: {
            ...prev.dailyChallenges,
            [date]: {
              date,
              questionIds,
              answers,
              completed: true,
              score,
              xpAwarded: earned,
            },
          },
          studySessions: [
            ...prev.studySessions,
            {
              id: `sess-daily-${Date.now()}`,
              date,
              subject: 'biology',
              minutes: 10,
              activity: `Daily Challenge (${score}/${questionIds.length})`,
            },
          ],
          xp: prev.xp + earned,
          xpHistory: [
            {
              id: `xp-daily-${Date.now()}`,
              sourceKey,
              label: `Daily Challenge (${score}/${questionIds.length})`,
              points: earned,
              date,
            },
            ...prev.xpHistory,
          ],
        };
        const evalRes = evaluateAchievements(updated, gamificationConfig);
        return { ...updated, ...evalRes };
      });
    },
    [gamificationConfig]
  );

  const logStudySession = useCallback((session: Omit<StudySessionLog, 'id' | 'date'>) => {
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      studySessions: [
        ...prev.studySessions,
        {
          ...session,
          id: `sess-${Date.now()}`,
          date: today,
        },
      ],
    }));
  }, []);

  const toggleChapterCompleted = useCallback(
    (chapterId: string) => {
      const today = new Date().toISOString().slice(0, 10);
      setState((prev) => {
        const exists = prev.completedChapterIds.includes(chapterId);
        const nextCompleted = exists
          ? prev.completedChapterIds.filter((c) => c !== chapterId)
          : [...prev.completedChapterIds, chapterId];
        const nextInProgress = !exists
          ? prev.inProgressChapterIds.filter((c) => c !== chapterId)
          : prev.inProgressChapterIds;

        const sourceKey = `chapter:${chapterId}`;
        const alreadyRewarded = prev.xpHistory.some((x) => x.sourceKey === sourceKey);
        const shouldReward = !exists && !alreadyRewarded;
        const mergedChapters = [...CHAPTERS, ...customChapters];
        const chapterObj = mergedChapters.find((c) => c.id === chapterId);

        const updated: PersistedEduState = {
          ...prev,
          completedChapterIds: nextCompleted,
          inProgressChapterIds: nextInProgress,
          xp: shouldReward ? prev.xp + gamificationConfig.xpPerChapter : prev.xp,
          xpHistory: shouldReward
            ? [
                {
                  id: `xp-ch-${Date.now()}`,
                  sourceKey,
                  label: `Completed ${chapterObj ? chapterObj.title : chapterId}`,
                  points: gamificationConfig.xpPerChapter,
                  date: today,
                },
                ...prev.xpHistory,
              ]
            : prev.xpHistory,
        };

        const evalRes = evaluateAchievements(updated, gamificationConfig, mergedChapters);
        return { ...updated, ...evalRes };
      });
    },
    [gamificationConfig, customChapters]
  );

  const toggleChapterInProgress = useCallback((chapterId: string) => {
    setState((prev) => {
      if (prev.completedChapterIds.includes(chapterId)) {
        return {
          ...prev,
          completedChapterIds: prev.completedChapterIds.filter((c) => c !== chapterId),
          inProgressChapterIds: [...prev.inProgressChapterIds.filter((c) => c !== chapterId), chapterId],
        };
      }
      const exists = prev.inProgressChapterIds.includes(chapterId);
      return {
        ...prev,
        inProgressChapterIds: exists
          ? prev.inProgressChapterIds.filter((c) => c !== chapterId)
          : [...prev.inProgressChapterIds, chapterId],
      };
    });
  }, []);

  const setChapterStatus = useCallback(
    (chapterId: string, status: 'remaining' | 'in-progress' | 'completed') => {
      const today = new Date().toISOString().slice(0, 10);
      setState((prev) => {
        if (status === 'remaining') {
          return {
            ...prev,
            completedChapterIds: prev.completedChapterIds.filter((c) => c !== chapterId),
            inProgressChapterIds: prev.inProgressChapterIds.filter((c) => c !== chapterId),
          };
        }
        if (status === 'in-progress') {
          return {
            ...prev,
            completedChapterIds: prev.completedChapterIds.filter((c) => c !== chapterId),
            inProgressChapterIds: prev.inProgressChapterIds.includes(chapterId)
              ? prev.inProgressChapterIds
              : [...prev.inProgressChapterIds, chapterId],
          };
        }
        // completed
        const nextCompleted = prev.completedChapterIds.includes(chapterId)
          ? prev.completedChapterIds
          : [...prev.completedChapterIds, chapterId];
        const nextInProgress = prev.inProgressChapterIds.filter((c) => c !== chapterId);
        const sourceKey = `chapter:${chapterId}`;
        const alreadyRewarded = prev.xpHistory.some((x) => x.sourceKey === sourceKey);
        const shouldReward = !prev.completedChapterIds.includes(chapterId) && !alreadyRewarded;
        const mergedChapters = [...CHAPTERS, ...customChapters];
        const chapterObj = mergedChapters.find((c) => c.id === chapterId);

        const updated: PersistedEduState = {
          ...prev,
          completedChapterIds: nextCompleted,
          inProgressChapterIds: nextInProgress,
          xp: shouldReward ? prev.xp + gamificationConfig.xpPerChapter : prev.xp,
          xpHistory: shouldReward
            ? [
                {
                  id: `xp-ch-${Date.now()}`,
                  sourceKey,
                  label: `Completed ${chapterObj ? chapterObj.title : chapterId}`,
                  points: gamificationConfig.xpPerChapter,
                  date: today,
                },
                ...prev.xpHistory,
              ]
            : prev.xpHistory,
        };
        const evalRes = evaluateAchievements(updated, gamificationConfig, mergedChapters);
        return { ...updated, ...evalRes };
      });
    },
    [gamificationConfig, customChapters]
  );

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const pushNotification = useCallback((item: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => {
    setState((prev) => ({
      ...prev,
      notifications: [
        {
          ...item,
          id: `notif-${Date.now()}`,
          createdAt: new Date().toISOString(),
          read: false,
        },
        ...prev.notifications.slice(0, 19),
      ],
    }));
  }, []);

  const loadDemoData = useCallback(() => {
    const demo = createDemoState();
    setState((prev) => ({
      ...demo,
      language: prev.language,
      darkMode: prev.darkMode,
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    const empty = createEmptyState();
    setState((prev) => ({
      ...empty,
      language: prev.language,
      darkMode: prev.darkMode,
    }));
  }, []);

  const allSubjects = useMemo(() => {
    const combined = [...SUBJECT_META, ...customSubjects];
    const seen = new Set<string>();
    return combined.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [customSubjects]);

  const allChapters = useMemo(() => {
    const combined = [...CHAPTERS, ...customChapters];
    const seen = new Set<string>();
    return combined.filter((c) => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }, [customChapters]);

  const allTextbooks = useMemo(() => {
    const combined = [...serverTextbooks, ...INITIAL_TEXTBOOKS];
    const seen = new Set<string>();
    return combined.filter((tb) => {
      if (seen.has(tb.id)) return false;
      seen.add(tb.id);
      return true;
    });
  }, [serverTextbooks]);

  const allPapers = useMemo(() => {
    const combined = [...state.customPapers, ...serverPapers, ...INITIAL_PAST_PAPERS];
    const seen = new Set<string>();
    return combined.filter((p) => {
      if (seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [state.customPapers, serverPapers]);

  const allMcqs = useMemo(() => {
    const combined = [...adminMcqs, ...MCQ_BANK];
    const seen = new Set<string>();
    return combined.filter((q) => {
      if (seen.has(q.id)) return false;
      seen.add(q.id);
      return true;
    });
  }, [adminMcqs]);

  const allSolvedQa = useMemo(() => {
    const combined = [...adminShortLong, ...SOLVED_QA];
    const seen = new Set<string>();
    return combined.filter((q) => {
      if (seen.has(q.id)) return false;
      seen.add(q.id);
      return true;
    });
  }, [adminShortLong]);

  const allDiagrams = useMemo(() => {
    const combined = [...adminDiagrams, ...SCIENCE_DIAGRAMS];
    const seen = new Set<string>();
    return combined.filter((d) => {
      if (seen.has(d.id)) return false;
      seen.add(d.id);
      return true;
    });
  }, [adminDiagrams]);

  const value: EduContextValue = {
    ...state,
    t,
    isOnline,
    aiConfigured,
    isLoadingPapers,
    contentError,
    authLoading,
    authSession,
    platformSettings,
    allSubjects,
    allChapters,
    allTextbooks,
    allPapers,
    allMcqs,
    adminNotes,
    allSolvedQa,
    allDiagrams,
    gamificationConfig,
    dailyChallengeOverrides,
    chapterResources,
    diagramNotes,
    syncStatus,
    setLanguage,
    toggleDarkMode,
    updateProfile,
    updateWeeklyXpGoal,
    toggleSavePaper,
    toggleBookmarkQuestion,
    toggleBookmarkNote,
    toggleBookmarkTextbook,
    recordRecentOpened,
    addCustomPaper,
    addNote,
    updateNote,
    deleteNote,
    addTask,
    toggleTask,
    deleteTask,
    recordQuizAttempt,
    recordShortLongAttempt,
    recordExamSimAttempt,
    completeDailyChallenge,
    logStudySession,
    toggleChapterCompleted,
    toggleChapterInProgress,
    setChapterStatus,
    markAllNotificationsRead,
    pushNotification,
    loadDemoData,
    resetDemoData,
    setAuthSession,
    signOut,
    syncFromCloud,
    refreshDynamicContent,
  };

  return <EduContext.Provider value={value}>{children}</EduContext.Provider>;
};

export function useEdu(): EduContextValue {
  const ctx = useContext(EduContext);
  if (!ctx) throw new Error('useEdu must be used inside EduProvider');
  return ctx;
}
