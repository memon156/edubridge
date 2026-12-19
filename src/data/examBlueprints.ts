import type {
  BoardExamMode,
  ChapterInfo,
  ClassLevel,
  CoverageAuditItem,
  MCQQuestion,
  PastPaper,
  QuestionDifficulty,
  QuestionSourceTier,
  SolvedQuestion,
  SubjectId,
  SubjectMetaItem,
} from '../types/edu';

export type ExamDifficultyMode = QuestionDifficulty | 'full-board';

export interface BlueprintSectionSpec {
  id: 'A' | 'B' | 'C';
  title: string;
  subtitle: string;
  marksPerQuestion: number;
  attemptCount: number;
  totalChoices: number;
  sectionMarks: number;
  hasInternalChoice: boolean;
  focusLabels: string[];
}

export interface SubjectExamBlueprint {
  subject: SubjectId;
  classLevel: ClassLevel;
  formatCategory: 'science' | 'mathematics' | 'language' | 'humanities' | 'computer-science';
  rtl: boolean;
  totalTheoryMarks: number;
  practicalMarks: number;
  passingMarks: number;
  passPercentage: number;
  fullBoardMinutes: number;
  quickMockMinutes: number;
  sectionA: BlueprintSectionSpec;
  sectionB: BlueprintSectionSpec;
  sectionC: BlueprintSectionSpec;
  specialNotes: string;
  boardVerificationTag: 'stbb-aligned' | 'regional-pattern';
}

export const EXAM_MODE_META: Record<
  BoardExamMode,
  {
    label: string;
    shortLabel: string;
    description: string;
    defaultMinutesFactor: number;
    mcqTarget: number;
    shortChoices: number;
    longChoices: number;
  }
> = {
  'full-board': {
    label: 'Full Board Annual Paper',
    shortLabel: 'Full Board',
    description: 'Complete BISE/BSEK pattern with Sections A, B, and C under official timing.',
    defaultMinutesFactor: 1,
    mcqTarget: 12,
    shortChoices: 6,
    longChoices: 3,
  },
  subject: {
    label: 'Subject Practice Paper',
    shortLabel: 'Subject Test',
    description: 'Balanced assessment spanning core chapters of the selected subject.',
    defaultMinutesFactor: 0.5,
    mcqTarget: 10,
    shortChoices: 5,
    longChoices: 2,
  },
  chapter: {
    label: 'Single Chapter Quiz & Test',
    shortLabel: 'Chapter Test',
    description: 'Targeted drill focused strictly on one textbook chapter.',
    defaultMinutesFactor: 0.25,
    mcqTarget: 8,
    shortChoices: 3,
    longChoices: 1,
  },
  'half-book': {
    label: 'Half-Book Term Exam',
    shortLabel: 'Half Book',
    description: 'Covers either the first half or second half of the syllabus.',
    defaultMinutesFactor: 0.65,
    mcqTarget: 10,
    shortChoices: 5,
    longChoices: 2,
  },
  'full-book': {
    label: 'Full-Book Revision Exam',
    shortLabel: 'Full Book',
    description: 'Comprehensive revision across all chapters before board finals.',
    defaultMinutesFactor: 1,
    mcqTarget: 12,
    shortChoices: 6,
    longChoices: 3,
  },
  monthly: {
    label: 'Monthly Unit Test',
    shortLabel: 'Monthly Test',
    description: 'Short scheduled unit check covering a monthly syllabus chunk.',
    defaultMinutesFactor: 0.35,
    mcqTarget: 8,
    shortChoices: 4,
    longChoices: 1,
  },
  'conceptual-hard': {
    label: 'Conceptual & Challenge Paper',
    shortLabel: 'Hard Mode',
    description: 'Prioritizes application, numerical, and board-challenge items.',
    defaultMinutesFactor: 0.6,
    mcqTarget: 10,
    shortChoices: 5,
    longChoices: 2,
  },
  'past-paper': {
    label: 'Past Paper Simulation',
    shortLabel: 'Past Paper',
    description: 'Prioritizes verified past paper and BISE-pattern questions.',
    defaultMinutesFactor: 0.85,
    mcqTarget: 12,
    shortChoices: 6,
    longChoices: 3,
  },
};

