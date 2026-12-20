import React, { useMemo, useState } from 'react';
import { Bookmark, Check, Copy, Printer, Search, Sparkles } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { AnswerChecker } from '../../components/AnswerChecker';
import { QuestionVerificationBadge } from '../../components/QuestionVerificationBadge';
import { useEdu } from '../../context/EduContext';
import type { ClassLevel, SubjectId } from '../../types/edu';

export const SolvedQaPage: React.FC = () => {
  const {
    t,
    allSubjects,
    allChapters,
    allMcqs,
    allSolvedQa,
    bookmarkedQuestionIds,
    toggleBookmarkQuestion,
    language,
  } = useEdu();
  const [searchParams] = useSearchParams();
  const [classFilter, setClassFilter] = useState<'all' | ClassLevel>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');
  const [chapterFilter, setChapterFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'important' | 'short' | 'long' | 'mcq' | 'bookmarked'>(
    searchParams.get('important') === '1' ? 'important' : 'all'
  );
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [aiExplanations, setAiExplanations] = useState<Record<string, string>>({});
  const [aiLoadingId, setAiLoadingId] = useState<string | null>(null);

  const availableSubjects = useMemo(() => {
    if (classFilter === 'all') return allSubjects;
    return allSubjects.filter((s) => s.classLevels.includes(classFilter));
  }, [allSubjects, classFilter]);

  const chapters = useMemo(
    () =>
      allChapters.filter(
        (c) =>
          (classFilter === 'all' || c.classLevel === classFilter) &&
          (subjectFilter === 'all' || c.subject === subjectFilter)
      ),
    [allChapters, classFilter, subjectFilter]
  );

  const boardImportantCount = useMemo(
    () => allSolvedQa.filter((q) => q.isBoardImportant).length + allMcqs.filter((m) => m.isBoardImportant).length,
    [allSolvedQa, allMcqs]
  );

  const combinedItems = useMemo(() => {
    const solvedMcqs = allMcqs.map((m) => ({
      id: `solved-${m.id}`,
      classLevel: m.classLevel,
      subject: m.subject,
      chapterId: m.chapterId,
      chapterTitle: m.chapterTitle,
      type: 'mcq' as const,
      marks: 1,
      question: m.question,
      answer: `Correct Option: ${m.options[m.correctIndex]}\n\nExplanation: ${m.explanation}`,
      keyPoints: m.options,
      boardStyleTip: `Topic: ${m.topic}`,
      isBoardImportant: m.isBoardImportant,
      sourceReference: m.sourceReference,
    }));

    const all = [...allSolvedQa, ...solvedMcqs];
    const q = search.trim().toLowerCase();

    return all.filter((item) => {
      if (classFilter !== 'all' && item.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
      if (chapterFilter !== 'all' && item.chapterId !== chapterFilter) return false;
      if (typeFilter === 'important' && !item.isBoardImportant) return false;
      if (typeFilter === 'bookmarked' && !bookmarkedQuestionIds.includes(item.id)) return false;
      if (typeFilter !== 'all' && typeFilter !== 'bookmarked' && typeFilter !== 'important' && item.type !== typeFilter)
        return false;
      if (q && !item.question.toLowerCase().includes(q) && !item.answer.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allMcqs, allSolvedQa, classFilter, subjectFilter, chapterFilter, typeFilter, search, bookmarkedQuestionIds]);

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  }

  async function handleAiExplain(item: (typeof combinedItems)[number]) {
    setAiLoadingId(item.id);
    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `Provide a clear Sindh Board exam-focused breakdown and memory tip for this question:\n${item.question}\n\nStandard Answer:\n${item.answer}`,
          classLevel: item.classLevel,
          subject: item.subject,
          style: 'step-by-step',
          language,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setAiExplanations((prev) => ({
        ...prev,
        [item.id]:
          res.ok && data.text
            ? data.text
            : 'The online AI explanation is not available right now. Use the model answer and key-point checker above to practice offline.',
      }));
    } catch {
      setAiExplanations((prev) => ({
        ...prev,
        [item.id]:
          'Could not reach the online AI tutor right now. You can still review the model answer and check your own answer offline above.',
      }));
    }
    setAiLoadingId(null);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{t('solvedQa')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Board-formatted short questions, detailed Section C long answers, and solved MCQs across Class 9 & 10.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            <span>{t('printFriendly')}</span>
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search solved questions..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => {
              const lvl = e.target.value as 'all' | ClassLevel;
              setClassFilter(lvl);
              setChapterFilter('all');
              if (lvl !== 'all' && subjectFilter !== 'all') {
                const valid = allSubjects.some((s) => s.id === subjectFilter && s.classLevels.includes(lvl));
                if (!valid) setSubjectFilter('all');
              }
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">{t('allClasses')}</option>
            <option value="9">{t('class9')}</option>
            <option value="10">{t('class10')}</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value as 'all' | SubjectId);
              setChapterFilter('all');
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">{t('allSubjects')}</option>
            {availableSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">All Chapters</option>
            {chapters.map((c) => (
              <option key={c.id} value={c.id}>
                Ch {c.number}: {c.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All Types' },
              { id: 'important', label: `Most Important (Board Exams) (${boardImportantCount})` },
              { id: 'short', label: 'Short Questions (Section B)' },
              { id: 'long', label: 'Long Questions (Section C)' },
              { id: 'mcq', label: 'Solved MCQs (Section A)' },
              { id: 'bookmarked', label: `Bookmarked (${bookmarkedQuestionIds.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                typeFilter === tab.id
                  ? 'bg-[#28C7F7] text-[#07111F] font-bold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#0D1B2D] dark:text-[#A8B7CA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {combinedItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-[#1E3554] dark:bg-[#12243A]">
            {t('noResults')}
          </div>
        ) : (
          combinedItems.map((item) => {
            const isBookmarked = bookmarkedQuestionIds.includes(item.id);
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Class {item.classLevel} · {item.subject.toUpperCase()} · {item.chapterTitle} ·{' '}
                      {item.type.toUpperCase()} ({item.marks} {item.marks === 1 ? 'Mark' : 'Marks'})
                      {item.isBoardImportant && (
                        <span className="ms-2 font-bold text-amber-600 dark:text-amber-400">· Board Important</span>
                      )}
                    </p>
                    <div className="mt-1.5">
                      <QuestionVerificationBadge sourceReference={item.sourceReference} />
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                      {item.question}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 no-print">
                    <button
                      type="button"
                      onClick={() => toggleBookmarkQuestion(item.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${
                        isBookmarked
                          ? 'border-blue-500/40 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                          : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      <span>{isBookmarked ? 'Saved' : 'Bookmark'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(item.id, `${item.question}\n\n${item.answer}`)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedId === item.id ? t('copied') : t('copyAnswer')}</span>
                    </button>
                  </div>
                </div>

                <div className="whitespace-pre-line text-sm text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-900/60 rounded-xl p-4 border border-slate-100 dark:border-slate-800">
                  {item.answer}
                </div>

                {item.boardStyleTip && (
                  <p className="text-xs text-teal dark:text-teal-light font-medium">
                    Board Tip: {item.boardStyleTip}
                  </p>
                )}

                {item.type !== 'mcq' && item.keyPoints && item.keyPoints.length > 0 && (
                  <AnswerChecker questionId={item.id} keyPoints={item.keyPoints} />
                )}

                <div className="no-print">
                  <button
                    type="button"
                    disabled={aiLoadingId === item.id}
                    onClick={() => handleAiExplain(item)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{aiLoadingId === item.id ? 'Generating AI Breakdown...' : 'AI Deeper Explanation'}</span>
                  </button>
                  {aiExplanations[item.id] && (
                    <div className="mt-2 rounded-xl border border-indigo-500/30 bg-indigo-50/50 p-3.5 text-xs text-slate-700 dark:bg-indigo-950/30 dark:text-slate-200 whitespace-pre-line">
                      {aiExplanations[item.id]}
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
