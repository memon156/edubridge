import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Calendar as CalendarIcon,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { WeightedStudyPlanCard } from '../../components/WeightedStudyPlanCard';
import { useEdu } from '../../context/EduContext';
import { SUBJECT_META } from '../../data/curriculum';
import type { SubjectId } from '../../types/edu';

type TaskFilterTab = 'all' | 'pending' | 'overdue' | 'today' | 'completed';

export const StudyPlannerPage: React.FC = () => {
  const {
    t,
    tasks,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    quizHistory,
    examSimAttempts,
    studySessions,
    profile,
    logStudySession,
    pushNotification,
  } = useEdu();

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<SubjectId>('biology');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 86400_000).toISOString().slice(0, 10));
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [sortBy, setSortBy] = useState<'dueDate' | 'recent'>('dueDate');
  const [filterTab, setFilterTab] = useState<TaskFilterTab>('all');
  const [calendarView, setCalendarView] = useState<'weekly' | 'monthly'>('weekly');
  const [aiLoading, setAiLoading] = useState(false);
  const [reminderNotice, setReminderNotice] = useState('');
  const [importedWeakKeys, setImportedWeakKeys] = useState<string[]>([]);

  // Study session logger
  const [sessionMinutes, setSessionMinutes] = useState(30);
  const [sessionSubject, setSessionSubject] = useState<SubjectId>('biology');
  const [sessionActivity, setSessionActivity] = useState('Chapter Revision');

  const todayIso = new Date().toISOString().slice(0, 10);
  const tomorrowIso = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);

  const taskStats = useMemo(() => {
    const overdue = tasks.filter((tk) => !tk.completed && tk.dueDate < todayIso);
    const dueToday = tasks.filter((tk) => !tk.completed && tk.dueDate === todayIso);
    const pending = tasks.filter((tk) => !tk.completed);
    const completed = tasks.filter((tk) => tk.completed);
    return { overdue, dueToday, pending, completed };
  }, [tasks, todayIso]);

  const filteredAndSortedTasks = useMemo(() => {
    const filtered = tasks.filter((tk) => {
      if (filterTab === 'pending') return !tk.completed;
      if (filterTab === 'overdue') return !tk.completed && tk.dueDate < todayIso;
      if (filterTab === 'today') return !tk.completed && tk.dueDate === todayIso;
      if (filterTab === 'completed') return tk.completed;
      return true;
    });
    if (sortBy === 'dueDate') {
      return [...filtered].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    }
    return [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [tasks, filterTab, sortBy, todayIso]);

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

  const weakSuggestions = useMemo(() => {
    const map = new Map<string, { key: string; topic: string; subject: SubjectId; count: number }>();
    quizHistory.forEach((q) => {
      const sub: SubjectId = q.subject === 'all' ? 'biology' : q.subject;
      q.weakTopics.forEach((wt) => {
        const key = `${sub}:${wt}`;
        const cur = map.get(key) || { key, topic: wt, subject: sub, count: 0 };
        cur.count += 1;
        map.set(key, cur);
      });
    });
    examSimAttempts.forEach((sim) => {
      sim.weakChapters.forEach((wc) => {
        const key = `${sim.subject}:${wc}`;
        const cur = map.get(key) || { key, topic: wc, subject: sim.subject, count: 0 };
        cur.count += 1;
        map.set(key, cur);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [quizHistory, examSimAttempts]);

  const todayStudyMinutes = useMemo(
    () => studySessions.filter((s) => s.date === todayIso).reduce((sum, s) => sum + s.minutes, 0),
    [studySessions, todayIso]
  );

  const dailyGoalPct = Math.min(100, Math.round((todayStudyMinutes / Math.max(1, profile.dailyGoalMinutes)) * 100));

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

  async function handleSendReminderAlert() {
    const dueCount = taskStats.overdue.length + taskStats.dueToday.length;
    const summaryText =
      dueCount > 0
        ? `You have ${taskStats.overdue.length} overdue and ${taskStats.dueToday.length} due-today study task(s).`
        : taskStats.pending.length > 0
        ? `Next upcoming study task: "${taskStats.pending[0].title}" (due ${taskStats.pending[0].dueDate}).`
        : 'All study tasks are completed! Generate a new AI revision schedule anytime.';

    pushNotification({
      title: 'Study Planner Reminder',
      message: summaryText,
      category: 'planner',
    });

    let browserNotified = false;
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        let perm = Notification.permission;
        if (perm === 'default') {
          perm = await Notification.requestPermission();
        }
        if (perm === 'granted') {
          new Notification('EduBridge Pakistan — Study Reminder', { body: summaryText });
          browserNotified = true;
        }
      } catch {
        // Browser blocked Notification API in embedded frame; in-app notification still triggered
      }
    }

    setReminderNotice(
      browserNotified
        ? 'Reminder sent to notification bell and browser notifications.'
        : 'Reminder added to your in-app notification center.'
    );
    window.setTimeout(() => setReminderNotice(''), 3200);
  }

  function handleExportIcs() {
    const pendingList = tasks.filter((tk) => !tk.completed);
    const itemsToExport = pendingList.length > 0 ? pendingList : tasks;
    if (itemsToExport.length === 0) return;

    const escapeIcs = (str: string) =>
      str.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

    const lines: string[] = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//EduBridge Pakistan//Sindh Board Study Planner//EN',
      'CALSCALE:GREGORIAN',
    ];

    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    itemsToExport.forEach((tk) => {
      const ymd = tk.dueDate.replace(/-/g, '');
      const cleanDate = /^\d{8}$/.test(ymd) ? ymd : todayIso.replace(/-/g, '');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${tk.id}@edubridge.pk`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${cleanDate}`,
        `SUMMARY:${escapeIcs(`[${tk.subject.toUpperCase()}] ${tk.title}`)}`,
        `DESCRIPTION:${escapeIcs(`Priority: ${tk.priority.toUpperCase()}${tk.notes ? ' — ' + tk.notes : ''}`)}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT30M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcs(tk.title)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    });
    lines.push('END:VCALENDAR');

    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edubridge-class${profile.classLevel}-study-plan.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportWeakTopic(item: { key: string; topic: string; subject: SubjectId }) {
    addTask({
      title: `Revise weak topic: ${item.topic}`,
      subject: item.subject,
      dueDate: tomorrowIso,
      completed: false,
      priority: 'high',
      source: 'quiz-mistake',
    });
    setImportedWeakKeys((prev) => [...prev, item.key]);
    pushNotification({
      title: 'Weak Topic Scheduled',
      message: `Scheduled "${item.topic}" (${item.subject.toUpperCase()}) for ${tomorrowIso}.`,
      category: 'planner',
    });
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
      const data = await res.json().catch(() => ({}));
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
      {/* Reminder Status & Quick Actions Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              taskStats.overdue.length > 0
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                : 'bg-[#28C7F7]/15 text-sky-600 dark:text-[#28C7F7]'
            }`}
          >
            <BellRing className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
              <span>Study Reminders</span>
              {taskStats.overdue.length > 0 && (
                <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                  {taskStats.overdue.length} Overdue
                </span>
              )}
              <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                {taskStats.dueToday.length} Due Today
              </span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-[#0D1B2D] dark:text-[#A8B7CA] tabular-nums">
                {taskStats.pending.length} Pending
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#A8B7CA]">
              Target Exam: <span className="font-mono">{profile.targetExamDate}</span> · Daily Study Goal:{' '}
              <span className="font-mono">{todayStudyMinutes}/{profile.dailyGoalMinutes} min ({dailyGoalPct}%)</span>
            </p>
            {reminderNotice && (
              <p className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">{reminderNotice}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleSendReminderAlert()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
          >
            <BellRing className="h-3.5 w-3.5 text-[#28C7F7]" />
            <span>Send Reminder Alert</span>
          </button>
          <button
            type="button"
            disabled={tasks.length === 0}
            onClick={handleExportIcs}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#0D1B2D] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-[#28C7F7]" />
            <span>Export .ics Calendar</span>
          </button>
        </div>
      </div>

      <WeightedStudyPlanCard />

      {/* Add Task & AI Schedule Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{t('planner')}</h2>
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              Schedule revision tasks, reschedule overdue items, log daily study sessions, and import weak quiz topics.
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

      {/* Weak-Topic Quick-Import */}
      {weakSuggestions.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 dark:bg-[#12243A] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Weak Topics Detected in Practice &amp; Mock Exams — Schedule Revision</span>
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {weakSuggestions.map((item) => {
              const alreadyAdded =
                importedWeakKeys.includes(item.key) ||
                tasks.some((tk) => !tk.completed && tk.title.toLowerCase().includes(item.topic.toLowerCase()));
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/20 bg-white dark:bg-[#0D1B2D] p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">{item.topic}</p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                      {item.subject.toUpperCase()} · Missed {item.count}x
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() => handleImportWeakTopic(item)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-2.5 py-1.5 text-[11px] font-bold text-[#07111F] disabled:opacity-45 shrink-0"
                  >
                    <CalendarPlus className="h-3 w-3" />
                    <span>{alreadyAdded ? 'Planned' : 'Add'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Checklist + Study Session Logger */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Revision Checklist ({taskStats.completed.length}/{tasks.length})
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

          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${tasks.length})` },
                { id: 'pending', label: `Pending (${taskStats.pending.length})` },
                { id: 'overdue', label: `Overdue (${taskStats.overdue.length})` },
                { id: 'today', label: `Due Today (${taskStats.dueToday.length})` },
                { id: 'completed', label: `Completed (${taskStats.completed.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  filterTab === tab.id
                    ? 'bg-[#28C7F7] text-[#07111F]'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#0D1B2D] dark:text-[#A8B7CA]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredAndSortedTasks.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              {tasks.length === 0
                ? 'No study tasks yet. Add one above or generate an AI plan.'
                : 'No tasks match the selected status filter.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredAndSortedTasks.map((task) => {
                const isOverdue = !task.completed && task.dueDate < todayIso;
                const isToday = !task.completed && task.dueDate === todayIso;
                return (
                  <div
                    key={task.id}
                    className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3.5 ${
                      isOverdue
                        ? 'border-rose-500/40 bg-rose-500/5'
                        : isToday
                        ? 'border-[#28C7F7]/40 bg-[#28C7F7]/5'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-[200px]">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        onChange={() => toggleTask(task.id)}
                        className="mt-1 rounded border-slate-300 text-blue-600"
                      />
                      <div>
                        <p
                          className={`text-sm font-semibold ${
                            task.completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                          }`}
                        >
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
                          {isToday && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-sky-700 dark:text-[#28C7F7]">Due Today</span>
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
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!task.completed && (isOverdue || isToday) && (
                        <button
                          type="button"
                          onClick={() => updateTask(task.id, { dueDate: isOverdue ? todayIso : tomorrowIso })}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-[#A8B7CA] hover:border-[#28C7F7]"
                          title={isOverdue ? 'Reschedule to Today' : 'Move to Tomorrow'}
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{isOverdue ? 'Move Today' : '+1 Day'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteTask(task.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                        aria-label="Delete task"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Log Study Session + Recent Sessions */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Log Study Session</h3>
              </div>
              <span className="font-mono text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                {dailyGoalPct}% goal
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-[#0D1B2D] overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${dailyGoalPct}%` }} />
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

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Recent Study Sessions ({studySessions.length})
            </h4>
            {studySessions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">No sessions logged yet.</p>
            ) : (
              <div className="space-y-2">
                {[...studySessions]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .slice(0, 5)
                  .map((sess) => (
                    <div
                      key={sess.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-[#1E3554] p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">{sess.activity}</p>
                        <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                          {sess.subject.toUpperCase()} · {sess.date}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {sess.minutes}m
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Weekly / Monthly Calendar Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">Study Schedule Calendar</h3>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setCalendarView('weekly')}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                calendarView === 'weekly'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Weekly (7d)
            </button>
            <button
              type="button"
              onClick={() => setCalendarView('monthly')}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                calendarView === 'monthly'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                  : 'text-slate-600 dark:text-slate-400'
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
