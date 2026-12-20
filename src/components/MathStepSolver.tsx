import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  solveLinearEquation,
  solvePythagoras,
  solveQuadraticEquation,
  type PythagorasTarget,
} from '../utils/mathSolver';

type SolverMode = 'linear' | 'quadratic' | 'pythagoras';

export const MathStepSolver: React.FC = () => {
  const [mode, setMode] = useState<SolverMode>('linear');

  // Linear: a*x + b = c
  const [linA, setLinA] = useState('2');
  const [linB, setLinB] = useState('3');
  const [linC, setLinC] = useState('11');

  // Quadratic: a*x² + b*x + c = 0
  const [quadA, setQuadA] = useState('1');
  const [quadB, setQuadB] = useState('-5');
  const [quadC, setQuadC] = useState('6');

  // Pythagoras: a² + b² = c²
  const [pythFind, setPythFind] = useState<PythagorasTarget>('c');
  const [pythA, setPythA] = useState('3');
  const [pythB, setPythB] = useState('4');
  const [pythC, setPythC] = useState('5');

  const solution = useMemo(() => {
    if (mode === 'linear') {
      return solveLinearEquation(Number(linA), Number(linB), Number(linC));
    }
    if (mode === 'quadratic') {
      return solveQuadraticEquation(Number(quadA), Number(quadB), Number(quadC));
    }
    return solvePythagoras({
      find: pythFind,
      a: Number(pythA),
      b: Number(pythB),
      c: Number(pythC),
    });
  }, [mode, linA, linB, linC, quadA, quadB, quadC, pythFind, pythA, pythB, pythC]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-surface p-4 sm:p-6 dark:border-navy-soft dark:bg-navy space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-navy dark:text-white flex items-center gap-2">
            <Calculator className="h-5 w-5 text-teal dark:text-teal-light shrink-0" />
            <span>Step-by-step maths solver</span>
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-muted dark:text-[#9FB2C2]">
            Pick an equation type, enter your numbers, and check every step and the final verification.
          </p>
        </div>
      </div>

      {/* Mode tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Maths solver mode">
        {(
          [
            { id: 'linear', label: 'Linear (ax + b = c)' },
            { id: 'quadratic', label: 'Quadratic (ax² + bx + c = 0)' },
            { id: 'pythagoras', label: 'Pythagoras (a² + b² = c²)' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            onClick={() => setMode(tab.id)}
            className={`inline-flex min-h-[44px] items-center rounded-lg px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors ${
              mode === tab.id
                ? 'bg-saffron text-navy'
                : 'bg-canvas text-navy hover:bg-slate-200 dark:bg-navy-deep dark:text-[#F1F6F7] dark:hover:bg-navy-soft'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Inputs */}
      {mode === 'linear' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
            a (in ax + b = c)
            <input
              type="number"
              step="any"
              value={linA}
              onChange={(e) => setLinA(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
            />
          </label>
          <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
            b (constant on left)
            <input
              type="number"
              step="any"
              value={linB}
              onChange={(e) => setLinB(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
            />
          </label>
          <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
            c (value on right)
            <input
              type="number"
              step="any"
              value={linC}
              onChange={(e) => setLinC(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
            />
          </label>
        </div>
      )}

      {mode === 'quadratic' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
            a (coefficient of x²)
            <input
              type="number"
              step="any"
              value={quadA}
              onChange={(e) => setQuadA(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
            />
          </label>
          <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
            b (coefficient of x)
            <input
              type="number"
              step="any"
              value={quadB}
              onChange={(e) => setQuadB(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
            />
          </label>
          <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
            c (constant term)
            <input
              type="number"
              step="any"
              value={quadC}
              onChange={(e) => setQuadC(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
            />
          </label>
        </div>
      )}

      {mode === 'pythagoras' && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
            Find which side?
            <select
              value={pythFind}
              onChange={(e) => setPythFind(e.target.value as PythagorasTarget)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
            >
              <option value="c">Hypotenuse (c)</option>
              <option value="a">Side (a)</option>
              <option value="b">Side (b)</option>
            </select>
          </label>

          {pythFind !== 'a' && (
            <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
              Side a
              <input
                type="number"
                step="any"
                min="0"
                value={pythA}
                onChange={(e) => setPythA(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
              />
            </label>
          )}
          {pythFind !== 'b' && (
            <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
              Side b
              <input
                type="number"
                step="any"
                min="0"
                value={pythB}
                onChange={(e) => setPythB(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
              />
            </label>
          )}
          {pythFind !== 'c' && (
            <label className="block text-xs font-semibold text-navy dark:text-[#F1F6F7]">
              Hypotenuse c
              <input
                type="number"
                step="any"
                min="0"
                value={pythC}
                onChange={(e) => setPythC(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-canvas px-3 py-2.5 font-mono text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
              />
            </label>
          )}
        </div>
      )}

      {/* Output */}
      <div className="rounded-xl border border-teal/30 bg-canvas p-4 dark:border-navy-soft dark:bg-navy-deep space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-navy-soft pb-2.5">
          <div>
            <p className="text-xs font-medium text-muted dark:text-[#9FB2C2]">{solution.title}</p>
            <p className="font-mono text-base sm:text-lg font-bold text-navy dark:text-white">
              {solution.equation}
            </p>
          </div>
          <div className="rounded-lg bg-teal px-3 py-1.5 font-mono text-sm font-bold text-white tabular-nums">
            {solution.answer}
          </div>
        </div>

        {solution.error ? (
          <p className="flex items-start gap-2 text-xs sm:text-sm font-medium text-danger" role="alert">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{solution.error}</span>
          </p>
        ) : (
          <>
            <ol className="space-y-2 text-xs sm:text-sm text-navy dark:text-[#F1F6F7] list-decimal list-inside">
              {solution.steps.map((step, idx) => (
                <li key={`${idx}-${step}`} className="font-mono leading-relaxed break-words">
                  {step}
                </li>
              ))}
            </ol>
            <div
              className={`flex items-start gap-2 rounded-lg p-3 text-xs font-semibold ${
                solution.verified
                  ? 'bg-success/10 text-success border border-success/30'
                  : 'bg-danger/10 text-danger border border-danger/30'
              }`}
            >
              {solution.verified ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <span className="font-mono break-words">{solution.verification}</span>
            </div>
          </>
        )}
      </div>
    </section>
  );
};
