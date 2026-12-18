import React from 'react';
import { BookOpenCheck, CheckCircle2, Clock, FileCheck2, Info } from 'lucide-react';
import {
  DIFFICULTY_MODE_META,
  EXAM_MODE_META,
  type ExamDifficultyMode,
  type SubjectExamBlueprint,
} from '../../data/examBlueprints';
import type { BoardExamMode } from '../../types/edu';

interface ExamPaperBlueprintCardProps {
  blueprint: SubjectExamBlueprint;
  subjectName: string;
  examMode?: BoardExamMode;
  difficultyMode: ExamDifficultyMode;
  adaptiveMode?: boolean;
  availableMcqsCount: number;
  availableShortsCount: number;
  availableLongsCount: number;
}

export const ExamPaperBlueprintCard: React.FC<ExamPaperBlueprintCardProps> = ({
  blueprint,
  subjectName,
  examMode = 'full-board',
  difficultyMode,
  adaptiveMode,
  availableMcqsCount,
  availableShortsCount,
  availableLongsCount,
}) => {
  const modeMeta = DIFFICULTY_MODE_META[difficultyMode];
  const examMeta = EXAM_MODE_META[examMode] || EXAM_MODE_META['full-board'];
  const sections = [
    { spec: blueprint.sectionA, available: availableMcqsCount, unitLabel: 'MCQs' },
    { spec: blueprint.sectionB, available: availableShortsCount, unitLabel: 'Short Qs' },
    { spec: blueprint.sectionC, available: availableLongsCount, unitLabel: 'Long Qs' },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-[#1E3554]">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#A8B7CA]">
            <span className="font-semibold text-sky-700 dark:text-[#28C7F7]">
              Class {blueprint.classLevel} · {subjectName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {blueprint.totalTheoryMarks} Theory Marks
              {blueprint.practicalMarks > 0 ? ` + ${blueprint.practicalMarks} Practical` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Pass: {blueprint.passingMarks}/{blueprint.totalTheoryMarks} ({blueprint.passPercentage}%)
            </span>
            {adaptiveMode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-purple-600 dark:text-purple-400">Adaptive Difficulty</span>
              </>
            )}
          </div>
          <h3 className="mt-1 font-display text-sm font-bold text-slate-900 dark:text-white">
            {examMeta.label} — {modeMeta.label}
          </h3>
        </div>

        <div className="flex items-center gap-3 text-xs font-medium text-slate-600 dark:text-[#A8B7CA]">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-[#28C7F7]" />
            <span>
              {examMode === 'full-board' || examMode === 'full-book'
                ? `${blueprint.fullBoardMinutes} min Official Timing`
                : `${Math.max(15, Math.round(blueprint.fullBoardMinutes * examMeta.defaultMinutesFactor))} min Target`}
            </span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            {blueprint.boardVerificationTag === 'stbb-aligned' ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>STBB Aligned</span>
              </>
            ) : (
              <>
                <FileCheck2 className="h-3.5 w-3.5 text-amber-500" />
                <span>Regional Pattern</span>
              </>
            )}
          </span>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {sections.map(({ spec, available, unitLabel }) => (
          <div
            key={spec.id}
            dir={blueprint.rtl ? 'rtl' : 'ltr'}
            className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-display text-xs font-bold text-slate-900 dark:text-white leading-snug">
                {spec.title}
              </p>
              <span className="font-mono text-xs font-bold text-sky-700 dark:text-[#28C7F7] whitespace-nowrap shrink-0 tabular-nums">
                {spec.sectionMarks} Marks
              </span>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-600 dark:text-[#A8B7CA]">
              {spec.subtitle}
            </p>

            <div className="border-t border-slate-100 pt-2 dark:border-[#1E3554] text-[11px] text-slate-500 dark:text-[#A8B7CA] space-y-1">
              <p>
                <span className="font-semibold text-slate-700 dark:text-slate-200">Focus:</span>{' '}
                {spec.focusLabels.join(' · ')}
              </p>
              <p className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-[#94A3B8]">
                {spec.hasInternalChoice
                  ? `Internal Choice: Attempt ${spec.attemptCount} of ${spec.totalChoices}`
                  : `Compulsory (${spec.attemptCount} Qs)`}{' '}
                · Bank: {available} {unitLabel}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div
        dir={blueprint.rtl ? 'rtl' : 'ltr'}
        className="flex items-start gap-2 text-xs text-slate-600 dark:text-[#A8B7CA]"
      >
        <Info className="h-4 w-4 text-sky-600 dark:text-[#28C7F7] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {blueprint.specialNotes}{' '}
          <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
            <BookOpenCheck className="h-3.5 w-3.5 inline" />
            {modeMeta.shortDesc}
          </span>
        </p>
      </div>
    </div>
  );
};
