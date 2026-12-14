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
import { clampStr, db, handleFirestoreError, OperationType, sanitizeFirestoreId } from './firebase';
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
    msg.includes('client is offline') ||
    msg.includes('network') ||
    msg.includes('failed to get document because the client is offline')
  );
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
): Promise<{ workspace: CloudUserWorkspace | null; subcollections: CloudSubcollections; existed: boolean }> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  let existed = false;
  let workspace: CloudUserWorkspace | null = null;

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      existed = true;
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

  return { workspace, subcollections, existed };
}

export async function saveCompactUserWorkspace(user: User, state: CloudUserWorkspace): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, buildCompactUserPayload(user, state, true));
    } else {
      await updateDoc(ref, buildCompactUserPayload(user, state, false));
    }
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
    const ref = doc(db, 'users', uid, 'notes', safeId);
    const payload = {
      id: safeId,
      ownerId: uid,
      title: clampStr(note.title, 180, 'Study Note'),
      subject: clampStr(note.subject, 40, 'biology'),
      classLevel: note.classLevel === '9' ? '9' : '10',
      chapter: clampStr(note.chapter || '', 120),
      folder: clampStr(note.folder || 'General', 80),
      tags: (note.tags || []).map((x) => clampStr(x, 40)).filter(Boolean).slice(0, 15),
      content: clampStr(note.content, 20000),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    } else {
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

export async function upsertStudyTaskCloud(uid: string, task: StudyTask, isNew: boolean): Promise<void> {
  const safeId = sanitizeFirestoreId(task.id, 'task');
  const path = `users/${uid}/tasks/${safeId}`;
  try {
    const ref = doc(db, 'users', uid, 'tasks', safeId);
    if (isNew) {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        title: clampStr(task.title, 200, 'Study Task'),
        subject: clampStr(task.subject, 40, 'biology'),
        dueDate: clampStr(task.dueDate, 32, new Date().toISOString().slice(0, 10)),
        completed: Boolean(task.completed),
        priority: task.priority || 'medium',
        source: task.source || 'manual',
        ...(task.notes ? { notes: clampStr(task.notes, 2000) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clampStr(task.title, 200, 'Study Task'),
        subject: clampStr(task.subject, 40, 'biology'),
        dueDate: clampStr(task.dueDate, 32),
        completed: Boolean(task.completed),
        priority: task.priority || 'medium',
        ...(task.notes ? { notes: clampStr(task.notes, 2000) } : {}),
        updatedAt: serverTimestamp(),
      });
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
    await setDoc(doc(db, 'users', uid, 'quizAttempts', safeId), {
      id: safeId,
      ownerId: uid,
      date: clampStr(attempt.date, 40),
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
    await setDoc(doc(db, 'users', uid, 'shortLongAttempts', safeId), {
      id: safeId,
      ownerId: uid,
      date: clampStr(attempt.date, 40),
      classLevel: attempt.classLevel === '9' ? '9' : '10',
      subject: clampStr(attempt.subject, 40, 'biology'),
      chapterId: clampStr(attempt.chapterId, 80),
      type: attempt.type === 'long' ? 'long' : 'short',
      questionId: clampStr(attempt.questionId, 128),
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

export async function createExamSimulationCloud(uid: string, sim: ExamSimulationAttempt): Promise<void> {
  const safeId = sanitizeFirestoreId(sim.id, 'exam');
  const path = `users/${uid}/examSimulations/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'examSimulations', safeId), {
      id: safeId,
      ownerId: uid,
      date: clampStr(sim.date, 40),
      classLevel: sim.classLevel === '9' ? '9' : '10',
      subject: clampStr(sim.subject, 40, 'biology'),
      board: clampStr(sim.board, 80, 'BISE Hyderabad'),
      totalMarks: Math.max(1, Math.min(150, Number(sim.totalMarks) || 75)),
      obtainedMarks: Math.max(0, Math.min(150, Number(sim.obtainedMarks) || 0)),
      percentage: Math.max(0, Math.min(100, Number(sim.percentage) || 0)),
      durationSeconds: Math.max(0, Math.min(86400, Number(sim.durationSeconds) || 0)),
      mcqCount: Math.max(0, Math.min(100, Number(sim.mcqCount) || 0)),
      shortCount: Math.max(0, Math.min(50, Number(sim.shortCount) || 0)),
      longCount: Math.max(0, Math.min(20, Number(sim.longCount) || 0)),
      weakChapters: (sim.weakChapters || []).map(String).slice(0, 25),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (!isOfflineOrNetworkError(err)) handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createStudySessionCloud(uid: string, sess: StudySessionLog): Promise<void> {
  const safeId = sanitizeFirestoreId(sess.id, 'sess');
  const path = `users/${uid}/studySessions/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'studySessions', safeId), {
      id: safeId,
      ownerId: uid,
      date: clampStr(sess.date, 40),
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
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: safeId,
        ownerId: uid,
        title: clampStr(thread.title, 160, 'Study Chat'),
        subject: clampStr(thread.subject, 40, 'biology'),
        classLevel: thread.classLevel || '10',
        messages: cleanMessages,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: clampStr(thread.title, 160, 'Study Chat'),
        subject: clampStr(thread.subject, 40, 'biology'),
        classLevel: thread.classLevel || '10',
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
    customSubjects,
    customChapters,
    adminNotes,
    shortLongQuestions,
    adminMcqs,
    adminDiagrams,
    chapterResources,
    diagramNotes,
    dailyOverridesArr,
  ] = await Promise.all([
    queryCol<PastPaper>('papers', 150),
    queryCol<TextbookRecord>('textbooks', 100),
    queryCol<SubjectMetaItem>('customSubjects', 50),
    queryCol<ChapterInfo>('customChapters', 100),
    queryCol<AdminStructuredNote>('adminNotes', 100),
    queryCol<SolvedQuestion>('shortLongQuestions', 100),
    queryCol<MCQQuestion>('adminMcqs', 150),
    queryCol<ScienceDiagram>('adminDiagrams', 60),
    queryCol<ChapterResourceItem>('chapterResources', 100),
    queryCol<{ id: string; diagramId: string; title: string; content: string }>('diagramNotes', 100),
    queryCol<{ id: string; date: string; title?: string; questionIds: string[] }>('dailyChallengeOverrides', 30),
  ]);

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

  const dailyChallengeOverrides: Record<string, { date: string; title?: string; questionIds: string[] }> = {};
  for (const ov of dailyOverridesArr) {
    dailyChallengeOverrides[ov.date || ov.id] = {
      date: ov.date || ov.id,
      title: ov.title,
      questionIds: Array.isArray(ov.questionIds) ? ov.questionIds : [],
    };
  }

  return {
    papers,
    textbooks,
    customSubjects,
    customChapters,
    adminNotes,
    shortLongQuestions,
    adminMcqs,
    adminDiagrams,
    chapterResources,
    diagramNotes,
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
    sourceLabel: clampStr(paper.sourceLabel, 120, 'Student Uploaded PDF'),
    description: clampStr(paper.description, 2000, 'Uploaded Sindh Board past paper PDF.'),
    ...(paper.url ? { url: clampStr(paper.url, 500) } : {}),
    ...(paper.fileName ? { fileName: clampStr(paper.fileName, 200) } : {}),
    ...(typeof paper.fileSizeBytes === 'number' ? { fileSizeBytes: Math.max(0, paper.fileSizeBytes) } : {}),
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
    ...(book.fileName ? { fileName: clampStr(book.fileName, 200) } : {}),
    ...(typeof book.fileSizeBytes === 'number' ? { fileSizeBytes: Math.max(0, book.fileSizeBytes) } : {}),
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

export async function checkIsFirebaseAdmin(uid: string): Promise<boolean> {
  if (!uid) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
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

  return { users, contactMessages, dyn };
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
