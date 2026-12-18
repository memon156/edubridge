import { calculateBiseGrade, type SubjectExamBlueprint } from '../../data/examBlueprints';
export { calculateBiseGrade };
import type { MCQQuestion, SolvedQuestion, SubjectId } from '../../types/edu';

export interface ExamChapterStat {
  chapterTitle: string;
  obtained: number;
  total: number;
  percentage: number;
}

export interface ExamBreakdownSummary {
  mcqCorrect: number;
  mcqWrong: number;
  mcqUnattempted: number;
  mcqObtainedMarks: number;
  mcqTotalMarks: number;
  shortTargetCount: number;
  longTargetCount: number;
  writtenAttemptedCount: number;
  writtenCheckedCount: number;
  writtenPendingCount: number;
  writtenObtainedMarks: number;
  writtenTotalMarks: number;
  obtainedMarks: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  gradeLabel: string;
  passed: boolean;
  isEstimatedScore: boolean;
  chapterStats: ExamChapterStat[];
  weakChapters: string[];
  strongChapters: string[];
  missedTopics: string[];
}

export function getSimShortQuestionMarks(blueprint: SubjectExamBlueprint): number {
  return blueprint.sectionB.marksPerQuestion;
}

export function getSimLongQuestionMarks(
  blueprint: SubjectExamBlueprint,
  indexWithinChosen: number,
  chosenCount: number
): number {
  if (blueprint.subject === 'english' && blueprint.sectionC.sectionMarks === 25 && chosenCount === 2) {
    return indexWithinChosen === 0 ? 13 : 12;
  }
  return blueprint.sectionC.marksPerQuestion;
}

