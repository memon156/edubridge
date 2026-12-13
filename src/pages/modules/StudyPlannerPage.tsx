import React, { useMemo, useState } from 'react';
import { AlertCircle, Calendar as CalendarIcon, CheckCircle2, Clock, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useEdu } from '../../context/EduContext';
import { SUBJECT_META } from '../../data/curriculum';
import type { SubjectId } from '../../types/edu';

export const StudyPlannerPage: React.FC = () => {
  const { t, tasks, addTask, toggleTask, deleteTask, quizHistory, profile, logStudySession, pushNotification } = useEdu();

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<SubjectId>('biology');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 86400_000).toISOString().slice(0, 10));
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [sortBy, setSortBy] = useState<'dueDate' | 'recent'>('dueDate');
  const [calendarView, setCalendarView] = useState<'weekly' | 'monthly'>('weekly');
  const [aiLoading, setAiLoading] = useState(false);

  // Study session logger
  const [sessionMinutes, setSessionMinutes] = useState(30);
  const [sessionSubject, setSessionSubject] = useState<SubjectId>('biology');
  const [sessionActivity, setSessionActivity] = useState('Chapter Revision');

  const todayIso = new Date().toISOString().slice(0, 10);

  const sortedTasks = useMemo(() => {
    const list = [...tasks];
    if (sortBy === 'dueDate') {
      return list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    }
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [tasks, sortBy]);

  const calendarDays = useMemo(() => {
    const count = calendarView === 'weekly' ? 7 : 28;
    const start = new Date();
    return Array.from({ length: count }).map((_, idx) => {
      const d = new Date(start.getTime() + idx * 86400_000);
      const iso = d.toISOString().slice(0, 10);
      const dayTasks = tasks.filter((x) => x.dueDate === iso);
      return {
        iso,
        dayName: d.toLocaleDateString(undefined, { weekday: 'short' }),
        dayNum: d.getDate(),
        tasks: dayTasks,
      };
    });
  }, [tasks, calendarView]);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    addTask({
      title: title.trim(),
      subject,
      dueDate,
      completed: false,
      priority,
      source: 'manual',
    });
    setTitle('');
  }

  async function generateAiSchedule() {
    setAiLoading(true);
    const weakTopics = Array.from(new Set(quizHistory.flatMap((q) => q.weakTopics))).slice(0, 5);
    try {
      const res = await fetch('/api/ai/revision-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classLevel: profile.classLevel,
          weakTopics,
          targetExamDate: profile.targetExamDate,
        }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.tasks) && data.tasks.length > 0) {
        data.tasks.forEach(
          (item: { title: string; subject?: string; priority?: string; daysFromNow?: number; notes?: string }) => {
            const offset = Math.max(1, Number(item.daysFromNow) || 1);
            const due = new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);
            const subj = SUBJECT_META.some((s) => s.id === item.subject)
              ? (item.subject as SubjectId)
              : 'biology';
            addTask({
              title: item.title,
              subject: subj,
              dueDate: due,
              completed: false,
              priority: item.priority === 'high' || item.priority === 'low' ? item.priority : 'medium',
              source: 'ai-plan',
              notes: item.notes,
            });
          }
        );
        pushNotification({
          title: 'AI Revision Schedule Added',
          message: `Added ${data.tasks.length} study tasks tailored to your exam timeline.`,
          category: 'planner',
        });
      } else {
        throw new Error('Fallback');
      }
    } catch {
      // Offline deterministic fallback schedule
      const fallbackSubjects: SubjectId[] = ['biology', 'physics', 'chemistry', 'mathematics'];
      fallbackSubjects.forEach((subj, i) => {
        const due = new Date(Date.now() + (i + 1) * 86400_000).toISOString().slice(0, 10);
        addTask({
          title: `Class ${profile.classLevel} ${subj.toUpperCase()} — Chapter Review & 10-MCQ Drill`,
          subject: subj,
          dueDate: due,
          completed: false,
          priority: i < 2 ? 'high' : 'medium',
          source: 'ai-plan',
        });
      });
    }
    setAiLoading(false);
  }

  return (
    <div className="space-y-6">
      {/* Add Task & AI Schedule Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{t('planner')}</h2>
            <p className="text-xs text-slate-500">
              Schedule revision tasks, track overdue items, log daily study sessions, and import missed quiz topics.
            </p>
          </div>
          <button
            type="button"
            disabled={aiLoading}
            onClick={generateAiSchedule}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{aiLoading ? 'Generating...' : 'AI Revision Schedule'}</span>
          </button>
        </div>

        <form onSubmit={handleAdd} className="grid gap-3 md:grid-cols-12 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs font-medium mb-1">Task Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Revise Class 9 Biology Ch 1 Definitions"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium mb-1">Subject</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value as SubjectId)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              {SUBJECT_META.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium mb-1">Due Date</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="md:col-span-1">
            <label className="block text-xs font-medium mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'high' | 'medium' | 'low')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="high">High</option>
              <option value="medium">Med</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
            >
              <Plus className="h-4 w-4" />
              <span>{t('addTask')}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Checklist + Study Session Logger */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Revision Checklist ({tasks.filter((x) => x.completed).length}/{tasks.length})
            </h3>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setSortBy('dueDate')}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  sortBy === 'dueDate'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t('sortDueDate')}
              </button>
              <button
                type="button"
                onClick={() => setSortBy('recent')}
                className={`rounded-md px-3 py-1 text-xs font-semibold ${
                  sortBy === 'recent'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t('sortRecent')}
              </button>
            </div>
          </div>

          {sortedTasks.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No study tasks yet. Add one above or generate an AI plan.</p>
          ) : (
            <div className="space-y-2.5">
              {sortedTasks.map((task) => {
                const isOverdue = !task.completed && task.dueDate < todayIso;
                return (
                  <div
                    key={task.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5"
                  >
                    <label className="flex items-start gap-3 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => toggleTask(task.id)}
                        className="mt-1 rounded border-slate-300 text-blue-600"
                      />
                      <div>
                        <p className={`text-sm font-semibold ${task.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                          {task.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="uppercase font-mono">{task.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{task.dueDate}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{task.priority}</span>
                          {task.source === 'quiz-mistake' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-blue-600 dark:text-blue-400">From Quiz Mistake</span>
                            </>
                          )}
                          {isOverdue && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                                <AlertCircle className="h-3.5 w-3.5" />
                                {t('overdue')}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => deleteTask(task.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                      aria-label="Delete task"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Log Study Session */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Log Study Session</h3>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">Subject</label>
              <select
                value={sessionSubject}
                onChange={(e) => setSessionSubject(e.target.value as SubjectId)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                {SUBJECT_META.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Minutes Studied</label>
              <input
                type="number"
                min={5}
                max={300}
                value={sessionMinutes}
                onChange={(e) => setSessionMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Activity</label>
              <input
                type="text"
                value={sessionActivity}
                onChange={(e) => setSessionActivity(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                logStudySession({ subject: sessionSubject, minutes: sessionMinutes, activity: sessionActivity });
                pushNotification({
                  title: 'Study Session Recorded',
                  message: `Logged ${sessionMinutes} minutes of ${sessionSubject.toUpperCase()} (${sessionActivity}).`,
                  category: 'planner',
                });
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Record Session</span>
            </button>
          </div>
        </div>
      </div>

      {/* Weekly / Monthly Calendar Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Study Schedule Calendar</h3>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setCalendarView('weekly')}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                calendarView === 'weekly' ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Weekly (7d)
            </button>
            <button
              type="button"
              onClick={() => setCalendarView('monthly')}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                calendarView === 'monthly' ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              4-Week View
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
          {calendarDays.map((day) => (
            <div
              key={day.iso}
              className={`rounded-xl border p-2.5 min-h-[86px] ${
                day.iso === todayIso
                  ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                  : 'border-slate-100 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-mono mb-1.5">
                <span className="text-slate-500">{day.dayName}</span>
                <span className="font-bold">{day.dayNum}</span>
              </div>
              <div className="space-y-1">
                {day.tasks.map((tk) => (
                  <p
                    key={tk.id}
                    className={`truncate rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      tk.completed
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200'
                    }`}
                  >
                    {tk.title}
                  </p>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
