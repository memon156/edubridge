import React from 'react';
import { BookOpen, Compass, Layers, Target } from 'lucide-react';
import { useEdu } from '../../context/EduContext';

export const AboutPage: React.FC = () => {
  const { t } = useEdu();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-[#F8FAFC]">{t('about')}</h2>
        <p className="text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed max-w-3xl">
          EduBridge Pakistan — Learn Smarter. Achieve More. An integrated academic preparation platform designed
          specifically for Matric Class 9 and Class 10 students across Sindh—supporting BISE Hyderabad, BSEK Karachi, and
          Sindh Textbook Board (STBB) curricula in both English and Urdu.
        </p>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2">
          <Target className="h-5 w-5 text-sky-600 dark:text-[#28C7F7]" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">The Educational Problem</h3>
          <p className="text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
            Matric students often juggle fragmented PDFs, unverified guess papers, static formula sheets, and
            expensive tuition guides with no unified way to diagnose weak topics or study cleanly offline.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2">
          <BookOpen className="h-5 w-5 text-[#22C55E]" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">Target Students &amp; Mission</h3>
          <p className="text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
            Built for Science and General Group Matric students in urban and rural Sindh who deserve transparent board
            resources, scientifically accurate diagrams, and accessible bilingual study tools.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2">
          <Layers className="h-5 w-5 text-sky-600 dark:text-[#38BDF8]" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">Complete Learning Solution</h3>
          <p className="text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
            Combines Past Paper Library, Timed MCQ Practice Tests, Solved Short/Long Q&amp;A, Interactive Science Diagram
            Studio, Formula Calculators, Notes Library, Study Planner, and Gemini AI + Offline Study Assistant in one
            connected workspace.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2">
          <Compass className="h-5 w-5 text-amber-400" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">Future Roadmap</h3>
          <p className="text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
            Expanding verified BISE Sukkur, Mirpurkhas, and Larkana board archives, teacher-curated chapter video notes,
            and full Urdu-medium textbook question banks.
          </p>
        </div>
      </div>
    </div>
  );
};
