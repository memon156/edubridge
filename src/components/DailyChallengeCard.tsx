import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, ChevronRight, Flame, Play, Sparkles, XCircle } from 'lucide-react';
import { useEdu } from '../context/EduContext';
import { SCIENCE_DIAGRAMS } from '../data/diagrams';
import type { DiagramAnnotation, MCQQuestion } from '../types/edu';
import { ScientificSvgRenderer } from './ScientificSvgRenderer';

interface DailyChallengeCardProps {
  compact?: boolean;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const DailyChallengeCard: React.FC<DailyChallengeCardProps> = ({ compact = false }) => {
  const {
    profile,
    allMcqs,
    dailyChallenges,
    dailyChallengeOverrides,
    gamificationConfig,
    completeDailyChallenge,
  } = useEdu();

  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);

  const override = dailyChallengeOverrides[today];
  const savedRecord = dailyChallenges[today];

  const challengeQuestions: MCQQuestion[] = useMemo(() => {
    if (savedRecord?.questionIds?.length) {
      const mapped = savedRecord.questionIds
        .map((id) => allMcqs.find((q) => q.id === id))
        .filter((q): q is MCQQuestion => Boolean(q));
      if (mapped.length > 0) return mapped;
    }

    if (override?.questionIds?.length) {
      const mapped = override.questionIds
        .map((id) => allMcqs.find((q) => q.id === id))
        .filter((q): q is MCQQuestion => Boolean(q));
      if (mapped.length > 0) return mapped.slice(0, 5);
    }

    const yesterdayIds = new Set(dailyChallenges[yesterday]?.questionIds || []);
    const primaryPool = allMcqs.filter((q) => q.classLevel === profile.classLevel && !yesterdayIds.has(q.id));
    const pool = primaryPool.length >= 5 ? primaryPool : allMcqs.filter((q) => !yesterdayIds.has(q.id));
    const usable = pool.length >= 5 ? pool : allMcqs;

    return [...usable]
      .sort((a, b) => hashSeed(`${today}:${a.id}`) - hashSeed(`${today}:${b.id}`))
      .slice(0, 5);
  }, [allMcqs, override, savedRecord, dailyChallenges, yesterday, profile.classLevel, today]);

  const [started, setStarted] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [previewAnn, setPreviewAnn] = useState<DiagramAnnotation | null>(null);

  const activeQ = challengeQuestions[stepIdx];
  const currentDiagram = useMemo(
    () => (activeQ?.diagramId ? SCIENCE_DIAGRAMS.find((d) => d.id === activeQ.diagramId) || null : null),
    [activeQ]
  );

  const maxPossibleXp = 15 + challengeQuestions.length * gamificationConfig.xpPerDailyCorrect;

