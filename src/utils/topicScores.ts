import type { ExamSimulationAttempt, MCQQuestion, QuizAttempt, SubjectId } from '../types/edu';

export interface TopicScoreSummary {
  topic: string;
  subject: SubjectId;
  scorePercent: number;
  correctCount: number;
  attemptedCount: number;
  missedCount: number;
  needsRevision: boolean;
}

/**
 * Estimates per-topic accuracy percentages from quiz history and board exam attempts.
 * Topics with a score below 60% are flagged in `reviseFirst`.
 */
export function computeTopicScores(params: {
  quizHistory: QuizAttempt[];
  examSimAttempts: ExamSimulationAttempt[];
  allMcqs: MCQQuestion[];
}): { topics: TopicScoreSummary[]; reviseFirst: TopicScoreSummary[] } {
  const mcqMap = new Map<string, MCQQuestion>();
  for (const m of params.allMcqs) {
    mcqMap.set(m.id, m);
  }

  const buckets = new Map<
    string,
    { topic: string; subject: SubjectId; correct: number; attempted: number; missed: number }
  >();

  const ensureBucket = (subject: SubjectId, topic: string) => {
    const clean = topic.trim();
    const key = `${subject}:${clean.toLowerCase()}`;
    const existing = buckets.get(key);
    if (existing) return existing;
    const created = { topic: clean, subject, correct: 0, attempted: 0, missed: 0 };
    buckets.set(key, created);
    return created;
  };

  for (const attempt of params.quizHistory) {
    const sub: SubjectId = attempt.subject === 'all' ? 'biology' : attempt.subject;
    const missedSet = new Set<string>();

    // Attribute each missed question to its topic when present in the MCQ bank
    for (const qId of attempt.missedQuestionIds || []) {
      const mcq = mcqMap.get(qId);
      if (mcq) {
        const b = ensureBucket(mcq.subject, mcq.topic);
        b.attempted += 1;
        b.missed += 1;
        missedSet.add(`${mcq.subject}:${mcq.topic.trim().toLowerCase()}`);
      }
    }

    // Also include weakTopics that didn't map to an MCQ ID
    for (const wt of attempt.weakTopics || []) {
      const key = `${sub}:${wt.trim().toLowerCase()}`;
      if (!missedSet.has(key)) {
        const b = ensureBucket(sub, wt);
        b.attempted += 1;
        b.missed += 1;
      }
    }

    // Distribute correct answers cleanly across the attempt's chapter/subject topic bucket
    if (attempt.correctCount > 0) {
      const matchingTopics = attempt.chapterId
        ? Array.from(
            new Set(
              params.allMcqs
                .filter((m) => m.chapterId === attempt.chapterId)
                .map((m) => m.topic)
            )
          )
        : [];

      const fallbackTopic =
        matchingTopics.length === 1
          ? matchingTopics[0]
          : `${sub.charAt(0).toUpperCase() + sub.slice(1)} Core Topics`;

      const b = ensureBucket(sub, fallbackTopic);
      b.attempted += attempt.correctCount;
      b.correct += attempt.correctCount;
    }
  }

  for (const exam of params.examSimAttempts) {
    const missedTopics = exam.missedTopics || [];
    for (const mt of missedTopics) {
      const b = ensureBucket(exam.subject, mt);
      b.attempted += 1;
      b.missed += 1;
    }
    if (exam.percentage >= 60 && missedTopics.length === 0) {
      const b = ensureBucket(exam.subject, `${exam.subject.charAt(0).toUpperCase() + exam.subject.slice(1)} Board Exam`);
      b.attempted += 1;
      b.correct += 1;
    }
  }

  const topics: TopicScoreSummary[] = Array.from(buckets.values())
    .map((b) => {
      const scorePercent =
        b.attempted > 0 ? Math.round((b.correct / b.attempted) * 100) : 0;
      return {
        topic: b.topic,
        subject: b.subject,
        scorePercent,
        correctCount: b.correct,
        attemptedCount: b.attempted,
        missedCount: b.missed,
        needsRevision: scorePercent < 60,
      };
    })
    .sort((a, b) => a.scorePercent - b.scorePercent || b.missedCount - a.missedCount);

  return {
    topics,
    reviseFirst: topics.filter((t) => t.needsRevision),
  };
}
