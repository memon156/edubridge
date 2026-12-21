import React, { useEffect, useState } from 'react';
import { CloudOff, ExternalLink, Play, X } from 'lucide-react';
import { useEdu } from '../context/EduContext';
import { parseYouTubeLecture } from '../utils/youtube';

interface YouTubeLecturePlayerProps {
  url: string;
  title: string;
  description?: string;
}

/**
 * Click-to-load YouTube lecture player using youtube-nocookie.com.
 * Respects Lite mode (hides thumbnail image) and offline mode (prevents broken iframe requests).
 */
export const YouTubeLecturePlayer: React.FC<YouTubeLecturePlayerProps> = ({
  url,
  title,
  description,
}) => {
  const { isOnline, liteMode } = useEdu();
  const [loaded, setLoaded] = useState(false);

  const parsed = parseYouTubeLecture(url);

  useEffect(() => {
    setLoaded(false);
  }, [url]);

  if (!parsed) return null;

  return (
    <div className="space-y-2.5">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-navy-soft bg-navy-deep">
        {loaded && isOnline ? (
          <>
            <iframe
              src={parsed.embedUrl}
              title={title}
              className="h-full w-full"
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            />
            <button
              type="button"
              onClick={() => setLoaded(false)}
              aria-label="Hide video player"
              className="absolute top-2 end-2 inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg bg-navy/90 text-white hover:bg-navy border border-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        ) : (
          <div className="relative flex h-full w-full flex-col items-center justify-center p-4 text-center text-white">
            {!liteMode && isOnline && (
              <img
                src={parsed.thumbnailUrl}
                alt=""
                aria-hidden="true"
                data-heavy-media="true"
                loading="lazy"
                className="heavy-image absolute inset-0 h-full w-full object-cover opacity-45"
              />
            )}
            <div className="relative z-10 flex max-w-md flex-col items-center gap-3 rounded-xl bg-navy/85 px-4 py-4 backdrop-blur-[1px]">
              {!isOnline ? (
                <>
                  <CloudOff className="h-7 w-7 text-saffron" />
                  <p className="text-xs font-semibold text-white">
                    You are offline. Connect to the internet to stream this YouTube lecture.
                  </p>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setLoaded(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-saffron px-5 py-2.5 text-sm font-bold text-navy hover:bg-saffron-hover transition-colors shadow-sm"
                  >
                    <Play className="h-4 w-4 fill-navy" />
                    <span>Play YouTube lecture</span>
                  </button>
                  <p className="text-[11px] text-white/80">
                    {liteMode
                      ? 'Lite mode is on: thumbnail hidden to save mobile data.'
                      : 'Loads only when you tap play to save mobile data.'}
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-navy dark:text-white leading-snug">{title}</p>
          {description && (
            <p className="mt-0.5 text-[11px] text-muted dark:text-[#9FB2C2]">{description}</p>
          )}
        </div>
        <a
          href={parsed.watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-teal px-3 py-1.5 text-xs font-semibold text-teal hover:bg-teal/10 dark:border-saffron dark:text-saffron whitespace-nowrap shrink-0"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Open on YouTube</span>
        </a>
      </div>
    </div>
  );
};
