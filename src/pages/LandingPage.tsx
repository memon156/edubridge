import React, { useState } from 'react';
import {
  ArrowRight,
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

const STUDENT_PROBLEM_TILES = [
  {
    icon: BookOpen,
    problem: "Can't find textbooks",
    help: 'Open Class 9 and Class 10 textbook chapters and saved PDFs in one place.',
    action: 'Open textbooks',
    to: '/app/textbooks',
  },
  {
    icon: Sparkles,
    problem: "Don't understand a topic",
    help: 'Ask questions in simple English, Urdu, or Roman Urdu. Works offline too.',
    action: 'Ask the tutor',
    to: '/app/assistant',
  },
  {
    icon: Calculator,
    problem: 'Stuck in maths',
    help: 'Solve linear equations, quadratic equations, and Pythagoras step by step.',
    action: 'Open maths solver',
    to: '/app/formulas',
  },
  {
    icon: ClipboardCheck,
    problem: 'Need exam practice',
    help: 'Take timed MCQs and practice exams, then check which topics need work.',
    action: 'Start practice',
    to: '/app/tests',
  },
  {
    icon: FileText,
    problem: 'Need past papers',
    help: 'Browse papers by class, subject, and board with clear source labels.',
    action: 'Browse papers',
    to: '/app/papers',
  },
  {
    icon: CalendarCheck,
    problem: "Don't know what to study",
    help: 'Enter your exam date and daily hours to split time across your subjects.',
    action: 'Open planner',
    to: '/app/planner',
  },
];

const FAQS = [
  {
    q: 'Is EduBridge free for Sindh Board students?',
    a: 'Yes. It is free and has no ads. It is built for Class 9 and Class 10 students preparing for BISE Hyderabad and BSEK Karachi exams.',
  },
  {
    q: 'Does it work on slow internet or offline?',
    a: 'Yes. Notes, tasks, saved PDFs, the maths solver, and offline syllabus lookup work inside your browser. Turn on Lite mode in the top bar to hide diagrams and heavy images.',
  },
  {
    q: 'Are practice questions official past papers?',
    a: 'No, unless a real source reference is shown. Every practice question and sample chart is clearly labelled so you always know what is demo or practice content.',
  },
  {
    q: 'Can I switch between English and Urdu?',
    a: 'Yes. Tap English / اردو anytime to switch labels and right-to-left reading layout.',
  },
];

export const LandingPage: React.FC = () => {
  const { t, language, setLanguage, allSubjects } = useEdu();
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
    } catch {
      setContactStatus('error');
      setContactError('Could not send your message right now. Please try again later.');
    }
  }

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="bg-navy text-white border-b border-navy-soft dark:bg-navy-deep">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-12 sm:py-16 lg:py-20">
          <div className="max-w-3xl space-y-5">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-white/80">
              <span>Sindh Board · Class 9 &amp; 10</span>
              <span aria-hidden="true">·</span>
              <span>BISE Hyderabad &amp; BSEK Karachi</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
                className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 text-saffron hover:underline underline-offset-4"
              >
                <Languages className="h-3.5 w-3.5" />
                <span>{t('languageLabel')}</span>
              </button>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
              Study for your board exam. Free. No ads.
            </h1>

            <p className="text-base sm:text-lg text-white/85 leading-relaxed max-w-2xl">
              Find textbooks, practice MCQs, solve maths step by step, check your written answers, and plan your revision — even on a slow phone connection.
            </p>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/app')}
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-saffron px-6 py-3 text-sm font-bold text-navy hover:bg-saffron-hover transition-colors"
              >
                <span>Start studying</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/past-papers')}
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-white/30 bg-transparent px-6 py-3 text-sm font-semibold text-white hover:bg-navy-soft transition-colors"
              >
                <span>Browse past papers</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Six student-problem tiles */}
      <section id="problems" className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 sm:py-14">
        <div className="max-w-2xl mb-6 sm:mb-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy dark:text-[#F1F6F7]">
            What do you need help with today?
          </h2>
          <p className="mt-2 text-sm sm:text-base text-muted dark:text-[#9FB2C2]">
            Tap a problem below to jump straight to the right tool.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STUDENT_PROBLEM_TILES.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.problem}
                type="button"
                onClick={() => navigate(tile.to)}
                className="group flex flex-col justify-between text-start min-h-[156px] rounded-xl border border-slate-200 bg-surface p-5 shadow-xs hover:border-teal dark:border-navy-soft dark:bg-navy dark:hover:border-teal-light transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal/10 text-teal dark:bg-teal-light/15 dark:text-teal-light">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-navy dark:text-white group-hover:text-teal dark:group-hover:text-teal-light transition-colors">
                    {tile.problem}
                  </h3>
                  <p className="text-sm text-muted dark:text-[#9FB2C2] leading-relaxed">
                    {tile.help}
                  </p>
                </div>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-teal dark:text-saffron">
                  <span>{tile.action}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-6 rounded-xl border border-slate-200 bg-surface px-4 py-3 text-xs text-muted dark:border-navy-soft dark:bg-navy dark:text-[#9FB2C2]">
          <strong className="text-navy dark:text-white">Demo data notice:</strong> Practice questions, sample charts, and estimated mark splits are included for study and demonstration. They are not official Sindh Textbook Board publications unless a real source reference is listed.
        </p>
      </section>

      {/* Subjects */}
      <section id="subjects" className="border-y border-slate-200 bg-surface dark:border-navy-soft dark:bg-navy-deep">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 sm:py-14">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy dark:text-[#F1F6F7]">
                Subjects for Class 9 &amp; 10
              </h2>
              <p className="mt-1.5 text-sm text-muted dark:text-[#9FB2C2]">
                Choose your subject to open chapters, notes, and practice tests.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/subjects')}
              className="inline-flex min-h-[44px] items-center text-sm font-bold text-teal hover:underline dark:text-teal-light"
            >
              See all subjects →
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {allSubjects.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => navigate('/app/subjects')}
                className="min-h-[88px] rounded-xl border border-slate-200 bg-canvas p-4 text-start hover:border-teal dark:border-navy-soft dark:bg-navy dark:hover:border-teal-light transition-colors"
              >
                <span className="font-mono text-xs font-semibold text-teal dark:text-teal-light">
                  {sub.code} · C{sub.classLevels.join('&')}
                </span>
                <h3 className="mt-1.5 font-display text-base font-bold text-navy dark:text-white">{sub.name}</h3>
                <p className="mt-0.5 text-xs text-muted dark:text-[#9FB2C2]">{sub.nameUr}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 sm:py-14">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy dark:text-[#F1F6F7] mb-6">
          Common questions
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {FAQS.map((item) => (
            <div key={item.q} className="rounded-xl border border-slate-200 bg-surface p-5 dark:border-navy-soft dark:bg-navy">
              <h3 className="font-display text-base font-bold text-navy dark:text-white">{item.q}</h3>
              <p className="mt-2 text-sm text-muted dark:text-[#9FB2C2] leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="border-t border-slate-200 bg-surface dark:border-navy-soft dark:bg-navy-deep">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 sm:py-14 grid gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-navy dark:text-[#F1F6F7]">
              Send feedback
            </h2>
            <p className="text-sm text-muted dark:text-[#9FB2C2] leading-relaxed">
              Spotted a mistake or want to suggest a real past paper link? Write to the team below.
            </p>
            <div className="pt-1 space-y-2 text-xs text-muted dark:text-[#9FB2C2]">
              <p className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                <span>BISE Hyderabad &amp; BSEK Karachi Class 9 &amp; 10</span>
              </p>
              <p className="flex items-center gap-2">
                <Languages className="h-4 w-4 text-teal dark:text-teal-light shrink-0" />
                <span>English &amp; Urdu (RTL) support</span>
              </p>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="lg:col-span-7 rounded-xl border border-slate-200 bg-canvas p-5 sm:p-6 dark:border-navy-soft dark:bg-navy space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold text-navy dark:text-[#F1F6F7] mb-1">
                  Your name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-surface px-3 py-2.5 text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
                  placeholder="Student or teacher name"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-semibold text-navy dark:text-[#F1F6F7] mb-1">
                  Email address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-surface px-3 py-2.5 text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
                  placeholder="you@example.com"
                />
              </div>
            </div>
            <div>
              <label htmlFor="contact-message" className="block text-xs font-semibold text-navy dark:text-[#F1F6F7] mb-1">
                Message
              </label>
              <textarea
                id="contact-message"
                required
                rows={3}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-surface px-3 py-2.5 text-sm text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white"
                placeholder="Share a correction or suggestion..."
              />
            </div>
            {contactStatus === 'error' && (
              <p className="text-xs font-medium text-danger" role="alert">
                {contactError}
              </p>
            )}
            {contactStatus === 'sent' && (
              <p className="text-xs font-medium text-success" role="status">
                Thank you. Your message has been saved.
              </p>
            )}
            <button
              type="submit"
              disabled={contactStatus === 'sending'}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-teal px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-hover disabled:opacity-60 transition-colors"
            >
              <Send className="h-4 w-4" />
              <span>{contactStatus === 'sending' ? 'Sending...' : 'Send message'}</span>
            </button>
          </form>
        </div>
      </section>
    </PublicLayout>
  );
};
