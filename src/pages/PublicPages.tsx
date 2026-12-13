import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Send,
  Sparkles,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout';
import { CardSkeleton, EmptyState } from '../components/UiStates';
import { useEdu } from '../context/EduContext';
import type { ClassLevel } from '../types/edu';

export const PublicAboutPage: React.FC = () => {
  const { t } = useEdu();
  return (
    <PublicLayout>
      <div className="mx-auto max-w-[1000px] px-6 py-14 space-y-8">
        <div className="space-y-3">
          <p className="text-xs font-semibold text-sky-700 dark:text-[#28C7F7]">{t('tagline')}</p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-[#F8FAFC] [text-wrap:balance]">
            About EduBridge Pakistan
          </h1>
          <p className="text-base text-slate-600 dark:text-[#A8B7CA] leading-relaxed max-w-2xl">
            EduBridge Pakistan is a focused educational workspace built specifically for Sindh Textbook Board (STBB) Matriculation Class 9 and Class 10 students preparing for BISE Hyderabad and BSEK Karachi annual examinations.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              title: 'Aligned to Sindh Board',
              desc: 'Chapter outlines, MCQs, short and long Section B/C answers, and numericals follow BISE Hyderabad & BSEK Karachi paper patterns.',
            },
            {
              title: 'Transparent Sources',
              desc: 'Every paper carries an explicit verification status label so students can distinguish official model papers from archive or practice sets.',
            },
            {
              title: 'Bilingual & Offline Ready',
              desc: 'Switch between English and Urdu (RTL Nastaliq), study with local offline caching, and inspect clear light-canvas science diagrams.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2"
            >
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">{item.title}</h2>
              <p className="text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/app"
            className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-5 py-2.5 text-sm font-bold text-[#07111F] hover:bg-[#38BDF8] transition-colors"
          >
            <span>{t('openWorkspace')}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/contact"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-[#1E3554] px-5 py-2.5 text-sm font-semibold text-slate-800 dark:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#12243A]"
          >
            <span>{t('navContact')}</span>
          </Link>
        </div>
      </div>
    </PublicLayout>
  );
};

export const PublicClassesPage: React.FC = () => {
  const { classLevel: routeLevel } = useParams<{ classLevel?: string }>();
  const navigate = useNavigate();
  const { allSubjects, allChapters, allMcqs, allSolvedQa } = useEdu();
  const activeLevel: ClassLevel = routeLevel === '9' ? '9' : '10';

  const subjectsForClass = useMemo(
    () => allSubjects.filter((s) => s.classLevels.includes(activeLevel)),
    [allSubjects, activeLevel]
  );

  const chapters = useMemo(
    () => allChapters.filter((ch) => ch.classLevel === activeLevel),
    [allChapters, activeLevel]
  );

  return (
    <PublicLayout>
      <div className="mx-auto max-w-[1200px] px-6 py-14 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              Matric Class {activeLevel} Syllabus (Sindh Board)
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#A8B7CA]">
              Explore Class 9 and Class 10 subjects, chapters, practice tests, and board-style solved questions.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-[#0D1B2D]">
            {(['9', '10'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => navigate(`/classes/${lvl}`)}
                className={`rounded-md px-4 py-1.5 text-xs font-bold transition-colors ${
                  activeLevel === lvl
                    ? 'bg-[#28C7F7] text-[#07111F]'
                    : 'text-slate-700 dark:text-[#A8B7CA] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Class {lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {subjectsForClass.map((sub) => {
            const subChapters = chapters.filter((c) => c.subject === sub.id);
            const mcqCount = allMcqs.filter((m) => m.classLevel === activeLevel && m.subject === sub.id).length;
            const qaCount = allSolvedQa.filter((q) => q.classLevel === activeLevel && q.subject === sub.id).length;
            return (
              <div
                key={sub.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#A8B7CA]">
                    <span className="font-mono font-semibold text-sky-700 dark:text-[#28C7F7]">{sub.code}</span>
                    <span>{sub.nameUr}</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F8FAFC]">{sub.name}</h2>
                  <p className="text-xs text-slate-600 dark:text-[#A8B7CA] tabular-nums">
                    {subChapters.length} syllabus units · {mcqCount} practice MCQs · {qaCount} solved Q&As
                  </p>
                  <ul className="pt-2 space-y-1 text-xs text-slate-600 dark:text-[#A8B7CA]">
                    {subChapters.slice(0, 3).map((ch) => (
                      <li key={ch.id} className="truncate">
                        Ch {ch.number}: {ch.title}
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/app/subjects')}
                  className="inline-flex items-center justify-between rounded-lg border border-slate-200 dark:border-[#1E3554] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-[#F8FAFC] hover:border-[#28C7F7]"
                >
                  <span>Open Learning Path</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </PublicLayout>
  );
};

export const PublicSubjectsPage: React.FC = () => {
  const navigate = useNavigate();
  const { allSubjects, allChapters, allDiagrams } = useEdu();
  return (
    <PublicLayout>
      <div className="mx-auto max-w-[1200px] px-6 py-14 space-y-8">
        <div className="max-w-2xl space-y-2">
          <h1 className="font-display text-3xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
            Sindh Board Subjects & Interactive Modules
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#A8B7CA]">
            Structured chapter guides, interactive science diagrams, formulas, solved Q&As, and timed MCQ drills across Class 9 and Class 10.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {allSubjects.map((sub) => {
            const totalChapters = allChapters.filter((c) => c.subject === sub.id).length;
            const totalDiagrams = allDiagrams.filter((d) => d.subject === sub.id).length;
            return (
              <div
                key={sub.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-sky-700 dark:text-[#28C7F7]">{sub.code}</span>
                  <GraduationCap className="h-5 w-5 text-sky-700 dark:text-[#28C7F7]" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F8FAFC]">{sub.name}</h2>
                  <p className="text-sm text-slate-500 dark:text-[#A8B7CA]">{sub.nameUr}</p>
                </div>
                <p className="text-xs text-slate-600 dark:text-[#A8B7CA] tabular-nums">
                  {totalChapters} chapters · {totalDiagrams} interactive diagrams
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate('/app/subjects')}
                    className="flex-1 rounded-lg bg-[#28C7F7] px-3 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                  >
                    Open Chapters
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/app/tests')}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC]"
                  >
                    MCQs
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </PublicLayout>
  );
};

export const PublicPastPapersPage: React.FC = () => {
  const { allPapers, isLoadingPapers } = useEdu();
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'all' | ClassLevel>('all');
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allPapers.filter((p) => {
      if (classFilter !== 'all' && p.classLevel !== classFilter) return false;
      if (q && !`${p.title} ${p.board} ${p.year} ${p.subject}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allPapers, classFilter, search]);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-[1200px] px-6 py-14 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
              Sindh Board Past Papers & Model Papers
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-[#A8B7CA]">
              BISE Hyderabad, BSEK Karachi, and Sindh Textbook Board model & archive resources with clear verification labels.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/app/papers?upload=1')}
              className="rounded-lg border border-slate-300 dark:border-[#1E3554] px-4 py-2 text-xs font-semibold text-slate-800 dark:text-[#F8FAFC] hover:border-[#28C7F7] whitespace-nowrap"
            >
              Upload Past Paper PDF
            </button>
            <button
              type="button"
              onClick={() => navigate('/app/papers')}
              className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap"
            >
              Open Full Papers Library
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by subject, board, or year..."
            className="w-full sm:w-80 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm dark:border-[#1E3554] dark:bg-[#12243A] dark:text-[#F8FAFC]"
          />
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-[#0D1B2D]">
            {(['all', '9', '10'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setClassFilter(lvl)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  classFilter === lvl ? 'bg-[#28C7F7] text-[#07111F]' : 'text-slate-600 dark:text-[#A8B7CA]'
                }`}
              >
                {lvl === 'all' ? 'All Classes' : `Class ${lvl}`}
              </button>
            ))}
          </div>
        </div>

        {isLoadingPapers && filtered.length === 0 ? (
          <CardSkeleton count={4} columns="grid-cols-1 md:grid-cols-2" />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No matching past papers"
            description="Try clearing the search query or switching the class filter."
            actionLabel="Reset Filters"
            onAction={() => {
              setSearch('');
              setClassFilter('all');
            }}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.slice(0, 8).map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2.5"
              >
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                  {p.board} · Class {p.classLevel} · {p.year} · {p.examType}
                </p>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">{p.title}</h2>
                <p className="text-xs text-slate-600 dark:text-[#A8B7CA] line-clamp-2">{p.description}</p>
                <div className="pt-1 flex items-center justify-between">
                  <span className="text-xs font-medium text-sky-700 dark:text-[#28C7F7]">{p.subject.toUpperCase()}</span>
                  <button
                    type="button"
                    onClick={() => navigate('/app/papers')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-[#F8FAFC] hover:text-[#28C7F7]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Preview in Workspace</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PublicLayout>
  );
};

export const PublicAiInfoPage: React.FC = () => {
  const navigate = useNavigate();
  return (
    <PublicLayout>
      <div className="mx-auto max-w-[1000px] px-6 py-14 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-[#28C7F7]">
            <Sparkles className="h-4 w-4" />
            <span>Sindh Board AI Study Assistant</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
            Step-by-Step Matric Explanations in English & Urdu
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-[#A8B7CA] max-w-2xl leading-relaxed">
            Ask concept questions, get Section B & C board-exam style outlines, solve Physics/Chemistry/Mathematics numericals, or fall back seamlessly to the built-in offline study guide when disconnected.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {[
            { icon: BookOpen, title: 'Exam-Style Answers', desc: 'Short (3-mark) and long (6-mark) answers formatted with headings, definitions, and board tips.' },
            { icon: ClipboardCheck, title: 'Practice Quiz Helper', desc: 'Clarify why an MCQ option is right or wrong and convert weak topics into study tasks.' },
            { icon: CheckCircle2, title: 'Offline Fallback Built In', desc: 'When offline, the built-in Sindh Board curriculum index continues answering definitions and formulas.' },
          ].map((c) => {
            const Icon = c.icon;
            return (
              <div key={c.title} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2">
                <Icon className="h-5 w-5 text-sky-700 dark:text-[#28C7F7]" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">{c.title}</h2>
                <p className="text-xs text-slate-600 dark:text-[#A8B7CA] leading-relaxed">{c.desc}</p>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => navigate('/app/assistant')}
          className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-6 py-3 text-sm font-bold text-[#07111F] hover:bg-[#38BDF8]"
        >
          <span>Launch AI Study Assistant</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </PublicLayout>
  );
};

export const PublicContactPage: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    setError('');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus('error');
        setError(data.error || 'Could not submit message.');
        return;
      }
      setStatus('sent');
      setName('');
      setEmail('');
      setMessage('');
    } catch {
      setStatus('error');
      setError('Network error while submitting contact form.');
    }
  }

  return (
    <PublicLayout>
      <div className="mx-auto max-w-[760px] px-6 py-14 space-y-6">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
            Contact & Academic Feedback
          </h1>
          <p className="text-sm text-slate-600 dark:text-[#A8B7CA]">
            Report a syllabus typo, suggest a Sindh Board past paper archive, or share educator feedback.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium mb-1">Your Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Message</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>

          {status === 'error' && <p className="text-xs text-[#EF4444]">{error}</p>}
          {status === 'sent' && (
            <p className="text-xs text-[#22C55E] font-medium">Message recorded successfully. Thank you for contributing.</p>
          )}

          <button
            type="submit"
            disabled={status === 'sending'}
            className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-5 py-2.5 text-sm font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>{status === 'sending' ? 'Sending...' : 'Send Message'}</span>
          </button>
        </form>
      </div>
    </PublicLayout>
  );
};