export const DIFFICULTY_MODE_META: Record<
  ExamDifficultyMode,
  { label: string; shortDesc: string }
> = {
  easy: { label: 'Foundational (Easy)', shortDesc: 'Core textbook recall and direct definitions.' },
  medium: { label: 'Standard Board (Medium)', shortDesc: 'Balanced BISE Matric difficulty mix.' },
  hard: { label: 'Analytical (Hard)', shortDesc: 'Multi-step reasoning and numerical derivations.' },
  'board-challenge': { label: 'Board Challenge', shortDesc: 'Top-tier distinction-level conceptual problems.' },
  'full-board': { label: 'Practice Board Mix', shortDesc: 'Estimated 30% easy, 50% medium, 20% analytical mix (not official).' },
};

export const SOURCE_TIER_LABELS: Record<QuestionSourceTier, { label: string; short: string }> = {
  'stbb-textbook': { label: 'Textbook Reference (if cited)', short: 'Textbook Ref' },
  'bise-pattern': { label: 'Board-Style Practice Pattern', short: 'Pattern' },
  'verified-past-paper': { label: 'Past Paper (if cited)', short: 'Past Paper Ref' },
  'textbook-exercise': { label: 'Exercise-Style Practice', short: 'Exercise' },
  'ai-conceptual-practice': { label: 'Practice (not board-verified)', short: 'Practice' },
};

export function calculateBiseGrade(percentage: number): { grade: string; label: string; passed: boolean } {
  const clamped = Math.max(0, Math.min(100, percentage));
  if (clamped >= 80) return { grade: 'A-1', label: 'Outstanding (A-1)', passed: true };
  if (clamped >= 70) return { grade: 'A', label: 'Excellent (A)', passed: true };
  if (clamped >= 60) return { grade: 'B', label: 'Very Good (B)', passed: true };
  if (clamped >= 50) return { grade: 'C', label: 'Good (C)', passed: true };
  if (clamped >= 40) return { grade: 'D', label: 'Satisfactory (D)', passed: true };
  if (clamped >= 33) return { grade: 'E', label: 'Pass (E)', passed: true };
  return { grade: 'F', label: 'Needs Improvement (Below 33%)', passed: false };
}

