import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Atom,
  Award,
  BarChart3,
  BookMarked,
  Bookmark,
  BookOpen,
  Calculator,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardCheck,
  Clock,
  Edit3,
  FileText,
  Flame,
  GraduationCap,
  NotebookPen,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { DailyChallengeCard } from '../../components/DailyChallengeCard';
import { CardSkeleton, EmptyState, ErrorBanner } from '../../components/UiStates';
import { useEdu } from '../../context/EduContext';
import type { ClassLevel, SubjectId } from '../../types/edu';
import { loadLectureProgress } from '../../utils/lectureProgress';

function formatStudyDuration(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0m';
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export const DashboardPage: React.FC = () => {
  const {
    t,
    language,
    darkMode,
    profile,
    authSession,
    updateProfile,
    allSubjects,
    allChapters,
    quizHistory,
    shortLongAttempts,
    examSimAttempts,
    recentOpened,
    notes,
    tasks,
    studySessions,
    completedChapterIds,
    inProgressChapterIds,
    setChapterStatus,
    logStudySession,
    xp,
    weeklyXpGoal,
    xpHistory,
    unlockedBadges,
    gamificationConfig,
    dailyChallenges,
    isLoadingPapers,
    contentError,
    refreshDynamicContent,
    loadDemoData,
    resetDemoData,
    toggleTask,
  } = useEdu();

  const navigate = useNavigate();
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.name);
  const [selectedClassView, setSelectedClassView] = useState<ClassLevel>(profile.classLevel);
  const [expandedSubjectId, setExpandedSubjectId] = useState<SubjectId | null>(null);
  const [sessionToast, setSessionToast] = useState(false);
  const dailyChallengeRef = useRef<HTMLElement>(null);

  const lectureUserId = authSession?.userId || 'guest';
  const [lectureProgress, setLectureProgress] = useState(() => loadLectureProgress(lectureUserId));

  useEffect(() => {
    setSelectedClassView(profile.classLevel);
  }, [profile.classLevel]);

  useEffect(() => {
    const refresh = () => setLectureProgress(loadLectureProgress(lectureUserId));
    refresh();
    window.addEventListener('edubridge:lecture-progress-changed', refresh);
    return () => window.removeEventListener('edubridge:lecture-progress-changed', refresh);
  }, [lectureUserId]);

  const todayIso = new Date().toISOString().slice(0, 10);

  // 1. Real test & score statistics
  const totalCompletedTests = quizHistory.length + examSimAttempts.length + shortLongAttempts.length;

  const avgScore = useMemo(() => {
    const scored = [
      ...quizHistory.map((q) => q.percentage),
      ...examSimAttempts.map((e) => e.percentage),
    ];
    if (scored.length === 0) return null;
    const sum = scored.reduce((acc, val) => acc + val, 0);
    return Math.round(sum / scored.length);
  }, [quizHistory, examSimAttempts]);

  const totalStudyMinutes = useMemo(
    () => studySessions.reduce((acc, s) => acc + s.minutes, 0),
    [studySessions]
  );

  const todayMinutes = useMemo(
    () =>
      studySessions
        .filter((s) => s.date === todayIso)
        .reduce((acc, s) => acc + s.minutes, 0),
    [studySessions, todayIso]
  );

  const dailyGoalPct = Math.min(100, Math.round((todayMinutes / Math.max(1, profile.dailyGoalMinutes)) * 100));

  const daysUntilExam = useMemo(() => {
    const target = new Date(profile.targetExamDate).getTime();
    const diff = Math.ceil((target - Date.now()) / 86400_000);
    return Number.isFinite(diff) ? Math.max(0, diff) : 0;
  }, [profile.targetExamDate]);

  const weeklyXpEarned = useMemo(() => {
    const cutoff = new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10);
    return xpHistory.filter((x) => x.date >= cutoff).reduce((acc, x) => acc + x.points, 0);
  }, [xpHistory]);

  const weeklyXpPct = Math.min(100, Math.round((weeklyXpEarned / Math.max(1, weeklyXpGoal)) * 100));
  const studentLevel = Math.floor(xp / 150) + 1;

  // 2. Active profile class chapter progress summary (for stat card)
  const activeClassChapters = useMemo(
    () => allChapters.filter((c) => c.classLevel === profile.classLevel),
    [allChapters, profile.classLevel]
  );
  const activeClassCompletedCount = useMemo(
    () => activeClassChapters.filter((c) => completedChapterIds.includes(c.id)).length,
    [activeClassChapters, completedChapterIds]
  );
  const activeClassCompletionPct =
    activeClassChapters.length > 0 ? Math.round((activeClassCompletedCount / activeClassChapters.length) * 100) : 0;

  // 3. Detailed subject & chapter breakdown for selected Class (9 or 10)
  const subjectProgressList = useMemo(() => {
    return allSubjects
      .filter((sub) => sub.classLevels.includes(selectedClassView))
      .map((sub) => {
        const chapters = allChapters
          .filter((c) => c.classLevel === selectedClassView && c.subject === sub.id)
          .sort((a, b) => a.number - b.number);
        const completed = chapters.filter((c) => completedChapterIds.includes(c.id)).length;
        const inProgress = chapters.filter(
          (c) => !completedChapterIds.includes(c.id) && inProgressChapterIds.includes(c.id)
        ).length;
        const total = chapters.length;
        const remaining = Math.max(0, total - completed - inProgress);
        const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
        const inProgressPct = total > 0 ? Math.round((inProgress / total) * 100) : 0;
        return {
          ...sub,
          chapters,
          total,
          completed,
          inProgress,
          remaining,
          pct,
          inProgressPct,
        };
      });
  }, [allSubjects, allChapters, selectedClassView, completedChapterIds, inProgressChapterIds]);

  const classOverviewTotals = useMemo(() => {
    const total = subjectProgressList.reduce((acc, s) => acc + s.total, 0);
    const completed = subjectProgressList.reduce((acc, s) => acc + s.completed, 0);
    const inProgress = subjectProgressList.reduce((acc, s) => acc + s.inProgress, 0);
    const remaining = Math.max(0, total - completed - inProgress);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, inProgress, remaining, pct };
  }, [subjectProgressList]);

  // 4. Weekly Study Activity chart data
  const weeklyActivityData = useMemo(() => {
    const days: Array<{ label: string; iso: string; minutes: number; metGoal: boolean }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400_000);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const minutes = studySessions
        .filter((s) => s.date === iso)
        .reduce((acc, s) => acc + s.minutes, 0);
      days.push({
        label,
        iso,
        minutes,
        metGoal: minutes > 0 && minutes >= profile.dailyGoalMinutes,
      });
    }
    return days;
  }, [studySessions, profile.dailyGoalMinutes]);

  const totalWeeklyChartMinutes = useMemo(
    () => weeklyActivityData.reduce((acc, d) => acc + d.minutes, 0),
    [weeklyActivityData]
  );

  // 5. Recent Test Results (MCQ quizzes + Board Mock Simulations + Written Short/Long attempts)
  const recentTests = useMemo(() => {
    const merged: Array<{
      id: string;
      date: string;
      title: string;
      subtitle: string;
      scoreText: string;
      passed: boolean | null;
    }> = [];

    quizHistory.forEach((q) => {
      merged.push({
        id: `q-${q.id}`,
        date: q.date,
        title: `${q.subject === 'all' ? 'Mixed Subjects' : q.subject.toUpperCase()} · MCQ Practice`,
        subtitle: `Class ${q.classLevel} · ${q.correctCount}/${q.totalQuestions} correct`,
        scoreText: `${q.percentage}%`,
        passed: q.percentage >= 50,
      });
    });

    examSimAttempts.forEach((sim) => {
      merged.push({
        id: `sim-${sim.id}`,
        date: sim.date,
        title: `${sim.subject.toUpperCase()} · Board Mock Exam`,
        subtitle: `Class ${sim.classLevel} · ${sim.obtainedMarks}/${sim.totalMarks} marks`,
        scoreText: `${sim.percentage}%`,
        passed: sim.percentage >= 50,
      });
    });

    shortLongAttempts.forEach((sl) => {
      merged.push({
        id: `sl-${sl.id}`,
        date: sl.date,
        title: `${sl.subject.toUpperCase()} · ${sl.type === 'long' ? 'Long' : 'Short'} Q&A`,
        subtitle: `Class ${sl.classLevel} · ${sl.marks} marks`,
        scoreText: typeof sl.selfScorePct === 'number' ? `${sl.selfScorePct}%` : 'Completed',
        passed: typeof sl.selfScorePct === 'number' ? sl.selfScorePct >= 50 : null,
      });
    });

    return merged.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [quizHistory, examSimAttempts, shortLongAttempts]);

  // 6. Recommended Learning Activities (real weak topics + pending tasks + daily challenge + next chapter)
  const weakRecommendations = useMemo(() => {
    const map = new Map<string, { label: string; subject: string; count: number }>();
    quizHistory.forEach((q) => {
      q.weakTopics.forEach((wt) => {
        const key = `${q.subject}:${wt}`;
        const existing = map.get(key) || { label: wt, subject: q.subject, count: 0 };
        existing.count += 1;
        map.set(key, existing);
      });
    });
    examSimAttempts.forEach((sim) => {
      sim.weakChapters.forEach((wc) => {
        const key = `${sim.subject}:${wc}`;
        const existing = map.get(key) || { label: wc, subject: sim.subject, count: 0 };
        existing.count += 1;
        map.set(key, existing);
      });
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 3);
  }, [quizHistory, examSimAttempts]);

  const pendingTasks = useMemo(
    () =>
      tasks
        .filter((item) => !item.completed)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 3),
    [tasks]
  );

  const nextSuggestedChapter = useMemo(() => {
    return (
      activeClassChapters.find((c) => inProgressChapterIds.includes(c.id)) ||
      activeClassChapters.find((c) => !completedChapterIds.includes(c.id)) ||
      null
    );
  }, [activeClassChapters, inProgressChapterIds, completedChapterIds]);

  const continueItem = recentOpened[0] || null;
  const dailyChallengeDone = Boolean(dailyChallenges[todayIso]?.completed);

  function saveName() {
    const trimmed = nameDraft.trim();
    if (trimmed) updateProfile({ name: trimmed });
    setEditingName(false);
  }

  function handleQuickLogStudy() {
    const primarySub = activeClassChapters[0]?.subject || 'biology';
    logStudySession({
      subject: primarySub,
      minutes: 15,
      activity: 'Quick Dashboard Study Log',
    });
    setSessionToast(true);
    window.setTimeout(() => setSessionToast(false), 2500);
  }

  if (isLoadingPapers && allChapters.length === 0) {
    return (
      <div className="space-y-5">
        <CardSkeleton count={2} columns="grid-cols-1 md:grid-cols-2" />
        <CardSkeleton count={6} columns="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" />
        <CardSkeleton count={2} columns="grid-cols-1 lg:grid-cols-2" />
      </div>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      {contentError && <ErrorBanner message={contentError} onRetry={() => void refreshDynamicContent()} />}

      {/* 1. PROBLEM-FIRST QUICK ENTRY ("What do you need today?") */}
      <section aria-labelledby="dashboard-help-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="dashboard-help-heading"
            className="font-display text-lg sm:text-2xl font-bold tracking-tight text-navy dark:text-white"
          >
            What do you need today?
          </h2>
          <span className="text-xs font-medium text-muted dark:text-[#9FB2C2] tabular-nums">
            {profile.classLevel === '9' ? t('class9') : t('class10')} · {profile.board} · {daysUntilExam} {t('daysLeft')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              title: "Can't find textbooks",
              action: 'Open textbooks',
              to: '/app/textbooks',
              icon: BookMarked,
            },
            {
              title: "Don't understand a topic",
              action: 'Ask AI tutor',
              to: '/app/assistant',
              icon: Sparkles,
            },
            {
              title: 'Stuck in maths',
              action: 'Solve step-by-step',
              to: '/app/formulas',
              icon: Calculator,
            },
            {
              title: 'Need exam practice',
              action: 'Start practice test',
              to: '/app/tests',
              icon: ClipboardCheck,
            },
            {
              title: 'Need past papers',
              action: 'Browse past papers',
              to: '/app/papers',
              icon: FileText,
            },
            {
              title: "Don't know what to study",
              action: 'Build a study plan',
              to: '/app/planner',
              icon: CalendarCheck,
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.to}
                type="button"
                onClick={() => navigate(tile.to)}
                className="group flex min-h-[72px] w-full items-center gap-3.5 rounded-2xl border border-slate-200 bg-surface p-4 text-start transition-colors hover:border-teal hover:bg-teal/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron dark:border-navy-soft dark:bg-navy dark:hover:border-teal dark:hover:bg-navy-soft"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal/12 text-teal group-hover:bg-teal group-hover:text-white transition-colors dark:bg-teal/20 dark:text-saffron">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-navy dark:text-white leading-snug">
                    {tile.title}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-teal dark:text-saffron">
                    {tile.action}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted group-hover:text-teal group-hover:translate-x-0.5 transition-all dark:text-[#9FB2C2] dark:group-hover:text-saffron" />
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. PERSONALIZED WELCOME SECTION */}
      <section className="rounded-2xl border border-slate-200 bg-surface p-4 sm:p-6 dark:border-navy-soft dark:bg-navy flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl bg-navy text-base sm:text-lg font-extrabold text-saffron dark:bg-navy-deep">
            {profile.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted dark:text-[#9FB2C2] tabular-nums">
              {profile.classLevel === '9' ? t('class9') : t('class10')} · {profile.board} · {daysUntilExam} {t('daysLeft')}
            </p>
            {editingName ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveName()}
                  className="min-h-[44px] w-full sm:w-56 rounded-lg border border-teal bg-canvas px-3 py-1.5 text-sm font-bold text-navy dark:border-teal dark:bg-navy-deep dark:text-white focus:outline-none focus:ring-2 focus:ring-saffron"
                  aria-label={t('editName')}
                  autoFocus
                />
                <button
                  type="button"
                  onClick={saveName}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-lg bg-saffron px-3.5 py-1.5 text-xs font-bold text-navy hover:bg-saffron-hover transition-colors"
                >
                  <Check className="h-4 w-4" />
                  <span>Save</span>
                </button>
              </div>
            ) : (
              <div className="mt-0.5 flex items-center gap-2 min-w-0">
                <h3 className="font-display text-lg sm:text-xl font-bold text-navy dark:text-white break-words leading-snug">
                  {t('welcomeBack')}, {profile.name}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(profile.name);
                    setEditingName(true);
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-navy dark:text-[#9FB2C2] dark:hover:bg-navy-soft dark:hover:text-white shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron"
                  title={t('editName')}
                  aria-label={t('editName')}
                >
                  <Edit3 className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/app/tests?tab=exam-sim')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-saffron px-4 py-2 text-xs font-bold text-navy hover:bg-saffron-hover transition-colors whitespace-nowrap"
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>Start Board Exam</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/app/profile')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 bg-canvas px-3.5 py-2 text-xs font-semibold text-navy hover:bg-slate-200 dark:border-navy-soft dark:bg-navy-deep dark:text-[#F1F6F7] dark:hover:bg-navy-soft transition-colors whitespace-nowrap"
          >
            <GraduationCap className="h-3.5 w-3.5 text-teal dark:text-saffron" />
            <span>Class {profile.classLevel}</span>
          </button>
          <button
            type="button"
            onClick={loadDemoData}
            className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-canvas px-3.5 py-2 text-xs font-semibold text-navy hover:bg-slate-200 dark:border-navy-soft dark:bg-navy-deep dark:text-[#F1F6F7] dark:hover:bg-navy-soft transition-colors whitespace-nowrap"
          >
            {t('demoData')}
          </button>
          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-muted hover:bg-canvas dark:border-navy-soft dark:text-[#9FB2C2] dark:hover:bg-navy-deep transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('resetDemo')}</span>
          </button>
        </div>
      </section>

      {notes.some((n) => n.id.startsWith('demo-')) && (
        <div
          role="note"
          className="rounded-xl border border-saffron/60 bg-saffron/15 px-4 py-3 text-xs font-medium text-navy dark:border-saffron/40 dark:bg-saffron/10 dark:text-[#F1F6F7]"
        >
          <strong>Demo data:</strong> Sample student notes, scores, and tasks are currently loaded for preview. This is not real student data or official Sindh Textbook Board content.
        </div>
      )}

      {/* Continue Where You Left Off */}
      <section className="rounded-2xl border border-slate-200 bg-surface p-4 dark:border-navy-soft dark:bg-navy flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal/15 text-teal dark:text-saffron">
            <Play className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-teal dark:text-saffron">
              {t('continueLectureTitle')}
            </p>
            {lectureProgress.lastVisited ? (
              <p className="text-sm font-bold text-navy dark:text-white truncate">
                Class {lectureProgress.lastVisited.classLevel} · {lectureProgress.lastVisited.subject.toUpperCase()} — {lectureProgress.lastVisited.topicTitle}
              </p>
            ) : (
              <p className="text-xs text-muted dark:text-[#9FB2C2]">
                {t('continueLectureEmpty')}
              </p>
            )}
            {lectureProgress.completedTopicIds.length > 0 && (
              <p className="text-[11px] text-muted dark:text-[#9FB2C2] tabular-nums">
                {lectureProgress.completedTopicIds.length} {t('topicCompletedLabel')}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            const last = lectureProgress.lastVisited;
            if (last) {
              navigate(
                `/app/lectures?class=${encodeURIComponent(last.classLevel)}&subject=${encodeURIComponent(last.subject)}&chapter=${encodeURIComponent(last.chapterId)}&topic=${encodeURIComponent(last.topicId)}`
              );
            } else {
              navigate('/app/lectures');
            }
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal px-4 py-2 text-xs font-bold text-white hover:bg-teal-hover whitespace-nowrap shrink-0 transition-colors"
        >
          <span>{t('openLectures')}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* 2. COMPACT LEARNING STATISTICS (6 Metrics — Real Database Values Only) */}
      <section aria-label="Learning statistics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-[#1E3554] dark:bg-[#12243A] transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-[#A8B7CA] truncate">{t('totalTests')}</p>
            <ClipboardCheck className="h-4 w-4 text-sky-600 dark:text-[#28C7F7] shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F8FAFC] tabular-nums">
            {totalCompletedTests}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate tabular-nums">
            {totalCompletedTests === 0
              ? 'No tests yet'
              : `${quizHistory.length} MCQ · ${shortLongAttempts.length} Q&A · ${examSimAttempts.length} Mock`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-[#1E3554] dark:bg-[#12243A] transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-[#A8B7CA] truncate">{t('avgScore')}</p>
            <BarChart3 className="h-4 w-4 text-sky-600 dark:text-[#28C7F7] shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">
            {avgScore === null ? '—' : `${avgScore}%`}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate">
            {avgScore === null ? 'Attempt a quiz' : 'Across scored tests'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-[#1E3554] dark:bg-[#12243A] transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-[#A8B7CA] truncate">{t('totalXp')}</p>
            <Trophy className="h-4 w-4 text-sky-600 dark:text-[#28C7F7] shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F8FAFC] tabular-nums">
            {xp}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate tabular-nums">
            Level {studentLevel} · {xp % 150}/150
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-[#1E3554] dark:bg-[#12243A] transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-[#A8B7CA] truncate">{t('studyStreak')}</p>
            <Flame className="h-4 w-4 text-amber-500 shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {profile.studyStreakDays}d
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate">
            {profile.studyStreakDays > 0 ? 'Active daily streak' : 'Start today'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-[#1E3554] dark:bg-[#12243A] transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-[#A8B7CA] truncate">{t('completedChaptersLabel')}</p>
            <CheckCircle2 className="h-4 w-4 text-[#22C55E] shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-emerald-600 dark:text-[#22C55E] tabular-nums">
            {activeClassCompletedCount}/{activeClassChapters.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate tabular-nums">
            Class {profile.classLevel} · {activeClassCompletionPct}%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-[#1E3554] dark:bg-[#12243A] transition-colors">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-[#A8B7CA] truncate">{t('studyTimeLabel')}</p>
            <Clock className="h-4 w-4 text-sky-600 dark:text-[#28C7F7] shrink-0" />
          </div>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-slate-900 dark:text-[#F8FAFC] tabular-nums">
            {formatStudyDuration(totalStudyMinutes)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate tabular-nums">
            Today: {formatStudyDuration(todayMinutes)}
          </p>
        </div>
      </section>

      {/* 3. CONTINUE LEARNING SECTION */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="h-4 w-4 text-sky-600 dark:text-[#28C7F7] shrink-0" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
              {t('continueLearning')}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => navigate('/app/textbooks')}
            className="text-xs font-semibold text-sky-700 hover:underline dark:text-[#28C7F7] whitespace-nowrap"
          >
            {t('textbooks')} →
          </button>
        </div>

        {continueItem ? (
          <div className="grid gap-3 md:grid-cols-12 items-center">
            <div className="md:col-span-6 flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3.5 dark:bg-[#0D1B2D]">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7]">
                  Last Opened · {continueItem.type}
                </p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                  {continueItem.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA] truncate">{continueItem.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => navigate(continueItem.route)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] shrink-0 transition-colors whitespace-nowrap"
              >
                <span>Resume</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="md:col-span-6 grid gap-2 sm:grid-cols-2">
              {recentOpened.slice(1, 3).map((item) => (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  onClick={() => navigate(item.route)}
                  className="flex min-h-[54px] items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-start hover:bg-slate-100 dark:bg-[#0D1B2D] dark:hover:bg-[#07111F] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate">{item.subtitle}</p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-sky-600 dark:text-[#28C7F7] shrink-0" />
                </button>
              ))}
              {recentOpened.length === 1 && nextSuggestedChapter && (
                <button
                  type="button"
                  onClick={() => navigate('/app/subjects')}
                  className="sm:col-span-2 flex min-h-[54px] items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-start hover:bg-slate-100 dark:bg-[#0D1B2D] dark:hover:bg-[#07111F] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-emerald-700 dark:text-[#22C55E]">Up Next in Class {profile.classLevel}</p>
                    <p className="text-xs font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                      Ch {nextSuggestedChapter.number}: {language === 'ur' ? nextSuggestedChapter.titleUr : nextSuggestedChapter.title}
                    </p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-[#22C55E] shrink-0" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 dark:bg-[#0D1B2D]">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
                {nextSuggestedChapter
                  ? `Start Class ${profile.classLevel}: Ch ${nextSuggestedChapter.number} — ${language === 'ur' ? nextSuggestedChapter.titleUr : nextSuggestedChapter.title}`
                  : `Explore Class ${profile.classLevel} Sindh Board Textbooks & Notes`}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A8B7CA]">
                Any textbook, chapter, structured note, or past paper you open appears here for one-tap resume.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate('/app/subjects')}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] transition-colors whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Open Learning Paths</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/app/textbooks')}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-white dark:border-[#1E3554] dark:text-[#F8FAFC] dark:hover:bg-[#12243A] transition-colors whitespace-nowrap"
              >
                <span>STBB Textbooks</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 4. DAILY STUDY GOAL */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Target className="h-4 w-4 text-[#22C55E] shrink-0" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
              {t('dailyStudyGoal')}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleQuickLogStudy}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#22C55E]/15 border border-[#22C55E]/35 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-[#22C55E] hover:bg-[#22C55E]/25 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{sessionToast ? '+15m Logged!' : 'Log +15m Study'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/app/profile')}
              className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D] transition-colors whitespace-nowrap"
            >
              Adjust Goal
            </button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-[#F8FAFC] tabular-nums">
                Today: {todayMinutes} / {profile.dailyGoalMinutes} min
              </span>
              <span className="font-mono font-bold text-emerald-600 dark:text-[#22C55E] tabular-nums">
                {dailyGoalPct}%
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-[#0D1B2D] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                style={{ width: `${dailyGoalPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
              {dailyGoalPct >= 100
                ? 'Daily goal achieved! Keep building consistency.'
                : `${Math.max(0, profile.dailyGoalMinutes - todayMinutes)} minutes remaining for today’s target.`}
            </p>
          </div>

          <div className="space-y-2 md:border-s md:border-slate-100 md:dark:border-[#1E3554] md:ps-4">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-[#F8FAFC] tabular-nums">
                Weekly XP: {weeklyXpEarned} / {weeklyXpGoal} XP
              </span>
              <button
                type="button"
                onClick={() => navigate('/app/progress')}
                className="font-mono font-bold text-sky-700 dark:text-[#28C7F7] hover:underline tabular-nums whitespace-nowrap"
              >
                {unlockedBadges.length}/{gamificationConfig.achievementRules.filter((r) => r.enabled).length} Badges →
              </button>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-[#0D1B2D] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#28C7F7] transition-all duration-300"
                style={{ width: `${weeklyXpPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
              Earn XP by completing chapters, daily challenges, and practice tests.
            </p>
          </div>
        </div>
      </section>

      {/* 5. DAILY CHALLENGE */}
      <section ref={dailyChallengeRef} aria-label="Daily challenge">
        <DailyChallengeCard />
      </section>

      {/* 6. MY SUBJECTS AND CHAPTER PROGRESS (Complete STBB Class 9 & Class 10 Structure) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
              {t('mySubjectsProgress')}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A8B7CA] tabular-nums">
              Class {selectedClassView} Sindh Board · {subjectProgressList.length} Subjects · {classOverviewTotals.total} Total Chapters ·{' '}
              <span className="text-emerald-600 dark:text-[#22C55E] font-medium">{classOverviewTotals.completed} Completed</span> ·{' '}
              <span className="text-sky-700 dark:text-[#28C7F7] font-medium">{classOverviewTotals.inProgress} In Progress</span> ·{' '}
              <span>{classOverviewTotals.remaining} Remaining</span>
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0D1B2D]">
              {(['9', '10'] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setSelectedClassView(lvl);
                    setExpandedSubjectId(null);
                  }}
                  className={`min-h-[36px] rounded-md px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    selectedClassView === lvl
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-[#A8B7CA] dark:hover:text-white'
                  }`}
                >
                  {lvl === '9' ? t('class9') : t('class10')}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/subjects')}
              className="text-xs font-semibold text-sky-700 hover:underline dark:text-[#28C7F7] whitespace-nowrap"
            >
              All Paths →
            </button>
          </div>
        </div>

        {/* Color Key */}
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-[#A8B7CA] border-b border-slate-100 dark:border-[#1E3554] pb-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#22C55E]" aria-hidden="true" />
            <span>Completed</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#28C7F7]" aria-hidden="true" />
            <span>In Progress</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-200 dark:bg-[#0D1B2D]" aria-hidden="true" />
            <span>Remaining</span>
          </span>
        </div>

        <div className="grid gap-3.5 md:grid-cols-2">
          {subjectProgressList.map((sub) => {
            const isExpanded = expandedSubjectId === sub.id;
            return (
              <div
                key={`${selectedClassView}-${sub.id}`}
                className="rounded-xl bg-slate-50 p-3.5 sm:p-4 dark:bg-[#0D1B2D] space-y-2.5 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] font-bold text-sky-700 dark:text-[#28C7F7] shrink-0">
                        {sub.code}
                      </span>
                      <h4 className="font-display text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                        {language === 'ur' ? sub.nameUr : sub.name}
                      </h4>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-[#A8B7CA] tabular-nums">
                      <span className="font-medium text-slate-700 dark:text-slate-200">{sub.total} Total</span>
                      {' · '}
                      <span className="text-emerald-600 dark:text-[#22C55E]">{sub.completed} Done</span>
                      {' · '}
                      <span className="text-sky-700 dark:text-[#28C7F7]">{sub.inProgress} In Progress</span>
                      {' · '}
                      <span>{sub.remaining} Remaining</span>
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-[#F8FAFC] tabular-nums shrink-0">
                    {sub.pct}%
                  </span>
                </div>

                {/* Dual-segment progress bar: Completed (Green) + In-Progress (Cyan) */}
                <div className="flex h-2 w-full rounded-full bg-slate-200 dark:bg-[#07111F] overflow-hidden">
                  {sub.pct > 0 && (
                    <div
                      className="h-full bg-[#22C55E] transition-all duration-300"
                      style={{ width: `${sub.pct}%` }}
                    />
                  )}
                  {sub.inProgressPct > 0 && (
                    <div
                      className="h-full bg-[#28C7F7] transition-all duration-300"
                      style={{ width: `${Math.min(100 - sub.pct, sub.inProgressPct)}%` }}
                    />
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setExpandedSubjectId(isExpanded ? null : sub.id)}
                    aria-expanded={isExpanded}
                    className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-sky-700 hover:underline dark:text-[#28C7F7]"
                  >
                    <span>{isExpanded ? 'Hide Chapters' : `View ${sub.total} Chapters`}</span>
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/app/tests')}
                    className="inline-flex min-h-[36px] items-center text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-[#A8B7CA] dark:hover:text-white"
                  >
                    Practice →
                  </button>
                </div>

                {isExpanded && (
                  <div className="mt-2 border-t border-slate-200 dark:border-[#1E3554] pt-2.5 divide-y divide-slate-200/70 dark:divide-[#1E3554]/70">
                    {sub.chapters.map((ch) => {
                      const isDone = completedChapterIds.includes(ch.id);
                      const isProg = !isDone && inProgressChapterIds.includes(ch.id);
                      return (
                        <div key={ch.id} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-slate-800 dark:text-[#F8FAFC] break-words">
                              <span className="font-mono text-slate-500 dark:text-[#A8B7CA] me-1.5">Ch {ch.number}.</span>
                              {language === 'ur' ? ch.titleUr : ch.title}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setChapterStatus(ch.id, isProg ? 'remaining' : 'in-progress')}
                              className={`min-h-[32px] rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                                isProg
                                  ? 'bg-[#28C7F7]/20 text-sky-700 dark:text-[#28C7F7]'
                                  : 'text-slate-500 hover:bg-slate-200/70 dark:text-[#A8B7CA] dark:hover:bg-[#12243A]'
                              }`}
                            >
                              {isProg ? 'In Progress' : 'Start'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setChapterStatus(ch.id, isDone ? 'remaining' : 'completed')}
                              className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                                isDone
                                  ? 'bg-[#22C55E]/20 text-emerald-700 dark:text-[#22C55E]'
                                  : 'text-slate-600 hover:bg-slate-200/70 dark:text-[#A8B7CA] dark:hover:bg-[#12243A]'
                              }`}
                            >
                              {isDone ? <CheckCircle2 className="h-3 w-3" /> : <Circle className="h-3 w-3" />}
                              <span>{isDone ? 'Done' : 'Complete'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. QUICK ACTIONS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC] mb-3.5">
          {t('quickActions')}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {[
            { label: t('textbooks'), icon: BookMarked, to: '/app/textbooks' },
            { label: t('practiceTests'), icon: ClipboardCheck, to: '/app/tests' },
            { label: t('pastPapers'), icon: FileText, to: '/app/papers' },
            { label: t('solvedQa'), icon: BookOpen, to: '/app/qa' },
            { label: t('diagrams'), icon: Atom, to: '/app/diagrams' },
            { label: t('aiAssistant'), icon: Sparkles, to: '/app/assistant' },
            { label: t('formulas'), icon: Calculator, to: '/app/formulas' },
            { label: t('notes'), icon: NotebookPen, to: '/app/notes' },
            { label: t('planner'), icon: CalendarCheck, to: '/app/planner' },
            { label: t('savedPapers'), icon: Bookmark, to: '/app/saved' },
          ].map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.to}
                type="button"
                onClick={() => navigate(qa.to)}
                className="flex min-h-[48px] items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-start text-xs font-semibold text-slate-800 hover:border-[#28C7F7] hover:bg-sky-50/60 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC] dark:hover:border-[#28C7F7] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28C7F7]"
              >
                <Icon className="h-4 w-4 text-sky-600 dark:text-[#28C7F7] shrink-0" />
                <span className="truncate">{qa.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 8. WEEKLY STUDY ACTIVITY */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
              {t('weeklyStudyActivity')}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A8B7CA] tabular-nums">
              Past 7 days · {formatStudyDuration(totalWeeklyChartMinutes)} logged · Daily target: {profile.dailyGoalMinutes} min
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-[#A8B7CA] shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#28C7F7]" aria-hidden="true" />
              <span>Study Activity</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#22C55E]" aria-hidden="true" />
              <span>Daily Goal Met</span>
            </span>
          </div>
        </div>

        {totalWeeklyChartMinutes === 0 ? (
          <EmptyState
            title="No study activity recorded this week"
            description="Complete a practice test, solve the Daily Challenge, or log a study session to visualize your 7-day study consistency."
            actionLabel={t('startQuiz')}
            onAction={() => navigate('/app/tests')}
          />
        ) : (
          <div className="h-56 sm:h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={weeklyActivityData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={darkMode ? '#1E3554' : '#E2E8F0'}
                />
                <XAxis
                  dataKey="label"
                  interval={0}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: darkMode ? '#A8B7CA' : '#475569' }}
                />
                <YAxis
                  width={38}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: darkMode ? '#A8B7CA' : '#475569' }}
                  unit="m"
                />
                <Tooltip
                  cursor={{ fill: darkMode ? 'rgba(40, 199, 247, 0.08)' : 'rgba(2, 132, 199, 0.06)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload[0]) return null;
                    const row = payload[0].payload as { label: string; iso: string; minutes: number; metGoal: boolean };
                    return (
                      <div className="rounded-lg border border-[#1E3554] bg-[#07111F] px-3 py-2 text-xs text-[#F8FAFC] shadow-lg">
                        <p className="font-semibold">
                          {row.label} · <span className="font-mono">{row.iso}</span>
                        </p>
                        <p className="mt-1 font-mono tabular-nums text-[#28C7F7]">{row.minutes} min studied</p>
                        <p className={`text-[11px] ${row.metGoal ? 'text-[#22C55E]' : 'text-[#A8B7CA]'}`}>
                          {row.metGoal ? 'Daily goal met' : `Target: ${profile.dailyGoalMinutes} min`}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="minutes" radius={[6, 6, 0, 0]} maxBarSize={42}>
                  {weeklyActivityData.map((entry) => (
                    <Cell
                      key={entry.iso}
                      fill={entry.metGoal ? '#22C55E' : '#28C7F7'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 9. RECENT TEST RESULTS & 10. RECOMMENDED LEARNING ACTIVITIES */}
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
        {/* 9. Recent Test Results */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Award className="h-4 w-4 text-sky-600 dark:text-[#28C7F7] shrink-0" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                {t('recentTestResults')}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/tests')}
              className="text-xs font-semibold text-sky-700 hover:underline dark:text-[#28C7F7] whitespace-nowrap"
            >
              {t('startQuiz')} →
            </button>
          </div>

          {recentTests.length === 0 ? (
            <EmptyState
              title="No test results yet"
              description="Attempt a topic quiz, chapter MCQ test, or board mock exam to review your accuracy and scores here."
              actionLabel={t('startQuiz')}
              onAction={() => navigate('/app/tests')}
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1E3554]">
              {recentTests.map((test) => (
                <div key={test.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">
                      {test.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate tabular-nums">
                      {test.subtitle} · {test.date.slice(0, 10)}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-xs sm:text-sm font-bold tabular-nums shrink-0 ${
                      test.passed === true
                        ? 'text-emerald-600 dark:text-[#22C55E]'
                        : test.passed === false
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-sky-700 dark:text-[#28C7F7]'
                    }`}
                  >
                    {test.scoreText}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 10. Recommended Learning Activities */}
        <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-sky-600 dark:text-[#28C7F7] shrink-0" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                {t('recommendedActivities')}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/planner')}
              className="text-xs font-semibold text-sky-700 hover:underline dark:text-[#28C7F7] whitespace-nowrap"
            >
              {t('planner')} →
            </button>
          </div>

          {/* Weak Topics from real tests */}
          {weakRecommendations.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Topics Needing Revision</span>
              </p>
              <div className="space-y-2">
                {weakRecommendations.map((rec) => (
                  <div
                    key={`${rec.subject}-${rec.label}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 dark:text-[#F8FAFC] truncate">{rec.label}</p>
                      <p className="text-[11px] text-slate-600 dark:text-[#A8B7CA] tabular-nums">
                        {rec.subject.toUpperCase()} · Missed {rec.count}x
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/app/assistant?prompt=${encodeURIComponent(
                            `Explain "${rec.label}" in Class ${profile.classLevel} ${rec.subject} clearly with Sindh Board exam key points and common mistakes.`
                          )}&subject=${encodeURIComponent(rec.subject)}&classLevel=${profile.classLevel}&mode=concept`
                        )
                      }
                      className="min-h-[36px] shrink-0 rounded-lg bg-[#8B5CF6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#7C3AED] transition-colors whitespace-nowrap"
                    >
                      Ask AI
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pending Planner Tasks */}
          {pendingTasks.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-sky-600 dark:text-[#28C7F7] shrink-0" />
                <span>Upcoming Study Tasks</span>
              </p>
              <div className="space-y-2">
                {pendingTasks.map((task) => (
                  <label
                    key={task.id}
                    className="flex min-h-[44px] items-start gap-2.5 rounded-xl bg-slate-50 dark:bg-[#0D1B2D] p-2.5 text-xs cursor-pointer hover:bg-slate-100 dark:hover:bg-[#07111F] transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={task.completed}
                      onChange={() => toggleTask(task.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#28C7F7] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-800 dark:text-[#F8FAFC] break-words">{task.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA] font-mono tabular-nums">
                        {task.subject} · Due {task.dueDate}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Smart next syllabus recommendations */}
          {weakRecommendations.length === 0 && pendingTasks.length === 0 && (
            <div className="space-y-2.5">
              {nextSuggestedChapter && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3.5 dark:bg-[#0D1B2D]">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7]">
                      Next Class {profile.classLevel} Chapter
                    </p>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                      Ch {nextSuggestedChapter.number}: {language === 'ur' ? nextSuggestedChapter.titleUr : nextSuggestedChapter.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                      {nextSuggestedChapter.subject.toUpperCase()} · ~{nextSuggestedChapter.estimatedMinutes} min
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/app/subjects')}
                    className="min-h-[38px] shrink-0 rounded-lg bg-[#28C7F7] px-3.5 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] transition-colors"
                  >
                    Study
                  </button>
                </div>
              )}

              {!dailyChallengeDone && (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3.5 dark:bg-[#0D1B2D]">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                      Complete Today’s 5-MCQ Daily Challenge
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                      Keep your study streak active and earn bonus XP.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => dailyChallengeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                    className="min-h-[38px] shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-[#F8FAFC] transition-colors"
                  >
                    Go to Challenge
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3.5 dark:bg-[#0D1B2D]">
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                    Ask AI Study Assistant a Question
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                    Get bilingual explanations, numerical steps, or past-paper tips.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/app/assistant')}
                  className="min-h-[38px] shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-[#F8FAFC] transition-colors"
                >
                  Open Tutor
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
