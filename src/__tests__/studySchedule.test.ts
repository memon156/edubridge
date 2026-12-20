import { describe, expect, it } from 'vitest';
import { buildWeightedStudySchedule, computeDaysUntilExam } from '../utils/studySchedule';

describe('studySchedule', () => {
  it('returns at least 1 day remaining for past or same-day exam dates', () => {
    const now = Date.parse('2026-06-10T12:00:00Z');
    expect(computeDaysUntilExam('2026-06-01', now)).toBe(1);
    expect(computeDaysUntilExam('2026-06-20', now)).toBe(11);
  });

  it('gives more daily study time to subjects with lower scores', () => {
    const now = Date.parse('2026-06-01T00:00:00Z');
    const schedule = buildWeightedStudySchedule({
      examDate: '2026-06-11',
      dailyHours: 4,
      nowMs: now,
      subjects: [
        { subject: 'mathematics', name: 'Mathematics', averageScore: 30 },
        { subject: 'biology', name: 'Biology', averageScore: 90 },
        { subject: 'physics', name: 'Physics', averageScore: 55 },
      ],
    });

    expect(schedule.allocations[0].subject).toBe('mathematics');
    expect(schedule.allocations[0].priority).toBe('high');
    expect(schedule.allocations[1].subject).toBe('physics');
    expect(schedule.allocations[2].subject).toBe('biology');
    expect(schedule.allocations[0].minutesPerDay).toBeGreaterThan(
      schedule.allocations[1].minutesPerDay
    );
    expect(schedule.allocations[1].minutesPerDay).toBeGreaterThan(
      schedule.allocations[2].minutesPerDay
    );
  });

  it('defaults unscored subjects to 60% neutral weight', () => {
    const schedule = buildWeightedStudySchedule({
      examDate: '2026-12-30',
      dailyHours: 3,
      nowMs: Date.parse('2026-12-20T00:00:00Z'),
      subjects: [
        { subject: 'chemistry', name: 'Chemistry', averageScore: null },
        { subject: 'english', name: 'English', averageScore: 60 },
      ],
    });
    expect(schedule.allocations[0].minutesPerDay).toBe(schedule.allocations[1].minutesPerDay);
  });
});
