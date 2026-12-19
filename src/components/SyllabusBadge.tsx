import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { useEdu } from '../context/EduContext';
import {
  loadSyllabusOverrides,
  resolveSyllabusMeta,
  type SyllabusItemType,
} from '../utils/syllabusFreshness';

interface SyllabusBadgeProps {
  itemType: SyllabusItemType;
  itemId: string;
  title: string;
  board?: string;
  classLevel: string;
  subject: string;
  yearHint?: string | number | null;
  sourceHint?: string;
  contentStatus?: string;
  showDetails?: boolean;
}

export const SyllabusBadge: React.FC<SyllabusBadgeProps> = ({
  itemType,
  itemId,
  title,
  board,
  classLevel,
  subject,
  yearHint,
  sourceHint,
  contentStatus,
  showDetails = false,
}) => {
  const { t } = useEdu();
  const [overrides, setOverrides] = useState(() => loadSyllabusOverrides());

  useEffect(() => {
    const sync = () => setOverrides(loadSyllabusOverrides());
    window.addEventListener('edubridge:syllabus-freshness-changed', sync);
    return () => window.removeEventListener('edubridge:syllabus-freshness-changed', sync);
  }, []);

  const meta = resolveSyllabusMeta(
    { itemType, itemId, title, board, classLevel, subject, yearHint, sourceHint, contentStatus },
    overrides
  );

  const badgeStyles =
    meta.status === 'outdated'
      ? 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300'
      : meta.status === 'verified'
      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
      : 'border-slate-300/80 bg-slate-100 text-slate-600 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#A8B7CA]';

  const Icon =
    meta.status === 'outdated'
      ? AlertTriangle
      : meta.status === 'verified'
      ? CheckCircle2
      : Clock;

  const statusText =
    meta.status === 'outdated'
      ? t('syllabusOutdated')
      : meta.status === 'verified'
      ? t('syllabusVerified')
      : t('syllabusNeedsReview');

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${badgeStyles}`}>
        <Icon className="h-3 w-3 shrink-0" />
        <span>
          {meta.syllabusYear ? `${t('syllabusYearLabel')} ${meta.syllabusYear}` : t('syllabusYearUnset')} · {statusText}
        </span>
      </span>

      {showDetails && (
        <span className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
          {meta.lastVerifiedDate
            ? `${t('lastVerifiedLabel')}: ${meta.lastVerifiedDate}`
            : t('notYetVerified')}
          {' · '}
          {t('sourceLabelText')}: {meta.source}
        </span>
      )}
    </div>
  );
};
