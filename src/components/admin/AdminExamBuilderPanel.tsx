import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DIFFICULTY_MODE_META, EXAM_MODE_META, type ExamDifficultyMode } from '../../data/examBlueprints';
import { useEdu } from '../../context/EduContext';
import type {
  BoardExamMode,
  BoardName,
  ClassLevel,
  CustomExamPaper,
  MCQQuestion,
  SolvedQuestion,
  SubjectId,
} from '../../types/edu';

interface AdminExamBuilderPanelProps {
  authToken?: string | null;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

type ExamWithSchedule = CustomExamPaper & {
  scheduleStatus?: 'upcoming' | 'active' | 'closed';
};

type PoolItem = (MCQQuestion | SolvedQuestion) & {
  kind: 'mcq' | 'short' | 'long';
  origin: 'admin' | 'builtin';
};

interface ExamPreviewPayload {
  exam: CustomExamPaper;
  mcqs: MCQQuestion[];
  shorts: SolvedQuestion[];
  longs: SolvedQuestion[];
}

export const AdminExamBuilderPanel: React.FC<AdminExamBuilderPanelProps> = ({ authToken, onFlash, onError }) => {
  const { allSubjects, allChapters } = useEdu();

  const [exams, setExams] = useState<ExamWithSchedule[]>([]);
  const [loadingExams, setLoadingExams] = useState(false);

  // Builder Form State
  const [title, setTitle] = useState('');
  const [classLevel, setClassLevel] = useState<ClassLevel>('10');
  const [subject, setSubject] = useState<SubjectId>('biology');
  const [board, setBoard] = useState<BoardName>('BISE Hyderabad');
  const [examTypeMode, setExamTypeMode] = useState<BoardExamMode>('subject');
  const [difficultyMode, setDifficultyMode] = useState<ExamDifficultyMode | 'adaptive'>('full-board');
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [passingPercentage, setPassingPercentage] = useState<number>(33);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [instructions, setInstructions] = useState(
    'Attempt Section A (MCQs), followed by Section B (Short Questions) and Section C (Detailed Long Questions) per BISE Sindh Board guidelines.'
  );
  const [isPublished, setIsPublished] = useState(true);

  const [poolItems, setPoolItems] = useState<PoolItem[]>([]);
  const [loadingPool, setLoadingPool] = useState(false);
  const [selectedMcqIds, setSelectedMcqIds] = useState<string[]>([]);
  const [selectedShortIds, setSelectedShortIds] = useState<string[]>([]);
  const [selectedLongIds, setSelectedLongIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const [previewData, setPreviewData] = useState<ExamPreviewPayload | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const fetchExams = useCallback(async () => {
    setLoadingExams(true);
    try {
      const res = await fetch('/api/admin/exams', {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Failed to load custom examinations.');
      }
      setExams(Array.isArray((data as { exams?: ExamWithSchedule[] }).exams) ? (data as { exams: ExamWithSchedule[] }).exams : []);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to fetch custom examinations.');
    } finally {
      setLoadingExams(false);
    }
  }, [authToken, onError]);

  const fetchPool = useCallback(async () => {
    setLoadingPool(true);
    try {
      const qs = new URLSearchParams({
        kind: 'all',
        classLevel,
        subject,
      });
      const res = await fetch(`/api/admin/questions?${qs.toString()}`, {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Failed to load subject question pool.');
      }
      const list = Array.isArray((data as { items?: PoolItem[] }).items) ? (data as { items: PoolItem[] }).items : [];
      setPoolItems(list);
      setSelectedMcqIds([]);
      setSelectedShortIds([]);
      setSelectedLongIds([]);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to fetch subject pool.');
    } finally {
      setLoadingPool(false);
    }
  }, [authToken, classLevel, subject, onError]);

  useEffect(() => {
    void fetchExams();
  }, [fetchExams]);

  useEffect(() => {
    void fetchPool();
  }, [fetchPool]);

  const mcqPool = useMemo(() => poolItems.filter((p) => p.kind === 'mcq') as Array<MCQQuestion & PoolItem>, [poolItems]);
  const shortPool = useMemo(() => poolItems.filter((p) => p.kind === 'short') as Array<SolvedQuestion & PoolItem>, [poolItems]);
  const longPool = useMemo(() => poolItems.filter((p) => p.kind === 'long') as Array<SolvedQuestion & PoolItem>, [poolItems]);

  const estimatedTotalMarks = useMemo(() => {
    const mMarks = mcqPool.filter((m) => selectedMcqIds.includes(m.id)).reduce((s, m) => s + (m.marks || 1), 0);
    const sMarks = shortPool.filter((q) => selectedShortIds.includes(q.id)).reduce((s, q) => s + (q.marks || 3), 0);
    const lMarks = longPool.filter((q) => selectedLongIds.includes(q.id)).reduce((s, q) => s + (q.marks || 10), 0);
    return mMarks + sMarks + lMarks;
  }, [mcqPool, shortPool, longPool, selectedMcqIds, selectedShortIds, selectedLongIds]);

  function handleAutoPickBalanced() {
    const modeSpec = EXAM_MODE_META[examTypeMode];
    const targetMcqs = Math.min(mcqPool.length, modeSpec.mcqTarget || 10);
    const targetShorts = Math.min(shortPool.length, modeSpec.shortChoices || 5);
    const targetLongs = Math.min(longPool.length, modeSpec.longChoices || 2);

    setSelectedMcqIds(mcqPool.slice(0, targetMcqs).map((m) => m.id));
    setSelectedShortIds(shortPool.slice(0, targetShorts).map((q) => q.id));
    setSelectedLongIds(longPool.slice(0, targetLongs).map((q) => q.id));
    onFlash(`Auto-picked ${targetMcqs} MCQs, ${targetShorts} Short Qs, and ${targetLongs} Long Qs.`);
  }

  function toggleId(id: string, list: string[], setter: React.Dispatch<React.SetStateAction<string[]>>) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  async function handleCreateExam(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 4) {
      onError('Examination title must be at least 4 characters.');
      return;
    }
    if (selectedMcqIds.length + selectedShortIds.length + selectedLongIds.length === 0) {
      onError('Select at least one MCQ, Short, or Long question (or use Auto-Pick Balanced Questions).');
      return;
    }

    setCreating(true);
    try {
      const subjectChapterIds = allChapters
        .filter((c) => c.classLevel === classLevel && c.subject === subject)
        .map((c) => c.id);

      const res = await fetch('/api/admin/exams', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          title: title.trim(),
          classLevel,
          subject,
          board,
          examTypeMode,
          difficultyMode,
          chapterIds: subjectChapterIds,
          durationMinutes,
          passingPercentage,
          mcqIds: selectedMcqIds,
          shortIds: selectedShortIds,
          longIds: selectedLongIds,
          instructions: instructions.trim(),
          startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
          endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
          isPublished,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Failed to create examination.');
      }

      onFlash(`Created examination "${title.trim()}".`);
      setTitle('');
      setStartsAt('');
      setEndsAt('');
      setSelectedMcqIds([]);
      setSelectedShortIds([]);
      setSelectedLongIds([]);
      await fetchExams();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to create examination.');
    } finally {
      setCreating(false);
    }
  }

  async function handleTogglePublish(exam: ExamWithSchedule) {
    try {
      const res = await fetch(`/api/admin/exams/${encodeURIComponent(exam.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers,
        body: JSON.stringify({ isPublished: !exam.isPublished }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Failed to update publish status.');
      }
      onFlash(exam.isPublished ? `Unpublished "${exam.title}".` : `Published "${exam.title}" for students.`);
      await fetchExams();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to update examination.');
    }
  }

  async function handleDeleteExam(exam: ExamWithSchedule) {
    try {
      const res = await fetch(`/api/admin/exams/${encodeURIComponent(exam.id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Failed to delete examination.');
      }
      onFlash(`Deleted examination "${exam.title}".`);
      await fetchExams();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to delete examination.');
    }
  }

  async function handlePreviewExam(examId: string) {
    setLoadingPreview(true);
    try {
      const res = await fetch(`/api/admin/exams/${encodeURIComponent(examId)}/preview`, {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Unable to load preview.');
      }
      setPreviewData(data as ExamPreviewPayload);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to preview paper.');
    } finally {
      setLoadingPreview(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Exam Builder Form */}
      <form
        onSubmit={(e) => void handleCreateExam(e)}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-[#1E3554]">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Custom &amp; Scheduled Board Examination Builder
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              Compose custom BISE Hyderabad / BSEK Karachi test papers and schedule timed assessment windows for students.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAutoPickBalanced}
            disabled={loadingPool}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100 dark:border-[#28C7F7]/40 dark:bg-[#0D1B2D] dark:text-[#28C7F7]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-Pick Balanced Questions
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold">Examination Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Pre-Board Biology Full Assessment 2026"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Class</label>
            <select
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value as ClassLevel)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="9">Class 9</option>
              <option value="10">Class 10</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Subject</label>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value as SubjectId)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              {allSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Exam Board</label>
            <select
              value={board}
              onChange={(e) => setBoard(e.target.value as BoardName)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="BISE Hyderabad">BISE Hyderabad</option>
              <option value="BSEK Karachi">BSEK Karachi</option>
              <option value="Sindh Textbook Board">Sindh Textbook Board</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Paper Mode</label>
            <select
              value={examTypeMode}
              onChange={(e) => setExamTypeMode(e.target.value as BoardExamMode)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              {(Object.keys(EXAM_MODE_META) as BoardExamMode[]).map((m) => (
                <option key={m} value={m}>
                  {EXAM_MODE_META[m].shortLabel}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Difficulty Profile</label>
            <select
              value={difficultyMode}
              onChange={(e) => setDifficultyMode(e.target.value as ExamDifficultyMode | 'adaptive')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              {(Object.keys(DIFFICULTY_MODE_META) as ExamDifficultyMode[]).map((d) => (
                <option key={d} value={d}>
                  {DIFFICULTY_MODE_META[d].label}
                </option>
              ))}
              <option value="adaptive">Adaptive Dynamic Scaling</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Duration (Mins)</label>
            <input
              type="number"
              min={10}
              max={240}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Math.max(10, Math.min(240, Number(e.target.value) || 60)))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Pass %</label>
            <input
              type="number"
              min={20}
              max={90}
              value={passingPercentage}
              onChange={(e) => setPassingPercentage(Math.max(20, Math.min(90, Number(e.target.value) || 33)))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Schedule Window Start (Optional)</label>
            <input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold">Schedule Window End (Optional)</label>
            <input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold">Candidate Instructions</label>
          <textarea
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          />
        </div>

        {/* Question Selection Columns */}
        <div className="grid gap-3 lg:grid-cols-3">
          {/* Section A Pool */}
          <div className="rounded-xl border border-slate-200 p-3 dark:border-[#1E3554] space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Section A: MCQs</span>
              <span className="font-mono text-cyan-600 dark:text-[#28C7F7]">{selectedMcqIds.length}/{mcqPool.length}</span>
            </div>
            <div className="max-h-52 overflow-y-auto space-y-1">
              {mcqPool.map((m) => (
                <label
                  key={m.id}
                  className="flex items-start gap-2 rounded-lg p-1.5 text-[11px] cursor-pointer hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
                >
                  <input
                    type="checkbox"
                    checked={selectedMcqIds.includes(m.id)}
                    onChange={() => toggleId(m.id, selectedMcqIds, setSelectedMcqIds)}
                  />
                  <span className="line-clamp-2">
                    <strong className="uppercase">[{m.difficulty}]</strong> {m.question}
                  </span>
                </label>
              ))}
              {mcqPool.length === 0 && <p className="text-[11px] text-slate-400">No MCQs available for this filter.</p>}
            </div>
          </div>

          {/* Section B Pool */}
          <div className="rounded-xl border border-slate-200 p-3 dark:border-[#1E3554] space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Section B: Short Qs</span>
              <span className="font-mono text-cyan-600 dark:text-[#28C7F7]">
                {selectedShortIds.length}/{shortPool.length}
              </span>
            </div>
            <div className="max-h-52 overflow-y-auto space-y-1">
              {shortPool.map((q) => (
                <label
                  key={q.id}
                  className="flex items-start gap-2 rounded-lg p-1.5 text-[11px] cursor-pointer hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
                >
                  <input
                    type="checkbox"
                    checked={selectedShortIds.includes(q.id)}
                    onChange={() => toggleId(q.id, selectedShortIds, setSelectedShortIds)}
                  />
                  <span className="line-clamp-2">
                    <strong className="font-mono">[{q.marks}m]</strong> {q.question}
                  </span>
                </label>
              ))}
              {shortPool.length === 0 && <p className="text-[11px] text-slate-400">No Short questions available.</p>}
            </div>
          </div>

          {/* Section C Pool */}
          <div className="rounded-xl border border-slate-200 p-3 dark:border-[#1E3554] space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span>Section C: Long Qs</span>
              <span className="font-mono text-cyan-600 dark:text-[#28C7F7]">
                {selectedLongIds.length}/{longPool.length}
              </span>
            </div>
            <div className="max-h-52 overflow-y-auto space-y-1">
              {longPool.map((q) => (
                <label
                  key={q.id}
                  className="flex items-start gap-2 rounded-lg p-1.5 text-[11px] cursor-pointer hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
                >
                  <input
                    type="checkbox"
                    checked={selectedLongIds.includes(q.id)}
                    onChange={() => toggleId(q.id, selectedLongIds, setSelectedLongIds)}
                  />
                  <span className="line-clamp-2">
                    <strong className="font-mono">[{q.marks}m]</strong> {q.question}
                  </span>
                </label>
              ))}
              {longPool.length === 0 && <p className="text-[11px] text-slate-400">No Long questions available.</p>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-[#1E3554]">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
              <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
              Publish immediately to Student Exam Hall
            </label>
            <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
              Total Marks: {estimatedTotalMarks}
            </span>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
          >
            {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Save Custom Examination
          </button>
        </div>
      </form>

      {/* Scheduled & Custom Exams List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-cyan-600 dark:text-[#28C7F7]" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Scheduled &amp; Custom Examinations ({exams.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void fetchExams()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-[#1E3554] dark:hover:bg-[#0D1B2D]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingExams ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {exams.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-[#1E3554] dark:text-[#A8B7CA]">
            No custom examinations created yet. Compose one above to schedule it for Class 9 or 10 students.
          </div>
        ) : (
          <div className="space-y-2.5">
            {exams.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[#1E3554] dark:bg-[#0D1B2D]/70"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-bold text-slate-900 dark:text-white">{ex.title}</span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        ex.isPublished
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {ex.isPublished ? 'Published' : 'Draft'}
                    </span>
                    {ex.scheduleStatus && (
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          ex.scheduleStatus === 'active'
                            ? 'bg-cyan-100 text-cyan-800 dark:bg-[#28C7F7]/20 dark:text-[#28C7F7]'
                            : ex.scheduleStatus === 'upcoming'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                        }`}
                      >
                        {ex.scheduleStatus}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#A8B7CA]">
                    Class {ex.classLevel} · {ex.subject.toUpperCase()} · {ex.board} · {ex.durationMinutes} min ·{' '}
                    <span className="font-mono font-semibold">{ex.totalMarks} marks</span> ({ex.mcqIds.length} MCQs,{' '}
                    {ex.shortIds.length} Short, {ex.longIds.length} Long)
                  </p>
                  {(ex.startsAt || ex.endsAt) && (
                    <p className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {ex.startsAt ? `Starts: ${new Date(ex.startsAt).toLocaleString()}` : ''}{' '}
                      {ex.endsAt ? `· Ends: ${new Date(ex.endsAt).toLocaleString()}` : ''}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={loadingPreview}
                    onClick={() => void handlePreviewExam(ex.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-[#1E3554] dark:bg-[#12243A] dark:hover:bg-[#1E3554]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview Paper
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTogglePublish(ex)}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-300 px-2.5 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 dark:border-[#28C7F7]/40 dark:text-[#28C7F7] dark:hover:bg-[#12243A]"
                  >
                    {ex.isPublished ? <EyeOff className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    {ex.isPublished ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteExam(ex)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:hover:bg-rose-950/30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Paper Preview Modal */}
      {previewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07111F]/80 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#1E3554] bg-white p-6 text-slate-900 shadow-2xl dark:bg-[#0D1B2D] dark:text-[#F8FAFC] space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-[#1E3554]">
              <div>
                <h4 className="font-display text-lg font-bold">{previewData.exam.title}</h4>
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                  Class {previewData.exam.classLevel} · {previewData.exam.subject.toUpperCase()} · {previewData.exam.board} ·{' '}
                  {previewData.exam.durationMinutes} Minutes · {previewData.exam.totalMarks} Marks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewData(null)}
                className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100 dark:border-[#1E3554] dark:hover:bg-[#12243A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {previewData.mcqs.length > 0 && (
              <div className="space-y-2">
                <h5 className="text-xs font-bold uppercase tracking-wide text-cyan-700 dark:text-[#28C7F7]">
                  Section A — Multiple Choice Questions ({previewData.mcqs.length})
                </h5>
                {previewData.mcqs.map((m, idx) => (
                  <div key={m.id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-[#1E3554]">
                    <p className="font-semibold">
                      Q{idx + 1}. {m.question}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                      Key: {['A', 'B', 'C', 'D'][m.correctIndex]} — {m.options[m.correctIndex]}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {previewData.shorts.length > 0 && (
              <div className="space-y-2">
                <h5 className="text-xs font-bold uppercase tracking-wide text-cyan-700 dark:text-[#28C7F7]">
                  Section B — Short Questions ({previewData.shorts.length})
                </h5>
                {previewData.shorts.map((q, idx) => (
                  <div key={q.id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-[#1E3554]">
                    <p className="font-semibold">
                      Q{idx + 1}. ({q.marks} Marks) {q.question}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {previewData.longs.length > 0 && (
              <div className="space-y-2">
                <h5 className="text-xs font-bold uppercase tracking-wide text-cyan-700 dark:text-[#28C7F7]">
                  Section C — Long / Descriptive Questions ({previewData.longs.length})
                </h5>
                {previewData.longs.map((q, idx) => (
                  <div key={q.id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-[#1E3554]">
                    <p className="font-semibold">
                      Q{idx + 1}. ({q.marks} Marks) {q.question}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
