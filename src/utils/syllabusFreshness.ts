export type SyllabusFreshnessStatus = 'verified' | 'needs-review' | 'outdated';
export type SyllabusItemType = 'textbook' | 'paper' | 'note';

export const CURRENT_SYLLABUS_YEAR = 2024;
const STORAGE_KEY = 'edubridge_syllabus_freshness_v1';

export interface SyllabusOverride {
  syllabusYear?: number;
  lastVerifiedDate?: string;
  source?: string;
  status?: SyllabusFreshnessStatus;
  notes?: string;
  updatedAt: string;
}

export interface SyllabusMetadataItem {
  itemKey: string;
  itemId: string;
  itemType: SyllabusItemType;
  title: string;
  board: string;
  classLevel: string;
  subject: string;
  syllabusYear: number | null;
  lastVerifiedDate: string | null;
  source: string;
  status: SyllabusFreshnessStatus;
  isOutdated: boolean;
  notes?: string;
}

export function parseYearFromText(text?: string | number | null): number | null {
  if (typeof text === 'number' && Number.isFinite(text) && text >= 1990 && text <= 2035) {
    return Math.trunc(text);
  }
  if (typeof text !== 'string' || !text.trim()) return null;
  const match = text.match(/\b(199\d|20[0-3]\d)\b/);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export function deriveFreshnessStatus(
  syllabusYear: number | null,
  explicitStatus?: SyllabusFreshnessStatus,
  lastVerifiedDate?: string | null
): SyllabusFreshnessStatus {
  if (explicitStatus) return explicitStatus;
  if (syllabusYear !== null && syllabusYear < CURRENT_SYLLABUS_YEAR) {
    return 'outdated';
  }
  if (lastVerifiedDate) {
    return 'verified';
  }
  return 'needs-review';
}

export function loadSyllabusOverrides(): Record<string, SyllabusOverride> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SyllabusOverride>) : {};
  } catch {
    return {};
  }
}

export function emitSyllabusFreshnessChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('edubridge:syllabus-freshness-changed'));
  }
}

export function saveSyllabusOverride(
  itemKey: string,
  patch: Omit<SyllabusOverride, 'updatedAt'>
): Record<string, SyllabusOverride> {
  const current = loadSyllabusOverrides();
  const next: Record<string, SyllabusOverride> = {
    ...current,
    [itemKey]: {
      ...current[itemKey],
      ...patch,
      updatedAt: new Date().toISOString(),
    },
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    emitSyllabusFreshnessChanged();
  }
  return next;
}

export function clearSyllabusOverride(itemKey: string): Record<string, SyllabusOverride> {
  const current = loadSyllabusOverrides();
  const next = { ...current };
  delete next[itemKey];
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    emitSyllabusFreshnessChanged();
  }
  return next;
}

export function resolveSyllabusMeta(
  base: {
    itemType: SyllabusItemType;
    itemId: string;
    title: string;
    board?: string;
    classLevel: string;
    subject: string;
    yearHint?: string | number | null;
    sourceHint?: string;
    contentStatus?: string;
  },
  overrides: Record<string, SyllabusOverride> = loadSyllabusOverrides()
): SyllabusMetadataItem {
  const itemKey = `${base.itemType}:${base.itemId}`;
  const ov = overrides[itemKey];
  const syllabusYear = ov?.syllabusYear ?? parseYearFromText(base.yearHint);
  const lastVerifiedDate = ov?.lastVerifiedDate || null;
  const source = (ov?.source || base.sourceHint || '').trim() || 'Unverified source';
  const defaultExplicit: SyllabusFreshnessStatus | undefined = ov?.status
    ? ov.status
    : base.contentStatus === 'verified' && syllabusYear !== null && syllabusYear >= CURRENT_SYLLABUS_YEAR
    ? 'verified'
    : undefined;
  const status = deriveFreshnessStatus(syllabusYear, defaultExplicit, lastVerifiedDate);

  return {
    itemKey,
    itemId: base.itemId,
    itemType: base.itemType,
    title: base.title,
    board: base.board || 'Sindh Board',
    classLevel: base.classLevel,
    subject: base.subject,
    syllabusYear,
    lastVerifiedDate,
    source,
    status,
    isOutdated: status === 'outdated',
    notes: ov?.notes,
  };
}
