import { describe, expect, it } from 'vitest';
import { hasVerifiedSourceReference } from '../components/QuestionVerificationBadge';
import { BIO_9_TOP_100_QUESTIONS } from '../data/bio9Top100Questions';
import { MCQ_BANK, SOLVED_QA } from '../data/curriculum';
import { getSubjectTos } from '../data/syllabusTos';

describe('Task 1 — Honest content labels and estimated blueprints', () => {
  it('treats questions as verified only when a non-empty sourceReference exists', () => {
    expect(hasVerifiedSourceReference(undefined)).toBe(false);
    expect(hasVerifiedSourceReference('')).toBe(false);
    expect(hasVerifiedSourceReference('   ')).toBe(false);
    expect(hasVerifiedSourceReference('BISE Hyderabad 2023 Q4')).toBe(true);
    expect(hasVerifiedSourceReference('STBB Bio 9, p. 42')).toBe(true);
  });

  it('does not claim unreferenced curriculum items as verified-past-paper or stbb-textbook', () => {
    const allItems = [...MCQ_BANK, ...SOLVED_QA, ...BIO_9_TOP_100_QUESTIONS];
    for (const item of allItems) {
      if (!hasVerifiedSourceReference(item.sourceReference)) {
        expect(item.sourceTier, `${item.id} has unreferenced tier ${item.sourceTier}`).not.toBe('verified-past-paper');
        expect(item.sourceTier, `${item.id} has unreferenced tier ${item.sourceTier}`).not.toBe('stbb-textbook');
        expect(item.syllabusStatus, `${item.id} has unreferenced status`).not.toBe('stbb-verified');
      }
    }
  });

  it('marks every ToS blueprint as estimated and not official', () => {
    const samples = [
      getSubjectTos('10', 'biology'),
      getSubjectTos('9', 'physics'),
      getSubjectTos('10', 'mathematics'),
    ];
    for (const bp of samples) {
      expect(bp).not.toBeNull();
      expect(bp?.isEstimated).toBe(true);
      expect(bp?.verificationNote.toLowerCase()).toContain('not official');
    }
  });
});
