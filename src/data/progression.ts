export interface LevelProgress {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  xpRequiredForNext: number;
  progressPercent: number;
}

/**
 * Pure deterministic XP curve:
 * - Level 1 starts at 0 XP
 * - Each level L requires 100 + (L - 1) * 50 XP to reach L + 1
 */
export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 100 + (safeLevel - 1) * 50;
}

export function calculateLevelFromXp(rawTotalXp: number): LevelProgress {
  const totalXp = Number.isFinite(rawTotalXp) && rawTotalXp > 0 ? Math.floor(rawTotalXp) : 0;

  let level = 1;
  let remaining = totalXp;
  let needed = xpRequiredForLevel(level);

  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = xpRequiredForLevel(level);
  }

  const progressPercent = needed > 0 ? Math.min(100, Math.round((remaining / needed) * 100)) : 0;

  return {
    level,
    totalXp,
    currentLevelXp: remaining,
    xpRequiredForNext: needed,
    progressPercent,
  };
}

export interface AchievementStatus {
  id: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  current: number;
  target: number;
  unlocked: boolean;
}

export function computeAchievements(stats: {
  roomsCreated: number;
  roomsJoined: number;
  matchesPlayed: number;
  wins: number;
  eliminations: number;
}): AchievementStatus[] {
  return [
    {
      id: 'first_host',
      titleAr: 'مضيف الغرفة',
      titleEn: 'Room Host',
      descAr: 'أنشئ غرفة محلية واحدة فعلياً',
      descEn: 'Create 1 real local room',
      current: Math.min(1, stats.roomsCreated),
      target: 1,
      unlocked: stats.roomsCreated >= 1,
    },
    {
      id: 'first_join',
      titleAr: 'رفيق الشبكة',
      titleEn: 'LAN Teammate',
      descAr: 'انضم إلى غرفة محلية',
      descEn: 'Join a local room',
      current: Math.min(1, stats.roomsJoined),
      target: 1,
      unlocked: stats.roomsJoined >= 1,
    },
    {
      id: 'first_match',
      titleAr: 'بداية المعركة',
      titleEn: 'First Match',
      descAr: 'أكمل مباراة واحدة',
      descEn: 'Complete 1 match',
      current: Math.min(1, stats.matchesPlayed),
      target: 1,
      unlocked: stats.matchesPlayed >= 1,
    },
    {
      id: 'first_win',
      titleAr: 'النصر الأول',
      titleEn: 'First Victory',
      descAr: 'حقق انتصارك الأول',
      descEn: 'Earn your first victory',
      current: Math.min(1, stats.wins),
      target: 1,
      unlocked: stats.wins >= 1,
    },
    {
      id: 'sharpshooter',
      titleAr: 'قناص الغرف',
      titleEn: 'Room Sharpshooter',
      descAr: 'حقق 10 إقصاءات فعلية',
      descEn: 'Reach 10 real eliminations',
      current: Math.min(10, stats.eliminations),
      target: 10,
      unlocked: stats.eliminations >= 10,
    },
  ];
}
