import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, clampStr, db, handleFirestoreError, OperationType, sanitizeFirestoreId } from './firebase';
import type {
  AdminStructuredNote,
  AppNotification,
  ChapterInfo,
  ChapterResourceItem,
  ClassLevel,
  ContentStatus,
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
  SubjectMetaItem,
  TextbookRecord,
  TutorSubjectId,
  UnlockedAchievement,
  UploadedNotePdf,
  PdfUploadJob,
  AiConversationThread,
} from '../types/edu';

export interface CloudUserWorkspace {
  profile: StudentProfile;
  language: Language;
  darkMode: boolean;
  xp: number;
  completedChapterIds: string[];
  inProgressChapterIds: string[];
  savedPaperIds: string[];
  bookmarkedTextbookIds: string[];
  bookmarkedQuestionIds: string[];
  bookmarkedNoteIds: string[];
  unlockedBadges: UnlockedAchievement[];
  dailyChallenges: Record<string, DailyChallengeRecord>;
  recentOpened: RecentOpenedItem[];
  notifications: AppNotification[];
}

export interface CloudSubcollections {
  notes: StudentNote[];
  tasks: StudyTask[];
  quizHistory: QuizAttempt[];
  shortLongAttempts: ShortLongTestAttempt[];
  examSimAttempts: ExamSimulationAttempt[];
  studySessions: StudySessionLog[];
}

function isOfflineOrNetworkError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    msg.includes('client is offline') ||
    msg.includes('network') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('failed to get document because the client is offline')
  );
}

const confirmedUserDocUids = new Set<string>();
const inflightEnsureUserDoc = new Map<string, Promise<boolean>>();
let latestWorkspaceHint: CloudUserWorkspace | null = null;

export function clearConfirmedUserDoc(uid?: string): void {
  if (uid) {
    confirmedUserDocUids.delete(uid);
  } else {
    confirmedUserDocUids.clear();
  }
}

function buildDefaultWorkspaceForUser(user: User): CloudUserWorkspace {
  return (
    latestWorkspaceHint || {
      profile: {
        name: user.displayName || 'Student',
        classLevel: '10',
        board: 'BISE Hyderabad',
        avatarUrl: user.photoURL || '',
        targetExamDate: new Date(Date.now() + 75 * 86400_000).toISOString().slice(0, 10),
        dailyGoalMinutes: 60,
        studyStreakDays: 0,
        lastActiveDate: '',
        email: user.email || '',
      },
      language: 'en',
      darkMode: true,
      xp: 0,
      completedChapterIds: [],
      inProgressChapterIds: [],
      savedPaperIds: [],
      bookmarkedTextbookIds: [],
      bookmarkedQuestionIds: [],
      bookmarkedNoteIds: [],
      unlockedBadges: [],
      dailyChallenges: {},
      recentOpened: [],
      notifications: [],
    }
  );
}

export async function ensureUserDocExists(
  uid: string,
  localFallback?: CloudUserWorkspace
): Promise<boolean> {
  if (!uid) return false;
  if (confirmedUserDocUids.has(uid)) return true;

  const existingPromise = inflightEnsureUserDoc.get(uid);
  if (existingPromise) return existingPromise;

  const run = (async () => {
    const currentUser = auth.currentUser;
    if (!currentUser || currentUser.uid !== uid || !currentUser.emailVerified) {
      return false;
    }
    const userPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        confirmedUserDocUids.add(uid);
        return true;
      }
      const payload = buildCompactUserPayload(
        currentUser,
        localFallback || buildDefaultWorkspaceForUser(currentUser),
        true
      );
      await setDoc(userRef, payload);
      confirmedUserDocUids.add(uid);
      return true;
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        return false;
      }
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  })().finally(() => {
    inflightEnsureUserDoc.delete(uid);
  });

  inflightEnsureUserDoc.set(uid, run);
  return run;
}

