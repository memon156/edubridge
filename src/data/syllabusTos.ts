import type { ClassLevel, SubjectId } from '../types/edu';

export type SloCognitiveLevel = 'Knowledge' | 'Understanding' | 'Application';

export interface ChapterTosWeight {
  chapterId: string;
  approxMarks: number;
  weightagePct: number;
  sloFocus: SloCognitiveLevel[];
  highYieldTypes: Array<'MCQ' | 'Short (Sec B)' | 'Long / Theorem (Sec C)' | 'Diagram / Numerical'>;
  boardNote?: string;
}

export interface SubjectTosBlueprint {
  id: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  boardAuthority: string;
  theoryMarks: number;
  practicalMarks: number;
  totalMarks: number;
  examDuration: string;
  sectionA: { title: string; marks: number; pct: number; detail: string };
  sectionB: { title: string; marks: number; pct: number; detail: string };
  sectionC: { title: string; marks: number; pct: number; detail: string };
  sloDomains: { knowledgePct: number; understandingPct: number; applicationPct: number };
  verificationNote: string;
  chapterWeights: ChapterTosWeight[];
}

const BIO_9_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'bio-9-ch1', approxMarks: 7, weightagePct: 12, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'bio-9-ch2', approxMarks: 5, weightagePct: 8, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'bio-9-ch3', approxMarks: 7, weightagePct: 12, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'bio-9-ch4', approxMarks: 9, weightagePct: 15, sloFocus: ['Knowledge', 'Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'], boardNote: 'Plant vs Animal cell labeled diagrams frequently tested' },
  { chapterId: 'bio-9-ch5', approxMarks: 6, weightagePct: 10, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'bio-9-ch6', approxMarks: 5, weightagePct: 8, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'bio-9-ch7', approxMarks: 7, weightagePct: 12, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'bio-9-ch8', approxMarks: 7, weightagePct: 12, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'bio-9-ch9', approxMarks: 7, weightagePct: 11, sloFocus: ['Knowledge', 'Understanding', 'Application'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
];

const BIO_10_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'bio-10-ch1', approxMarks: 8, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'bio-10-ch2', approxMarks: 8, weightagePct: 13, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'], boardNote: 'Nephron & Kidney internal anatomy are high-yield' },
  { chapterId: 'bio-10-ch3', approxMarks: 8, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'bio-10-ch4', approxMarks: 6, weightagePct: 10, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'bio-10-ch5', approxMarks: 7, weightagePct: 12, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'bio-10-ch6', approxMarks: 8, weightagePct: 13, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'], boardNote: 'Punnett square crosses & Watson-Crick DNA' },
  { chapterId: 'bio-10-ch7', approxMarks: 6, weightagePct: 10, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'bio-10-ch8', approxMarks: 5, weightagePct: 8, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'bio-10-ch9', approxMarks: 4, weightagePct: 8, sloFocus: ['Knowledge'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
];

const PHY_9_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'phy-9-ch1', approxMarks: 6, weightagePct: 10, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'phy-9-ch2', approxMarks: 8, weightagePct: 13, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'], boardNote: 'Graphical derivation of 3 equations of motion' },
  { chapterId: 'phy-9-ch3', approxMarks: 8, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'phy-9-ch4', approxMarks: 7, weightagePct: 12, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'phy-9-ch5', approxMarks: 6, weightagePct: 10, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'phy-9-ch6', approxMarks: 7, weightagePct: 12, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'phy-9-ch7', approxMarks: 6, weightagePct: 10, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'phy-9-ch8', approxMarks: 7, weightagePct: 12, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'phy-9-ch9', approxMarks: 5, weightagePct: 8, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
];

const PHY_10_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'phy-10-ch10', approxMarks: 8, weightagePct: 13, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'phy-10-ch11', approxMarks: 6, weightagePct: 10, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'phy-10-ch12', approxMarks: 8, weightagePct: 13, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'], boardNote: 'Ray diagrams + 1/f = 1/p + 1/q numericals' },
  { chapterId: 'phy-10-ch13', approxMarks: 7, weightagePct: 12, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'phy-10-ch14', approxMarks: 9, weightagePct: 15, sloFocus: ['Knowledge', 'Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'], boardNote: 'Series/parallel circuit derivations & Ohm’s Law' },
  { chapterId: 'phy-10-ch15', approxMarks: 7, weightagePct: 12, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'phy-10-ch16', approxMarks: 5, weightagePct: 8, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'phy-10-ch17', approxMarks: 5, weightagePct: 8, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'phy-10-ch18', approxMarks: 5, weightagePct: 9, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
];

const CHM_9_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'chm-9-ch1', approxMarks: 8, weightagePct: 13, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'chm-9-ch2', approxMarks: 8, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'chm-9-ch3', approxMarks: 7, weightagePct: 12, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'chm-9-ch4', approxMarks: 9, weightagePct: 15, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'chm-9-ch5', approxMarks: 7, weightagePct: 12, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'chm-9-ch6', approxMarks: 7, weightagePct: 12, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'chm-9-ch7', approxMarks: 8, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'chm-9-ch8', approxMarks: 6, weightagePct: 10, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
];

const CHM_10_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'chm-10-ch1', approxMarks: 8, weightagePct: 13, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'chm-10-ch2', approxMarks: 9, weightagePct: 15, sloFocus: ['Knowledge', 'Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'chm-10-ch3', approxMarks: 7, weightagePct: 12, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'chm-10-ch4', approxMarks: 9, weightagePct: 15, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'chm-10-ch5', approxMarks: 7, weightagePct: 12, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'chm-10-ch6', approxMarks: 6, weightagePct: 10, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'chm-10-ch7', approxMarks: 6, weightagePct: 10, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'chm-10-ch8', approxMarks: 8, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
];

const MTH_9_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'mth-9-ch1', approxMarks: 5, weightagePct: 7, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'mth-9-ch2', approxMarks: 6, weightagePct: 8, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-9-ch3', approxMarks: 6, weightagePct: 8, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-9-ch4', approxMarks: 7, weightagePct: 9, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-9-ch5', approxMarks: 5, weightagePct: 7, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'mth-9-ch6', approxMarks: 5, weightagePct: 7, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'mth-9-ch7', approxMarks: 5, weightagePct: 7, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'mth-9-ch8', approxMarks: 4, weightagePct: 5, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'mth-9-ch9', approxMarks: 6, weightagePct: 8, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'], boardNote: 'Core congruence theorem proof' },
  { chapterId: 'mth-9-ch10', approxMarks: 4, weightagePct: 5, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-9-ch11', approxMarks: 4, weightagePct: 5, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-9-ch12', approxMarks: 3, weightagePct: 4, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'mth-9-ch13', approxMarks: 5, weightagePct: 7, sloFocus: ['Application'], highYieldTypes: ['Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'mth-9-ch14', approxMarks: 3, weightagePct: 4, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-9-ch15', approxMarks: 4, weightagePct: 5, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-9-ch16', approxMarks: 3, weightagePct: 4, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
];

const MTH_10_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'mth-10-ch17', approxMarks: 7, weightagePct: 9, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-10-ch18', approxMarks: 6, weightagePct: 8, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'mth-10-ch19', approxMarks: 7, weightagePct: 9, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'], boardNote: 'Matrix inversion & Cramer’s Rule' },
  { chapterId: 'mth-10-ch20', approxMarks: 6, weightagePct: 8, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-10-ch21', approxMarks: 6, weightagePct: 8, sloFocus: ['Application'], highYieldTypes: ['Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-10-ch22', approxMarks: 6, weightagePct: 8, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-10-ch23', approxMarks: 4, weightagePct: 5, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-10-ch24', approxMarks: 4, weightagePct: 5, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-10-ch25', approxMarks: 5, weightagePct: 7, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-10-ch26', approxMarks: 5, weightagePct: 7, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-10-ch27', approxMarks: 4, weightagePct: 5, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'mth-10-ch28', approxMarks: 4, weightagePct: 5, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'] },
  { chapterId: 'mth-10-ch29', approxMarks: 5, weightagePct: 7, sloFocus: ['Application'], highYieldTypes: ['Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'mth-10-ch30', approxMarks: 6, weightagePct: 9, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
];

const CMP_9_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'cmp-9-ch1', approxMarks: 10, weightagePct: 17, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'cmp-9-ch2', approxMarks: 8, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'cmp-9-ch3', approxMarks: 8, weightagePct: 13, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'cmp-9-ch4', approxMarks: 10, weightagePct: 17, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'cmp-9-ch5', approxMarks: 8, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'cmp-9-ch6', approxMarks: 8, weightagePct: 13, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'cmp-9-ch7', approxMarks: 8, weightagePct: 14, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
];

const CMP_10_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'cmp-10-ch1', approxMarks: 8, weightagePct: 13, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Diagram / Numerical'] },
  { chapterId: 'cmp-10-ch2', approxMarks: 9, weightagePct: 15, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'cmp-10-ch3', approxMarks: 8, weightagePct: 13, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'cmp-10-ch4', approxMarks: 9, weightagePct: 15, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'cmp-10-ch5', approxMarks: 10, weightagePct: 17, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'cmp-10-ch6', approxMarks: 9, weightagePct: 15, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)', 'Diagram / Numerical'] },
  { chapterId: 'cmp-10-ch7', approxMarks: 7, weightagePct: 12, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
];

const ENG_9_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'eng-9-ch1', approxMarks: 9, weightagePct: 12, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-9-ch2', approxMarks: 8, weightagePct: 11, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-9-ch3', approxMarks: 7, weightagePct: 9, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-9-ch4', approxMarks: 8, weightagePct: 11, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-9-ch5', approxMarks: 7, weightagePct: 9, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-9-ch6', approxMarks: 7, weightagePct: 9, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-9-ch7', approxMarks: 9, weightagePct: 12, sloFocus: ['Understanding'], highYieldTypes: ['Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'eng-9-ch8', approxMarks: 20, weightagePct: 27, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
];

const ENG_10_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'eng-10-ch1', approxMarks: 10, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-10-ch2', approxMarks: 10, weightagePct: 13, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-10-ch3', approxMarks: 10, weightagePct: 13, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-10-ch4', approxMarks: 10, weightagePct: 13, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'eng-10-ch5', approxMarks: 10, weightagePct: 14, sloFocus: ['Understanding'], highYieldTypes: ['Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'eng-10-ch6', approxMarks: 25, weightagePct: 34, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
];

