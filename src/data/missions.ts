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

export type FreeFireRewardGroup = 'level' | 'rank' | 'challenge';

export interface FreeFireRewardDef {
  id: string;
  group: FreeFireRewardGroup;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  rarity: ItemRarity;
  coins: number;
  gems: number;
  points: number;
  /** Level threshold for group === 'level' or 'rank' */
  minLevel?: number;
  /** Stat threshold for group === 'challenge' */
  statKey?: keyof PlayerStats;
  target?: number;
  /** Optional rare skin unlock granted on claim */
  unlockGlooSkinId?: string;
}

const LEVEL_GIFT_MILESTONES: FreeFireRewardDef[] = Array.from({ length: 49 }, (_, idx) => {
  const lvl = idx + 2; // Lv.2 .. Lv.50
  const isFiveMilestone = lvl % 5 === 0;
  return {
    id: `ff_lvl_${lvl}`,
    group: 'level' as const,
    titleAr: isFiveMilestone ? `هدية المستوى ${lvl} (جواهر ★)` : `هدية المستوى ${lvl}`,
    titleEn: isFiveMilestone ? `Level ${lvl} Milestone (Gems ★)` : `Level ${lvl} Gift`,
    descAr: isFiveMilestone
      ? `مكافأة وصولك للمستوى ${lvl} (+10 جواهر نادرة)`
      : `مكافأة ترقية المستوى ${lvl}`,
    descEn: isFiveMilestone
      ? `Reached Lv.${lvl} (+10 Rare Diamonds)`
      : `Level ${lvl} promotion bonus`,
    rarity: (lvl >= 35 ? 'legendary' : isFiveMilestone ? 'epic' : lvl >= 10 ? 'rare' : 'common') as ItemRarity,
    coins: 200 + lvl * 25,
    gems: isFiveMilestone ? 10 : 0,
    points: isFiveMilestone ? 20 : 8,
    minLevel: lvl,
    unlockGlooSkinId: lvl === 10 ? 'gloo_gold' : lvl === 20 ? 'gloo_emerald_bastion' : undefined,
  };
});

const RANK_TIER_REWARDS: FreeFireRewardDef[] = [
  { id: 'ff_rank_silver', group: 'rank', titleAr: 'جائزة رتبة فضي', titleEn: 'Silver Rank Chest', descAr: 'بلوغ المستوى 3', descEn: 'Reach Level 3', rarity: 'common', coins: 350, gems: 0, points: 15, minLevel: 3 },
  { id: 'ff_rank_gold', group: 'rank', titleAr: 'جائزة رتبة ذهبي', titleEn: 'Gold Rank Chest', descAr: 'بلوغ المستوى 6', descEn: 'Reach Level 6', rarity: 'rare', coins: 650, gems: 5, points: 25, minLevel: 6 },
  { id: 'ff_rank_platinum', group: 'rank', titleAr: 'جائزة رتبة بلاتيني', titleEn: 'Platinum Rank Chest', descAr: 'بلوغ المستوى 10', descEn: 'Reach Level 10', rarity: 'rare', coins: 950, gems: 8, points: 40, minLevel: 10 },
  { id: 'ff_rank_diamond', group: 'rank', titleAr: 'جائزة رتبة دايموند', titleEn: 'Diamond Rank Chest', descAr: 'بلوغ المستوى 15', descEn: 'Reach Level 15', rarity: 'epic', coins: 1400, gems: 12, points: 60, minLevel: 15 },
  { id: 'ff_rank_heroic', group: 'rank', titleAr: 'جائزة رتبة هيرويك', titleEn: 'Heroic Rank Chest', descAr: 'بلوغ المستوى 20', descEn: 'Reach Level 20', rarity: 'epic', coins: 2000, gems: 18, points: 90, minLevel: 20 },
  { id: 'ff_rank_master', group: 'rank', titleAr: 'جائزة رتبة ماستر', titleEn: 'Master Rank Chest', descAr: 'بلوغ المستوى 26', descEn: 'Reach Level 26', rarity: 'legendary', coins: 2800, gems: 25, points: 120, minLevel: 26 },
  { id: 'ff_rank_grandmaster', group: 'rank', titleAr: 'تاج جراند ماستر', titleEn: 'Grandmaster Crown', descAr: 'بلوغ المستوى 35', descEn: 'Reach Level 35', rarity: 'legendary', coins: 4500, gems: 40, points: 200, minLevel: 35, unlockGlooSkinId: 'gloo_crimson_dragon' },
];

