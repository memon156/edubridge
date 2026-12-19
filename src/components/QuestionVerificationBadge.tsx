import React from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { useEdu } from '../context/EduContext';

/**
 * Returns true only when a question or solved answer carries a real,
 * non-empty sourceReference (e.g., a past paper year or textbook page).
 */
export function hasVerifiedSourceReference(sourceReference?: string | null): boolean {
  return typeof sourceReference === 'string' && sourceReference.trim().length > 0;
}

interface QuestionVerificationBadgeProps {
  sourceReference?: string | null;
  className?: string;
}

export const QuestionVerificationBadge: React.FC<QuestionVerificationBadgeProps> = ({
  sourceReference,
  className = '',
}) => {
  const { t } = useEdu();
  const verified = hasVerifiedSourceReference(sourceReference);

  if (verified) {
    return (
      <span
        title={sourceReference?.trim()}
        className={`inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 ${className}`}
      >
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        <span>{t('verifiedLabel')}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 ${className}`}
    >
      <Info className="h-3 w-3 shrink-0" />
      <span>{t('practiceNotBoardVerified')}</span>
    </span>
  );
};
