import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Languages,
  Loader2,
  Save,
  Sparkles,
} from 'lucide-react';
import { useEdu } from '../../context/EduContext';
import seedData from '../../data/languagePracticeSeed.json';

type PracticeLang = 'en' | 'ur' | 'sd';
type PracticeCategory = 'all' | 'short' | 'long' | 'grammar' | 'essay';

interface LanguagePromptItem {
  id: string;
  language: PracticeLang;
  category: Exclude<PracticeCategory, 'all'>;
  classLevel: string;
  marks: number;
  title: string;
  prompt: string;
  hint: string;
}

const DRAFTS_KEY = 'edubridge_language_practice_drafts_v1';

function loadDrafts(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function countPracticeWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export const LanguagePracticePage: React.FC = () => {
  const { t, isOnline } = useEdu();
  const prompts = useMemo(() => (seedData.prompts as LanguagePromptItem[]) || [], []);

  const [activeLang, setActiveLang] = useState<PracticeLang>('en');
  const [category, setCategory] = useState<PracticeCategory>('all');
  const [drafts, setDrafts] = useState<Record<string, string>>(() => loadDrafts());
  const [showHint, setShowHint] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const [aiFeedback, setAiFeedback] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const filtered = useMemo(
    () =>
      prompts.filter(
        (p) => p.language === activeLang && (category === 'all' || p.category === category)
      ),
    [prompts, activeLang, category]
  );

  const [selectedId, setSelectedId] = useState<string>(filtered[0]?.id || prompts[0]?.id || '');
  const activePrompt = useMemo(
    () => filtered.find((p) => p.id === selectedId) || filtered[0] || null,
    [filtered, selectedId]
  );

  useEffect(() => {
    setAiFeedback('');
    setAiError('');
    setShowHint(false);
  }, [activePrompt?.id]);

  const isRtl = activeLang === 'ur' || activeLang === 'sd';
  const scriptFontClass =
    activeLang === 'ur' ? 'font-urdu leading-[2.15]' : activeLang === 'sd' ? 'font-sindhi leading-[1.9]' : '';
  const answerText = activePrompt ? drafts[activePrompt.id] || '' : '';
  const wordCount = countPracticeWords(answerText);

  function updateDraft(val: string) {
    if (!activePrompt) return;
    setDrafts((prev) => ({ ...prev, [activePrompt.id]: val }));
  }

  function handleSaveDraft() {
    try {
      window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
      setSavedNotice('Draft saved on this device.');
      window.setTimeout(() => setSavedNotice(''), 2200);
    } catch {
      setSavedNotice('Could not save draft — browser storage may be full.');
      window.setTimeout(() => setSavedNotice(''), 3000);
    }
  }

  async function handleRequestAiFeedback() {
    if (!activePrompt) return;
    if (answerText.trim().length < 5) {
      setAiError('Please write at least a short answer before requesting AI feedback.');
      return;
    }
    if (!isOnline) {
      setAiError(t('offlineAiNotice'));
      return;
    }
    setAiBusy(true);
    setAiError('');
    setAiFeedback('');
    try {
      const subjectMap: Record<PracticeLang, string> = {
        en: 'english',
        ur: 'urdu',
        sd: 'sindhi',
      };
      const res = await fetch('/api/ai/evaluate-written', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: activePrompt.prompt,
          studentAnswer: answerText,
          marks: activePrompt.marks,
          classLevel: activePrompt.classLevel,
          subject: subjectMap[activePrompt.language],
          subjectCategory: `language-${activePrompt.language}`,
          questionSubType: activePrompt.category,
          language: activePrompt.language,
          structured: false,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        feedback?: string;
        evaluation?: string;
        error?: string;
        aiUnconfigured?: boolean;
      };
      if (!res.ok) {
        if (res.status === 503 || res.status === 429 || data.aiUnconfigured) {
          setAiError(t('aiFeedbackBusyFallback'));
        } else {
          setAiError(data.error || t('aiFeedbackBusyFallback'));
        }
        return;
      }
      const text = data.feedback || data.evaluation || '';
      if (!text.trim()) {
        setAiError(t('aiFeedbackBusyFallback'));
        return;
      }
      setAiFeedback(text);
    } catch {
      setAiError(t('aiFeedbackBusyFallback'));
    } finally {
      setAiBusy(false);
    }
  }

  const categoryLabel = (cat: PracticeCategory) => {
    if (cat === 'short') return t('practiceCatShort');
    if (cat === 'long') return t('practiceCatLong');
    if (cat === 'grammar') return t('practiceCatGrammar');
    if (cat === 'essay') return t('practiceCatEssay');
    return t('allLabel');
  };

  return (
    <div className="space-y-5">
      {/* Header & Language Switcher */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Languages className="h-5 w-5 text-[#28C7F7]" />
              <span>{t('languagePracticeTitle')}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B7CA]">
              {t('languagePracticeSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'en', label: 'English (LTR)' },
                { id: 'ur', label: 'اردو (Nastaliq RTL)' },
                { id: 'sd', label: 'سنڌي (Sindhi RTL)' },
              ] as Array<{ id: PracticeLang; label: string }>
            ).map((langOpt) => (
              <button
                key={langOpt.id}
                type="button"
                onClick={() => setActiveLang(langOpt.id)}
                className={`min-h-[44px] sm:min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  activeLang === langOpt.id
                    ? 'border-[#28C7F7] bg-[#28C7F7] text-[#07111F]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#A8B7CA]'
                }`}
              >
                {langOpt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Honest Sample Placeholder Banner */}
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{seedData.disclaimer}</span>
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-2">
          {(['all', 'short', 'long', 'grammar', 'essay'] as PracticeCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[40px] sm:min-h-[34px] rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                category === cat
                  ? 'border-[#28C7F7] bg-sky-500/15 text-sky-700 dark:text-[#28C7F7]'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA]'
              }`}
            >
              {categoryLabel(cat)}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid gap-5 lg:grid-cols-12">
        <aside className="lg:col-span-4 space-y-2.5">
          {filtered.map((item) => {
            const selected = activePrompt?.id === item.id;
            const hasDraft = Boolean((drafts[item.id] || '').trim());
            return (
              <button
                key={item.id}
                type="button"
                dir={item.language === 'en' ? 'ltr' : 'rtl'}
                lang={item.language}
                onClick={() => setSelectedId(item.id)}
                className={`w-full text-start rounded-2xl border p-4 transition-colors space-y-1.5 ${
                  selected
                    ? 'border-[#28C7F7] bg-sky-500/10'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#1E3554] dark:bg-[#12243A] dark:hover:bg-[#0D1B2D]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7]">
                  <span>{categoryLabel(item.category)}</span>
                  <span className="font-mono tabular-nums">
                    {item.marks} marks {hasDraft ? '· Draft' : ''}
                  </span>
                </div>
                <p
                  className={`text-sm font-bold text-slate-900 dark:text-white ${
                    item.language === 'ur'
                      ? 'font-urdu leading-[2]'
                      : item.language === 'sd'
                      ? 'font-sindhi leading-[1.8]'
                      : ''
                  }`}
                >
                  {item.title}
                </p>
              </button>
            );
          })}
        </aside>

        <section className="lg:col-span-8">
          {activePrompt ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
              <div
                dir={isRtl ? 'rtl' : 'ltr'}
                lang={activeLang}
                className={`space-y-2 border-b border-slate-200 dark:border-[#1E3554] pb-4 ${scriptFontClass}`}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-700 dark:text-[#28C7F7] font-sans">
                  Class {activePrompt.classLevel} · {categoryLabel(activePrompt.category)} · {activePrompt.marks} marks · Sample Placeholder
                </p>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {activePrompt.title}
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-200">{activePrompt.prompt}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-[#1E3554] dark:hover:bg-[#0D1B2D]"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#28C7F7]" />
                  <span>{showHint ? 'Hide Outline Hint' : 'Show Outline Hint'}</span>
                </button>
                <span className="text-xs font-mono text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                  {wordCount} words
                </span>
              </div>

              {showHint && (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  lang={activeLang}
                  className={`rounded-xl border border-sky-500/25 bg-sky-500/10 p-3.5 text-xs text-sky-900 dark:text-sky-100 ${scriptFontClass}`}
                >
                  {activePrompt.hint}
                </div>
              )}

              <div>
                <label className="sr-only" htmlFor="language-practice-answer">
                  Your practice answer
                </label>
                <textarea
                  id="language-practice-answer"
                  dir={isRtl ? 'rtl' : 'ltr'}
                  lang={activeLang}
                  rows={8}
                  value={answerText}
                  onChange={(e) => updateDraft(e.target.value)}
                  placeholder={
                    activeLang === 'ur'
                      ? 'اپنا جواب یہاں اردو میں تحریر کریں...'
                      : activeLang === 'sd'
                      ? 'پنهنجو جواب هتي سنڌيءَ ۾ لکو...'
                      : 'Write your answer here...'
                  }
                  className={`w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-900 focus:border-[#28C7F7] focus:outline-none dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-white ${scriptFontClass}`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-[#1E3554] dark:hover:bg-[#0D1B2D]"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Draft</span>
                </button>
                <button
                  type="button"
                  disabled={aiBusy || !isOnline}
                  title={!isOnline ? t('offlineAiNotice') : undefined}
                  onClick={handleRequestAiFeedback}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
                >
                  {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  <span>{aiBusy ? 'Checking...' : t('getAiFeedback')}</span>
                </button>
                {savedNotice && (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {savedNotice}
                  </span>
                )}
              </div>

              {!isOnline && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                  {t('offlineAiNotice')}
                </div>
              )}

              {aiError && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
                >
                  {aiError}
                </div>
              )}

              {aiFeedback && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{t('aiSuggestionLabel')}</span>
                  </p>
                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    lang={activeLang}
                    className={`text-xs text-slate-800 dark:text-slate-100 whitespace-pre-line ${scriptFontClass}`}
                  >
                    {aiFeedback}
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
};
