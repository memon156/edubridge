import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Flag,
  Loader2,
  Play,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DailyChallengeCard } from '../../components/DailyChallengeCard';
import { RichMessageRenderer } from '../../components/RichMessageRenderer';
import { ScientificSvgRenderer } from '../../components/ScientificSvgRenderer';
import { useEdu } from '../../context/EduContext';
import type {
  ClassLevel,
  DiagramAnnotation,
  MCQQuestion,
  SolvedQuestion,
  SubjectId,
} from '../../types/edu';

type HubMode = 'mcq' | 'short' | 'long' | 'exam-sim';
type McqScope = 'topic' | 'chapter' | 'subject' | 'full-book';

export const PracticeTestsPage: React.FC = () => {
  const {
    t,
    language,
    allSubjects,
    allChapters,
    allDiagrams,
    allMcqs,
    allSolvedQa,
    recordQuizAttempt,
    recordShortLongAttempt,
    recordExamSimAttempt,
    addTask,
    quizHistory,
    shortLongAttempts,
    examSimAttempts,
    pushNotification,
    profile,
  } = useEdu();

  const [hubMode, setHubMode] = useState<HubMode>('mcq');

  // MCQ & Filter State
  const [mcqScope, setMcqScope] = useState<McqScope>('subject');
  const [classFilter, setClassFilter] = useState<'all' | ClassLevel>(profile.classLevel || 'all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');
  const [chapterFilter, setChapterFilter] = useState<string>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'easy' | 'medium' | 'hard'>('all');
  const [questionCount, setQuestionCount] = useState<5 | 10 | 20 | 40>(10);
  const [timedMode, setTimedMode] = useState(true);
  const [instantFeedback, setInstantFeedback] = useState(true);
  const [boardImportantOnly, setBoardImportantOnly] = useState(false);

  const [activeQuestions, setActiveQuestions] = useState<MCQQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [plannerSent, setPlannerSent] = useState(false);
  const [diagramAnn, setDiagramAnn] = useState<DiagramAnnotation | null>(null);

  const [aiQuestions, setAiQuestions] = useState<MCQQuestion[]>([]);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState('');

  // Short & Long Written Practice State
  const [writtenSelectedId, setWrittenSelectedId] = useState<string>('');
  const [writtenAnswer, setWrittenAnswer] = useState<string>('');
  const [showModelAnswer, setShowModelAnswer] = useState(false);
  const [writtenSelfScore, setWrittenSelfScore] = useState<number>(80);
  const [writtenAiFeedback, setWrittenAiFeedback] = useState<string>('');
  const [writtenChecking, setWrittenChecking] = useState(false);
  const [writtenSavedToast, setWrittenSavedToast] = useState('');

  // Board Exam Simulation State
  const [simClass, setSimClass] = useState<ClassLevel>(profile.classLevel || '10');
  const [simSubject, setSimSubject] = useState<SubjectId>('biology');
  const [simDurationMins, setSimDurationMins] = useState<15 | 30 | 60>(30);
  const [simActive, setSimActive] = useState(false);
  const [simSubmitted, setSimSubmitted] = useState(false);
  const [simSecondsLeft, setSimSecondsLeft] = useState(0);
  const [simElapsedSeconds, setSimElapsedSeconds] = useState(0);
  const [simMcqs, setSimMcqs] = useState<MCQQuestion[]>([]);
  const [simShortQs, setSimShortQs] = useState<SolvedQuestion[]>([]);
  const [simLongQs, setSimLongQs] = useState<SolvedQuestion[]>([]);
  const [simMcqAnswers, setSimMcqAnswers] = useState<Record<string, number>>({});
  const [simFlagged, setSimFlagged] = useState<Record<string, boolean>>({});
  const [simWrittenAnswers, setSimWrittenAnswers] = useState<Record<string, string>>({});
  const [simWrittenSelfPct, setSimWrittenSelfPct] = useState<Record<string, number>>({});
  const [simPlannerSent, setSimPlannerSent] = useState(false);

  const combinedBank = useMemo(() => [...aiQuestions, ...allMcqs], [aiQuestions, allMcqs]);

  const availableSubjects = useMemo(() => {
    if (classFilter === 'all') return allSubjects;
    return allSubjects.filter((s) => s.classLevels.includes(classFilter));
  }, [allSubjects, classFilter]);

  const availableChapters = useMemo(() => {
    return allChapters.filter(
      (c) =>
        (classFilter === 'all' || c.classLevel === classFilter) &&
        (subjectFilter === 'all' || c.subject === subjectFilter)
    );
  }, [allChapters, classFilter, subjectFilter]);

  const availableTopics = useMemo(() => {
    const set = new Set<string>();
    combinedBank.forEach((q) => {
      if (classFilter !== 'all' && q.classLevel !== classFilter) return;
      if (subjectFilter !== 'all' && q.subject !== subjectFilter) return;
      if (chapterFilter !== 'all' && q.chapterId !== chapterFilter) return;
      if (q.topic) set.add(q.topic);
    });
    return Array.from(set).sort();
  }, [combinedBank, classFilter, subjectFilter, chapterFilter]);

  const matchingPool = useMemo(() => {
    return combinedBank.filter((q) => {
      if (classFilter !== 'all' && q.classLevel !== classFilter) return false;
      if (mcqScope !== 'full-book' && subjectFilter !== 'all' && q.subject !== subjectFilter) return false;
      if (mcqScope === 'full-book' && subjectFilter !== 'all' && q.subject !== subjectFilter) return false;
      if ((mcqScope === 'chapter' || mcqScope === 'topic') && chapterFilter !== 'all' && q.chapterId !== chapterFilter) {
        return false;
      }
      if (mcqScope === 'topic' && topicFilter !== 'all' && q.topic !== topicFilter) return false;
      if (difficultyFilter !== 'all' && q.difficulty !== difficultyFilter) return false;
      if (boardImportantOnly && !q.isBoardImportant) return false;
      return true;
    });
  }, [combinedBank, classFilter, mcqScope, subjectFilter, chapterFilter, topicFilter, difficultyFilter, boardImportantOnly]);

  const matchingWrittenPool = useMemo(() => {
    const targetType = hubMode === 'long' ? 'long' : 'short';
    return allSolvedQa.filter((item) => {
      if (item.type !== targetType) return false;
      if (classFilter !== 'all' && item.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
      if (chapterFilter !== 'all' && item.chapterId !== chapterFilter) return false;
      if (boardImportantOnly && !item.isBoardImportant) return false;
      return true;
    });
  }, [allSolvedQa, hubMode, classFilter, subjectFilter, chapterFilter, boardImportantOnly]);

  const activeWrittenQuestion = useMemo(() => {
    if (matchingWrittenPool.length === 0) return null;
    return matchingWrittenPool.find((q) => q.id === writtenSelectedId) || matchingWrittenPool[0];
  }, [matchingWrittenPool, writtenSelectedId]);

  const simAvailableSubjects = useMemo(
    () => allSubjects.filter((s) => s.classLevels.includes(simClass)),
    [allSubjects, simClass]
  );

  useEffect(() => {
    if (!simAvailableSubjects.some((s) => s.id === simSubject) && simAvailableSubjects.length > 0) {
      setSimSubject(simAvailableSubjects[0].id);
    }
  }, [simAvailableSubjects, simSubject]);

  const isQuizActive = activeQuestions.length > 0;

  // Standard MCQ Timer
  useEffect(() => {
    if (!isQuizActive || submitted) return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      if (timedMode) {
        setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isQuizActive, submitted, timedMode]);

  useEffect(() => {
    setDiagramAnn(null);
  }, [currentIndex]);

  useEffect(() => {
    if (isQuizActive && timedMode && !submitted && secondsLeft === 0 && elapsedSeconds > 0) {
      finalizeTest();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  // Board Simulation Timer
  useEffect(() => {
    if (!simActive || simSubmitted) return;
    const timer = window.setInterval(() => {
      setSimElapsedSeconds((s) => s + 1);
      setSimSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [simActive, simSubmitted]);

  useEffect(() => {
    if (simActive && !simSubmitted && simSecondsLeft === 0 && simElapsedSeconds > 0) {
      finalizeExamSimulation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simSecondsLeft]);

  function startTest(customPool?: MCQQuestion[]) {
    const source = customPool ?? matchingPool;
    if (source.length === 0) return;
    const targetCount = mcqScope === 'full-book' ? Math.min(40, source.length) : Math.min(questionCount, source.length);
    const shuffled = [...source].sort(() => Math.random() - 0.5).slice(0, targetCount);
    setActiveQuestions(shuffled);
    setCurrentIndex(0);
    setAnswers({});
    setFlaggedIds({});
    setSubmitted(false);
    setPlannerSent(false);
    setElapsedSeconds(0);
    setSecondsLeft(shuffled.length * 45);
  }

  function finalizeTest() {
    if (submitted) return;
    setSubmitted(true);
    let correct = 0;
    const missedIds: string[] = [];
    const weakTopicsSet = new Set<string>();
    const weakChaptersSet = new Set<string>();
    activeQuestions.forEach((q) => {
      if (answers[q.id] === q.correctIndex) {
        correct++;
      } else {
        missedIds.push(q.id);
        weakTopicsSet.add(q.topic);
        if (q.chapterTitle) weakChaptersSet.add(q.chapterTitle);
      }
    });
    const pct = Math.round((correct / activeQuestions.length) * 100);
    recordQuizAttempt({
      classLevel: classFilter,
      subject: subjectFilter,
      chapterId: chapterFilter === 'all' ? undefined : chapterFilter,
      totalQuestions: activeQuestions.length,
      correctCount: correct,
      percentage: pct,
      durationSeconds: Math.max(1, elapsedSeconds),
      timedMode,
      mode: mcqScope,
      missedQuestionIds: missedIds,
      weakTopics: Array.from(weakTopicsSet),
      weakChapters: Array.from(weakChaptersSet),
    });
  }

  function sendMissedToPlanner() {
    const missed = activeQuestions.filter((q) => answers[q.id] !== q.correctIndex);
    const due = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
    const groupedTopics = new Set<string>();
    missed.forEach((m) => {
      if (!groupedTopics.has(m.topic)) {
        groupedTopics.add(m.topic);
        addTask({
          title: `Revise ${m.topic} (${m.chapterTitle})`,
          subject: m.subject,
          dueDate: due,
          completed: false,
          priority: 'high',
          source: 'quiz-mistake',
          notes: m.explanation,
        });
      }
    });
    setPlannerSent(true);
    pushNotification({
      title: 'Weak Topics Added to Study Planner',
      message: `${groupedTopics.size} missed quiz topic(s) scheduled for revision.`,
      category: 'planner',
    });
  }

  async function generateAiMcqs() {
    setAiGenerating(true);
    setAiError('');
    try {
      const targetSubject = subjectFilter === 'all' ? 'biology' : subjectFilter;
      const targetClass = classFilter === 'all' ? profile.classLevel : classFilter;
      const chapObj = availableChapters.find((c) => c.id === chapterFilter);
      const res = await fetch('/api/ai/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classLevel: targetClass,
          subject: targetSubject,
          chapterTitle: chapObj?.title || 'Core Sindh Board Syllabus',
          count: 5,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'AI generation unavailable.');
        setAiGenerating(false);
        return;
      }
      const generated: MCQQuestion[] = (data.questions || []).map(
        (item: { question: string; options: string[]; correctIndex: number; explanation: string; topic?: string }, idx: number) => ({
          id: `ai-mcq-${Date.now()}-${idx}`,
          classLevel: targetClass,
          subject: targetSubject,
          chapterId: chapObj?.id || `${targetSubject}-${targetClass}-custom`,
          chapterTitle: chapObj?.title || 'AI Custom Practice',
          topic: item.topic || 'AI Generated Practice',
          difficulty: 'medium',
          question: item.question,
          options: [
            item.options?.[0] || 'Option A',
            item.options?.[1] || 'Option B',
            item.options?.[2] || 'Option C',
            item.options?.[3] || 'Option D',
          ],
          correctIndex: Math.min(3, Math.max(0, Number(item.correctIndex) || 0)),
          explanation: item.explanation || '',
        })
      );
      setAiQuestions((prev) => [...generated, ...prev]);
      startTest(generated);
    } catch {
      setAiError('Unable to reach AI question generator.');
    }
    setAiGenerating(false);
  }

  async function handleCheckWrittenWithAi() {
    if (!activeWrittenQuestion || writtenAnswer.trim().length < 5) return;
    setWrittenChecking(true);
    setWrittenAiFeedback('');
    try {
      const res = await fetch('/api/ai/evaluate-written', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: activeWrittenQuestion.question,
          modelAnswer: activeWrittenQuestion.answer,
          studentAnswer: writtenAnswer.trim(),
          marks: activeWrittenQuestion.marks,
          classLevel: activeWrittenQuestion.classLevel,
          subject: activeWrittenQuestion.subject,
          language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWrittenAiFeedback(data.error || 'Unable to check with AI right now. Use the Model Answer rubric below.');
      } else {
        setWrittenAiFeedback(data.feedback || '');
      }
    } catch {
      setWrittenAiFeedback('Network issue while calling AI evaluator. Use the Model Answer rubric below.');
    }
    setWrittenChecking(false);
  }

  function handleSaveWrittenAttempt() {
    if (!activeWrittenQuestion || !writtenAnswer.trim()) return;
    recordShortLongAttempt({
      classLevel: activeWrittenQuestion.classLevel,
      subject: activeWrittenQuestion.subject,
      chapterId: activeWrittenQuestion.chapterId,
      type: activeWrittenQuestion.type === 'long' ? 'long' : 'short',
      questionId: activeWrittenQuestion.id,
      question: activeWrittenQuestion.question,
      studentAnswer: writtenAnswer.trim(),
      marks: activeWrittenQuestion.marks,
      aiFeedback: writtenAiFeedback || undefined,
      selfScorePct: writtenSelfScore,
    });
    setWrittenSavedToast('Written test attempt saved to your progress log.');
    setTimeout(() => setWrittenSavedToast(''), 2500);
  }

  function launchExamSimulation() {
    const subjMcqs = allMcqs.filter((q) => q.classLevel === simClass && q.subject === simSubject);
    const fallbackClassMcqs =
      subjMcqs.length > 0 ? subjMcqs : allMcqs.filter((q) => q.subject === simSubject);
    const chosenMcqs = [...fallbackClassMcqs].sort(() => Math.random() - 0.5).slice(0, 12);

    const subjShorts = allSolvedQa.filter(
      (q) => q.type === 'short' && q.subject === simSubject && (q.classLevel === simClass || true)
    );
    const chosenShorts = [...subjShorts].sort((a, b) => (a.classLevel === simClass ? -1 : b.classLevel === simClass ? 1 : 0)).slice(0, 4);

    const subjLongs = allSolvedQa.filter(
      (q) => q.type === 'long' && q.subject === simSubject && (q.classLevel === simClass || true)
    );
    const chosenLongs = [...subjLongs].sort((a, b) => (a.classLevel === simClass ? -1 : b.classLevel === simClass ? 1 : 0)).slice(0, 2);

    if (chosenMcqs.length === 0 && chosenShorts.length === 0 && chosenLongs.length === 0) return;

    setSimMcqs(chosenMcqs);
    setSimShortQs(chosenShorts);
    setSimLongQs(chosenLongs);
    setSimMcqAnswers({});
    setSimFlagged({});
    setSimWrittenAnswers({});
    const initialPcts: Record<string, number> = {};
    [...chosenShorts, ...chosenLongs].forEach((q) => {
      initialPcts[q.id] = 75;
    });
    setSimWrittenSelfPct(initialPcts);
    setSimSubmitted(false);
    setSimPlannerSent(false);
    setSimElapsedSeconds(0);
    setSimSecondsLeft(simDurationMins * 60);
    setSimActive(true);
  }

  function finalizeExamSimulation() {
    if (simSubmitted) return;
    setSimSubmitted(true);

    const mcqCorrect = simMcqs.filter((q) => simMcqAnswers[q.id] === q.correctIndex).length;
    const mcqMarks = mcqCorrect;

    let writtenTotal = 0;
    let writtenObtained = 0;
    const weakChaptersSet = new Set<string>();

    simMcqs.forEach((q) => {
      if (simMcqAnswers[q.id] !== q.correctIndex && q.chapterTitle) {
        weakChaptersSet.add(q.chapterTitle);
      }
    });

    [...simShortQs, ...simLongQs].forEach((q) => {
      writtenTotal += q.marks;
      const answerProvided = (simWrittenAnswers[q.id] || '').trim().length > 0;
      const pct = answerProvided ? (simWrittenSelfPct[q.id] ?? 75) : 0;
      const earned = Math.round((q.marks * pct) / 100);
      writtenObtained += earned;
      if (pct < 60 && q.chapterTitle) {
        weakChaptersSet.add(q.chapterTitle);
      }
    });

    const totalMarks = Math.max(1, simMcqs.length + writtenTotal);
    const obtainedMarks = mcqMarks + writtenObtained;
    const percentage = Math.round((obtainedMarks / totalMarks) * 100);

    recordExamSimAttempt({
      classLevel: simClass,
      subject: simSubject,
      board: profile.board,
      totalMarks,
      obtainedMarks,
      percentage,
      durationSeconds: Math.max(1, simElapsedSeconds),
      mcqCount: simMcqs.length,
      shortCount: simShortQs.length,
      longCount: simLongQs.length,
      weakChapters: Array.from(weakChaptersSet),
    });
  }

  function sendSimWeakToPlanner() {
    const weakChaps = new Set<string>();
    simMcqs.forEach((q) => {
      if (simMcqAnswers[q.id] !== q.correctIndex && q.chapterTitle) weakChaps.add(q.chapterTitle);
    });
    [...simShortQs, ...simLongQs].forEach((q) => {
      const answered = (simWrittenAnswers[q.id] || '').trim().length > 0;
      if ((!answered || (simWrittenSelfPct[q.id] ?? 0) < 60) && q.chapterTitle) {
        weakChaps.add(q.chapterTitle);
      }
    });
    const due = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
    weakChaps.forEach((chap) => {
      addTask({
        title: `Board Exam Revision: ${chap}`,
        subject: simSubject,
        dueDate: due,
        completed: false,
        priority: 'high',
        source: 'quiz-mistake',
        notes: `Identified from Class ${simClass} ${simSubject} Board Exam Simulation.`,
      });
    });
    setSimPlannerSent(true);
    pushNotification({
      title: 'Exam Simulation Weak Chapters Scheduled',
      message: `${weakChaps.size} chapter(s) added to your Study Planner.`,
      category: 'planner',
    });
  }

  const topicAccuracyData = useMemo(() => {
    if (!submitted) return [];
    const map = new Map<string, { topic: string; correct: number; total: number }>();
    activeQuestions.forEach((q) => {
      const entry = map.get(q.topic) || { topic: q.topic, correct: 0, total: 0 };
      entry.total += 1;
      if (answers[q.id] === q.correctIndex) entry.correct += 1;
      map.set(q.topic, entry);
    });
    return Array.from(map.values()).map((v) => ({
      topic: v.topic.slice(0, 18),
      accuracy: Math.round((v.correct / v.total) * 100),
    }));
  }, [submitted, activeQuestions, answers]);

  const currentQuestion = activeQuestions[currentIndex];
  const currentQuestionDiagram = useMemo(
    () =>
      currentQuestion?.diagramId
        ? allDiagrams.find((d) => d.id === currentQuestion.diagramId) || null
        : null,
    [allDiagrams, currentQuestion]
  );
  const scoreCount = activeQuestions.filter((q) => answers[q.id] === q.correctIndex).length;
  const scorePct = activeQuestions.length > 0 ? Math.round((scoreCount / activeQuestions.length) * 100) : 0;

  const simSummary = useMemo(() => {
    const mcqCorrect = simMcqs.filter((q) => simMcqAnswers[q.id] === q.correctIndex).length;
    let writtenTotal = 0;
    let writtenObtained = 0;
    [...simShortQs, ...simLongQs].forEach((q) => {
      writtenTotal += q.marks;
      const answered = (simWrittenAnswers[q.id] || '').trim().length > 0;
      const pct = answered ? (simWrittenSelfPct[q.id] ?? 75) : 0;
      writtenObtained += Math.round((q.marks * pct) / 100);
    });
    const totalMarks = Math.max(1, simMcqs.length + writtenTotal);
    const obtainedMarks = mcqCorrect + writtenObtained;
    return {
      mcqCorrect,
      mcqTotal: simMcqs.length,
      writtenObtained,
      writtenTotal,
      obtainedMarks,
      totalMarks,
      pct: Math.round((obtainedMarks / totalMarks) * 100),
    };
  }, [simMcqs, simShortQs, simLongQs, simMcqAnswers, simWrittenAnswers, simWrittenSelfPct]);

  return (
    <div className="space-y-6">
      {/* Mode Selector Bar */}
      {!isQuizActive && !simActive && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-[#1E3554] dark:bg-[#12243A]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'mcq', label: 'MCQ Practice Tests' },
                { id: 'short', label: 'Short Question Tests (Sec B)' },
                { id: 'long', label: 'Long Question Practice (Sec C)' },
                { id: 'exam-sim', label: 'Board Exam Simulation' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setHubMode(tab.id);
                  setWrittenAnswer('');
                  setWrittenAiFeedback('');
                  setShowModelAnswer(false);
                }}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  hubMode === tab.id
                    ? 'bg-[#28C7F7] text-[#07111F]'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="px-2 text-[11px] font-medium text-slate-500 dark:text-[#A8B7CA]">
            BISE Hyderabad · BSEK Karachi · Class 9 &amp; 10
          </span>
        </div>
      )}

      {/* MODE 1: MCQ QUIZ */}
      {hubMode === 'mcq' && (
        <>
          {!isQuizActive ? (
            <>
              <DailyChallengeCard />

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {t('practiceTests')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                      Topic-wise, Chapter-wise, Subject-wise, and Full-Book Sindh Board Class 9 &amp; 10 MCQ practice tests.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-blue-600 dark:text-[#28C7F7] tabular-nums">
                    {matchingPool.length} matching questions ready
                  </span>
                </div>

                {/* Scope Selector */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-[#A8B7CA]">Test Scope:</span>
                  {(
                    [
                      { id: 'topic', label: 'Topic-Wise' },
                      { id: 'chapter', label: 'Chapter-Wise' },
                      { id: 'subject', label: 'Subject-Wise' },
                      { id: 'full-book', label: 'Full-Book Test' },
                    ] as const
                  ).map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setMcqScope(sc.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        mcqScope === sc.id
                          ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-800 dark:text-[#28C7F7]'
                          : 'border-slate-200 dark:border-[#1E3554] text-slate-600 dark:text-[#A8B7CA]'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <label className="block text-xs font-medium mb-1">Class</label>
                    <select
                      value={classFilter}
                      onChange={(e) => {
                        setClassFilter(e.target.value as 'all' | ClassLevel);
                        setChapterFilter('all');
                        setTopicFilter('all');
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    >
                      <option value="all">{t('allClasses')}</option>
                      <option value="9">{t('class9')}</option>
                      <option value="10">{t('class10')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Subject</label>
                    <select
                      value={subjectFilter}
                      onChange={(e) => {
                        setSubjectFilter(e.target.value as 'all' | SubjectId);
                        setChapterFilter('all');
                        setTopicFilter('all');
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    >
                      <option value="all">{t('allSubjects')}</option>
                      {availableSubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Chapter</label>
                    <select
                      value={chapterFilter}
                      disabled={mcqScope === 'full-book' || mcqScope === 'subject'}
                      onChange={(e) => {
                        setChapterFilter(e.target.value);
                        setTopicFilter('all');
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] disabled:opacity-50"
                    >
                      <option value="all">All Chapters</option>
                      {availableChapters.map((c) => (
                        <option key={c.id} value={c.id}>
                          Ch {c.number}: {c.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Topic</label>
                    <select
                      value={topicFilter}
                      disabled={mcqScope !== 'topic'}
                      onChange={(e) => setTopicFilter(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] disabled:opacity-50"
                    >
                      <option value="all">All Topics</option>
                      {availableTopics.map((tp) => (
                        <option key={tp} value={tp}>
                          {tp}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Difficulty</label>
                    <select
                      value={difficultyFilter}
                      onChange={(e) => setDifficultyFilter(e.target.value as 'all' | 'easy' | 'medium' | 'hard')}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    >
                      <option value="all">Mixed Difficulty</option>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-[#1E3554] pt-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0D1B2D]">
                      {([5, 10, 20, 40] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => setQuestionCount(cnt)}
                          className={`rounded-md px-3 py-1 text-xs font-semibold tabular-nums ${
                            questionCount === cnt
                              ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                              : 'text-slate-600 dark:text-[#A8B7CA]'
                          }`}
                        >
                          {cnt} Qs
                        </button>
                      ))}
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={timedMode}
                        onChange={(e) => setTimedMode(e.target.checked)}
                        className="rounded border-slate-300 text-[#28C7F7]"
                      />
                      <span>{t('timedMode')}</span>
                    </label>

                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={instantFeedback}
                        onChange={(e) => setInstantFeedback(e.target.checked)}
                        className="rounded border-slate-300 text-[#28C7F7]"
                      />
                      <span>Instant Feedback</span>
                    </label>

                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={boardImportantOnly}
                        onChange={(e) => setBoardImportantOnly(e.target.checked)}
                        className="rounded border-slate-300 text-[#28C7F7]"
                      />
                      <span>Board Exam Important Only</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={aiGenerating}
                      onClick={generateAiMcqs}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-500/40 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>{aiGenerating ? 'Generating...' : 'AI Custom 5-MCQ Quiz'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={matchingPool.length === 0}
                      onClick={() => startTest()}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{t('startQuiz')}</span>
                    </button>
                  </div>
                </div>
                {aiError && <p className="text-xs text-amber-500">{aiError}</p>}
              </div>

              {/* Quiz History */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-3">
                  Quiz History &amp; Weak-Topic Analysis
                </h3>
                {quizHistory.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                    No tests completed yet. Launch your first quiz above.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-[#1E3554] text-slate-500">
                          <th className="py-2 pe-4">Date</th>
                          <th className="py-2 pe-4">Scope</th>
                          <th className="py-2 pe-4">Score</th>
                          <th className="py-2 pe-4">Duration</th>
                          <th className="py-2">Weak Topics</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#1E3554]">
                        {quizHistory.map((h) => (
                          <tr key={h.id}>
                            <td className="py-2.5 pe-4 font-mono">{h.date.slice(0, 10)}</td>
                            <td className="py-2.5 pe-4 font-medium">
                              {h.subject.toUpperCase()} · Class {h.classLevel}
                              {h.mode ? ` · ${h.mode}` : ''}
                            </td>
                            <td className="py-2.5 pe-4 font-mono font-bold text-blue-600 dark:text-[#28C7F7] tabular-nums">
                              {h.correctCount}/{h.totalQuestions} ({h.percentage}%)
                            </td>
                            <td className="py-2.5 pe-4 font-mono tabular-nums">{h.durationSeconds}s</td>
                            <td className="py-2.5 text-slate-500 dark:text-[#A8B7CA]">
                              {h.weakTopics.length > 0 ? h.weakTopics.join(', ') : 'None (100%)'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-6">
              {/* Active Test Header */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-wrap items-center justify-between gap-4 no-print">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                    Question {currentIndex + 1} / {activeQuestions.length}
                  </span>
                  {timedMode && !submitted && (
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {!submitted ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setFlaggedIds((prev) => ({
                            ...prev,
                            [currentQuestion.id]: !prev[currentQuestion.id],
                          }))
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          flaggedIds[currentQuestion.id]
                            ? 'border-amber-500 bg-amber-500/15 text-amber-400'
                            : 'border-slate-200 dark:border-[#1E3554] text-slate-600 dark:text-[#A8B7CA]'
                        }`}
                      >
                        <Flag className="h-3.5 w-3.5" />
                        <span>{flaggedIds[currentQuestion.id] ? 'Flagged' : 'Mark for Review'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={finalizeTest}
                        className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                      >
                        {t('submitTest')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => startTest(activeQuestions)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t('retryTest')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveQuestions([])}
                        className="rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                      >
                        New Setup
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Submitted Results Summary & Certificate */}
              {submitted && (
                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500">Test Performance Summary</p>
                        <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                          Score: {scoreCount} / {activeQuestions.length} ({scorePct}%)
                        </h3>
                      </div>
                      <Award className={`h-10 w-10 ${scorePct >= 75 ? 'text-emerald-500' : 'text-amber-500'}`} />
                    </div>

                    {scorePct >= 75 && (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/70 p-4 dark:bg-emerald-950/30">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                              EduBridge Practice Achievement Certificate
                            </p>
                            <p className="text-xs text-emerald-700 dark:text-emerald-200 mt-0.5">
                              Awarded to {profile.name} · {scorePct}% accuracy on {activeQuestions.length} Sindh Board MCQs
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white no-print"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Print</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {scoreCount < activeQuestions.length && (
                      <button
                        type="button"
                        disabled={plannerSent}
                        onClick={sendMissedToPlanner}
                        className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-60 no-print"
                      >
                        <CalendarPlus className="h-4 w-4" />
                        <span>{plannerSent ? 'Missed Topics Sent to Planner' : t('sendMissedToPlanner')}</span>
                      </button>
                    )}
                  </div>

                  <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
                    <h4 className="font-display text-sm font-bold mb-2">Topic-Wise Accuracy (%)</h4>
                    <div className="h-44">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={topicAccuracyData}>
                          <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                          <XAxis dataKey="topic" tick={{ fontSize: 10 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="accuracy" fill="#28C7F7" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {/* Question Navigator + Current Question Card */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#A8B7CA]">
                    <span>
                      {currentQuestion.chapterTitle} · {currentQuestion.topic}
                    </span>
                    <span className="capitalize">{currentQuestion.difficulty}</span>
                  </div>

                  {currentQuestionDiagram && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                      <ScientificSvgRenderer
                        diagram={currentQuestionDiagram}
                        selectedAnnotationId={diagramAnn?.id || null}
                        onSelectAnnotation={setDiagramAnn}
                      />
                      {diagramAnn && (
                        <p className="mt-1 px-2 text-xs text-slate-700 dark:text-slate-200">
                          <strong>{diagramAnn.label}:</strong> {diagramAnn.description}
                        </p>
                      )}
                    </div>
                  )}

                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {currentQuestion.question}
                  </h3>

                  <div className="space-y-2.5">
                    {currentQuestion.options.map((opt, idx) => {
                      const selected = answers[currentQuestion.id] === idx;
                      const hasAnswered = answers[currentQuestion.id] !== undefined;
                      const reveal = submitted || (instantFeedback && hasAnswered);
                      const isCorrect = idx === currentQuestion.correctIndex;

                      let style =
                        'border-slate-200 bg-slate-50 hover:border-[#28C7F7] dark:border-[#1E3554] dark:bg-[#0D1B2D]';
                      if (reveal) {
                        if (isCorrect) {
                          style = 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200';
                        } else if (selected && !isCorrect) {
                          style = 'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200';
                        }
                      } else if (selected) {
                        style = 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-900 dark:text-[#F8FAFC]';
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={submitted}
                          onClick={() => setAnswers((prev) => ({ ...prev, [currentQuestion.id]: idx }))}
                          className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-start text-sm font-medium transition-colors ${style}`}
                        >
                          <span>
                            <strong className="font-mono me-2">{String.fromCharCode(65 + idx)}.</strong>
                            {opt}
                          </span>
                          {reveal && isCorrect && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
                          {reveal && selected && !isCorrect && <XCircle className="h-4 w-4 text-rose-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>

                  {(submitted || (instantFeedback && answers[currentQuestion.id] !== undefined)) && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                      <p className="font-bold text-slate-900 dark:text-white mb-1">Explanation</p>
                      <p className="text-slate-600 dark:text-slate-300">{currentQuestion.explanation}</p>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      disabled={currentIndex === 0}
                      onClick={() => setCurrentIndex((i) => i - 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 text-xs font-semibold disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      disabled={currentIndex === activeQuestions.length - 1}
                      onClick={() => setCurrentIndex((i) => i + 1)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 text-xs font-semibold disabled:opacity-40"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Question Palette */}
                <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4 no-print">
                  <h4 className="font-display text-sm font-bold">Question Navigator</h4>
                  <div className="grid grid-cols-5 gap-2">
                    {activeQuestions.map((q, idx) => {
                      const answered = answers[q.id] !== undefined;
                      const correct = answers[q.id] === q.correctIndex;
                      const flagged = Boolean(flaggedIds[q.id]);
                      let cls = 'border-slate-200 text-slate-600 dark:border-[#1E3554] dark:text-slate-300';
                      if (submitted) {
                        cls = correct
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-rose-500 bg-rose-500 text-white';
                      } else if (idx === currentIndex) {
                        cls = 'border-[#28C7F7] bg-[#28C7F7] text-[#07111F]';
                      } else if (flagged) {
                        cls = 'border-amber-500 bg-amber-500/20 text-amber-400';
                      } else if (answered) {
                        cls = 'border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-200';
                      }
                      return (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => setCurrentIndex(idx)}
                          className={`rounded-lg border py-2 font-mono text-xs font-bold tabular-nums ${cls}`}
                        >
                          {idx + 1}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                    Cyan = Current · Blue = Answered · Amber = Flagged for Review
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODE 2 & 3: SHORT & LONG WRITTEN PRACTICE */}
      {(hubMode === 'short' || hubMode === 'long') && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {hubMode === 'short'
                    ? 'Short Question Written Practice (Section B)'
                    : 'Long Question Written Practice (Section C)'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                  Write your complete answer, request optional Gemini AI Sindh Board rubric feedback, and compare against official marking points.
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-sky-600 dark:text-[#28C7F7]">
                {matchingWrittenPool.length} questions available
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value as 'all' | ClassLevel);
                  setChapterFilter('all');
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="all">{t('allClasses')}</option>
                <option value="9">{t('class9')}</option>
                <option value="10">{t('class10')}</option>
              </select>

              <select
                value={subjectFilter}
                onChange={(e) => {
                  setSubjectFilter(e.target.value as 'all' | SubjectId);
                  setChapterFilter('all');
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="all">{t('allSubjects')}</option>
                {availableSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={chapterFilter}
                onChange={(e) => setChapterFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="all">All Chapters</option>
                {availableChapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    Ch {c.number}: {c.title}
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={boardImportantOnly}
                onChange={(e) => setBoardImportantOnly(e.target.checked)}
                className="rounded border-slate-300 text-[#28C7F7]"
              />
              <span>Board Exam Important Only</span>
            </label>
          </div>

          {matchingWrittenPool.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-[#1E3554] dark:bg-[#12243A]">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No matching {hubMode === 'short' ? 'short' : 'long'} questions for this filter yet.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B7CA]">
                Reset filters to All Classes / All Subjects or ask Admin to publish additional questions.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Prompt Picker */}
              <div className="lg:col-span-4 space-y-2.5 max-h-[68vh] overflow-y-auto pe-1">
                {matchingWrittenPool.map((q) => {
                  const selected = activeWrittenQuestion?.id === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setWrittenSelectedId(q.id);
                        setWrittenAnswer('');
                        setWrittenAiFeedback('');
                        setShowModelAnswer(false);
                      }}
                      className={`w-full rounded-xl border p-3.5 text-start transition-colors ${
                        selected
                          ? 'border-[#28C7F7] bg-[#28C7F7]/10'
                          : 'border-slate-200 bg-white hover:border-[#28C7F7]/60 dark:border-[#1E3554] dark:bg-[#12243A]'
                      }`}
                    >
                      <p className="text-[11px] font-mono text-slate-500 dark:text-[#A8B7CA]">
                        {q.subject.toUpperCase()} · Class {q.classLevel} · {q.marks} Marks
                      </p>
                      <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                        {q.question}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Writing Workspace */}
              {activeWrittenQuestion && (
                <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#1E3554] pb-3">
                    <span className="text-xs font-mono text-sky-600 dark:text-[#28C7F7]">
                      Class {activeWrittenQuestion.classLevel} · {activeWrittenQuestion.chapterTitle}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Total Marks: {activeWrittenQuestion.marks}
                    </span>
                  </div>

                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {activeWrittenQuestion.question}
                  </h3>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5">Your Written Answer</label>
                    <textarea
                      rows={hubMode === 'long' ? 9 : 5}
                      value={writtenAnswer}
                      onChange={(e) => setWrittenAnswer(e.target.value)}
                      placeholder={
                        hubMode === 'long'
                          ? 'Write headings, definitions, mechanism/proof, equations, and labeled diagram points as expected in Section C...'
                          : 'Write a concise 4–6 line board exam answer covering core key terms...'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed dark:border-[#1E3554] dark:bg-[#0D1B2D] focus:border-[#28C7F7] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={writtenChecking || writtenAnswer.trim().length < 5}
                        onClick={handleCheckWrittenWithAi}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
                      >
                        {writtenChecking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                        <span>{writtenChecking ? 'Checking...' : 'AI Rubric Check'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowModelAnswer((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3.5 py-2 text-xs font-semibold"
                      >
                        {showModelAnswer ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        <span>{showModelAnswer ? 'Hide Model Answer' : 'Show Model Answer'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-slate-500">Self-Score:</span>
                      {[40, 60, 80, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setWrittenSelfScore(pct)}
                          className={`rounded-md px-2.5 py-1 text-xs font-bold tabular-nums ${
                            writtenSelfScore === pct
                              ? 'bg-[#28C7F7] text-[#07111F]'
                              : 'border border-slate-200 dark:border-[#1E3554]'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={!writtenAnswer.trim()}
                        onClick={handleSaveWrittenAttempt}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>

                  {writtenSavedToast && (
                    <p className="text-xs font-semibold text-emerald-500">{writtenSavedToast}</p>
                  )}

                  {writtenAiFeedback && (
                    <div className="rounded-xl border border-sky-500/30 bg-sky-50/70 p-4 dark:bg-[#0D1B2D]">
                      <p className="text-xs font-bold text-sky-700 dark:text-[#28C7F7] mb-2">
                        Gemini Sindh Board Rubric Feedback
                      </p>
                      <RichMessageRenderer content={writtenAiFeedback} />
                    </div>
                  )}

                  {showModelAnswer && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-2.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Model Sindh Board Answer &amp; Marking Points
                      </p>
                      <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {activeWrittenQuestion.answer}
                      </p>
                      {activeWrittenQuestion.keyPoints && activeWrittenQuestion.keyPoints.length > 0 && (
                        <ul className="list-disc ps-5 text-xs text-slate-600 dark:text-[#A8B7CA] space-y-1">
                          {activeWrittenQuestion.keyPoints.map((kp) => (
                            <li key={kp}>{kp}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Recent Written History */}
          {shortLongAttempts.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
                Recent Written Practice Attempts ({shortLongAttempts.length})
              </h3>
              <div className="space-y-2">
                {shortLongAttempts.slice(0, 6).map((att) => (
                  <div
                    key={att.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">{att.question}</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                        {att.type.toUpperCase()} · {att.subject.toUpperCase()} · Class {att.classLevel} · {att.date.slice(0, 10)}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-sky-600 dark:text-[#28C7F7] tabular-nums">
                      Self-Score: {att.selfScorePct ?? 0}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 4: REALISTIC BOARD EXAM SIMULATION */}
      {hubMode === 'exam-sim' && (
        <>
          {!simActive ? (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Realistic Sindh Board Exam Simulation
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                      Structured Section A (MCQs), Section B (Short Questions), and Section C (Long Questions) with live exam countdown and weak-chapter diagnosis.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-sky-600 dark:text-[#28C7F7]">
                    {profile.board}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Class</label>
                    <select
                      value={simClass}
                      onChange={(e) => setSimClass(e.target.value as ClassLevel)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    >
                      <option value="9">Class 9 (Matric Part I)</option>
                      <option value="10">Class 10 (Matric Part II)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Subject Paper</label>
                    <select
                      value={simSubject}
                      onChange={(e) => setSimSubject(e.target.value as SubjectId)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    >
                      {simAvailableSubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1">Exam Timer</label>
                    <select
                      value={simDurationMins}
                      onChange={(e) => setSimDurationMins(Number(e.target.value) as 15 | 30 | 60)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    >
                      <option value={15}>15 Minutes (Sprint)</option>
                      <option value={30}>30 Minutes (Standard Mock)</option>
                      <option value={60}>60 Minutes (Full Paper Simulation)</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-[#1E3554] pt-4">
                  <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                    Includes Section A (up to 12 MCQs) · Section B (up to 4 Short Qs) · Section C (up to 2 Long Qs)
                  </p>
                  <button
                    type="button"
                    onClick={launchExamSimulation}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-5 py-2.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>Begin Board Exam Simulation</span>
                  </button>
                </div>
              </div>

              {examSimAttempts.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
                    Completed Mock Exam Papers ({examSimAttempts.length})
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-[#1E3554] text-slate-500">
                          <th className="py-2 pe-4">Date</th>
                          <th className="py-2 pe-4">Paper</th>
                          <th className="py-2 pe-4">Marks</th>
                          <th className="py-2">Weak Chapters</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#1E3554]">
                        {examSimAttempts.map((sim) => (
                          <tr key={sim.id}>
                            <td className="py-2 pe-4 font-mono">{sim.date.slice(0, 10)}</td>
                            <td className="py-2 pe-4 font-semibold">
                              Class {sim.classLevel} · {sim.subject.toUpperCase()} ({sim.board})
                            </td>
                            <td className="py-2 pe-4 font-mono font-bold text-sky-600 dark:text-[#28C7F7] tabular-nums">
                              {sim.obtainedMarks}/{sim.totalMarks} ({sim.percentage}%)
                            </td>
                            <td className="py-2 text-slate-500 dark:text-[#A8B7CA]">
                              {sim.weakChapters.length > 0 ? sim.weakChapters.join(', ') : 'Strong across all sections'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Exam Paper Header */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-sky-600 dark:text-[#28C7F7]">
                    {profile.board} · Mock Examination Paper
                  </p>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Class {simClass} · {simSubject.toUpperCase()}
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  {!simSubmitted && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-mono text-xs font-bold text-amber-400 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {Math.floor(simSecondsLeft / 60)}:{String(simSecondsLeft % 60).padStart(2, '0')}
                    </span>
                  )}
                  {!simSubmitted ? (
                    <button
                      type="button"
                      onClick={finalizeExamSimulation}
                      className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                    >
                      Submit Board Paper
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSimActive(false)}
                      className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F]"
                    >
                      Exit Simulation
                    </button>
                  )}
                </div>
              </div>

              {simSubmitted && (
                <div className="rounded-2xl border border-[#28C7F7]/40 bg-white p-6 dark:bg-[#12243A] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">Board Simulation Score</p>
                      <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                        {simSummary.obtainedMarks} / {simSummary.totalMarks} Marks ({simSummary.pct}%)
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B7CA]">
                        Section A (MCQs): {simSummary.mcqCorrect}/{simSummary.mcqTotal} · Written (Sec B &amp; C):{' '}
                        {simSummary.writtenObtained}/{simSummary.writtenTotal}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={simPlannerSent}
                      onClick={sendSimWeakToPlanner}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-60"
                    >
                      <CalendarPlus className="h-4 w-4" />
                      <span>{simPlannerSent ? 'Weak Chapters Scheduled' : 'Send Weak Chapters to Planner'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Section A: MCQs */}
              {simMcqs.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#1E3554] pb-3">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Section A — Multiple Choice Questions ({simMcqs.length} Marks)
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {simMcqs.map((q, idx) => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() =>
                            setSimFlagged((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                          }
                          className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                            simFlagged[q.id]
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/50'
                              : simMcqAnswers[q.id] !== undefined
                              ? 'bg-[#28C7F7]/20 text-[#28C7F7]'
                              : 'bg-slate-100 text-slate-500 dark:bg-[#0D1B2D]'
                          }`}
                          title="Click to toggle review flag"
                        >
                          {idx + 1}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    {simMcqs.map((q, idx) => (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-2.5"
                      >
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {idx + 1}. {q.question}
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {q.options.map((opt, optIdx) => {
                            const selected = simMcqAnswers[q.id] === optIdx;
                            const isCorrect = q.correctIndex === optIdx;
                            let cls =
                              'border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A]';
                            if (simSubmitted) {
                              if (isCorrect) cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-300';
                              else if (selected) cls = 'border-rose-500 bg-rose-500/15 text-rose-300';
                            } else if (selected) {
                              cls = 'border-[#28C7F7] bg-[#28C7F7]/15 text-[#F8FAFC]';
                            }
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={simSubmitted}
                                onClick={() =>
                                  setSimMcqAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                }
                                className={`rounded-lg border px-3 py-2 text-start text-xs font-medium ${cls}`}
                              >
                                <strong className="font-mono me-1.5">{String.fromCharCode(65 + optIdx)}.</strong>
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Section B & C: Short & Long */}
              {[
                { title: 'Section B — Short-Answer Questions', list: simShortQs, rows: 4 },
                { title: 'Section C — Descriptive / Long Questions', list: simLongQs, rows: 7 },
              ].map((sec) =>
                sec.list.length > 0 ? (
                  <div
                    key={sec.title}
                    className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
                  >
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-[#1E3554] pb-3">
                      {sec.title}
                    </h3>
                    {sec.list.map((q, idx) => (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            Q{idx + 1}. {q.question}
                          </p>
                          <span className="font-mono text-xs font-bold text-sky-600 dark:text-[#28C7F7] shrink-0">
                            {q.marks} Marks
                          </span>
                        </div>
                        <textarea
                          rows={sec.rows}
                          disabled={simSubmitted}
                          value={simWrittenAnswers[q.id] || ''}
                          onChange={(e) =>
                            setSimWrittenAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="Write your Sindh Board examination answer..."
                          className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed dark:border-[#1E3554] dark:bg-[#12243A] focus:border-[#28C7F7] focus:outline-none"
                        />
                        {simSubmitted && (
                          <div className="space-y-2 border-t border-slate-200 dark:border-[#1E3554] pt-3">
                            <p className="text-xs font-bold text-emerald-500">Model Marking Key:</p>
                            <p className="whitespace-pre-line text-xs text-slate-600 dark:text-[#A8B7CA]">
                              {q.answer}
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <span className="text-xs font-semibold">Self-Evaluate Accuracy:</span>
                              {[0, 40, 60, 80, 100].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() =>
                                    setSimWrittenSelfPct((prev) => ({ ...prev, [q.id]: pct }))
                                  }
                                  className={`rounded px-2 py-0.5 text-xs font-bold ${
                                    (simWrittenSelfPct[q.id] ?? 75) === pct
                                      ? 'bg-[#28C7F7] text-[#07111F]'
                                      : 'border border-slate-300 dark:border-[#1E3554]'
                                  }`}
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
