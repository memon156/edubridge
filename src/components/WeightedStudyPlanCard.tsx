import React, { useMemo, useState } from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import { useEdu } from '../context/EduContext';
import { buildWeightedStudySchedule } from '../utils/studySchedule';

export const WeightedStudyPlanCard: React.FC = () => {
  const { profile, allSubjects, quizHistory, examSimAttempts } = useEdu();
  const [examDate, setExamDate] = useState(profile.targetExamDate);
  const [dailyHours, setDailyHours] = useState(
    String(Math.max(1, Number((profile.dailyGoalMinutes / 60).toFixed(1))))
  );

  const schedule = useMemo(() => {
    const activeSubjects = allSubjects.filter((s) => s.classLevels.includes(profile.classLevel));
    const subjectsWithScores = activeSubjects.map((sub) => {
      const scores = [
        ...quizHistory.filter((q) => q.subject === sub.id).map((q) => q.percentage),
        ...examSimAttempts.filter((ex) => ex.subject === sub.id).map((ex) => ex.percentage),
      ];
      const averageScore =
        scores.length > 0
          ? Math.round(scores.reduce((acc, v) => acc + v, 0) / scores.length)
          : null;
      return { subject: sub.id, name: sub.name, averageScore };
    });

    return buildWeightedStudySchedule({
      examDate,
      dailyHours: Number(dailyHours),
      subjects: subjectsWithScores,
    });
  }, [allSubjects, profile.classLevel, quizHistory, examSimAttempts, examDate, dailyHours]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-surface p-4 sm:p-5 dark:border-navy-soft dark:bg-navy space-y-4">
      <div>
        <h3 className="font-display text-base sm:text-lg font-bold text-navy dark:text-white flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-teal dark:text-teal-light shrink-0" />
          <span>Split study time by exam date</span>
        </h3>
        <p className="mt-1 text-xs sm:text-sm text-muted dark:text-[#9FB2C2]">
          Enter your exam date and daily hours. Subjects with lower scores automatically get more time each day.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
          Exam date
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
          />
        </label>
        <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
          Daily study hours
          <input
            type="number"
            min="0.5"
            max="16"
            step="0.5"
            value={dailyHours}
            onChange={(e) => setDailyHours(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
          />
        </label>
        <div className="rounded-lg border border-slate-200 bg-canvas p-3 dark:border-navy-soft dark:bg-navy-deep flex flex-col justify-center">
          <p className="text-xs text-muted dark:text-[#9FB2C2]">Time left</p>
          <p className="font-mono text-base font-bold text-navy dark:text-white tabular-nums">
            {schedule.daysRemaining} days · {schedule.totalHours} hrs total
          </p>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {schedule.allocations.map((item) => (
          <div
            key={item.subject}
            className="rounded-xl border border-slate-200 bg-canvas p-3.5 dark:border-navy-soft dark:bg-navy-deep space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-sm text-navy dark:text-white truncate">{item.name}</p>
              <span
                className={`text-xs font-bold shrink-0 ${
                  item.priority === 'high'
                    ? 'text-danger'
                    : item.priority === 'medium'
                    ? 'text-teal dark:text-teal-light'
                    : 'text-success'
                }`}
              >
                {item.priority === 'high' ? 'Focus first' : item.priority === 'medium' ? 'Keep practicing' : 'Revise'}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-muted dark:text-[#9FB2C2] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {item.minutesPerDay} min/day
              </span>
              <span>{item.totalHours} hrs total</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-navy overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  item.priority === 'high'
                    ? 'bg-danger'
                    : item.priority === 'medium'
                    ? 'bg-teal'
                    : 'bg-success'
                }`}
                style={{ width: `${Math.min(100, Math.round(item.weight * 100 * 2.5))}%` }}
              />
            </div>
            <p className="text-xs text-muted dark:text-[#9FB2C2]">
              {item.averageScore !== null
                ? `Current score: ${item.averageScore}%`
                : 'No tests yet (using 60% starting share)'}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};
