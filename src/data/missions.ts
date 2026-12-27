import { ItemRarity, PlayerStats } from '../shared/types/lobby';

export type MissionCategory = 'daily' | 'weekly' | 'monthly' | 'event';

export interface MissionDef {
  id: string;
  category: MissionCategory;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  statKey:
    | 'eliminations'
    | 'lootOpened'
    | 'sniperBotsDefeated'
    | 'survivalMinutes'
    | 'wins'
    | 'matchesPlayed'
    | 'headshots';
  target: number;
  rewardXp: number;
  rewardCoins: number;
  rewardPoints: number;
  rarity: ItemRarity;
}

export const MISSIONS_CATALOG: MissionDef[] = [
  // Daily
  {
    id: 'd_kill_5',
    category: 'daily',
    titleAr: 'اقتل 5 أعداء',
    titleEn: 'Eliminate 5 Enemies',
    descAr: 'حقق 5 إقصاءات في المباريات',
    descEn: 'Score 5 eliminations across matches',
    statKey: 'eliminations',
    target: 5,
    rewardXp: 100,
    rewardCoins: 250,
    rewardPoints: 15,
    rarity: 'common',
  },
  {
    id: 'd_loot_10',
    category: 'daily',
    titleAr: 'افتح 10 صناديق لوت',
    titleEn: 'Open 10 Loot Drops',
    descAr: 'التقط أو افتح 10 عناصر لوت',
    descEn: 'Open or collect 10 loot drops',
    statKey: 'lootOpened',
    target: 10,
    rewardXp: 100,
    rewardCoins: 200,
    rewardPoints: 12,
    rarity: 'common',
  },
  {
    id: 'd_win_1',
    category: 'daily',
    titleAr: 'اربح مباراة واحدة',
    titleEn: 'Win 1 Match',
    descAr: 'حقق الفوز في مباراة واحدة',
    descEn: 'Claim victory in 1 match',
    statKey: 'wins',
    target: 1,
    rewardXp: 100,
    rewardCoins: 300,
    rewardPoints: 20,
    rarity: 'rare',
  },
  // Weekly
  {
    id: 'w_sniper_bot',
    category: 'weekly',
    titleAr: 'اهزم بوت قنّاص',
    titleEn: 'Defeat a Sniper Bot',
    descAr: 'اقضِ على بوت قنّاص في جزيرة المعركة',
    descEn: 'Eliminate a sniper bot in Battle Island',
    statKey: 'sniperBotsDefeated',
    target: 1,
    rewardXp: 180,
    rewardCoins: 450,
    rewardPoints: 30,
    rarity: 'rare',
  },
  {
    id: 'w_survive_10',
    category: 'weekly',
    titleAr: 'ابقَ حيًا لمدة 10 دقائق',
    titleEn: 'Survive 10 Minutes',
    descAr: 'مجموع وقت البقاء داخل المباريات',
    descEn: 'Cumulative survival time across matches',
    statKey: 'survivalMinutes',
    target: 10,
    rewardXp: 200,
    rewardCoins: 500,
    rewardPoints: 35,
    rarity: 'epic',
  },
  // Monthly
  {
    id: 'm_kill_25',
    category: 'monthly',
    titleAr: 'سيطرة شاملة (25 قتلة)',
    titleEn: 'Total Dominance (25 Kills)',
    descAr: 'حقق 25 إقصاء خلال الشهر',
    descEn: 'Reach 25 eliminations this month',
    statKey: 'eliminations',
    target: 25,
    rewardXp: 400,
    rewardCoins: 1200,
    rewardPoints: 80,
    rarity: 'epic',
  },
  {
    id: 'm_wins_10',
    category: 'monthly',
    titleAr: 'بطل الموسم (10 انتصارات)',
    titleEn: 'Season Champion (10 Wins)',
    descAr: 'حقق 10 انتصارات في أي طور',
    descEn: 'Score 10 victories in any mode',
    statKey: 'wins',
    target: 10,
    rewardXp: 500,
    rewardCoins: 1500,
    rewardPoints: 100,
    rarity: 'legendary',
  },
  // Event
  {
    id: 'e_island_drop',
    category: 'event',
    titleAr: 'حدث جزيرة المعركة',
    titleEn: 'Battle Island Event',
    descAr: 'شارك في 3 مباريات مع الفريق',
    descEn: 'Play 3 matches in any squad/duo mode',
    statKey: 'matchesPlayed',
    target: 3,
    rewardXp: 250,
    rewardCoins: 650,
    rewardPoints: 50,
    rarity: 'legendary',
  },
  {
    id: 'e_headshots_3',
    category: 'event',
    titleAr: 'تحدي الهيدشوت',
    titleEn: 'Headshot Challenge',
    descAr: 'سجّل 3 إصابات رأس حاسمة',
    descEn: 'Land 3 headshots in combat',
    statKey: 'headshots',
    target: 3,
    rewardXp: 220,
    rewardCoins: 600,
    rewardPoints: 45,
    rarity: 'epic',
  },
];

