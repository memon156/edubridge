import { describe, expect, it } from 'vitest';
import { computeTopicScores } from '../utils/topicScores';
import type { MCQQuestion, QuizAttempt } from '../types/edu';

const sampleMcqs: MCQQuestion[] = [
  {
    id: 'q1',
    classLevel: '9',
    subject: 'biology',
    chapterId: 'ch1',
    chapterTitle: 'Introduction to Biology',
    question: 'Sample Q1',
    options: ['A', 'B', 'C', 'D'],
    correctIndex: 0,
    explanation: 'Exp',
    topic: 'Branches of Biology',
    difficulty: 'easy',
  },
  {
    id: 'q2',
    classLevel: '9',
    subject: 'biology',
    chapterId: 'ch1',
    chapterTitle: 'Introduction to Biology',
    question: 'Sample Q2',
    options: ['A', 'B', 'C', 'D'],
    correctIndex: 1,
    explanation: 'Exp',
    topic: 'Levels of Organization',
    difficulty: 'medium',
  },
];

describe('computeTopicScores', () => {
  it('flags topics below 60% in reviseFirst and sorts weakest first', () => {
    const quizHistory: QuizAttempt[] = [
      {
        id: 'a1',
        date: '2026-12-01T10:00:00Z',
        classLevel: '9',
        subject: 'biology',
        chapterId: 'ch1',
        totalQuestions: 4,
        correctCount: 3,
        percentage: 75,
        durationSeconds: 60,
        timedMode: true,
        missedQuestionIds: ['q1'],
        weakTopics: ['Branches of Biology'],
      },
    ];

    const { topics, reviseFirst } = computeTopicScores({
      quizHistory,
      examSimAttempts: [],
      allMcqs: sampleMcqs,
    });

    expect(reviseFirst.length).toBe(1);
    expect(reviseFirst[0].topic).toBe('Branches of Biology');
    expect(reviseFirst[0].scorePercent).toBe(0);
    expect(topics[0].scorePercent).toBeLessThan(60);
    expect(topics[1].scorePercent).toBe(100);
  });

  it('returns empty arrays when no attempts exist', () => {
    const { topics, reviseFirst } = computeTopicScores({
      quizHistory: [],
      examSimAttempts: [],
      allMcqs: sampleMcqs,
    });
    expect(topics).toEqual([]);
    expect(reviseFirst).toEqual([]);
  });
});
