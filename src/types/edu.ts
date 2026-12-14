export type ClassLevel = '9' | '10';
export type SubjectId =
  | 'biology'
  | 'physics'
  | 'chemistry'
  | 'mathematics'
  | 'english'
  | 'computer-science'
  | 'urdu'
  | 'sindhi'
  | 'islamiat'
  | 'pakistan-studies';

export type TutorSubjectId = SubjectId | 'general-science' | 'general-knowledge';
export type Language = 'en' | 'ur';
export type MediumLanguage = 'English' | 'Urdu' | 'Sindhi';
export type ContentStatus = 'draft' | 'under-review' | 'verified' | 'published';
export type SubjectCategory = 'science' | 'math-lang' | 'compulsory';

export interface SubjectMetaItem {
  id: SubjectId;
  name: string;
  nameUr: string;
  accent: string;
  code: string;
  classLevels: ClassLevel[];
  category: SubjectCategory;
  electiveGroup?: string;
  isCustom?: boolean;
  contentStatus?: ContentStatus;
}

export type BoardName = 'BISE Hyderabad' | 'BSEK Karachi' | 'Sindh Textbook Board' | 'Independent Archive';
export type PaperVerificationStatus = 'verified-official' | 'model-paper' | 'practice-paper' | 'independent-archive';
export type PaperExamType = 'Annual Past Paper' | 'Official Model Paper' | 'Practice Paper' | 'Guess / Target Paper';

export interface ChapterResourceItem {
  id: string;
  chapterId: string;
  title: string;
  description: string;
  url?: string;
}

export interface ChapterInfo {
  id: string;
  number: number;
  classLevel: ClassLevel;
  subject: SubjectId;
  title: string;
  titleUr: string;
  summary: string;
  keyObjectives: string[];
  estimatedMinutes: number;
  diagramId?: string;
  textbookId?: string;
  contentStatus?: ContentStatus;
  isCustom?: boolean;
  visualConcept?: 'respiration-gas' | 'cell-osmosis' | 'wave-shm' | 'ohms-current' | 'bohr-electrons' | 'photosynthesis-flow';
}

export interface TextbookRecord {
  id: string;
  title: string;
  titleUr: string;
  subject: SubjectId;
  classLevel: ClassLevel;
  board: BoardName;
  edition: string;
  language: MediumLanguage;
  description: string;
  pdfUrl?: string;
  officialPortalUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;
  chaptersList: string[];
  definitions: Array<{ term: string; definition: string }>;
  exercisesCount: number;
  availability: 'uploaded-pdf' | 'chapter-guide' | 'not-uploaded';
  contentStatus: ContentStatus;
  updatedAt: string;
}

export interface PastPaper {
  id: string;
  title: string;
  subject: SubjectId;
  classLevel: ClassLevel;
  board: BoardName;
  year: number;
  examType: PaperExamType;
  verificationStatus: PaperVerificationStatus;
  sourceLabel: string;
  description: string;
  url?: string;
  pdfDataUrl?: string;
  fileName?: string;
  fileSizeBytes?: number;
  isUploaded?: boolean;
  language?: MediumLanguage;
  solutionStatus?: 'Solved' | 'Unsolved' | 'Marking Scheme';
  isRepeated?: boolean;
  contentStatus?: ContentStatus;
  tags: string[];
  createdAt: string;
}

export interface MCQQuestion {
  id: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  chapterId: string;
  chapterTitle: string;
  topic: string;
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  sourceNote?: string;
  diagramId?: string;
  isBoardImportant?: boolean;
  contentStatus?: ContentStatus;
}

export interface SolvedQuestion {
  id: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  chapterId: string;
  chapterTitle: string;
  type: 'short' | 'long' | 'mcq';
  question: string;
  answer: string;
  keyPoints?: string[];
  marks: number;
  boardStyleTip?: string;
  language?: MediumLanguage;
  isBoardImportant?: boolean;
  contentStatus?: ContentStatus;
}

export interface AdminStructuredNote {
  id: string;
  title: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  chapterId: string;
  chapter: string;
  language: MediumLanguage;
  overview: string;
  keyConcepts: string[];
  definitions: Array<{ term: string; meaning: string }>;
  explanations: string;
  formulas: string[];
  solvedExamples: string;
  shortQuestions: Array<{ q: string; a: string }>;
  longQuestions: Array<{ q: string; a: string }>;
  mcqsSummary: string[];
  diagramsToPractice: string[];
  commonMistakes: string[];
  quickRevisionSheet: string;
  contentStatus: ContentStatus;
  updatedAt: string;
}

export interface DiagramAnnotation {
  id: string;
  label: string;
  x: number;
  y: number;
  description: string;
}

