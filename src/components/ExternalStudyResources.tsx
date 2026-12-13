import React from 'react';
import { BookOpen, ExternalLink, FileText } from 'lucide-react';

const resources = [
  {
    title: 'Official STBB eBooks',
    detail: 'Sindhi, Urdu and English textbooks for Classes 9 and 10. Open the official Sindh Textbook Board library and choose your class and medium.',
    href: 'https://portal.stbb.edu.pk/ebooks/',
    label: 'Browse official textbooks',
    icon: BookOpen,
    tag: 'Official source',
  },
  {
    title: 'Hyderabad Board — Class 9',
    detail: 'Independent archive with papers listed across several years and subjects. The archive reports coverage from 2014–2023; individual subjects may have gaps.',
    href: 'https://www.beyondtaleem.com/resources/past-papers/class/9th-class/board/bise-hyderabad',
    label: 'Browse Class 9 papers',
    icon: FileText,
    tag: 'External archive',
  },
  {
    title: 'Hyderabad Board — Class 10',
    detail: 'Independent archive with papers listed across several years and subjects. The archive reports coverage from 2018–2023; individual subjects may have gaps.',
    href: 'https://www.beyondtaleem.com/resources/past-papers/class/10th-class/board/bise-hyderabad',
    label: 'Browse Class 10 papers',
    icon: FileText,
    tag: 'External archive',
  },
  {
    title: 'Older Hyderabad Board papers',
    detail: 'Some subject archives reach back to 2010. For example, the Class 9 English archive lists papers from 2010 onward, with missing years in between.',
    href: 'https://taleemmarkaz.com/past-papers/all/sindh-hyderabad-9-english/',
    label: 'Browse older papers',
    icon: FileText,
    tag: 'Subject-specific archive',
  },
];

export const ExternalStudyResources: React.FC<{ mode: 'papers' | 'books' }> = ({ mode }) => {
  const visible = mode === 'books' ? resources.slice(0, 1) : resources.slice(1);
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
      <div>
        <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
          {mode === 'books' ? 'Official Textbook eBooks' : 'Past Paper Archives — Class 9 & 10'}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-[#A8B7CA]">
          These resources open at their original publishers. EduBridge links to the source instead of re-hosting files without redistribution permission.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {visible.map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.title} className="rounded-xl border border-slate-200 p-4 dark:border-[#1E3554]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-bold text-sky-700 dark:text-[#28C7F7]">
                  <Icon className="h-4 w-4" /> {item.tag}
                </span>
              </div>
              <h4 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">{item.title}</h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A8B7CA]">{item.detail}</p>
              <a href={item.href} target="_blank" rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-3 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]">
                {item.label} <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </article>
          );
        })}
      </div>
      {mode === 'papers' && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300">
          Archive coverage is not complete for every subject/year. We have not verified a complete Class 9 and 10 collection for every year from 2010 to present.
        </p>
      )}
    </section>
  );
};