const URD_9_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'urd-9-ch1', approxMarks: 15, weightagePct: 20, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'urd-9-ch2', approxMarks: 15, weightagePct: 20, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'urd-9-ch3', approxMarks: 15, weightagePct: 20, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'urd-9-ch4', approxMarks: 15, weightagePct: 20, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'urd-9-ch5', approxMarks: 15, weightagePct: 20, sloFocus: ['Application'], highYieldTypes: ['Long / Theorem (Sec C)'] },
];

const URD_10_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'urd-10-ch1', approxMarks: 18, weightagePct: 24, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'urd-10-ch2', approxMarks: 18, weightagePct: 24, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'urd-10-ch3', approxMarks: 14, weightagePct: 19, sloFocus: ['Knowledge', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'urd-10-ch4', approxMarks: 25, weightagePct: 33, sloFocus: ['Application'], highYieldTypes: ['Long / Theorem (Sec C)'] },
];

const SND_9_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'snd-9-ch1', approxMarks: 20, weightagePct: 27, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'snd-9-ch2', approxMarks: 18, weightagePct: 24, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'snd-9-ch3', approxMarks: 19, weightagePct: 25, sloFocus: ['Understanding'], highYieldTypes: ['Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'snd-9-ch4', approxMarks: 18, weightagePct: 24, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
];

