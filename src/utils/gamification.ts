import type {
  AchievementRule,
  AppNotification,
  ChapterInfo,
  DailyChallengeRecord,
  QuizAttempt,
  UnlockedAchievement,
  XpRewardEntry,
} from '../types/edu';

export interface GamificationRuleConfig {
  xpPerChapter: number;
  xpPerQuizCorrect: number;
  xpPerDailyCorrect: number;
  weeklyXpGoalDefault: number;
  achievementRules: AchievementRule[];
}

export interface AchievementEvalState {
  xp: number;
  xpHistory: XpRewardEntry[];
  unlockedBadges: UnlockedAchievement[];
  notifications: AppNotification[];
  completedChapterIds: string[];
  quizHistory: QuizAttempt[];
  dailyChallenges: Record<string, DailyChallengeRecord>;
}

export function awardUniqueXp(
  currentXp: number,
  xpHistory: XpRewardEntry[],
  entry: Omit<XpRewardEntry, 'id' | 'date'> & { date?: string }
): { xp: number; xpHistory: XpRewardEntry[]; awarded: boolean } {
  if (!entry.sourceKey || entry.points <= 0) {
    return { xp: currentXp, xpHistory, awarded: false };
  }
  if (xpHistory.some((item) => item.sourceKey === entry.sourceKey)) {
    return { xp: currentXp, xpHistory, awarded: false };
  }
  const nextEntry: XpRewardEntry = {
    id: `xp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sourceKey: entry.sourceKey,
    label: entry.label,
    points: entry.points,
    date: entry.date || new Date().toISOString().slice(0, 10),
  };
  return {
    xp: currentXp + entry.points,
    xpHistory: [nextEntry, ...xpHistory].slice(0, 200),
    awarded: true,
  };
}

export function evaluateAchievements(
  state: AchievementEvalState,
  config: GamificationRuleConfig,
  chaptersList: ChapterInfo[]
): {
  xp: number;
  xpHistory: XpRewardEntry[];
  unlockedBadges: UnlockedAchievement[];
  notifications: AppNotification[];
} {
  const existingKeys = new Set(state.xpHistory.map((x) => x.sourceKey));
  const unlockedIds = new Set(state.unlockedBadges.map((b) => b.id));
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date().toISOString();

  const completedChapters = chaptersList.filter((c) => state.completedChapterIds.includes(c.id));
  const completedDailyList = Object.values(state.dailyChallenges).filter((d) => d.completed);

  const bioCount =
    completedChapters.filter((c) => c.subject === 'biology').length +
    state.quizHistory.filter((q) => q.subject === 'biology').length;
  const mathHighQuiz = state.quizHistory.some((q) => q.subject === 'mathematics' && q.percentage >= 80);
  const mathChapters = completedChapters.filter((c) => c.subject === 'mathematics').length;

  const hasBio = bioCount > 0;
  const hasPhy =
    completedChapters.some((c) => c.subject === 'physics') ||
    state.quizHistory.some((q) => q.subject === 'physics');
  const hasChem =
    completedChapters.some((c) => c.subject === 'chemistry') ||
    state.quizHistory.some((q) => q.subject === 'chemistry');

  const perfectQuiz =
    state.quizHistory.some((q) => q.percentage === 100) ||
    completedDailyList.some((d) => d.questionIds.length > 0 && d.score === d.questionIds.length);

  const criteriaMap: Record<string, boolean> = {
    'first-quiz': state.quizHistory.length >= 1 || completedDailyList.length >= 1,
    'biology-explorer': bioCount >= 2,
    'mathematics-master': mathHighQuiz || mathChapters >= 2,
    'science-champion': hasBio && hasPhy && hasChem,
    'five-chapters': state.completedChapterIds.length >= 5,
    'perfect-score': perfectQuiz,
  };

  let nextXp = state.xp;
  const nextHistory = [...state.xpHistory];
  const nextBadges = [...state.unlockedBadges];
  const nextNotifs = [...state.notifications];

  for (const rule of config.achievementRules) {
    if (!rule.enabled) continue;
    const sourceKey = `badge:${rule.id}`;
    if (unlockedIds.has(rule.id) || existingKeys.has(sourceKey)) continue;
    if (!criteriaMap[rule.id]) continue;

    unlockedIds.add(rule.id);
    existingKeys.add(sourceKey);
    nextBadges.unshift({ id: rule.id, unlockedAt: now });
    nextXp += rule.xpBonus;
    nextHistory.unshift({
      id: `xp-${Date.now()}-${rule.id}`,
      sourceKey,
      label: `Badge: ${rule.title}`,
      points: rule.xpBonus,
      date: today,
    });
    nextNotifs.unshift({
      id: `notif-badge-${rule.id}-${Date.now()}`,
      title: `Achievement Unlocked: ${rule.title}`,
      message: `${rule.description} (+${rule.xpBonus} XP bonus)`,
      createdAt: now,
      read: false,
      category: 'achievement',
    });
  }

  return {
    xp: nextXp,
    xpHistory: nextHistory.slice(0, 200),
    unlockedBadges: nextBadges,
    notifications: nextNotifs.slice(0, 25),
  };
}
