import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useEdu } from '../context/EduContext';

export const SwUpdatePrompt: React.FC = () => {
  const { t } = useEdu();
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    const onSwUpdate = (evt: Event) => {
      const worker = (evt as CustomEvent<ServiceWorker>).detail;
      if (worker) setWaitingWorker(worker);
    };
    window.addEventListener('edubridge:sw-update', onSwUpdate);
    return () => window.removeEventListener('edubridge:sw-update', onSwUpdate);
  }, []);

  if (!waitingWorker) return null;

  const handleRefresh = () => {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    setWaitingWorker(null);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-4 inset-x-3 lg:inset-x-auto lg:end-4 z-50 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#28C7F7]/50 bg-[#0D1B2D] px-4 py-3 text-xs text-[#F8FAFC] shadow-2xl no-print"
    >
      <span className="font-semibold">{t('newVersionAvailable')}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex min-h-[44px] lg:min-h-[36px] items-center gap-1.5 rounded-lg bg-[#28C7F7] px-3.5 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{t('refreshNow')}</span>
        </button>
        <button
          type="button"
          onClick={() => setWaitingWorker(null)}
          aria-label={t('close')}
          className="inline-flex min-h-[44px] min-w-[44px] lg:min-h-[36px] lg:min-w-[36px] items-center justify-center rounded-lg border border-[#1E3554] text-[#A8B7CA] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