export function computeExamBreakdown(params: {
  blueprint: SubjectExamBlueprint;
  mcqs: MCQQuestion[];
  shortQs: SolvedQuestion[];
  longQs: SolvedQuestion[];
  selectedShortIds: string[];
  selectedLongIds: string[];
  mcqAnswers: Record<string, number>;
  writtenAnswers: Record<string, string>;
  writtenSelfPct: Record<string, number | undefined>;
  customPassingPercentage?: number;
  isCustomExam?: boolean;
}): ExamBreakdownSummary {
  const {
    blueprint,
    mcqs,
    shortQs,
    longQs,
    selectedShortIds,
    selectedLongIds,
    mcqAnswers,
    writtenAnswers,
    writtenSelfPct,
    customPassingPercentage,
    isCustomExam,
  } = params;

  const defaultMcqMarksEach = blueprint.sectionA.marksPerQuestion || 1;
  let mcqCorrect = 0;
  let mcqWrong = 0;
  let mcqUnattempted = 0;
  let mcqObtainedMarks = 0;
  let mcqTotalMarks = 0;
  const missedTopicsSet = new Set<string>();

  const chapTotals = new Map<string, { obtained: number; total: number }>();
  const addChapStat = (chapterTitle: string | undefined, obtained: number, total: number) => {
    const label = (chapterTitle || 'General Syllabus').trim();
    const cur = chapTotals.get(label) || { obtained: 0, total: 0 };
    cur.obtained += obtained;
    cur.total += total;
    chapTotals.set(label, cur);
  };

  mcqs.forEach((q) => {
    const qMarks = q.marks || defaultMcqMarksEach;
    mcqTotalMarks += qMarks;
    const ans = mcqAnswers[q.id];
    if (ans === undefined) {
      mcqUnattempted += 1;
      addChapStat(q.chapterTitle, 0, qMarks);
      if (q.topic) missedTopicsSet.add(q.topic);
    } else if (ans === q.correctIndex) {
      mcqCorrect += 1;
      mcqObtainedMarks += qMarks;
      addChapStat(q.chapterTitle, qMarks, qMarks);
    } else {
      mcqWrong += 1;
      addChapStat(q.chapterTitle, 0, qMarks);
      if (q.topic) missedTopicsSet.add(q.topic);
    }
  });

  const shortTargetCount = isCustomExam
    ? shortQs.length
    : Math.min(blueprint.sectionB.attemptCount, shortQs.length);
  const longTargetCount = isCustomExam
    ? longQs.length
    : Math.min(blueprint.sectionC.attemptCount, longQs.length);

  const effectiveShortIds =
    selectedShortIds.length > 0
      ? selectedShortIds.slice(0, shortTargetCount)
      : shortQs.slice(0, shortTargetCount).map((q) => q.id);
  const effectiveLongIds =
    selectedLongIds.length > 0
      ? selectedLongIds.slice(0, longTargetCount)
      : longQs.slice(0, longTargetCount).map((q) => q.id);

  const shortMarksEach = getSimShortQuestionMarks(blueprint);
  let shortTotalMarks = 0;
  let longTotalMarks = 0;

  let writtenAttemptedCount = 0;
  let writtenCheckedCount = 0;
  let writtenPendingCount = 0;
  let writtenObtainedMarks = 0;

  const evaluateWrittenList = (items: SolvedQuestion[], activeIds: string[], isLong: boolean) => {
    const activeSet = new Set(activeIds);
    let chosenIdx = 0;
    items.forEach((q) => {
      if (!activeSet.has(q.id)) return;
      const qMarks = isCustomExam && q.marks > 0
        ? q.marks
        : isLong
        ? getSimLongQuestionMarks(blueprint, chosenIdx, longTargetCount)
        : shortMarksEach;
      chosenIdx += 1;
      if (isLong) longTotalMarks += qMarks;
      else shortTotalMarks += qMarks;

      const text = (writtenAnswers[q.id] || '').trim();
      const hasAnswer = text.length > 0;
      const pct = writtenSelfPct[q.id];

      if (hasAnswer) {
        writtenAttemptedCount += 1;
        if (typeof pct === 'number') {
          const gained = Math.round((qMarks * Math.max(0, Math.min(100, pct))) / 100);
          writtenObtainedMarks += gained;
          writtenCheckedCount += 1;
          addChapStat(q.chapterTitle, gained, qMarks);
        } else {
          // Honest scoring: unchecked written answers earn 0 until AI or self-rubric check
          writtenPendingCount += 1;
          addChapStat(q.chapterTitle, 0, qMarks);
        }
      } else {
        addChapStat(q.chapterTitle, 0, qMarks);
      }
    });
  };

  evaluateWrittenList(shortQs, effectiveShortIds, false);
  evaluateWrittenList(longQs, effectiveLongIds, true);

  const writtenTotalMarks = shortTotalMarks + longTotalMarks;
  const totalMarks = Math.max(1, mcqTotalMarks + writtenTotalMarks);
  const obtainedMarks = mcqObtainedMarks + writtenObtainedMarks;
  const percentage = Math.round((obtainedMarks / totalMarks) * 100);
  const gradeInfo = calculateBiseGrade(percentage);
  const passThreshold = typeof customPassingPercentage === 'number' ? customPassingPercentage : blueprint.passPercentage;

  const chapterStats: ExamChapterStat[] = Array.from(chapTotals.entries()).map(([chapterTitle, val]) => ({
    chapterTitle,
    obtained: val.obtained,
    total: val.total,
    percentage: val.total > 0 ? Math.round((val.obtained / val.total) * 100) : 0,
  }));

  const weakChapters = chapterStats
    .filter((c) => c.percentage < 60)
    .map((c) => c.chapterTitle);

  const strongChapters = chapterStats
    .filter((c) => c.percentage >= 70)
    .map((c) => c.chapterTitle);

  return {
    mcqCorrect,
    mcqWrong,
    mcqUnattempted,
    mcqObtainedMarks,
    mcqTotalMarks,
    shortTargetCount,
    longTargetCount,
    writtenAttemptedCount,
    writtenCheckedCount,
    writtenPendingCount,
    writtenObtainedMarks,
    writtenTotalMarks,
    obtainedMarks,
    totalMarks,
    percentage,
    grade: gradeInfo.grade,
    gradeLabel: gradeInfo.label,
    passed: percentage >= passThreshold,
    isEstimatedScore: writtenTotalMarks > 0,
    chapterStats,
    weakChapters,
    strongChapters,
    missedTopics: Array.from(missedTopicsSet).slice(0, 20),
  };
}

export function getMathQuickSymbols(subject: SubjectId): string[] {
  if (subject === 'mathematics') {
    return ['²', '³', '√', 'π', 'θ', 'Δ', '±', '×', '÷', '≤', '≥', '≠', '∈', '∪', '∩', '⇒', '∴'];
  }
  if (subject === 'physics' || subject === 'chemistry') {
    return ['²', '³', 'Δ', '→', '⇌', '°', '±', '×', '÷', '≤', '≥', 'Ω', 'μ', 'λ', 'α', 'β'];
  }
  if (subject === 'computer-science') {
    return ['#include <stdio.h>', '{ }', ';', '&&', '||', '!=', '<=', '>=', '%d', '\\n'];
  }
  return [];
}
