import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { QuestionVerificationBadge } from '../QuestionVerificationBadge';
import { RichMessageRenderer } from '../RichMessageRenderer';
import { ScientificSvgRenderer } from '../ScientificSvgRenderer';
import { useEdu } from '../../context/EduContext';
import {
  buildExamPaperAssembly,
  calculateBiseGrade,
  DIFFICULTY_MODE_META,
  EXAM_MODE_META,
  getChaptersForExamMode,
  getSubjectExamBlueprint,
  SOURCE_TIER_LABELS,
  type ExamDifficultyMode,
} from '../../data/examBlueprints';
import type {
  BoardExamMode,
  BoardName,
  ClassLevel,
  MCQQuestion,
  QuestionDifficulty,
  SolvedQuestion,
  SubjectId,
} from '../../types/edu';
import { ExamPaperBlueprintCard } from './ExamPaperBlueprintCard';
import { ExamResultReport } from './ExamResultReport';
import {
  computeExamBreakdown,
  getMathQuickSymbols,
  getSimLongQuestionMarks,
  getSimShortQuestionMarks,
} from './examScoring';

const EXAM_DRAFT_STORAGE_KEY = 'edubridge_active_exam_draft_v2';

interface ScheduledExamSummary {
  id: string;
  title: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  board: BoardName;
  examTypeMode: BoardExamMode;
  difficultyMode: QuestionDifficulty | 'full-board' | 'adaptive';
  chapterIds: string[];
  durationMinutes: number;
  passingPercentage: number;
  mcqCount: number;
  shortCount: number;
  longCount: number;
  totalMarks: number;
  instructions?: string;
  startsAt?: string;
  endsAt?: string;
  scheduleStatus: 'upcoming' | 'active' | 'closed';
}

interface StructuredAiFeedback {
  feedback: string;
  corrections?: string[];
  idealModelAnswer?: string;
  evaluationDisclaimer?: string;
}

interface SavedExamDraft {
  examSessionToken: string | null;
  simClass: ClassLevel;
  simSubject: SubjectId;
  simExamMode: BoardExamMode;
  simDifficulty: ExamDifficultyMode;
  simAdaptiveMode: boolean;
  simDurationMins: number;
  customExamMeta?: {
    id: string;
    title: string;
    passingPercentage: number;
    totalMarks: number;
    instructions?: string;
  } | null;
  simMcqs: MCQQuestion[];
  simShortQs: SolvedQuestion[];
  simLongQs: SolvedQuestion[];
  simSelectedShortIds: string[];
  simSelectedLongIds: string[];
  simMcqAnswers: Record<string, number>;
  simFlagged: Record<string, boolean>;
  simWrittenAnswers: Record<string, string>;
  simSecondsLeft: number;
  simElapsedSeconds: number;
  savedAt: string;
}

interface BoardExamHallProps {
  onActiveChange?: (active: boolean) => void;
  onAskTutor: (promptText: string, subject: SubjectId | 'all', classLevel: ClassLevel | 'all') => void;
}

function getSubjectCategoryTag(subject: SubjectId): string {
  if (subject === 'mathematics') return 'mathematics';
  if (subject === 'computer-science') return 'computer-science';
  if (subject === 'english' || subject === 'urdu' || subject === 'sindhi') return 'language';
  if (subject === 'islamiat' || subject === 'pakistan-studies') return 'humanities';
  return 'science';
}

function sanitizeClientMcq(m: MCQQuestion): MCQQuestion {
  return {
    ...m,
    correctIndex: -1,
    explanation: '',
  };
}

function sanitizeClientQa(q: SolvedQuestion): SolvedQuestion {
  return {
    ...q,
    answer: '',
    keyPoints: undefined,
    rubricCriteria: undefined,
  };
}

