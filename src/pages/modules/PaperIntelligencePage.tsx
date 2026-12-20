import React, { useMemo, useState } from 'react';
import { AlertTriangle, BookCheck, FileSpreadsheet, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useEdu } from '../../context/EduContext';
import { PAPER_INTELLIGENCE_DATASETS } from '../../data/intelligence';
import { getSubjectTos } from '../../data/syllabusTos';
import type { ClassLevel, SubjectId } from '../../types/edu';

export const PaperIntelligencePage: React.FC = () => {
  const { t, allPapers, allChapters } = useEdu();
  const navigate = useNavigate();
  const [classLevel, setClassLevel] = useState<ClassLevel>('10');
  const [subject, setSubject] = useState<SubjectId>('biology');
  const [aiAdvice, setAiAdvice] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const tosBlueprint = useMemo(() => getSubjectTos(classLevel, subject), [classLevel, subject]);

  const chapterMap = useMemo(() => {
    const map = new Map<string, string>();
    allChapters.forEach((ch) => map.set(ch.id, `Ch ${ch.number}: ${ch.title}`));
    return map;
  }, [allChapters]);

  const dataset = useMemo(() => {
    return (
      PAPER_INTELLIGENCE_DATASETS.find((d) => d.classLevel === classLevel && d.subject === subject) ||
      PAPER_INTELLIGENCE_DATASETS.find((d) => d.subject === subject) ||
      PAPER_INTELLIGENCE_DATASETS[0]
    );
  }, [classLevel, subject]);

  const verifiedYearCounts = useMemo(() => {
    const matching = allPapers.filter((p) => p.subject === subject && p.classLevel === classLevel);
    const byYear = new Map<number, number>();
    matching.forEach((p) => byYear.set(p.year, (byYear.get(p.year) || 0) + 1));
    return Array.from(byYear.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([year, count]) => ({ year: String(year), count }));
  }, [allPapers, subject, classLevel]);

  async function generateStudyAdvice() {
    setAiLoading(true);
    try {
      const topTopics = dataset.topics.map((x) => `${x.topic} (${x.chapter})`).join('; ');
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `Based on these priority Sindh Board topics for Class ${classLevel} ${subject}: ${topTopics}, give a concise 7-day revision priority order.`,
          classLevel,
          subject,
          style: 'step-by-step',
        }),
      });
      const data = await res.json();
      setAiAdvice(
        data.text ||
          data.error ||
          'Prioritize High-priority topics first, review solved Section C long questions, then verify with a 20-MCQ timed quiz.'
      );
    } catch {
      setAiAdvice('Focus first on High-priority topics with Section C long questions and labeled diagrams.');
    }
    setAiLoading(false);
  }

  return (
    <div className="space-y-6">
      {/* Explicit Sample Data Disclaimer Banner */}
      <div className="rounded-2xl border border-amber-500/40 bg-amber-50/80 p-4 dark:bg-amber-950/30 flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <p className="font-bold">Illustrative Sample Dataset Notice</p>
          <p>{dataset.methodologyNote}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{t('intelligence')}</h2>
          <p className="text-xs text-slate-500">
            Explore chapter importance indicators, question-type mix, and revision priorities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            {(['9', '10'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setClassLevel(lvl)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  classLevel === lvl
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {lvl === '9' ? t('class9') : t('class10')}
              </button>
            ))}
          </div>

          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value as SubjectId)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="biology">{t('biology')}</option>
            <option value="physics">{t('physics')}</option>
            <option value="chemistry">{t('chemistry')}</option>
            <option value="mathematics">{t('mathematics')}</option>
            <option value="computer-science">{t('computer-science')}</option>
            <option value="english">{t('english')}</option>
            <option value="urdu">{t('urdu')}</option>
            <option value="sindhi">{t('sindhi')}</option>
            <option value="islamiat">{t('islamiat')}</option>
            <option value="pakistan-studies">{t('pakistan-studies')}</option>
          </select>

          <button
            type="button"
            onClick={() => navigate('/app/qa?important=1')}
            className="rounded-lg bg-[#28C7F7] px-3 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
          >
            Most Important Board Questions
          </button>
        </div>
      </div>

      {/* Estimated Table of Specifications (ToS) Section */}
      {tosBlueprint && (
        <div className="rounded-2xl border border-amber-500/35 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="inline-flex flex-wrap items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                <BookCheck className="h-3.5 w-3.5" />
                <span>Table of Specifications (ToS)</span>
                {tosBlueprint.isEstimated && (
                  <span className="rounded border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10px] normal-case tracking-normal">
                    {t('estimatedWeightageNotice')}
                  </span>
                )}
              </p>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5">
                Class {tosBlueprint.classLevel} {t(tosBlueprint.subject)} — {tosBlueprint.boardAuthority}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{tosBlueprint.verificationNote}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="rounded-lg bg-slate-100 dark:bg-slate-900 px-3 py-1.5 font-bold text-slate-900 dark:text-white">
                Theory: {tosBlueprint.theoryMarks}
              </span>
              {tosBlueprint.practicalMarks > 0 && (
                <span className="rounded-lg bg-slate-100 dark:bg-slate-900 px-3 py-1.5 font-bold text-slate-900 dark:text-white">
                  Practical: {tosBlueprint.practicalMarks}
                </span>
              )}
              <span className="rounded-lg bg-emerald-500/15 px-3 py-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                Total: {tosBlueprint.totalMarks} Marks
              </span>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-4 text-xs">
            {[tosBlueprint.sectionA, tosBlueprint.sectionB, tosBlueprint.sectionC].map((sec) => (
              <div key={sec.title} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">{sec.title}</p>
                <p className="font-mono font-bold text-sky-600 dark:text-[#28C7F7]">{sec.marks} Marks ({sec.pct}%)</p>
                <p className="text-slate-600 dark:text-slate-300">{sec.detail}</p>
              </div>
            ))}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                <FileSpreadsheet className="h-3.5 w-3.5 text-sky-500" />
                <span>SLO Cognitive Domains</span>
              </p>
              <div className="space-y-1 text-slate-600 dark:text-slate-300">
                <div className="flex justify-between"><span>Knowledge</span><span className="font-mono font-bold">{tosBlueprint.sloDomains.knowledgePct}%</span></div>
                <div className="flex justify-between"><span>Understanding</span><span className="font-mono font-bold">{tosBlueprint.sloDomains.understandingPct}%</span></div>
                <div className="flex justify-between"><span>Application</span><span className="font-mono font-bold">{tosBlueprint.sloDomains.applicationPct}%</span></div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pe-3 font-semibold text-start">Chapter / Unit</th>
                  <th className="py-2 px-3 font-semibold text-start">Est. Marks</th>
                  <th className="py-2 px-3 font-semibold text-start">Weightage</th>
                  <th className="py-2 px-3 font-semibold text-start">SLO Focus</th>
                  <th className="py-2 ps-3 font-semibold text-start">High-Yield Question Formats</th>
                </tr>
              </thead>
              <tbody>
                {tosBlueprint.chapterWeights.map((row) => (
                  <tr key={row.chapterId} className="border-b border-slate-100 dark:border-slate-800/60">
                    <td className="py-2.5 pe-3 font-semibold text-slate-900 dark:text-white">
                      {chapterMap.get(row.chapterId) || row.chapterId}
                      {row.boardNote && <span className="block text-[11px] font-normal text-slate-500">{row.boardNote}</span>}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-sky-600 dark:text-[#28C7F7]">{row.approxMarks}</td>
                    <td className="py-2.5 px-3 font-mono">{row.weightagePct}%</td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{row.sloFocus.join(', ')}</td>
                    <td className="py-2.5 ps-3 text-slate-600 dark:text-slate-300">{row.highYieldTypes.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-surface p-5 dark:border-navy-soft dark:bg-navy">
          <p className="text-xs font-bold text-teal dark:text-saffron mb-1">
            Demo data — illustrative only, not official STBB statistics
          </p>
          <h3 className="font-display text-sm font-bold mb-1">Sample Topic Emphasis Index</h3>
          <p className="text-xs text-muted dark:text-[#9FB2C2] mb-4">Relative syllabus priority score out of 100 (demo model)</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dataset.topics} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="topic" width={170} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="frequencyScore" fill="#0E7C86" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <h3 className="font-display text-sm font-bold">Indexed Library Papers by Year</h3>
          {verifiedYearCounts.length === 0 ? (
            <p className="text-xs text-slate-500">
              No uploaded papers for this exact Class/Subject filter yet. Upload papers in Past Papers to analyze real year distribution.
            </p>
          ) : (
            <div className="space-y-2">
              {verifiedYearCounts.map((row) => (
                <div key={row.year} className="flex items-center justify-between text-xs border-b border-slate-100 dark:border-slate-800 pb-1.5">
                  <span className="font-mono font-semibold">{row.year}</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400">{row.count} resource(s)</span>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={aiLoading}
            onClick={generateStudyAdvice}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{aiLoading ? 'Preparing Plan...' : 'AI Revision Priority Order'}</span>
          </button>
          {aiAdvice && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-50/60 p-3 text-xs whitespace-pre-line dark:bg-indigo-950/30">
              {aiAdvice}
            </div>
          )}
        </div>
      </div>

      {/* Priority Topic Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {dataset.topics.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">{item.chapter}</span>
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                {item.priority} Priority · Sample Score {item.frequencyScore}/100
              </span>
            </div>
            <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">{item.topic}</h4>
            <p className="text-xs text-slate-500">Question Types: {item.questionTypes.join(' · ')}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{item.revisionTip}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