function tsToIso(val: unknown, fallback?: string): string {
  if (val && typeof val === 'object' && typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return fallback || new Date().toISOString();
}

export function buildCompactUserPayload(
  user: User,
  state: CloudUserWorkspace,
  isCreate: boolean
): Record<string, unknown> {
  const dailyKeys = Object.keys(state.dailyChallenges || {}).slice(-60);
  const boundedDaily: Record<string, DailyChallengeRecord> = {};
  for (const k of dailyKeys) {
    boundedDaily[k] = state.dailyChallenges[k];
  }

  const base: Record<string, unknown> = {
    name: clampStr(state.profile.name || user.displayName || 'Student', 100, 'Student'),
    classLevel: state.profile.classLevel === '9' ? '9' : '10',
    board: clampStr(state.profile.board || 'BISE Hyderabad', 80, 'BISE Hyderabad'),
    avatarUrl: clampStr(state.profile.avatarUrl || user.photoURL || '', 500),
    targetExamDate: clampStr(state.profile.targetExamDate || '', 32),
    dailyGoalMinutes: Math.max(5, Math.min(720, Number(state.profile.dailyGoalMinutes) || 60)),
    studyStreakDays: Math.max(0, Math.min(5000, Number(state.profile.studyStreakDays) || 0)),
    lastActiveDate: clampStr(state.profile.lastActiveDate || '', 32),
    xp: Math.max(0, Math.min(1000000, Number(state.xp) || 0)),
    language: state.language === 'ur' ? 'ur' : 'en',
    theme: state.darkMode ? 'dark' : 'light',
    completedChapterIds: (state.completedChapterIds || []).map(String).slice(0, 150),
    inProgressChapterIds: (state.inProgressChapterIds || []).map(String).slice(0, 150),
    savedPaperIds: (state.savedPaperIds || []).map(String).slice(0, 200),
    bookmarkedTextbookIds: (state.bookmarkedTextbookIds || []).map(String).slice(0, 100),
    bookmarkedQuestionIds: (state.bookmarkedQuestionIds || []).map(String).slice(0, 300),
    bookmarkedNoteIds: (state.bookmarkedNoteIds || []).map(String).slice(0, 200),
    unlockedAchievements: (state.unlockedBadges || []).slice(0, 50),
    dailyChallenges: boundedDaily,
    recentOpened: (state.recentOpened || []).slice(0, 25),
    notifications: (state.notifications || []).slice(0, 50),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    base.uid = user.uid;
    base.email = clampStr(user.email || 'student@edubridge.pk', 160, 'student@edubridge.pk');
    base.createdAt = serverTimestamp();
  }
  return base;
}

export async function loadOrInitUserWorkspace(
  user: User,
  localSnapshot: CloudUserWorkspace
): Promise<{
  workspace: CloudUserWorkspace | null;
  subcollections: CloudSubcollections;
  existed: boolean;
  userDocEnsured: boolean;
}> {
  latestWorkspaceHint = localSnapshot;
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  let existed = false;
  let userDocEnsured = false;
  let workspace: CloudUserWorkspace | null = null;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      existed = true;
      userDocEnsured = true;
      confirmedUserDocUids.add(user.uid);
      const d = snap.data();
      workspace = {
        profile: {
          name: String(d.name || user.displayName || localSnapshot.profile.name || 'Student'),
          classLevel: d.classLevel === '9' ? '9' : '10',
          board: (d.board as StudentProfile['board']) || 'BISE Hyderabad',
          avatarUrl: String(d.avatarUrl || user.photoURL || ''),
          targetExamDate: String(d.targetExamDate || localSnapshot.profile.targetExamDate),
          dailyGoalMinutes: Number(d.dailyGoalMinutes) || 60,
          studyStreakDays: Number(d.studyStreakDays) || 0,
          lastActiveDate: String(d.lastActiveDate || ''),
          email: String(d.email || user.email || ''),
        },
        language: d.language === 'ur' ? 'ur' : 'en',
        darkMode: d.theme !== 'light',
        xp: Number(d.xp) || 0,
        completedChapterIds: Array.isArray(d.completedChapterIds) ? d.completedChapterIds.map(String) : [],
        inProgressChapterIds: Array.isArray(d.inProgressChapterIds) ? d.inProgressChapterIds.map(String) : [],
        savedPaperIds: Array.isArray(d.savedPaperIds) ? d.savedPaperIds.map(String) : [],
        bookmarkedTextbookIds: Array.isArray(d.bookmarkedTextbookIds) ? d.bookmarkedTextbookIds.map(String) : [],
        bookmarkedQuestionIds: Array.isArray(d.bookmarkedQuestionIds) ? d.bookmarkedQuestionIds.map(String) : [],
        bookmarkedNoteIds: Array.isArray(d.bookmarkedNoteIds) ? d.bookmarkedNoteIds.map(String) : [],
        unlockedBadges: Array.isArray(d.unlockedAchievements) ? d.unlockedAchievements : [],
        dailyChallenges: d.dailyChallenges && typeof d.dailyChallenges === 'object' ? d.dailyChallenges : {},
        recentOpened: Array.isArray(d.recentOpened) ? d.recentOpened : [],
        notifications: Array.isArray(d.notifications) ? d.notifications : [],
      };
    } else {
      const payload = buildCompactUserPayload(user, localSnapshot, true);
      await setDoc(userRef, payload);
      existed = false;
      userDocEnsured = true;
      confirmedUserDocUids.add(user.uid);
    }
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, existed ? OperationType.GET : OperationType.CREATE, userPath);
    }
  }

  const subcollections: CloudSubcollections = {
    notes: [],
    tasks: [],
    quizHistory: [],
    shortLongAttempts: [],
    examSimAttempts: [],
    studySessions: [],
  };

  if (!userDocEnsured) {
    return { workspace, subcollections, existed, userDocEnsured };
  }

  try {
    const [notesSnap, tasksSnap, quizSnap, slSnap, examSnap, sessSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', user.uid, 'notes'), where('ownerId', '==', user.uid), limit(100))),
      getDocs(query(collection(db, 'users', user.uid, 'tasks'), where('ownerId', '==', user.uid), limit(100))),
      getDocs(query(collection(db, 'users', user.uid, 'quizAttempts'), where('ownerId', '==', user.uid), limit(100))),
      getDocs(query(collection(db, 'users', user.uid, 'shortLongAttempts'), where('ownerId', '==', user.uid), limit(100))),
      getDocs(query(collection(db, 'users', user.uid, 'examSimulations'), where('ownerId', '==', user.uid), limit(60))),
      getDocs(query(collection(db, 'users', user.uid, 'studySessions'), where('ownerId', '==', user.uid), limit(120))),
    ]);

    subcollections.notes = notesSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        title: String(x.title || ''),
        subject: x.subject,
        classLevel: x.classLevel === '9' ? '9' : '10',
        chapter: String(x.chapter || ''),
        folder: String(x.folder || 'General'),
        tags: Array.isArray(x.tags) ? x.tags.map(String) : [],
        content: String(x.content || ''),
        createdAt: tsToIso(x.createdAt),
        updatedAt: tsToIso(x.updatedAt),
      };
    });

    subcollections.tasks = tasksSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        title: String(x.title || ''),
        subject: x.subject,
        dueDate: String(x.dueDate || ''),
        completed: Boolean(x.completed),
        priority: x.priority || 'medium',
        source: x.source || 'manual',
        notes: typeof x.notes === 'string' ? x.notes : undefined,
        createdAt: tsToIso(x.createdAt),
      };
    });

    subcollections.quizHistory = quizSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        date: String(x.date || tsToIso(x.createdAt)),
        classLevel: x.classLevel || '10',
        subject: x.subject || 'biology',
        chapterId: typeof x.chapterId === 'string' ? x.chapterId : undefined,
        totalQuestions: Number(x.totalQuestions) || 1,
        correctCount: Number(x.correctCount) || 0,
        percentage: Number(x.percentage) || 0,
        durationSeconds: Number(x.durationSeconds) || 0,
        timedMode: Boolean(x.timedMode),
        mode: x.mode,
        missedQuestionIds: Array.isArray(x.missedQuestionIds) ? x.missedQuestionIds.map(String) : [],
        weakTopics: Array.isArray(x.weakTopics) ? x.weakTopics.map(String) : [],
        weakChapters: Array.isArray(x.weakChapters) ? x.weakChapters.map(String) : [],
      };
    });

    subcollections.shortLongAttempts = slSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        date: String(x.date || tsToIso(x.createdAt)),
        classLevel: x.classLevel === '9' ? '9' : '10',
        subject: x.subject,
        chapterId: String(x.chapterId || ''),
        type: x.type === 'long' ? 'long' : 'short',
        questionId: String(x.questionId || ''),
        question: String(x.question || ''),
        studentAnswer: String(x.studentAnswer || ''),
        marks: Number(x.marks) || 4,
        aiFeedback: typeof x.aiFeedback === 'string' ? x.aiFeedback : undefined,
        selfScorePct: typeof x.selfScorePct === 'number' ? x.selfScorePct : undefined,
      };
    });

    subcollections.examSimAttempts = examSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        date: String(x.date || tsToIso(x.createdAt)),
        classLevel: x.classLevel === '9' ? '9' : '10',
        subject: x.subject,
        board: x.board || 'BISE Hyderabad',
        totalMarks: Number(x.totalMarks) || 75,
        obtainedMarks: Number(x.obtainedMarks) || 0,
        percentage: Number(x.percentage) || 0,
        durationSeconds: Number(x.durationSeconds) || 0,
        mcqCount: Number(x.mcqCount) || 0,
        shortCount: Number(x.shortCount) || 0,
        longCount: Number(x.longCount) || 0,
        weakChapters: Array.isArray(x.weakChapters) ? x.weakChapters.map(String) : [],
        missedTopics: Array.isArray(x.missedTopics) ? x.missedTopics.map(String) : undefined,
        examTypeMode: typeof x.examTypeMode === 'string' ? (x.examTypeMode as ExamSimulationAttempt['examTypeMode']) : undefined,
        difficultyMode: typeof x.difficultyMode === 'string' ? (x.difficultyMode as ExamSimulationAttempt['difficultyMode']) : undefined,
        adaptiveMode: typeof x.adaptiveMode === 'boolean' ? x.adaptiveMode : undefined,
        customExamId: typeof x.customExamId === 'string' ? x.customExamId : undefined,
        mcqObtainedMarks: typeof x.mcqObtainedMarks === 'number' ? x.mcqObtainedMarks : undefined,
        mcqTotalMarks: typeof x.mcqTotalMarks === 'number' ? x.mcqTotalMarks : undefined,
        writtenObtainedMarks: typeof x.writtenObtainedMarks === 'number' ? x.writtenObtainedMarks : undefined,
        writtenTotalMarks: typeof x.writtenTotalMarks === 'number' ? x.writtenTotalMarks : undefined,
        writtenCheckedCount: typeof x.writtenCheckedCount === 'number' ? x.writtenCheckedCount : undefined,
        writtenTotalAttempted: typeof x.writtenTotalAttempted === 'number' ? x.writtenTotalAttempted : undefined,
        avgSecondsPerQuestion: typeof x.avgSecondsPerQuestion === 'number' ? x.avgSecondsPerQuestion : undefined,
        grade: typeof x.grade === 'string' ? x.grade : undefined,
        passed: typeof x.passed === 'boolean' ? x.passed : undefined,
        isEstimatedScore: typeof x.isEstimatedScore === 'boolean' ? x.isEstimatedScore : undefined,
      };
    });

    subcollections.studySessions = sessSnap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        date: String(x.date || tsToIso(x.createdAt).slice(0, 10)),
        subject: x.subject,
        minutes: Number(x.minutes) || 5,
        activity: String(x.activity || 'Study Session'),
      };
    });
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/subcollections`);
    }
  }

  return { workspace, subcollections, existed, userDocEnsured };
}

export async function saveCompactUserWorkspace(user: User, state: CloudUserWorkspace): Promise<void> {
  latestWorkspaceHint = state;
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, buildCompactUserPayload(user, state, true));
    } else {
      await updateDoc(ref, buildCompactUserPayload(user, state, false));
    }
    confirmedUserDocUids.add(user.uid);
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }
}

export async function upsertStudentNoteCloud(uid: string, note: StudentNote, isNew: boolean): Promise<void> {
  const safeId = sanitizeFirestoreId(note.id, 'note');
  const path = `users/${uid}/notes/${safeId}`;
  try {
    const parentReady = await ensureUserDocExists(uid);
    if (!parentReady) return;

    const ref = doc(db, 'users', uid, 'notes', safeId);
    const payload = {
      id: safeId,
      ownerId: uid,
      title: clampStr(note.title, 180, 'Study Note'),
      subject: clampStr(note.subject, 40, 'biology'),
      classLevel: note.classLevel === '9' ? '9' : '10',
      chapter: clampStr(note.chapter || '', 120),
      folder: clampStr(note.folder || 'General', 80, 'General'),
      tags: (note.tags || []).map((x) => clampStr(x, 40)).filter(Boolean).slice(0, 15),
      content: clampStr(note.content, 20000),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      try {
        await updateDoc(ref, {
          title: payload.title,
          subject: payload.subject,
          classLevel: payload.classLevel,
          chapter: payload.chapter,
          folder: payload.folder,
          tags: payload.tags,
          content: payload.content,
          updatedAt: serverTimestamp(),
        });
      } catch (updateErr) {
        if ((updateErr as { code?: string })?.code === 'not-found') {
          await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
        } else {
          throw updateErr;
        }
      }
    }
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteStudentNoteCloud(uid: string, noteId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(noteId, 'note');
  const path = `users/${uid}/notes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', safeId));
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function normalizeTaskDueDate(raw: unknown): string {
  const fallback = new Date().toISOString().slice(0, 10);
  const cleaned = clampStr(raw, 32, fallback);
  return cleaned.length >= 4 ? cleaned : fallback;
}