export const BoardExamHall: React.FC<BoardExamHallProps> = ({ onActiveChange, onAskTutor }) => {
  const {
    language,
    profile,
    allSubjects,
    allChapters,
    allDiagrams,
    allMcqs,
    allSolvedQa,
    examSimAttempts,
    recordExamSimAttempt,
    updateExamSimAttempt,
    addTask,
    pushNotification,
  } = useEdu();

  // Lobby Configuration State
  const [simClass, setSimClass] = useState<ClassLevel>(profile.classLevel || '10');
  const [simSubject, setSimSubject] = useState<SubjectId>('biology');
  const [simExamMode, setSimExamMode] = useState<BoardExamMode>('full-board');
  const [simDifficulty, setSimDifficulty] = useState<ExamDifficultyMode>('full-board');
  const [simAdaptiveMode, setSimAdaptiveMode] = useState<boolean>(false);
  const [simChapterId, setSimChapterId] = useState<string>('');
  const [simHalfPart, setSimHalfPart] = useState<'first' | 'second'>('first');
  const [simMonthUnit, setSimMonthUnit] = useState<1 | 2 | 3>(1);
  const [simDurationMins, setSimDurationMins] = useState<number>(180);

  // Scheduled Custom Exams
  const [scheduledExams, setScheduledExams] = useState<ScheduledExamSummary[]>([]);
  const [loadingScheduled, setLoadingScheduled] = useState(false);
  const [launchLoading, setLaunchLoading] = useState(false);
  const [launchError, setLaunchError] = useState('');

  // Active Exam Hall State
  const [simActive, setSimActive] = useState(false);
  const [simSubmitted, setSimSubmitted] = useState(false);
  const [simSubmitting, setSimSubmitting] = useState(false);
  const [simFullscreen, setSimFullscreen] = useState(false);
  const [simSubmitModalOpen, setSimSubmitModalOpen] = useState(false);
  const [simExitConfirmOpen, setSimExitConfirmOpen] = useState(false);
  const [simChoiceNotice, setSimChoiceNotice] = useState('');

  const [examSessionToken, setExamSessionToken] = useState<string | null>(null);
  const [customExamMeta, setCustomExamMeta] = useState<{
    id: string;
    title: string;
    passingPercentage: number;
    totalMarks: number;
    instructions?: string;
  } | null>(null);

  const [simAttemptId, setSimAttemptId] = useState<string | null>(null);
  const [simSecondsLeft, setSimSecondsLeft] = useState(0);
  const [simElapsedSeconds, setSimElapsedSeconds] = useState(0);
  const [simAvgPaceSeconds, setSimAvgPaceSeconds] = useState<number | undefined>(undefined);

  const [simMcqs, setSimMcqs] = useState<MCQQuestion[]>([]);
  const [simShortQs, setSimShortQs] = useState<SolvedQuestion[]>([]);
  const [simLongQs, setSimLongQs] = useState<SolvedQuestion[]>([]);
  const [simSelectedShortIds, setSimSelectedShortIds] = useState<string[]>([]);
  const [simSelectedLongIds, setSimSelectedLongIds] = useState<string[]>([]);
  const [simMcqAnswers, setSimMcqAnswers] = useState<Record<string, number>>({});
  const [simFlagged, setSimFlagged] = useState<Record<string, boolean>>({});
  const [simWrittenAnswers, setSimWrittenAnswers] = useState<Record<string, string>>({});
  const [simWrittenSelfPct, setSimWrittenSelfPct] = useState<Record<string, number | undefined>>({});
  const [simAiFeedbacks, setSimAiFeedbacks] = useState<Record<string, StructuredAiFeedback>>({});
  const [simAiCheckingId, setSimAiCheckingId] = useState<string | null>(null);
  const [simBatchChecking, setSimBatchChecking] = useState(false);
  const [simPlannerSent, setSimPlannerSent] = useState(false);

  // Navigation & Adaptive State
  const [mcqViewMode, setMcqViewMode] = useState<'single' | 'all'>('single');
  const [activeMcqIdx, setActiveMcqIdx] = useState(0);
  const [adaptiveDifficulty, setAdaptiveDifficulty] = useState<QuestionDifficulty>('medium');
  const [adaptiveMaxMcqs, setAdaptiveMaxMcqs] = useState(12);
  const [adaptiveTrajectory, setAdaptiveTrajectory] = useState<Array<{ step: number; difficulty: QuestionDifficulty }>>([]);
  const [adaptiveAdvancing, setAdaptiveAdvancing] = useState(false);
  const [adaptiveComplete, setAdaptiveComplete] = useState(false);

  // Offline key vault (only populated when server /api/exams/start fails so keys never enter rendered state until submit)
  const offlineKeysVaultRef = useRef<{
    mcqs: Record<string, MCQQuestion>;
    qa: Record<string, SolvedQuestion>;
  }>({ mcqs: {}, qa: {} });

  const [savedDraft, setSavedDraft] = useState<SavedExamDraft | null>(() => {
    try {
      const raw = localStorage.getItem(EXAM_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedExamDraft;
        if (parsed && Array.isArray(parsed.simMcqs)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  useEffect(() => {
    onActiveChange?.(simActive);
  }, [simActive, onActiveChange]);

  // Load scheduled exams published by Admin
  useEffect(() => {
    let active = true;
    setLoadingScheduled(true);
    fetch('/api/exams/scheduled')
      .then((res) => (res.ok ? res.json() : { exams: [] }))
      .then((data) => {
        if (active && Array.isArray(data.exams)) {
          setScheduledExams(data.exams);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingScheduled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const simAvailableSubjects = useMemo(
    () => allSubjects.filter((s) => s.classLevels.includes(simClass)),
    [allSubjects, simClass]
  );

  useEffect(() => {
    if (!simAvailableSubjects.some((s) => s.id === simSubject) && simAvailableSubjects.length > 0) {
      setSimSubject(simAvailableSubjects[0].id);
    }
  }, [simAvailableSubjects, simSubject]);

  const subjectChapters = useMemo(
    () =>
      allChapters
        .filter((c) => c.classLevel === simClass && c.subject === simSubject)
        .sort((a, b) => a.number - b.number),
    [allChapters, simClass, simSubject]
  );

  useEffect(() => {
    if (!subjectChapters.some((c) => c.id === simChapterId)) {
      setSimChapterId(subjectChapters[0]?.id || '');
    }
  }, [subjectChapters, simChapterId]);

  const simBlueprint = useMemo(
    () => getSubjectExamBlueprint(simClass, simSubject),
    [simClass, simSubject]
  );

  const simSubjectName = useMemo(
    () => allSubjects.find((s) => s.id === simSubject)?.name || simSubject.toUpperCase(),
    [allSubjects, simSubject]
  );

  const simPreviewAssembly = useMemo(
    () =>
      buildExamPaperAssembly({
        allChapters,
        allMcqs,
        allQa: allSolvedQa,
        classLevel: simClass,
        subject: simSubject,
        examMode: simExamMode,
        difficultyMode: simDifficulty,
        adaptiveMode: simAdaptiveMode,
        chapterId: simChapterId,
        halfPart: simHalfPart,
        monthUnit: simMonthUnit,
      }),
    [
      allChapters,
      allMcqs,
      allSolvedQa,
      simClass,
      simSubject,
      simExamMode,
      simDifficulty,
      simAdaptiveMode,
      simChapterId,
      simHalfPart,
      simMonthUnit,
    ]
  );

  const targetedChapterPreview = useMemo(
    () =>
      getChaptersForExamMode(allChapters, simClass, simSubject, simExamMode, {
        chapterId: simChapterId,
        halfPart: simHalfPart,
        monthUnit: simMonthUnit,
      }),
    [allChapters, simClass, simSubject, simExamMode, simChapterId, simHalfPart, simMonthUnit]
  );

  useEffect(() => {
    if (!simActive) {
      setSimDurationMins(simPreviewAssembly.durationMinutes);
    }
  }, [simPreviewAssembly.durationMinutes, simActive]);

  // Warn before page reload during active unsubmitted exam
  useEffect(() => {
    if (!simActive || simSubmitted) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [simActive, simSubmitted]);

  // Auto-save active exam draft
  useEffect(() => {
    if (!simActive || simSubmitted) return;
    const draft: SavedExamDraft = {
      examSessionToken,
      simClass,
      simSubject,
      simExamMode,
      simDifficulty,
      simAdaptiveMode,
      simDurationMins,
      customExamMeta,
      simMcqs,
      simShortQs,
      simLongQs,
      simSelectedShortIds,
      simSelectedLongIds,
      simMcqAnswers,
      simFlagged,
      simWrittenAnswers,
      simSecondsLeft,
      simElapsedSeconds,
      savedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(EXAM_DRAFT_STORAGE_KEY, JSON.stringify(draft));
      setSavedDraft(draft);
    } catch {
      // ignore storage quota errors
    }
  }, [
    simActive,
    simSubmitted,
    examSessionToken,
    simClass,
    simSubject,
    simExamMode,
    simDifficulty,
    simAdaptiveMode,
    simDurationMins,
    customExamMeta,
    simMcqs,
    simShortQs,
    simLongQs,
    simSelectedShortIds,
    simSelectedLongIds,
    simMcqAnswers,
    simFlagged,
    simWrittenAnswers,
    simSecondsLeft,
    simElapsedSeconds,
  ]);

  // Countdown timer
  useEffect(() => {
    if (!simActive || simSubmitted) return;
    const timer = window.setInterval(() => {
      setSimElapsedSeconds((s) => s + 1);
      setSimSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [simActive, simSubmitted]);

  const simSummary = useMemo(
    () =>
      computeExamBreakdown({
        blueprint: simBlueprint,
        mcqs: simMcqs,
        shortQs: simShortQs,
        longQs: simLongQs,
        selectedShortIds: simSelectedShortIds,
        selectedLongIds: simSelectedLongIds,
        mcqAnswers: simMcqAnswers,
        writtenAnswers: simWrittenAnswers,
        writtenSelfPct: simWrittenSelfPct,
        customPassingPercentage: customExamMeta?.passingPercentage,
        isCustomExam: Boolean(customExamMeta),
      }),
    [
      simBlueprint,
      simMcqs,
      simShortQs,
      simLongQs,
      simSelectedShortIds,
      simSelectedLongIds,
      simMcqAnswers,
      simWrittenAnswers,
      simWrittenSelfPct,
      customExamMeta,
    ]
  );

  const finalizeExamSimulation = useCallback(async () => {
    if (simSubmitted || simSubmitting) return;
    setSimSubmitting(true);
    setSimSubmitModalOpen(false);
    discardSavedExamDraft();

    let finalMcqs = simMcqs;
    let finalShorts = simShortQs;
    let finalLongs = simLongQs;
    let serverPace: number | undefined;
    let serverTrajectory = adaptiveTrajectory;

    if (examSessionToken) {
      try {
        const res = await fetch('/api/exams/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examSessionToken,
            mcqAnswers: simMcqAnswers,
            selectedShortIds: simSelectedShortIds,
            selectedLongIds: simSelectedLongIds,
            writtenAnswers: simWrittenAnswers,
            elapsedSeconds: simElapsedSeconds,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.revealedMcqs)) finalMcqs = data.revealedMcqs;
          if (Array.isArray(data.revealedShorts)) finalShorts = data.revealedShorts;
          if (Array.isArray(data.revealedLongs)) finalLongs = data.revealedLongs;
          if (typeof data.avgSecondsPerQuestion === 'number') serverPace = data.avgSecondsPerQuestion;
          if (Array.isArray(data.difficultyTrajectory)) serverTrajectory = data.difficultyTrajectory;
        }
      } catch {
        // Fallback below if network temporarily unreachable
      }
    } else if (Object.keys(offlineKeysVaultRef.current.mcqs).length > 0) {
      finalMcqs = simMcqs.map((m) => offlineKeysVaultRef.current.mcqs[m.id] || m);
      finalShorts = simShortQs.map((q) => offlineKeysVaultRef.current.qa[q.id] || q);
      finalLongs = simLongQs.map((q) => offlineKeysVaultRef.current.qa[q.id] || q);
    }

    setSimMcqs(finalMcqs);
    setSimShortQs(finalShorts);
    setSimLongQs(finalLongs);
    if (typeof serverPace === 'number') setSimAvgPaceSeconds(serverPace);
    if (Array.isArray(serverTrajectory)) setAdaptiveTrajectory(serverTrajectory);
    setSimSubmitted(true);
    setSimSubmitting(false);

    const computed = computeExamBreakdown({
      blueprint: simBlueprint,
      mcqs: finalMcqs,
      shortQs: finalShorts,
      longQs: finalLongs,
      selectedShortIds: simSelectedShortIds,
      selectedLongIds: simSelectedLongIds,
      mcqAnswers: simMcqAnswers,
      writtenAnswers: simWrittenAnswers,
      writtenSelfPct: simWrittenSelfPct,
      customPassingPercentage: customExamMeta?.passingPercentage,
      isCustomExam: Boolean(customExamMeta),
    });

    const pace =
      serverPace ??
      Math.round(
        Math.max(1, simElapsedSeconds) /
          Math.max(1, finalMcqs.length + computed.writtenAttemptedCount)
      );
    setSimAvgPaceSeconds(pace);

    const id = recordExamSimAttempt({
      classLevel: simClass,
      subject: simSubject,
      board: profile.board,
      totalMarks: computed.totalMarks,
      obtainedMarks: computed.obtainedMarks,
      percentage: computed.percentage,
      durationSeconds: Math.max(1, simElapsedSeconds),
      avgSecondsPerQuestion: pace,
      mcqCount: finalMcqs.length,
      shortCount: computed.shortTargetCount,
      longCount: computed.longTargetCount,
      weakChapters: computed.weakChapters,
      missedTopics: computed.missedTopics,
      examTypeMode: simExamMode,
      difficultyMode: simDifficulty,
      adaptiveMode: simAdaptiveMode,
      customExamId: customExamMeta?.id,
      mcqObtainedMarks: computed.mcqObtainedMarks,
      mcqTotalMarks: computed.mcqTotalMarks,
      writtenObtainedMarks: computed.writtenObtainedMarks,
      writtenTotalMarks: computed.writtenTotalMarks,
      writtenCheckedCount: computed.writtenCheckedCount,
      writtenTotalAttempted: computed.writtenAttemptedCount,
      grade: computed.grade,
      passed: computed.passed,
      isEstimatedScore: computed.isEstimatedScore,
    });
    setSimAttemptId(id);
  }, [
    simSubmitted,
    simSubmitting,
    examSessionToken,
    simMcqs,
    simShortQs,
    simLongQs,
    simMcqAnswers,
    simSelectedShortIds,
    simSelectedLongIds,
    simWrittenAnswers,
    simElapsedSeconds,
    simWrittenSelfPct,
    simBlueprint,
    customExamMeta,
    adaptiveTrajectory,
    recordExamSimAttempt,
    simClass,
    simSubject,
    profile.board,
    simExamMode,
    simDifficulty,
    simAdaptiveMode,
  ]);

  // Auto-submit when timer hits 0
  useEffect(() => {
    if (simActive && !simSubmitted && simSecondsLeft === 0 && simElapsedSeconds > 0) {
      void finalizeExamSimulation();
    }
  }, [simActive, simSubmitted, simSecondsLeft, simElapsedSeconds, finalizeExamSimulation]);

  function exitNativeFullscreenQuietly() {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
  }

  const toggleExamFullscreen = useCallback(() => {
    setSimFullscreen((prev) => {
      const next = !prev;
      try {
        if (next && document.documentElement.requestFullscreen) {
          void document.documentElement.requestFullscreen().catch(() => {});
        } else if (!next && document.fullscreenElement && document.exitFullscreen) {
          void document.exitFullscreen().catch(() => {});
        }
      } catch {
        // CSS fullscreen handles iframe gracefully
      }
      return next;
    });
  }, []);

  function discardSavedExamDraft() {
    try {
      localStorage.removeItem(EXAM_DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSavedDraft(null);
  }

  function hydrateActivePaperState(params: {
    token: string | null;
    classLevel: ClassLevel;
    subject: SubjectId;
    examMode: BoardExamMode;
    difficulty: ExamDifficultyMode;
    adaptive: boolean;
    durationMins: number;
    mcqs: MCQQuestion[];
    shorts: SolvedQuestion[];
    longs: SolvedQuestion[];
    shortTarget: number;
    longTarget: number;
    customMeta?: {
      id: string;
      title: string;
      passingPercentage: number;
      totalMarks: number;
      instructions?: string;
    } | null;
    initialAdaptiveDiff?: QuestionDifficulty;
    maxAdaptiveCount?: number;
  }) {
    setExamSessionToken(params.token);
    setSimClass(params.classLevel);
    setSimSubject(params.subject);
    setSimExamMode(params.examMode);
    setSimDifficulty(params.difficulty);
    setSimAdaptiveMode(params.adaptive);
    setSimDurationMins(params.durationMins);
    setCustomExamMeta(params.customMeta || null);
    setSimMcqs(params.mcqs);
    setSimShortQs(params.shorts);
    setSimLongQs(params.longs);
    setSimSelectedShortIds(params.shorts.slice(0, params.shortTarget).map((q) => q.id));
    setSimSelectedLongIds(params.longs.slice(0, params.longTarget).map((q) => q.id));
    setSimMcqAnswers({});
    setSimFlagged({});
    setSimWrittenAnswers({});
    setSimWrittenSelfPct({});
    setSimAiFeedbacks({});
    setSimChoiceNotice('');
    setSimAttemptId(null);
    setSimSubmitted(false);
    setSimSubmitting(false);
    setSimSubmitModalOpen(false);
    setSimExitConfirmOpen(false);
    setSimPlannerSent(false);
    setSimAvgPaceSeconds(undefined);
    setActiveMcqIdx(0);
    setMcqViewMode(params.adaptive ? 'single' : 'single');
    setAdaptiveDifficulty(params.initialAdaptiveDiff || 'medium');
    setAdaptiveMaxMcqs(params.maxAdaptiveCount || Math.max(8, params.mcqs.length));
    setAdaptiveTrajectory([]);
    setAdaptiveComplete(false);
    setSimElapsedSeconds(0);
    setSimSecondsLeft(Math.max(5, params.durationMins) * 60);
    setSimActive(true);
  }

  async function launchExamSimulation(customExamId?: string) {
    setLaunchError('');
    setLaunchLoading(true);
    offlineKeysVaultRef.current = { mcqs: {}, qa: {} };

    try {
      const payload = customExamId
        ? { customExamId }
        : {
            classLevel: simClass,
            subject: simSubject,
            board: profile.board,
            examTypeMode: simExamMode,
            difficultyMode: simDifficulty,
            adaptiveMode: simAdaptiveMode,
            chapterId: simExamMode === 'chapter' ? simChapterId : undefined,
            halfPart: simExamMode === 'half-book' ? simHalfPart : undefined,
            monthUnit: simExamMode === 'monthly' ? simMonthUnit : undefined,
          };

      const res = await fetch('/api/exams/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setLaunchError(data.error || 'Unable to start examination paper.');
        setLaunchLoading(false);
        return;
      }

      const schedMatch = customExamId ? scheduledExams.find((e) => e.id === customExamId) : undefined;
      const effectiveClass = schedMatch ? schedMatch.classLevel : simClass;
      const effectiveSubject = schedMatch ? schedMatch.subject : simSubject;
      const effectiveMode = schedMatch ? schedMatch.examTypeMode : simExamMode;
      const effectiveDiff: ExamDifficultyMode = schedMatch
        ? schedMatch.difficultyMode === 'adaptive'
          ? 'medium'
          : schedMatch.difficultyMode
        : simDifficulty;
      const effectiveAdaptive = schedMatch ? schedMatch.difficultyMode === 'adaptive' : simAdaptiveMode;
      const finalDuration = customExamId ? Number(data.durationMinutes) || 60 : Math.max(5, simDurationMins);

      hydrateActivePaperState({
        token: data.examSessionToken,
        classLevel: effectiveClass,
        subject: effectiveSubject,
        examMode: effectiveMode,
        difficulty: effectiveDiff,
        adaptive: effectiveAdaptive,
        durationMins: finalDuration,
        mcqs: Array.isArray(data.mcqs) ? data.mcqs : [],
        shorts: Array.isArray(data.shorts) ? data.shorts : [],
        longs: Array.isArray(data.longs) ? data.longs : [],
        shortTarget: Number(data.shortAttemptTarget) || 0,
        longTarget: Number(data.longAttemptTarget) || 0,
        customMeta: data.customExam || null,
        initialAdaptiveDiff: data.adaptiveState?.currentDifficulty || 'medium',
        maxAdaptiveCount: data.adaptiveState?.maxAdaptiveMcqs || 12,
      });
      setLaunchLoading(false);
      return;
    } catch {
      if (customExamId) {
        setLaunchError('Network error starting scheduled examination.');
        setLaunchLoading(false);
        return;
      }
      // Offline browser fallback (strips answer keys from active state until submission)
      const assembled = simPreviewAssembly;
      if (assembled.mcqs.length === 0 && assembled.shorts.length === 0 && assembled.longs.length === 0) {
        setLaunchError('No questions available for this filter.');
        setLaunchLoading(false);
        return;
      }
      const mcqMap: Record<string, MCQQuestion> = {};
      const qaMap: Record<string, SolvedQuestion> = {};
      assembled.mcqs.forEach((m) => {
        mcqMap[m.id] = m;
      });
      [...assembled.shorts, ...assembled.longs].forEach((q) => {
        qaMap[q.id] = q;
      });
      offlineKeysVaultRef.current = { mcqs: mcqMap, qa: qaMap };

      hydrateActivePaperState({
        token: null,
        classLevel: simClass,
        subject: simSubject,
        examMode: simExamMode,
        difficulty: simDifficulty,
        adaptive: false,
        durationMins: Math.max(5, simDurationMins),
        mcqs: assembled.mcqs.map(sanitizeClientMcq),
        shorts: assembled.shorts.map(sanitizeClientQa),
        longs: assembled.longs.map(sanitizeClientQa),
        shortTarget: assembled.shortAttemptTarget,
        longTarget: assembled.longAttemptTarget,
        customMeta: null,
      });
      setLaunchLoading(false);
    }
  }

  function resumeSavedExamDraft() {
    if (!savedDraft) return;
    setExamSessionToken(savedDraft.examSessionToken || null);
    setSimClass(savedDraft.simClass);
    setSimSubject(savedDraft.simSubject);
    setSimExamMode(savedDraft.simExamMode || 'full-board');
    setSimDifficulty(savedDraft.simDifficulty);
    setSimAdaptiveMode(Boolean(savedDraft.simAdaptiveMode));
    setSimDurationMins(savedDraft.simDurationMins);
    setCustomExamMeta(savedDraft.customExamMeta || null);
    setSimMcqs(savedDraft.simMcqs);
    setSimShortQs(savedDraft.simShortQs);
    setSimLongQs(savedDraft.simLongQs);
    setSimSelectedShortIds(savedDraft.simSelectedShortIds);
    setSimSelectedLongIds(savedDraft.simSelectedLongIds);
    setSimMcqAnswers(savedDraft.simMcqAnswers || {});
    setSimFlagged(savedDraft.simFlagged || {});
    setSimWrittenAnswers(savedDraft.simWrittenAnswers || {});
    setSimWrittenSelfPct({});
    setSimAiFeedbacks({});
    setSimAttemptId(null);
    setSimSubmitted(false);
    setSimPlannerSent(false);
    setActiveMcqIdx(0);
    setSimSecondsLeft(Math.max(30, savedDraft.simSecondsLeft || 600));
    setSimElapsedSeconds(savedDraft.simElapsedSeconds || 0);
    setSimActive(true);
  }

  async function handleAdaptiveNextStep() {
    if (!examSessionToken || simSubmitted || adaptiveAdvancing) return;
    const currentMcq = simMcqs[activeMcqIdx];
    if (!currentMcq) return;
    const selectedIdx = simMcqAnswers[currentMcq.id];
    if (selectedIdx === undefined) return;

    setAdaptiveAdvancing(true);
    try {
      const res = await fetch('/api/exams/adaptive-next', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examSessionToken,
          mcqId: currentMcq.id,
          selectedIndex: selectedIdx,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.currentDifficulty) setAdaptiveDifficulty(data.currentDifficulty);
        if (Array.isArray(data.trajectory)) setAdaptiveTrajectory(data.trajectory);
        if (data.nextMcq) {
          setSimMcqs((prev) => {
            if (prev.some((m) => m.id === data.nextMcq.id)) return prev;
            const nextArr = [...prev, data.nextMcq];
            setActiveMcqIdx(nextArr.length - 1);
            return nextArr;
          });
        } else {
          setAdaptiveComplete(true);
        }
      }
    } catch {
      setAdaptiveComplete(true);
    } finally {
      setAdaptiveAdvancing(false);
    }
  }

  function toggleChosenWrittenQuestion(section: 'B' | 'C', qId: string) {
    if (simSubmitted) return;
    setSimChoiceNotice('');
    if (section === 'B') {
      const limit = customExamMeta
        ? simShortQs.length
        : Math.min(simBlueprint.sectionB.attemptCount, simShortQs.length);
      setSimSelectedShortIds((prev) => {
        if (prev.includes(qId)) return prev.filter((id) => id !== qId);
        if (prev.length >= limit) {
          setSimChoiceNotice(`Section B limit is ${limit} questions. Deselect one before picking another.`);
          return prev;
        }
        return [...prev, qId];
      });
    } else {
      const limit = customExamMeta
        ? simLongQs.length
        : Math.min(simBlueprint.sectionC.attemptCount, simLongQs.length);
      setSimSelectedLongIds((prev) => {
        if (prev.includes(qId)) return prev.filter((id) => id !== qId);
        if (prev.length >= limit) {
          setSimChoiceNotice(`Section C limit is ${limit} questions. Deselect one before picking another.`);
          return prev;
        }
        return [...prev, qId];
      });
    }
  }

  function handleSimWrittenChange(section: 'B' | 'C', qId: string, val: string) {
    setSimWrittenAnswers((prev) => ({ ...prev, [qId]: val }));
    if (val.trim().length > 0) {
      if (section === 'B') {
        const limit = customExamMeta
          ? simShortQs.length
          : Math.min(simBlueprint.sectionB.attemptCount, simShortQs.length);
        setSimSelectedShortIds((prev) => {
          if (prev.includes(qId) || prev.length >= limit) return prev;
          return [...prev, qId];
        });
      } else {
        const limit = customExamMeta
          ? simLongQs.length
          : Math.min(simBlueprint.sectionC.attemptCount, simLongQs.length);
        setSimSelectedLongIds((prev) => {
          if (prev.includes(qId) || prev.length >= limit) return prev;
          return [...prev, qId];
        });
      }
    }
  }

  function updateSimWrittenPct(questionId: string, newPct: number) {
    setSimWrittenSelfPct((prev) => {
      const next = { ...prev, [questionId]: newPct };
      if (simAttemptId) {
        const updated = computeExamBreakdown({
          blueprint: simBlueprint,
          mcqs: simMcqs,
          shortQs: simShortQs,
          longQs: simLongQs,
          selectedShortIds: simSelectedShortIds,
          selectedLongIds: simSelectedLongIds,
          mcqAnswers: simMcqAnswers,
          writtenAnswers: simWrittenAnswers,
          writtenSelfPct: next,
          customPassingPercentage: customExamMeta?.passingPercentage,
          isCustomExam: Boolean(customExamMeta),
        });
        updateExamSimAttempt(simAttemptId, {
          obtainedMarks: updated.obtainedMarks,
          percentage: updated.percentage,
          weakChapters: updated.weakChapters,
          missedTopics: updated.missedTopics,
          grade: updated.grade,
          passed: updated.passed,
          mcqObtainedMarks: updated.mcqObtainedMarks,
          writtenObtainedMarks: updated.writtenObtainedMarks,
          writtenCheckedCount: updated.writtenCheckedCount,
          isEstimatedScore: updated.isEstimatedScore,
        });
      }
      return next;
    });
  }

  async function evaluateSingleSimQuestion(q: SolvedQuestion, targetMarks: number): Promise<number | null> {
    const ans = (simWrittenAnswers[q.id] || '').trim();
    if (ans.length < 5) return null;
    setSimAiCheckingId(q.id);
    try {
      const res = await fetch('/api/ai/evaluate-written', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q.question,
          modelAnswer: q.answer,
          studentAnswer: ans,
          marks: targetMarks,
          classLevel: simClass,
          subject: simSubject,
          subjectCategory: getSubjectCategoryTag(simSubject),
          questionSubType: q.questionSubType || q.type,
          rubricCriteria: q.rubricCriteria || q.keyPoints || [],
          language,
          structured: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSimAiFeedbacks((prev) => ({
          ...prev,
          [q.id]: {
            feedback:
              data.error ||
              'Unable to grade with AI right now. Compare with the Model Marking Key below and pick a Self-Check score.',
          },
        }));
        return null;
      }
      setSimAiFeedbacks((prev) => ({
        ...prev,
        [q.id]: {
          feedback: data.feedback || '',
          corrections: Array.isArray(data.corrections) ? data.corrections : undefined,
          idealModelAnswer: typeof data.idealModelAnswer === 'string' ? data.idealModelAnswer : undefined,
          evaluationDisclaimer:
            typeof data.evaluationDisclaimer === 'string'
              ? data.evaluationDisclaimer
              : 'AI Practice Estimate — Not Official BISE Examiner Marks',
        },
      }));
      if (typeof data.estimatedMarks === 'number' && typeof data.maxMarks === 'number' && data.maxMarks > 0) {
        const pct = Math.round((data.estimatedMarks / data.maxMarks) * 100);
        updateSimWrittenPct(q.id, pct);
        return pct;
      }
    } catch {
      setSimAiFeedbacks((prev) => ({
        ...prev,
        [q.id]: {
          feedback: 'Network issue while calling AI evaluator. Compare with the Model Marking Key below.',
        },
      }));
    } finally {
      setSimAiCheckingId(null);
    }
    return null;
  }

  async function evaluateAllSimWritten() {
    const activeShortSet = new Set(simSelectedShortIds);
    const activeLongSet = new Set(simSelectedLongIds);
    const shortMarksEach = getSimShortQuestionMarks(simBlueprint);
    const longCount = customExamMeta
      ? simLongQs.length
      : Math.min(simBlueprint.sectionC.attemptCount, simLongQs.length);

    const targets: Array<{ q: SolvedQuestion; marks: number }> = [];
    simShortQs.forEach((q) => {
      if (activeShortSet.has(q.id) && (simWrittenAnswers[q.id] || '').trim().length >= 5) {
        targets.push({ q, marks: customExamMeta && q.marks > 0 ? q.marks : shortMarksEach });
      }
    });
    let longIdx = 0;
    simLongQs.forEach((q) => {
      if (activeLongSet.has(q.id)) {
        const m =
          customExamMeta && q.marks > 0
            ? q.marks
            : getSimLongQuestionMarks(simBlueprint, longIdx, longCount);
        longIdx++;
        if ((simWrittenAnswers[q.id] || '').trim().length >= 5) {
          targets.push({ q, marks: m });
        }
      }
    });

    if (targets.length === 0) return;
    setSimBatchChecking(true);
    for (const item of targets) {
      await evaluateSingleSimQuestion(item.q, item.marks);
    }
    setSimBatchChecking(false);
  }

  function sendSimRevisionToPlanner() {
    const due = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
    let createdCount = 0;
    simSummary.weakChapters.forEach((chap) => {
      createdCount += 1;
      addTask({
        title: `Board Revision: ${chap}`,
        subject: simSubject,
        dueDate: due,
        completed: false,
        priority: 'high',
        source: 'quiz-mistake',
        notes: `Identified from Class ${simClass} ${simSubjectName} (${EXAM_MODE_META[simExamMode].shortLabel}).`,
      });
    });
    simSummary.missedTopics.slice(0, 4).forEach((topic) => {
      createdCount += 1;
      addTask({
        title: `Practice Concept: ${topic}`,
        subject: simSubject,
        dueDate: due,
        completed: false,
        priority: 'medium',
        source: 'quiz-mistake',
        notes: `Missed concept during ${simSubjectName} Board Examination Practice.`,
      });
    });
    setSimPlannerSent(true);
    pushNotification({
      title: 'Personalized Revision Plan Scheduled',
      message: `${createdCount} prioritized revision task(s) added to your Study Planner.`,
      category: 'planner',
    });
  }

  function exitSimulationCleanly() {
    setSimExitConfirmOpen(false);
    setSimFullscreen(false);
    exitNativeFullscreenQuietly();
    if (!simSubmitted) {
      discardSavedExamDraft();
    }
    setSimActive(false);
  }

  const simQuickSymbols = useMemo(() => getMathQuickSymbols(simSubject), [simSubject]);

  const simUnansweredMcqCount = simMcqs.filter((q) => simMcqAnswers[q.id] === undefined).length;
  const simFlaggedCount = simMcqs.filter((q) => Boolean(simFlagged[q.id])).length;
  const simUnansweredShortCount = Math.max(
    0,
    simSummary.shortTargetCount -
      simSelectedShortIds.filter((id) => (simWrittenAnswers[id] || '').trim().length > 0).length
  );
  const simUnansweredLongCount = Math.max(
    0,
    simSummary.longTargetCount -
      simSelectedLongIds.filter((id) => (simWrittenAnswers[id] || '').trim().length > 0).length
  );
  const hasAnyWrittenText = [...simSelectedShortIds, ...simSelectedLongIds].some(
    (id) => (simWrittenAnswers[id] || '').trim().length >= 5
  );

  const renderMcqCard = (q: MCQQuestion, idx: number) => {
    const qDiag = q.diagramId ? allDiagrams.find((d) => d.id === q.diagramId) : null;
    const sourceLabel = q.sourceTier ? SOURCE_TIER_LABELS[q.sourceTier]?.short : undefined;

    return (
      <div
        key={q.id}
        id={`exam-mcq-${idx}`}
        className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-3"
      >
        {q.passageText && (
          <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-slate-200">
            <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">Comprehension Passage</p>
            <p dir="auto" className="whitespace-pre-line">{q.passageText}</p>
          </div>
        )}

        {qDiag && (
          <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-[#1E3554] dark:bg-[#12243A]">
            <ScientificSvgRenderer diagram={qDiag} selectedAnnotationId={null} onSelectAnnotation={() => {}} />
          </div>
        )}

        {q.diagramImageUrl && (
          <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-[#1E3554] dark:bg-[#12243A]">
            <img
              src={q.diagramImageUrl}
              alt={`Diagram for Q${idx + 1}`}
              className="max-h-56 rounded object-contain mx-auto"
            />
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-[#A8B7CA]">
              <span>Q{idx + 1}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{q.difficulty || 'medium'}</span>
              {sourceLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{sourceLabel}</span>
                </>
              )}
              {q.chapterTitle && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{q.chapterTitle}</span>
                </>
              )}
              <QuestionVerificationBadge sourceReference={q.sourceReference} />
            </div>
            <p dir="auto" className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
              {q.question}
            </p>
          </div>

          {!simSubmitted && (
            <button
              type="button"
              onClick={() => setSimFlagged((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
              className={`shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold ${
                simFlagged[q.id]
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  : 'border-slate-200 text-slate-500 hover:border-amber-500/40 dark:border-[#1E3554] dark:text-[#A8B7CA]'
              }`}
            >
              <Flag className="h-3 w-3" />
              <span>{simFlagged[q.id] ? 'Marked' : 'Mark Review'}</span>
            </button>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((opt, optIdx) => {
            const selected = simMcqAnswers[q.id] === optIdx;
            const isCorrect = simSubmitted && q.correctIndex === optIdx;
            let cls =
              'border-slate-200 bg-white hover:border-[#28C7F7]/60 dark:border-[#1E3554] dark:bg-[#12243A]';
            if (simSubmitted) {
              if (isCorrect) cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
              else if (selected) cls = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
            } else if (selected) {
              cls = 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-900 dark:text-[#F8FAFC]';
            }
            return (
              <button
                key={optIdx}
                type="button"
                disabled={simSubmitted}
                onClick={() => setSimMcqAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                className={`rounded-lg border px-3 py-2.5 text-start text-xs font-medium transition-colors ${cls}`}
              >
                <span dir="auto">
                  <strong className="font-mono me-1.5">{String.fromCharCode(65 + optIdx)}.</strong>
                  {opt}
                </span>
              </button>
            );
          })}
        </div>

        {simSubmitted && q.explanation && (
          <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-[#1E3554] dark:bg-[#12243A]">
            <p dir="auto" className="text-[11px] text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
              <strong className="text-emerald-600 dark:text-emerald-400">Marking Key Note:</strong> {q.explanation}
            </p>
          </div>
        )}
      </div>
    );
  };

  if (!simActive) {
    return (
      <div className="space-y-6">
        {savedDraft && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                Unfinished Board Examination Draft Found
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-200 tabular-nums">
                Class {savedDraft.simClass} · {savedDraft.simSubject.toUpperCase()} ·{' '}
                {(EXAM_MODE_META[savedDraft.simExamMode] || EXAM_MODE_META['full-board']).shortLabel} ·{' '}
                {Math.floor((savedDraft.simSecondsLeft || 0) / 60)}m left · Saved {savedDraft.savedAt.slice(11, 16)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resumeSavedExamDraft}
                className="rounded-lg bg-[#28C7F7] px-3.5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
              >
                Resume Paper
              </button>
              <button
                type="button"
                onClick={discardSavedExamDraft}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-200"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Discard</span>
              </button>
            </div>
          </div>
        )}

        {/* Scheduled / Custom Examinations Published by Admin */}
        {(loadingScheduled || scheduledExams.length > 0) && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-sky-600 dark:text-[#28C7F7]" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Scheduled &amp; Custom Board Examinations
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                {scheduledExams.length} published exam(s)
              </span>
            </div>

            {loadingScheduled ? (
              <p className="text-xs text-slate-500">Checking published exams...</p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {scheduledExams.map((exam) => {
                  const isBlocked = exam.scheduleStatus !== 'active';
                  return (
                    <div
                      key={exam.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-sky-700 dark:text-[#28C7F7]">
                            Class {exam.classLevel} · {exam.subject.toUpperCase()} · {exam.board}
                          </span>
                          <span
                            className={`font-mono text-[11px] font-bold capitalize ${
                              exam.scheduleStatus === 'active'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : exam.scheduleStatus === 'upcoming'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-500'
                            }`}
                          >
                            {exam.scheduleStatus}
                          </span>
                        </div>
                        <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">{exam.title}</h4>
                        <p className="text-[11px] text-slate-600 dark:text-[#A8B7CA] tabular-nums">
                          {exam.totalMarks} Marks · {exam.durationMinutes} mins · Pass {exam.passingPercentage}% ·{' '}
                          {exam.mcqCount} MCQs / {exam.shortCount} Short / {exam.longCount} Long
                        </p>
                        {exam.instructions && (
                          <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA] line-clamp-2">{exam.instructions}</p>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isBlocked || launchLoading}
                        onClick={() => void launchExamSimulation(exam.id)}
                        className="w-full rounded-lg bg-[#28C7F7] px-3.5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
                      >
                        {exam.scheduleStatus === 'active'
                          ? 'Start Scheduled Examination'
                          : exam.scheduleStatus === 'upcoming'
                          ? `Opens ${exam.startsAt ? new Date(exam.startsAt).toLocaleString() : 'Soon'}`
                          : 'Submission Window Closed'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Main 8-Mode Board Examination Builder */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Board Examination Practice — Sindh Board (BISE Hyderabad / BSEK)
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                Choose from 8 exam modes, 4+ difficulty levels, adaptive stepping, and authentic Section A/B/C board papers.
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-sky-600 dark:text-[#28C7F7]">
              {profile.board}
            </span>
          </div>

          {launchError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-200">
              {launchError}
            </div>
          )}

          {/* 8 Exam Modes Grid */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
              1. Select Examination Mode (8 Board Practice Formats)
            </label>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {(Object.keys(EXAM_MODE_META) as BoardExamMode[]).map((modeId) => {
                const meta = EXAM_MODE_META[modeId];
                const selected = simExamMode === modeId;
                return (
                  <button
                    key={modeId}
                    type="button"
                    onClick={() => setSimExamMode(modeId)}
                    className={`rounded-xl border p-3 text-start transition-colors space-y-1 ${
                      selected
                        ? 'border-[#28C7F7] bg-[#28C7F7]/10'
                        : 'border-slate-200 bg-slate-50/70 hover:border-[#28C7F7]/60 dark:border-[#1E3554] dark:bg-[#0D1B2D]'
                    }`}
                  >
                    <p className="font-display text-xs font-bold text-slate-900 dark:text-white">
                      {meta.shortLabel}
                    </p>
                    <p className="text-[11px] leading-snug text-slate-600 dark:text-[#A8B7CA] line-clamp-2">
                      {meta.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Config Row */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              <label className="block text-xs font-medium mb-1">Difficulty Level</label>
              <select
                value={simDifficulty}
                onChange={(e) => setSimDifficulty(e.target.value as ExamDifficultyMode)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="easy">Easy (Foundational)</option>
                <option value="medium">Medium (Standard Board)</option>
                <option value="hard">Hard (Distinction / A-1)</option>
                <option value="board-challenge">Board Challenge (Top Merit)</option>
                <option value="full-board">Full Board Balance</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Exam Timer</label>
              <select
                value={simDurationMins}
                onChange={(e) => setSimDurationMins(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value={15}>15 Minutes (Sprint)</option>
                <option value={30}>30 Minutes (Unit Test)</option>
                <option value={45}>45 Minutes (Short Exam)</option>
                <option value={60}>60 Minutes (Quick Mock)</option>
                <option value={90}>90 Minutes (Half-Book)</option>
                <option value={simBlueprint.fullBoardMinutes}>
                  {simBlueprint.fullBoardMinutes} Minutes (Full BISE Timer)
                </option>
              </select>
            </div>
          </div>

          {/* Conditional Sub-Selectors (Chapter / Half-Book / Monthly) + Adaptive Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              {simExamMode === 'chapter' && (
                <div className="min-w-[240px] flex-1 max-w-md">
                  <label className="block text-[11px] font-semibold mb-1">Target Chapter</label>
                  <select
                    value={simChapterId}
                    onChange={(e) => setSimChapterId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                  >
                    {subjectChapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        Ch {c.number}: {language === 'ur' ? c.titleUr : c.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {simExamMode === 'half-book' && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold">Syllabus Half:</span>
                  {(['first', 'second'] as const).map((half) => (
                    <button
                      key={half}
                      type="button"
                      onClick={() => setSimHalfPart(half)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        simHalfPart === half
                          ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-800 dark:text-[#28C7F7]'
                          : 'border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A]'
                      }`}
                    >
                      {half === 'first' ? 'First Half Chapters' : 'Second Half Chapters'}
                    </button>
                  ))}
                </div>
              )}

              {simExamMode === 'monthly' && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold">Monthly Unit:</span>
                  {([1, 2, 3] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setSimMonthUnit(u)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                        simMonthUnit === u
                          ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-800 dark:text-[#28C7F7]'
                          : 'border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A]'
                      }`}
                    >
                      Unit {u}
                    </button>
                  ))}
                </div>
              )}

              {simExamMode !== 'chapter' && simExamMode !== 'half-book' && simExamMode !== 'monthly' && (
                <p className="text-xs text-slate-600 dark:text-[#A8B7CA] tabular-nums">
                  Scope: <strong>{targetedChapterPreview.length}</strong> chapter(s) from Class {simClass} {simSubjectName}
                </p>
              )}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={simAdaptiveMode}
                onChange={(e) => setSimAdaptiveMode(e.target.checked)}
                className="rounded border-slate-300 text-purple-600"
              />
              <TrendingUp className="h-3.5 w-3.5 text-purple-500" />
              <span>Adaptive Test Mode (Dynamic MCQ Stepping)</span>
            </label>
          </div>

          {/* Provenance & Bank Coverage Transparency Notice */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-[#1E3554] dark:bg-[#0D1B2D] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-[#A8B7CA]">
            <span>
              Selected Paper Assembly: <strong className="tabular-nums">{simPreviewAssembly.mcqs.length}</strong> MCQs ·{' '}
              <strong className="tabular-nums">{simPreviewAssembly.shorts.length}</strong> Short Choices ·{' '}
              <strong className="tabular-nums">{simPreviewAssembly.longs.length}</strong> Long Choices
            </span>
            <span>
              {simPreviewAssembly.provenanceSummary.verifiedPastPaperCount > 0
                ? `${simPreviewAssembly.provenanceSummary.verifiedPastPaperCount} cited past-paper ref(s) · ${simPreviewAssembly.provenanceSummary.practiceGeneratedCount} practice (not board-verified)`
                : `${simPreviewAssembly.mcqs.length + simPreviewAssembly.shorts.length + simPreviewAssembly.longs.length} practice / pattern items (0 cited past-paper refs for this filter)`}
            </span>
          </div>

          {/* Live Subject-Specific Blueprint */}
          <ExamPaperBlueprintCard
            blueprint={simBlueprint}
            subjectName={simSubjectName}
            examMode={simExamMode}
            difficultyMode={simDifficulty}
            adaptiveMode={simAdaptiveMode}
            availableMcqsCount={simPreviewAssembly.mcqs.length}
            availableShortsCount={simPreviewAssembly.shorts.length}
            availableLongsCount={simPreviewAssembly.longs.length}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 dark:border-[#1E3554] pt-4">
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA] tabular-nums">
              Server-verified marking · Answer keys locked during exam · Auto-submit on expiry
            </p>
            <button
              type="button"
              disabled={launchLoading}
              onClick={() => void launchExamSimulation()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-5 py-2.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60 whitespace-nowrap"
            >
              {launchLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}
              <span>
                {launchLoading
                  ? 'Assembling Exam Paper...'
                  : `Begin ${EXAM_MODE_META[simExamMode].shortLabel}`}
              </span>
            </button>
          </div>
        </div>

        {/* Completed Examination History */}
        {examSimAttempts.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
              Completed Examination Papers ({examSimAttempts.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E3554] text-slate-500">
                    <th className="py-2 pe-4">Date</th>
                    <th className="py-2 pe-4">Paper</th>
                    <th className="py-2 pe-4">Mode</th>
                    <th className="py-2 pe-4">Marks</th>
                    <th className="py-2 pe-4">Grade</th>
                    <th className="py-2">Weak Chapters</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3554]">
                  {examSimAttempts.map((sim) => {
                    const gradeInfo = calculateBiseGrade(sim.percentage);
                    const modeLabel = sim.examTypeMode
                      ? EXAM_MODE_META[sim.examTypeMode]?.shortLabel || sim.examTypeMode
                      : 'Board Exam';
                    return (
                      <tr key={sim.id}>
                        <td className="py-2.5 pe-4 font-mono tabular-nums">{sim.date.slice(0, 10)}</td>
                        <td className="py-2.5 pe-4 font-semibold">
                          Class {sim.classLevel} · {sim.subject.toUpperCase()}
                        </td>
                        <td className="py-2.5 pe-4 text-slate-600 dark:text-[#A8B7CA]">
                          {modeLabel}
                          {sim.adaptiveMode ? ' (Adaptive)' : ''}
                        </td>
                        <td className="py-2.5 pe-4 font-mono font-bold text-sky-600 dark:text-[#28C7F7] tabular-nums">
                          {sim.obtainedMarks}/{sim.totalMarks} ({sim.percentage}%)
                        </td>
                        <td className="py-2.5 pe-4 font-mono font-bold tabular-nums">
                          <span className={gradeInfo.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                            {sim.grade || gradeInfo.grade}
                          </span>
                        </td>
                        <td className="py-2.5 text-slate-500 dark:text-[#A8B7CA]">
                          {sim.weakChapters.length > 0 ? sim.weakChapters.join(', ') : 'Strong across sections'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== ACTIVE EXAMINATION HALL VIEW ====================
  const timerColorCls =
    simSecondsLeft <= 300
      ? 'border-rose-500/50 bg-rose-500/15 text-rose-500'
      : 'border-amber-500/40 bg-amber-500/10 text-amber-500';
  const currentMcq = simMcqs[activeMcqIdx] || simMcqs[0];

  return (
    <div
      className={
        simFullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto bg-[#F4F7FB] dark:bg-[#07111F] p-4 sm:p-6 space-y-6'
          : 'space-y-6'
      }
    >
      {/* Sticky Exam Hall Bar */}
      <div className="sticky top-0 z-20 rounded-2xl border border-slate-200 bg-white/95 backdrop-blur p-4 dark:border-[#1E3554] dark:bg-[#12243A]/95 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="min-w-0">
          <p className="text-[11px] font-mono text-sky-600 dark:text-[#28C7F7] truncate">
            {profile.board} · {customExamMeta ? customExamMeta.title : EXAM_MODE_META[simExamMode].shortLabel} ·{' '}
            {DIFFICULTY_MODE_META[simDifficulty].label}
            {simAdaptiveMode ? ' · Adaptive' : ''}
          </p>
          <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
            Class {simClass} · {simSubjectName} ({simSummary.totalMarks} Marks)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!simSubmitted && (
            <span className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold tabular-nums ${timerColorCls}`}>
              <Clock className="h-3.5 w-3.5" />
              {Math.floor(simSecondsLeft / 60)}:{String(simSecondsLeft % 60).padStart(2, '0')}
            </span>
          )}

          <button
            type="button"
            onClick={toggleExamFullscreen}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-[#A8B7CA]"
          >
            {simFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{simFullscreen ? 'Exit Full' : 'Fullscreen'}</span>
          </button>

          {!simSubmitted ? (
            <>
              <button
                type="button"
                onClick={() => setSimExitConfirmOpen(true)}
                className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-[#A8B7CA]"
              >
                Exit
              </button>
              <button
                type="button"
                disabled={simSubmitting}
                onClick={() => setSimSubmitModalOpen(true)}
                className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60 whitespace-nowrap"
              >
                {simSubmitting ? 'Submitting...' : 'Review & Submit'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={exitSimulationCleanly}
              className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F]"
            >
              Exit Examination
            </button>
          )}
        </div>
      </div>

      {/* Custom Exam Instructions Banner */}
      {customExamMeta?.instructions && !simSubmitted && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-50/70 px-4 py-3 text-xs text-slate-700 dark:bg-[#12243A] dark:text-[#A8B7CA]">
          <strong className="text-sky-700 dark:text-[#28C7F7]">Paper Instructions:</strong> {customExamMeta.instructions}
        </div>
      )}

      {/* Post-Submission Diagnostic Scorecard */}
      {simSubmitted && (
        <ExamResultReport
          board={profile.board}
          classLevel={simClass}
          subjectId={simSubject}
          subjectName={simSubjectName}
          blueprint={simBlueprint}
          examMode={simExamMode}
          difficultyMode={simDifficulty}
          adaptiveMode={simAdaptiveMode}
          adaptiveTrajectory={adaptiveTrajectory}
          customExamTitle={customExamMeta?.title}
          passingPercentage={customExamMeta?.passingPercentage}
          summary={simSummary}
          elapsedSeconds={simElapsedSeconds}
          avgSecondsPerQuestion={simAvgPaceSeconds}
          batchChecking={simBatchChecking}
          plannerSent={simPlannerSent}
          hasAnyWrittenText={hasAnyWrittenText}
          onAiGradeAllWritten={evaluateAllSimWritten}
          onSendWeakToPlanner={sendSimRevisionToPlanner}
          onAskTutorWeak={(weakChaps) => {
            const topicText =
              weakChaps.length > 0
                ? weakChaps.join(', ')
                : `Class ${simClass} ${simSubjectName} paper sections`;
            onAskTutor(
              `I just completed a Class ${simClass} ${simSubjectName} Sindh Board exam (${simSummary.obtainedMarks}/${simSummary.totalMarks} marks, ${simSummary.percentage}%). Help me revise my weak areas: ${topicText}. Give clear key definitions, formulas/equations, and common board pitfalls.`,
              simSubject,
              simClass
            );
          }}
          onPrint={() => window.print()}
        />
      )}

      {/* Interactive Exam Navigator Palette */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            Question Navigator Palette
          </span>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-[#A8B7CA]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#28C7F7]" /> Answered
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Marked
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-200 dark:bg-[#0D1B2D]" /> Unanswered
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {simMcqs.map((q, idx) => {
            const isCurrent = mcqViewMode === 'single' && idx === activeMcqIdx;
            const isMarked = Boolean(simFlagged[q.id]);
            const isAns = simMcqAnswers[q.id] !== undefined;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setActiveMcqIdx(idx);
                  const el = document.getElementById(`exam-mcq-${idx}`) || document.getElementById('exam-sec-a');
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className={`h-7 min-w-[28px] rounded px-1.5 font-mono text-[11px] font-bold tabular-nums transition-colors ${
                  isCurrent
                    ? 'ring-2 ring-[#28C7F7] bg-[#28C7F7] text-[#07111F]'
                    : isMarked
                    ? 'bg-amber-500/20 text-amber-500 border border-amber-500/50'
                    : isAns
                    ? 'bg-[#28C7F7]/20 text-sky-700 dark:text-[#28C7F7]'
                    : 'bg-slate-100 text-slate-600 dark:bg-[#0D1B2D] dark:text-[#A8B7CA]'
                }`}
              >
                A{idx + 1}
              </button>
            );
          })}
          {simShortQs.map((q, idx) => {
            const isChosen = simSelectedShortIds.includes(q.id);
            const hasAns = (simWrittenAnswers[q.id] || '').trim().length > 0;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  document.getElementById(`exam-written-${q.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className={`h-7 min-w-[32px] rounded px-1.5 font-mono text-[11px] font-bold tabular-nums ${
                  hasAns
                    ? 'bg-[#28C7F7]/20 text-sky-700 dark:text-[#28C7F7]'
                    : isChosen
                    ? 'border border-slate-300 bg-white text-slate-700 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-slate-200'
                    : 'bg-slate-100/60 text-slate-400 dark:bg-[#0D1B2D]/50'
                }`}
              >
                B{idx + 1}
              </button>
            );
          })}
          {simLongQs.map((q, idx) => {
            const isChosen = simSelectedLongIds.includes(q.id);
            const hasAns = (simWrittenAnswers[q.id] || '').trim().length > 0;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  document.getElementById(`exam-written-${q.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className={`h-7 min-w-[32px] rounded px-1.5 font-mono text-[11px] font-bold tabular-nums ${
                  hasAns
                    ? 'bg-[#28C7F7]/20 text-sky-700 dark:text-[#28C7F7]'
                    : isChosen
                    ? 'border border-slate-300 bg-white text-slate-700 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-slate-200'
                    : 'bg-slate-100/60 text-slate-400 dark:bg-[#0D1B2D]/50'
                }`}
              >
                C{idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {simChoiceNotice && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-700 dark:text-amber-200">
          {simChoiceNotice}
        </div>
      )}

      {/* SECTION A: MCQs */}
      {simMcqs.length > 0 && (
        <div
          id="exam-sec-a"
          dir={simBlueprint.rtl ? 'rtl' : 'ltr'}
          className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#1E3554] pb-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {simBlueprint.sectionA.title} ({simSummary.mcqTotalMarks} Marks)
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                {simAdaptiveMode
                  ? `Adaptive Stepping Mode · Live Difficulty: ${adaptiveDifficulty.toUpperCase()} (${simMcqs.length}/${adaptiveMaxMcqs} Questions)`
                  : simBlueprint.sectionA.subtitle}
              </p>
            </div>

            {!simAdaptiveMode && (
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0D1B2D] no-print" dir="ltr">
                <button
                  type="button"
                  onClick={() => setMcqViewMode('single')}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold ${
                    mcqViewMode === 'single'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                      : 'text-slate-600 dark:text-[#A8B7CA]'
                  }`}
                >
                  <LayoutGrid className="h-3 w-3" />
                  <span>One-by-One</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMcqViewMode('all')}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold ${
                    mcqViewMode === 'all'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                      : 'text-slate-600 dark:text-[#A8B7CA]'
                  }`}
                >
                  <List className="h-3 w-3" />
                  <span>All ({simMcqs.length})</span>
                </button>
              </div>
            )}
          </div>

          {mcqViewMode === 'single' && !simSubmitted && currentMcq ? (
            <div className="space-y-4">
              {renderMcqCard(currentMcq, activeMcqIdx)}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 no-print" dir="ltr">
                <button
                  type="button"
                  disabled={activeMcqIdx === 0}
                  onClick={() => setActiveMcqIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold disabled:opacity-40 dark:border-[#1E3554]"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </button>

                {simAdaptiveMode && activeMcqIdx === simMcqs.length - 1 && !adaptiveComplete ? (
                  <button
                    type="button"
                    disabled={simMcqAnswers[currentMcq.id] === undefined || adaptiveAdvancing}
                    onClick={() => void handleAdaptiveNextStep()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500 disabled:opacity-50"
                  >
                    {adaptiveAdvancing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <TrendingUp className="h-3.5 w-3.5" />}
                    <span>
                      {simMcqs.length >= adaptiveMaxMcqs ? 'Lock Final Adaptive MCQ' : 'Lock Answer & Next Adaptive Q'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={activeMcqIdx >= simMcqs.length - 1}
                    onClick={() => setActiveMcqIdx((i) => Math.min(simMcqs.length - 1, i + 1))}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-40"
                  >
                    <span>Next Question</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>

              {simAdaptiveMode && adaptiveComplete && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Adaptive MCQ sequence complete! Complete Sections B &amp; C below or click Review &amp; Submit.</span>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">{simMcqs.map((q, idx) => renderMcqCard(q, idx))}</div>
          )}
        </div>
      )}

      {/* SECTION B & SECTION C */}
      {(
        [
          {
            sectionKey: 'B' as const,
            title: simBlueprint.sectionB.title,
            subtitle: simBlueprint.sectionB.subtitle,
            list: simShortQs,
            selectedIds: simSelectedShortIds,
            targetCount: simSummary.shortTargetCount,
            rows: 4,
          },
          {
            sectionKey: 'C' as const,
            title: simBlueprint.sectionC.title,
            subtitle: simBlueprint.sectionC.subtitle,
            list: simLongQs,
            selectedIds: simSelectedLongIds,
            targetCount: simSummary.longTargetCount,
            rows: 7,
          },
        ] as const
      ).map((sec) => {
        if (sec.list.length === 0) return null;
        let chosenOrderIdx = 0;
        return (
          <div
            key={sec.sectionKey}
            id={`exam-sec-${sec.sectionKey.toLowerCase()}`}
            dir={simBlueprint.rtl ? 'rtl' : 'ltr'}
            className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#1E3554] pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {sec.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">{sec.subtitle}</p>
              </div>
              <span className="font-mono text-xs font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                Attempt Quota: {sec.selectedIds.length} / {sec.targetCount} Selected
              </span>
            </div>

            {sec.list.map((q, idx) => {
              const isChosen = sec.selectedIds.includes(q.id);
              const qMarks =
                customExamMeta && q.marks > 0
                  ? q.marks
                  : sec.sectionKey === 'B'
                  ? getSimShortQuestionMarks(simBlueprint)
                  : getSimLongQuestionMarks(
                      simBlueprint,
                      isChosen ? chosenOrderIdx++ : chosenOrderIdx,
                      sec.targetCount
                    );
              const ansText = simWrittenAnswers[q.id] || '';
              const selfPct = simWrittenSelfPct[q.id];
              const awardedMarks =
                ansText.trim().length > 0 && typeof selfPct === 'number'
                  ? Math.round((qMarks * selfPct) / 100)
                  : 0;
              const qDiag = q.diagramId ? allDiagrams.find((d) => d.id === q.diagramId) : null;
              const aiFeedbackObj = simAiFeedbacks[q.id];

              return (
                <div
                  key={q.id}
                  id={`exam-written-${q.id}`}
                  className={`rounded-xl border p-4 space-y-3 transition-opacity ${
                    isChosen
                      ? 'border-slate-200 bg-slate-50 dark:border-[#1E3554] dark:bg-[#0D1B2D]'
                      : 'border-dashed border-slate-200 bg-slate-50/50 opacity-75 dark:border-[#1E3554]/70 dark:bg-[#0D1B2D]/40'
                  }`}
                >
                  {q.passageText && (
                    <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-slate-200">
                      <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">Reference Passage</p>
                      <p dir="auto" className="whitespace-pre-line">{q.passageText}</p>
                    </div>
                  )}

                  {qDiag && (
                    <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-[#1E3554] dark:bg-[#12243A]">
                      <ScientificSvgRenderer diagram={qDiag} selectedAnnotationId={null} onSelectAnnotation={() => {}} />
                    </div>
                  )}

                  {q.diagramImageUrl && (
                    <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-[#1E3554] dark:bg-[#12243A]">
                      <img src={q.diagramImageUrl} alt={`Figure for ${sec.sectionKey}${idx + 1}`} className="max-h-56 mx-auto rounded object-contain" />
                    </div>
                  )}

                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <p className="text-[11px] font-mono text-slate-500 dark:text-[#A8B7CA]">
                        {sec.sectionKey}{idx + 1} · {q.chapterTitle}
                        {q.sourceTier ? ` · ${SOURCE_TIER_LABELS[q.sourceTier]?.short}` : ''}
                      </p>
                      <div className="pt-0.5">
                        <QuestionVerificationBadge sourceReference={q.sourceReference} />
                      </div>
                      <p dir="auto" className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                        {q.question}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs font-bold text-sky-600 dark:text-[#28C7F7] tabular-nums">
                        {qMarks} Marks
                      </span>
                      {!simSubmitted && sec.list.length > sec.targetCount && (
                        <button
                          type="button"
                          onClick={() => toggleChosenWrittenQuestion(sec.sectionKey, q.id)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            isChosen
                              ? 'bg-[#28C7F7] text-[#07111F]'
                              : 'border border-slate-300 text-slate-600 dark:border-[#1E3554] dark:text-[#A8B7CA]'
                          }`}
                        >
                          {isChosen ? 'Selected ✓' : 'Select Choice'}
                        </button>
                      )}
                    </div>
                  </div>

                  {(isChosen || ansText.trim().length > 0) && (
                    <>
                      {!simSubmitted && simQuickSymbols.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1" dir="ltr">
                          <span className="text-[10px] text-slate-400 me-1">Symbols:</span>
                          {simQuickSymbols.map((sym) => (
                            <button
                              key={sym}
                              type="button"
                              onClick={() => handleSimWrittenChange(sec.sectionKey, q.id, ansText + sym)}
                              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] hover:border-[#28C7F7] dark:border-[#1E3554] dark:bg-[#12243A]"
                            >
                              {sym}
                            </button>
                          ))}
                        </div>
                      )}
                      <textarea
                        dir="auto"
                        rows={sec.rows}
                        disabled={simSubmitted}
                        value={ansText}
                        onChange={(e) => handleSimWrittenChange(sec.sectionKey, q.id, e.target.value)}
                        placeholder={
                          simBlueprint.rtl
                            ? 'بورڈ امتحان کے مطابق اپنا جواب تحریر کریں...'
                            : 'Write your structured Sindh Board examination answer...'
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed dark:border-[#1E3554] dark:bg-[#12243A] focus:border-[#28C7F7] focus:outline-none"
                      />
                    </>
                  )}

                  {simSubmitted && isChosen && (
                    <div className="space-y-3 border-t border-slate-200 dark:border-[#1E3554] pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-bold text-emerald-500">Model Marking Key:</p>
                        {ansText.trim().length >= 5 && (
                          <button
                            type="button"
                            disabled={simAiCheckingId === q.id || simBatchChecking}
                            onClick={() => void evaluateSingleSimQuestion(q, qMarks)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#28C7F7]/40 bg-[#28C7F7]/10 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-[#28C7F7] hover:bg-[#28C7F7]/20 disabled:opacity-50 no-print"
                          >
                            {simAiCheckingId === q.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Sparkles className="h-3 w-3" />
                            )}
                            <span>{simAiCheckingId === q.id ? 'Checking...' : 'AI Rubric Grade'}</span>
                          </button>
                        )}
                      </div>

                      <p dir="auto" className="whitespace-pre-line text-xs text-slate-600 dark:text-[#A8B7CA]">
                        {q.answer}
                      </p>

                      {(q.rubricCriteria || q.keyPoints) && (
                        <ul dir="auto" className="list-disc ps-5 text-[11px] text-slate-500 dark:text-[#A8B7CA] space-y-0.5">
                          {(q.rubricCriteria || q.keyPoints || []).map((kp) => (
                            <li key={kp}>{kp}</li>
                          ))}
                        </ul>
                      )}

                      {aiFeedbackObj && (
                        <div className="rounded-lg border border-sky-500/30 bg-sky-50/70 p-3 dark:bg-[#12243A] text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-bold text-sky-700 dark:text-[#28C7F7]">
                              Estimated AI Examiner Feedback
                            </p>
                            {aiFeedbackObj.evaluationDisclaimer && (
                              <span className="text-[10px] font-medium text-slate-500 dark:text-[#A8B7CA]">
                                {aiFeedbackObj.evaluationDisclaimer}
                              </span>
                            )}
                          </div>
                          <RichMessageRenderer content={aiFeedbackObj.feedback} />
                          {aiFeedbackObj.corrections && aiFeedbackObj.corrections.length > 0 && (
                            <div className="border-t border-slate-200/70 dark:border-[#1E3554] pt-2">
                              <p className="font-bold text-amber-600 dark:text-amber-400">Specific Corrections:</p>
                              <ul className="list-disc ps-4 mt-1 space-y-0.5 text-slate-600 dark:text-[#A8B7CA]">
                                {aiFeedbackObj.corrections.map((c, ci) => (
                                  <li key={ci}>{c}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {aiFeedbackObj.idealModelAnswer && (
                            <div className="border-t border-slate-200/70 dark:border-[#1E3554] pt-2">
                              <p className="font-bold text-emerald-600 dark:text-emerald-400">Board-Standard Ideal Answer:</p>
                              <p dir="auto" className="whitespace-pre-line mt-1 text-slate-600 dark:text-[#A8B7CA]">
                                {aiFeedbackObj.idealModelAnswer}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {ansText.trim().length === 0 ? (
                          <span className="text-xs font-semibold text-rose-500 tabular-nums">
                            Unanswered: 0 / {qMarks} Marks
                          </span>
                        ) : selfPct === undefined ? (
                          <span className="text-xs font-semibold text-amber-500 tabular-nums">
                            Pending Check (0 / {qMarks} Marks) — Grade with AI or select Self-Check %:
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                            Estimated Marks: {awardedMarks} / {qMarks} ({selfPct}%)
                          </span>
                        )}
                        {ansText.trim().length > 0 &&
                          [0, 25, 50, 75, 100].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => updateSimWrittenPct(q.id, pct)}
                              className={`rounded px-2 py-0.5 text-xs font-bold tabular-nums ${
                                selfPct === pct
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
              );
            })}
          </div>
        );
      })}

      {/* Pre-Submit Confirmation Modal */}
      {simSubmitModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <span>Submit Examination Paper?</span>
              </h3>
              <button
                type="button"
                onClick={() => setSimSubmitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5 text-xs text-slate-600 dark:text-[#A8B7CA] tabular-nums">
              <p>Unanswered Section A MCQs: <strong>{simUnansweredMcqCount}</strong> of {simMcqs.length}</p>
              <p>Flagged MCQs for Review: <strong>{simFlaggedCount}</strong></p>
              <p>Unanswered Chosen Section B Short Qs: <strong>{simUnansweredShortCount}</strong> of {simSummary.shortTargetCount}</p>
              <p>Unanswered Chosen Section C Long Qs: <strong>{simUnansweredLongCount}</strong> of {simSummary.longTargetCount}</p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSimSubmitModalOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-4 py-2 text-xs font-semibold"
              >
                Return to Paper
              </button>
              <button
                type="button"
                disabled={simSubmitting}
                onClick={() => void finalizeExamSimulation()}
                className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
              >
                Confirm &amp; Submit Paper
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {simExitConfirmOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Leave Examination Hall?
            </h3>
            <p className="text-xs text-slate-600 dark:text-[#A8B7CA]">
              You can stay and submit later, or exit and discard this unsubmitted paper draft.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSimExitConfirmOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-4 py-2 text-xs font-semibold"
              >
                Continue Exam
              </button>
              <button
                type="button"
                onClick={exitSimulationCleanly}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
              >
                Discard &amp; Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