export function getSubjectExamBlueprint(classLevel: ClassLevel, subject: SubjectId): SubjectExamBlueprint {
  const isScience = subject === 'biology' || subject === 'physics' || subject === 'chemistry';
  const isCs = subject === 'computer-science';
  const isMath = subject === 'mathematics';
  const isRtl = subject === 'urdu' || subject === 'sindhi' || subject === 'islamiat';

  if (isScience || isCs) {
    return {
      subject,
      classLevel,
      formatCategory: isCs ? 'computer-science' : 'science',
      rtl: false,
      totalTheoryMarks: 60,
      practicalMarks: 15,
      passingMarks: 20,
      passPercentage: 33,
      fullBoardMinutes: 180,
      quickMockMinutes: 60,
      sectionA: {
        id: 'A',
        title: 'Section A — Multiple Choice Questions',
        subtitle: 'Compulsory objective paper (20% theory weightage).',
        marksPerQuestion: 1,
        attemptCount: 12,
        totalChoices: 12,
        sectionMarks: 12,
        hasInternalChoice: false,
        focusLabels: ['Definitions', 'Formulas', 'Conceptual Recall'],
      },
      sectionB: {
        id: 'B',
        title: 'Section B — Short Answer Questions',
        subtitle: 'Attempt 8 out of 12 short/numerical questions.',
        marksPerQuestion: 3,
        attemptCount: 8,
        totalChoices: 12,
        sectionMarks: 24,
        hasInternalChoice: true,
        focusLabels: ['Short Answers', 'Numericals', 'Reasoning'],
      },
      sectionC: {
        id: 'C',
        title: 'Section C — Descriptive Questions',
        subtitle: 'Attempt 3 out of 4 detailed long questions.',
        marksPerQuestion: 8,
        attemptCount: 3,
        totalChoices: 4,
        sectionMarks: 24,
        hasInternalChoice: true,
        focusLabels: ['Derivations', 'Labeled Diagrams', 'Processes'],
      },
      specialNotes: 'Science & CS theory carries 60 marks plus 15 practical marks under STBB/BISE policy.',
      boardVerificationTag: 'stbb-aligned',
    };
  }

  if (isMath) {
    return {
      subject,
      classLevel,
      formatCategory: 'mathematics',
      rtl: false,
      totalTheoryMarks: 75,
      practicalMarks: 0,
      passingMarks: 25,
      passPercentage: 33,
      fullBoardMinutes: 180,
      quickMockMinutes: 60,
      sectionA: {
        id: 'A',
        title: 'Section A — Objective MCQs',
        subtitle: '15 compulsory MCQs covering algebra, sets, and geometry.',
        marksPerQuestion: 1,
        attemptCount: 15,
        totalChoices: 15,
        sectionMarks: 15,
        hasInternalChoice: false,
        focusLabels: ['Identities', 'Theorems', 'Mental Math'],
      },
      sectionB: {
        id: 'B',
        title: 'Section B — Short Solutions',
        subtitle: 'Attempt 6 out of 9 short problems.',
        marksPerQuestion: 5,
        attemptCount: 6,
        totalChoices: 9,
        sectionMarks: 30,
        hasInternalChoice: true,
        focusLabels: ['Algebra', 'Trigonometry', 'Matrices'],
      },
      sectionC: {
        id: 'C',
        title: 'Section C — Detailed Proofs & Theorems',
        subtitle: 'Attempt 3 out of 5 long theorem/problem sets.',
        marksPerQuestion: 10,
        attemptCount: 3,
        totalChoices: 5,
        sectionMarks: 30,
        hasInternalChoice: true,
        focusLabels: ['Geometric Theorems', 'Quadratic Systems', 'Constructions'],
      },
      specialNotes: 'Show every algebraic step and geometric justification for full credit.',
      boardVerificationTag: 'stbb-aligned',
    };
  }

  if (subject === 'english') {
    return {
      subject,
      classLevel,
      formatCategory: 'language',
      rtl: false,
      totalTheoryMarks: 75,
      practicalMarks: 0,
      passingMarks: 25,
      passPercentage: 33,
      fullBoardMinutes: 180,
      quickMockMinutes: 60,
      sectionA: {
        id: 'A',
        title: 'Section A — Grammar & Reading MCQs',
        subtitle: '20 objective questions on vocabulary and grammar.',
        marksPerQuestion: 1,
        attemptCount: 20,
        totalChoices: 20,
        sectionMarks: 20,
        hasInternalChoice: false,
        focusLabels: ['Tenses', 'Voice/Narration', 'Comprehension'],
      },
      sectionB: {
        id: 'B',
        title: 'Section B — Short Questions & Grammar',
        subtitle: 'Short comprehension, translation, and sentence tasks.',
        marksPerQuestion: 5,
        attemptCount: 6,
        totalChoices: 9,
        sectionMarks: 30,
        hasInternalChoice: true,
        focusLabels: ['Prose', 'Poetry', 'Translation'],
      },
      sectionC: {
        id: 'C',
        title: 'Section C — Essay & Formal Composition',
        subtitle: 'Essay (13 marks) + Letter/Comprehension (12 marks).',
        marksPerQuestion: 12,
        attemptCount: 2,
        totalChoices: 3,
        sectionMarks: 25,
        hasInternalChoice: true,
        focusLabels: ['Essay Writing', 'Formal Letter', 'Unseen Passage'],
      },
      specialNotes: 'Section C splits 25 marks as 13 + 12 for essay and letter/comprehension.',
      boardVerificationTag: 'stbb-aligned',
    };
  }

  return {
    subject,
    classLevel,
    formatCategory: isRtl && subject !== 'islamiat' ? 'language' : 'humanities',
    rtl: isRtl,
    totalTheoryMarks: 75,
    practicalMarks: 0,
    passingMarks: 25,
    passPercentage: 33,
    fullBoardMinutes: 180,
    quickMockMinutes: 60,
    sectionA: {
      id: 'A',
      title: 'Section A — Objective MCQs',
      subtitle: '15 compulsory objective questions.',
      marksPerQuestion: 1,
      attemptCount: 15,
      totalChoices: 15,
      sectionMarks: 15,
      hasInternalChoice: false,
      focusLabels: ['Text Recall', 'Dates/Terms', 'Grammar'],
    },
    sectionB: {
      id: 'B',
      title: 'Section B — Short Answer Questions',
      subtitle: 'Attempt 6 short structured questions.',
      marksPerQuestion: 5,
      attemptCount: 6,
      totalChoices: 9,
      sectionMarks: 30,
      hasInternalChoice: true,
      focusLabels: ['Key Points', 'Tashreeh / Summary', 'Dates'],
    },
    sectionC: {
      id: 'C',
      title: 'Section C — Detailed Answers / Essays',
      subtitle: 'Attempt 3 detailed essay or commentary questions.',
      marksPerQuestion: 10,
      attemptCount: 3,
      totalChoices: 4,
      sectionMarks: 30,
      hasInternalChoice: true,
      focusLabels: ['Essay', 'Detailed Analysis', 'Citations'],
    },
    specialNotes: 'Follow Sindh Board compulsory subject marking rubrics for structured answers.',
    boardVerificationTag: 'regional-pattern',
  };
}

