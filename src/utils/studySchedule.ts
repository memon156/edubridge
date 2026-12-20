import type { SubjectId } from '../types/edu';

export interface SubjectScoreInput {
  subject: SubjectId;
  name: string;
  averageScore: number | null;
}

export interface SubjectStudyAllocation {
  subject: SubjectId;
  name: string;
  averageScore: number | null;
  weight: number;
  minutesPerDay: number;
  totalHours: number;
  priority: 'high' | 'medium' | 'steady';
}

export interface WeightedStudySchedule {
  daysRemaining: number;
  dailyHours: number;
  totalHours: number;
  allocations: SubjectStudyAllocation[];
}

/**
 * Calculates remaining days until an exam date (minimum 1 day).
 */
export function computeDaysUntilExam(examDateIso: string, nowMs = Date.now()): number {
  const targetMs = Date.parse(`${examDateIso}T23:59:59`);
  if (!Number.isFinite(targetMs)) return 1;
  const diffDays = Math.ceil((targetMs - nowMs) / 86_400_000);
  return Math.max(1, diffDays);
}

/**
 * Splits daily study hours across subjects, giving more time to subjects with lower scores.
 * Subjects without a recorded score default to a neutral 60% score assumption.
 */
export function buildWeightedStudySchedule(params: {
  examDate: string;
  dailyHours: number;
  subjects: SubjectScoreInput[];
  nowMs?: number;
}): WeightedStudySchedule {
  const daysRemaining = computeDaysUntilExam(params.examDate, params.nowMs);
  const dailyHours = Math.max(0.5, Math.min(16, Number(params.dailyHours) || 1));
  const totalHours = Number((daysRemaining * dailyHours).toFixed(1));
  const subjects = params.subjects;

  if (subjects.length === 0) {
    return { daysRemaining, dailyHours, totalHours, allocations: [] };
  }

  // Lower score => higher weight. Floor of 10 keeps strong subjects in steady revision.
  const rawWeights = subjects.map((s) => {
    const score = s.averageScore === null ? 60 : Math.max(0, Math.min(100, s.averageScore));
    const weight = Math.max(10, 110 - score);
    return { ...s, weight, score };
  });

  const weightSum = rawWeights.reduce((sum, item) => sum + item.weight, 0);
  const dailyMinutes = Math.round(dailyHours * 60);

  const allocations: SubjectStudyAllocation[] = rawWeights
    .map((item) => {
      const share = item.weight / weightSum;
      const minutesPerDay = Math.max(5, Math.round(dailyMinutes * share));
      const subjectTotalHours = Number(((minutesPerDay / 60) * daysRemaining).toFixed(1));
      const priority: SubjectStudyAllocation['priority'] =
        item.score < 60 ? 'high' : item.score < 80 ? 'medium' : 'steady';

      return {
        subject: item.subject,
        name: item.name,
        averageScore: item.averageScore,
        weight: Number(share.toFixed(4)),
        minutesPerDay,
        totalHours: subjectTotalHours,
        priority,
      };
    })
    .sort((a, b) => b.minutesPerDay - a.minutesPerDay);

  return {
    daysRemaining,
    dailyHours,
    totalHours,
    allocations,
  };
}
