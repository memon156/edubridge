import { checkAnswerKeyPoints } from './answerChecker';

export type LanguagePracticeCategory = 'short' | 'long' | 'grammar' | 'essay';

export interface WordTargetRange {
  min: number;
  max: number;
  label: string;
}

export interface LanguageCheckStep {
  label: string;
  passed: boolean;
  detail: string;
}

export interface LanguageDraftCheckResult {
  hasInput: boolean;
  wordCount: number;
  targetRange: WordTargetRange;
  wordStatus: 'empty' | 'short' | 'good' | 'long';
  foundPoints: string[];
  missingPoints: string[];
  totalPoints: number;
  scorePercent: number;
  steps: LanguageCheckStep[];
}

export function getWordTargetRange(category: LanguagePracticeCategory): WordTargetRange {
  switch (category) {
    case 'short':
      return { min: 25, max: 80, label: '25–80 words' };
    case 'long':
      return { min: 80, max: 220, label: '80–220 words' };
    case 'grammar':
      return { min: 8, max: 120, label: '8–120 words' };
    case 'essay':
      return { min: 120, max: 180, label: '120–180 words' };
  }
}

export function countDraftWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Splits a prompt's existing outline hint into clear checklist items
 * without inventing new syllabus content or marking schemes.
 */
export function extractCheckpointsFromHint(hint: string): string[] {
  const cleaned = hint
    .replace(/^(?:include\s*:?\s+|use structured paragraphs\s*:\s*|passive pattern\s*:\s*)/i, '')
    .replace(/[.۔]+$/g, '')
    .trim();

  if (!cleaned) return [];

  const parts = cleaned
    .split(/[,،؛;]+|\s+(?:and|اور|۽)\s+|\s*\.\s+/i)
    .map((part) => part.replace(/^[:\-\s]+|[:\-\s]+$/g, '').trim())
    .filter((part) => part.length >= 3);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const key = part.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(part);
    }
  }
  return unique.slice(0, 6);
}

/**
 * Evaluates a Language Practice draft completely offline by checking:
 * 1) Word count against the category target range.
 * 2) Coverage of checkpoints derived from the prompt's own outline hint,
 *    reusing checkAnswerKeyPoints from answerChecker.ts.
 */
export function evaluateLanguageDraft(input: {
  text: string;
  category: LanguagePracticeCategory;
  hint: string;
  keyPoints?: string[];
}): LanguageDraftCheckResult {
  const { text, category, hint, keyPoints } = input;
  const wordCount = countDraftWords(text);
  const targetRange = getWordTargetRange(category);
  const checkpoints =
    keyPoints && keyPoints.length > 0
      ? keyPoints.map((kp) => kp.trim()).filter(Boolean)
      : extractCheckpointsFromHint(hint);

  if (wordCount === 0) {
    return {
      hasInput: false,
      wordCount: 0,
      targetRange,
      wordStatus: 'empty',
      foundPoints: [],
      missingPoints: checkpoints,
      totalPoints: checkpoints.length,
      scorePercent: 0,
      steps: [
        {
          label: 'Step 1: Word count',
          passed: false,
          detail: `Write between ${targetRange.label} for this ${category} prompt.`,
        },
        {
          label: 'Step 2: Outline checkpoints',
          passed: false,
          detail:
            checkpoints.length > 0
              ? `Cover ${checkpoints.length} sample outline point(s) listed below.`
              : 'No outline checkpoints listed for this prompt.',
        },
      ],
    };
  }

  let wordStatus: 'short' | 'good' | 'long' = 'good';
  let wordPassed = true;
  let wordDetail = `${wordCount} words — right inside the ${targetRange.label} target.`;
  if (wordCount < targetRange.min) {
    wordStatus = 'short';
    wordPassed = false;
    wordDetail = `${wordCount} words — aim for at least ${targetRange.min} words (${targetRange.label}).`;
  } else if (wordCount > targetRange.max) {
    wordStatus = 'long';
    wordPassed = false;
    wordDetail = `${wordCount} words — try trimming closer to ${targetRange.label}.`;
  }

  const keyPointResult = checkAnswerKeyPoints(text, checkpoints);
  const pointsPassed =
    keyPointResult.totalKeyPoints === 0 || keyPointResult.scorePercent >= 60;

  return {
    hasInput: true,
    wordCount,
    targetRange,
    wordStatus,
    foundPoints: keyPointResult.found,
    missingPoints: keyPointResult.missing,
    totalPoints: keyPointResult.totalKeyPoints,
    scorePercent: keyPointResult.scorePercent,
    steps: [
      {
        label: 'Step 1: Word count',
        passed: wordPassed,
        detail: wordDetail,
      },
      {
        label: 'Step 2: Outline checkpoints',
        passed: pointsPassed,
        detail:
          keyPointResult.totalKeyPoints > 0
            ? `${keyPointResult.found.length} of ${keyPointResult.totalKeyPoints} sample outline point(s) matched (${keyPointResult.scorePercent}%).`
            : 'No outline checkpoints listed for this prompt.',
      },
    ],
  };
}
