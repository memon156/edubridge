import React from 'react';
import {
  AlertTriangle,
  Award,
  Bot,
  CalendarPlus,
  CheckCircle2,
  Loader2,
  Printer,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  DIFFICULTY_MODE_META,
  EXAM_MODE_META,
  type ExamDifficultyMode,
  type SubjectExamBlueprint,
} from '../../data/examBlueprints';
import type { BoardExamMode, BoardName, ClassLevel, QuestionDifficulty, SubjectId } from '../../types/edu';
import type { ExamBreakdownSummary } from './examScoring';

interface ExamResultReportProps {
  board: BoardName;
  classLevel: ClassLevel;
  subjectId: SubjectId;
  subjectName: string;
  blueprint: SubjectExamBlueprint;
  examMode?: BoardExamMode;
  difficultyMode: ExamDifficultyMode;
  adaptiveMode?: boolean;
  adaptiveTrajectory?: Array<{ step: number; difficulty: QuestionDifficulty }>;
  customExamTitle?: string;
  passingPercentage?: number;
  summary: ExamBreakdownSummary;
  elapsedSeconds: number;
  avgSecondsPerQuestion?: number;
  batchChecking: boolean;
  plannerSent: boolean;
  hasAnyWrittenText: boolean;
  onAiGradeAllWritten: () => void;
  onSendWeakToPlanner: () => void;
  onAskTutorWeak: (weakChapters: string[]) => void;
  onPrint: () => void;
}