  function selectOption(qId: string, idx: number) {
    if (answers[qId] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [qId]: idx }));
  }

  function handleNextOrFinish() {
    if (stepIdx + 1 < challengeQuestions.length) {
      setStepIdx((i) => i + 1);
      setPreviewAnn(null);
      return;
    }
    const finalScore = challengeQuestions.filter((q) => answers[q.id] === q.correctIndex).length;
    completeDailyChallenge(
      today,
      challengeQuestions.map((q) => q.id),
      answers,
      finalScore
    );
    setStarted(false);
  }

  if (savedRecord?.completed) {
    return (
      <div className="rounded-2xl border border-[#22C55E]/35 bg-white p-4 sm:p-5 dark:border-[#22C55E]/30 dark:bg-[#12243A] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 transition-colors">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#22C55E]/15 text-[#22C55E]">
            <Award className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-700 dark:text-[#22C55E]">
              Daily Challenge Completed · <span className="tabular-nums">{today}</span>
            </p>
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC] break-words">
              {override?.title || `Class ${profile.classLevel} 5-Question Sprint`} ·{' '}
              <span className="tabular-nums">
                {savedRecord.score}/{savedRecord.questionIds.length} Correct
              </span>
            </h3>
          </div>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <span className="font-mono text-xs font-bold text-emerald-700 dark:text-[#22C55E] tabular-nums">
            +{savedRecord.xpAwarded} XP Claimed
          </span>
        </div>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]">
            <Flame className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-sky-700 dark:text-[#28C7F7] tabular-nums">
              Daily Challenge · {today} · Up to +{maxPossibleXp} XP
            </p>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC] break-words">
              {override?.title || `Class ${profile.classLevel} 5-MCQ Daily Sprint`}
            </h3>
            {!compact && (
              <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
                Fresh Sindh Board mix with instant explanations to keep your study streak active.
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={challengeQuestions.length === 0}
          onClick={() => {
            setStarted(true);
            setStepIdx(0);
            setAnswers({});
          }}
          className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#28C7F7] px-5 py-2.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28C7F7]"
        >
          <Play className="h-3.5 w-3.5 shrink-0" />
          <span>Start Daily Challenge</span>
        </button>
      </div>
    );
  }

  if (!activeQ) return null;
  const chosen = answers[activeQ.id];
  const answered = chosen !== undefined;

  return (
    <div className="rounded-2xl border border-[#28C7F7]/40 bg-white p-4 sm:p-5 dark:border-[#28C7F7]/35 dark:bg-[#12243A] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-sky-700 dark:text-[#28C7F7] tabular-nums">
            Daily Challenge · Question {stepIdx + 1} of {challengeQuestions.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA] truncate">
            {activeQ.subject.toUpperCase()} · {activeQ.chapterTitle}
          </p>
        </div>
        <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
          Score: {challengeQuestions.filter((q) => answers[q.id] === q.correctIndex).length}/{challengeQuestions.length}
        </span>
      </div>

      {currentDiagram && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
          <ScientificSvgRenderer
            diagram={currentDiagram}
            selectedAnnotationId={previewAnn?.id || null}
            onSelectAnnotation={setPreviewAnn}
          />
          {previewAnn && (
            <p className="mt-1 px-2 text-xs text-slate-700 dark:text-slate-200">
              <strong>{previewAnn.label}:</strong> {previewAnn.description}
            </p>
          )}
        </div>
      )}

      <h4 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-[#F8FAFC] leading-snug">
        {activeQ.question}
      </h4>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {activeQ.options.map((opt, idx) => {
          const isSelected = chosen === idx;
          const isCorrect = idx === activeQ.correctIndex;
          let cls =
            'border-slate-200 bg-slate-50 hover:border-[#28C7F7] dark:border-[#1E3554] dark:bg-[#0D1B2D]';
          if (answered) {
            if (isCorrect) {
              cls = 'border-[#22C55E] bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200';
            } else if (isSelected) {
              cls = 'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200';
            }
          }
          return (
            <button
              key={idx}
              type="button"
              disabled={answered}
              onClick={() => selectOption(activeQ.id, idx)}
              className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-start text-xs font-medium transition-colors ${cls}`}
            >
              <span className="min-w-0 break-words">
                <strong className="font-mono me-1.5">{String.fromCharCode(65 + idx)}.</strong>
                {opt}
              </span>
              {answered && isCorrect && <CheckCircle2 className="h-4 w-4 text-[#22C55E] shrink-0" />}
              {answered && isSelected && !isCorrect && <XCircle className="h-4 w-4 text-rose-500 shrink-0" />}
            </button>
          );
        })}
      </div>

      {answered && (
        <div className="border-t border-slate-100 dark:border-[#1E3554] pt-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-slate-600 dark:text-[#A8B7CA] flex-1 leading-relaxed">{activeQ.explanation}</p>
          <button
            type="button"
            onClick={handleNextOrFinish}
            className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-1 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] shrink-0 transition-colors"
          >
            <span>{stepIdx + 1 < challengeQuestions.length ? 'Next Question' : 'Finish & Claim XP'}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
