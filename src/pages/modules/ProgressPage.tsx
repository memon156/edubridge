import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Calculator,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FlaskConical,
  Lock,
  Microscope,
  Sparkles,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../../components/UiStates';
import { useEdu } from '../../context/EduContext';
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

export const ProgressPage: React.FC = () => {
  const {
    t,
    profile,
    allSubjects,
    allChapters,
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

  const avgScore =
    quizHistory.length > 0
      ? Math.round(quizHistory.reduce((acc, q) => acc + q.percentage, 0) / quizHistory.length)
      : 0;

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

  const weakTopicInsights = useMemo(() => {
    const counts = new Map<string, { topic: string; subject: SubjectId; count: number }>();
    quizHistory.forEach((q) => {
      const sub: SubjectId = q.subject === 'all' ? 'biology' : q.subject;
      q.weakTopics.forEach((wt) => {
        const key = `${sub}:${wt}`;
        const cur = counts.get(key) || { topic: wt, subject: sub, count: 0 };
        cur.count += 1;
        counts.set(key, cur);
      });
    });
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [quizHistory]);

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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
            {t('studyProgress')} &amp; Gamification
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
            Class {profile.classLevel} · {profile.board} · XP level, unlocked badges, subject mastery, and weak-topic diagnostics.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/app/tests')}
          className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
        >
          {t('startQuiz')}
        </button>
      </div>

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
          Class {profile.classLevel} Subject Coverage &amp; Quiz Accuracy
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {allSubjects
            .filter((sub) => sub.classLevels.includes(profile.classLevel))
            .map((sub) => {
              const subCh = allChapters.filter((c) => c.classLevel === profile.classLevel && c.subject === sub.id);
              const done = subCh.filter((c) => completedChapterIds.includes(c.id)).length;
              const pct = subCh.length > 0 ? Math.round((done / subCh.length) * 100) : 0;
              const subQuizzes = quizHistory.filter((q) => q.subject === sub.id);
              const subAvg =
                subQuizzes.length > 0
                  ? Math.round(subQuizzes.reduce((acc, q) => acc + q.percentage, 0) / subQuizzes.length)
                  : null;
              return (
                <div key={sub.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-[#F8FAFC]">{sub.name}</span>
                    <span className="font-mono text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                      {done}/{subCh.length} ch ({pct}%) {subAvg !== null ? `· Quiz Avg ${subAvg}%` : ''}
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

      {/* Weak Topic Identification */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-500" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Weak-Topic Recommendations
          </h3>
        </div>
        {weakTopicInsights.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
            No recurring weak topics identified yet. Missed quiz questions automatically populate targeted revision recommendations here.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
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
                      {item.subject.toUpperCase()} · Missed in {item.count} quiz attempt(s)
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

      {/* Recent Quizzes & XP / Study Logs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-sky-700 dark:text-[#28C7F7]" />
            <h3 className="font-display text-base font-bold">Recent Quiz Attempts</h3>
          </div>
          {quizHistory.length === 0 ? (
            <EmptyState
              title="No quiz attempts yet"
              description="Complete a practice test to track your topic accuracy and exam readiness."
              actionLabel={t('startQuiz')}
              onAction={() => navigate('/app/tests')}
            />
          ) : (
            <div className="space-y-2.5">
              {quizHistory.slice(0, 8).map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-[#1E3554] p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {q.subject.toUpperCase()} · Class {q.classLevel}
                    </p>
                    <p className="text-slate-500 dark:text-[#A8B7CA]">
                      {q.date.slice(0, 10)} · {q.durationSeconds}s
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