export function getMissionProgress(mission: MissionDef, stats: PlayerStats): number {
  const val = Number(stats[mission.statKey] ?? 0);
  return Math.min(mission.target, Math.max(0, Math.floor(val)));
}

export interface DailyDealDef {
  id: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  kind: 'xp_boost' | 'coins_bundle' | 'gems_bundle' | 'points_bundle';
  rarity: ItemRarity;
  priceCoins: number;
  pricePoints: number;
  durationMs?: number;
  grantCoins?: number;
  grantGems?: number;
  grantPoints?: number;
}

export const DAILY_SHOP_POOL: DailyDealDef[] = [
  {
    id: 'deal_xp_30m',
    titleAr: 'بطاقة خبرة 2× (30 دقيقة)',
    titleEn: '2× XP Boost (30m)',
    descAr: 'تضاعف جميع نقاط XP المكتسبة لمدة 30 دقيقة',
    descEn: 'Double all XP earned for 30 minutes',
    kind: 'xp_boost',
    rarity: 'rare',
    priceCoins: 250,
    pricePoints: 0,
    durationMs: 30 * 60 * 1000,
  },
  {
    id: 'deal_xp_2h',
    titleAr: 'بطاقة خبرة 2× (ساعتان)',
    titleEn: '2× XP Boost (2h)',
    descAr: 'تضاعف جميع نقاط XP المكتسبة لمدة ساعتين',
    descEn: 'Double all XP earned for 2 hours',
    kind: 'xp_boost',
    rarity: 'epic',
    priceCoins: 0,
    pricePoints: 25,
    durationMs: 2 * 60 * 60 * 1000,
  },
  {
    id: 'deal_coin_pack',
    titleAr: 'حزمة العملات الخاصة',
    titleEn: 'Special Coin Bundle',
    descAr: 'استبدل نقاط المكافآت بـ 600 عملة ذهبية',
    descEn: 'Exchange reward points for 600 coins',
    kind: 'coins_bundle',
    rarity: 'rare',
    priceCoins: 0,
    pricePoints: 20,
    grantCoins: 600,
  },
  {
    id: 'deal_starter_legend',
    titleAr: 'حزمة النخبة الأسطورية',
    titleEn: 'Elite Legendary Pack',
    descAr: 'تمنح 1000 عملة + 10 جواهر + XP 2× ساعة',
    descEn: '1000 coins + 10 gems + 1h 2× XP Boost',
    kind: 'xp_boost',
    rarity: 'legendary',
    priceCoins: 0,
    pricePoints: 45,
    durationMs: 60 * 60 * 1000,
    grantCoins: 1000,
    grantGems: 10,
  },
  {
    id: 'deal_points_swap',
    titleAr: 'بطاقة نقاط المكافآت',
    titleEn: 'Reward Points Voucher',
    descAr: 'اشترِ 25 نقطة مكافآت بالعملات',
    descEn: 'Buy 25 reward points using coins',
    kind: 'points_bundle',
    rarity: 'common',
    priceCoins: 400,
    pricePoints: 0,
    grantPoints: 25,
  },
];

export function getRotatedDailyDeals(nowMs = Date.now()): { dayKey: string; deals: DailyDealDef[] } {
  const d = new Date(nowMs);
  const dayKey = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
  const dayIndex = Math.floor(nowMs / 86_400_000);
  const rotated: DailyDealDef[] = [];
  for (let i = 0; i < 4; i++) {
    rotated.push(DAILY_SHOP_POOL[(dayIndex + i) % DAILY_SHOP_POOL.length]);
  }
  return { dayKey, deals: rotated };
}

export const DAILY_REWARD_SCHEDULE = [
  { day: 1, coins: 150, xp: 60, points: 5, labelAr: 'اليوم 1', labelEn: 'Day 1' },
  { day: 2, coins: 200, xp: 80, points: 8, labelAr: 'اليوم 2', labelEn: 'Day 2' },
  { day: 3, coins: 260, xp: 100, points: 10, labelAr: 'اليوم 3', labelEn: 'Day 3' },
  { day: 4, coins: 320, xp: 120, points: 12, labelAr: 'اليوم 4', labelEn: 'Day 4' },
  { day: 5, coins: 400, xp: 150, points: 15, labelAr: 'اليوم 5', labelEn: 'Day 5' },
  { day: 6, coins: 500, xp: 180, points: 20, labelAr: 'اليوم 6', labelEn: 'Day 6' },
  { day: 7, coins: 850, xp: 300, points: 35, labelAr: 'اليوم 7 (كبرى)', labelEn: 'Day 7 (Bonus)' },
];
