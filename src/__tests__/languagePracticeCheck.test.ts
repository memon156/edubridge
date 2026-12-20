import { describe, expect, it } from 'vitest';
import {
  countDraftWords,
  evaluateLanguageDraft,
  extractCheckpointsFromHint,
  getWordTargetRange,
} from '../utils/languagePracticeCheck';

describe('languagePracticeCheck', () => {
  it('extracts clean checklist items from English, Urdu, and Sindhi hints', () => {
    expect(
      extractCheckpointsFromHint(
        'Include Date, Recipient address, Subject line, Salutation, and Yours obediently.'
      )
    ).toEqual(['Date', 'Recipient address', 'Subject line', 'Salutation', 'Yours obediently']);

    expect(
      extractCheckpointsFromHint('تمہید، تین الگ نکات کے پیراگراف اور مختصر اختتامیہ تحریر کریں۔')
    ).toEqual(['تمہید', 'تین الگ نکات کے پیراگراف', 'مختصر اختتامیہ تحریر کریں']);

    expect(
      extractCheckpointsFromHint('مناسب سلام، موضوع، مختصر گزارش، مهرباني ۽ پڄاڻي شامل ڪريو.')
    ).toEqual(['مناسب سلام', 'موضوع', 'مختصر گزارش', 'مهرباني', 'پڄاڻي شامل ڪريو']);
  });

  it('handles empty drafts cleanly with step-by-step guidance', () => {
    const result = evaluateLanguageDraft({
      text: '   ',
      category: 'short',
      hint: 'State one clear thesis sentence, give two practical reasons, and end with a short concluding line.',
    });

    expect(result.hasInput).toBe(false);
    expect(result.wordCount).toBe(0);
    expect(result.wordStatus).toBe('empty');
    expect(result.foundPoints).toEqual([]);
    expect(result.missingPoints.length).toBeGreaterThan(0);
    expect(result.steps.length).toBe(2);
    expect(result.steps[0].passed).toBe(false);
    expect(result.steps[1].passed).toBe(false);
  });

  it('evaluates word count targets and partial key-point coverage for English drafts', () => {
    const range = getWordTargetRange('essay');
    expect(range).toEqual({ min: 120, max: 180, label: '120–180 words' });

    const draft = 'Date: 10 March. Subject line: Lab access request. Yours obediently, Ali.';
    expect(countDraftWords(draft)).toBe(11);

    const result = evaluateLanguageDraft({
      text: draft,
      category: 'essay',
      hint: 'Include Date, Recipient address, Subject line, Salutation, and Yours obediently.',
    });

    expect(result.wordStatus).toBe('short');
    expect(result.steps[0].passed).toBe(false);
    expect(result.foundPoints).toContain('Date');
    expect(result.foundPoints).toContain('Subject line');
    expect(result.foundPoints).toContain('Yours obediently');
    expect(result.missingPoints).toContain('Recipient address');
    expect(result.missingPoints).toContain('Salutation');
    expect(result.scorePercent).toBe(60);
    expect(result.steps[1].passed).toBe(true);
  });

  it('supports Urdu and Sindhi Unicode checkpoint matching', () => {
    const result = evaluateLanguageDraft({
      text: 'تمہید کے طور پر میں کہنا چاہتا ہوں کہ اچھی عادات کامیاب بناتی ہیں۔ اختتامیہ میں صرف اتنا کہوں گا۔',
      category: 'long',
      hint: 'تمہید، تین الگ نکات کے پیراگراف اور مختصر اختتامیہ۔',
    });

    expect(result.foundPoints).toContain('تمہید');
    expect(result.missingPoints.some((p) => p.includes('تین الگ نکات'))).toBe(true);
  });
});
