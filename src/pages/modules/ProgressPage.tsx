import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Calculator,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FlaskConical,
  Lock,
  Microscope,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../../components/UiStates';
import { useEdu } from '../../context/EduContext';
import { EXAM_MODE_META } from '../../data/examBlueprints';
import { computeTopicScores } from '../../utils/topicScores';
import type { AchievementRule, SubjectId } from '../../types/edu';

function renderBadgeIcon(icon: AchievementRule['icon'], unlocked: boolean) {
  const cls = `h-5 w-5 ${unlocked ? 'text-[#28C7F7]' : 'text-slate-400 dark:text-slate-600'}`;
  switch (icon) {
    case 'microscope':
      return <Microscope className={cls} />;
    case 'calculator':
      return <Calculator className={cls} />;
    case 'flask':
      return <FlaskConical className={cls} />;
    case 'book':
      return <BookOpen className={cls} />;
    case 'star':
      return <Star className={cls} />;
    default:
      return <Award className={cls} />;
  }
}

function formatDurationCompact(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

export const ProgressPage: React.FC = () => {
  const {
    t,
    profile,
    allSubjects,
    allChapters,
    allMcqs,
    quizHistory,
    shortLongAttempts,
    examSimAttempts,
    studySessions,
    completedChapterIds,
    xp,
    weeklyXpGoal,
    updateWeeklyXpGoal,
    xpHistory,
    unlockedBadges,
    gamificationConfig,
    addTask,
    pushNotification,
  } = useEdu();
  const navigate = useNavigate();

  const [goalDraft, setGoalDraft] = useState(String(weeklyXpGoal));
  const [addedWeakTopics, setAddedWeakTopics] = useState<string[]>([]);
  const [planCreatedCount, setPlanCreatedCount] = useState<number | null>(null);

  const avgScore = useMemo(() => {
    const combined = [
      ...quizHistory.map((q) => q.percentage),
      ...examSimAttempts.map((e) => e.percentage),
    ];
    if (combined.length === 0) return 0;
    return Math.round(combined.reduce((acc, pct) => acc + pct, 0) / combined.length);
  }, [quizHistory, examSimAttempts]);

  const totalMinutes = studySessions.reduce((acc, s) => acc + s.minutes, 0);
  const studentLevel = Math.floor(xp / 150) + 1;
  const xpIntoLevel = xp % 150;

  const weeklyXpEarned = useMemo(() => {
    const cutoff = new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10);
    return xpHistory.filter((x) => x.date >= cutoff).reduce((acc, x) => acc + x.points, 0);
  }, [xpHistory]);

  const weeklyMinutes = useMemo(() => {
    const cutoff = new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10);
    return studySessions.filter((s) => s.date >= cutoff).reduce((acc, s) => acc + s.minutes, 0);
  }, [studySessions]);

  const weeklyPct = Math.min(100, Math.round((weeklyXpEarned / Math.max(1, weeklyXpGoal)) * 100));

  // Chronological trend across Quizzes & Board Exam Simulations
  const performanceTrend = useMemo(() => {
    const combined = [
      ...quizHistory.map((q) => ({
        ts: Date.parse(q.date) || 0,
        date: q.date.slice(0, 10),
        scorePct: Math.round(q.percentage),
        kind: 'MCQ Quiz',
        label: `${q.subject.toUpperCase()} (${q.date.slice(5, 10)})`,
      })),
      ...examSimAttempts.map((ex) => ({
        ts: Date.parse(ex.date) || 0,
        date: ex.date.slice(0, 10),
        scorePct: Math.round(ex.percentage),
        kind: ex.examTypeMode ? EXAM_MODE_META[ex.examTypeMode]?.label || 'Board Exam' : 'Board Exam',
        label: `${ex.subject.toUpperCase()} Exam (${ex.date.slice(5, 10)})`,
      })),
    ]
      .filter((item) => item.ts > 0)
      .sort((a, b) => a.ts - b.ts)
      .slice(-16);

    return combined.map((item, idx) => ({
      ...item,
      step: `#${idx + 1} ${item.date.slice(5)}`,
    }));
  }, [quizHistory, examSimAttempts]);

  // MCQ vs Written Quality + Time Management metrics
  const assessmentBreakdown = useMemo(() => {
    const mcqPcts: number[] = quizHistory.map((q) => q.percentage);
    examSimAttempts.forEach((ex) => {
      if (typeof ex.mcqObtainedMarks === 'number' && typeof ex.mcqTotalMarks === 'number' && ex.mcqTotalMarks > 0) {
        mcqPcts.push((ex.mcqObtainedMarks / ex.mcqTotalMarks) * 100);
      }
    });
    const mcqAvgPct =
      mcqPcts.length > 0 ? Math.round(mcqPcts.reduce((a, b) => a + b, 0) / mcqPcts.length) : null;

    const writtenPcts: number[] = [];
    shortLongAttempts.forEach((sl) => {
      if (typeof sl.selfScorePct === 'number') {
        writtenPcts.push(sl.selfScorePct);
      }
    });
    examSimAttempts.forEach((ex) => {
      if (
        (ex.writtenCheckedCount ?? 0) > 0 &&
        typeof ex.writtenObtainedMarks === 'number' &&
        typeof ex.writtenTotalMarks === 'number' &&
        ex.writtenTotalMarks > 0
      ) {
        writtenPcts.push((ex.writtenObtainedMarks / ex.writtenTotalMarks) * 100);
      }
    });
    const writtenAvgPct =
      writtenPcts.length > 0
        ? Math.round(writtenPcts.reduce((a, b) => a + b, 0) / writtenPcts.length)
        : null;

    // Time management metrics
    const timedDurations = [
      ...quizHistory.filter((q) => q.durationSeconds > 0).map((q) => ({
        duration: q.durationSeconds,
        questions: Math.max(1, q.totalQuestions),
      })),
      ...examSimAttempts.filter((ex) => ex.durationSeconds > 0).map((ex) => ({
        duration: ex.durationSeconds,
        questions: Math.max(1, ex.mcqCount + ex.shortCount + ex.longCount),
      })),
    ];

    const avgExamDurationSec =
      examSimAttempts.length > 0
        ? Math.round(examSimAttempts.reduce((a, e) => a + e.durationSeconds, 0) / examSimAttempts.length)
        : 0;

    const avgSecondsPerQuestion =
      timedDurations.length > 0
        ? Math.round(
            timedDurations.reduce((acc, item) => acc + item.duration / item.questions, 0) /
              timedDurations.length
          )
        : 0;

    return {
      mcqAvgPct,
      mcqSamples: mcqPcts.length,
      writtenAvgPct,
      writtenSamples: writtenPcts.length,
      avgExamDurationSec,
      avgSecondsPerQuestion,
    };
  }, [quizHistory, shortLongAttempts, examSimAttempts]);

  // Weak Topics & Missed Concepts from Quizzes + Board Exams
  const weakTopicInsights = useMemo(() => {
    const counts = new Map<string, { topic: string; subject: SubjectId; count: number; source: string }>();

    quizHistory.forEach((q) => {
      const sub: SubjectId = q.subject === 'all' ? 'biology' : q.subject;
      q.weakTopics.forEach((wt) => {
        const key = `${sub}:${wt.toLowerCase()}`;
        const cur = counts.get(key) || { topic: wt, subject: sub, count: 0, source: 'MCQ Quiz' };
        cur.count += 1;
        counts.set(key, cur);
      });
    });

    examSimAttempts.forEach((ex) => {
      (ex.missedTopics || []).forEach((mt) => {
        const key = `${ex.subject}:${mt.toLowerCase()}`;
        const cur = counts.get(key) || { topic: mt, subject: ex.subject, count: 0, source: 'Board Exam' };
        cur.count += 1;
        counts.set(key, cur);
      });
    });

    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [quizHistory, examSimAttempts]);

  // Weak Chapters from Quizzes + Board Exams
  const weakChapterInsights = useMemo(() => {
    const counts = new Map<string, { chapter: string; subject: SubjectId; count: number }>();

    quizHistory.forEach((q) => {
      const sub: SubjectId = q.subject === 'all' ? 'biology' : q.subject;
      (q.weakChapters || []).forEach((ch) => {
        const key = `${sub}:${ch.toLowerCase()}`;
        const cur = counts.get(key) || { chapter: ch, subject: sub, count: 0 };
        cur.count += 1;
        counts.set(key, cur);
      });
    });

    examSimAttempts.forEach((ex) => {
      ex.weakChapters.forEach((ch) => {
        const key = `${ex.subject}:${ch.toLowerCase()}`;
        const cur = counts.get(key) || { chapter: ch, subject: ex.subject, count: 0 };
        cur.count += 1;
        counts.set(key, cur);
      });
    });

    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [quizHistory, examSimAttempts]);

  const topicScores = useMemo(
    () =>
      computeTopicScores({
        quizHistory,
        examSimAttempts,
        allMcqs,
      }),
    [quizHistory, examSimAttempts, allMcqs]
  );

  function sendTopicToPlanner(topic: string, subject: SubjectId) {
    const due = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
    addTask({
      title: `Strengthen weak topic: ${topic}`,
      subject,
      dueDate: due,
      completed: false,
      priority: 'high',
      source: 'quiz-mistake',
    });
    setAddedWeakTopics((prev) => [...prev, topic]);
    pushNotification({
      title: 'Revision Task Scheduled',
      message: `"${topic}" was added to your Study Planner.`,
      category: 'planner',
    });
  }

  function generatePersonalizedRevisionPlan() {
    const planItems: Array<{ title: string; subject: SubjectId; dayOffset: number; notes: string }> = [];
    const seen = new Set<string>();

    weakChapterInsights.slice(0, 3).forEach((ch, idx) => {
      const key = `${ch.subject}:${ch.chapter.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      planItems.push({
        title: `Revise weak chapter: ${ch.chapter}`,
        subject: ch.subject,
        dayOffset: idx + 1,
        notes: `Flagged across ${ch.count} recent quiz/exam attempt(s). Review key concepts & solved board Q&A, then take a Chapter Test.`,
      });
    });

    weakTopicInsights.slice(0, 3).forEach((tp, idx) => {
      const key = `${tp.subject}:${tp.topic.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      planItems.push({
        title: `Practice concept: ${tp.topic}`,
        subject: tp.subject,
        dayOffset: idx + 2,
        notes: `Frequently missed (${tp.count}x in ${tp.source}). Attempt 15 conceptual MCQs + 2 short answers.`,
      });
    });

    // If student has no mistakes recorded yet, generate an uncompleted chapter revision plan
    if (planItems.length === 0) {
      const pending = allChapters
        .filter((c) => c.classLevel === profile.classLevel && !completedChapterIds.includes(c.id))
        .slice(0, 3);
      pending.forEach((ch, idx) => {
        planItems.push({
          title: `Board prep revision: Ch ${ch.number} — ${ch.title}`,
          subject: ch.subject,
          dayOffset: idx + 1,
          notes: `Read 12-Part Notes and solve Chapter Test under timed Board Exam conditions.`,
        });
      });
    }

    planItems.forEach((item) => {
      const dueDate = new Date(Date.now() + item.dayOffset * 86400_000).toISOString().slice(0, 10);
      addTask({
        title: item.title,
        subject: item.subject,
        dueDate,
        completed: false,
        priority: 'high',
        source: 'ai-plan',
        notes: item.notes,
      });
    });

    setPlanCreatedCount(planItems.length);
    pushNotification({
      title: 'Personalized Revision Plan Created',
      message: `${planItems.length} prioritized revision task(s) scheduled in your Study Planner.`,
      category: 'planner',
    });
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
            {t('studyProgress')} &amp; Board Readiness Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
            Class {profile.classLevel} · {profile.board} · Score trends, MCQ vs written accuracy, weak chapters, time pacing &amp; personalized revision.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={generatePersonalizedRevisionPlan}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#28C7F7]/40 bg-[#28C7F7]/10 px-3.5 py-2 text-xs font-bold text-sky-700 hover:bg-[#28C7F7]/20 dark:text-[#28C7F7]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Generate Revision Plan</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/app/tests?tab=exam-sim')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>Start Board Exam</span>
          </button>
        </div>
      </div>

      {planCreatedCount !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Created <strong>{planCreatedCount}</strong> targeted revision task(s) in your Study Planner based on your weak chapters and missed concepts.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/app/planner')}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500"
          >
            Open Study Planner
          </button>
        </div>
      )}

      {/* KPI Cards + Level */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">Total XP (Lvl {studentLevel})</p>
            <Trophy className="h-4 w-4 text-[#28C7F7]" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">{xp} XP</p>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-[#0D1B2D] overflow-hidden">
            <div className="h-full bg-[#28C7F7]" style={{ width: `${Math.round((xpIntoLevel / 150) * 100)}%` }} />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">{t('totalTests')}</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {quizHistory.length + shortLongAttempts.length + examSimAttempts.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
            {examSimAttempts.length} board exam(s) · {quizHistory.length} quiz(zes)
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">{t('avgScore')}</p>
          <p className="mt-1 font-mono text-2xl font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">{avgScore}%</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">Chapters Completed</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#22C55E] tabular-nums">{completedChapterIds.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">Total Study Time</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{totalMinutes} min</p>
        </div>
      </div>

      {/* Assessment Analytics: Trend Chart + MCQ vs Written + Pacing */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#28C7F7]" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Performance Trend Over Time
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-[#A8B7CA]">
              Last {performanceTrend.length} attempts
            </span>
          </div>

          {performanceTrend.length === 0 ? (
            <EmptyState
              title="No assessment trend data yet"
              description="Complete an MCQ quiz or Board Examination simulation to plot your score trajectory over time."
              actionLabel="Take Board Exam"
              onAction={() => navigate('/app/tests?tab=exam-sim')}
            />
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={performanceTrend} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#28C7F7" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#28C7F7" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3554" opacity={0.3} />
                  <XAxis dataKey="step" tick={{ fontSize: 10, fill: '#94A3B8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#94A3B8' }} unit="%" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1B2D',
                      borderColor: '#1E3554',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                    formatter={(value: unknown) => [`${value}%`, 'Score']}
                    labelFormatter={(_, payload) => {
                      const row = payload?.[0]?.payload as { label?: string; kind?: string } | undefined;
                      return row ? `${row.label} · ${row.kind}` : '';
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="scorePct"
                    stroke="#28C7F7"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#scoreTrendGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#28C7F7]" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              MCQ vs Written Quality &amp; Pacing
            </h3>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-[#F8FAFC]">Section A — MCQ Accuracy</span>
                <span className="font-mono font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                  {assessmentBreakdown.mcqAvgPct !== null ? `${assessmentBreakdown.mcqAvgPct}%` : '—'}
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-slate-200 dark:bg-[#12243A] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#28C7F7]"
                  style={{ width: `${assessmentBreakdown.mcqAvgPct ?? 0}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                Across {assessmentBreakdown.mcqSamples} graded MCQ attempt(s)
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-[#F8FAFC]">
                  Sections B &amp; C — Subjective Quality
                </span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {assessmentBreakdown.writtenAvgPct !== null ? `${assessmentBreakdown.writtenAvgPct}%` : '—'}
                </span>
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-slate-200 dark:bg-[#12243A] overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${assessmentBreakdown.writtenAvgPct ?? 0}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                Estimated rubric score across {assessmentBreakdown.writtenSamples} checked written paper(s)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">Avg Exam Duration</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {assessmentBreakdown.avgExamDurationSec > 0
                    ? formatDurationCompact(assessmentBreakdown.avgExamDurationSec)
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">Pacing / Question</p>
                <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {assessmentBreakdown.avgSecondsPerQuestion > 0
                    ? `${assessmentBreakdown.avgSecondsPerQuestion}s`
                    : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Weekly Learning Report & XP Goal Tracker */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] grid gap-6 lg:grid-cols-12 items-center">
        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#28C7F7]" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Weekly Learning Report &amp; XP Goal
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
            Past 7 days: <strong className="text-slate-900 dark:text-white">{weeklyXpEarned} XP</strong> earned across{' '}
            <strong className="text-slate-900 dark:text-white">{weeklyMinutes} study minutes</strong> ·{' '}
            {weeklyPct >= 100 ? 'Weekly goal achieved!' : `${Math.max(0, weeklyXpGoal - weeklyXpEarned)} XP remaining`}
          </p>
          <div className="h-3 rounded-full bg-slate-100 dark:bg-[#0D1B2D] overflow-hidden">
            <div className="h-full rounded-full bg-[#28C7F7] transition-all" style={{ width: `${weeklyPct}%` }} />
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = Number(goalDraft);
            if (Number.isFinite(parsed)) updateWeeklyXpGoal(parsed);
          }}
          className="lg:col-span-5 flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1E3554] dark:bg-[#0D1B2D]"
        >
          <div className="flex-1 min-w-[140px]">
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-[#A8B7CA] mb-1">
              Weekly XP Target
            </label>
            <input
              type="number"
              min={50}
              max={5000}
              step={25}
              value={goalDraft}
              onChange={(e) => setGoalDraft(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono dark:border-[#1E3554] dark:bg-[#12243A]"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-[#28C7F7] px-3.5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
          >
            Update Goal
          </button>
        </form>
      </div>

      {/* Achievement Badges Gallery */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[#28C7F7]" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
              Achievement Badges ({unlockedBadges.length}/{gamificationConfig.achievementRules.filter((r) => r.enabled).length})
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-[#A8B7CA]">Unlocked automatically upon milestones</span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {gamificationConfig.achievementRules
            .filter((r) => r.enabled)
            .map((rule) => {
              const unlockedEntry = unlockedBadges.find((b) => b.id === rule.id);
              const unlocked = Boolean(unlockedEntry);
              return (
                <div
                  key={rule.id}
                  className={`rounded-xl border p-4 flex items-start gap-3 transition-colors ${
                    unlocked
                      ? 'border-[#28C7F7]/50 bg-[#28C7F7]/10'
                      : 'border-slate-200 bg-slate-50/70 opacity-75 dark:border-[#1E3554] dark:bg-[#0D1B2D]'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white dark:bg-[#12243A] border border-slate-200 dark:border-[#1E3554]">
                    {renderBadgeIcon(rule.icon, unlocked)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{rule.title}</p>
                      {unlocked ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-[#A8B7CA]">{rule.description}</p>
                    <p className="mt-1.5 font-mono text-[10px] font-bold text-sky-600 dark:text-[#28C7F7]">
                      {unlocked
                        ? `Unlocked ${unlockedEntry?.unlockedAt.slice(0, 10)} · +${rule.xpBonus} XP`
                        : `Reward: +${rule.xpBonus} XP`}
                    </p>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Subject Completion & Quiz Accuracy */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
          Class {profile.classLevel} Subject Coverage &amp; Exam Accuracy
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {allSubjects
            .filter((sub) => sub.classLevels.includes(profile.classLevel))
            .map((sub) => {
              const subCh = allChapters.filter((c) => c.classLevel === profile.classLevel && c.subject === sub.id);
              const done = subCh.filter((c) => completedChapterIds.includes(c.id)).length;
              const pct = subCh.length > 0 ? Math.round((done / subCh.length) * 100) : 0;
              const subScores = [
                ...quizHistory.filter((q) => q.subject === sub.id).map((q) => q.percentage),
                ...examSimAttempts.filter((ex) => ex.subject === sub.id).map((ex) => ex.percentage),
              ];
              const subAvg =
                subScores.length > 0
                  ? Math.round(subScores.reduce((acc, s) => acc + s, 0) / subScores.length)
                  : null;
              return (
                <div key={sub.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{sub.name}</span>
                    <span className="font-mono text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                      {done}/{subCh.length} ch ({pct}%) {subAvg !== null ? `· Avg ${subAvg}%` : ''}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-[#0D1B2D] overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: sub.accent }} />
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Topic Scores with progress bars + Revise these first (<60%) */}
      <section className="rounded-2xl border border-slate-200 bg-surface p-5 dark:border-navy-soft dark:bg-navy space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-navy dark:text-white">
              Score per topic
            </h3>
            <p className="text-xs text-muted dark:text-[#9FB2C2]">
              Any topic under 60% appears in your Revise these first list.
            </p>
          </div>
          <span className="text-xs font-semibold text-muted dark:text-[#9FB2C2] tabular-nums">
            {topicScores.topics.length} topic(s) tracked
          </span>
        </div>

        {topicScores.reviseFirst.length > 0 && (
          <div className="rounded-xl border border-danger/30 bg-danger/10 p-4 space-y-2.5">
            <p className="text-xs font-bold text-danger flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Revise these first (under 60%)</span>
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {topicScores.reviseFirst.map((item) => {
                const added = addedWeakTopics.includes(item.topic);
                return (
                  <div
                    key={`revise-${item.subject}-${item.topic}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-danger/25 bg-surface p-3 dark:bg-navy-deep"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-navy dark:text-white truncate">{item.topic}</p>
                      <p className="text-[11px] text-danger font-semibold tabular-nums">
                        {item.subject.toUpperCase()} · {item.scorePercent}%
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={added}
                      onClick={() => sendTopicToPlanner(item.topic, item.subject)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-saffron px-2.5 py-1 text-[11px] font-bold text-navy disabled:opacity-50 shrink-0"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>{added ? 'Planned' : 'Add'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {topicScores.topics.length === 0 ? (
          <p className="text-xs text-muted dark:text-[#9FB2C2]">
            No topic scores yet. Finish a practice quiz or mock exam to see your score per topic here.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {topicScores.topics.map((item) => (
              <div
                key={`topic-${item.subject}-${item.topic}`}
                className="rounded-xl border border-slate-200 bg-canvas p-3.5 dark:border-navy-soft dark:bg-navy-deep space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-navy dark:text-white truncate">{item.topic}</span>
                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      item.needsRevision ? 'text-danger' : 'text-success'
                    }`}
                  >
                    {item.scorePercent}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-navy overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.needsRevision ? 'bg-danger' : 'bg-success'}`}
                    style={{ width: `${item.scorePercent}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted dark:text-[#9FB2C2] tabular-nums">
                  {item.subject.toUpperCase()} · {item.correctCount}/{item.attemptedCount} right
                  {item.needsRevision ? ' · Revise first' : ' · On track'}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Weak Chapters & Frequently Missed Topics */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Weak Chapters Needing Revision
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-[#A8B7CA]">
              {weakChapterInsights.length} flagged
            </span>
          </div>

          {weakChapterInsights.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              No weak chapters flagged yet. Complete a Board Examination or Topic Quiz to detect chapters that need targeted review.
            </p>
          ) : (
            <div className="space-y-2.5">
              {weakChapterInsights.slice(0, 6).map((ch) => {
                const added = addedWeakTopics.includes(ch.chapter);
                return (
                  <div
                    key={`${ch.subject}-${ch.chapter}`}
                    className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{ch.chapter}</p>
                      <p className="text-[11px] text-slate-600 dark:text-[#A8B7CA]">
                        {ch.subject.toUpperCase()} · Flagged in {ch.count} attempt(s)
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={added}
                      onClick={() => sendTopicToPlanner(ch.chapter, ch.subject)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 disabled:opacity-50 dark:bg-[#0D1B2D] dark:text-rose-300"
                    >
                      <CalendarPlus className="h-3 w-3" />
                      <span>{added ? 'Planned' : 'Schedule Revision'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Frequently Missed Concepts
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-[#A8B7CA]">
              {weakTopicInsights.length} tracked
            </span>
          </div>

          {weakTopicInsights.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              No recurring weak concepts identified yet. Missed quiz and exam questions automatically populate recommendations here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {weakTopicInsights.slice(0, 6).map((item) => {
                const added = addedWeakTopics.includes(item.topic);
                return (
                  <div
                    key={`${item.subject}-${item.topic}`}
                    className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{item.topic}</p>
                      <p className="text-[11px] text-slate-600 dark:text-[#A8B7CA]">
                        {item.subject.toUpperCase()} · Missed {item.count}x ({item.source})
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={added}
                        onClick={() => sendTopicToPlanner(item.topic, item.subject)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-700 disabled:opacity-50 dark:bg-[#0D1B2D] dark:text-amber-300"
                      >
                        <CalendarPlus className="h-3 w-3" />
                        <span>{added ? 'Planned' : 'Add to Planner'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/app/assistant')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-2.5 py-1 text-[11px] font-bold text-[#07111F]"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Ask AI</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Board Exam Simulations + Recent Quizzes & XP Logs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-sky-700 dark:text-[#28C7F7]" />
              <h3 className="font-display text-base font-bold">Recent Board Exam &amp; Quiz Attempts</h3>
            </div>
            <button
              type="button"
              onClick={() => navigate('/app/tests?tab=exam-sim')}
              className="text-[11px] font-bold text-sky-700 hover:underline dark:text-[#28C7F7]"
            >
              Open Exam Hall
            </button>
          </div>
          {examSimAttempts.length === 0 && quizHistory.length === 0 ? (
            <EmptyState
              title="No exam or quiz attempts yet"
              description="Complete a Board Examination or practice test to track your topic accuracy and exam readiness."
              actionLabel="Start Board Exam"
              onAction={() => navigate('/app/tests?tab=exam-sim')}
            />
          ) : (
            <div className="space-y-2.5">
              {examSimAttempts.slice(0, 4).map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#28C7F7]/25 bg-[#28C7F7]/5 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                      {ex.subject.toUpperCase()} Class {ex.classLevel} ·{' '}
                      {ex.examTypeMode ? EXAM_MODE_META[ex.examTypeMode]?.label : 'Board Exam'}
                      {ex.adaptiveMode ? ' (Adaptive)' : ''}
                    </p>
                    <p className="text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                      {ex.date.slice(0, 10)} · {formatDurationCompact(ex.durationSeconds)} ·{' '}
                      {ex.grade ? `Grade ${ex.grade}` : ex.passed ? 'Pass' : 'Review Needed'}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums shrink-0">
                    {ex.obtainedMarks}/{ex.totalMarks} ({ex.percentage}%)
                  </span>
                </div>
              ))}
              {quizHistory.slice(0, 5).map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-[#1E3554] p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {q.subject.toUpperCase()} · Class {q.classLevel} (MCQ Quiz)
                    </p>
                    <p className="text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                      {q.date.slice(0, 10)} · {formatDurationCompact(q.durationSeconds)}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                    {q.correctCount}/{q.totalQuestions} ({q.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#22C55E]" />
            <h3 className="font-display text-base font-bold">XP &amp; Study Activity History</h3>
          </div>
          {xpHistory.length === 0 && studySessions.length === 0 ? (
            <EmptyState
              title="No activity recorded yet"
              description="Complete chapters, daily challenges, or study sessions to earn XP."
              actionLabel="Open Study Planner"
              onAction={() => navigate('/app/planner')}
            />
          ) : (
            <div className="space-y-2">
              {xpHistory.slice(0, 8).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-[#1E3554] p-3 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#28C7F7] shrink-0" />
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{entry.label}</p>
                      <p className="text-slate-500 dark:text-[#A8B7CA] font-mono">{entry.date}</p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-emerald-500">+{entry.points} XP</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => navigate('/app/subjects')}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-[#28C7F7] hover:underline"
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Mark more chapters completed in Learning Paths</span>
        </button>
      </div>
    </div>
  );
};