const CHALLENGE_REWARDS: FreeFireRewardDef[] = [
  { id: 'ff_ch_kill_10', group: 'challenge', titleAr: 'صياد الميدان (10 إقصاءات)', titleEn: 'Field Hunter (10 Kills)', descAr: 'حقق 10 إقصاءات في القتال', descEn: 'Score 10 eliminations', rarity: 'common', coins: 400, gems: 2, points: 20, statKey: 'eliminations', target: 10 },
  { id: 'ff_ch_kill_30', group: 'challenge', titleAr: 'مفترس الكلاش سكواد (30 إقصاء)', titleEn: 'CS Predator (30 Kills)', descAr: 'حقق 30 إقصاء', descEn: 'Score 30 eliminations', rarity: 'rare', coins: 850, gems: 6, points: 45, statKey: 'eliminations', target: 30 },
  { id: 'ff_ch_kill_75', group: 'challenge', titleAr: 'أسطورة المعركة (75 إقصاء)', titleEn: 'Combat Legend (75 Kills)', descAr: 'حقق 75 إقصاء', descEn: 'Score 75 eliminations', rarity: 'epic', coins: 1600, gems: 12, points: 90, statKey: 'eliminations', target: 75 },
  { id: 'ff_ch_hs_5', group: 'challenge', titleAr: 'دقة الرأس (5 هيدشوت)', titleEn: 'Headshot Ace (5)', descAr: 'سجّل 5 إصابات رأس', descEn: 'Land 5 headshots', rarity: 'rare', coins: 550, gems: 4, points: 30, statKey: 'headshots', target: 5 },
  { id: 'ff_ch_hs_20', group: 'challenge', titleAr: 'سيد السحب العلوي (20 هيدشوت)', titleEn: 'Drag HS Master (20)', descAr: 'سجّل 20 إصابة رأس', descEn: 'Land 20 headshots', rarity: 'legendary', coins: 1500, gems: 15, points: 85, statKey: 'headshots', target: 20 },
  { id: 'ff_ch_win_3', group: 'challenge', titleAr: 'سلسلة بويا (3 انتصارات)', titleEn: 'Booyah Streak (3 Wins)', descAr: 'اربح 3 مباريات', descEn: 'Win 3 matches', rarity: 'rare', coins: 600, gems: 5, points: 35, statKey: 'wins', target: 3 },
  { id: 'ff_ch_win_10', group: 'challenge', titleAr: 'بطل الكلاش سكواد (10 انتصارات)', titleEn: 'CS Champion (10 Wins)', descAr: 'اربح 10 مباريات', descEn: 'Win 10 matches', rarity: 'epic', coins: 1450, gems: 12, points: 80, statKey: 'wins', target: 10 },
  { id: 'ff_ch_loot_15', group: 'challenge', titleAr: 'جامع الإمدادات (15 لوت)', titleEn: 'Supply Raider (15 Loot)', descAr: 'افتح 15 صندوق لوت', descEn: 'Collect 15 loot drops', rarity: 'common', coins: 350, gems: 2, points: 18, statKey: 'lootOpened', target: 15 },
  { id: 'ff_ch_sniper_3', group: 'challenge', titleAr: 'قاهر القناصة (3 بوت قنّاص)', titleEn: 'Counter Sniper (3)', descAr: 'اهزم 3 بوتات قنّاص', descEn: 'Defeat 3 sniper bots', rarity: 'rare', coins: 650, gems: 5, points: 30, statKey: 'sniperBotsDefeated', target: 3 },
  { id: 'ff_ch_match_5', group: 'challenge', titleAr: 'مقاتل متمرّس (5 مباريات)', titleEn: 'Veteran (5 Matches)', descAr: 'أكمل 5 مباريات', descEn: 'Finish 5 matches', rarity: 'common', coins: 400, gems: 3, points: 20, statKey: 'matchesPlayed', target: 5 },
  { id: 'ff_ch_match_15', group: 'challenge', titleAr: 'روح القتال (15 مباراة)', titleEn: 'Battle Spirit (15 Matches)', descAr: 'أكمل 15 مباراة', descEn: 'Finish 15 matches', rarity: 'epic', coins: 1200, gems: 10, points: 65, statKey: 'matchesPlayed', target: 15 },
];

