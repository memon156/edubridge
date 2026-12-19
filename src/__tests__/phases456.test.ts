import { describe, expect, it, beforeEach } from 'vitest';
import seedData from '../data/languagePracticeSeed.json';
import { countPracticeWords } from '../pages/modules/LanguagePracticePage';
import {
  computeChapterLectureProgress,
  loadLectureProgress,
  saveLectureVideoUrl,
  toggleLectureTopicCompleted,
} from '../utils/lectureProgress';
import {
  CURRENT_SYLLABUS_YEAR,
  deriveFreshnessStatus,
  parseYearFromText,
  resolveSyllabusMeta,
} from '../utils/syllabusFreshness';

describe('Phase 4 — Syllabus freshness metadata & helpers', () => {
  it('parses valid syllabus years from numbers and text', () => {
    expect(parseYearFromText(2024)).toBe(2024);
    expect(parseYearFromText('STBB Edition 2021 Revised')).toBe(2021);
    expect(parseYearFromText('STBB Official Syllabus')).toBeNull();
    expect(parseYearFromText(null)).toBeNull();
  });

  it('flags pre-current syllabus years as outdated unless overridden', () => {
    expect(deriveFreshnessStatus(CURRENT_SYLLABUS_YEAR - 1)).toBe('outdated');
    expect(deriveFreshnessStatus(CURRENT_SYLLABUS_YEAR)).toBe('needs-review');
    expect(deriveFreshnessStatus(CURRENT_SYLLABUS_YEAR, undefined, '2025-01-15')).toBe('verified');
    expect(deriveFreshnessStatus(2019, 'verified', '2025-01-15')).toBe('verified');
  });

  it('resolves unverified defaults honestly and applies admin overrides', () => {
    const baseItem = {
      itemType: 'paper' as const,
      itemId: 'paper-2021-bio',
      title: 'Biology 2021 Past Paper',
      classLevel: '9',
      subject: 'biology',
      yearHint: 2021,
    };

    const outdatedMeta = resolveSyllabusMeta(baseItem, {});
    expect(outdatedMeta.status).toBe('outdated');
    expect(outdatedMeta.isOutdated).toBe(true);
    expect(outdatedMeta.lastVerifiedDate).toBeNull();
    expect(outdatedMeta.source).toBe('Unverified source');

    const overridden = resolveSyllabusMeta(baseItem, {
      'paper:paper-2021-bio': {
        syllabusYear: 2024,
        lastVerifiedDate: '2025-02-01',
        source: 'STBB Portal',
        status: 'verified',
        updatedAt: '2025-02-01T00:00:00.000Z',
      },
    });
    expect(overridden.status).toBe('verified');
    expect(overridden.isOutdated).toBe(false);
    expect(overridden.syllabusYear).toBe(2024);
    expect(overridden.lastVerifiedDate).toBe('2025-02-01');
    expect(overridden.source).toBe('STBB Portal');
  });
});

describe('Phase 5 — STBB lecture progress & video URL validation', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  });

  it('computes chapter lecture completion percentages accurately', () => {
    expect(computeChapterLectureProgress([], [])).toEqual({ completed: 0, total: 0, percent: 0 });
    expect(computeChapterLectureProgress(['t1', 't2', 't3', 't4'], ['t1', 't3', 'other'])).toEqual({
      completed: 2,
      total: 4,
      percent: 50,
    });
  });

  it('validates https:// video URLs and rejects unsafe schemes', () => {
    const ok = saveLectureVideoUrl('student-1', 'topic-1', 'https://example.com/lecture-1');
    expect(ok.ok).toBe(true);
    expect(ok.state.videoUrls['topic-1']).toBe('https://example.com/lecture-1');

    const badHttp = saveLectureVideoUrl('student-1', 'topic-1', 'http://example.com/insecure');
    expect(badHttp.ok).toBe(false);

    const badJs = saveLectureVideoUrl('student-1', 'topic-1', 'javascript:alert(1)');
    expect(badJs.ok).toBe(false);

    const toggled = toggleLectureTopicCompleted('student-1', 'topic-1');
    expect(toggled.completedTopicIds).toContain('topic-1');
    expect(loadLectureProgress('student-1').completedTopicIds).toContain('topic-1');

    const toggledOff = toggleLectureTopicCompleted('student-1', 'topic-1');
    expect(toggledOff.completedTopicIds).not.toContain('topic-1');
  });
});

describe('Phase 6 — Multilingual writing practice & seed integrity', () => {
  it('counts words across English, Urdu, Sindhi, and empty text', () => {
    expect(countPracticeWords('')).toBe(0);
    expect(countPracticeWords('   \n\t  ')).toBe(0);
    expect(countPracticeWords('Time management helps students prepare.')).toBe(5);
    expect(countPracticeWords('وقت کی پابندی ضروری ہے')).toBe(5);
    expect(countPracticeWords('سنڌي زبان تمام خوبصورت آهي')).toBe(5);
  });

  it('keeps sample placeholder disclosure and covers all 3 languages × 4 categories', () => {
    expect(seedData.isSamplePlaceholder).toBe(true);
    expect(typeof seedData.disclaimer).toBe('string');
    expect(seedData.disclaimer.length).toBeGreaterThan(20);

    const langs = ['en', 'ur', 'sd'] as const;
    const categories = ['short', 'long', 'grammar', 'essay'] as const;

    for (const lang of langs) {
      for (const category of categories) {
        const match = seedData.prompts.find((p) => p.language === lang && p.category === category);
        expect(match, `Missing prompt for ${lang}/${category}`).toBeDefined();
      }
    }
  });
});