export const ExamResultReport: React.FC<ExamResultReportProps> = ({
  board,
  classLevel,
  subjectName,
  blueprint,
  examMode = 'full-board',
  difficultyMode,
  adaptiveMode,
  adaptiveTrajectory,
  customExamTitle,
  passingPercentage,
  summary,
  elapsedSeconds,
  avgSecondsPerQuestion,
  batchChecking,
  plannerSent,
  hasAnyWrittenText,
  onAiGradeAllWritten,
  onSendWeakToPlanner,
  onAskTutorWeak,
  onPrint,
}) => {
  const mins = Math.floor(elapsedSeconds / 60);
  const secs = elapsedSeconds % 60;
  const effectivePassPct = typeof passingPercentage === 'number' ? passingPercentage : blueprint.passPercentage;
  const chartData = summary.chapterStats.map((c) => ({
    chapter: c.chapterTitle.length > 18 ? `${c.chapterTitle.slice(0, 17)}…` : c.chapterTitle,
    scorePct: c.percentage,
  }));
  const canGenerateRevisionPlan = summary.weakChapters.length > 0 || summary.missedTopics.length > 0;
  const paceSecs =
    typeof avgSecondsPerQuestion === 'number'
      ? avgSecondsPerQuestion
      : Math.round(
          Math.max(1, elapsedSeconds) / Math.max(1, summary.mcqCorrect + summary.mcqWrong + summary.mcqUnattempted + summary.writtenAttemptedCount)
        );

  return (
    <div className="rounded-2xl border border-[#28C7F7]/40 bg-white p-6 dark:bg-[#12243A] space-y-6">
      {/* Top Score Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-[#1E3554]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#A8B7CA]">
            <span>{board}</span>
            <span aria-hidden="true">·</span>
            <span>Class {classLevel} {subjectName}</span>
            <span aria-hidden="true">·</span>
            <span>{customExamTitle || (EXAM_MODE_META[examMode] || EXAM_MODE_META['full-board']).shortLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{DIFFICULTY_MODE_META[difficultyMode].label}</span>
            {adaptiveMode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-purple-600 dark:text-purple-400">Adaptive Mode</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {summary.obtainedMarks} / {summary.totalMarks} Marks ({summary.percentage}%)
            </h3>
            <span
              className={`inline-flex items-center gap-1.5 font-mono text-sm font-bold ${
                summary.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {summary.passed ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
              <span>
                Grade {summary.grade} · {summary.passed ? 'Pass' : `Below Pass Mark (${effectivePassPct}%)`}
              </span>
            </span>
          </div>
          {summary.isEstimatedScore && (
            <p className="text-xs font-medium text-sky-700 dark:text-[#28C7F7]">
              AI Practice Estimate (Authoritative Server-Graded MCQs + AI Rubric / Student Self-Check) — Not Official BISE Examiner Marks
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {hasAnyWrittenText && (
            <button
              type="button"
              disabled={batchChecking}
              onClick={onAiGradeAllWritten}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60 whitespace-nowrap"
            >
              {batchChecking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>{batchChecking ? 'Grading Written Answers...' : 'AI Grade Written Answers'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={plannerSent || !canGenerateRevisionPlan}
            onClick={onSendWeakToPlanner}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-50 whitespace-nowrap"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>{plannerSent ? 'Revision Plan Scheduled' : 'Generate Revision Plan'}</span>
          </button>
          <button
            type="button"
            onClick={() => onAskTutorWeak(summary.weakChapters.length > 0 ? summary.weakChapters : summary.missedTopics)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-purple-500/10 px-3.5 py-2 text-xs font-semibold text-purple-700 dark:text-purple-300 hover:bg-purple-500/20 whitespace-nowrap"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>Ask AI Tutor</span>
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Pending Verification Notice */}
      {summary.writtenPendingCount > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
          <p className="leading-relaxed">
            <strong>{summary.writtenPendingCount} written answer(s)</strong> are awaiting evaluation and currently count as{' '}
            <strong>0 marks</strong> so your score stays honest. Click <strong>AI Grade Written Answers</strong> or select a{' '}
            <strong>Self-Check %</strong> below each question after comparing with the Model Marking Key.
          </p>
        </div>
      )}

      {/* Key Metrics Grid */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
          <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">Section A (MCQs)</p>
          <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
            {summary.mcqObtainedMarks}/{summary.mcqTotalMarks}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
          <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">Correct MCQs</p>
          <p className="mt-1 font-mono text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {summary.mcqCorrect}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
          <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">Wrong / Skipped</p>
          <p className="mt-1 font-mono text-base font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {summary.mcqWrong} / {summary.mcqUnattempted}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
          <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">Written (Sec B &amp; C)</p>
          <p className="mt-1 font-mono text-base font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">
            {summary.writtenObtainedMarks}/{summary.writtenTotalMarks}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
          <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">Avg Pace / Q</p>
          <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
            {paceSecs}s / Q
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
          <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">Time Used</p>
          <p className="mt-1 font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
            {mins}m {secs}s
          </p>
        </div>
      </div>

      {/* Adaptive Trajectory */}
      {adaptiveMode && adaptiveTrajectory && adaptiveTrajectory.length > 0 && (
        <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-3.5 space-y-2">
          <p className="text-xs font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4" />
            <span>Adaptive Difficulty Trajectory ({adaptiveTrajectory.length} Questions)</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {adaptiveTrajectory.map((item) => (
              <span
                key={item.step}
                className="rounded border border-purple-500/30 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-[#0D1B2D] dark:text-slate-200 tabular-nums"
              >
                Q{item.step}: {item.difficulty}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Chapter Breakdown Chart + Diagnosis */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
          <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">
            Chapter-Wise Accuracy (%)
          </h4>
          {chartData.length > 0 ? (
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                  <XAxis dataKey="chapter" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="scorePct" fill="#28C7F7" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              Chapter breakdown appears after submitting answered questions.
            </p>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-4">
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Award className="h-4 w-4 text-emerald-500" />
              <span>Strong Chapters ({summary.strongChapters.length})</span>
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
              {summary.strongChapters.length > 0
                ? summary.strongChapters.join(' · ')
                : 'Complete more checked answers at 70%+ to unlock strong chapter mastery.'}
            </p>
          </div>

          <div className="border-t border-slate-200 pt-3 dark:border-[#1E3554]">
            <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <span>Priority Revision Chapters ({summary.weakChapters.length})</span>
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
              {summary.weakChapters.length > 0
                ? summary.weakChapters.join(' · ')
                : 'No weak chapters detected in checked questions.'}
            </p>
          </div>

          {summary.missedTopics.length > 0 && (
            <div className="border-t border-slate-200 pt-3 dark:border-[#1E3554]">
              <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                Frequently Missed Concepts ({summary.missedTopics.length})
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
                {summary.missedTopics.slice(0, 8).join(' · ')}
              </p>
            </div>
          )}

          <div className="border-t border-slate-200 pt-3 dark:border-[#1E3554] text-[11px] text-slate-500 dark:text-[#A8B7CA]">
            Pass Rule: Minimum {effectivePassPct}%. BISE Grade Scale: A-1 (80%+), A (70%+), B (60%+), C (50%+), D (40%+), E (33%+).
          </div>
        </div>
      </div>
    </div>
  );
};
