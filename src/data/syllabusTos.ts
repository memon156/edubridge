import type { ClassLevel, SubjectId } from '../types/edu';

export interface ChapterTosRow {
  chapterId: string;
  approxMarks: number;
  weightagePct: number;
  sloFocus: string[];
  highYieldTypes: string[];
  boardNote?: string;
}

export interface SubjectTosBlueprint {
  classLevel: ClassLevel;
  subject: SubjectId;
  isEstimated: true;
  boardAuthority: string;
  verificationNote: string;
  theoryMarks: number;
  practicalMarks: number;
  totalMarks: number;
  examDuration: string;
  sectionA: { title: string; marks: number; pct: number; detail: string };
  sectionB: { title: string; marks: number; pct: number; detail: string };
  sectionC: { title: string; marks: number; pct: number; detail: string };
  sloDomains: { knowledgePct: number; understandingPct: number; applicationPct: number };
  chapterWeights: ChapterTosRow[];
}

const TOS_BLUEPRINTS: SubjectTosBlueprint[] = [
  {
    classLevel: '10',
    subject: 'biology',
    isEstimated: true,
    boardAuthority: 'BISE Hyderabad / BSEK Karachi (Estimated Practice Pattern — Not Official)',
    verificationNote: 'Estimated weightage, not official. Illustrative 60 theory + 15 practical mark split for practice planning; verify against the latest board notification.',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'Section A (MCQs)', marks: 12, pct: 20, detail: '12 compulsory MCQs (1 mark each)' },
    sectionB: { title: 'Section B (Short)', marks: 24, pct: 40, detail: '8 of 12 short answers (3 marks each)' },
    sectionC: { title: 'Section C (Long)', marks: 24, pct: 40, detail: '3 of 4 detailed/diagram Qs (8 marks each)' },
    sloDomains: { knowledgePct: 30, understandingPct: 45, applicationPct: 25 },
    chapterWeights: [
      { chapterId: 'bio-10-ch1', approxMarks: 18, weightagePct: 30, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['Diagram', 'Short Q', 'MCQ'] },
      { chapterId: 'bio-10-ch2', approxMarks: 22, weightagePct: 37, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['Long Q', 'Short Q', 'Diagram'] },
      { chapterId: 'bio-10-ch3', approxMarks: 20, weightagePct: 33, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['Short Q', 'MCQ', 'Pathway'] },
    ],
  },
  {
    classLevel: '9',
    subject: 'physics',
    isEstimated: true,
    boardAuthority: 'BISE Hyderabad / BSEK Karachi (Estimated Practice Pattern — Not Official)',
    verificationNote: 'Estimated weightage, not official. Illustrative 60 theory + 15 practical mark split for practice planning; verify against the latest board notification.',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'Section A (MCQs)', marks: 12, pct: 20, detail: '12 compulsory MCQs (1 mark each)' },
    sectionB: { title: 'Section B (Short)', marks: 24, pct: 40, detail: '8 of 12 short & numerical Qs (3 marks each)' },
    sectionC: { title: 'Section C (Long)', marks: 24, pct: 40, detail: '3 of 4 derivations/numericals (8 marks each)' },
    sloDomains: { knowledgePct: 25, understandingPct: 40, applicationPct: 35 },
    chapterWeights: [
      { chapterId: 'phy-9-ch2', approxMarks: 22, weightagePct: 37, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['Derivation', 'Graph', 'Numerical'] },
      { chapterId: 'phy-9-ch3', approxMarks: 20, weightagePct: 33, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['Laws', 'Numerical', 'MCQ'] },
      { chapterId: 'phy-9-ch6', approxMarks: 18, weightagePct: 30, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['Short Q', 'Numerical'] },
    ],
  },
  {
    classLevel: '10',
    subject: 'mathematics',
    isEstimated: true,
    boardAuthority: 'BISE Hyderabad / BSEK Karachi (Estimated Practice Pattern — Not Official)',
    verificationNote: 'Estimated weightage, not official. Illustrative 75 theory mark split for practice planning; verify against the latest board notification.',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'Section A (MCQs)', marks: 15, pct: 20, detail: '15 compulsory objective MCQs' },
    sectionB: { title: 'Section B (Short)', marks: 30, pct: 40, detail: '6 of 9 short problems (5 marks each)' },
    sectionC: { title: 'Section C (Long)', marks: 30, pct: 40, detail: '3 of 5 theorems/long problems (10 marks each)' },
    sloDomains: { knowledgePct: 20, understandingPct: 40, applicationPct: 40 },
    chapterWeights: [
      { chapterId: 'mth-10-ch1', approxMarks: 35, weightagePct: 47, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['Venn Diagram', 'Short Q'] },
      { chapterId: 'mth-10-ch2', approxMarks: 40, weightagePct: 53, sloFocus: ['Application'], highYieldTypes: ['Quadratic Proof', 'Discriminant', 'MCQ'] },
    ],
  },
];

export function getSubjectTos(classLevel: ClassLevel, subject: SubjectId): SubjectTosBlueprint | null {
  return TOS_BLUEPRINTS.find((b) => b.classLevel === classLevel && b.subject === subject) || null;
}

export function getChapterTos(chapterId: string): ChapterTosRow | null {
  for (const bp of TOS_BLUEPRINTS) {
    const match = bp.chapterWeights.find((row) => row.chapterId === chapterId);
    if (match) return match;
  }
  return null;
}
