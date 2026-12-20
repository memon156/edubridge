import React, { useMemo, useState } from 'react';
import { Calculator, RotateCcw, Search } from 'lucide-react';
import { MathStepSolver } from '../../components/MathStepSolver';
import { useEdu } from '../../context/EduContext';
import { SUBJECT_META } from '../../data/curriculum';
import { evaluateFormula, FORMULAS } from '../../data/formulas';
import type { ClassLevel, FormulaDefinition, SubjectId } from '../../types/edu';

const FormulaCalculatorCard: React.FC<{ formula: FormulaDefinition }> = ({ formula }) => {
  const { t } = useEdu();
  const initialValues = useMemo(() => {
    const rec: Record<string, number> = {};
    formula.variables.forEach((v) => {
      rec[v.symbol] = v.defaultValue;
    });
    return rec;
  }, [formula]);

  const [values, setValues] = useState<Record<string, number>>(initialValues);
  const result = useMemo(() => evaluateFormula(formula.calculatorType, values), [formula.calculatorType, values]);

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Class {formula.classLevel} · {formula.subject.toUpperCase()} · {formula.chapter}
          </p>
          <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">{formula.name}</h3>
        </div>
        <button
          type="button"
          onClick={() => setValues(initialValues)}
          className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800"
          title={t('clear')}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="rounded-xl bg-[#07111F] border border-[#1E3554] px-4 py-3 text-center font-mono text-base font-bold text-[#28C7F7]">
        {formula.equation}
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{formula.plainDescription}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        {formula.variables.map((v) => (
          <div key={v.symbol}>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              {v.name} ({v.symbol}){v.unit ? ` [${v.unit}]` : ''}
            </label>
            <input
              type="number"
              step={v.step ?? 'any'}
              min={v.min}
              value={values[v.symbol] ?? 0}
              onChange={(e) => setValues((prev) => ({ ...prev, [v.symbol]: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[#28C7F7]/30 bg-sky-50/70 p-3.5 dark:bg-[#0D1B2D] space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-sky-800 dark:text-[#28C7F7] flex items-center gap-1.5">
            <Calculator className="h-3.5 w-3.5" />
            {result.primaryLabel}
          </span>
          <span className="font-mono text-sm font-bold text-slate-900 dark:text-[#F8FAFC] tabular-nums">
            {result.primaryValue}
          </span>
        </div>
        {result.breakdown.map((line) => (
          <p key={line} className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
            {line}
          </p>
        ))}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2.5">
        <strong>Worked Example:</strong> {formula.workedExample}
      </p>
    </article>
  );
};

export const FormulasPage: React.FC = () => {
  const { t } = useEdu();
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'all' | ClassLevel>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FORMULAS.filter((f) => {
      if (classFilter !== 'all' && f.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && f.subject !== subjectFilter) return false;
      if (q && !`${f.name} ${f.equation} ${f.plainDescription} ${f.chapter}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [search, classFilter, subjectFilter]);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{t('formulas')}</h2>
            <p className="text-xs text-slate-500">
              Interactive Sindh Board Class 9 &amp; 10 formulas with SI units, worked examples, and real-time step-by-step calculators.
            </p>
          </div>
          <a
            href="#maths-solver"
            className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-lg bg-saffron px-3.5 py-2 text-xs font-bold text-navy hover:bg-saffron-hover whitespace-nowrap shrink-0"
          >
            <Calculator className="h-4 w-4 shrink-0" />
            <span>Step-by-step solver</span>
          </a>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search formula, symbol, or topic..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as 'all' | ClassLevel)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">{t('allClasses')}</option>
            <option value="9">{t('class9')}</option>
            <option value="10">{t('class10')}</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'all' | SubjectId)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">{t('allSubjects')}</option>
            {SUBJECT_META.filter((s) => s.id !== 'english').map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {filtered.map((f) => (
          <FormulaCalculatorCard key={f.id} formula={f} />
        ))}
      </div>

      <div id="maths-solver" className="scroll-mt-24">
        <MathStepSolver />
      </div>
    </div>
  );
};
