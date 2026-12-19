import React, { useState } from 'react';
import {
  ArrowRight,
  Atom,
  BookOpen,
  Calculator,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Languages,
  Send,
  Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout';
import { useEdu } from '../context/EduContext';
import { submitContactMessageToFirestore } from '../lib/firestoreStore';

const FAQS = [
  {
    q: 'Which boards and classes does EduBridge Pakistan support?',
    a: 'EduBridge Pakistan is built specifically for Matric Class 9 and Class 10 students following the Sindh Textbook Board (STBB) curriculum, including BISE Hyderabad and BSEK Karachi exam patterns.',
  },
  {
    q: 'Does EduBridge work when my internet connection is slow or offline?',
    a: 'Yes. Notes, study tasks, saved papers, formulas, scientific diagrams, and the built-in offline study tutor remain cached locally in your browser. When you sign in online, your progress syncs automatically.',
  },
  {
    q: 'How are official board papers distinguished from practice or sample resources?',
    a: 'Every paper in the library displays a transparent verification label (Official Model Paper, Independent Archive, or Practice Paper). Sample topic frequency charts in Paper Intelligence are also clearly marked as illustrative sample data.',
  },
  {
    q: 'Can I switch the interface between English and Urdu?',
    a: 'Yes. Toggle English / اردو at any time to switch navigation, workspace controls, and right-to-left (RTL) Nastaliq typography cleanly.',
  },
];

export const LandingPage: React.FC = () => {
  const { t, language, setLanguage, profile, quizHistory, tasks, savedPaperIds, allSubjects } = useEdu();
  const navigate = useNavigate();

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [contactError, setContactError] = useState('');

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault();
    setContactStatus('sending');
    setContactError('');
    try {
      await submitContactMessageToFirestore({
        name: contactName,
        email: contactEmail,
        message: contactMessage,
      });
      setContactStatus('sent');
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    } catch (err: unknown) {
      setContactStatus('error');
      setContactError(err instanceof Error ? err.message : 'Network error while submitting contact form.');
    }
  }

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section id="top" className="relative overflow-hidden border-b border-slate-200 dark:border-[#1E3554]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(40,199,247,0.14),transparent_50%),radial-gradient(circle_at_80%_75%,rgba(56,189,248,0.10),transparent_45%)]"
        />
        <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 py-12 sm:py-16 lg:py-24 grid gap-10 lg:gap-12 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-sky-700 dark:text-[#38BDF8]">
              <span>{t('tagline')}</span>
              <span aria-hidden="true">·</span>
              <span>Sindh Textbook Board (BISE Hyderabad & BSEK Karachi)</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
                className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 text-slate-700 dark:text-[#A8B7CA] hover:text-slate-900 dark:hover:text-[#F8FAFC] underline underline-offset-4"
              >
                <Languages className="h-3.5 w-3.5" />
                <span>{t('languageLabel')}</span>
              </button>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-[#F8FAFC] leading-[1.15] [text-wrap:balance]">
              Learn Smarter. Achieve More. — Sindh Board Class 9 & 10
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-[#A8B7CA] leading-relaxed max-w-xl">
              Prepare for Matric examinations with structured chapter notes, board-style solved Q&A, timed MCQ tests, light-paper scientific diagrams, past papers, formula calculators, and an AI study assistant.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/app')}
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#28C7F7] px-6 py-3 text-sm font-bold text-[#07111F] hover:bg-[#38BDF8] transition-colors"
              >
                <span>{t('startLearning')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/past-papers')}
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-[#F8FAFC] dark:hover:bg-[#0D1B2D] transition-colors"
              >
                <span>{t('exploreResources')}</span>
              </button>
            </div>
          </div>

          {/* Student Workspace Preview */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-[#1E3554] dark:bg-[#12243A]">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#1E3554] pb-3 mb-4">
                <div>
                  <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">Student Workspace Preview</p>
                  <p className="font-display text-sm font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {profile.name} · Class {profile.classLevel} ({profile.board})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/app')}
                  className="text-xs font-semibold text-sky-700 hover:underline dark:text-[#28C7F7]"
                >
                  {t('openWorkspace')}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 mb-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                  <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">{t('totalTests')}</p>
                  <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-[#F8FAFC] tabular-nums">
                    {quizHistory.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                  <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">{t('savedCount')}</p>
                  <p className="mt-1 font-mono text-xl font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                    {savedPaperIds.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                  <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">{t('completedTasks')}</p>
                  <p className="mt-1 font-mono text-xl font-bold text-[#22C55E] tabular-nums">
                    {tasks.filter((x) => x.completed).length}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {[
                  { title: 'Sindh Board Textbooks & Guides', route: '/app/textbooks', meta: 'Class 9 & 10 STBB Chapters & PDFs' },
                  { title: 'Practice Hub (MCQ, Short/Long & Mock Exam)', route: '/app/tests', meta: 'Timed Exam & Weak-Topic Planner' },
                  { title: 'Science Diagram Studio (SVG + PNG Export)', route: '/app/diagrams', meta: 'Biology, Physics, Chemistry & Math' },
                  { title: 'Gemini AI Study Assistant (9 Modes)', route: '/app/assistant', meta: 'English, اردو & Roman Urdu' },
                ].map((row) => (
                  <button
                    key={row.route}
                    type="button"
                    onClick={() => navigate(row.route)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-start hover:border-[#28C7F7] dark:border-[#1E3554] dark:bg-[#0D1B2D] transition-colors"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">{row.title}</p>
                      <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">{row.meta}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="features" className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12 sm:py-16">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F8FAFC]">
            01. Everything Required for Matric Exam Mastery
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-[#A8B7CA]">
            Every study tool is connected: quiz mistakes flow into your study planner, notes organize your chapter review, and calculators check your numerical steps.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: FileText,
              title: 'Past Paper Library & PDF Preview',
              desc: 'Filter Hyderabad & Karachi Board model papers, archives, and uploaded PDFs with transparent verification labels.',
              to: '/app/papers',
            },
            {
              icon: ClipboardCheck,
              title: 'Timed Practice Test Centre',
              desc: 'Practice Class 9 & 10 MCQs in 5, 10, 20, or 40 question sets with explanations and weak-topic planner routing.',
              to: '/app/tests',
            },
            {
              icon: BookOpen,
              title: 'Board-Style Solved Q&A',
              desc: 'Detailed short and long Section B/C answers with copy-to-clipboard, print mode, and chapter filtering.',
              to: '/app/qa',
            },
            {
              icon: Atom,
              title: 'Interactive Science Diagram Studio',
              desc: 'Inspect labeled Respiratory, Plant Cell, Neuron, Urinary, Optics, and Bohr diagrams on crisp light canvases with SVG/PNG export.',
              to: '/app/diagrams',
            },
            {
              icon: Calculator,
              title: 'Formula & Numerical Calculators',
              desc: "Verified interactive calculators for F=ma, Ohm's Law, Quadratic Formula, Pythagoras, Moles, and Bioenergetics.",
              to: '/app/formulas',
            },
            {
              icon: Sparkles,
              title: 'Gemini AI Tutor + Offline Fallback',
              desc: 'Server-side Gemini academic guidance grounded in Class 9–10 Sindh Board topics, backed by built-in offline search.',
              to: '/app/assistant',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <button
                key={feat.title}
                type="button"
                onClick={() => navigate(feat.to)}
                className="group text-start rounded-xl border border-slate-200 bg-white p-6 hover:border-[#28C7F7] dark:border-[#1E3554] dark:bg-[#12243A] transition-colors"
              >
                <Icon className="h-5 w-5 text-sky-700 dark:text-[#28C7F7] mb-3" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC] group-hover:text-sky-700 dark:group-hover:text-[#38BDF8] transition-colors">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">{feat.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Class 9-10 Subjects */}
      <section id="subjects" className="border-y border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#0D1B2D]">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12 sm:py-16">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F8FAFC]">
                02. Class 9 & Class 10 Curriculum Coverage
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-[#A8B7CA]">
                Structured chapter paths aligned to Sindh Textbook Board objectives.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/subjects')}
              className="text-sm font-semibold text-sky-700 hover:underline dark:text-[#28C7F7]"
            >
              Browse All Learning Paths →
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {allSubjects.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => navigate('/app/subjects')}
                className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-start hover:border-[#28C7F7] dark:border-[#1E3554] dark:bg-[#12243A] transition-colors"
              >
                <span className="font-mono text-xs font-semibold text-sky-700 dark:text-[#28C7F7]">
                  {sub.code} · C{sub.classLevels.join('&')}
                </span>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">{sub.name}</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-[#A8B7CA]">{sub.nameUr}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Student Learning Workflow */}
      <section id="workflow" className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12 sm:py-16">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F8FAFC] mb-8">
          03. Daily Student Study Workflow
        </h2>
        <div className="grid gap-6 md:grid-cols-4">
          {[
            { step: '01', title: 'Diagnose', desc: 'Take a 10-question chapter test to identify weak concepts immediately.' },
            { step: '02', title: 'Understand', desc: 'Review Solved Q&A, inspect SVG diagrams, or ask the AI Study Assistant.' },
            { step: '03', title: 'Plan', desc: 'Send missed topics to your Study Planner with due dates and priorities.' },
            { step: '04', title: 'Verify', desc: 'Retake timed 40-MCQ board simulations and check your formula calculations.' },
          ].map((w) => (
            <div key={w.step} className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
              <span className="font-mono text-xs font-semibold text-sky-700 dark:text-[#28C7F7]">Step {w.step}</span>
              <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">{w.title}</h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-[#A8B7CA]">{w.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#0D1B2D]">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12 sm:py-16">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F8FAFC] mb-8">
            04. Frequently Asked Questions
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {FAQS.map((item) => (
              <div key={item.q} className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">{item.q}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12 sm:py-16">
        <div className="grid gap-10 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F8FAFC]">
              Contact & Academic Feedback
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
              Have a Sindh Board past paper link to suggest, a syllabus correction to report, or feedback for teachers? Send a message directly to the EduBridge team.
            </p>
            <div className="pt-2 space-y-2 text-xs text-slate-600 dark:text-[#A8B7CA]">
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
                <span>Supports BISE Hyderabad, BSEK Karachi & Sindh Textbook Board</span>
              </p>
              <p className="flex items-center gap-2">
                <CalendarCheck className="h-4 w-4 text-sky-700 dark:text-[#28C7F7]" />
                <span>Bilingual English & Urdu (RTL) workspace</span>
              </p>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A8B7CA] mb-1">Your Name</label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#28C7F7] focus:outline-none dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                  placeholder="Student or Educator Name"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-[#A8B7CA] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#28C7F7] focus:outline-none dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                  placeholder="you@example.com"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-[#A8B7CA] mb-1">Message</label>
              <textarea
                required
                rows={3}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-[#28C7F7] focus:outline-none dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                placeholder="Share feedback or suggest verified Sindh Board papers..."
              />
            </div>
            {contactStatus === 'error' && <p className="text-xs text-[#EF4444]">{contactError}</p>}
            {contactStatus === 'sent' && (
              <p className="text-xs text-[#22C55E]">
                Message recorded successfully. Thank you for contributing to EduBridge Pakistan.
              </p>
            )}
            <button
              type="submit"
              disabled={contactStatus === 'sending'}
              className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-5 py-2.5 text-sm font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60 transition-colors"
            >
              <Send className="h-4 w-4" />
              <span>{contactStatus === 'sending' ? 'Sending...' : 'Send Message'}</span>
            </button>
          </form>
        </div>
      </section>
    </PublicLayout>
  );
};
