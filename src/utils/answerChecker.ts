export interface AnswerCheckResult {
  found: string[];
  missing: string[];
  scorePercent: number;
  totalKeyPoints: number;
  hasInput: boolean;
}

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'is',
  'are',
  'was',
  'were',
  'of',
  'to',
  'in',
  'on',
  'for',
  'and',
  'or',
  'by',
  'with',
  'from',
  'as',
  'at',
  'that',
  'this',
  'it',
  'its',
  'be',
  'into',
  'which',
  'their',
  'also',
  'can',
  'has',
  'have',
  'had',
  'not',
]);

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeKeywords(text: string): string[] {
  const words = normalizeText(text).split(' ').filter(Boolean);
  const meaningful = words.filter((w) => w.length > 2 && !STOP_WORDS.has(w));
  return meaningful.length > 0 ? meaningful : words;
}

function lightStemMatch(keyword: string, answerTokens: Set<string>): boolean {
  if (answerTokens.has(keyword)) return true;
  if (keyword.length >= 4) {
    const stem = keyword.slice(0, Math.max(4, keyword.length - 2));
    for (const tok of answerTokens) {
      if (tok.startsWith(stem) || (tok.length >= 4 && keyword.startsWith(tok.slice(0, Math.max(4, tok.length - 2))))) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Checks a student's short or long written answer against a question's keyPoints.
 * Returns which key points were matched, which are missing, and a percentage score.
 */
export function checkAnswerKeyPoints(studentAnswer: string, keyPoints: string[]): AnswerCheckResult {
  const cleanPoints = keyPoints.map((kp) => kp.trim()).filter(Boolean);
  const normalizedAnswer = normalizeText(studentAnswer);
  if (!normalizedAnswer || cleanPoints.length === 0) {
    return {
      found: [],
      missing: cleanPoints,
      scorePercent: 0,
      totalKeyPoints: cleanPoints.length,
      hasInput: Boolean(normalizedAnswer),
    };
  }

  const answerTokens = new Set(normalizedAnswer.split(' ').filter(Boolean));
  const found: string[] = [];
  const missing: string[] = [];

  for (const point of cleanPoints) {
    const normalizedPoint = normalizeText(point);
    if (normalizedPoint && normalizedAnswer.includes(normalizedPoint)) {
      found.push(point);
      continue;
    }

    const keywords = tokenizeKeywords(point);
    if (keywords.length === 0) {
      missing.push(point);
      continue;
    }

    let matched = 0;
    for (const kw of keywords) {
      if (lightStemMatch(kw, answerTokens)) {
        matched += 1;
      }
    }

    const requiredRatio = keywords.length <= 2 ? 1 : 0.6;
    if (matched / keywords.length >= requiredRatio) {
      found.push(point);
    } else {
      missing.push(point);
    }
  }

  const scorePercent = Math.round((found.length / cleanPoints.length) * 100);
  return {
    found,
    missing,
    scorePercent,
    totalKeyPoints: cleanPoints.length,
    hasInput: true,
  };
}