const SND_10_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'snd-10-ch1', approxMarks: 25, weightagePct: 33, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'snd-10-ch2', approxMarks: 25, weightagePct: 33, sloFocus: ['Understanding'], highYieldTypes: ['Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'snd-10-ch3', approxMarks: 25, weightagePct: 34, sloFocus: ['Application'], highYieldTypes: ['MCQ', 'Long / Theorem (Sec C)'] },
];

const ISL_9_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'isl-9-ch1', approxMarks: 20, weightagePct: 27, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'isl-9-ch2', approxMarks: 18, weightagePct: 24, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'isl-9-ch3', approxMarks: 19, weightagePct: 25, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'isl-9-ch4', approxMarks: 18, weightagePct: 24, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
];

const PST_10_WEIGHTS: ChapterTosWeight[] = [
  { chapterId: 'pst-10-ch1', approxMarks: 13, weightagePct: 17, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'pst-10-ch2', approxMarks: 14, weightagePct: 19, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'pst-10-ch3', approxMarks: 12, weightagePct: 16, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'pst-10-ch4', approxMarks: 12, weightagePct: 16, sloFocus: ['Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)'] },
  { chapterId: 'pst-10-ch5', approxMarks: 12, weightagePct: 16, sloFocus: ['Knowledge', 'Understanding'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
  { chapterId: 'pst-10-ch6', approxMarks: 12, weightagePct: 16, sloFocus: ['Understanding', 'Application'], highYieldTypes: ['MCQ', 'Short (Sec B)', 'Long / Theorem (Sec C)'] },
];

export const SYLLABUS_TOS_BLUEPRINTS: SubjectTosBlueprint[] = [
  {
    id: 'tos-bio-9',
    classLevel: '9',
    subject: 'biology',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours (Theory)',
    sectionA: { title: 'Section A — MCQs', marks: 12, pct: 20, detail: '12 compulsory multiple-choice questions (1 mark each)' },
    sectionB: { title: 'Section B — Short Answers', marks: 24, pct: 40, detail: 'Attempt 8 out of 12 short questions (3 marks each)' },
    sectionC: { title: 'Section C — Descriptive & Diagrams', marks: 24, pct: 40, detail: 'Attempt 2 out of 3 detailed questions (12 marks each) or 3 of 4 (8 marks each)' },
    sloDomains: { knowledgePct: 30, understandingPct: 45, applicationPct: 25 },
    verificationNote: 'Aligned with Sindh Board 20-40-40 Matric Science paper pattern (confirm exact annual choice ratio with your board date-sheet circular).',
    chapterWeights: BIO_9_WEIGHTS,
  },
  {
    id: 'tos-bio-10',
    classLevel: '10',
    subject: 'biology',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours (Theory)',
    sectionA: { title: 'Section A — MCQs', marks: 12, pct: 20, detail: '12 compulsory multiple-choice questions (1 mark each)' },
    sectionB: { title: 'Section B — Short Answers', marks: 24, pct: 40, detail: 'Attempt 8 out of 12 short questions (3 marks each)' },
    sectionC: { title: 'Section C — Descriptive & Diagrams', marks: 24, pct: 40, detail: 'Attempt 2 out of 3 detailed questions (12 marks each)' },
    sloDomains: { knowledgePct: 30, understandingPct: 45, applicationPct: 25 },
    verificationNote: 'Aligned with Sindh Board 20-40-40 Matric Science scheme (60 Theory + 15 Practical = 75 Marks).',
    chapterWeights: BIO_10_WEIGHTS,
  },
  {
    id: 'tos-phy-9',
    classLevel: '9',
    subject: 'physics',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours (Theory)',
    sectionA: { title: 'Section A — MCQs', marks: 12, pct: 20, detail: '12 compulsory MCQs covering SI units, concepts, and short numericals' },
    sectionB: { title: 'Section B — Short & Numericals', marks: 24, pct: 40, detail: 'Attempt 8 out of 12 short reasoning questions & numericals (3 marks each)' },
    sectionC: { title: 'Section C — Derivations & Long Numericals', marks: 24, pct: 40, detail: 'Attempt 2 out of 3 structured long questions (derivations + numerical parts)' },
    sloDomains: { knowledgePct: 25, understandingPct: 45, applicationPct: 30 },
    verificationNote: 'Includes conceptual reasoning + formula derivations + numerical problem-solving per Sindh SLO guidelines.',
    chapterWeights: PHY_9_WEIGHTS,
  },
  {
    id: 'tos-phy-10',
    classLevel: '10',
    subject: 'physics',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours (Theory)',
    sectionA: { title: 'Section A — MCQs', marks: 12, pct: 20, detail: '12 compulsory MCQs across Waves, Optics, Electricity & Nuclear Physics' },
    sectionB: { title: 'Section B — Short & Numericals', marks: 24, pct: 40, detail: 'Attempt 8 out of 12 short conceptual questions & numericals (3 marks each)' },
    sectionC: { title: 'Section C — Descriptive & Circuits', marks: 24, pct: 40, detail: 'Attempt 2 out of 3 long descriptive/derivation questions (12 marks each)' },
    sloDomains: { knowledgePct: 25, understandingPct: 45, applicationPct: 30 },
    verificationNote: 'Aligned with Sindh Board 60-mark Theory + 15-mark Practical Physics paper blueprint.',
    chapterWeights: PHY_10_WEIGHTS,
  },
  {
    id: 'tos-chm-9',
    classLevel: '9',
    subject: 'chemistry',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours (Theory)',
    sectionA: { title: 'Section A — MCQs', marks: 12, pct: 20, detail: '12 compulsory MCQs covering moles, atomic structure, periodicity, and bonding' },
    sectionB: { title: 'Section B — Short & Stoichiometry', marks: 24, pct: 40, detail: 'Attempt 8 out of 12 short questions, molarity/mole problems & equations' },
    sectionC: { title: 'Section C — Detailed Theory & Cells', marks: 24, pct: 40, detail: 'Attempt 2 out of 3 comprehensive questions (atomic models, bonding, electrochemistry)' },
    sloDomains: { knowledgePct: 30, understandingPct: 45, applicationPct: 25 },
    verificationNote: 'Balanced across theoretical chemistry, balanced chemical equations, and numerical stoichiometry.',
    chapterWeights: CHM_9_WEIGHTS,
  },
  {
    id: 'tos-chm-10',
    classLevel: '10',
    subject: 'chemistry',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours (Theory)',
    sectionA: { title: 'Section A — MCQs', marks: 12, pct: 20, detail: '12 compulsory MCQs covering Kc, pH, hydrocarbons, and environmental chemistry' },
    sectionB: { title: 'Section B — Short & Equations', marks: 24, pct: 40, detail: 'Attempt 8 out of 12 short questions (balanced organic reactions, pH, functional groups)' },
    sectionC: { title: 'Section C — Detailed & Industrial Processes', marks: 24, pct: 40, detail: 'Attempt 2 out of 3 long questions (Solvay process, acid-base theories, hydrocarbons)' },
    sloDomains: { knowledgePct: 30, understandingPct: 45, applicationPct: 25 },
    verificationNote: 'Aligned with Class 10 STBB Chemistry paper distribution (60 Theory + 15 Practical).',
    chapterWeights: CHM_10_WEIGHTS,
  },
  {
    id: 'tos-mth-9',
    classLevel: '9',
    subject: 'mathematics',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'Section A — MCQs', marks: 15, pct: 20, detail: '15 compulsory multiple-choice questions (1 mark each)' },
    sectionB: { title: 'Section B — Short Problems', marks: 30, pct: 40, detail: 'Attempt 6 out of 9 (5 marks) or 10 out of 15 (3 marks) per annual board format' },
    sectionC: { title: 'Section C — Long & Theorems', marks: 30, pct: 40, detail: 'Attempt 3 out of 5 detailed questions including mandatory Geometry Theorem proofs' },
    sloDomains: { knowledgePct: 20, understandingPct: 40, applicationPct: 40 },
    verificationNote: 'Mathematics carries 75 full theory marks with no separate practical exam; geometry theorem proofs are mandatory in Section C.',
    chapterWeights: MTH_9_WEIGHTS,
  },
  {
    id: 'tos-mth-10',
    classLevel: '10',
    subject: 'mathematics',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'Section A — MCQs', marks: 15, pct: 20, detail: '15 compulsory multiple-choice questions (1 mark each)' },
    sectionB: { title: 'Section B — Short Problems', marks: 30, pct: 40, detail: 'Attempt required short questions across Sets, Matrices, Variations & Trigonometry' },
    sectionC: { title: 'Section C — Long & Circle Theorems', marks: 30, pct: 40, detail: 'Attempt 3 out of 5 detailed questions (Cramer/Quadratic + Circle Theorem proofs)' },
    sloDomains: { knowledgePct: 20, understandingPct: 40, applicationPct: 40 },
    verificationNote: 'Aligned with Units 17–30 STBB Class 10 Mathematics blueprint (75 Marks total).',
    chapterWeights: MTH_10_WEIGHTS,
  },
  {
    id: 'tos-cmp-9',
    classLevel: '9',
    subject: 'computer-science',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours (Theory)',
    sectionA: { title: 'Section A — MCQs', marks: 12, pct: 20, detail: '12 compulsory MCQs across binary arithmetic, OS, networks, and HTML' },
    sectionB: { title: 'Section B — Short Answers', marks: 24, pct: 40, detail: 'Attempt 8 out of 12 short technical questions (3 marks each)' },
    sectionC: { title: 'Section C — Descriptive & Diagrams', marks: 24, pct: 40, detail: 'Attempt 2 out of 3 long questions (Network topologies, DBMS ER models, number conversions)' },
    sloDomains: { knowledgePct: 25, understandingPct: 40, applicationPct: 35 },
    verificationNote: 'Theory carries 60 marks paired with 15 marks hands-on Office/HTML/Database practical.',
    chapterWeights: CMP_9_WEIGHTS,
  },
  {
    id: 'tos-cmp-10',
    classLevel: '10',
    subject: 'computer-science',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (STBB Scheme)',
    theoryMarks: 60,
    practicalMarks: 15,
    totalMarks: 75,
    examDuration: '3 Hours (Theory)',
    sectionA: { title: 'Section A — MCQs', marks: 12, pct: 20, detail: '12 compulsory MCQs across C syntax, loops, truth tables, and algorithms' },
    sectionB: { title: 'Section B — Short & Code Tracing', marks: 24, pct: 40, detail: 'Attempt 8 out of 12 short questions including C output tracing & logic gates' },
    sectionC: { title: 'Section C — C Programs & Logic Circuits', marks: 24, pct: 40, detail: 'Attempt 2 out of 3 detailed programming / Boolean logic design questions' },
    sloDomains: { knowledgePct: 25, understandingPct: 40, applicationPct: 35 },
    verificationNote: 'Theory 60 Marks + Practical C Programming / Logic Lab 15 Marks = 75 Total.',
    chapterWeights: CMP_10_WEIGHTS,
  },
  {
    id: 'tos-eng-9',
    classLevel: '9',
    subject: 'english',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (Compulsory)',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'Section A — Objective MCQs', marks: 15, pct: 20, detail: '15 MCQs covering textbook comprehension, vocabulary, and grammar' },
    sectionB: { title: 'Section B — Short Q&A, Poetry & Grammar', marks: 35, pct: 47, detail: 'Prose short questions, poem central ideas, narration/voice, and do-as-directed' },
    sectionC: { title: 'Section C — Composition & Letters', marks: 25, pct: 33, detail: 'Paragraph/essay, formal letter or application, and unseen comprehension/translation' },
    sloDomains: { knowledgePct: 25, understandingPct: 45, applicationPct: 30 },
    verificationNote: 'Follows BSEK/BISE Class 9 English 75-mark compulsory paper layout (note: some boards offer 100-mark combined variants).',
    chapterWeights: ENG_9_WEIGHTS,
  },
  {
    id: 'tos-eng-10',
    classLevel: '10',
    subject: 'english',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (Compulsory)',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'Section A — Objective MCQs', marks: 15, pct: 20, detail: '15 MCQs from STBB prose, poems, idioms, and grammar rules' },
    sectionB: { title: 'Section B — Short Q&A & Directed Grammar', marks: 35, pct: 47, detail: 'Prose & poetry answers, conditionals, active/passive, and punctuation' },
    sectionC: { title: 'Section C — Essay, Précis & Applications', marks: 25, pct: 33, detail: 'Structured essay, formal application, and précis / translation passage' },
    sloDomains: { knowledgePct: 25, understandingPct: 45, applicationPct: 30 },
    verificationNote: 'Aligned with Class 10 Sindh Board English compulsory scheme.',
    chapterWeights: ENG_10_WEIGHTS,
  },
  {
    id: 'tos-urd-9',
    classLevel: '9',
    subject: 'urdu',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (Compulsory)',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'حصہ الف — معروضی سوالات (MCQs)', marks: 15, pct: 20, detail: '15 لازمی کثیر الانتخابی سوالات (اسباق، شعرا، اور قواعد)' },
    sectionB: { title: 'حصہ ب — تشریح و قواعد', marks: 35, pct: 47, detail: 'اشعار کی تشریح، اقتباس کی تشریح، سبق کا خلاصہ اور گرامر' },
    sectionC: { title: 'حصہ ج — مضمون و انشاء', marks: 25, pct: 33, detail: 'مضمون نویسی، درخواست یا خط اور مکالمہ' },
    sloDomains: { knowledgePct: 30, understandingPct: 45, applicationPct: 25 },
    verificationNote: 'جماعت نہم اردو لازمی کے سندھ بورڈ امتحانی خاکے کے مطابق 75 نمبر۔',
    chapterWeights: URD_9_WEIGHTS,
  },
  {
    id: 'tos-urd-10',
    classLevel: '10',
    subject: 'urdu',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (Compulsory)',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'حصہ الف — معروضی سوالات (MCQs)', marks: 15, pct: 20, detail: '15 لازمی کثیر الانتخابی سوالات (نثر، غزل و علمِ بیان)' },
    sectionB: { title: 'حصہ ب — تشریح، خلاصہ و علمِ بیان', marks: 35, pct: 47, detail: 'غزلیات و نثری اقتباسات کی تشریح، تشبیہ و استعارہ' },
    sectionC: { title: 'حصہ ج — مضمون، تلخیص و درخواست', marks: 25, pct: 33, detail: 'مضمون نویسی، عبارت کی تلخیص مع عنوان اور درخواست' },
    sloDomains: { knowledgePct: 30, understandingPct: 45, applicationPct: 25 },
    verificationNote: 'جماعت دہم اردو لازمی کے سندھ بورڈ امتحانی خاکے کے مطابق 75 نمبر۔',
    chapterWeights: URD_10_WEIGHTS,
  },
  {
    id: 'tos-snd-9',
    classLevel: '9',
    subject: 'sindhi',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'ڀاڱو الف — معروضي سوال (MCQs)', marks: 15, pct: 20, detail: '15 لازمي گهڻ چونڊ سوال (سبق، شاعري ۽ گرامر)' },
    sectionB: { title: 'ڀاڱو ب — مختصر سوال ۽ تشريح', marks: 35, pct: 47, detail: 'سبقن جا جواب، بيتن جي تشريح ۽ سنڌي گرامر' },
    sectionC: { title: 'ڀاڱو ج — مضمون ۽ خط/درخواست', marks: 25, pct: 33, detail: 'مضمون، درخواست يا خط ۽ ترجمو' },
    sloDomains: { knowledgePct: 30, understandingPct: 45, applicationPct: 25 },
    verificationNote: 'سنڌ ٽيڪسٽ بڪ بورڊ جماعت نائين سنڌي نصاب موجب 75 مارڪن جو پيپر.',
    chapterWeights: SND_9_WEIGHTS,
  },
  {
    id: 'tos-snd-10',
    classLevel: '10',
    subject: 'sindhi',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'ڀاڱو الف — معروضي سوال (MCQs)', marks: 15, pct: 20, detail: '15 لازمي گهڻ چونڊ سوال' },
    sectionB: { title: 'ڀاڱو ب — نثر و شاعري جي تشريح', marks: 35, pct: 47, detail: 'سچل سرمست ۽ شاهه لطيف جي شاعري، خلاصا ۽ گرامر' },
    sectionC: { title: 'ڀاڱو ج — مضمون ۽ ترجمو', marks: 25, pct: 33, detail: 'مضمون نويسي، ترجمو ۽ محاورن جو استعمال' },
    sloDomains: { knowledgePct: 30, understandingPct: 45, applicationPct: 25 },
    verificationNote: 'جماعت ڏهين سنڌي نصاب موجب 75 مارڪن جو پيپر.',
    chapterWeights: SND_10_WEIGHTS,
  },
  {
    id: 'tos-isl-9',
    classLevel: '9',
    subject: 'islamiat',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (Compulsory Class 9)',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'حصہ الف — معروضی سوالات (MCQs)', marks: 15, pct: 20, detail: '15 لازمی MCQs (قرآنی آیات، احادیث، ایمانیات و سیرت)' },
    sectionB: { title: 'حصہ ب — آیات و احادیث اور مختصر سوالات', marks: 36, pct: 48, detail: 'منتخب آیات و احادیث کا ترجمہ و تشریح اور مختصر سوالات' },
    sectionC: { title: 'حصہ ج — تفصیلی سوالات', marks: 24, pct: 32, detail: 'ایمانیات، عبادات، سیرتِ طیبہؐ اور اخلاق پر تفصیلی جوابات' },
    sloDomains: { knowledgePct: 35, understandingPct: 45, applicationPct: 20 },
    verificationNote: 'Standard 75-mark Class 9 Islamiat Compulsory scheme (note: confirm if your regional board conducts a 50-mark split).',
    chapterWeights: ISL_9_WEIGHTS,
  },
  {
    id: 'tos-pst-10',
    classLevel: '10',
    subject: 'pakistan-studies',
    boardAuthority: 'BSEK Karachi & BISE Hyderabad (Compulsory Class 10)',
    theoryMarks: 75,
    practicalMarks: 0,
    totalMarks: 75,
    examDuration: '3 Hours',
    sectionA: { title: 'Section A — MCQs', marks: 15, pct: 20, detail: '15 compulsory MCQs covering Ideology, History, Geography & Constitution' },
    sectionB: { title: 'Section B — Short Answers', marks: 36, pct: 48, detail: 'Short conceptual and historical questions across all 6 STBB chapters' },
    sectionC: { title: 'Section C — Descriptive Essays', marks: 24, pct: 32, detail: 'Detailed analytical answers on Two-Nation Theory, 1973 Constitution & Economy' },
    sloDomains: { knowledgePct: 35, understandingPct: 45, applicationPct: 20 },
    verificationNote: 'Standard 75-mark Class 10 Pakistan Studies Compulsory scheme.',
    chapterWeights: PST_10_WEIGHTS,
  },
];

export function getSubjectTos(classLevel: ClassLevel, subject: SubjectId): SubjectTosBlueprint | null {
  return (
    SYLLABUS_TOS_BLUEPRINTS.find((b) => b.classLevel === classLevel && b.subject === subject) ||
    SYLLABUS_TOS_BLUEPRINTS.find((b) => b.subject === subject) ||
    null
  );
}

export function getChapterTos(chapterId: string): ChapterTosWeight | null {
  for (const blueprint of SYLLABUS_TOS_BLUEPRINTS) {
    const match = blueprint.chapterWeights.find((w) => w.chapterId === chapterId);
    if (match) return match;
  }
  return null;
}