export function getChaptersForExamMode(
  allChapters: ChapterInfo[],
  classLevel: ClassLevel,
  subject: SubjectId,
  examMode: BoardExamMode,
  opts?: {
    chapterId?: string;
    halfPart?: 'first' | 'second';
    monthUnit?: 1 | 2 | 3;
  }
): ChapterInfo[] {
  const subjectChapters = allChapters
    .filter((c) => c.classLevel === classLevel && c.subject === subject)
    .sort((a, b) => a.number - b.number);

  if (examMode === 'chapter' && opts?.chapterId) {
    const match = subjectChapters.filter((c) => c.id === opts.chapterId);
    if (match.length > 0) return match;
  }

  if (examMode === 'half-book' && subjectChapters.length >= 2) {
    const mid = Math.ceil(subjectChapters.length / 2);
    return opts?.halfPart === 'second' ? subjectChapters.slice(mid) : subjectChapters.slice(0, mid);
  }

  if (examMode === 'monthly' && subjectChapters.length >= 3) {
    const chunk = Math.max(1, Math.ceil(subjectChapters.length / 3));
    const idx = ((opts?.monthUnit || 1) - 1) * chunk;
    return subjectChapters.slice(idx, idx + chunk);
  }

  return subjectChapters;
}

export function nextAdaptiveDifficulty(
  current: QuestionDifficulty,
  wasCorrect: boolean,
  consecutiveCorrect: number
): QuestionDifficulty {
  const order: QuestionDifficulty[] = ['easy', 'medium', 'hard', 'board-challenge'];
  const idx = Math.max(0, order.indexOf(current));
  if (wasCorrect) {
    if (consecutiveCorrect >= 1 && idx < order.length - 1) return order[idx + 1];
    return order[idx];
  }
  return idx > 0 ? order[idx - 1] : order[0];
}

export function selectAdaptiveMcq(params: {
  pool: MCQQuestion[];
  askedIds: Set<string>;
  targetDifficulty: QuestionDifficulty;
}): MCQQuestion | null {
  const remaining = params.pool.filter((m) => !params.askedIds.has(m.id));
  if (remaining.length === 0) return null;
  const exact = remaining.find((m) => (m.difficulty || 'medium') === params.targetDifficulty);
  return exact || remaining[0];
}

