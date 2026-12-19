import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { applyLowBandwidthDocumentFlag, isLowBandwidthMode } from './utils/offlineCache';

if (typeof window !== 'undefined') {
  applyLowBandwidthDocumentFlag(isLowBandwidthMode());

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      if (import.meta.env.DEV) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {});
        return;
      }

      const emitUpdate = (worker: ServiceWorker) => {
        window.dispatchEvent(new CustomEvent('edubridge:sw-update', { detail: worker }));
      };

      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
      });

      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          if (reg.waiting && navigator.serviceWorker.controller) {
            emitUpdate(reg.waiting);
          }

          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                emitUpdate(installing);
              }
            });
          });

          reg.update().catch(() => {});
        })
        .catch(() => {});
    });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
