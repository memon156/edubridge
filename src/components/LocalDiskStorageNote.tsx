import React from 'react';
import { HardDrive } from 'lucide-react';
import { useEdu } from '../context/EduContext';
import { isLocalDiskPdfUrl } from '../utils/firebaseStoragePdf';

interface LocalDiskStorageNoteProps {
  url?: string;
  className?: string;
}

export const LocalDiskStorageNote: React.FC<LocalDiskStorageNoteProps> = ({ url, className = '' }) => {
  const { t } = useEdu();
  if (!isLocalDiskPdfUrl(url)) return null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 ${className}`}
    >
      <HardDrive className="h-3 w-3 shrink-0" />
      <span>{t('reuploadPermanent')}</span>
    </span>
  );
};
