export interface LastVisitedLecture {
  classLevel: '9' | '10';
  subject: string;
  chapterId: string;
  chapterTitle: string;
  topicId: string;
  topicTitle: string;
  visitedAt: string;
}

export interface LectureProgressState {
  completedTopicIds: string[];
  lastVisited: LastVisitedLecture | null;
  videoUrls: Record<string, string>;
}

const STORAGE_PREFIX = 'edubridge_lecture_progress_v1:';

function storageKey(userId?: string | null): string {
  return `${STORAGE_PREFIX}${(userId || 'guest').trim() || 'guest'}`;
}

export function loadLectureProgress(userId?: string | null): LectureProgressState {
  if (typeof window === 'undefined') {
    return { completedTopicIds: [], lastVisited: null, videoUrls: {} };
  }
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return { completedTopicIds: [], lastVisited: null, videoUrls: {} };
    const parsed = JSON.parse(raw) as Partial<LectureProgressState>;
    return {
      completedTopicIds: Array.isArray(parsed.completedTopicIds)
        ? parsed.completedTopicIds.filter((id): id is string => typeof id === 'string')
        : [],
      lastVisited: parsed.lastVisited || null,
      videoUrls: parsed.videoUrls && typeof parsed.videoUrls === 'object' ? parsed.videoUrls : {},
    };
  } catch {
    return { completedTopicIds: [], lastVisited: null, videoUrls: {} };
  }
}

function saveLectureProgress(userId: string | null | undefined, state: LectureProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent('edubridge:lecture-progress-changed'));
}

export function toggleLectureTopicCompleted(
  userId: string | null | undefined,
  topicId: string
): LectureProgressState {
  const current = loadLectureProgress(userId);
  const exists = current.completedTopicIds.includes(topicId);
  const next: LectureProgressState = {
    ...current,
    completedTopicIds: exists
      ? current.completedTopicIds.filter((id) => id !== topicId)
      : [...current.completedTopicIds, topicId],
  };
  saveLectureProgress(userId, next);
  return next;
}

export function setLastVisitedLecture(
  userId: string | null | undefined,
  entry: Omit<LastVisitedLecture, 'visitedAt'>
): LectureProgressState {
  const current = loadLectureProgress(userId);
  const next: LectureProgressState = {
    ...current,
    lastVisited: {
      ...entry,
      visitedAt: new Date().toISOString(),
    },
  };
  saveLectureProgress(userId, next);
  return next;
}

export function saveLectureVideoUrl(
  userId: string | null | undefined,
  topicId: string,
  rawUrl: string
): { ok: boolean; state: LectureProgressState; error?: string } {
  const current = loadLectureProgress(userId);
  const trimmed = rawUrl.trim();
  if (trimmed && !/^https:\/\/.+/i.test(trimmed)) {
    return { ok: false, state: current, error: 'Please enter a valid https:// video or lecture URL.' };
  }
  const nextUrls = { ...current.videoUrls };
  if (trimmed) nextUrls[topicId] = trimmed;
  else delete nextUrls[topicId];
  const next: LectureProgressState = { ...current, videoUrls: nextUrls };
  saveLectureProgress(userId, next);
  return { ok: true, state: next };
}

export function computeChapterLectureProgress(
  topicIds: string[],
  completedTopicIds: string[]
): { completed: number; total: number; percent: number } {
  const total = topicIds.length;
  if (total === 0) return { completed: 0, total: 0, percent: 0 };
  const set = new Set(completedTopicIds);
  const completed = topicIds.filter((id) => set.has(id)).length;
  return { completed, total, percent: Math.round((completed / total) * 100) };
}
