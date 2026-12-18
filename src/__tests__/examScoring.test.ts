import { describe, expect, it } from 'vitest';
import { calculateBiseGrade, computeExamBreakdown } from '../components/exam/examScoring';
import type { SubjectExamBlueprint } from '../data/examBlueprints';
import type { ChapterInfo, MCQQuestion, SolvedQuestion } from '../types/edu';
import { awardUniqueXp, evaluateAchievements, type GamificationRuleConfig } from '../utils/gamification';

const SAMPLE_BLUEPRINT: SubjectExamBlueprint = {
  subject: 'physics',
  classLevel: '9',
  formatCategory: 'science',
  rtl: false,
  totalTheoryMarks: 60,
  practicalMarks: 15,
  passingMarks: 20,
  passPercentage: 33,
  fullBoardMinutes: 180,
  quickMockMinutes: 60,
  sectionA: {
    id: 'A',
    title: 'MCQs',
    subtitle: 'Objective',
    marksPerQuestion: 1,
    attemptCount: 2,
    totalChoices: 2,
    sectionMarks: 2,
    hasInternalChoice: false,
    focusLabels: ['Concepts'],
  },
  sectionB: {
    id: 'B',
    title: 'Short Questions',
    subtitle: 'Subjective',
    marksPerQuestion: 4,
    attemptCount: 2,
    totalChoices: 3,
    sectionMarks: 8,
    hasInternalChoice: true,
    focusLabels: ['Definitions'],
  },
  sectionC: {
    id: 'C',
    title: 'Long Questions',
    subtitle: 'Detailed',
    marksPerQuestion: 8,
    attemptCount: 1,
    totalChoices: 2,
    sectionMarks: 8,
    hasInternalChoice: true,
    focusLabels: ['Derivations'],
  },
  specialNotes: '',
  boardVerificationTag: 'stbb-aligned',
};

const MCQS: MCQQuestion[] = [
  {
    id: 'm1',
    classLevel: '9',
    subject: 'physics',
    chapterId: 'phy-9-ch2',
    chapterTitle: 'Kinematics',
    topic: 'Acceleration',
    difficulty: 'medium',
    question: 'SI unit of acceleration?',
    options: ['m/s', 'm/s²', 'N', 'J'],
    correctIndex: 1,
    explanation: 'Change in velocity per second.',
  },
  {
    id: 'm2',
    classLevel: '9',
    subject: 'physics',
    chapterId: 'phy-9-ch3',
    chapterTitle: 'Dynamics',
    topic: 'Force',
    difficulty: 'medium',
    question: 'SI unit of force?',
    options: ['N', 'kg', 'W', 'Pa'],
    correctIndex: 0,
    explanation: 'F = ma in Newtons.',
  },
];

const SHORT_QS: SolvedQuestion[] = [
  {
    id: 's1',
    classLevel: '9',
    subject: 'physics',
    chapterId: 'phy-9-ch2',
    chapterTitle: 'Kinematics',
    type: 'short',
    question: 'Define uniform velocity.',
    answer: 'Equal displacements in equal intervals of time.',
    keyPoints: ['Equal displacement', 'Equal time'],
    marks: 4,
  },
  {
    id: 's2',
    classLevel: '9',
    subject: 'physics',
    chapterId: 'phy-9-ch3',
    chapterTitle: 'Dynamics',
    type: 'short',
    question: 'State Newton first law.',
    answer: 'Law of inertia.',
    keyPoints: ['Rest or uniform motion', 'Net external force'],
    marks: 4,
  },
];

const LONG_QS: SolvedQuestion[] = [
  {
    id: 'l1',
    classLevel: '9',
    subject: 'physics',
    chapterId: 'phy-9-ch2',
    chapterTitle: 'Kinematics',
    type: 'long',
    question: 'Derive second equation of motion.',
    answer: 's = ut + 1/2 at²',
    keyPoints: ['Velocity-time graph area'],
    marks: 8,
  },
];

describe('calculateBiseGrade', () => {
  it('assigns official BISE grades and clamps out-of-range scores', () => {
    expect(calculateBiseGrade(110)).toEqual({ grade: 'A-1', label: 'Outstanding (A-1)', passed: true });
    expect(calculateBiseGrade(80).grade).toBe('A-1');
    expect(calculateBiseGrade(72).grade).toBe('A');
    expect(calculateBiseGrade(60).grade).toBe('B');
    expect(calculateBiseGrade(50).grade).toBe('C');
    expect(calculateBiseGrade(40).grade).toBe('D');
    expect(calculateBiseGrade(33)).toEqual({ grade: 'E', label: 'Pass (E)', passed: true });
    expect(calculateBiseGrade(32)).toEqual({ grade: 'F', label: 'Needs Improvement (Below 33%)', passed: false });
    expect(calculateBiseGrade(-5).passed).toBe(false);
  });
});

