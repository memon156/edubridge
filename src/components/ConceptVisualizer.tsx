import React, { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import type { ChapterInfo } from '../types/edu';

interface ConceptVisualizerProps {
  concept: NonNullable<ChapterInfo['visualConcept']>;
}

export const ConceptVisualizer: React.FC<ConceptVisualizerProps> = ({ concept }) => {
  const [playing, setPlaying] = useState(true);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-[#28C7F7]">
          Interactive Concept Simulation
        </span>
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-slate-200"
        >
          {playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          <span>{playing ? 'Pause' : 'Animate'}</span>
        </button>
      </div>

      {concept === 'respiration-gas' && (
        <svg viewBox="0 0 360 110" className="w-full h-24 rounded-lg bg-white border border-slate-200">
          <circle cx="100" cy="55" r="38" fill="#FEF08A" stroke="#CA8A04" strokeWidth="2.5" />
          <text x="64" y="59" fontSize="10" fontWeight="700" fill="#854D0E">Alveolus Air Sac</text>
          <path d="M165,25 Q215,55 165,85" fill="none" stroke="#EF4444" strokeWidth="14" opacity="0.25" />
          <path d="M165,25 Q215,55 165,85" fill="none" stroke="#DC2626" strokeWidth="2.5" />
          <circle cx="148" cy="45" r="7" fill="#0284C7" className={playing ? 'animate-pulse' : ''} />
          <text x="195" y="42" fontSize="9.5" fontWeight="700" fill="#0369A1">O₂ diffuses into RBC</text>
          <circle cx="176" cy="70" r="6" fill="#64748B" className={playing ? 'animate-bounce' : ''} />
          <text x="195" y="74" fontSize="9.5" fontWeight="700" fill="#475569">CO₂ exits to Alveolus</text>
        </svg>
      )}

      {concept === 'cell-osmosis' && (
        <svg viewBox="0 0 360 110" className="w-full h-24 rounded-lg bg-white border border-slate-200">
          <rect x="20" y="15" width="135" height="80" rx="12" fill="#E0F2FE" stroke="#0284C7" strokeWidth="2" />
          <text x="38" y="34" fontSize="10" fontWeight="700" fill="#0369A1">Hypotonic → Turgid</text>
          <rect x="48" y="42" width="76" height="42" rx="14" fill="#DCFCE7" stroke="#15803D" strokeWidth="3" className={playing ? 'animate-pulse' : ''} />
          <text x="60" y="67" fontSize="9.5" fontWeight="700" fill="#166534">H₂O Enters</text>

          <rect x="200" y="15" width="135" height="80" rx="12" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          <text x="214" y="34" fontSize="10" fontWeight="700" fill="#B45309">Hypertonic → Plasmolysis</text>
          <ellipse cx="268" cy="64" rx="26" ry="16" fill="#FECACA" stroke="#DC2626" strokeWidth="2" className={playing ? 'animate-pulse' : ''} />
          <text x="242" y="88" fontSize="9" fontWeight="700" fill="#991B1B">H₂O Exits Cell</text>
        </svg>
      )}

      {concept === 'photosynthesis-flow' && (
        <svg viewBox="0 0 360 110" className="w-full h-24 rounded-lg bg-white border border-slate-200">
          <circle cx="42" cy="36" r="16" fill="#FACC15" className={playing ? 'animate-pulse' : ''} />
          <text x="22" y="72" fontSize="9.5" fontWeight="700" fill="#854D0E">Light + H₂O</text>
          <line x1="65" y1="45" x2="115" y2="45" stroke="#0284C7" strokeWidth="2.5" />
          <rect x="118" y="24" width="84" height="44" rx="8" fill="#10B981" />
          <text x="128" y="44" fontSize="9.5" fontWeight="700" fill="#FFFFFF">Thylakoid</text>
          <text x="128" y="57" fontSize="9" fill="#ECFDF5">ATP + O₂ ↑</text>
          <line x1="205" y1="45" x2="245" y2="45" stroke="#2563EB" strokeWidth="2.5" />
          <circle cx="290" cy="48" r="32" fill="#E0F2FE" stroke="#2563EB" strokeWidth="2" className={playing ? 'animate-pulse' : ''} />
          <text x="263" y="46" fontSize="9.5" fontWeight="700" fill="#1E3A8A">Calvin Cycle</text>
          <text x="268" y="59" fontSize="9" fill="#1E40AF">C₆H₁₂O₆</text>
        </svg>
      )}

      {concept === 'wave-shm' && (
        <svg viewBox="0 0 360 110" className="w-full h-24 rounded-lg bg-white border border-slate-200">
          <line x1="15" y1="55" x2="345" y2="55" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="4 4" />
          <path
            d="M20,55 Q55,10 90,55 T160,55 T230,55 T300,55"
            fill="none"
            stroke="#0284C7"
            strokeWidth="3.5"
            className={playing ? 'animate-pulse' : ''}
          />
          <text x="68" y="20" fontSize="9.5" fontWeight="700" fill="#0369A1">Crest (+A)</text>
          <text x="112" y="96" fontSize="9.5" fontWeight="700" fill="#475569">Trough (-A)</text>
          <text x="240" y="22" fontSize="9.5" fontWeight="700" fill="#059669">v = f × λ</text>
        </svg>
      )}

      {concept === 'ohms-current' && (
        <svg viewBox="0 0 360 110" className="w-full h-24 rounded-lg bg-white border border-slate-200">
          <rect x="40" y="22" width="280" height="66" rx="10" fill="none" stroke="#334155" strokeWidth="3" />
          <rect x="135" y="14" width="90" height="18" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          <text x="148" y="26" fontSize="9.5" fontWeight="700" fill="#B45309">V = I × R</text>
          {[80, 145, 215, 280].map((cx, i) => (
            <circle key={i} cx={cx} cy="88" r="5" fill="#28C7F7" className={playing ? 'animate-ping' : ''} />
          ))}
          <text x="118" y="60" fontSize="10" fontWeight="700" fill="#0284C7">Charge Flow (I = Q / t)</text>
        </svg>
      )}

      {concept === 'bohr-electrons' && (
        <svg viewBox="0 0 360 110" className="w-full h-24 rounded-lg bg-white border border-slate-200">
          <circle cx="110" cy="55" r="12" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2" />
          <circle cx="110" cy="55" r="28" fill="none" stroke="#64748B" strokeWidth="1.5" />
          <circle cx="110" cy="55" r="44" fill="none" stroke="#2563EB" strokeWidth="1.5" />
          <circle cx="138" cy="55" r="4.5" fill="#0284C7" className={playing ? 'animate-pulse' : ''} />
          <circle cx="110" cy="11" r="4.5" fill="#2563EB" className={playing ? 'animate-pulse' : ''} />
          <text x="175" y="45" fontSize="10" fontWeight="700" fill="#0F172A">Quantized Shells (2n²)</text>
          <text x="175" y="64" fontSize="9.5" fill="#475569">K=2, L=8, M=18 electrons</text>
        </svg>
      )}
    </div>
  );
};
