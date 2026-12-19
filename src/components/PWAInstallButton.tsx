import React, { useState } from 'react';
import { Download, Share2, Smartphone, X } from 'lucide-react';
import { useEdu } from '../context/EduContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'sidebar' | 'card';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { t } = useEdu();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className={`flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 ${className}`}>
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>{t('pwaInstalled')}</span>
        </div>
      );
    }
    return null;
  }

  const canPrompt = isInstallable || isIOS;
  if (!canPrompt && variant !== 'card') {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const label = isIOS && !isInstallable ? t('installOnIos') : t('installApp');

  return (
    <>
      {variant === 'card' ? (
        <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Smartphone className="h-4 w-4 shrink-0 text-sky-600 dark:text-[#28C7F7]" />
              <span>{t('installApp')}</span>
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#A8B7CA]">
              {canPrompt ? t('pwaReady') : t('pwaHint')}
            </p>
          </div>
          {canPrompt && (
            <button
              type="button"
              onClick={handleClick}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] transition-colors whitespace-nowrap shrink-0"
            >
              {isIOS && !isInstallable ? <Share2 className="h-4 w-4" /> : <Download className="h-4 w-4" />}
              <span>{label}</span>
            </button>
          )}
        </div>
      ) : variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#28C7F7]/40 bg-[#28C7F7]/10 px-3 py-2 text-xs font-semibold text-[#28C7F7] hover:bg-[#28C7F7]/20 transition-colors whitespace-nowrap ${className}`}
        >
          {isIOS && !isInstallable ? <Share2 className="h-4 w-4 shrink-0" /> : <Download className="h-4 w-4 shrink-0" />}
          <span>{label}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#12243A] transition-colors whitespace-nowrap ${className}`}
        >
          {isIOS && !isInstallable ? (
            <Share2 className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-[#28C7F7]" />
          ) : (
            <Download className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-[#28C7F7]" />
          )}
          <span>{label}</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 id="ios-install-title" className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t('iosInstallTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={t('close')}
                className="inline-flex min-h-[44px] min-w-[44px] -mt-2 -me-2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="space-y-2 text-sm text-slate-700 dark:text-[#A8B7CA] list-decimal list-inside leading-relaxed">
              <li>{t('iosInstallStep1')}</li>
              <li>{t('iosInstallStep2')}</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#28C7F7] px-4 py-2 text-sm font-bold text-[#07111F] hover:bg-[#38BDF8]"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