describe('computeExamBreakdown', () => {
  it('marks unchecked written answers as 0 pending review while grading MCQs and checked written responses', () => {
    const summary = computeExamBreakdown({
      blueprint: SAMPLE_BLUEPRINT,
      mcqs: MCQS,
      shortQs: SHORT_QS,
      longQs: LONG_QS,
      selectedShortIds: ['s1', 's2'],
      selectedLongIds: ['l1'],
      mcqAnswers: { m1: 1, m2: 2 }, // 1 correct, 1 wrong
      writtenAnswers: {
        s1: 'Equal displacement in equal time intervals.',
        s2: 'An object remains at rest unless acted on.',
        l1: '',
      },
      writtenSelfPct: {
        s1: 75, // 3/4 marks
        s2: undefined, // attempted but unchecked => 0 marks, pending=1
      },
    });

    expect(summary.mcqCorrect).toBe(1);
    expect(summary.mcqWrong).toBe(1);
    expect(summary.mcqUnattempted).toBe(0);
    expect(summary.mcqObtainedMarks).toBe(1);
    expect(summary.mcqTotalMarks).toBe(2);

    expect(summary.writtenAttemptedCount).toBe(2);
    expect(summary.writtenCheckedCount).toBe(1);
    expect(summary.writtenPendingCount).toBe(1);
    expect(summary.writtenObtainedMarks).toBe(3);
    expect(summary.writtenTotalMarks).toBe(16); // 4 + 4 + 8

    expect(summary.obtainedMarks).toBe(4);
    expect(summary.totalMarks).toBe(18);
    expect(summary.percentage).toBe(22);
    expect(summary.passed).toBe(false);
    expect(summary.missedTopics).toEqual(['Force']);
    expect(summary.weakChapters).toContain('Dynamics');
  });

  it('splits English Section C 25-mark essay/comprehension as 13 + 12 when configured', () => {
    const englishBlueprint: SubjectExamBlueprint = {
      ...SAMPLE_BLUEPRINT,
      subject: 'english',
      sectionC: { ...SAMPLE_BLUEPRINT.sectionC, attemptCount: 2, sectionMarks: 25, marksPerQuestion: 12 },
    };
    const engLongQs: SolvedQuestion[] = [
      { ...LONG_QS[0], id: 'el1', marks: 13 },
      { ...LONG_QS[0], id: 'el2', marks: 12 },
    ];
    const summary = computeExamBreakdown({
      blueprint: englishBlueprint,
      mcqs: [],
      shortQs: [],
      longQs: engLongQs,
      selectedShortIds: [],
      selectedLongIds: ['el1', 'el2'],
      mcqAnswers: {},
      writtenAnswers: { el1: 'Essay text', el2: 'Passage text' },
      writtenSelfPct: { el1: 100, el2: 100 },
    });

    expect(summary.writtenTotalMarks).toBe(25);
    expect(summary.writtenObtainedMarks).toBe(25);
    expect(summary.percentage).toBe(100);
    expect(summary.grade).toBe('A-1');
  });
});