function normalizeTaskPriority(raw: unknown): 'high' | 'medium' | 'low' {
  return raw === 'high' || raw === 'low' ? raw : 'medium';
}

function normalizeTaskSource(raw: unknown): 'manual' | 'quiz-mistake' | 'ai-plan' {
  return raw === 'quiz-mistake' || raw === 'ai-plan' ? raw : 'manual';
}

export async function upsertStudyTaskCloud(uid: string, task: StudyTask, isNew: boolean): Promise<void> {
  const safeId = sanitizeFirestoreId(task.id, 'task');
  const path = `users/${uid}/tasks/${safeId}`;
  try {
    const parentReady = await ensureUserDocExists(uid);
    if (!parentReady) return;

    const ref = doc(db, 'users', uid, 'tasks', safeId);
    const cleanNotes = clampStr(task.notes, 2000);
    const fullPayload = {
      id: safeId,
      ownerId: uid,
      title: clampStr(task.title, 200, 'Study Task'),
      subject: clampStr(task.subject, 40, 'biology'),
      dueDate: normalizeTaskDueDate(task.dueDate),
      completed: Boolean(task.completed),
      priority: normalizeTaskPriority(task.priority),
      source: normalizeTaskSource(task.source),
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (isNew) {
      await setDoc(ref, fullPayload);
    } else {
      try {
        await updateDoc(ref, {
          title: fullPayload.title,
          subject: fullPayload.subject,
          dueDate: fullPayload.dueDate,
          completed: fullPayload.completed,
          priority: fullPayload.priority,
          ...(cleanNotes ? { notes: cleanNotes } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (updateErr) {
        if ((updateErr as { code?: string })?.code === 'not-found') {
          await setDoc(ref, fullPayload);
        } else {
          throw updateErr;
        }
      }
    }
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteStudyTaskCloud(uid: string, taskId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(taskId, 'task');
  const path = `users/${uid}/tasks/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', safeId));
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createQuizAttemptCloud(uid: string, attempt: QuizAttempt): Promise<void> {
  const safeId = sanitizeFirestoreId(attempt.id, 'quiz');
  const path = `users/${uid}/quizAttempts/${safeId}`;
  try {
    const parentReady = await ensureUserDocExists(uid);
    if (!parentReady) return;
    await setDoc(doc(db, 'users', uid, 'quizAttempts', safeId), {
      id: safeId,
      ownerId: uid,
      date: clampStr(attempt.date, 40, new Date().toISOString()),
      classLevel: attempt.classLevel === '9' || attempt.classLevel === '10' ? attempt.classLevel : 'all',
      subject: clampStr(attempt.subject, 40, 'biology'),
      ...(attempt.chapterId ? { chapterId: clampStr(attempt.chapterId, 80) } : {}),
      totalQuestions: Math.max(1, Math.min(200, Number(attempt.totalQuestions) || 1)),
      correctCount: Math.max(0, Math.min(200, Number(attempt.correctCount) || 0)),
      percentage: Math.max(0, Math.min(100, Number(attempt.percentage) || 0)),
      durationSeconds: Math.max(0, Math.min(86400, Number(attempt.durationSeconds) || 0)),
      timedMode: Boolean(attempt.timedMode),
      ...(attempt.mode ? { mode: clampStr(attempt.mode, 30) } : {}),
      missedQuestionIds: (attempt.missedQuestionIds || []).map(String).slice(0, 200),
      weakTopics: (attempt.weakTopics || []).map(String).slice(0, 25),
      weakChapters: (attempt.weakChapters || []).map(String).slice(0, 25),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createShortLongAttemptCloud(uid: string, attempt: ShortLongTestAttempt): Promise<void> {
  const safeId = sanitizeFirestoreId(attempt.id, 'sl');
  const path = `users/${uid}/shortLongAttempts/${safeId}`;
  try {
    const parentReady = await ensureUserDocExists(uid);
    if (!parentReady) return;
    await setDoc(doc(db, 'users', uid, 'shortLongAttempts', safeId), {
      id: safeId,
      ownerId: uid,
      date: clampStr(attempt.date, 40, new Date().toISOString()),
      classLevel: attempt.classLevel === '9' ? '9' : '10',
      subject: clampStr(attempt.subject, 40, 'biology'),
      chapterId: clampStr(attempt.chapterId, 80, 'general'),
      type: attempt.type === 'long' ? 'long' : 'short',
      questionId: clampStr(attempt.questionId, 128, 'qa'),
      question: clampStr(attempt.question, 1000),
      studentAnswer: clampStr(attempt.studentAnswer, 8000),
      marks: Math.max(1, Math.min(25, Number(attempt.marks) || 4)),
      ...(attempt.aiFeedback ? { aiFeedback: clampStr(attempt.aiFeedback, 4000) } : {}),
      ...(typeof attempt.selfScorePct === 'number' ? { selfScorePct: Math.max(0, Math.min(100, attempt.selfScorePct)) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateShortLongAttemptCloud(
  uid: string,
  attemptId: string,
  patch: { aiFeedback?: string; selfScorePct?: number }
): Promise<void> {
  const safeId = sanitizeFirestoreId(attemptId, 'sl');
  const path = `users/${uid}/shortLongAttempts/${safeId}`;
  try {
    const updatePayload: Record<string, unknown> = {};
    if (typeof patch.aiFeedback === 'string') {
      updatePayload.aiFeedback = clampStr(patch.aiFeedback, 4000);
    }
    if (typeof patch.selfScorePct === 'number') {
      updatePayload.selfScorePct = Math.max(0, Math.min(100, patch.selfScorePct));
    }
    if (Object.keys(updatePayload).length === 0) return;
    await updateDoc(doc(db, 'users', uid, 'shortLongAttempts', safeId), updatePayload);
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createExamSimulationCloud(uid: string, sim: ExamSimulationAttempt): Promise<void> {
  const safeId = sanitizeFirestoreId(sim.id, 'exam');
  const path = `users/${uid}/examSimulations/${safeId}`;
  try {
    const parentReady = await ensureUserDocExists(uid);
    if (!parentReady) return;
    const totalMarks = Math.max(1, Math.min(200, Number(sim.totalMarks) || 75));
    await setDoc(doc(db, 'users', uid, 'examSimulations', safeId), {
      id: safeId,
      ownerId: uid,
      date: clampStr(sim.date, 40, new Date().toISOString()),
      classLevel: sim.classLevel === '9' ? '9' : '10',
      subject: clampStr(sim.subject, 40, 'biology'),
      board: clampStr(sim.board, 80, 'BISE Hyderabad'),
      totalMarks,
      obtainedMarks: Math.max(0, Math.min(totalMarks, Number(sim.obtainedMarks) || 0)),
      percentage: Math.max(0, Math.min(100, Number(sim.percentage) || 0)),
      durationSeconds: Math.max(0, Math.min(86400, Number(sim.durationSeconds) || 0)),
      mcqCount: Math.max(0, Math.min(100, Number(sim.mcqCount) || 0)),
      shortCount: Math.max(0, Math.min(50, Number(sim.shortCount) || 0)),
      longCount: Math.max(0, Math.min(20, Number(sim.longCount) || 0)),
      weakChapters: (sim.weakChapters || []).map(String).slice(0, 25),
      ...(Array.isArray(sim.missedTopics) && sim.missedTopics.length > 0
        ? { missedTopics: sim.missedTopics.map(String).slice(0, 25) }
        : {}),
      ...(sim.examTypeMode ? { examTypeMode: clampStr(sim.examTypeMode, 32) } : {}),
      ...(sim.difficultyMode ? { difficultyMode: clampStr(sim.difficultyMode, 32) } : {}),
      ...(typeof sim.adaptiveMode === 'boolean' ? { adaptiveMode: sim.adaptiveMode } : {}),
      ...(sim.customExamId ? { customExamId: clampStr(sim.customExamId, 128) } : {}),
      ...(typeof sim.mcqObtainedMarks === 'number'
        ? { mcqObtainedMarks: Math.max(0, Math.min(150, sim.mcqObtainedMarks)) }
        : {}),
      ...(typeof sim.mcqTotalMarks === 'number'
        ? { mcqTotalMarks: Math.max(0, Math.min(150, sim.mcqTotalMarks)) }
        : {}),
      ...(typeof sim.writtenObtainedMarks === 'number'
        ? { writtenObtainedMarks: Math.max(0, Math.min(200, sim.writtenObtainedMarks)) }
        : {}),
      ...(typeof sim.writtenTotalMarks === 'number'
        ? { writtenTotalMarks: Math.max(0, Math.min(200, sim.writtenTotalMarks)) }
        : {}),
      ...(typeof sim.writtenCheckedCount === 'number'
        ? { writtenCheckedCount: Math.max(0, Math.min(50, sim.writtenCheckedCount)) }
        : {}),
      ...(typeof sim.writtenTotalAttempted === 'number'
        ? { writtenTotalAttempted: Math.max(0, Math.min(50, sim.writtenTotalAttempted)) }
        : {}),
      ...(typeof sim.avgSecondsPerQuestion === 'number'
        ? { avgSecondsPerQuestion: Math.max(0, Math.min(3600, Math.round(sim.avgSecondsPerQuestion))) }
        : {}),
      ...(sim.grade ? { grade: clampStr(sim.grade, 12) } : {}),
      ...(typeof sim.passed === 'boolean' ? { passed: sim.passed } : {}),
      ...(typeof sim.isEstimatedScore === 'boolean' ? { isEstimatedScore: sim.isEstimatedScore } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateExamSimulationCloud(
  uid: string,
  simId: string,
  patch: {
    obtainedMarks?: number;
    percentage?: number;
    weakChapters?: string[];
    writtenObtainedMarks?: number;
    writtenCheckedCount?: number;
    grade?: string;
    passed?: boolean;
    isEstimatedScore?: boolean;
  }
): Promise<void> {
  const safeId = sanitizeFirestoreId(simId, 'exam');
  const path = `users/${uid}/examSimulations/${safeId}`;
  try {
    const updatePayload: Record<string, unknown> = {};
    if (typeof patch.obtainedMarks === 'number') {
      updatePayload.obtainedMarks = Math.max(0, Math.min(200, patch.obtainedMarks));
    }
    if (typeof patch.percentage === 'number') {
      updatePayload.percentage = Math.max(0, Math.min(100, patch.percentage));
    }
    if (Array.isArray(patch.weakChapters)) {
      updatePayload.weakChapters = patch.weakChapters.map(String).slice(0, 25);
    }
    if (typeof patch.writtenObtainedMarks === 'number') {
      updatePayload.writtenObtainedMarks = Math.max(0, Math.min(200, patch.writtenObtainedMarks));
    }
    if (typeof patch.writtenCheckedCount === 'number') {
      updatePayload.writtenCheckedCount = Math.max(0, Math.min(50, patch.writtenCheckedCount));
    }
    if (typeof patch.grade === 'string' && patch.grade.trim()) {
      updatePayload.grade = clampStr(patch.grade, 12);
    }
    if (typeof patch.passed === 'boolean') {
      updatePayload.passed = patch.passed;
    }
    if (typeof patch.isEstimatedScore === 'boolean') {
      updatePayload.isEstimatedScore = patch.isEstimatedScore;
    }
    if (Object.keys(updatePayload).length === 0) return;
    await updateDoc(doc(db, 'users', uid, 'examSimulations', safeId), updatePayload);
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createStudySessionCloud(uid: string, sess: StudySessionLog): Promise<void> {
  const safeId = sanitizeFirestoreId(sess.id, 'sess');
  const path = `users/${uid}/studySessions/${safeId}`;
  try {
    const parentReady = await ensureUserDocExists(uid);
    if (!parentReady) return;
    await setDoc(doc(db, 'users', uid, 'studySessions', safeId), {
      id: safeId,
      ownerId: uid,
      date: clampStr(sess.date, 40, new Date().toISOString().slice(0, 10)),
      subject: clampStr(sess.subject, 40, 'biology'),
      minutes: Math.max(1, Math.min(720, Number(sess.minutes) || 5)),
      activity: clampStr(sess.activity, 200, 'Study Session'),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadConversationsCloud(uid: string): Promise<AiConversationThread[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        const msgs = Array.isArray(x.messages)
          ? x.messages.map((m: Record<string, unknown>, idx: number) => ({
              id: `${d.id}-m-${idx}`,
              role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
              content: String(m.content || ''),
              timestamp: String(m.createdAt || tsToIso(x.updatedAt)),
              source: (m.source === 'error' ? 'error' : 'gemini') as 'gemini' | 'error',
            }))
          : [];
        return {
          id: d.id,
          title: String(x.title || 'New Study Chat'),
          subject: (x.subject as TutorSubjectId) || 'biology',
          classLevel: (x.classLevel as ClassLevel | 'general') || '10',
          updatedAt: tsToIso(x.updatedAt),
          messages: msgs,
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveConversationCloud(uid: string, thread: AiConversationThread): Promise<void> {
  const safeId = sanitizeFirestoreId(thread.id, 'thread');
  const path = `users/${uid}/conversations/${safeId}`;
  try {
    const parentReady = await ensureUserDocExists(uid);
    if (!parentReady) return;
    const ref = doc(db, 'users', uid, 'conversations', safeId);
    const existingSnap = await getDoc(ref);
    const cleanMessages = thread.messages
      .filter((m) => m.id !== 'welcome-ai')
      .slice(-80)
      .map((m) => ({
        role: m.role,
        content: clampStr(m.content, 8000),
        createdAt: m.timestamp,
        source: m.source || 'gemini',
      }));
    const safeClassLevel = thread.classLevel === '9' || thread.classLevel === '10' ? thread.classLevel : 'general';
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        title: clampStr(thread.title, 160, 'Study Chat'),
        subject: clampStr(thread.subject, 40, 'biology'),
        classLevel: safeClassLevel,
        messages: cleanMessages,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clampStr(thread.title, 160, 'Study Chat'),
        subject: clampStr(thread.subject, 40, 'biology'),
        classLevel: safeClassLevel,
        messages: cleanMessages,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteConversationCloud(uid: string, threadId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(threadId, 'thread');
  const path = `users/${uid}/conversations/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', safeId));
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchPublishedDynamicContent(includeUnpublished = false) {
  const queryCol = async <T,>(colName: string, maxDocs = 100): Promise<T[]> => {
    try {
      const colRef = collection(db, colName);
      const q = includeUnpublished
        ? query(colRef, limit(maxDocs))
        : query(colRef, where('contentStatus', '==', 'published'), limit(maxDocs));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
    } catch (err) {
      if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.LIST, colName);
      return [];
    }
  };

  const [
    papers,
    textbooks,
    uploadedNotes,
    customSubjects,
    customChapters,
    adminNotes,
    shortLongQuestions,
    adminMcqs,
    adminDiagrams,
    chapterResources,
    diagramNotes,
    dailyOverridesArr,
    serverContent,
    serverPapersRes,
  ] = await Promise.all([
    queryCol<PastPaper>('papers', 150),
    queryCol<TextbookRecord>('textbooks', 100),
    queryCol<UploadedNotePdf>('uploadedNotes', 100),
    queryCol<SubjectMetaItem>('customSubjects', 50),
    queryCol<ChapterInfo>('customChapters', 100),
    queryCol<AdminStructuredNote>('adminNotes', 100),
    queryCol<SolvedQuestion>('shortLongQuestions', 100),
    queryCol<MCQQuestion>('adminMcqs', 150),
    queryCol<ScienceDiagram>('adminDiagrams', 60),
    queryCol<ChapterResourceItem>('chapterResources', 100),
    queryCol<{ id: string; diagramId: string; title: string; content: string }>('diagramNotes', 100),
    queryCol<{ id: string; date: string; title?: string; questionIds: string[] }>('dailyChallengeOverrides', 30),
    fetch('/api/content')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetch('/api/papers')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);

  const mergeById = <T extends { id: string }>(primary: T[], secondary: T[]): T[] => {
    const map = new Map<string, T>();
    for (const item of secondary) {
      if (item && typeof item.id === 'string') map.set(item.id, item);
    }
    for (const item of primary) {
      if (item && typeof item.id === 'string') map.set(item.id, item);
    }
    return Array.from(map.values());
  };

  const mergedPapers = mergeById(
    papers,
    Array.isArray(serverPapersRes?.papers) ? (serverPapersRes.papers as PastPaper[]) : []
  );
  const mergedTextbooks = mergeById(
    textbooks,
    Array.isArray(serverContent?.textbooks) ? (serverContent.textbooks as TextbookRecord[]) : []
  );
  const mergedUploadedNotes = mergeById(
    uploadedNotes,
    Array.isArray(serverContent?.uploadedNotes) ? (serverContent.uploadedNotes as UploadedNotePdf[]) : []
  );

  const mergedCustomSubjects = mergeById(
    customSubjects,
    Array.isArray(serverContent?.customSubjects) ? (serverContent.customSubjects as SubjectMetaItem[]) : []
  );
  const mergedCustomChapters = mergeById(
    customChapters,
    Array.isArray(serverContent?.customChapters) ? (serverContent.customChapters as ChapterInfo[]) : []
  );
  const mergedAdminNotes = mergeById(
    adminNotes,
    Array.isArray(serverContent?.adminNotes) ? (serverContent.adminNotes as AdminStructuredNote[]) : []
  );
  const mergedShortLong = mergeById(
    shortLongQuestions,
    Array.isArray(serverContent?.shortLongQuestions) ? (serverContent.shortLongQuestions as SolvedQuestion[]) : []
  );
  const mergedAdminMcqs = mergeById(
    adminMcqs,
    Array.isArray(serverContent?.adminMcqs) ? (serverContent.adminMcqs as MCQQuestion[]) : []
  );
  const mergedAdminDiagrams = mergeById(
    adminDiagrams,
    Array.isArray(serverContent?.adminDiagrams) ? (serverContent.adminDiagrams as ScienceDiagram[]) : []
  );
  const mergedChapterResources = mergeById(
    chapterResources,
    Array.isArray(serverContent?.chapterResources) ? (serverContent.chapterResources as ChapterResourceItem[]) : []
  );
  const mergedDiagramNotes = mergeById(
    diagramNotes,
    Array.isArray(serverContent?.diagramNotes)
      ? (serverContent.diagramNotes as Array<{ id: string; diagramId: string; title: string; content: string }>)
      : []
  );

  let platformSettings: {
    platformAnnouncement: string;
    allowStudentUploads: boolean;
    maintenanceNotice: string;
    xpPerChapter?: number;
    xpPerQuizCorrect?: number;
    xpPerDailyCorrect?: number;
    achievementRules?: unknown[];
    updatedAt: string;
  } | null = null;

  try {
    const settingsSnap = await getDoc(doc(db, 'platformSettings', 'public'));
    if (settingsSnap.exists()) {
      const s = settingsSnap.data();
      platformSettings = {
        platformAnnouncement: String(s.platformAnnouncement || ''),
        allowStudentUploads: Boolean(s.allowStudentUploads ?? true),
        maintenanceNotice: String(s.maintenanceNotice || ''),
        xpPerChapter: typeof s.xpPerChapter === 'number' ? s.xpPerChapter : undefined,
        xpPerQuizCorrect: typeof s.xpPerQuizCorrect === 'number' ? s.xpPerQuizCorrect : undefined,
        xpPerDailyCorrect: typeof s.xpPerDailyCorrect === 'number' ? s.xpPerDailyCorrect : undefined,
        achievementRules: Array.isArray(s.achievementRules) ? s.achievementRules : undefined,
        updatedAt: tsToIso(s.updatedAt),
      };
    }
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.GET, 'platformSettings/public');
  }

  if (!platformSettings && serverContent?.gamificationConfig) {
    const g = serverContent.gamificationConfig as Record<string, unknown>;
    platformSettings = {
      platformAnnouncement: '',
      allowStudentUploads: true,
      maintenanceNotice: '',
      xpPerChapter: typeof g.xpPerChapter === 'number' ? g.xpPerChapter : undefined,
      xpPerQuizCorrect: typeof g.xpPerQuizCorrect === 'number' ? g.xpPerQuizCorrect : undefined,
      xpPerDailyCorrect: typeof g.xpPerDailyCorrect === 'number' ? g.xpPerDailyCorrect : undefined,
      achievementRules: Array.isArray(g.achievementRules) ? g.achievementRules : undefined,
      updatedAt: new Date().toISOString(),
    };
  }

  const dailyChallengeOverrides: Record<string, { date: string; title?: string; questionIds: string[] }> = {};
  if (serverContent?.dailyChallengeOverrides && typeof serverContent.dailyChallengeOverrides === 'object') {
    for (const [k, v] of Object.entries(
      serverContent.dailyChallengeOverrides as Record<string, { date?: string; title?: string; questionIds?: string[] }>
    )) {
      if (v && Array.isArray(v.questionIds)) {
        dailyChallengeOverrides[k] = {
          date: v.date || k,
          title: v.title,
          questionIds: v.questionIds,
        };
      }
    }
  }
  for (const ov of dailyOverridesArr) {
    dailyChallengeOverrides[ov.date || ov.id] = {
      date: ov.date || ov.id,
      title: ov.title,
      questionIds: Array.isArray(ov.questionIds) ? ov.questionIds : [],
    };
  }

  return {
    papers: mergedPapers,
    textbooks: mergedTextbooks,
    uploadedNotes: mergedUploadedNotes,
    customSubjects: mergedCustomSubjects,
    customChapters: mergedCustomChapters,
    adminNotes: mergedAdminNotes,
    shortLongQuestions: mergedShortLong,
    adminMcqs: mergedAdminMcqs,
    adminDiagrams: mergedAdminDiagrams,
    chapterResources: mergedChapterResources,
    diagramNotes: mergedDiagramNotes,
    dailyChallengeOverrides,
    platformSettings,
  };
}

export async function submitContactMessageToFirestore(input: {
  name: string;
  email: string;
  message: string;
}): Promise<void> {
  const id = sanitizeFirestoreId(`msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, 'msg');
  const path = `contactMessages/${id}`;
  try {
    await setDoc(doc(db, 'contactMessages', id), {
      name: clampStr(input.name, 100, 'Anonymous'),
      email: clampStr(input.email, 160, 'unknown@example.com'),
      message: clampStr(input.message, 3000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function publishPaperToFirestore(
  uid: string,
  paper: Omit<PastPaper, 'id' | 'createdAt'> & { id?: string }
): Promise<PastPaper> {
  const id = sanitizeFirestoreId(paper.id || `paper-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'paper');
  const path = `papers/${id}`;
  const nowIso = new Date().toISOString();
  const payload = {
    id,
    ownerId: uid,
    title: clampStr(paper.title, 200, 'Past Paper'),
    subject: clampStr(paper.subject, 40, 'biology'),
    classLevel: paper.classLevel === '9' ? '9' : '10',
    board: clampStr(paper.board, 80, 'BISE Hyderabad'),
    year: Math.max(2000, Math.min(2035, Number(paper.year) || 2024)),
    examType: clampStr(paper.examType, 60, 'Annual Past Paper'),
    verificationStatus: clampStr(paper.verificationStatus, 40, 'independent-archive'),
    sourceLabel: clampStr(paper.sourceLabel, 120, 'Uploaded PDF'),
    description: clampStr(paper.description, 2000, 'Uploaded Sindh Board past paper PDF.'),
    ...(paper.url ? { url: clampStr(paper.url, 500) } : {}),
    ...(paper.fileName ? { fileName: clampStr(paper.fileName, 200) } : {}),
    ...(paper.storedFileName ? { storedFileName: clampStr(paper.storedFileName, 240) } : {}),
    ...(typeof paper.fileSizeBytes === 'number' ? { fileSizeBytes: Math.max(0, paper.fileSizeBytes) } : {}),
    ...(typeof paper.pageCount === 'number' ? { pageCount: Math.max(0, Math.min(5000, paper.pageCount)) } : {}),
    ...(paper.extractedText ? { extractedText: clampStr(paper.extractedText, 24000) } : {}),
    ...(paper.extractedSnippet ? { extractedSnippet: clampStr(paper.extractedSnippet, 1000) } : {}),
    ...(paper.fileHash ? { fileHash: clampStr(paper.fileHash, 128) } : {}),
    ...(paper.jobId ? { jobId: clampStr(paper.jobId, 128) } : {}),
    isUploaded: Boolean(paper.isUploaded ?? true),
    language: paper.language || 'English',
    solutionStatus: paper.solutionStatus || 'Unsolved',
    isRepeated: Boolean(paper.isRepeated),
    contentStatus: (paper.contentStatus || 'published') as ContentStatus,
    tags: (paper.tags || []).map((x) => clampStr(x, 40)).filter(Boolean).slice(0, 12),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'papers', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return {
    ...paper,
    id,
    createdAt: nowIso,
  } as PastPaper;
}

export async function publishTextbookToFirestore(
  uid: string,
  book: Omit<TextbookRecord, 'id' | 'updatedAt'> & { id?: string }
): Promise<TextbookRecord> {
  const id = sanitizeFirestoreId(book.id || `tb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'tb');
  const path = `textbooks/${id}`;
  const nowIso = new Date().toISOString();
  const payload = {
    id,
    ownerId: uid,
    title: clampStr(book.title, 200, 'STBB Textbook'),
    titleUr: clampStr(book.titleUr || book.title, 200),
    subject: clampStr(book.subject, 40, 'biology'),
    classLevel: book.classLevel === '9' ? '9' : '10',
    board: clampStr(book.board || 'Sindh Textbook Board', 80),
    edition: clampStr(book.edition || 'STBB Edition', 120),
    language: book.language || 'English',
    description: clampStr(book.description, 2000, 'Sindh Textbook Board PDF book.'),
    ...(book.pdfUrl ? { pdfUrl: clampStr(book.pdfUrl, 500) } : {}),
    ...(book.officialPortalUrl ? { officialPortalUrl: clampStr(book.officialPortalUrl, 500) } : {}),
    ...(book.fileName ? { fileName: clampStr(book.fileName, 200) } : {}),
    ...(book.storedFileName ? { storedFileName: clampStr(book.storedFileName, 240) } : {}),
    ...(typeof book.fileSizeBytes === 'number' ? { fileSizeBytes: Math.max(0, book.fileSizeBytes) } : {}),
    ...(typeof book.pageCount === 'number' ? { pageCount: Math.max(0, Math.min(5000, book.pageCount)) } : {}),
    ...(book.extractedText ? { extractedText: clampStr(book.extractedText, 24000) } : {}),
    ...(book.extractedSnippet ? { extractedSnippet: clampStr(book.extractedSnippet, 1000) } : {}),
    ...(book.fileHash ? { fileHash: clampStr(book.fileHash, 128) } : {}),
    ...(book.jobId ? { jobId: clampStr(book.jobId, 128) } : {}),
    chaptersList: (book.chaptersList || []).map((x) => clampStr(x, 160)).filter(Boolean).slice(0, 40),
    definitions: (book.definitions || []).slice(0, 40),
    exercisesCount: Math.max(0, Math.min(100, Number(book.exercisesCount) || 0)),
    availability: book.availability || 'uploaded-pdf',
    contentStatus: (book.contentStatus || 'published') as ContentStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'textbooks', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return {
    ...book,
    id,
    updatedAt: nowIso,
  } as TextbookRecord;
}

export async function publishUploadedNoteToFirestore(
  uid: string,
  note: Omit<UploadedNotePdf, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<UploadedNotePdf> {
  const id = sanitizeFirestoreId(note.id || `unote-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'unote');
  const path = `uploadedNotes/${id}`;
  const nowIso = new Date().toISOString();
  const payload = {
    id,
    ownerId: uid,
    title: clampStr(note.title, 200, 'Study Notes PDF'),
    subject: clampStr(note.subject, 40, 'biology'),
    classLevel: note.classLevel === '9' ? '9' : '10',
    chapter: clampStr(note.chapter || 'General Notes', 120),
    board: clampStr(note.board || 'Sindh Textbook Board', 80),
    year: Math.max(2000, Math.min(2035, Number(note.year) || 2024)),
    language: note.language || 'English',
    description: clampStr(note.description || 'Sindh Board Study Notes PDF', 2000),
    pdfUrl: clampStr(note.pdfUrl, 500),
    fileName: clampStr(note.fileName, 200),
    ...(note.storedFileName ? { storedFileName: clampStr(note.storedFileName, 240) } : {}),
    ...(typeof note.fileSizeBytes === 'number' ? { fileSizeBytes: Math.max(0, note.fileSizeBytes) } : {}),
    ...(typeof note.pageCount === 'number' ? { pageCount: Math.max(0, Math.min(5000, note.pageCount)) } : {}),
    ...(note.extractedText ? { extractedText: clampStr(note.extractedText, 24000) } : {}),
    ...(note.extractedSnippet ? { extractedSnippet: clampStr(note.extractedSnippet, 1000) } : {}),
    ...(note.fileHash ? { fileHash: clampStr(note.fileHash, 128) } : {}),
    ...(note.jobId ? { jobId: clampStr(note.jobId, 128) } : {}),
    contentStatus: (note.contentStatus || 'published') as ContentStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'uploadedNotes', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
  return {
    ...note,
    id,
    createdAt: nowIso,
    updatedAt: nowIso,
  } as UploadedNotePdf;
}

export async function syncPdfJobToFirestore(uid: string, job: PdfUploadJob): Promise<void> {
  const safeId = sanitizeFirestoreId(job.id, 'pdfjob');
  const path = `pdfUploadJobs/${safeId}`;
  try {
    const ref = doc(db, 'pdfUploadJobs', safeId);
    const snap = await getDoc(ref);
    const payload = {
      id: safeId,
      ownerId: uid,
      fileName: clampStr(job.fileName, 240, 'document.pdf'),
      ...(job.storedFileName ? { storedFileName: clampStr(job.storedFileName, 240) } : {}),
      ...(job.pdfUrl ? { pdfUrl: clampStr(job.pdfUrl, 500) } : {}),
      fileSizeBytes: Math.max(0, Number(job.fileSizeBytes) || 0),
      totalChunks: Math.max(1, Math.min(1000, Number(job.totalChunks) || 1)),
      uploadedBytes: Math.max(0, Number(job.uploadedBytes) || 0),
      ...(job.fingerprint ? { fingerprint: clampStr(job.fingerprint, 240) } : {}),
      ...(job.fileHash ? { fileHash: clampStr(job.fileHash, 128) } : {}),
      status: job.status,
      ...(job.detectedType ? { detectedType: job.detectedType } : {}),
      ...(job.detectedClass ? { detectedClass: job.detectedClass } : {}),
      ...(job.detectedSubject ? { detectedSubject: clampStr(job.detectedSubject, 40) } : {}),
      ...(typeof job.detectedYear === 'number'
        ? { detectedYear: Math.max(2000, Math.min(2035, job.detectedYear)) }
        : {}),
      ...(typeof job.pageCount === 'number' ? { pageCount: Math.max(0, Math.min(5000, job.pageCount)) } : {}),
      ...(job.extractedSnippet ? { extractedSnippet: clampStr(job.extractedSnippet, 1000) } : {}),
      ...(job.publishedDocId ? { publishedDocId: clampStr(job.publishedDocId, 128) } : {}),
      ...(job.publishedCollection ? { publishedCollection: job.publishedCollection } : {}),
      retryCount: Math.max(0, Math.min(20, Number(job.retryCount) || 0)),
      ...(job.errorMessage ? { errorMessage: clampStr(job.errorMessage, 1000) } : {}),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }
}

export async function deletePdfJobFromFirestore(jobId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(jobId, 'pdfjob');
  const path = `pdfUploadJobs/${safeId}`;
  try {
    await deleteDoc(doc(db, 'pdfUploadJobs', safeId));
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }
}

export async function checkFirebaseAdminStatus(
  uid: string
): Promise<{ isAdmin: boolean; method: 'custom-claim' | 'email-allowlist' | 'none' }> {
  if (!uid) return { isAdmin: false, method: 'none' };
  try {
    const user = auth.currentUser;
    if (!user || user.uid !== uid || !user.emailVerified) {
      return { isAdmin: false, method: 'none' };
    }
    const tokenResult = await user.getIdTokenResult();
    if (tokenResult.claims?.admin === true) {
      return { isAdmin: true, method: 'custom-claim' };
    }
    const res = await fetch('/api/auth/admin-check', {
      headers: { Authorization: `Bearer ${tokenResult.token}` },
    });
    if (!res.ok) return { isAdmin: false, method: 'none' };
    const data = (await res.json()) as {
      isAdmin?: boolean;
      method?: 'custom-claim' | 'email-allowlist' | 'none';
    };
    return {
      isAdmin: Boolean(data.isAdmin),
      method: data.isAdmin ? data.method || 'email-allowlist' : 'none',
    };
  } catch {
    return { isAdmin: false, method: 'none' };
  }
}

export async function checkIsFirebaseAdmin(uid: string): Promise<boolean> {
  const status = await checkFirebaseAdminStatus(uid);
  return status.isAdmin;
}

export async function fetchAdminOverviewFirestore() {
  const [usersSnap, msgSnap, dyn] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(100))).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'users');
      return null;
    }),
    getDocs(query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc'), limit(60))).catch(() => null),
    fetchPublishedDynamicContent(true),
  ]);

  const users = usersSnap
    ? usersSnap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          email: String(x.email || ''),
          name: String(x.name || 'Student'),
          classLevel: String(x.classLevel || '10'),
          board: String(x.board || 'BISE Hyderabad'),
          createdAt: tsToIso(x.createdAt),
        };
      })
    : [];

  let totalQuizResults = 0;
  let totalSavedNotes = 0;
  let totalStudyMinutes = 0;
  let totalConversations = 0;
  let activeLearners = 0;

  await Promise.all(
    users.slice(0, 30).map(async (u) => {
      try {
        const [qSnap, nSnap, sSnap, cSnap] = await Promise.all([
          getDocs(query(collection(db, 'users', u.id, 'quizAttempts'), where('ownerId', '==', u.id), limit(50))),
          getDocs(query(collection(db, 'users', u.id, 'notes'), where('ownerId', '==', u.id), limit(50))),
          getDocs(query(collection(db, 'users', u.id, 'studySessions'), where('ownerId', '==', u.id), limit(50))),
          getDocs(query(collection(db, 'users', u.id, 'conversations'), where('ownerId', '==', u.id), limit(50))),
        ]);
        totalQuizResults += qSnap.size;
        totalSavedNotes += nSnap.size;
        totalConversations += cSnap.size;
        const userMinutes = sSnap.docs.reduce((sum, sDoc) => sum + (Number(sDoc.data().minutes) || 0), 0);
        totalStudyMinutes += userMinutes;
        if (qSnap.size > 0 || nSnap.size > 0 || sSnap.size > 0 || cSnap.size > 0) {
          activeLearners += 1;
        }
      } catch {
        // Skip unreadable user subcollection cleanly
      }
    })
  );

  const contactMessages = msgSnap
    ? msgSnap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          name: String(x.name || ''),
          email: String(x.email || ''),
          message: String(x.message || ''),
          createdAt: tsToIso(x.createdAt),
        };
      })
    : [];

  return {
    users,
    contactMessages,
    dyn,
    studentActivity: {
      totalQuizResults,
      totalSavedNotes,
      activeLearners,
      totalStudyMinutes,
      totalConversations,
    },
  };
}

