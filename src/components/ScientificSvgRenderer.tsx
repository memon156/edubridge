import React from 'react';
import type { DiagramAnnotation, ScienceDiagram } from '../types/edu';

interface Props {
  diagram: ScienceDiagram;
  selectedAnnotationId: string | null;
  onSelectAnnotation: (ann: DiagramAnnotation) => void;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  quizMode?: boolean;
  guessedAnnotationIds?: string[];
}

export const ScientificSvgRenderer: React.FC<Props> = ({
  diagram,
  selectedAnnotationId,
  onSelectAnnotation,
  svgRef,
  quizMode = false,
  guessedAnnotationIds = [],
}) => {
  return (
    <svg
      ref={svgRef}
      viewBox={diagram.viewBox}
      className="w-full h-auto max-h-[540px] select-none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={diagram.title}
    >
      <defs>
        <linearGradient id="bgPaperGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F1F5F9" />
        </linearGradient>
        <pattern id="paperGrid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#E2E8F0" strokeWidth="0.8" />
        </pattern>
      </defs>

      {/* Crisp light academic paper background regardless of app dark/light theme */}
      <rect width="760" height="520" rx="16" fill="url(#bgPaperGrad)" />
      <rect width="760" height="520" rx="16" fill="url(#paperGrid)" opacity="0.75" />
      <rect width="760" height="520" rx="16" fill="none" stroke="#CBD5E1" strokeWidth="1.5" />

      <text x="24" y="34" fill="#0F172A" fontSize="16" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
        {diagram.title}
      </text>
      <text x="24" y="52" fill="#475569" fontSize="11" fontWeight="500" fontFamily="DM Sans, sans-serif">
        {diagram.chapterTitle}
      </text>

      {diagram.renderType === 'respiratory' && (
        <g>
          {/* Nasal cavity & pharynx */}
          <path d="M350,60 Q380,45 405,65 L395,120 L365,120 Z" fill="#FECDD3" fillOpacity="0.65" stroke="#E11D48" strokeWidth="2.5" />
          {/* Larynx */}
          <rect x="362" y="118" width="36" height="24" rx="6" fill="#FDA4AF" fillOpacity="0.7" stroke="#BE123C" strokeWidth="2" />
          {/* Trachea + C-shaped cartilage rings */}
          <rect x="366" y="142" width="28" height="90" fill="#E2E8F0" stroke="#475569" strokeWidth="2.5" />
          {[152, 166, 180, 194, 208, 222].map((y) => (
            <line key={y} x1="367" y1={y} x2="393" y2={y} stroke="#334155" strokeWidth="3" strokeLinecap="round" />
          ))}
          {/* Left & Right Lungs */}
          <path
            d="M358,220 C275,200 205,260 205,355 C205,405 245,425 340,415 C352,360 356,280 358,220 Z"
            fill="#FECDD3"
            fillOpacity="0.55"
            stroke="#E11D48"
            strokeWidth="2.5"
          />
          <path
            d="M402,220 C485,200 555,260 555,355 C555,405 515,425 420,415 C408,360 404,280 402,220 Z"
            fill="#FECDD3"
            fillOpacity="0.55"
            stroke="#E11D48"
            strokeWidth="2.5"
          />
          {/* Bronchi & Bronchioles */}
          <path d="M375,232 L305,275 M305,275 L265,315 M305,275 L285,350" stroke="#0F172A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M385,232 L455,275 M455,275 L505,305 M455,275 L475,350" stroke="#0F172A" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          {/* Alveolar clusters */}
          {[
            [505, 305],
            [518, 295],
            [518, 315],
            [475, 350],
            [490, 358],
            [265, 315],
            [252, 326],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="9" fill="#FEF08A" stroke="#CA8A04" strokeWidth="2" />
          ))}
          {/* Diaphragm */}
          <path d="M195,455 Q380,415 565,455" fill="none" stroke="#0284C7" strokeWidth="6" strokeLinecap="round" />
        </g>
      )}

      {diagram.renderType === 'plant-cell' && (
        <g>
          {/* Rigid Cellulose Cell Wall */}
          <polygon
            points="160,105 600,105 650,260 600,435 160,435 110,260"
            fill="#DCFCE7"
            stroke="#15803D"
            strokeWidth="8"
          />
          {/* Plasma Membrane */}
          <polygon
            points="172,118 588,118 634,260 588,422 172,422 126,260"
            fill="#ECFDF5"
            stroke="#047857"
            strokeWidth="2.5"
          />
          {/* Large Central Vacuole */}
          <path
            d="M210,165 Q360,145 450,185 Q465,280 430,360 Q280,385 205,310 Q190,235 210,165 Z"
            fill="#E0F2FE"
            stroke="#0284C7"
            strokeWidth="2.5"
          />
          {/* Nucleus & Nucleolus */}
          <circle cx="525" cy="185" r="46" fill="#E0E7FF" stroke="#4338CA" strokeWidth="2.5" />
          <circle cx="530" cy="185" r="16" fill="#6366F1" />
          {/* Chloroplasts */}
          {[
            [225, 365, -15],
            [295, 395, 10],
            [565, 290, 35],
          ].map(([cx, cy, rot], i) => (
            <g key={i} transform={`translate(${cx},${cy}) rotate(${rot})`}>
              <ellipse rx="28" ry="14" fill="#10B981" fillOpacity="0.85" stroke="#065F46" strokeWidth="2" />
              <line x1="-14" y1="-5" x2="-14" y2="5" stroke="#ECFDF5" strokeWidth="2" />
              <line x1="0" y1="-6" x2="0" y2="6" stroke="#ECFDF5" strokeWidth="2" />
              <line x1="14" y1="-5" x2="14" y2="5" stroke="#ECFDF5" strokeWidth="2" />
            </g>
          ))}
          {/* Mitochondria */}
          <g transform="translate(525,355) rotate(-18)">
            <ellipse rx="26" ry="13" fill="#FFEDD5" stroke="#C2410C" strokeWidth="2" />
            <path d="M-18,0 Q-10,-8 -4,0 T8,0 T18,0" fill="none" stroke="#9A3412" strokeWidth="2" />
          </g>
          {/* Golgi stacks */}
          <path d="M405,388 Q430,378 455,388 M400,398 Q430,388 460,398 M408,408 Q430,400 452,408" fill="none" stroke="#B45309" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}

      {diagram.renderType === 'neuron' && (
        <g>
          {/* Dendrites */}
          <path
            d="M170,235 L125,180 L105,155 M125,180 L140,145 M165,260 L105,255 L82,235 M105,255 L85,280 M170,285 L125,335 L100,350"
            stroke="#0284C7"
            strokeWidth="3.5"
            fill="none"
            strokeLinecap="round"
          />
          {/* Soma */}
          <path
            d="M165,230 Q205,205 245,245 L255,260 L245,275 Q205,315 165,290 Z"
            fill="#DBEAFE"
            stroke="#1D4ED8"
            strokeWidth="2.5"
          />
          <circle cx="205" cy="260" r="18" fill="#818CF8" stroke="#312E81" strokeWidth="2" />
          {/* Axon */}
          <line x1="255" y1="260" x2="610" y2="260" stroke="#1D4ED8" strokeWidth="6" />
          {/* Myelin Sheath */}
          {[285, 365, 445, 525].map((x) => (
            <rect
              key={x}
              x={x}
              y="240"
              width="66"
              height="40"
              rx="14"
              fill="#FEF3C7"
              stroke="#D97706"
              strokeWidth="2"
            />
          ))}
          {/* Axon Terminals */}
          <path
            d="M610,260 L650,220 L675,212 M650,220 L672,234 M610,260 L665,260 M610,260 L650,300 L675,308"
            stroke="#0284C7"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
          {[
            [678, 212],
            [675, 234],
            [668, 260],
            [678, 308],
          ].map(([cx, cy], idx) => (
            <circle key={idx} cx={cx} cy={cy} r="5" fill="#059669" />
          ))}
        </g>
      )}

      {diagram.renderType === 'urinary' && (
        <g>
          {/* Aorta & Vena Cava */}
          <rect x="358" y="85" width="16" height="260" rx="6" fill="#DC2626" fillOpacity="0.85" />
          <rect x="386" y="85" width="16" height="260" rx="6" fill="#2563EB" fillOpacity="0.85" />
          <line x1="295" y1="175" x2="365" y2="175" stroke="#DC2626" strokeWidth="6" />
          <line x1="395" y1="165" x2="465" y2="165" stroke="#2563EB" strokeWidth="6" />
          {/* Kidneys */}
          <path
            d="M275,130 C225,130 220,225 275,225 C295,225 305,195 292,178 C305,160 295,130 275,130 Z"
            fill="#FCA5A5"
            stroke="#991B1B"
            strokeWidth="2.5"
          />
          <path
            d="M485,122 C535,122 540,217 485,217 C465,217 455,187 468,170 C455,152 465,122 485,122 Z"
            fill="#FCA5A5"
            stroke="#991B1B"
            strokeWidth="2.5"
          />
          {/* Ureters */}
          <path d="M292,188 Q320,280 358,390" fill="none" stroke="#CA8A04" strokeWidth="5" strokeLinecap="round" />
          <path d="M468,180 Q440,280 402,390" fill="none" stroke="#CA8A04" strokeWidth="5" strokeLinecap="round" />
          {/* Bladder & Urethra */}
          <path d="M335,388 Q380,360 425,388 Q435,442 380,455 Q325,442 335,388 Z" fill="#FEF3C7" stroke="#B45309" strokeWidth="2.5" />
          <line x1="380" y1="455" x2="380" y2="492" stroke="#CA8A04" strokeWidth="6" strokeLinecap="round" />
        </g>
      )}

      {diagram.renderType === 'heart' && (
        <g>
          <path
            d="M380,145 C290,95 210,165 235,270 C255,355 340,420 380,445 C420,420 505,355 525,270 C550,165 470,95 380,145 Z"
            fill="#FFE4E6"
            stroke="#BE123C"
            strokeWidth="3"
          />
          <line x1="380" y1="165" x2="380" y2="425" stroke="#9F1239" strokeWidth="7" strokeLinecap="round" />
          <line x1="250" y1="255" x2="510" y2="255" stroke="#E11D48" strokeWidth="3" strokeDasharray="6 4" />
          <path d="M405,155 C405,70 330,70 335,140" fill="none" stroke="#DC2626" strokeWidth="16" strokeLinecap="round" />
          <rect x="265" y="95" width="20" height="80" rx="6" fill="#2563EB" />
          <text x="275" y="218" fill="#1E40AF" fontSize="13" fontWeight="700">Right Atrium</text>
          <text x="270" y="325" fill="#1E40AF" fontSize="13" fontWeight="700">Right Ventricle</text>
          <text x="412" y="218" fill="#9F1239" fontSize="13" fontWeight="700">Left Atrium</text>
          <text x="410" y="325" fill="#9F1239" fontSize="13" fontWeight="700">Left Ventricle</text>
        </g>
      )}

      {diagram.renderType === 'ohms-circuit' && (
        <g>
          <rect x="160" y="120" width="440" height="250" fill="none" stroke="#334155" strokeWidth="4" rx="12" />
          <rect x="340" y="102" width="80" height="36" fill="#F8FAFC" />
          <line x1="365" y1="95" x2="365" y2="145" stroke="#D97706" strokeWidth="5" />
          <line x1="395" y1="108" x2="395" y2="132" stroke="#D97706" strokeWidth="5" />
          <circle cx="600" cy="245" r="28" fill="#FFFFFF" stroke="#0284C7" strokeWidth="3" />
          <text x="593" y="251" fill="#0284C7" fontSize="18" fontWeight="700">A</text>
          <rect x="315" y="352" width="130" height="36" fill="#F8FAFC" />
          <polyline
            points="315,370 330,352 350,388 370,352 390,388 410,352 430,388 445,370"
            fill="none"
            stroke="#059669"
            strokeWidth="3.5"
          />
          <polyline points="265,370 265,455 495,455 495,370" fill="none" stroke="#4F46E5" strokeWidth="3" />
          <circle cx="380" cy="455" r="26" fill="#FFFFFF" stroke="#4F46E5" strokeWidth="3" />
          <text x="373" y="461" fill="#4F46E5" fontSize="18" fontWeight="700">V</text>
        </g>
      )}

      {diagram.renderType === 'prism-optics' && (
        <g>
          <polygon points="365,130 245,370 485,370" fill="#E0F2FE" fillOpacity="0.85" stroke="#0284C7" strokeWidth="3.5" />
          <line x1="90" y1="305" x2="305" y2="250" stroke="#0F172A" strokeWidth="5" />
          {[
            ['#DC2626', 250, 260, 670, 225],
            ['#EA580C', 250, 260, 670, 248],
            ['#CA8A04', 250, 260, 670, 271],
            ['#16A34A', 250, 260, 670, 294],
            ['#2563EB', 250, 260, 670, 317],
            ['#7C3AED', 250, 260, 670, 340],
          ].map(([color, y1, y2, x2, ey], idx) => (
            <g key={idx}>
              <line x1="305" y1={Number(y1)} x2="430" y2={Number(y2) + idx * 5} stroke={String(color)} strokeWidth="3" />
              <line x1="430" y1={Number(y2) + idx * 5} x2={Number(x2)} y2={Number(ey)} stroke={String(color)} strokeWidth="4" />
            </g>
          ))}
        </g>
      )}

      {diagram.renderType === 'bohr-atom' && (
        <g>
          <circle cx="380" cy="260" r="75" fill="none" stroke="#64748B" strokeWidth="2" strokeDasharray="5 5" />
          <circle cx="380" cy="260" r="130" fill="none" stroke="#2563EB" strokeWidth="2" />
          <circle cx="380" cy="260" r="182" fill="none" stroke="#059669" strokeWidth="2" />
          <circle cx="380" cy="260" r="28" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2.5" />
          <text x="358" y="264" fill="#991B1B" fontSize="11" fontWeight="700">11p⁺ 12n⁰</text>
          {[0, Math.PI].map((ang, i) => (
            <circle key={i} cx={380 + 75 * Math.cos(ang)} cy={260 + 75 * Math.sin(ang)} r="6" fill="#0284C7" />
          ))}
          {Array.from({ length: 8 }).map((_, i) => {
            const ang = (i * Math.PI) / 4;
            return <circle key={i} cx={380 + 130 * Math.cos(ang)} cy={260 + 130 * Math.sin(ang)} r="6" fill="#2563EB" />;
          })}
          <circle cx="562" cy="260" r="8" fill="#059669" stroke="#065F46" strokeWidth="2" />
        </g>
      )}

      {diagram.renderType === 'ph-scale' && (
        <g>
          {[
            '#DC2626', '#EA580C', '#D97706', '#CA8A04', '#65A30D', '#16A34A', '#059669',
            '#0D9488', '#0284C7', '#2563EB', '#4F46E5', '#6D28D9', '#7E22CE', '#9333EA', '#A21CAF',
          ].map((col, idx) => {
            const x = 65 + idx * 42;
            return (
              <g key={idx}>
                <rect x={x} y="200" width="38" height="90" rx="6" fill={col} />
                <text x={x + 12} y="315" fill="#0F172A" fontSize="13" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
                  {idx}
                </text>
              </g>
            );
          })}
          <text x="65" y="180" fill="#B91C1C" fontSize="13" fontWeight="700">Strong Acid (0–3)</text>
          <text x="345" y="180" fill="#047857" fontSize="13" fontWeight="700">Neutral (7)</text>
          <text x="550" y="180" fill="#6D28D9" fontSize="13" fontWeight="700">Strong Base (11–14)</text>
        </g>
      )}

      {diagram.renderType === 'animal-cell' && (
        <g>
          {/* Flexible Plasma Membrane */}
          <path
            d="M190,130 C285,85 495,90 580,150 C645,195 650,335 580,395 C505,455 255,460 175,395 C110,340 115,175 190,130 Z"
            fill="#FEF3C7"
            fillOpacity="0.45"
            stroke="#D97706"
            strokeWidth="5"
          />
          <path
            d="M198,142 C285,100 488,104 568,160 C630,202 634,330 568,385 C498,440 262,445 186,385 C126,334 132,184 198,142 Z"
            fill="#FFFBEB"
            stroke="#F59E0B"
            strokeWidth="2"
            strokeDasharray="6 3"
          />
          {/* Nucleus & Nucleolus & Rough ER */}
          <path
            d="M310,210 Q285,250 315,295 M300,220 Q272,252 302,290"
            fill="none"
            stroke="#0284C7"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="380" cy="245" r="54" fill="#E0E7FF" stroke="#4338CA" strokeWidth="3" />
          <circle cx="386" cy="242" r="20" fill="#6366F1" />
          {/* Centrioles */}
          <g transform="translate(465,165)">
            <rect x="-12" y="-6" width="20" height="8" rx="2" fill="#0F766E" />
            <rect x="4" y="-12" width="8" height="20" rx="2" fill="#14B8A6" />
          </g>
          {/* Mitochondria */}
          <g transform="translate(255,345) rotate(-20)">
            <ellipse rx="34" ry="16" fill="#FFEDD5" stroke="#C2410C" strokeWidth="2.5" />
            <path d="M-24,0 Q-14,-9 -5,0 T10,0 T24,0" fill="none" stroke="#9A3412" strokeWidth="2" />
          </g>
          <g transform="translate(465,375) rotate(15)">
            <ellipse rx="28" ry="13" fill="#FFEDD5" stroke="#C2410C" strokeWidth="2.5" />
            <path d="M-19,0 Q-10,-7 -4,0 T8,0 T19,0" fill="none" stroke="#9A3412" strokeWidth="2" />
          </g>
          {/* Golgi Apparatus */}
          <path
            d="M465,305 Q495,290 525,305 M460,317 Q495,303 530,317 M468,329 Q495,317 522,329"
            fill="none"
            stroke="#B45309"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {/* Lysosome & Ribosomes */}
          <circle cx="565" cy="240" r="18" fill="#FECDD3" stroke="#E11D48" strokeWidth="2.5" />
          {[
            [225, 225],
            [240, 265],
            [330, 365],
            [525, 200],
            [545, 275],
          ].map(([rx, ry], idx) => (
            <circle key={idx} cx={rx} cy={ry} r="4" fill="#334155" />
          ))}
        </g>
      )}

      {diagram.renderType === 'digestive' && (
        <g>
          {/* Esophagus */}
          <rect x="366" y="75" width="28" height="105" rx="8" fill="#FECDD3" stroke="#BE123C" strokeWidth="2.5" />
          {/* Liver & Gallbladder */}
          <path
            d="M250,175 Q335,155 370,190 Q340,245 255,235 Q235,205 250,175 Z"
            fill="#FCA5A5"
            stroke="#991B1B"
            strokeWidth="2.5"
          />
          <ellipse cx="322" cy="232" rx="14" ry="8" fill="#4ADE80" stroke="#15803D" strokeWidth="2" />
          {/* Stomach */}
          <path
            d="M394,175 C445,165 495,200 480,250 C465,285 410,275 394,250 C384,230 385,195 394,175 Z"
            fill="#FDE68A"
            stroke="#B45309"
            strokeWidth="2.5"
          />
          {/* Pancreas */}
          <path
            d="M385,275 Q435,260 475,278 Q455,298 385,290 Z"
            fill="#FEF08A"
            stroke="#CA8A04"
            strokeWidth="2"
          />
          {/* Large Intestine Frame */}
          <path
            d="M260,425 L260,305 Q260,285 285,285 L475,285 Q500,285 500,310 L500,420 Q500,440 470,440 L395,440 L395,475"
            fill="none"
            stroke="#FB923C"
            strokeWidth="22"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.7"
          />
          {/* Coiled Small Intestine */}
          <path
            d="M310,320 Q380,300 450,322 Q325,345 445,365 Q320,388 440,405 Q340,422 390,430"
            fill="none"
            stroke="#E11D48"
            strokeWidth="12"
            strokeLinecap="round"
          />
        </g>
      )}

      {diagram.renderType === 'photosynthesis' && (
        <g>
          {/* Chloroplast Outer & Inner Envelope */}
          <ellipse cx="395" cy="265" rx="275" ry="155" fill="#DCFCE7" stroke="#15803D" strokeWidth="5" />
          <ellipse cx="395" cy="265" rx="258" ry="140" fill="#ECFDF5" stroke="#059669" strokeWidth="2.5" />
          {/* Sunlight rays */}
          <circle cx="105" cy="105" r="28" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" />
          <line x1="130" y1="125" x2="215" y2="205" stroke="#EA580C" strokeWidth="4" strokeDasharray="6 4" />
          <line x1="115" y1="140" x2="200" y2="220" stroke="#EA580C" strokeWidth="4" strokeDasharray="6 4" />
          {/* Thylakoid Grana Stacks */}
          <g fill="#10B981" stroke="#065F46" strokeWidth="2">
            {[220, 244, 268, 292].map((y) => (
              <rect key={y} x="225" y={y} width="82" height="16" rx="7" />
            ))}
            {[245, 269, 293].map((y) => (
              <rect key={y} x="318" y={y} width="64" height="16" rx="7" />
            ))}
          </g>
          <text x="222" y="345" fill="#065F46" fontSize="12" fontWeight="700">Light Reaction (H₂O → O₂)</text>
          {/* ATP & NADPH Arrows */}
          <path d="M365,205 L445,205" stroke="#0284C7" strokeWidth="3.5" />
          <polygon points="445,199 458,205 445,211" fill="#0284C7" />
          <text x="355" y="190" fill="#0369A1" fontSize="12" fontWeight="700">ATP + NADPH</text>
          {/* Calvin Cycle in Stroma */}
          <circle cx="525" cy="265" r="64" fill="#E0F2FE" fillOpacity="0.7" stroke="#2563EB" strokeWidth="3.5" strokeDasharray="8 5" />
          <text x="485" y="262" fill="#1E3A8A" fontSize="13" fontWeight="700">Calvin Cycle</text>
          <text x="498" y="280" fill="#1E40AF" fontSize="11" fontWeight="600">(Stroma)</text>
          {/* CO2 in & Glucose out */}
          <text x="498" y="160" fill="#0F172A" fontSize="12" fontWeight="700">CO₂ In ↓</text>
          <path d="M575,310 L635,355" stroke="#059669" strokeWidth="3.5" />
          <rect x="595" y="350" width="120" height="34" rx="8" fill="#FEF08A" stroke="#CA8A04" strokeWidth="2" />
          <text x="608" y="371" fill="#854D0E" fontSize="12" fontWeight="700">C₆H₁₂O₆ (Glucose)</text>
        </g>
      )}

      {diagram.renderType === 'water-cycle' && (
        <g>
          {/* Sun */}
          <circle cx="110" cy="110" r="32" fill="#FDE047" stroke="#CA8A04" strokeWidth="2.5" />
          {/* Ocean */}
          <path d="M40,375 Q170,360 300,375 L300,475 L40,475 Z" fill="#38BDF8" fillOpacity="0.75" stroke="#0284C7" strokeWidth="2" />
          <text x="115" y="428" fill="#0C4A6E" fontSize="14" fontWeight="700">Ocean</text>
          {/* Land & Mountain */}
          <path d="M295,380 L485,345 L620,210 L710,335 L710,475 L295,475 Z" fill="#BBF7D0" stroke="#15803D" strokeWidth="2" />
          <polygon points="620,210 580,252 652,252" fill="#F8FAFC" />
          {/* Tree */}
          <rect x="425" y="325" width="10" height="32" fill="#78350F" />
          <circle cx="430" cy="308" r="24" fill="#16A34A" />
          {/* Clouds */}
          <path
            d="M270,145 Q285,112 325,122 Q350,95 385,118 Q420,118 420,148 Z"
            fill="#E2E8F0"
            stroke="#64748B"
            strokeWidth="2.5"
          />
          <path
            d="M495,140 Q515,105 555,115 Q585,95 615,120 Q645,125 640,152 L495,152 Z"
            fill="#CBD5E1"
            stroke="#475569"
            strokeWidth="2.5"
          />
          {/* Evaporation & Transpiration arrows */}
          <path d="M180,360 L180,245 M215,360 L215,245" stroke="#0284C7" strokeWidth="3" strokeDasharray="5 4" />
          <path d="M430,280 L430,210" stroke="#16A34A" strokeWidth="3" strokeDasharray="5 4" />
          {/* Rain lines */}
          {[525, 550, 575, 600].map((rx) => (
            <line key={rx} x1={rx} y1="165" x2={rx - 10} y2="235" stroke="#2563EB" strokeWidth="2.5" strokeDasharray="6 4" />
          ))}
          {/* Surface Runoff river */}
          <path d="M585,295 Q520,340 465,372 Q390,400 300,405" fill="none" stroke="#0284C7" strokeWidth="6" strokeLinecap="round" />
        </g>
      )}

      {diagram.renderType === 'reflection-refraction' && (
        <g>
          {/* Left Panel: Reflection on Plane Mirror */}
          <text x="85" y="95" fill="#0F172A" fontSize="14" fontWeight="700">1. Plane Mirror Reflection (∠i = ∠r)</text>
          <line x1="80" y1="265" x2="340" y2="265" stroke="#0F172A" strokeWidth="5" />
          <line x1="210" y1="115" x2="210" y2="265" stroke="#64748B" strokeWidth="2" strokeDasharray="6 4" />
          <line x1="100" y1="145" x2="210" y2="265" stroke="#DC2626" strokeWidth="3.5" />
          <line x1="210" y1="265" x2="320" y2="145" stroke="#0284C7" strokeWidth="3.5" />
          <text x="178" y="218" fill="#DC2626" fontSize="13" fontWeight="700">i</text>
          <text x="228" y="218" fill="#0284C7" fontSize="13" fontWeight="700">r</text>

          {/* Right Panel: Refraction through Glass Slab */}
          <text x="415" y="95" fill="#0F172A" fontSize="14" fontWeight="700">2. Refraction in Glass Block (n ≈ 1.5)</text>
          <rect x="425" y="215" width="250" height="145" rx="6" fill="#BAE6FD" fillOpacity="0.6" stroke="#0284C7" strokeWidth="3" />
          <line x1="540" y1="120" x2="540" y2="415" stroke="#64748B" strokeWidth="2" strokeDasharray="6 4" />
          <line x1="455" y1="130" x2="540" y2="215" stroke="#DC2626" strokeWidth="3.5" />
          <line x1="540" y1="215" x2="585" y2="360" stroke="#059669" strokeWidth="3.5" />
          <line x1="585" y1="360" x2="670" y2="445" stroke="#DC2626" strokeWidth="3.5" />
          <text x="440" y="290" fill="#0369A1" fontSize="12" fontWeight="700">Glass Medium</text>
        </g>
      )}

      {diagram.renderType === 'mitosis-meiosis' && (
        <g>
          <line x1="380" y1="80" x2="380" y2="475" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="6 4" />
          {/* Left: MITOSIS */}
          <text x="145" y="88" fill="#047857" fontSize="14" fontWeight="700">Mitosis (2n → 2n)</text>
          <circle cx="195" cy="135" r="34" fill="#DCFCE7" stroke="#15803D" strokeWidth="2.5" />
          <path d="M185,125 L205,145 M205,125 L185,145" stroke="#065F46" strokeWidth="3" />
          <line x1="195" y1="170" x2="195" y2="205" stroke="#475569" strokeWidth="2.5" />
          <ellipse cx="195" cy="245" rx="46" ry="32" fill="#ECFDF5" stroke="#059669" strokeWidth="2.5" strokeDasharray="4 3" />
          <line x1="155" y1="245" x2="235" y2="245" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="3 3" />
          <line x1="185" y1="230" x2="185" y2="260" stroke="#047857" strokeWidth="3" />
          <line x1="205" y1="230" x2="205" y2="260" stroke="#047857" strokeWidth="3" />
          <path d="M180,280 L145,345 M210,280 L245,345" stroke="#475569" strokeWidth="2.5" />
          <circle cx="140" cy="390" r="32" fill="#BBF7D0" stroke="#15803D" strokeWidth="2.5" />
          <circle cx="250" cy="390" r="32" fill="#BBF7D0" stroke="#15803D" strokeWidth="2.5" />
          <text x="128" y="395" fill="#065F46" fontSize="13" fontWeight="700">2n</text>
          <text x="238" y="395" fill="#065F46" fontSize="13" fontWeight="700">2n</text>

          {/* Right: MEIOSIS */}
          <text x="505" y="88" fill="#1D4ED8" fontSize="14" fontWeight="700">Meiosis (2n → n)</text>
          <circle cx="560" cy="130" r="32" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="2.5" />
          <text x="548" y="135" fill="#1E3A8A" fontSize="13" fontWeight="700">2n</text>
          <line x1="560" y1="162" x2="560" y2="182" stroke="#475569" strokeWidth="2" />
          <ellipse cx="560" cy="212" rx="50" ry="28" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2.5" />
          <path d="M540,202 L575,222" stroke="#DC2626" strokeWidth="3" />
          <path d="M575,202 L540,222" stroke="#2563EB" strokeWidth="3" />
          <path d="M540,242 L495,290 M580,242 L625,290" stroke="#475569" strokeWidth="2" />
          <circle cx="495" cy="316" r="24" fill="#E0E7FF" stroke="#4338CA" strokeWidth="2" />
          <circle cx="625" cy="316" r="24" fill="#E0E7FF" stroke="#4338CA" strokeWidth="2" />
          <path d="M485,342 L455,380 M505,342 L530,380 M615,342 L590,380 M635,342 L665,380" stroke="#475569" strokeWidth="2" />
          {[452, 528, 592, 668].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="410" r="23" fill="#C7D2FE" stroke="#3730A3" strokeWidth="2" />
              <text x={cx - 5} y="415" fill="#1E1B4B" fontSize="12" fontWeight="700">n</text>
            </g>
          ))}
        </g>
      )}

      {diagram.renderType === 'human-brain' && (
        <g>
          {/* Cerebrum outer cortex */}
          <path
            d="M210,255 C195,165 270,95 385,95 C495,95 565,155 555,245 C548,295 495,305 450,295 C415,285 375,270 330,275 C275,282 225,295 210,255 Z"
            fill="#FCE7F3"
            stroke="#BE185D"
            strokeWidth="3"
          />
          <path d="M260,150 Q315,120 355,155 Q410,125 465,160 M245,205 Q310,175 375,205" fill="none" stroke="#DB2777" strokeWidth="2" strokeLinecap="round" />
          {/* Thalamus & Hypothalamus */}
          <ellipse cx="380" cy="232" rx="34" ry="22" fill="#FDE68A" stroke="#B45309" strokeWidth="2.5" />
          {/* Midbrain */}
          <rect x="386" y="258" width="38" height="36" rx="10" fill="#DDD6FE" stroke="#6D28D9" strokeWidth="2" />
          {/* Cerebellum */}
          <path
            d="M445,300 C495,285 550,315 535,365 C520,400 455,395 440,360 Z"
            fill="#BAE6FD"
            stroke="#0284C7"
            strokeWidth="2.5"
          />
          <path d="M465,335 L515,330 M468,350 L508,355" stroke="#0369A1" strokeWidth="2" />
          {/* Pons & Medulla Oblongata */}
          <path d="M385,295 Q425,305 425,345 L418,455 L385,455 L380,340 Z" fill="#FED7AA" stroke="#C2410C" strokeWidth="2.5" />
          <text x="275" y="135" fill="#9D174D" fontSize="13" fontWeight="700">Cerebrum</text>
          <text x="458" y="415" fill="#0369A1" fontSize="12" fontWeight="700">Cerebellum</text>
        </g>
      )}

      {diagram.renderType === 'magnetic-fields' && (
        <g>
          {/* Left: Bar Magnet & Closed Field Loops */}
          <text x="95" y="95" fill="#0F172A" fontSize="13" fontWeight="700">1. Bar Magnet Flux Lines (N → S)</text>
          {[140, 175, 335, 370].map((cy, idx) => (
            <ellipse
              key={idx}
              cx="215"
              cy="255"
              rx={120 + (idx % 2) * 28}
              ry={Math.abs(255 - cy)}
              fill="none"
              stroke="#0284C7"
              strokeWidth="2.2"
              strokeDasharray="6 4"
            />
          ))}
          <rect x="115" y="230" width="100" height="50" fill="#EF4444" stroke="#991B1B" strokeWidth="2.5" />
          <rect x="215" y="230" width="100" height="50" fill="#2563EB" stroke="#1E3A8A" strokeWidth="2.5" />
          <text x="155" y="261" fill="#FFFFFF" fontSize="18" fontWeight="800">N</text>
          <text x="258" y="261" fill="#FFFFFF" fontSize="18" fontWeight="800">S</text>

          {/* Right: Current-Carrying Solenoid */}
          <text x="435" y="95" fill="#0F172A" fontSize="13" fontWeight="700">2. Solenoid Electromagnet</text>
          <line x1="415" y1="255" x2="685" y2="255" stroke="#0284C7" strokeWidth="3.5" />
          <polygon points="685,248 700,255 685,262" fill="#0284C7" />
          {[460, 495, 530, 565, 600, 635].map((cx) => (
            <ellipse key={cx} cx={cx} cy="255" rx="14" ry="52" fill="none" stroke="#D97706" strokeWidth="4" />
          ))}
          <text x="465" y="345" fill="#92400E" fontSize="12" fontWeight="700">Uniform Internal Magnetic Field (B)</text>
        </g>
      )}

      {diagram.renderType === 'chemical-bonding' && (
        <g>
          <line x1="380" y1="80" x2="380" y2="475" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="6 4" />
          {/* Left: Ionic Bonding */}
          <text x="105" y="95" fill="#B91C1C" fontSize="14" fontWeight="700">1. Ionic Bond (Electron Transfer)</text>
          <circle cx="120" cy="215" r="40" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2.5" />
          <text x="108" y="220" fill="#991B1B" fontSize="14" fontWeight="700">Na</text>
          <circle cx="255" cy="215" r="44" fill="#DCFCE7" stroke="#15803D" strokeWidth="2.5" />
          <text x="245" y="220" fill="#065F46" fontSize="14" fontWeight="700">Cl</text>
          <path d="M155,195 Q195,160 220,190" fill="none" stroke="#0284C7" strokeWidth="3" />
          <polygon points="218,183 228,195 212,194" fill="#0284C7" />
          <text x="172" y="165" fill="#0369A1" fontSize="12" fontWeight="700">1e⁻ →</text>

          <rect x="95" y="325" width="185" height="75" rx="14" fill="#F8FAFC" stroke="#475569" strokeWidth="2" />
          <circle cx="145" cy="362" r="22" fill="#FCA5A5" stroke="#DC2626" strokeWidth="2" />
          <text x="134" y="367" fill="#7F1D1D" fontSize="13" fontWeight="700">Na⁺</text>
          <circle cx="230" cy="362" r="25" fill="#86EFAC" stroke="#15803D" strokeWidth="2" />
          <text x="219" y="367" fill="#064E3B" fontSize="13" fontWeight="700">Cl⁻</text>

          {/* Right: Covalent Bonding H2O */}
          <text x="440" y="95" fill="#1D4ED8" fontSize="14" fontWeight="700">2. Covalent Bond (Electron Sharing)</text>
          <circle cx="545" cy="245" r="56" fill="#DBEAFE" stroke="#2563EB" strokeWidth="2.5" />
          <circle cx="475" cy="295" r="34" fill="#FEF3C7" fillOpacity="0.8" stroke="#D97706" strokeWidth="2.5" />
          <circle cx="615" cy="295" r="34" fill="#FEF3C7" fillOpacity="0.8" stroke="#D97706" strokeWidth="2.5" />
          <text x="537" y="248" fill="#1E3A8A" fontSize="18" fontWeight="800">O</text>
          <text x="462" y="302" fill="#92400E" fontSize="14" fontWeight="800">H</text>
          <text x="612" y="302" fill="#92400E" fontSize="14" fontWeight="800">H</text>
          {/* Lone pairs */}
          <circle cx="535" cy="198" r="4" fill="#1E40AF" />
          <circle cx="555" cy="198" r="4" fill="#1E40AF" />
          {/* Shared pairs */}
          <circle cx="498" cy="272" r="4" fill="#DC2626" />
          <circle cx="592" cy="272" r="4" fill="#DC2626" />
          <text x="485" y="375" fill="#1E40AF" fontSize="12" fontWeight="700">H₂O Shared Electron Pairs (104.5°)</text>
        </g>
      )}

      {diagram.renderType === 'periodic-table' && (
        <g>
          {/* Group 1 & 2 (s-block) */}
          <rect x="75" y="135" width="34" height="225" rx="4" fill="#FCA5A5" stroke="#B91C1C" strokeWidth="2" />
          <rect x="115" y="168" width="34" height="192" rx="4" fill="#FDBA74" stroke="#C2410C" strokeWidth="2" />
          {/* d-Block Transition */}
          <rect x="155" y="220" width="320" height="140" rx="6" fill="#FDE68A" stroke="#B45309" strokeWidth="2" />
          <text x="245" y="295" fill="#92400E" fontSize="13" fontWeight="700">d-Block Transition Metals</text>
          {/* p-Block Nonmetals / Metalloids */}
          <rect x="482" y="168" width="112" height="192" rx="6" fill="#BBF7D0" stroke="#15803D" strokeWidth="2" />
          {/* Group 17 Halogens */}
          <rect x="600" y="168" width="34" height="192" rx="4" fill="#93C5FD" stroke="#1D4ED8" strokeWidth="2" />
          {/* Group 18 Noble Gases */}
          <rect x="640" y="135" width="36" height="225" rx="4" fill="#DDD6FE" stroke="#6D28D9" strokeWidth="2" />
          {/* Labels */}
          <text x="72" y="385" fill="#991B1B" fontSize="11" fontWeight="700">Gp 1 (Alkali)</text>
          <text x="485" y="385" fill="#166534" fontSize="11" fontWeight="700">p-Block Non-metals</text>
          <text x="595" y="405" fill="#1D4ED8" fontSize="11" fontWeight="700">Gp 17</text>
          <text x="638" y="405" fill="#5B21B6" fontSize="11" fontWeight="700">Gp 18</text>
          {/* f-Block Lanthanides & Actinides */}
          <rect x="195" y="420" width="340" height="44" rx="6" fill="#E0E7FF" stroke="#4338CA" strokeWidth="2" />
          <text x="275" y="447" fill="#312E81" fontSize="12" fontWeight="700">f-Block: Lanthanides &amp; Actinides</text>
        </g>
      )}

      {diagram.renderType === 'geometry-figures' && (
        <g>
          {/* Left: Circle Theorems */}
          <text x="90" y="95" fill="#0F172A" fontSize="14" fontWeight="700">1. Circle Angle &amp; Tangent Theorems</text>
          <circle cx="205" cy="255" r="105" fill="#E0F2FE" fillOpacity="0.45" stroke="#0284C7" strokeWidth="3" />
          <circle cx="205" cy="255" r="4" fill="#0F172A" />
          <text x="210" y="248" fill="#0F172A" fontSize="12" fontWeight="700">O</text>
          <polygon points="120,315 205,150 290,315" fill="none" stroke="#1D4ED8" strokeWidth="2.5" />
          <polyline points="120,315 205,255 290,315" fill="none" stroke="#DC2626" strokeWidth="2.5" />
          <text x="198" y="285" fill="#DC2626" fontSize="12" fontWeight="700">2θ</text>
          <text x="198" y="182" fill="#1D4ED8" fontSize="12" fontWeight="700">θ</text>
          {/* Tangent at bottom */}
          <line x1="205" y1="255" x2="205" y2="360" stroke="#059669" strokeWidth="2.5" strokeDasharray="4 3" />
          <line x1="95" y1="360" x2="325" y2="360" stroke="#059669" strokeWidth="3" />
          <rect x="205" y="346" width="14" height="14" fill="none" stroke="#059669" strokeWidth="2" />

          {/* Right: Pythagoras Right Triangle */}
          <text x="445" y="95" fill="#0F172A" fontSize="14" fontWeight="700">2. Right Triangle (c² = a² + b²)</text>
          <polygon points="465,360 465,175 655,360" fill="#FEF3C7" fillOpacity="0.65" stroke="#B45309" strokeWidth="3" />
          <rect x="465" y="340" width="20" height="20" fill="none" stroke="#0F172A" strokeWidth="2" />
          <text x="442" y="275" fill="#92400E" fontSize="14" fontWeight="700">a</text>
          <text x="555" y="382" fill="#92400E" fontSize="14" fontWeight="700">b</text>
          <text x="572" y="255" fill="#DC2626" fontSize="15" fontWeight="800">c (Hypotenuse)</text>
        </g>
      )}

      {diagram.renderType === 'math-graphs' && (
        <g>
          {/* Axes */}
          <line x1="130" y1="270" x2="640" y2="270" stroke="#334155" strokeWidth="2.5" />
          <line x1="380" y1="90" x2="380" y2="455" stroke="#334155" strokeWidth="2.5" />
          <text x="625" y="262" fill="#334155" fontSize="13" fontWeight="700">x</text>
          <text x="388" y="102" fill="#334155" fontSize="13" fontWeight="700">y</text>
          {/* Linear line y = 2x + 1 */}
          <line x1="295" y1="370" x2="515" y2="120" stroke="#0284C7" strokeWidth="3.5" />
          <text x="515" y="138" fill="#0369A1" fontSize="13" fontWeight="700">y = 2x + 1</text>
          {/* Quadratic parabola y = x^2 - 4 passing through (295,270), (380,405), (465,270) */}
          <path d="M250,115 Q380,695 510,115" fill="none" stroke="#DC2626" strokeWidth="3.5" />
          <text x="200" y="135" fill="#B91C1C" fontSize="13" fontWeight="700">y = x² - 4</text>
          <circle cx="295" cy="270" r="5" fill="#DC2626" />
          <circle cx="465" cy="270" r="5" fill="#DC2626" />
          <circle cx="380" cy="405" r="5" fill="#DC2626" />
          <text x="390" y="422" fill="#991B1B" fontSize="11" fontWeight="700">Vertex (0, -4)</text>
        </g>
      )}

      {diagram.renderType === 'enzyme-lock-key' && (
        <g>
          {/* Top Stage: Lock & Key Model */}
          <text x="65" y="92" fill="#0F172A" fontSize="13" fontWeight="700">1. Lock-and-Key Catalysis Mechanism</text>
          {/* Substrate */}
          <polygon points="85,155 155,155 155,195 135,195 120,215 105,195 85,195" fill="#FDE047" stroke="#CA8A04" strokeWidth="2.5" />
          <text x="90" y="145" fill="#854D0E" fontSize="12" fontWeight="700">Substrate</text>
          {/* Free Enzyme */}
          <path d="M170,225 L205,225 L225,250 L245,225 L285,225 A65,55 0 1,1 170,225 Z" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <text x="195" y="295" fill="#0369A1" fontSize="12" fontWeight="700">Enzyme</text>
          {/* Arrow 1 */}
          <line x1="295" y1="240" x2="328" y2="240" stroke="#334155" strokeWidth="3" />
          <polygon points="326,234 338,240 326,246" fill="#334155" />
          {/* ES Complex */}
          <path d="M342,225 L368,225 L385,248 L402,225 L438,225 A58,50 0 1,1 342,225 Z" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <polygon points="362,188 408,188 408,225 400,225 385,245 370,225 362,225" fill="#FDE047" stroke="#CA8A04" strokeWidth="2.5" />
          <text x="348" y="300" fill="#1E3A8A" fontSize="12" fontWeight="700">ES Complex</text>
          {/* Arrow 2 */}
          <line x1="452" y1="240" x2="488" y2="240" stroke="#334155" strokeWidth="3" />
          <polygon points="486,234 498,240 486,246" fill="#334155" />
          {/* Unchanged Enzyme + 2 Products */}
          <path d="M510,245 L535,245 L555,268 L575,245 L610,245 A55,46 0 1,1 510,245 Z" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <rect x="605" y="155" width="38" height="28" rx="6" fill="#86EFAC" stroke="#15803D" strokeWidth="2" />
          <rect x="652" y="180" width="38" height="28" rx="6" fill="#A7F3D0" stroke="#047857" strokeWidth="2" />
          <text x="595" y="145" fill="#166534" fontSize="12" fontWeight="700">Products</text>

          {/* Bottom Chart: Activation Energy */}
          <text x="65" y="348" fill="#0F172A" fontSize="13" fontWeight="700">2. Effect on Activation Energy (Ea)</text>
          <line x1="120" y1="468" x2="640" y2="468" stroke="#334155" strokeWidth="2.5" />
          <line x1="120" y1="365" x2="120" y2="468" stroke="#334155" strokeWidth="2.5" />
          <path d="M135,430 C240,430 295,355 380,355 C465,355 510,452 620,452" fill="none" stroke="#DC2626" strokeWidth="3" strokeDasharray="6 4" />
          <path d="M135,430 C240,430 295,395 380,395 C465,395 510,452 620,452" fill="none" stroke="#059669" strokeWidth="3.5" />
          <text x="410" y="372" fill="#B91C1C" fontSize="11" fontWeight="700">Without Enzyme (High Ea)</text>
          <text x="415" y="422" fill="#047857" fontSize="11" fontWeight="700">With Enzyme (Lower Ea)</text>
        </g>
      )}

      {diagram.renderType === 'nephron' && (
        <g>
          {/* Bowman's Capsule & Glomerulus */}
          <path d="M195,125 A45,45 0 1,0 195,210" fill="#FEF3C7" stroke="#D97706" strokeWidth="4" />
          <circle cx="170" cy="167" r="24" fill="#FCA5A5" stroke="#DC2626" strokeWidth="2.5" />
          <path d="M155,160 Q170,150 182,167 Q168,180 156,170" fill="none" stroke="#991B1B" strokeWidth="2.5" />
          <line x1="90" y1="145" x2="150" y2="155" stroke="#DC2626" strokeWidth="5" />
          {/* PCT -> Loop of Henle -> DCT */}
          <path
            d="M195,167 Q250,130 295,170 Q335,200 345,255 L345,380 A40,40 0 0,0 425,380 L425,245 Q445,145 505,175 Q550,200 595,180"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="16"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M195,167 Q250,130 295,170 Q335,200 345,255 L345,380 A40,40 0 0,0 425,380 L425,245 Q445,145 505,175 Q550,200 595,180"
            fill="none"
            stroke="#FFFBEB"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Collecting Duct */}
          <rect x="600" y="130" width="28" height="325" rx="8" fill="#FDE68A" stroke="#B45309" strokeWidth="3" />
          <line x1="595" y1="180" x2="602" y2="180" stroke="#B45309" strokeWidth="8" />
          <text x="115" y="102" fill="#991B1B" fontSize="12" fontWeight="700">1. Filtration</text>
          <text x="255" y="118" fill="#B45309" fontSize="12" fontWeight="700">2. Reabsorption (PCT)</text>
          <text x="330" y="455" fill="#92400E" fontSize="12" fontWeight="700">Loop of Henle (Cortex → Medulla)</text>
          <text x="452" y="128" fill="#0369A1" fontSize="12" fontWeight="700">3. Secretion (DCT)</text>
          <text x="560" y="476" fill="#92400E" fontSize="12" fontWeight="700">To Renal Pelvis ↓</text>
        </g>
      )}

      {diagram.renderType === 'reflex-arc' && (
        <g>
          {/* Spinal Cord Cross-section */}
          <ellipse cx="555" cy="255" rx="125" ry="155" fill="#F1F5F9" stroke="#475569" strokeWidth="3" />
          {/* Butterfly Gray Matter */}
          <path
            d="M520,165 Q545,215 555,215 Q565,215 590,165 Q615,215 585,255 Q615,295 590,345 Q565,295 555,295 Q545,295 520,345 Q495,295 525,255 Q495,215 520,165 Z"
            fill="#CBD5E1"
            stroke="#64748B"
            strokeWidth="2.5"
          />
          <text x="495" y="92" fill="#0F172A" fontSize="13" fontWeight="700">Spinal Cord (CNS)</text>
          {/* Skin Receptor */}
          <rect x="75" y="120" width="90" height="72" rx="12" fill="#FECDD3" stroke="#E11D48" strokeWidth="2.5" />
          <text x="88" y="110" fill="#9F1239" fontSize="12" fontWeight="700">Hot Stimulus</text>
          {/* Sensory Neuron (Dorsal Root) */}
          <path d="M165,155 Q335,140 520,195" fill="none" stroke="#0284C7" strokeWidth="4" />
          <circle cx="335" cy="146" r="14" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <text x="275" y="122" fill="#0369A1" fontSize="11" fontWeight="700">Dorsal Root Ganglion</text>
          {/* Interneuron */}
          <line x1="520" y1="195" x2="525" y2="310" stroke="#7C3AED" strokeWidth="4.5" strokeDasharray="5 3" />
          {/* Motor Neuron (Ventral Root) */}
          <path d="M525,310 Q345,355 175,365" fill="none" stroke="#059669" strokeWidth="4" />
          {/* Effector Muscle */}
          <ellipse cx="125" cy="365" rx="58" ry="34" fill="#FCA5A5" stroke="#B91C1C" strokeWidth="2.5" />
          <text x="86" y="420" fill="#991B1B" fontSize="12" fontWeight="700">Effector (Contracts)</text>
        </g>
      )}

      {diagram.renderType === 'flower-reproduction' && (
        <g>
          {/* Pedicel & Receptacle */}
          <rect x="366" y="400" width="28" height="75" fill="#22C55E" stroke="#15803D" strokeWidth="2.5" />
          <ellipse cx="380" cy="395" rx="55" ry="20" fill="#4ADE80" stroke="#15803D" strokeWidth="2.5" />
          {/* Sepals */}
          <path d="M335,392 Q265,415 235,365 Q285,368 335,382 Z" fill="#16A34A" stroke="#14532D" strokeWidth="2" />
          <path d="M425,392 Q495,415 525,365 Q475,368 425,382 Z" fill="#16A34A" stroke="#14532D" strokeWidth="2" />
          {/* Petals */}
          <path d="M335,382 C205,345 140,185 235,120 C295,135 335,235 350,350 Z" fill="#FBCFE8" fillOpacity="0.85" stroke="#DB2777" strokeWidth="2.5" />
          <path d="M425,382 C555,345 620,185 525,120 C465,135 425,235 410,350 Z" fill="#FBCFE8" fillOpacity="0.85" stroke="#DB2777" strokeWidth="2.5" />
          {/* Stamens (Filaments + Anthers) */}
          <path d="M342,355 Q285,265 245,180" fill="none" stroke="#CA8A04" strokeWidth="4" />
          <ellipse cx="242" cy="172" rx="18" ry="10" transform="rotate(-25 242 172)" fill="#FACC15" stroke="#854D0E" strokeWidth="2" />
          <path d="M418,355 Q475,265 515,180" fill="none" stroke="#CA8A04" strokeWidth="4" />
          <ellipse cx="518" cy="172" rx="18" ry="10" transform="rotate(25 518 172)" fill="#FACC15" stroke="#854D0E" strokeWidth="2" />
          {/* Central Carpel (Stigma, Style, Ovary, Ovules) */}
          <ellipse cx="380" cy="340" rx="46" ry="52" fill="#BBF7D0" stroke="#15803D" strokeWidth="3" />
          <rect x="368" y="140" width="24" height="158" rx="8" fill="#86EFAC" stroke="#15803D" strokeWidth="2.5" />
          <ellipse cx="380" cy="132" rx="30" ry="12" fill="#4ADE80" stroke="#14532D" strokeWidth="2.5" />
          {[320, 345, 368].map((oy) => (
            <g key={oy}>
              <circle cx="364" cy={oy} r="7" fill="#FEF08A" stroke="#A16207" strokeWidth="1.5" />
              <circle cx="396" cy={oy} r="7" fill="#FEF08A" stroke="#A16207" strokeWidth="1.5" />
            </g>
          ))}
        </g>
      )}

      {diagram.renderType === 'dna-helix' && (
        <g>
          {/* Double Helix Strands */}
          <path
            d="M175,105 C265,165 325,185 325,225 C325,265 175,305 175,350 C175,395 265,420 325,465"
            fill="none"
            stroke="#0284C7"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path
            d="M325,105 C235,165 175,185 175,225 C175,265 325,305 325,350 C325,395 235,420 175,465"
            fill="none"
            stroke="#4F46E5"
            strokeWidth="8"
            strokeLinecap="round"
          />
          {/* Base Pair Rungs */}
          {[
            [185, 130, 315, '#DC2626', 'A = T'],
            [180, 225, 320, '#DC2626', 'A = T'],
            [210, 275, 290, '#059669', 'G ≡ C'],
            [180, 345, 320, '#059669', 'G ≡ C'],
            [210, 415, 290, '#DC2626', 'T = A'],
          ].map(([x1, y, x2, col, txt], i) => (
            <g key={i}>
              <line x1={Number(x1)} y1={Number(y)} x2={Number(x2)} y2={Number(y)} stroke={String(col)} strokeWidth="4" />
              <rect x="228" y={Number(y) - 10} width="46" height="20" rx="4" fill="#FFFFFF" stroke={String(col)} strokeWidth="1.5" />
              <text x="234" y={Number(y) + 4} fill={String(col)} fontSize="11" fontWeight="700">{txt}</text>
            </g>
          ))}

          {/* Right Zoomed Nucleotide */}
          <rect x="425" y="135" width="275" height="260" rx="16" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="2" />
          <text x="448" y="168" fill="#0F172A" fontSize="13" fontWeight="700">Single Nucleotide Monomer</text>
          <circle cx="485" cy="245" r="24" fill="#FDE047" stroke="#CA8A04" strokeWidth="2.5" />
          <text x="477" y="250" fill="#854D0E" fontSize="13" fontWeight="800">P</text>
          <line x1="509" y1="245" x2="540" y2="265" stroke="#475569" strokeWidth="3" />
          <polygon points="575,235 605,258 594,295 556,295 545,258" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <text x="562" y="275" fill="#0369A1" fontSize="11" fontWeight="700">Sugar</text>
          <line x1="605" y1="258" x2="635" y2="258" stroke="#475569" strokeWidth="3" />
          <rect x="635" y="238" width="48" height="40" rx="8" fill="#FCA5A5" stroke="#DC2626" strokeWidth="2.5" />
          <text x="644" y="263" fill="#991B1B" fontSize="12" fontWeight="700">Base</text>
          <text x="455" y="345" fill="#475569" fontSize="11" fontWeight="600">Purines: A, G | Pyrimidines: T, C</text>
        </g>
      )}

      {diagram.renderType === 'carbon-nitrogen-cycle' && (
        <g>
          <line x1="380" y1="80" x2="380" y2="475" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="6 4" />
          {/* Left: Carbon Cycle */}
          <text x="115" y="95" fill="#047857" fontSize="14" fontWeight="700">1. Carbon Cycle (CO₂)</text>
          <rect x="120" y="120" width="160" height="42" rx="10" fill="#E0F2FE" stroke="#0284C7" strokeWidth="2.5" />
          <text x="148" y="146" fill="#0369A1" fontSize="13" fontWeight="700">Atmospheric CO₂</text>
          <path d="M150,162 L135,280" stroke="#059669" strokeWidth="3.5" />
          <polygon points="129,278 135,292 142,278" fill="#059669" />
          <rect x="75" y="295" width="125" height="48" rx="10" fill="#BBF7D0" stroke="#15803D" strokeWidth="2.5" />
          <text x="90" y="324" fill="#14532D" fontSize="12" fontWeight="700">Green Plants</text>
          <rect x="225" y="295" width="125" height="48" rx="10" fill="#FDE68A" stroke="#B45309" strokeWidth="2.5" />
          <text x="235" y="324" fill="#78350F" fontSize="11" fontWeight="700">Respiration / Fuel</text>
          <path d="M265,295 L250,175" stroke="#DC2626" strokeWidth="3.5" />
          <polygon points="244,178 249,163 257,177" fill="#DC2626" />

          {/* Right: Nitrogen Cycle */}
          <text x="485" y="95" fill="#4338CA" fontSize="14" fontWeight="700">2. Nitrogen Cycle (N₂)</text>
          <rect x="480" y="120" width="170" height="42" rx="10" fill="#E0E7FF" stroke="#4338CA" strokeWidth="2.5" />
          <text x="505" y="146" fill="#312E81" fontSize="13" fontWeight="700">Atmospheric N₂ (78%)</text>
          <path d="M515,162 L495,280" stroke="#4F46E5" strokeWidth="3.5" />
          <polygon points="489,278 495,292 502,278" fill="#4F46E5" />
          <rect x="425" y="295" width="145" height="55" rx="10" fill="#DCFCE7" stroke="#15803D" strokeWidth="2.5" />
          <text x="438" y="318" fill="#14532D" fontSize="11" fontWeight="700">NH₃ → NO₂⁻ → NO₃⁻</text>
          <text x="448" y="335" fill="#166534" fontSize="10" fontWeight="600">(Nitrification)</text>
          <rect x="485" y="395" width="165" height="46" rx="10" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
          <text x="505" y="423" fill="#92400E" fontSize="12" fontWeight="700">Plant &amp; Animal Proteins</text>
          <path d="M615,395 L615,175" stroke="#DC2626" strokeWidth="3.5" strokeDasharray="5 3" />
          <polygon points="609,178 615,163 621,178" fill="#DC2626" />
        </g>
      )}

      {diagram.renderType === 'vernier-micrometer' && (
        <g>
          {/* Top: Vernier Calipers */}
          <text x="70" y="92" fill="#0F172A" fontSize="13" fontWeight="700">1. Vernier Calipers (Least Count = 0.1 mm / 0.01 cm)</text>
          <rect x="130" y="135" width="490" height="42" rx="4" fill="#E2E8F0" stroke="#334155" strokeWidth="2.5" />
          <polygon points="130,135 162,135 162,250 130,210" fill="#CBD5E1" stroke="#334155" strokeWidth="2.5" />
          <polygon points="195,177 225,177 225,250 195,210" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <rect x="195" y="177" width="185" height="42" rx="4" fill="#E0F2FE" stroke="#0284C7" strokeWidth="2.5" />
          {Array.from({ length: 20 }).map((_, i) => (
            <line key={i} x1={165 + i * 20} y1="165" x2={165 + i * 20} y2="177" stroke="#0F172A" strokeWidth="1.5" />
          ))}
          {Array.from({ length: 11 }).map((_, i) => (
            <line key={i} x1={210 + i * 15} y1="177" x2={210 + i * 15} y2="192" stroke="#0369A1" strokeWidth="1.8" />
          ))}

          {/* Bottom: Micrometer Screw Gauge */}
          <text x="70" y="302" fill="#0F172A" fontSize="13" fontWeight="700">2. Micrometer Screw Gauge (Least Count = 0.01 mm)</text>
          <path d="M165,335 C120,335 110,455 215,465 C295,470 335,435 335,385 L305,385 C305,420 265,438 215,435 C155,432 145,365 180,365 Z" fill="#CBD5E1" stroke="#334155" strokeWidth="2.5" />
          <rect x="200" y="352" width="38" height="26" fill="#94A3B8" stroke="#334155" strokeWidth="2" />
          <rect x="285" y="352" width="110" height="26" fill="#E2E8F0" stroke="#334155" strokeWidth="2" />
          {/* Sleeve & Thimble */}
          <rect x="395" y="342" width="150" height="46" fill="#F1F5F9" stroke="#334155" strokeWidth="2.5" />
          <line x1="395" y1="365" x2="545" y2="365" stroke="#0F172A" strokeWidth="2" />
          <rect x="545" y="330" width="110" height="70" rx="6" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="2.5" />
          {[342, 353, 365, 377, 388].map((ty) => (
            <line key={ty} x1="545" y1={ty} x2="568" y2={ty} stroke="#1E3A8A" strokeWidth="2" />
          ))}
        </g>
      )}

      {diagram.renderType === 'kinematics-graphs' && (
        <g>
          <line x1="380" y1="80" x2="380" y2="475" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="6 4" />
          {/* Left: Distance-Time Graph */}
          <text x="95" y="98" fill="#0369A1" fontSize="14" fontWeight="700">1. Distance–Time Graph</text>
          <line x1="90" y1="395" x2="345" y2="395" stroke="#334155" strokeWidth="2.5" />
          <line x1="90" y1="140" x2="90" y2="395" stroke="#334155" strokeWidth="2.5" />
          <polyline points="90,395 225,185 330,185" fill="none" stroke="#0284C7" strokeWidth="4" />
          <text x="165" y="315" fill="#0284C7" fontSize="12" fontWeight="700">Slope = Speed</text>
          <text x="235" y="170" fill="#475569" fontSize="12" fontWeight="700">Rest (v = 0)</text>
          <text x="310" y="418" fill="#334155" fontSize="12" fontWeight="700">Time (t)</text>

          {/* Right: Speed-Time Graph */}
          <text x="445" y="98" fill="#B91C1C" fontSize="14" fontWeight="700">2. Speed–Time Graph</text>
          <line x1="435" y1="395" x2="695" y2="395" stroke="#334155" strokeWidth="2.5" />
          <line x1="435" y1="140" x2="435" y2="395" stroke="#334155" strokeWidth="2.5" />
          <polygon points="435,395 435,330 570,180 665,180 665,395" fill="#FECACA" fillOpacity="0.45" />
          <polyline points="435,330 570,180 665,180" fill="none" stroke="#DC2626" strokeWidth="4" />
          <text x="455" y="218" fill="#B91C1C" fontSize="12" fontWeight="700">Slope = a</text>
          <text x="495" y="365" fill="#991B1B" fontSize="12" fontWeight="700">Shaded Area = Distance (S)</text>
          <text x="655" y="418" fill="#334155" fontSize="12" fontWeight="700">Time (t)</text>
        </g>
      )}

      {diagram.renderType === 'pendulum-shm' && (
        <g>
          <line x1="380" y1="80" x2="380" y2="475" stroke="#CBD5E1" strokeWidth="2" strokeDasharray="6 4" />
          {/* Left: Simple Pendulum */}
          <text x="95" y="98" fill="#0F172A" fontSize="14" fontWeight="700">1. Simple Pendulum SHM</text>
          <rect x="135" y="125" width="160" height="14" rx="4" fill="#334155" />
          <line x1="215" y1="139" x2="215" y2="345" stroke="#64748B" strokeWidth="2" strokeDasharray="5 4" />
          <line x1="215" y1="139" x2="120" y2="290" stroke="#0284C7" strokeWidth="3" />
          <line x1="215" y1="139" x2="310" y2="290" stroke="#94A3B8" strokeWidth="2" strokeDasharray="4 4" />
          <path d="M120,318 Q215,380 310,318" fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeDasharray="5 3" />
          <circle cx="120" cy="290" r="20" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2.5" />
          <circle cx="215" cy="345" r="22" fill="#0284C7" stroke="#0369A1" strokeWidth="2.5" />
          <circle cx="310" cy="290" r="20" fill="#E2E8F0" stroke="#64748B" strokeWidth="2" />
          <text x="206" y="388" fill="#0369A1" fontSize="13" fontWeight="700">O</text>
          <text x="108" y="258" fill="#0369A1" fontSize="13" fontWeight="700">A</text>
          <text x="315" y="258" fill="#475569" fontSize="13" fontWeight="700">B</text>

          {/* Right: Transverse Wave */}
          <text x="435" y="98" fill="#0F172A" fontSize="14" fontWeight="700">2. Transverse Wave (v = fλ)</text>
          <line x1="415" y1="270" x2="705" y2="270" stroke="#475569" strokeWidth="2" strokeDasharray="5 4" />
          <path d="M420,270 Q455,145 490,270 T560,270 T630,270 T700,270" fill="none" stroke="#DC2626" strokeWidth="4" />
          {/* Wavelength bracket */}
          <line x1="455" y1="158" x2="595" y2="158" stroke="#059669" strokeWidth="2.5" />
          <line x1="455" y1="150" x2="455" y2="205" stroke="#059669" strokeWidth="1.5" strokeDasharray="3 3" />
          <line x1="595" y1="150" x2="595" y2="205" stroke="#059669" strokeWidth="1.5" strokeDasharray="3 3" />
          <text x="515" y="148" fill="#047857" fontSize="13" fontWeight="700">λ (Wavelength)</text>
          {/* Amplitude line */}
          <line x1="455" y1="208" x2="455" y2="270" stroke="#2563EB" strokeWidth="2.5" />
          <text x="462" y="242" fill="#1D4ED8" fontSize="12" fontWeight="700">Amplitude</text>
        </g>
      )}

      {diagram.renderType === 'convex-lens-ray' && (
        <g>
          {/* Principal Axis */}
          <line x1="75" y1="265" x2="685" y2="265" stroke="#334155" strokeWidth="2.5" />
          {/* Convex Lens */}
          <ellipse cx="380" cy="265" rx="22" ry="135" fill="#BAE6FD" fillOpacity="0.65" stroke="#0284C7" strokeWidth="3" />
          <line x1="380" y1="115" x2="380" y2="415" stroke="#0284C7" strokeWidth="1.5" strokeDasharray="4 4" />
          {/* 2F, F Markers */}
          {[
            [170, '2F'],
            [275, 'F'],
            [485, 'F'],
            [590, '2F'],
          ].map(([x, lbl]) => (
            <g key={`${x}-${lbl}`}>
              <circle cx={Number(x)} cy="265" r="4" fill="#0F172A" />
              <text x={Number(x) - 8} y="286" fill="#0F172A" fontSize="12" fontWeight="700">{lbl}</text>
            </g>
          ))}
          {/* Object Beyond 2F */}
          <line x1="145" y1="265" x2="145" y2="190" stroke="#15803D" strokeWidth="4.5" />
          <polygon points="139,192 145,176 151,192" fill="#15803D" />
          {/* Incident & Refracted Rays */}
          <polyline points="145,178 380,178 560,315" fill="none" stroke="#DC2626" strokeWidth="3" />
          <line x1="145" y1="178" x2="560" y2="315" stroke="#2563EB" strokeWidth="2.5" />
          {/* Inverted Real Image */}
          <line x1="560" y1="265" x2="560" y2="315" stroke="#B91C1C" strokeWidth="4.5" />
          <polygon points="554,312 560,326 566,312" fill="#B91C1C" />
          <text x="515" y="352" fill="#991B1B" fontSize="12" fontWeight="700">Real Inverted Image</text>
        </g>
      )}

      {diagram.renderType === 'logic-gates' && (
        <g>
          {/* Left Column: AND, OR, NOT */}
          <text x="70" y="96" fill="#0F172A" fontSize="13" fontWeight="700">Basic Gates</text>
          {/* AND */}
          <line x1="115" y1="142" x2="155" y2="142" stroke="#334155" strokeWidth="2.5" />
          <line x1="115" y1="168" x2="155" y2="168" stroke="#334155" strokeWidth="2.5" />
          <path d="M155,130 L195,130 A25,25 0 0,1 195,180 L155,180 Z" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="2.5" />
          <line x1="220" y1="155" x2="265" y2="155" stroke="#334155" strokeWidth="2.5" />
          <text x="275" y="160" fill="#1E3A8A" fontSize="13" fontWeight="700">AND (A·B)</text>

          {/* OR */}
          <line x1="115" y1="267" x2="162" y2="267" stroke="#334155" strokeWidth="2.5" />
          <line x1="115" y1="293" x2="162" y2="293" stroke="#334155" strokeWidth="2.5" />
          <path d="M152,255 Q172,280 152,305 Q205,305 225,280 Q205,255 152,255 Z" fill="#DCFCE7" stroke="#15803D" strokeWidth="2.5" />
          <line x1="225" y1="280" x2="265" y2="280" stroke="#334155" strokeWidth="2.5" />
          <text x="275" y="285" fill="#166534" fontSize="13" fontWeight="700">OR (A+B)</text>

          {/* NOT */}
          <line x1="115" y1="400" x2="155" y2="400" stroke="#334155" strokeWidth="2.5" />
          <polygon points="155,378 205,400 155,422" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
          <circle cx="212" cy="400" r="6" fill="#FFFFFF" stroke="#D97706" strokeWidth="2.5" />
          <line x1="218" y1="400" x2="265" y2="400" stroke="#334155" strokeWidth="2.5" />
          <text x="275" y="405" fill="#92400E" fontSize="13" fontWeight="700">NOT (Ā)</text>

          {/* Right Column: NAND, NOR & Mini Truth Table */}
          <text x="445" y="96" fill="#0F172A" fontSize="13" fontWeight="700">Universal Gates &amp; Truth Table</text>
          <path d="M485,140 L525,140 A25,25 0 0,1 525,190 L485,190 Z" fill="#E0E7FF" stroke="#4338CA" strokeWidth="2.5" />
          <circle cx="557" cy="165" r="6" fill="#FFFFFF" stroke="#4338CA" strokeWidth="2.5" />
          <text x="580" y="170" fill="#312E81" fontSize="13" fontWeight="700">NAND</text>

          <path d="M482,225 Q502,250 482,275 Q535,275 555,250 Q535,225 482,225 Z" fill="#FCE7F3" stroke="#BE185D" strokeWidth="2.5" />
          <circle cx="562" cy="250" r="6" fill="#FFFFFF" stroke="#BE185D" strokeWidth="2.5" />
          <text x="580" y="255" fill="#9D174D" fontSize="13" fontWeight="700">NOR</text>

          <rect x="445" y="315" width="245" height="125" rx="10" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="2" />
          <text x="462" y="342" fill="#0F172A" fontSize="12" fontWeight="700" fontFamily="IBM Plex Mono, monospace">A  B | AND  OR  NAND</text>
          <text x="462" y="366" fill="#334155" fontSize="12" fontFamily="IBM Plex Mono, monospace">0  0 |  0   0    1</text>
          <text x="462" y="388" fill="#334155" fontSize="12" fontFamily="IBM Plex Mono, monospace">0  1 |  0   1    1</text>
          <text x="462" y="410" fill="#334155" fontSize="12" fontFamily="IBM Plex Mono, monospace">1  0 |  0   1    1</text>
          <text x="462" y="432" fill="#0369A1" fontSize="12" fontWeight="700" fontFamily="IBM Plex Mono, monospace">1  1 |  1   1    0</text>
        </g>
      )}

      {diagram.renderType === 'electrolysis-cell' && (
        <g>
          {/* DC Battery */}
          <line x1="255" y1="105" x2="365" y2="105" stroke="#334155" strokeWidth="3.5" />
          <line x1="395" y1="105" x2="505" y2="105" stroke="#334155" strokeWidth="3.5" />
          <line x1="365" y1="80" x2="365" y2="130" stroke="#DC2626" strokeWidth="5" />
          <line x1="395" y1="92" x2="395" y2="118" stroke="#2563EB" strokeWidth="5" />
          <text x="342" y="88" fill="#DC2626" fontSize="14" fontWeight="800">+</text>
          <text x="405" y="88" fill="#2563EB" fontSize="14" fontWeight="800">−</text>
          {/* Electrolyte Tank */}
          <rect x="175" y="215" width="410" height="225" rx="14" fill="#E0F2FE" fillOpacity="0.65" stroke="#0284C7" strokeWidth="3.5" />
          {/* Anode & Cathode */}
          <line x1="255" y1="105" x2="255" y2="185" stroke="#334155" strokeWidth="3.5" />
          <rect x="235" y="185" width="40" height="190" rx="6" fill="#FCA5A5" stroke="#B91C1C" strokeWidth="2.5" />
          <line x1="505" y1="105" x2="505" y2="185" stroke="#334155" strokeWidth="3.5" />
          <rect x="485" y="185" width="40" height="190" rx="6" fill="#93C5FD" stroke="#1D4ED8" strokeWidth="2.5" />
          <text x="200" y="405" fill="#991B1B" fontSize="12" fontWeight="700">Anode (+) Oxidation</text>
          <text x="445" y="405" fill="#1E40AF" fontSize="12" fontWeight="700">Cathode (−) Reduction</text>
          {/* Ion Migration */}
          <circle cx="345" cy="295" r="14" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2" />
          <text x="336" y="300" fill="#991B1B" fontSize="12" fontWeight="700">A⁻</text>
          <line x1="328" y1="295" x2="292" y2="295" stroke="#DC2626" strokeWidth="2.5" />
          <circle cx="415" cy="335" r="14" fill="#DBEAFE" stroke="#2563EB" strokeWidth="2" />
          <text x="405" y="340" fill="#1E40AF" fontSize="12" fontWeight="700">C⁺</text>
          <line x1="432" y1="335" x2="472" y2="335" stroke="#2563EB" strokeWidth="2.5" />
        </g>
      )}

      {diagram.renderType === 'solvay-haber' && (
        <g>
          {/* Ammoniating Tower */}
          <rect x="95" y="140" width="160" height="90" rx="12" fill="#E0F2FE" stroke="#0284C7" strokeWidth="2.5" />
          <text x="115" y="178" fill="#0369A1" fontSize="12" fontWeight="700">Ammoniating Tower</text>
          <text x="122" y="198" fill="#0C4A6E" fontSize="11">Brine (NaCl) + NH₃</text>
          {/* Arrow */}
          <line x1="255" y1="185" x2="310" y2="225" stroke="#334155" strokeWidth="3" />
          {/* Carbonating Solvay Tower */}
          <rect x="310" y="140" width="140" height="230" rx="14" fill="#DCFCE7" stroke="#15803D" strokeWidth="3" />
          <text x="330" y="215" fill="#14532D" fontSize="13" fontWeight="700">Carbonating</text>
          <text x="345" y="235" fill="#14532D" fontSize="13" fontWeight="700">Tower</text>
          <text x="325" y="295" fill="#166534" fontSize="11" fontWeight="600">Precipitates NaHCO₃</text>
          {/* Calciner */}
          <line x1="450" y1="185" x2="505" y2="185" stroke="#334155" strokeWidth="3" />
          <rect x="505" y="140" width="170" height="90" rx="12" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
          <text x="530" y="175" fill="#92400E" fontSize="12" fontWeight="700">Calciner (Heat)</text>
          <text x="520" y="198" fill="#78350F" fontSize="11" fontWeight="700">Yields Na₂CO₃ (Soda Ash)</text>
          {/* Ammonia Recovery */}
          <line x1="450" y1="335" x2="505" y2="365" stroke="#334155" strokeWidth="3" />
          <rect x="505" y="320" width="170" height="90" rx="12" fill="#E0E7FF" stroke="#4338CA" strokeWidth="2.5" />
          <text x="522" y="355" fill="#312E81" fontSize="12" fontWeight="700">NH₃ Recovery</text>
          <text x="520" y="378" fill="#3730A3" fontSize="11">NH₄Cl + Ca(OH)₂ → NH₃</text>
          <path d="M505,390 Q245,445 175,235" fill="none" stroke="#4338CA" strokeWidth="2.5" strokeDasharray="6 4" />
        </g>
      )}

      {diagram.renderType === 'venn-sets' && (
        <g>
          {/* Left: Overlapping Venn A & B */}
          <text x="85" y="96" fill="#0F172A" fontSize="13" fontWeight="700">1. Set Operations in Universal Set U</text>
          <rect x="85" y="120" width="275" height="235" rx="12" fill="#F8FAFC" stroke="#334155" strokeWidth="2.5" />
          <text x="98" y="142" fill="#334155" fontSize="13" fontWeight="700">U</text>
          <circle cx="185" cy="235" r="70" fill="#BAE6FD" fillOpacity="0.65" stroke="#0284C7" strokeWidth="2.5" />
          <circle cx="255" cy="235" r="70" fill="#FDE68A" fillOpacity="0.6" stroke="#D97706" strokeWidth="2.5" />
          <text x="140" y="185" fill="#0369A1" fontSize="14" fontWeight="800">A</text>
          <text x="285" y="185" fill="#B45309" fontSize="14" fontWeight="800">B</text>
          <text x="198" y="240" fill="#0F172A" fontSize="12" fontWeight="700">A ∩ B</text>

          {/* Right: De Morgan's Law Complement */}
          <text x="415" y="96" fill="#0F172A" fontSize="13" fontWeight="700">2. De Morgan: (A ∪ B)′ = A′ ∩ B′</text>
          <rect x="415" y="120" width="275" height="235" rx="12" fill="#A7F3D0" stroke="#047857" strokeWidth="2.5" />
          <text x="428" y="142" fill="#064E3B" fontSize="13" fontWeight="700">U (Shaded = Complement)</text>
          <circle cx="515" cy="235" r="65" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2.5" />
          <circle cx="585" cy="235" r="65" fill="#FFFFFF" stroke="#D97706" strokeWidth="2.5" />
          <text x="495" y="240" fill="#0369A1" fontSize="13" fontWeight="700">A</text>
          <text x="595" y="240" fill="#B45309" fontSize="13" fontWeight="700">B</text>
          <text x="145" y="405" fill="#0F172A" fontSize="12" fontWeight="700">n(A ∪ B) = n(A) + n(B) − n(A ∩ B)</text>
        </g>
      )}

      {diagram.renderType === 'trigonometry-ratios' && (
        <g>
          {/* Left: Right Triangle */}
          <text x="85" y="96" fill="#0F172A" fontSize="13" fontWeight="700">1. Right-Angled Triangle Ratios</text>
          <polygon points="105,355 315,355 315,165" fill="#FEF3C7" fillOpacity="0.6" stroke="#B45309" strokeWidth="3" />
          <rect x="295" y="335" width="20" height="20" fill="none" stroke="#0F172A" strokeWidth="2" />
          <text x="135" y="344" fill="#0F172A" fontSize="14" fontWeight="700">θ</text>
          <text x="180" y="378" fill="#92400E" fontSize="13" fontWeight="700">Base (B)</text>
          <text x="325" y="265" fill="#92400E" fontSize="13" fontWeight="700">Perpendicular (P)</text>
          <text x="145" y="238" fill="#DC2626" fontSize="13" fontWeight="800">Hypotenuse (H)</text>
          <text x="95" y="418" fill="#0369A1" fontSize="12" fontWeight="700">sin θ = P/H  |  cos θ = B/H  |  tan θ = P/B</text>

          {/* Right: ASTC Unit Circle */}
          <text x="445" y="96" fill="#0F172A" fontSize="13" fontWeight="700">2. ASTC Unit Circle &amp; Quadrants</text>
          <circle cx="555" cy="245" r="98" fill="#E0F2FE" fillOpacity="0.45" stroke="#0284C7" strokeWidth="2.5" />
          <line x1="440" y1="245" x2="670" y2="245" stroke="#334155" strokeWidth="2" />
          <line x1="555" y1="130" x2="555" y2="360" stroke="#334155" strokeWidth="2" />
          <text x="588" y="205" fill="#047857" fontSize="13" fontWeight="700">Q-I: ALL +</text>
          <text x="468" y="205" fill="#1D4ED8" fontSize="13" fontWeight="700">Q-II: sin +</text>
          <text x="468" y="295" fill="#B45309" fontSize="13" fontWeight="700">Q-III: tan +</text>
          <text x="585" y="295" fill="#9333EA" fontSize="13" fontWeight="700">Q-IV: cos +</text>
          <text x="470" y="418" fill="#991B1B" fontSize="12" fontWeight="700">Identity: sin²θ + cos²θ = 1</text>
        </g>
      )}

      {diagram.renderType === 'network-topologies' && (
        <g>
          {/* Star (Top Left) */}
          <rect x="65" y="95" width="285" height="175" rx="12" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
          <text x="82" y="118" fill="#0369A1" fontSize="13" fontWeight="700">Star Topology</text>
          <rect x="175" y="170" width="40" height="30" rx="6" fill="#0284C7" />
          {[
            [125, 145],
            [265, 145],
            [125, 235],
            [265, 235],
          ].map(([nx, ny], i) => (
            <g key={i}>
              <line x1="195" y1="185" x2={nx} y2={ny} stroke="#475569" strokeWidth="2.5" />
              <circle cx={nx} cy={ny} r="12" fill="#BAE6FD" stroke="#0284C7" strokeWidth="2" />
            </g>
          ))}

          {/* Bus (Top Right) */}
          <rect x="410" y="95" width="285" height="175" rx="12" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
          <text x="427" y="118" fill="#15803D" fontSize="13" fontWeight="700">Bus Topology</text>
          <line x1="445" y1="185" x2="665" y2="185" stroke="#15803D" strokeWidth="5" />
          <rect x="440" y="176" width="8" height="18" fill="#DC2626" />
          <rect x="662" y="176" width="8" height="18" fill="#DC2626" />
          {[485, 555, 625].map((bx, i) => (
            <g key={i}>
              <line x1={bx} y1="185" x2={bx} y2={i % 2 === 0 ? 148 : 225} stroke="#334155" strokeWidth="2.5" />
              <circle cx={bx} cy={i % 2 === 0 ? 148 : 225} r="12" fill="#BBF7D0" stroke="#15803D" strokeWidth="2" />
            </g>
          ))}

          {/* Ring (Bottom Left) */}
          <rect x="65" y="290" width="285" height="175" rx="12" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
          <text x="82" y="313" fill="#B45309" fontSize="13" fontWeight="700">Ring Topology</text>
          <circle cx="195" cy="382" r="52" fill="none" stroke="#D97706" strokeWidth="3.5" />
          {[
            [195, 330],
            [247, 382],
            [195, 434],
            [143, 382],
          ].map(([rx, ry], i) => (
            <circle key={i} cx={rx} cy={ry} r="12" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          ))}

          {/* Mesh (Bottom Right) */}
          <rect x="410" y="290" width="285" height="175" rx="12" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
          <text x="427" y="313" fill="#4338CA" fontSize="13" fontWeight="700">Mesh Topology</text>
          {[
            [500, 340, 610, 340],
            [500, 340, 500, 425],
            [500, 340, 610, 425],
            [610, 340, 500, 425],
            [610, 340, 610, 425],
            [500, 425, 610, 425],
          ].map(([x1, y1, x2, y2], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#6366F1" strokeWidth="2" />
          ))}
          {[
            [500, 340],
            [610, 340],
            [500, 425],
            [610, 425],
          ].map(([mx, my], i) => (
            <circle key={i} cx={mx} cy={my} r="12" fill="#E0E7FF" stroke="#4338CA" strokeWidth="2" />
          ))}
        </g>
      )}

      {/* Interactive Annotation Hotspots */}
      {diagram.annotations.map((ann, idx) => {
        const active = selectedAnnotationId === ann.id;
        const guessed = guessedAnnotationIds.includes(ann.id);
        return (
          <g
            key={ann.id}
            onClick={() => onSelectAnnotation(ann)}
            style={{ cursor: 'pointer' }}
          >
            <circle
              cx={ann.x}
              cy={ann.y}
              r={active ? 14 : 11}
              fill={guessed ? '#16A34A' : active ? '#0284C7' : '#0F172A'}
              stroke={active ? '#28C7F7' : '#FFFFFF'}
              strokeWidth="2.5"
            />
            <text
              x={ann.x}
              y={ann.y + 4}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="11"
              fontWeight="700"
              fontFamily="IBM Plex Mono, monospace"
            >
              {quizMode && !guessed ? '?' : idx + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
};
