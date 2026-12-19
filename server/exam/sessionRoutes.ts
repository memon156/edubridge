import crypto from 'crypto';
import type { Express } from 'express';
import {
  buildExamPaperAssembly,
  calculateBiseGrade,
  getSubjectExamBlueprint,
  nextAdaptiveDifficulty,
  selectAdaptiveMcq,
  type ExamDifficultyMode,
} from '../../src/data/examBlueprints';
import type {
  BoardExamMode,
  BoardName,
  ClassLevel,
  MCQQuestion,
  QuestionDifficulty,
  SolvedQuestion,
  SubjectId,
} from '../../src/types/edu';
import {
  resolveScheduleStatus,
  sanitizeMcqForStudent,
  sanitizeQaForStudent,
  type MergedContentLoader,
  type SessionStoreHandle,
} from './helpers';
import { VALID_EXAM_MODES, type ExamEngineDeps, type ExamSessionRecord } from './types';

export function registerExamSessionRoutes(
  app: Express,
  deps: ExamEngineDeps,
  getMergedContent: MergedContentLoader,
  sessionStore: SessionStoreHandle
): void {
  const { sessions, persistSessions } = sessionStore;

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

    const chosenShorts = Array.isArray(selectedShortIds)
      ? selectedShortIds.map(String)
      : session.shorts.slice(0, session.shortAttemptTarget).map((q) => q.id);
    const chosenLongs = Array.isArray(selectedLongIds)
      ? selectedLongIds.map(String)
      : session.longs.slice(0, session.longAttemptTarget).map((q) => q.id);
    const shortMaxMarks = session.shorts
      .filter((q) => chosenShorts.includes(q.id))
      .reduce((s, q) => s + q.marks, 0);
    const longMaxMarks = session.longs
      .filter((q) => chosenLongs.includes(q.id))
      .reduce((s, q) => s + q.marks, 0);
    const totalPaperMarks = mcqTotalMarks + shortMaxMarks + longMaxMarks;

    const writtenMap =
      writtenAnswers && typeof writtenAnswers === 'object' ? (writtenAnswers as Record<string, string>) : {};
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
}
