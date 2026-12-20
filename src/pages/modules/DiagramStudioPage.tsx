import React, { useMemo, useRef, useState } from 'react';
import { Award, CheckCircle2, Download, HelpCircle, RotateCcw, Sparkles, XCircle, ZoomIn, ZoomOut } from 'lucide-react';
import { ScientificSvgRenderer } from '../../components/ScientificSvgRenderer';
import { useEdu } from '../../context/EduContext';
import type { DiagramAnnotation, SubjectId } from '../../types/edu';

export const DiagramStudioPage: React.FC = () => {
  const { t, language, diagramNotes, allDiagrams, lowBandwidth, liteMode } = useEdu();
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');
  const [selectedId, setSelectedId] = useState<string>(allDiagrams[0]?.id || 'human-respiratory-system');
  const [selectedAnn, setSelectedAnn] = useState<DiagramAnnotation | null>(allDiagrams[0]?.annotations[0] || null);
  const [loadedDiagramIds, setLoadedDiagramIds] = useState<Record<string, boolean>>({});
  const [zoom, setZoom] = useState(1);
  const [aiExplain, setAiExplain] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // Interactive Label Quiz Mode
  const [quizMode, setQuizMode] = useState(false);
  const [quizTargetIdx, setQuizTargetIdx] = useState(0);
  const [guessedIds, setGuessedIds] = useState<string[]>([]);
  const [quizFeedback, setQuizFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [quizScore, setQuizScore] = useState(0);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const filtered = useMemo(
    () => allDiagrams.filter((d) => subjectFilter === 'all' || d.subject === subjectFilter),
    [allDiagrams, subjectFilter]
  );

  const activeDiagram = useMemo(
    () => filtered.find((d) => d.id === selectedId) || filtered[0] || allDiagrams[0],
    [allDiagrams, filtered, selectedId]
  );

  const activeAdminNotes = useMemo(
    () => diagramNotes.filter((n) => n.diagramId === activeDiagram.id),
    [diagramNotes, activeDiagram.id]
  );

  const quizTarget = quizMode ? activeDiagram.annotations[quizTargetIdx] || null : null;

  function selectDiagram(id: string) {
    setSelectedId(id);
    const found = allDiagrams.find((d) => d.id === id);
    setSelectedAnn(found?.annotations[0] || null);
    setZoom(1);
    setAiExplain('');
    setQuizMode(false);
    setQuizTargetIdx(0);
    setGuessedIds([]);
    setQuizFeedback(null);
    setQuizScore(0);
  }

  function startLabelQuiz() {
    setQuizMode(true);
    setQuizTargetIdx(0);
    setGuessedIds([]);
    setQuizFeedback(null);
    setQuizScore(0);
  }

  function handleMarkerClick(ann: DiagramAnnotation) {
    if (!quizMode) {
      setSelectedAnn(ann);
      return;
    }
    if (!quizTarget) return;

    if (ann.id === quizTarget.id) {
      const nextGuessed = guessedIds.includes(ann.id) ? guessedIds : [...guessedIds, ann.id];
      setGuessedIds(nextGuessed);
      setQuizScore((s) => s + 1);
      setSelectedAnn(ann);
      setQuizFeedback({
        ok: true,
        text: `Correct! That marker is ${ann.label}. ${ann.description}`,
      });
      if (quizTargetIdx + 1 < activeDiagram.annotations.length) {
        setQuizTargetIdx((idx) => idx + 1);
      }
    } else {
      setQuizFeedback({
        ok: false,
        text: `Not quite — that marker is ${ann.label}. Try locating "${quizTarget.label}".`,
      });
    }
  }

  function downloadSvg() {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgRef.current);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDiagram.id}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadPng() {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgRef.current);
    const img = new Image();
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1520;
      canvas.height = 1040;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${activeDiagram.id}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  async function askAiAboutDiagram() {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `Explain the scientific diagram "${activeDiagram.title}" (${activeDiagram.chapterTitle}) for Sindh Board exam drawing & labeling marks. Highlight key structures: ${activeDiagram.annotations.map((a) => a.label).join(', ')}.`,
          classLevel: activeDiagram.classLevel,
          subject: activeDiagram.subject,
          style: 'long',
          language,
        }),
      });
      const data = await res.json();
      setAiExplain(data.text || data.error || activeDiagram.summary);
    } catch {
      setAiExplain('Unable to reach AI Tutor while offline. Check internet connectivity and retry.');
    }
    setAiLoading(false);
  }

  const quizDone = quizMode && guessedIds.length === activeDiagram.annotations.length;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{t('diagrams')}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Explore {allDiagrams.length} interactive scientific diagrams, zoom in, test yourself in Label Quiz mode, or export SVG/PNG.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
          {(['all', 'biology', 'physics', 'chemistry', 'mathematics', 'computer-science'] as const).map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => {
                setSubjectFilter(sub);
                const firstMatch = allDiagrams.find((d) => sub === 'all' || d.subject === sub);
                if (firstMatch) selectDiagram(firstMatch.id);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${
                subjectFilter === sub
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {sub === 'all' ? t('allSubjects') : t(sub)}
            </button>
          ))}
        </div>
      </div>

      {/* Diagram Selector Strip */}
      <div className="flex flex-wrap gap-2">
        {filtered.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => selectDiagram(d.id)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeDiagram.id === d.id
                ? 'border-[#28C7F7] bg-[#28C7F7] text-[#07111F]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-slate-200'
            }`}
          >
            {language === 'ur' ? d.titleUr : d.title}
          </button>
        ))}
      </div>

      {/* Two-Zone Educational Stage */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.2).toFixed(1))))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold"
              >
                <ZoomIn className="h-3.5 w-3.5" />
                <span>{t('zoomIn')}</span>
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(1))))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold"
              >
                <ZoomOut className="h-3.5 w-3.5" />
                <span>{t('zoomOut')}</span>
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{Math.round(zoom * 100)}%</span>
              </button>

              <button
                type="button"
                onClick={() => (quizMode ? setQuizMode(false) : startLabelQuiz())}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  quizMode
                    ? 'bg-amber-500 text-slate-950'
                    : 'border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-[#28C7F7]'
                }`}
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>{quizMode ? 'Exit Label Quiz' : 'Label Quiz Mode'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={downloadSvg}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('downloadSvg')}</span>
              </button>
              <button
                type="button"
                onClick={downloadPng}
                className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('downloadPng')}</span>
              </button>
            </div>
          </div>

          {quizMode && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                  {quizDone
                    ? `Completed! You identified all ${activeDiagram.annotations.length} structures!`
                    : `Tap the "?" hotspot matching: ${quizTarget?.label}`}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Progress: {guessedIds.length} / {activeDiagram.annotations.length} parts · Correct taps: {quizScore}
                </p>
              </div>
              {quizDone && (
                <button
                  type="button"
                  onClick={startLabelQuiz}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950"
                >
                  <Award className="h-3.5 w-3.5" />
                  <span>Replay Label Quiz</span>
                </button>
              )}
            </div>
          )}

          {quizMode && quizFeedback && (
            <div
              className={`rounded-xl border p-2.5 text-xs flex items-center gap-2 ${
                quizFeedback.ok
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              }`}
            >
              {quizFeedback.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
              <span>{quizFeedback.text}</span>
            </div>
          )}

          <div className="overflow-auto rounded-xl border border-slate-200 bg-slate-50 dark:border-navy-soft p-2">
            {(lowBandwidth || liteMode) && !loadedDiagramIds[activeDiagram.id] ? (
              <div className="flex flex-col items-center justify-center gap-3 py-16 px-4 text-center">
                <p className="text-sm font-semibold text-navy dark:text-[#F1F6F7]">
                  {liteMode ? 'Diagram hidden in Lite mode' : 'Diagram paused for slow internet'}
                </p>
                <p className="text-xs text-muted dark:text-[#9FB2C2]">
                  {language === 'ur' ? activeDiagram.titleUr : activeDiagram.title}
                </p>
                <button
                  type="button"
                  onClick={() => setLoadedDiagramIds((prev) => ({ ...prev, [activeDiagram.id]: true }))}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-saffron px-4 py-2 text-xs font-bold text-navy hover:bg-saffron-hover"
                >
                  {liteMode ? 'Show this diagram' : t('loadDiagramTap')}
                </button>
              </div>
            ) : (
              <div style={{ transform: `scale(${zoom})`, transformOrigin: 'center top', transition: lowBandwidth || liteMode ? 'none' : 'transform 150ms ease' }}>
                <ScientificSvgRenderer
                  diagram={activeDiagram}
                  selectedAnnotationId={selectedAnn?.id || null}
                  onSelectAnnotation={handleMarkerClick}
                  svgRef={svgRef}
                  quizMode={quizMode}
                  guessedAnnotationIds={guessedIds}
                />
              </div>
            )}
          </div>
        </div>

        {/* Concept & Annotation Deck */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div>
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">{activeDiagram.chapterTitle}</p>
            <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
              {language === 'ur' ? activeDiagram.titleUr : activeDiagram.title}
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{activeDiagram.summary}</p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              {quizMode ? 'Identified Structures' : 'Labeled Parts (Click to inspect)'}
            </p>
            {activeDiagram.annotations.map((ann, idx) => {
              const hiddenInQuiz = quizMode && !guessedIds.includes(ann.id);
              return (
                <button
                  key={ann.id}
                  type="button"
                  disabled={quizMode}
                  onClick={() => setSelectedAnn(ann)}
                  className={`w-full rounded-xl border p-3 text-start text-xs transition-colors ${
                    selectedAnn?.id === ann.id && !hiddenInQuiz
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <p className="font-bold text-slate-900 dark:text-white">
                    {hiddenInQuiz ? `?. Hidden Structure (Tap diagram)` : `${idx + 1}. ${ann.label}`}
                  </p>
                  {!hiddenInQuiz && <p className="mt-1 text-slate-600 dark:text-slate-300">{ann.description}</p>}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2">
            <p className="text-xs font-bold">Exam Key Takeaways</p>
            <ul className="list-disc ps-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {activeDiagram.keyTakeaways.map((kt) => (
                <li key={kt}>{kt}</li>
              ))}
            </ul>

            {activeAdminNotes.length > 0 && (
              <div className="mt-2 space-y-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-[#28C7F7]">
                  Educator Study Notes
                </p>
                {activeAdminNotes.map((note) => (
                  <div key={note.id} className="text-xs">
                    <p className="font-semibold text-slate-900 dark:text-white">{note.title}</p>
                    <p className="text-slate-600 dark:text-slate-300">{note.content}</p>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={aiLoading}
              onClick={askAiAboutDiagram}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#28C7F7] px-3 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{aiLoading ? 'Generating Explanation...' : 'AI Explain Diagram for Exams'}</span>
            </button>
            {aiExplain && (
              <div className="rounded-xl border border-indigo-500/30 bg-indigo-50/50 p-3 text-xs whitespace-pre-line dark:bg-indigo-950/30">
                {aiExplain}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