export interface ScienceDiagram {
  id: string;
  title: string;
  titleUr: string;
  subject: SubjectId;
  classLevel: ClassLevel;
  chapterTitle: string;
  summary: string;
  keyTakeaways: string[];
  viewBox: string;
  annotations: DiagramAnnotation[];
  contentStatus?: ContentStatus;
  renderType:
    | 'respiratory'
    | 'plant-cell'
    | 'animal-cell'
    | 'digestive'
    | 'photosynthesis'
    | 'water-cycle'
    | 'reflection-refraction'
    | 'neuron'
    | 'urinary'
    | 'heart'
    | 'prism-optics'
    | 'ohms-circuit'
    | 'bohr-atom'
    | 'ph-scale'
    | 'mitosis-meiosis'
    | 'human-brain'
    | 'magnetic-fields'
    | 'chemical-bonding'
    | 'periodic-table'
    | 'geometry-figures'
    | 'math-graphs'
    | 'enzyme-lock-key'
    | 'nephron'
    | 'reflex-arc'
    | 'flower-reproduction'
    | 'dna-helix'
    | 'carbon-nitrogen-cycle'
    | 'vernier-micrometer'
    | 'kinematics-graphs'
    | 'pendulum-shm'
    | 'convex-lens-ray'
    | 'logic-gates'
    | 'electrolysis-cell'
    | 'solvay-haber'
    | 'venn-sets'
    | 'trigonometry-ratios'
    | 'network-topologies';
}

export interface TopicFrequencyItem {
  id: string;
  topic: string;
  chapter: string;
  frequencyScore: number;
  appearancesInSample: number;
  questionTypes: ('MCQ' | 'Short' | 'Long')[];
  priority: 'High' | 'Medium' | 'Foundational';
  revisionTip: string;
}

export interface PaperIntelligenceDataset {
  subject: SubjectId;
  classLevel: ClassLevel;
  isSampleData: true;
  methodologyNote: string;
  topics: TopicFrequencyItem[];
}

export interface StudentNote {
  id: string;
  title: string;
  subject: SubjectId;
  classLevel: ClassLevel;
  chapter: string;
  folder: string;
  tags: string[];
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudyTask {
  id: string;
  title: string;
  subject: SubjectId;
  dueDate: string;
  completed: boolean;
  priority: 'high' | 'medium' | 'low';
  source: 'manual' | 'quiz-mistake' | 'ai-plan';
  notes?: string;
  createdAt: string;
}

export interface QuizAttempt {
  id: string;
  date: string;
  classLevel: ClassLevel | 'all';
  subject: SubjectId | 'all';
  chapterId?: string;
  totalQuestions: number;
  correctCount: number;
  percentage: number;
  durationSeconds: number;
  timedMode: boolean;
  mode?: 'topic' | 'chapter' | 'subject' | 'full-book' | 'exam-sim' | 'daily';
  missedQuestionIds: string[];
  weakTopics: string[];
  weakChapters?: string[];
}

export interface ShortLongTestAttempt {
  id: string;
  date: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  chapterId: string;
  type: 'short' | 'long';
  questionId: string;
  question: string;
  studentAnswer: string;
  marks: number;
  aiFeedback?: string;
  selfScorePct?: number;
}

export interface ExamSimulationAttempt {
  id: string;
  date: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  board: BoardName;
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  durationSeconds: number;
  mcqCount: number;
  shortCount: number;
  longCount: number;
  weakChapters: string[];
}

export interface RecentOpenedItem {
  id: string;
  type: 'note' | 'textbook' | 'chapter' | 'paper';
  title: string;
  subtitle: string;
  route: string;
  openedAt: string;
}

export interface FormulaVariable {
  symbol: string;
  name: string;
  unit: string;
  defaultValue: number;
  min?: number;
  step?: number;
}

export interface FormulaDefinition {
  id: string;
  name: string;
  subject: SubjectId;
  classLevel: ClassLevel;
  chapter: string;
  equation: string;
  plainDescription: string;
  workedExample: string;
  variables: FormulaVariable[];
  calculatorType:
    | 'newton-second'
    | 'ohms-law'
    | 'average-speed'
    | 'pythagoras'
    | 'triangle-area'
    | 'moles'
    | 'photosynthesis'
    | 'respiration'
    | 'kinetic-energy'
    | 'wave-speed'
    | 'quadratic'
    | 'density'
    | 'kinematics-velocity';
}

export interface StudentProfile {
  name: string;
  classLevel: ClassLevel;
  board: BoardName;
  avatarUrl: string;
  targetExamDate: string;
  dailyGoalMinutes: number;
  studyStreakDays: number;
  lastActiveDate: string;
  email?: string;
}

export interface StudySessionLog {
  id: string;
  date: string;
  subject: SubjectId;
  minutes: number;
  activity: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  category: 'planner' | 'quiz' | 'system' | 'exam' | 'achievement';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  source?: 'gemini' | 'error';
  feedback?: 'helpful' | 'not-helpful' | null;
  usedNotesCount?: number;
  imageName?: string;
}

export interface AiConversationThread {
  id: string;
  title: string;
  subject: TutorSubjectId;
  classLevel: ClassLevel | 'general';
  messages: ChatMessage[];
  updatedAt: string;
}

export interface XpRewardEntry {
  id: string;
  sourceKey: string;
  label: string;
  points: number;
  date: string;
}

export interface AchievementRule {
  id: string;
  title: string;
  description: string;
  xpBonus: number;
  icon: 'award' | 'microscope' | 'calculator' | 'flask' | 'book' | 'star';
  enabled: boolean;
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: string;
}

export interface DailyChallengeRecord {
  date: string;
  questionIds: string[];
  answers: Record<string, number>;
  completed: boolean;
  score: number;
  xpAwarded: number;
}

export interface SystemErrorLog {
  id: string;
  timestamp: string;
  route: string;
  message: string;
  severity: 'warn' | 'error';
}
