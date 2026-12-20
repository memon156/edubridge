import React, { useState } from 'react';
import { CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react';
import { checkAnswerKeyPoints, type AnswerCheckResult } from '../utils/answerChecker';

interface AnswerCheckerProps {
  questionId: string;
  keyPoints: string[];
}

export const AnswerChecker: React.FC<AnswerCheckerProps> = ({ questionId, keyPoints }) => {
  const [open, setOpen] = useState(false);
  const [studentAnswer, setStudentAnswer] = useState('');
  const [result, setResult] = useState<AnswerCheckResult | null>(null);

  if (!keyPoints || keyPoints.length === 0) return null;

  function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    setResult(checkAnswerKeyPoints(studentAnswer, keyPoints));
  }

  return (
    <div className="no-print border-t border-slate-100 dark:border-navy-soft pt-3 space-y-2.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg border border-teal/40 bg-teal/10 px-3 py-1.5 text-xs font-bold text-teal hover:bg-teal/20 dark:border-teal-light/40 dark:bg-teal-light/10 dark:text-teal-light transition-colors"
      >
        <ClipboardCheck className="h-4 w-4 shrink-0" />
        <span>{open ? 'Hide answer checker' : 'Check your own answer'}</span>
      </button>

      {open && (
        <form onSubmit={handleCheck} className="rounded-xl border border-slate-200 bg-canvas p-4 dark:border-navy-soft dark:bg-navy-deep space-y-3">
          <label htmlFor={`answer-check-${questionId}`} className="block text-xs font-semibold text-navy dark:text-white">
            Type your answer below to see which key points you covered (checked offline):
          </label>
          <textarea
            id={`answer-check-${questionId}`}
            rows={3}
            value={studentAnswer}
            onChange={(e) => {
              setStudentAnswer(e.target.value);
              if (result) setResult(null);
            }}
            placeholder="Write your short or long answer in your own words..."
            className="w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 text-sm text-navy dark:border-navy-soft dark:bg-navy dark:text-white"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-saffron px-4 py-2 text-xs font-bold text-navy hover:bg-saffron-hover"
            >
              Check my answer
            </button>
            <button
              type="button"
              onClick={() => {
                setStudentAnswer('');
                setResult(null);
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-muted hover:text-navy dark:border-navy-soft dark:text-[#9FB2C2] dark:hover:text-white"
            >
              Clear
            </button>
          </div>

          {result && (
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-navy-soft">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span className="text-navy dark:text-white">
                  Key points found: {result.found.length} of {result.totalKeyPoints} ({result.scorePercent}%)
                </span>
                <span className={result.scorePercent >= 60 ? 'text-success' : 'text-danger'}>
                  {result.scorePercent >= 80
                    ? 'Strong answer'
                    : result.scorePercent >= 60
                    ? 'Good start'
                    : 'Needs more key points'}
                </span>
              </div>

              <div className="h-2 rounded-full bg-slate-200 dark:bg-navy overflow-hidden">
                <div
                  className={`h-full rounded-full ${result.scorePercent >= 60 ? 'bg-success' : 'bg-danger'}`}
                  style={{ width: `${result.scorePercent}%` }}
                />
              </div>

              {result.found.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-success">Found in your answer</p>
                  <ul className="space-y-1 text-xs text-navy dark:text-[#F1F6F7]">
                    {result.found.map((pt) => (
                      <li key={`found-${pt}`} className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result.missing.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-danger">Missing key points</p>
                  <ul className="space-y-1 text-xs text-navy dark:text-[#F1F6F7]">
                    {result.missing.map((pt) => (
                      <li key={`miss-${pt}`} className="flex items-start gap-2">
                        <XCircle className="h-4 w-4 text-danger shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </div>
  );
};