describe('gamification XP and achievement rules', () => {
  const chapters: ChapterInfo[] = [
    { id: 'bio-1', number: 1, classLevel: '9', subject: 'biology', title: 'Intro', titleUr: 'Intro', summary: '', keyObjectives: [], estimatedMinutes: 30 },
    { id: 'bio-2', number: 2, classLevel: '9', subject: 'biology', title: 'Cells', titleUr: 'Cells', summary: '', keyObjectives: [], estimatedMinutes: 30 },
    { id: 'phy-1', number: 1, classLevel: '9', subject: 'physics', title: 'Motion', titleUr: 'Motion', summary: '', keyObjectives: [], estimatedMinutes: 30 },
    { id: 'chem-1', number: 1, classLevel: '9', subject: 'chemistry', title: 'Matter', titleUr: 'Matter', summary: '', keyObjectives: [], estimatedMinutes: 30 },
    { id: 'math-1', number: 1, classLevel: '9', subject: 'mathematics', title: 'Sets', titleUr: 'Sets', summary: '', keyObjectives: [], estimatedMinutes: 30 },
  ];

  const config: GamificationRuleConfig = {
    xpPerChapter: 25,
    xpPerQuizCorrect: 5,
    xpPerDailyCorrect: 10,
    weeklyXpGoalDefault: 250,
    achievementRules: [
      { id: 'first-quiz', title: 'First Quiz', description: 'First quiz', xpBonus: 30, icon: 'award', enabled: true },
      { id: 'biology-explorer', title: 'Biology Explorer', description: '2 bio items', xpBonus: 40, icon: 'microscope', enabled: true },
      { id: 'science-champion', title: 'Science Champion', description: 'Bio+Phy+Chem', xpBonus: 60, icon: 'flask', enabled: true },
      { id: 'five-chapters', title: 'Five Chapters', description: '5 chapters', xpBonus: 50, icon: 'book', enabled: true },
      { id: 'perfect-score', title: 'Perfect Score', description: '100% quiz', xpBonus: 75, icon: 'star', enabled: false },
    ],
  };

  it('prevents duplicate XP awards for the same sourceKey', () => {
    const first = awardUniqueXp(0, [], { sourceKey: 'chapter:bio-1', label: 'Chapter 1', points: 25 });
    expect(first.awarded).toBe(true);
    expect(first.xp).toBe(25);

    const second = awardUniqueXp(first.xp, first.xpHistory, { sourceKey: 'chapter:bio-1', label: 'Chapter 1', points: 25 });
    expect(second.awarded).toBe(false);
    expect(second.xp).toBe(25);

    const zero = awardUniqueXp(first.xp, first.xpHistory, { sourceKey: 'bad-zero', label: 'Zero', points: 0 });
    expect(zero.awarded).toBe(false);
    expect(zero.xp).toBe(25);
  });

  it('unlocks enabled achievement badges once without double-crediting', () => {
    const res = evaluateAchievements(
      {
        xp: 100,
        xpHistory: [],
        unlockedBadges: [],
        notifications: [],
        completedChapterIds: ['bio-1', 'bio-2', 'phy-1', 'chem-1', 'math-1'],
        quizHistory: [
          {
            id: 'q1',
            date: '2026-01-01',
            classLevel: '9',
            subject: 'mathematics',
            totalQuestions: 5,
            correctCount: 5,
            percentage: 100,
            durationSeconds: 120,
            timedMode: false,
            missedQuestionIds: [],
            weakTopics: [],
          },
        ],
        dailyChallenges: {},
      },
      config,
      chapters
    );

    const badgeIds = res.unlockedBadges.map((b) => b.id);
    expect(badgeIds).toContain('first-quiz');
    expect(badgeIds).toContain('biology-explorer');
    expect(badgeIds).toContain('science-champion');
    expect(badgeIds).toContain('five-chapters');
    expect(badgeIds).not.toContain('perfect-score'); // disabled in config
    expect(res.xp).toBe(100 + 30 + 40 + 60 + 50);

    // Re-running should not award duplicates
    const resAgain = evaluateAchievements(
      {
        ...res,
        completedChapterIds: ['bio-1', 'bio-2', 'phy-1', 'chem-1', 'math-1'],
        quizHistory: [
          {
            id: 'q1',
            date: '2026-01-01',
            classLevel: '9',
            subject: 'mathematics',
            totalQuestions: 5,
            correctCount: 5,
            percentage: 100,
            durationSeconds: 120,
            timedMode: false,
            missedQuestionIds: [],
            weakTopics: [],
          },
        ],
        dailyChallenges: {},
      },
      config,
      chapters
    );
    expect(resAgain.xp).toBe(res.xp);
    expect(resAgain.unlockedBadges).toHaveLength(4);
  });

  it('unlocks mathematics-master and perfect-score when enabled and criteria met', () => {
    const fullConfig: GamificationRuleConfig = {
      ...config,
      achievementRules: [
        ...config.achievementRules.map((r) => ({ ...r, enabled: true })),
        { id: 'mathematics-master', title: 'Math Master', description: '80%+ Math', xpBonus: 50, icon: 'calculator', enabled: true },
      ],
    };
    const res = evaluateAchievements(
      {
        xp: 0,
        xpHistory: [],
        unlockedBadges: [],
        notifications: [],
        completedChapterIds: [],
        quizHistory: [
          {
            id: 'mq1',
            date: '2026-01-02',
            classLevel: '10',
            subject: 'mathematics',
            totalQuestions: 5,
            correctCount: 4,
            percentage: 80,
            durationSeconds: 90,
            timedMode: true,
            missedQuestionIds: ['q5'],
            weakTopics: ['Quadratic'],
          },
        ],
        dailyChallenges: {
          '2026-01-02': {
            date: '2026-01-02',
            questionIds: ['q1', 'q2'],
            answers: { q1: 0, q2: 1 },
            score: 2,
            completed: true,
            xpAwarded: 20,
          },
        },
      },
      fullConfig,
      chapters
    );
    const badgeIds = res.unlockedBadges.map((b) => b.id);
    expect(badgeIds).toContain('first-quiz');
    expect(badgeIds).toContain('mathematics-master');
    expect(badgeIds).toContain('perfect-score');
    expect(res.xp).toBe(30 + 50 + 75);
  });
});