export async function adminUpsertCuratedDoc(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>
): Promise<void> {
  const safeId = sanitizeFirestoreId(docId, collectionName);
  const path = `${collectionName}/${safeId}`;
  try {
    const ref = doc(db, collectionName, safeId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ...data,
        id: safeId,
        contentStatus: (data.contentStatus as ContentStatus) || 'published',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...data,
        id: safeId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminUpdateDocFields(
  collectionName: string,
  docId: string,
  patch: Record<string, unknown>
): Promise<void> {
  const safeId = sanitizeFirestoreId(docId, collectionName);
  const path = `${collectionName}/${safeId}`;
  try {
    await updateDoc(doc(db, collectionName, safeId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteCuratedDoc(collectionName: string, docId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(docId, collectionName);
  const path = `${collectionName}/${safeId}`;
  try {
    await deleteDoc(doc(db, collectionName, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminSavePlatformSettings(payload: {
  platformAnnouncement: string;
  allowStudentUploads: boolean;
  maintenanceNotice: string;
  xpPerChapter?: number;
  xpPerQuizCorrect?: number;
  xpPerDailyCorrect?: number;
  achievementRules?: unknown[];
}): Promise<void> {
  const path = 'platformSettings/public';
  try {
    await setDoc(
      doc(db, 'platformSettings', 'public'),
      {
        platformAnnouncement: clampStr(payload.platformAnnouncement, 500),
        allowStudentUploads: Boolean(payload.allowStudentUploads),
        maintenanceNotice: clampStr(payload.maintenanceNotice, 500),
        ...(typeof payload.xpPerChapter === 'number' ? { xpPerChapter: payload.xpPerChapter } : {}),
        ...(typeof payload.xpPerQuizCorrect === 'number' ? { xpPerQuizCorrect: payload.xpPerQuizCorrect } : {}),
        ...(typeof payload.xpPerDailyCorrect === 'number' ? { xpPerDailyCorrect: payload.xpPerDailyCorrect } : {}),
        ...(Array.isArray(payload.achievementRules) ? { achievementRules: payload.achievementRules.slice(0, 30) } : {}),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
