import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  ExternalLink,
  Link2,
  PlayCircle,
  Plus,
  Save,
  Search,
  Trash2,
  Youtube,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { QuestionVerificationBadge } from '../../components/QuestionVerificationBadge';
import { YouTubeLecturePlayer } from '../../components/YouTubeLecturePlayer';
import { useEdu } from '../../context/EduContext';
import { CURATED_STUDY_NOTES } from '../../data/studyNotes';
import { adminDeleteCuratedDoc, adminUpsertCuratedDoc } from '../../lib/firestoreStore';
import type { ClassLevel, ContentStatus, SubjectId } from '../../types/edu';
import {
  computeChapterLectureProgress,
  loadLectureProgress,
  saveLectureVideoUrl,
  setLastVisitedLecture,
  toggleLectureTopicCompleted,
} from '../../utils/lectureProgress';
import { getYouTubeSearchUrl, isYouTubeUrl, parseYouTubeLecture } from '../../utils/youtube';

interface DerivedTopic {
  id: string;
  title: string;
}

export const LecturesPage: React.FC = () => {
  const {
    t,
    language,
    profile,
    authSession,
    allSubjects,
    allChapters,
    allSolvedQa,
    allMcqs,
    adminNotes,
    chapterResources,
    refreshDynamicContent,
  } = useEdu();
  const [searchParams, setSearchParams] = useSearchParams();
  const userId = authSession?.userId || 'guest';
  const isAdmin = authSession?.role === 'admin';
  const hasFirestoreAdmin = Boolean(authSession?.isFirebaseAdmin);

  const [progress, setProgress] = useState(() => loadLectureProgress(userId));
  useEffect(() => {
    setProgress(loadLectureProgress(userId));
    const sync = () => setProgress(loadLectureProgress(userId));
    window.addEventListener('edubridge:lecture-progress-changed', sync);
    return () => window.removeEventListener('edubridge:lecture-progress-changed', sync);
  }, [userId]);

  const initialClass = (searchParams.get('class') === '9' || searchParams.get('class') === '10'
    ? searchParams.get('class')
    : profile.classLevel) as ClassLevel;

  const [selectedClass, setSelectedClass] = useState<ClassLevel>(initialClass);
  const subjectsForClass = useMemo(
    () => allSubjects.filter((s) => s.classLevels.includes(selectedClass)),
    [allSubjects, selectedClass]
  );

  const [selectedSubject, setSelectedSubject] = useState<SubjectId>(() => {
    const fromUrl = searchParams.get('subject') as SubjectId | null;
    if (fromUrl) return fromUrl;
    return subjectsForClass[0]?.id || 'biology';
  });

  useEffect(() => {
    if (!subjectsForClass.some((s) => s.id === selectedSubject) && subjectsForClass[0]) {
      setSelectedSubject(subjectsForClass[0].id);
    }
  }, [subjectsForClass, selectedSubject]);

  const chaptersForSelection = useMemo(
    () =>
      allChapters
        .filter((c) => c.classLevel === selectedClass && c.subject === selectedSubject)
        .sort((a, b) => a.number - b.number),
    [allChapters, selectedClass, selectedSubject]
  );

  const [selectedChapterId, setSelectedChapterId] = useState<string>(() => searchParams.get('chapter') || '');
  const activeChapter = useMemo(
    () => chaptersForSelection.find((c) => c.id === selectedChapterId) || chaptersForSelection[0] || null,
    [chaptersForSelection, selectedChapterId]
  );

  useEffect(() => {
    if (activeChapter && activeChapter.id !== selectedChapterId) {
      setSelectedChapterId(activeChapter.id);
    }
  }, [activeChapter, selectedChapterId]);

  const topicsForChapter = useMemo<DerivedTopic[]>(() => {
    if (!activeChapter) return [];
    if (activeChapter.keyObjectives.length > 0) {
      return activeChapter.keyObjectives.map((topicTitle, idx) => ({
        id: `${activeChapter.id}::topic-${idx}`,
        title: topicTitle,
      }));
    }
    return [{ id: `${activeChapter.id}::overview`, title: activeChapter.title }];
  }, [activeChapter]);

  const [selectedTopicId, setSelectedTopicId] = useState<string>(() => searchParams.get('topic') || '');
  const activeTopic = useMemo(
    () => topicsForChapter.find((tp) => tp.id === selectedTopicId) || topicsForChapter[0] || null,
    [topicsForChapter, selectedTopicId]
  );

  useEffect(() => {
    if (activeTopic && activeTopic.id !== selectedTopicId) {
      setSelectedTopicId(activeTopic.id);
    }
  }, [activeTopic, selectedTopicId]);

  // Persist last visited lecture for Dashboard "Continue where you left off" card
  useEffect(() => {
    if (!activeChapter || !activeTopic) return;
    const next = setLastVisitedLecture(userId, {
      classLevel: selectedClass,
      subject: selectedSubject,
      chapterId: activeChapter.id,
      chapterTitle: language === 'ur' ? activeChapter.titleUr : activeChapter.title,
      topicId: activeTopic.id,
      topicTitle: activeTopic.title,
    });
    setProgress(next);
    setSearchParams(
      {
        class: selectedClass,
        subject: selectedSubject,
        chapter: activeChapter.id,
        topic: activeTopic.id,
      },
      { replace: true }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, selectedClass, selectedSubject, activeChapter?.id, activeTopic?.id]);

  // Linked real notes, solved Q&A, and MCQs
  const linkedCuratedNotes = useMemo(() => {
    if (!activeChapter) return [];
    return CURATED_STUDY_NOTES.filter(
      (n) =>
        n.classLevel === selectedClass &&
        n.subject === selectedSubject &&
        (n.chapter.toLowerCase().includes(activeChapter.title.toLowerCase().slice(0, 12)) ||
          n.title.toLowerCase().includes(activeChapter.title.toLowerCase().slice(0, 12)))
    ).slice(0, 2);
  }, [activeChapter, selectedClass, selectedSubject]);

  const linkedAdminNotes = useMemo(() => {
    if (!activeChapter) return [];
    return adminNotes
      .filter((n) => n.classLevel === selectedClass && n.subject === selectedSubject)
      .slice(0, 2);
  }, [activeChapter, adminNotes, selectedClass, selectedSubject]);

  const linkedSolvedQa = useMemo(() => {
    if (!activeChapter) return [];
    const exact = allSolvedQa.filter((q) => q.chapterId === activeChapter.id);
    if (exact.length > 0) return exact.slice(0, 4);
    return allSolvedQa
      .filter((q) => q.classLevel === selectedClass && q.subject === selectedSubject)
      .slice(0, 3);
  }, [activeChapter, allSolvedQa, selectedClass, selectedSubject]);

  const linkedMcqs = useMemo(() => {
    if (!activeChapter) return [];
    const exact = allMcqs.filter((q) => q.chapterId === activeChapter.id);
    if (exact.length > 0) return exact.slice(0, 4);
    return allMcqs
      .filter((q) => q.classLevel === selectedClass && q.subject === selectedSubject)
      .slice(0, 3);
  }, [activeChapter, allMcqs, selectedClass, selectedSubject]);

  const [revealedMcqIds, setRevealedMcqIds] = useState<string[]>([]);
  const [selectedMcqChoice, setSelectedMcqChoice] = useState<Record<string, number>>({});
  const [videoDraft, setVideoDraft] = useState('');
  const [videoMsg, setVideoMsg] = useState('');
  const [selectedLectureId, setSelectedLectureId] = useState<string>('');
  const [ytTitle, setYtTitle] = useState('');
  const [ytUrl, setYtUrl] = useState('');
  const [ytDesc, setYtDesc] = useState('');
  const [ytSaving, setYtSaving] = useState(false);
  const [ytMsg, setYtMsg] = useState('');
  const [ytErr, setYtErr] = useState('');

  useEffect(() => {
    if (activeTopic) {
      setVideoDraft(progress.videoUrls[activeTopic.id] || '');
      setVideoMsg('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTopic?.id]);

  // Shared YouTube lectures published to this chapter via chapterResources
  const chapterYouTubeLectures = useMemo(() => {
    if (!activeChapter) return [];
    return chapterResources.filter(
      (r) => r.chapterId === activeChapter.id && r.url && isYouTubeUrl(r.url)
    );
  }, [activeChapter, chapterResources]);

  const activeYouTubeLecture = useMemo(
    () =>
      chapterYouTubeLectures.find((l) => l.id === selectedLectureId) ||
      chapterYouTubeLectures[0] ||
      null,
    [chapterYouTubeLectures, selectedLectureId]
  );

  useEffect(() => {
    setSelectedLectureId('');
    setYtErr('');
    setYtMsg('');
  }, [activeChapter?.id]);

  const chapterProgress = useMemo(
    () =>
      computeChapterLectureProgress(
        topicsForChapter.map((tp) => tp.id),
        progress.completedTopicIds
      ),
    [topicsForChapter, progress.completedTopicIds]
  );

  const overallClassTopics = useMemo(() => {
    const ids: string[] = [];
    for (const ch of allChapters.filter((c) => c.classLevel === selectedClass)) {
      if (ch.keyObjectives.length > 0) {
        ch.keyObjectives.forEach((_, idx) => ids.push(`${ch.id}::topic-${idx}`));
      } else {
        ids.push(`${ch.id}::overview`);
      }
    }
    return computeChapterLectureProgress(ids, progress.completedTopicIds);
  }, [allChapters, selectedClass, progress.completedTopicIds]);

  const currentVideoUrl = activeTopic ? progress.videoUrls[activeTopic.id] : '';
  const currentTopicIsYouTube = Boolean(currentVideoUrl && isYouTubeUrl(currentVideoUrl));
  const isTopicCompleted = activeTopic ? progress.completedTopicIds.includes(activeTopic.id) : false;

  const youtubeSearchQuery = activeChapter && activeTopic
    ? `Sindh Board Class ${selectedClass} ${selectedSubject} ${activeChapter.title} ${activeTopic.title}`
    : `Sindh Board Class ${selectedClass} ${selectedSubject}`;

  function handleSaveVideoUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTopic) return;
    const res = saveLectureVideoUrl(userId, activeTopic.id, videoDraft);
    if (!res.ok) {
      setVideoMsg(res.error || 'Invalid URL.');
      return;
    }
    setProgress(res.state);
    setVideoMsg(videoDraft.trim() ? 'Lecture link saved on this device.' : 'Lecture link cleared.');
    window.setTimeout(() => setVideoMsg(''), 2500);
  }

  async function adminResourceRequest(
    url: string,
    method: 'POST' | 'DELETE',
    body?: unknown
  ): Promise<boolean> {
    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok) return false;
    return true;
  }

  async function handleAddYouTubeLecture(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !activeChapter) return;
    setYtErr('');
    setYtMsg('');
    const cleanTitle = ytTitle.trim();
    if (!cleanTitle) {
      setYtErr('Please enter a short lecture title.');
      return;
    }
    const parsed = parseYouTubeLecture(ytUrl);
    if (!parsed) {
      setYtErr('Please paste a valid YouTube video URL (youtube.com/watch?v=... or youtu.be/...).');
      return;
    }
    setYtSaving(true);
    try {
      const id = `yt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const payload = {
        chapterId: activeChapter.id,
        title: cleanTitle,
        description: ytDesc.trim(),
        url: parsed.watchUrl,
        contentStatus: 'published' as ContentStatus,
      };
      const [apiOk] = await Promise.all([
        adminResourceRequest('/api/admin/chapter-resources', 'POST', payload).catch(() => false),
        hasFirestoreAdmin ? adminUpsertCuratedDoc('chapterResources', id, payload) : Promise.resolve(),
      ]);
      if (!apiOk && !hasFirestoreAdmin) {
        setYtErr('Could not publish lecture. Make sure you are signed in as admin.');
        return;
      }
      await refreshDynamicContent();
      setYtTitle('');
      setYtUrl('');
      setYtDesc('');
      setYtMsg('YouTube lecture published for students.');
      window.setTimeout(() => setYtMsg(''), 3000);
    } catch (err: unknown) {
      setYtErr(err instanceof Error ? err.message : 'Could not publish YouTube lecture.');
    } finally {
      setYtSaving(false);
    }
  }

  async function handleDeleteYouTubeLecture(id: string) {
    if (!isAdmin) return;
    try {
      const [apiOk] = await Promise.all([
        adminResourceRequest(`/api/admin/chapter-resources/${encodeURIComponent(id)}`, 'DELETE').catch(() => false),
        hasFirestoreAdmin ? adminDeleteCuratedDoc('chapterResources', id) : Promise.resolve(),
      ]);
      if (!apiOk && !hasFirestoreAdmin) {
        setYtErr('Could not remove lecture. Make sure you are signed in as admin.');
        return;
      }
      await refreshDynamicContent();
      setSelectedLectureId('');
      setYtMsg('YouTube lecture removed.');
      window.setTimeout(() => setYtMsg(''), 2500);
    } catch (err: unknown) {
      setYtErr(err instanceof Error ? err.message : 'Could not remove lecture.');
    }
  }

  return (
    <div className="space-y-5">
      {/* Header + Class / Subject selectors */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <PlayCircle className="h-5 w-5 text-[#28C7F7]" />
              <span>{t('lecturesTitle')}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B7CA]">
              {t('lecturesSubtitle')}
            </p>
          </div>
          <div className="text-end text-xs">
            <p className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              Class {selectedClass}: {overallClassTopics.completed} / {overallClassTopics.total} topics
            </p>
            <div className="mt-1.5 h-2 w-40 rounded-full bg-slate-200 dark:bg-[#0D1B2D] overflow-hidden ms-auto">
              <div
                className="h-full bg-[#28C7F7] transition-[width] duration-200"
                style={{ width: `${overallClassTopics.percent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['9', '10'] as ClassLevel[]).map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => setSelectedClass(cls)}
              className={`min-h-[44px] sm:min-h-[38px] rounded-lg px-4 py-1.5 text-xs font-bold border transition-colors ${
                selectedClass === cls
                  ? 'border-[#28C7F7] bg-[#28C7F7] text-[#07111F]'
                  : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#A8B7CA]'
              }`}
            >
              {cls === '9' ? t('class9') : t('class10')}
            </button>
          ))}
          <div className="h-5 w-px bg-slate-200 dark:bg-[#1E3554] hidden sm:block" />
          <div className="flex flex-wrap gap-1.5">
            {subjectsForClass.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSelectedSubject(sub.id)}
                className={`min-h-[40px] sm:min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold border transition-colors ${
                  selectedSubject === sub.id
                    ? 'border-[#28C7F7] bg-sky-500/15 text-sky-700 dark:text-[#28C7F7]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]'
                }`}
              >
                {language === 'ur' ? sub.nameUr : sub.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Layout: Chapter > Topic sidebar | Active Topic details */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Chapter & Topic Tree */}
        <aside className="lg:col-span-4 space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-[#A8B7CA]">
              {t('chaptersLabel')} ({chaptersForSelection.length})
            </h3>
            <div className="space-y-1.5 max-h-[36vh] lg:max-h-[42vh] overflow-y-auto pe-1">
              {chaptersForSelection.map((ch) => {
                const isActive = activeChapter?.id === ch.id;
                const chTopicIds =
                  ch.keyObjectives.length > 0
                    ? ch.keyObjectives.map((_, i) => `${ch.id}::topic-${i}`)
                    : [`${ch.id}::overview`];
                const chProg = computeChapterLectureProgress(chTopicIds, progress.completedTopicIds);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setSelectedChapterId(ch.id)}
                    className={`w-full text-start rounded-xl border p-3 transition-colors min-h-[44px] ${
                      isActive
                        ? 'border-[#28C7F7] bg-sky-500/10'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-[#1E3554] dark:hover:bg-[#0D1B2D]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7]">
                      <span>Ch {ch.number}</span>
                      <span className="font-mono tabular-nums">
                        {chProg.completed}/{chProg.total}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                      {language === 'ur' ? ch.titleUr : ch.title}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {activeChapter && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <h3 className="font-display font-bold text-slate-900 dark:text-white">
                  Topics ({chapterProgress.completed}/{chapterProgress.total})
                </h3>
                <span className="font-mono text-[11px] font-semibold text-[#28C7F7] tabular-nums">
                  {chapterProgress.percent}%
                </span>
              </div>
              <div className="space-y-1.5">
                {topicsForChapter.map((tp) => {
                  const done = progress.completedTopicIds.includes(tp.id);
                  const selected = activeTopic?.id === tp.id;
                  return (
                    <div
                      key={tp.id}
                      className={`flex items-center gap-2 rounded-xl border p-2 transition-colors ${
                        selected
                          ? 'border-[#28C7F7] bg-sky-500/10'
                          : 'border-slate-200 dark:border-[#1E3554]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setProgress(toggleLectureTopicCompleted(userId, tp.id))}
                        aria-label={done ? t('markTopicIncomplete') : t('markTopicComplete')}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#0D1B2D]"
                      >
                        {done ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        ) : (
                          <Circle className="h-5 w-5 text-slate-400" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedTopicId(tp.id)}
                        className="flex-1 text-start text-xs font-semibold text-slate-800 dark:text-slate-100 min-h-[40px] py-1"
                      >
                        {tp.title}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Active Topic Workspace */}
        <section className="lg:col-span-8 space-y-4">
          {!activeChapter || !activeTopic ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-[#1E3554] dark:bg-[#12243A]">
              No syllabus chapters found for this selection.
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-700 dark:text-[#28C7F7]">
                      Class {selectedClass} · {selectedSubject.toUpperCase()} · Chapter {activeChapter.number}
                    </p>
                    <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {activeTopic.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                      {activeChapter.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setProgress(toggleLectureTopicCompleted(userId, activeTopic.id))}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold shrink-0 transition-colors ${
                      isTopicCompleted
                        ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-[#28C7F7] bg-[#28C7F7] text-[#07111F] hover:bg-[#38BDF8]'
                    }`}
                  >
                    {isTopicCompleted ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                    <span>{isTopicCompleted ? t('topicCompletedLabel') : t('markTopicComplete')}</span>
                  </button>
                </div>

                {/* Online YouTube Lecture Player & Playlist */}
                <div className="rounded-xl border border-slate-200 bg-canvas p-4 dark:border-navy-soft dark:bg-navy-deep space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-navy dark:text-white flex items-center gap-1.5">
                      <Youtube className="h-4 w-4 text-danger" />
                      <span>Online YouTube Lectures</span>
                    </p>
                    <a
                      href={getYouTubeSearchUrl(youtubeSearchQuery)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-surface px-3 py-1.5 text-xs font-semibold text-navy hover:border-teal hover:text-teal dark:border-navy-soft dark:bg-navy dark:text-white dark:hover:border-saffron dark:hover:text-saffron whitespace-nowrap"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>Search YouTube</span>
                    </a>
                  </div>

                  {/* Embedded Player: Topic-specific YouTube link OR selected shared chapter YouTube lecture */}
                  {currentTopicIsYouTube ? (
                    <YouTubeLecturePlayer
                      url={currentVideoUrl}
                      title={`${activeTopic.title} (Topic video)`}
                    />
                  ) : activeYouTubeLecture && activeYouTubeLecture.url ? (
                    <YouTubeLecturePlayer
                      url={activeYouTubeLecture.url}
                      title={activeYouTubeLecture.title}
                      description={activeYouTubeLecture.description}
                    />
                  ) : currentVideoUrl ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-surface p-3 dark:border-navy-soft dark:bg-navy">
                      <p className="text-xs font-medium text-navy dark:text-white">
                        External lecture link attached to this topic.
                      </p>
                      <a
                        href={currentVideoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-saffron px-3.5 py-1.5 text-xs font-bold text-navy hover:bg-saffron-hover"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Open Lecture</span>
                      </a>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-4 text-center dark:border-navy-soft dark:bg-navy space-y-2">
                      <p className="text-xs font-medium text-navy dark:text-white">
                        No YouTube lecture has been added for this chapter yet.
                      </p>
                      <p className="text-[11px] text-muted dark:text-[#9FB2C2]">
                        {isAdmin
                          ? 'Paste a YouTube lecture link below to publish it for all students.'
                          : 'Use "Search YouTube" above to find lectures for this topic.'}
                      </p>
                    </div>
                  )}

                  {/* Chapter YouTube Playlist Selector */}
                  {chapterYouTubeLectures.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-[11px] font-semibold text-muted dark:text-[#9FB2C2]">
                        Chapter lectures ({chapterYouTubeLectures.length})
                      </p>
                      <div className="space-y-1.5">
                        {chapterYouTubeLectures.map((lec) => {
                          const isSelected = activeYouTubeLecture?.id === lec.id && !currentTopicIsYouTube;
                          return (
                            <div
                              key={lec.id}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 transition-colors ${
                                isSelected
                                  ? 'border-teal bg-teal/10 dark:border-saffron dark:bg-saffron/10'
                                  : 'border-slate-200 bg-surface dark:border-navy-soft dark:bg-navy'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedLectureId(lec.id)}
                                className="flex min-h-[40px] flex-1 items-center gap-2 text-start text-xs font-semibold text-navy dark:text-white min-w-0"
                              >
                                <PlayCircle className="h-4 w-4 shrink-0 text-teal dark:text-saffron" />
                                <span className="truncate">{lec.title}</span>
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteYouTubeLecture(lec.id)}
                                  aria-label={`Remove ${lec.title}`}
                                  className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-danger hover:bg-danger/10"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Admin: Publish a YouTube Lecture to this chapter */}
                  {isAdmin && (
                    <form
                      onSubmit={handleAddYouTubeLecture}
                      className="rounded-xl border border-teal/30 bg-surface p-3.5 dark:border-navy-soft dark:bg-navy space-y-2.5"
                    >
                      <p className="text-xs font-bold text-navy dark:text-white flex items-center gap-1.5">
                        <Plus className="h-3.5 w-3.5 text-teal dark:text-saffron" />
                        <span>Add YouTube lecture to Chapter {activeChapter.number}</span>
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          value={ytTitle}
                          onChange={(e) => setYtTitle(e.target.value)}
                          placeholder="Lecture title (e.g. Introduction to Cells)"
                          className="w-full min-h-[44px] sm:min-h-[40px] rounded-lg border border-slate-200 bg-canvas px-3 py-1.5 text-xs text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white focus:border-teal focus:outline-none"
                        />
                        <input
                          type="url"
                          required
                          value={ytUrl}
                          onChange={(e) => setYtUrl(e.target.value)}
                          placeholder="https://www.youtube.com/watch?v=... or youtu.be/..."
                          className="w-full min-h-[44px] sm:min-h-[40px] rounded-lg border border-slate-200 bg-canvas px-3 py-1.5 text-xs text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white focus:border-teal focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        value={ytDesc}
                        onChange={(e) => setYtDesc(e.target.value)}
                        placeholder="Optional teacher/channel note (e.g. Urdu explanation, 15 mins)"
                        className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-canvas px-3 py-1.5 text-xs text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-white focus:border-teal focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="submit"
                          disabled={ytSaving}
                          className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-lg bg-saffron px-4 py-1.5 text-xs font-bold text-navy hover:bg-saffron-hover disabled:opacity-60"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{ytSaving ? 'Publishing...' : 'Publish YouTube Lecture'}</span>
                        </button>
                        {ytErr && <span className="text-[11px] font-semibold text-danger">{ytErr}</span>}
                        {ytMsg && <span className="text-[11px] font-semibold text-success">{ytMsg}</span>}
                      </div>
                    </form>
                  )}

                  {/* Existing per-topic local URL option (for quick device testing) */}
                  {isAdmin && (
                    <details className="text-xs">
                      <summary className="cursor-pointer font-semibold text-muted hover:text-navy dark:text-[#9FB2C2] dark:hover:text-white py-1">
                        Topic-specific video link (saved on this device)
                      </summary>
                      <form onSubmit={handleSaveVideoUrl} className="flex flex-wrap items-center gap-2 pt-2">
                        <div className="relative flex-1 min-w-[200px]">
                          <Link2 className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
                          <input
                            type="url"
                            value={videoDraft}
                            onChange={(e) => setVideoDraft(e.target.value)}
                            placeholder="Attach https:// lecture or YouTube URL"
                            className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-surface ps-8 pe-3 py-1.5 text-xs text-navy dark:border-navy-soft dark:bg-navy dark:text-white"
                          />
                        </div>
                        <button
                          type="submit"
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-teal px-3 py-1.5 text-xs font-semibold text-teal hover:bg-teal/10 dark:border-saffron dark:text-saffron"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>Save Link</span>
                        </button>
                        {videoMsg && <span className="text-[11px] font-semibold text-success">{videoMsg}</span>}
                      </form>
                    </details>
                  )}
                </div>
              </div>

              {/* Linked Notes */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[#28C7F7]" />
                    <span>{t('notes')}</span>
                  </h4>
                  <Link to="/app/notes" className="text-xs font-semibold text-sky-700 dark:text-[#28C7F7] hover:underline">
                    Open Notes Library
                  </Link>
                </div>

                {activeChapter.keyObjectives.length > 0 && (
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc ps-5">
                    {activeChapter.keyObjectives.map((obj, idx) => (
                      <li key={idx}>{obj}</li>
                    ))}
                  </ul>
                )}

                {(linkedCuratedNotes.length > 0 || linkedAdminNotes.length > 0) && (
                  <div className="grid gap-2.5 sm:grid-cols-2 pt-1">
                    {linkedCuratedNotes.map((note) => (
                      <Link
                        key={note.id}
                        to={`/app/notes?note=${encodeURIComponent(note.id)}`}
                        className="rounded-xl border border-slate-200 p-3 hover:border-[#28C7F7] dark:border-[#1E3554] transition-colors"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{note.title}</p>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] line-clamp-2">{note.sourceLabel}</p>
                      </Link>
                    ))}
                    {linkedAdminNotes.map((note) => (
                      <Link
                        key={note.id}
                        to={`/app/notes?note=${encodeURIComponent(note.id)}`}
                        className="rounded-xl border border-slate-200 p-3 hover:border-[#28C7F7] dark:border-[#1E3554] transition-colors"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-1">{note.title}</p>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA] line-clamp-2">{note.chapter}</p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Linked Solved Examples */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {t('solvedExamplesLabel')} ({linkedSolvedQa.length})
                  </h4>
                  <Link to="/app/qa" className="text-xs font-semibold text-sky-700 dark:text-[#28C7F7] hover:underline">
                    View All Q&amp;A
                  </Link>
                </div>
                {linkedSolvedQa.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                    No solved examples linked to this chapter yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {linkedSolvedQa.map((qa) => (
                      <details
                        key={qa.id}
                        className="rounded-xl border border-slate-200 p-3 dark:border-[#1E3554] group"
                      >
                        <summary className="cursor-pointer text-xs font-bold text-slate-900 dark:text-white min-h-[28px]">
                          {qa.question}
                        </summary>
                        <div className="mt-1.5">
                          <QuestionVerificationBadge sourceReference={qa.sourceReference} />
                        </div>
                        <p className="mt-2 pt-2 border-t border-slate-100 dark:border-[#1E3554] text-xs text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                          {qa.answer}
                        </p>
                      </details>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick MCQs */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ClipboardCheck className="h-4 w-4 text-[#28C7F7]" />
                    <span>Topic Check MCQs ({linkedMcqs.length})</span>
                  </h4>
                  <Link to="/app/tests" className="text-xs font-semibold text-sky-700 dark:text-[#28C7F7] hover:underline">
                    Full Practice Hub
                  </Link>
                </div>
                {linkedMcqs.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                    No MCQs linked to this chapter yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {linkedMcqs.map((q) => {
                      const picked = selectedMcqChoice[q.id];
                      const revealed = revealedMcqIds.includes(q.id);
                      return (
                        <div key={q.id} className="rounded-xl border border-slate-200 p-3.5 dark:border-[#1E3554] space-y-2.5">
                          <p className="text-xs font-bold text-slate-900 dark:text-white">{q.question}</p>
                          <QuestionVerificationBadge sourceReference={q.sourceReference} />
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {q.options.map((opt, idx) => {
                              const isPicked = picked === idx;
                              const isCorrect = idx === q.correctIndex;
                              let cls = 'border-slate-200 dark:border-[#1E3554] hover:bg-slate-50 dark:hover:bg-[#0D1B2D]';
                              if (revealed && isCorrect) {
                                cls = 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200';
                              } else if (revealed && isPicked && !isCorrect) {
                                cls = 'border-rose-500 bg-rose-500/15 text-rose-800 dark:text-rose-200';
                              } else if (isPicked) {
                                cls = 'border-[#28C7F7] bg-sky-500/15';
                              }
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => {
                                    setSelectedMcqChoice((prev) => ({ ...prev, [q.id]: idx }));
                                    if (!revealed) {
                                      setRevealedMcqIds((prev) => [...prev, q.id]);
                                    }
                                  }}
                                  className={`min-h-[40px] rounded-lg border px-3 py-1.5 text-start text-xs font-medium transition-colors ${cls}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {revealed && q.explanation && (
                            <p className="text-[11px] text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
                              {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