export const FREE_FIRE_REWARDS_CATALOG: FreeFireRewardDef[] = [
  ...LEVEL_GIFT_MILESTONES,
  ...RANK_TIER_REWARDS,
  ...CHALLENGE_REWARDS,
];

export function isFreeFireRewardUnlocked(
  reward: FreeFireRewardDef,
  level: number,
  stats: PlayerStats,
): { unlocked: boolean; current: number; target: number } {
  if (reward.group === 'level' || reward.group === 'rank') {
    const req = reward.minLevel ?? 1;
    return { unlocked: level >= req, current: Math.min(level, req), target: req };
  }
  const key = reward.statKey ?? 'eliminations';
  const cur = Math.max(0, Math.floor(Number(stats[key] ?? 0)));
  const tgt = Math.max(1, reward.target ?? 1);
  return { unlocked: cur >= tgt, current: Math.min(cur, tgt), target: tgt };
}

export interface DiamondExchangeBundleDef {
  id: string;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  rarity: ItemRarity;
  costGems: number;
  grantCoins?: number;
  grantPoints?: number;
  xpBoostMs?: number;
  unlockGlooSkinId?: string;
}

export const DIAMOND_EXCHANGE_BUNDLES: DiamondExchangeBundleDef[] = [
  {
    id: 'gem_pack_cyber_gloo',
    titleAr: 'درع السايبر السداسي النادر',
    titleEn: 'Cyber Hex Gloo Shield',
    descAr: 'فتح فوري لدرع السايبر + 35 صحة إضافية',
    descEn: 'Instant unlock: Cyber Hex shield (+35 HP)',
    rarity: 'epic',
    costGems: 8,
    unlockGlooSkinId: 'gloo_cyber_neon',
  },
  {
    id: 'gem_pack_dragon_gloo',
    titleAr: 'درع التنين القرمزي الأسطوري',
    titleEn: 'Crimson Dragon Gloo Shield',
    descAr: 'درع التنين الفاخر + 55 صحة إضافية',
    descEn: 'Legendary Dragon shield (+55 HP)',
    rarity: 'legendary',
    costGems: 15,
    unlockGlooSkinId: 'gloo_crimson_dragon',
  },
  {
    id: 'gem_pack_diamond_gloo',
    titleAr: 'درع الألماس السماوي الخارق',
    titleEn: 'Diamond Aegis Spire',
    descAr: 'أقوى درع جلو بلوري (+70 صحة إضافية)',
    descEn: 'Top Crystal shield (+70 HP)',
    rarity: 'legendary',
    costGems: 25,
    unlockGlooSkinId: 'gloo_diamond_aegis',
  },
  {
    id: 'gem_pack_gold_vault',
    titleAr: 'خزنة العملات الملكية',
    titleEn: 'Royal Gold Vault',
    descAr: 'استبدل 10 جواهر بـ 2,500 عملة + 40 نقطة',
    descEn: 'Trade 10 gems for 2,500 coins + 40 pts',
    rarity: 'rare',
    costGems: 10,
    grantCoins: 2500,
    grantPoints: 40,
  },
  {
    id: 'gem_pack_xp_surge',
    titleAr: 'بطاقة خبرة 2× ليوم كامل',
    titleEn: '24h 2× XP Boost Card',
    descAr: 'تضاعف الخبرة 24 ساعة للتسريع نحو المستوى ×5',
    descEn: 'Double XP for 24 hours',
    rarity: 'epic',
    costGems: 5,
    xpBoostMs: 24 * 60 * 60 * 1000,
  },
];