export function buildExamPaperAssembly(params: {
  allChapters: ChapterInfo[];
  allMcqs: MCQQuestion[];
  allQa: SolvedQuestion[];
  classLevel: ClassLevel;
  subject: SubjectId;
  examMode: BoardExamMode;
  difficultyMode: ExamDifficultyMode;
  adaptiveMode?: boolean;
  chapterId?: string;
  halfPart?: 'first' | 'second';
  monthUnit?: 1 | 2 | 3;
}) {
  const blueprint = getSubjectExamBlueprint(params.classLevel, params.subject);
  const modeMeta = EXAM_MODE_META[params.examMode] || EXAM_MODE_META['full-board'];
  const targetChapters = getChaptersForExamMode(
    params.allChapters,
    params.classLevel,
    params.subject,
    params.examMode,
    {
      chapterId: params.chapterId,
      halfPart: params.halfPart,
      monthUnit: params.monthUnit,
    }
  );
  const chapterIds = new Set(targetChapters.map((c) => c.id));

  let mcqs = params.allMcqs.filter((m) => m.classLevel === params.classLevel && m.subject === params.subject);
  let qa = params.allQa.filter((q) => q.classLevel === params.classLevel && q.subject === params.subject);
  let usedFallbackChapters = false;

  const chapMcqs = mcqs.filter((m) => chapterIds.has(m.chapterId));
  const chapQa = qa.filter((q) => chapterIds.has(q.chapterId));
  if (chapMcqs.length > 0) mcqs = chapMcqs;
  else usedFallbackChapters = true;
  if (chapQa.length > 0) qa = chapQa;

  if (mcqs.length === 0) {
    mcqs = params.allMcqs.filter((m) => m.subject === params.subject);
    usedFallbackChapters = true;
  }
  if (qa.length === 0) {
    qa = params.allQa.filter((q) => q.subject === params.subject);
  }

  const shorts = qa.filter((q) => q.type === 'short').slice(0, modeMeta.shortChoices);
  const longs = qa.filter((q) => q.type === 'long').slice(0, modeMeta.longChoices);
  const pickedMcqs = mcqs.slice(0, modeMeta.mcqTarget);
  const combined = [...pickedMcqs, ...shorts, ...longs];

  return {
    mcqs: pickedMcqs,
    shorts,
    longs,
    shortAttemptTarget: Math.min(blueprint.sectionB.attemptCount, shorts.length),
    longAttemptTarget: Math.min(blueprint.sectionC.attemptCount, longs.length),
    durationMinutes: Math.max(15, Math.round(blueprint.fullBoardMinutes * modeMeta.defaultMinutesFactor)),
    provenanceSummary: {
      verifiedPastPaperCount: combined.filter(
        (x) => x.sourceTier === 'verified-past-paper' && Boolean(x.sourceReference?.trim())
      ).length,
      stbbAlignedCount: combined.filter(
        (x) =>
          (x.sourceTier === 'stbb-textbook' && Boolean(x.sourceReference?.trim())) ||
          x.sourceTier === 'bise-pattern'
      ).length,
      practiceGeneratedCount: combined.filter(
        (x) => x.sourceTier === 'ai-conceptual-practice' || !x.sourceReference?.trim()
      ).length,
      usedFallbackChapters,
    },
  };
}

export function computeBankCoverageAudit(
  subjects: SubjectMetaItem[],
  chapters: ChapterInfo[],
  mcqs: MCQQuestion[],
  qa: SolvedQuestion[],
  papers: PastPaper[]
): CoverageAuditItem[] {
  const rows: CoverageAuditItem[] = [];
  for (const subj of subjects) {
    for (const lvl of subj.classLevels) {
      const chs = chapters.filter((c) => c.subject === subj.id && c.classLevel === lvl);
      const sm = mcqs.filter((m) => m.subject === subj.id && m.classLevel === lvl);
      const sq = qa.filter((q) => q.subject === subj.id && q.classLevel === lvl);
      const sp = papers.filter((p) => p.subject === subj.id && p.classLevel === lvl && p.verificationStatus === 'verified-official');

      const mcqChapSet = new Set(sm.map((m) => m.chapterId));
      const writtenChapSet = new Set(sq.map((q) => q.chapterId));
      const missingChapters = chs.filter((c) => !mcqChapSet.has(c.id) && !writtenChapSet.has(c.id)).map((c) => c.title);

      rows.push({
        classLevel: lvl,
        subject: subj.id,
        subjectName: subj.name,
        totalChapters: chs.length,
        chaptersWithMcqs: chs.filter((c) => mcqChapSet.has(c.id)).length,
        chaptersWithWritten: chs.filter((c) => writtenChapSet.has(c.id)).length,
        mcqCount: sm.length,
        shortCount: sq.filter((q) => q.type === 'short').length,
        longCount: sq.filter((q) => q.type === 'long').length,
        boardChallengeCount: sm.filter((m) => m.difficulty === 'board-challenge').length + sq.filter((q) => q.difficulty === 'board-challenge').length,
        verifiedPastPaperCount: sp.length,
        missingChapters,
      });
    }
  }
  return rows;
}
