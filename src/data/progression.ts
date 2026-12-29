export interface LevelProgress {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  xpRequiredForNext: number;
  progressPercent: number;
  maxCoinsCap: number;
  rank: RankDef;
}

export interface RankDef {
  id: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'heroic' | 'master' | 'grandmaster';
  minLevel: number;
  nameAr: string;
  nameEn: string;
  colorHex: string;
  glowHex: string;
}

export const RANK_TIERS: RankDef[] = [
  { id: 'bronze', minLevel: 1, nameAr: 'برونزي', nameEn: 'Bronze', colorHex: '#cd7f32', glowHex: 'rgba(205,127,50,0.4)' },
  { id: 'silver', minLevel: 3, nameAr: 'فضي', nameEn: 'Silver', colorHex: '#cbd5e1', glowHex: 'rgba(203,213,225,0.4)' },
  { id: 'gold', minLevel: 6, nameAr: 'ذهبي', nameEn: 'Gold', colorHex: '#fbbf24', glowHex: 'rgba(251,191,36,0.45)' },
  { id: 'platinum', minLevel: 10, nameAr: 'بلاتيني', nameEn: 'Platinum', colorHex: '#38bdf8', glowHex: 'rgba(56,189,248,0.45)' },
  { id: 'diamond', minLevel: 15, nameAr: 'دايموند', nameEn: 'Diamond', colorHex: '#818cf8', glowHex: 'rgba(129,140,248,0.5)' },
  { id: 'heroic', minLevel: 20, nameAr: 'بطولي (هيرويك)', nameEn: 'Heroic', colorHex: '#ef4444', glowHex: 'rgba(239,68,68,0.5)' },
  { id: 'master', minLevel: 26, nameAr: 'ماستر', nameEn: 'Master', colorHex: '#f97316', glowHex: 'rgba(249,115,22,0.55)' },
  { id: 'grandmaster', minLevel: 35, nameAr: 'جراند ماستر', nameEn: 'Grandmaster', colorHex: '#fde047', glowHex: 'rgba(253,224,71,0.65)' },
];

/** Very slow progressive XP curve: Lv1->2 = 4,500 XP, Lv5->6 = ~10,000 XP, Lv10->11 = ~27,000 XP */
export const BASE_XP_LEVEL_1 = 4500;
export const XP_GROWTH_FACTOR = 1.22;

export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return Math.round((BASE_XP_LEVEL_1 * Math.pow(XP_GROWTH_FACTOR, safeLevel - 1)) / 50) * 50;
}

export function getRankForLevel(level: number): RankDef {
  let current = RANK_TIERS[0];
  for (const tier of RANK_TIERS) {
    if (level >= tier.minLevel) current = tier;
  }
  return current;
}

export function getMaxCoinsCap(level: number): number {
  return 5000 + Math.max(0, level - 1) * 1500;
}

export function calculateLevelFromXp(rawTotalXp: number): LevelProgress {
  const totalXp = Number.isFinite(rawTotalXp) && rawTotalXp > 0 ? Math.floor(rawTotalXp) : 0;
  let level = 1;
  let remaining = totalXp;
  let req = xpRequiredForLevel(level);
  const MAX_LEVEL = 200;

  while (remaining >= req && level < MAX_LEVEL) {
    remaining -= req;
    level += 1;
    req = xpRequiredForLevel(level);
  }

  const currentLevelXp = remaining;
  const progressPercent = Math.min(100, Math.round((currentLevelXp / Math.max(1, req)) * 100));

  return {
    level,
    totalXp,
    currentLevelXp,
    xpRequiredForNext: req,
    progressPercent,
    maxCoinsCap: getMaxCoinsCap(level),
    rank: getRankForLevel(level),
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
  isBadge?: boolean;
}

export function computeAchievements(stats: {
  roomsCreated: number;
  roomsJoined: number;
  matchesPlayed: number;
  wins: number;
  eliminations: number;
  lootOpened?: number;
  sniperBotsDefeated?: number;
  headshots?: number;
  completedMissions?: number;
}): AchievementStatus[] {
  const loot = stats.lootOpened ?? 0;
  const snipers = stats.sniperBotsDefeated ?? 0;
  const heads = stats.headshots ?? 0;
  const missions = stats.completedMissions ?? 0;

  return [
    {
      id: 'badge_pro_sniper',
      titleAr: 'قناص محترف',
      titleEn: 'Pro Sniper',
      descAr: 'اهزم 5 بوتات قنّاص أو حقق 5 إصابات رأس',
      descEn: 'Defeat 5 sniper bots or land 5 headshots',
      current: Math.min(5, Math.max(snipers, heads)),
      target: 5,
      unlocked: Math.max(snipers, heads) >= 5,
      isBadge: true,
    },
    {
      id: 'badge_mountain_king',
      titleAr: 'ملك الجبال',
      titleEn: 'King of Mountains',
      descAr: 'حقق 3 انتصارات في المباريات',
      descEn: 'Win 3 matches across any arena',
      current: Math.min(3, stats.wins),
      target: 3,
      unlocked: stats.wins >= 3,
      isBadge: true,
    },
    {
      id: 'badge_tactical_player',
      titleAr: 'لاعب تكتيكي',
      titleEn: 'Tactical Player',
      descAr: 'أكمل 3 مهام يومية أو أسبوعية',
      descEn: 'Complete 3 missions',
      current: Math.min(3, missions),
      target: 3,
      unlocked: missions >= 3,
      isBadge: true,
    },
    {
      id: 'badge_loot_master',
      titleAr: 'سيد اللوت',
      titleEn: 'Loot Master',
      descAr: 'افتح 10 صناديق أو عناصر لوت',
      descEn: 'Collect 10 loot drops or crates',
      current: Math.min(10, loot),
      target: 10,
      unlocked: loot >= 10,
      isBadge: true,
    },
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
