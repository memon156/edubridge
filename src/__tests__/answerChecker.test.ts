import { describe, expect, it } from 'vitest';
import { checkAnswerKeyPoints } from '../utils/answerChecker';

describe('answerChecker', () => {
  it('identifies found and missing key points accurately', () => {
    const keyPoints = [
      'Cell wall provides rigid support',
      'Chloroplast performs photosynthesis',
      'Large central vacuole stores water',
    ];
    const studentAnswer =
      'A plant cell has a strong cell wall for rigid support and chloroplasts that perform photosynthesis.';

    const res = checkAnswerKeyPoints(studentAnswer, keyPoints);
    expect(res.found).toHaveLength(2);
    expect(res.missing).toEqual(['Large central vacuole stores water']);
    expect(res.scorePercent).toBe(67);
    expect(res.hasInput).toBe(true);
  });

  it('returns 0% and all key points missing when answer is empty', () => {
    const res = checkAnswerKeyPoints('   ', ['Point A', 'Point B']);
    expect(res.found).toEqual([]);
    expect(res.missing).toEqual(['Point A', 'Point B']);
    expect(res.scorePercent).toBe(0);
    expect(res.hasInput).toBe(false);
  });

  it('returns 100% when all key points are covered', () => {
    const keyPoints = ['Speed equals distance over time', 'SI unit is m/s'];
    const res = checkAnswerKeyPoints(
      'Speed equals distance over time and its SI unit is m/s.',
      keyPoints
    );
    expect(res.found).toEqual(keyPoints);
    expect(res.missing).toEqual([]);
    expect(res.scorePercent).toBe(100);
  });
});
