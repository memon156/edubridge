import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Circle, ClipboardCheck, Clock, ExternalLink, Eye, FileSpreadsheet, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ConceptVisualizer } from '../../components/ConceptVisualizer';
import { SaveOfflineButton } from '../../components/SaveOfflineButton';
import { ScientificSvgRenderer } from '../../components/ScientificSvgRenderer';
import { useEdu } from '../../context/EduContext';
import { CURATED_STUDY_NOTES } from '../../data/studyNotes';
import { getChapterTos, getSubjectTos } from '../../data/syllabusTos';
import type { ClassLevel, DiagramAnnotation, SubjectId } from '../../types/edu';

export const SubjectsPage: React.FC = () => {
  const {
    t,
    allSubjects,
    allChapters,
    allDiagrams,
    completedChapterIds,
    inProgressChapterIds,
    toggleChapterCompleted,
    toggleChapterInProgress,
    recordRecentOpened,
    language,
    chapterResources,
    gamificationConfig,
    lowBandwidth,
  } = useEdu();
  const [classFilter, setClassFilter] = useState<'all' | ClassLevel>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');
  const [expandedVisualId, setExpandedVisualId] = useState<string | null>(null);
  const [previewAnn, setPreviewAnn] = useState<DiagramAnnotation | null>(null);
  const [showTosPanel, setShowTosPanel] = useState(false);
  const navigate = useNavigate();

  const availableSubjects = useMemo(() => {
    if (classFilter === 'all') return allSubjects;
    return allSubjects.filter((s) => s.classLevels.includes(classFilter));
  }, [allSubjects, classFilter]);

  const activeTos = useMemo(() => {
    if (subjectFilter === 'all') return null;
    const effectiveClass: ClassLevel =
      classFilter !== 'all'
        ? classFilter
        : subjectFilter === 'pakistan-studies'
        ? '10'
        : '9';
    return getSubjectTos(effectiveClass, subjectFilter);
  }, [classFilter, subjectFilter]);

  const filtered = useMemo(() => {
    return allChapters.filter((c) => {
      if (classFilter !== 'all' && c.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && c.subject !== subjectFilter) return false;
      return true;
    });
  }, [allChapters, classFilter, subjectFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
            Chapter-Wise Sindh Board Learning Paths
          </h2>
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
            Complete chapters (+{gamificationConfig.xpPerChapter} XP each), inspect interactive science visuals, and jump straight into solved Q&amp;A or practice tests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0D1B2D]">
            {(['all', '9', '10'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setClassFilter(lvl);
                  if (lvl !== 'all' && subjectFilter !== 'all') {
                    const valid = allSubjects.some((s) => s.id === subjectFilter && s.classLevels.includes(lvl));
                    if (!valid) setSubjectFilter('all');
                  }
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  classFilter === lvl
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                    : 'text-slate-600 dark:text-[#A8B7CA]'
                }`}
              >
                {lvl === 'all' ? t('allClasses') : lvl === '9' ? t('class9') : t('class10')}
              </button>
            ))}
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'all' | SubjectId)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
          >
            <option value="all">{t('allSubjects')}</option>
            {availableSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeTos && (
        <div className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-5 dark:bg-[#0D1B2D] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-[#28C7F7] flex flex-wrap items-center gap-1.5">
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Table of Specifications (ToS) — Class {activeTos.classLevel} {t(activeTos.subject)}</span>
                {activeTos.isEstimated && (
                  <span className="rounded border border-amber-500/45 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-amber-800 dark:text-amber-300">
                    {t('estimatedWeightageNotice')}
                  </span>
                )}
              </p>
              <p className="text-xs text-slate-600 dark:text-[#A8B7CA] mt-0.5">
                {activeTos.boardAuthority} · Total: {activeTos.totalMarks} Marks ({activeTos.theoryMarks} Theory{activeTos.practicalMarks > 0 ? ` + ${activeTos.practicalMarks} Practical` : ''}) · {activeTos.examDuration}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTosPanel((v) => !v)}
                className="rounded-lg border border-sky-500/40 bg-white dark:bg-[#12243A] px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-[#28C7F7]"
              >
                {showTosPanel ? 'Hide Paper Blueprint' : 'View ToS & Paper Blueprint'}
              </button>
              <button
                type="button"
                onClick={() => navigate('/app/intelligence')}
                className="rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
              >
                Full ToS Matrix →
              </button>
            </div>
          </div>

          {showTosPanel && (
            <div className="grid gap-3 md:grid-cols-4 pt-2 border-t border-sky-500/20 text-xs">
              <div className="rounded-xl bg-white p-3 dark:bg-[#12243A] border border-slate-200 dark:border-[#1E3554]">
                <p className="font-bold text-slate-900 dark:text-white">{activeTos.sectionA.title}</p>
                <p className="font-mono text-sky-600 dark:text-[#28C7F7] font-bold mt-0.5">{activeTos.sectionA.marks} Marks ({activeTos.sectionA.pct}%)</p>
                <p className="text-slate-500 dark:text-[#A8B7CA] mt-1">{activeTos.sectionA.detail}</p>
              </div>
              <div className="rounded-xl bg-white p-3 dark:bg-[#12243A] border border-slate-200 dark:border-[#1E3554]">
                <p className="font-bold text-slate-900 dark:text-white">{activeTos.sectionB.title}</p>
                <p className="font-mono text-sky-600 dark:text-[#28C7F7] font-bold mt-0.5">{activeTos.sectionB.marks} Marks ({activeTos.sectionB.pct}%)</p>
                <p className="text-slate-500 dark:text-[#A8B7CA] mt-1">{activeTos.sectionB.detail}</p>
              </div>
              <div className="rounded-xl bg-white p-3 dark:bg-[#12243A] border border-slate-200 dark:border-[#1E3554]">
                <p className="font-bold text-slate-900 dark:text-white">{activeTos.sectionC.title}</p>
                <p className="font-mono text-sky-600 dark:text-[#28C7F7] font-bold mt-0.5">{activeTos.sectionC.marks} Marks ({activeTos.sectionC.pct}%)</p>
                <p className="text-slate-500 dark:text-[#A8B7CA] mt-1">{activeTos.sectionC.detail}</p>
              </div>
              <div className="rounded-xl bg-white p-3 dark:bg-[#12243A] border border-slate-200 dark:border-[#1E3554] space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">SLO Cognitive Split</p>
                <p className="text-slate-600 dark:text-slate-300">Knowledge: <span className="font-mono font-bold">{activeTos.sloDomains.knowledgePct}%</span></p>
                <p className="text-slate-600 dark:text-slate-300">Understanding: <span className="font-mono font-bold">{activeTos.sloDomains.understandingPct}%</span></p>
                <p className="text-slate-600 dark:text-slate-300">Application: <span className="font-mono font-bold">{activeTos.sloDomains.applicationPct}%</span></p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((ch) => {
          const isDone = completedChapterIds.includes(ch.id);
          const isInProgress = !isDone && inProgressChapterIds.includes(ch.id);
          const linkedDiagram = ch.diagramId ? allDiagrams.find((d) => d.id === ch.diagramId) : null;
          const curatedNote = CURATED_STUDY_NOTES.find((n) => n.chapterId === ch.id) || null;
          const resources = chapterResources.filter((r) => r.chapterId === ch.id);
          const chTos = getChapterTos(ch.id);
          const isVisualOpen = expandedVisualId === ch.id;

          return (
            <div
              key={ch.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-500 dark:text-[#A8B7CA]">
                      Class {ch.classLevel} · {ch.subject.toUpperCase()} · Chapter {ch.number}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                      {language === 'ur' ? ch.titleUr : ch.title}
                    </h3>
                    {chTos && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="rounded bg-sky-500/15 px-2 py-0.5 font-mono font-bold text-sky-700 dark:text-[#28C7F7]">
                          ~{chTos.approxMarks} Marks ({chTos.weightagePct}%)
                        </span>
                        <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-medium text-amber-800 dark:text-amber-300">
                          {t('estimatedWeightageNotice')}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-[#0D1B2D] dark:text-[#A8B7CA]">
                          SLO: {chTos.sloFocus.join(' + ')}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => toggleChapterInProgress(ch.id)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          isInProgress
                            ? 'border-[#28C7F7]/50 bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]'
                        }`}
                      >
                        <span>{isInProgress ? 'In Progress' : 'Start'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        toggleChapterCompleted(ch.id);
                        recordRecentOpened({
                          id: ch.id,
                          type: 'chapter',
                          title: ch.title,
                          subtitle: `Class ${ch.classLevel} ${ch.subject.toUpperCase()}`,
                          route: '/app/subjects',
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors shrink-0 ${
                        isDone
                          ? 'border-[#22C55E]/40 bg-[#22C55E]/15 text-[#22C55E]'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]'
                      }`}
                    >
                      {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                      <span>{isDone ? 'Completed' : `Mark Done (+${gamificationConfig.xpPerChapter} XP)`}</span>
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">{ch.summary}</p>

                <ul className="space-y-1 text-xs text-slate-500 dark:text-[#A8B7CA] list-disc ps-4">
                  {ch.keyObjectives.map((obj) => (
                    <li key={obj}>{obj}</li>
                  ))}
                </ul>

                {ch.visualConcept && <ConceptVisualizer concept={ch.visualConcept} />}

                {linkedDiagram && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedVisualId(isVisualOpen ? null : ch.id);
                          setPreviewAnn(linkedDiagram.annotations[0] || null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-[#28C7F7]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>
                          {isVisualOpen
                            ? 'Hide Chapter Diagram'
                            : lowBandwidth
                            ? t('loadDiagramTap')
                            : `Preview Diagram: ${linkedDiagram.title}`}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/app/diagrams')}
                        className="text-xs font-semibold text-slate-500 hover:text-sky-500 dark:text-slate-400"
                      >
                        Open Studio →
                      </button>
                    </div>

                    {isVisualOpen && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-2">
                        <ScientificSvgRenderer
                          diagram={linkedDiagram}
                          selectedAnnotationId={previewAnn?.id || null}
                          onSelectAnnotation={setPreviewAnn}
                        />
                        {previewAnn && (
                          <div className="rounded-lg bg-white p-2.5 text-xs dark:bg-[#12243A]">
                            <p className="font-bold text-slate-900 dark:text-white">{previewAnn.label}</p>
                            <p className="text-slate-600 dark:text-slate-300">{previewAnn.description}</p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {curatedNote && (
                  <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-sky-700 dark:text-[#28C7F7]">
                        STB Chapter Notes PDF ({curatedNote.pageCount} pages)
                      </p>
                      <p className="text-slate-600 dark:text-[#A8B7CA]">{curatedNote.sourceLabel}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/app/notes?note=${encodeURIComponent(curatedNote.id)}`)}
                        className="rounded-lg border border-sky-500/40 px-2.5 py-1 font-semibold text-sky-700 dark:text-[#28C7F7] hover:bg-sky-500/10"
                      >
                        Read Notes
                      </button>
                      <a
                        href={curatedNote.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-2.5 py-1 font-bold text-[#07111F] hover:bg-[#38BDF8]"
                      >
                        <span>Open PDF</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                )}

                {resources.length > 0 && (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <Sparkles className="h-3 w-3" />
                      <span>Educator Chapter Resources</span>
                    </p>
                    {resources.map((res) => (
                      <div key={res.id} className="text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">{res.title}</span>
                          {res.url && (
                            <a
                              href={res.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-sky-600 dark:text-[#28C7F7] hover:underline"
                            >
                              <span>Open</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{res.description}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-[#1E3554] pt-3">
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-[#A8B7CA] font-mono">
                  <Clock className="h-3.5 w-3.5" />
                  {ch.estimatedMinutes} min
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <SaveOfflineButton
                    id={`chapter:${ch.id}`}
                    kind="chapter"
                    title={`Ch ${ch.number}: ${ch.title}`}
                    subject={ch.subject}
                    classLevel={ch.classLevel}
                    board="Sindh Textbook Board"
                    summary={ch.summary}
                    content={[
                      `# Chapter ${ch.number}: ${ch.title}`,
                      ch.titleUr,
                      '',
                      ch.summary,
                      '',
                      'Key Objectives:',
                      ...ch.keyObjectives.map((obj) => `- ${obj}`),
                      ...(curatedNote ? ['', '---', curatedNote.content] : []),
                    ].join('\n')}
                    route="/app/subjects"
                  />
                  <button
                    type="button"
                    onClick={() => navigate('/app/qa')}
                    className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{t('solvedQa')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/app/tests')}
                    className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>Practice</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
