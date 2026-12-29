import { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Crown,
  Diamond,
  Gift,
  Lock,
  Sparkles,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  DAILY_REWARD_SCHEDULE,
  DIAMOND_EXCHANGE_BUNDLES,
  FREE_FIRE_REWARDS_CATALOG,
  isFreeFireRewardUnlocked,
} from '../../data/missions';
import { calculateLevelFromXp, RANK_TIERS } from '../../data/progression';
import { Language, PlayerProfile } from '../../shared/types/lobby';
import { playUiTone } from '../audio/uiAudio';

type RewardsTab = 'levels' | 'daily' | 'challenges' | 'gems';

interface RewardsModalProps {
  profile: PlayerProfile;
  lang: Language;
  onClaimDaily: () => void;
  onClaimWeekly: () => void;
  onClaimFreeFireReward?: (rewardId: string) => void;
  onClaimAllFreeFireRewards?: () => void;
  onPurchaseDiamondBundle?: (bundleId: string) => void;
  sfxEnabled?: boolean;
  onClose: () => void;
}

const RARITY_STYLES: Record<string, { border: string; badge: string; labelAr: string; labelEn: string }> = {
  common: { border: 'border-white/20', badge: 'bg-slate-700 text-slate-100', labelAr: 'عادي', labelEn: 'Common' },
  rare: { border: 'border-[#38bdf8]/65', badge: 'bg-[#0369a1] text-white', labelAr: 'نادر', labelEn: 'Rare' },
  epic: { border: 'border-[#a855f7]/70', badge: 'bg-[#7e22ce] text-white', labelAr: 'ملحمي', labelEn: 'Epic' },
  legendary: { border: 'border-[#fbbf24]/85', badge: 'bg-[#b45309] text-[#fef08a]', labelAr: 'أسطوري', labelEn: 'Legend' },
};

export function RewardsModal({
  profile,
  lang,
  onClaimDaily,
  onClaimWeekly,
  onClaimFreeFireReward,
  onClaimAllFreeFireRewards,
  onPurchaseDiamondBundle,
  sfxEnabled = true,
  onClose,
}: RewardsModalProps) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<RewardsTab>('levels');
  const now = Date.now();
  const levelInfo = calculateLevelFromXp(profile.totalXp);
  const dailyReady = now - (profile.dailyRewardLastClaimMs ?? 0) >= 86_400_000;
  const weeklyReady = now - (profile.weeklyRewardLastClaimMs ?? 0) >= 7 * 86_400_000;
  const nextStreakDay = dailyReady ? ((profile.dailyRewardStreak ?? 0) % 7) + 1 : profile.dailyRewardStreak ?? 1;
  const boostActiveMin =
    (profile.xpBoostUntil ?? 0) > now
      ? Math.ceil(((profile.xpBoostUntil ?? 0) - now) / 60_000)
      : 0;

  const claimedSet = useMemo(
    () => new Set(profile.claimedFreeFireRewards ?? []),
    [profile.claimedFreeFireRewards],
  );
  const ownedGlooSet = useMemo(
    () => new Set(profile.ownedGlooSkins ?? ['gloo_obsidian', 'gloo_ivory']),
    [profile.ownedGlooSkins],
  );

  const readyCount = useMemo(() => {
    let n = 0;
    for (const r of FREE_FIRE_REWARDS_CATALOG) {
      if (!claimedSet.has(r.id) && isFreeFireRewardUnlocked(r, levelInfo.level, profile.stats).unlocked) {
        n += 1;
      }
    }
    return n;
  }, [claimedSet, levelInfo.level, profile.stats]);

  const levelRewards = useMemo(
    () => FREE_FIRE_REWARDS_CATALOG.filter((r) => r.group === 'level'),
    [],
  );
  const rankAndChallengeRewards = useMemo(
    () => FREE_FIRE_REWARDS_CATALOG.filter((r) => r.group === 'rank' || r.group === 'challenge'),
    [],
  );

  const nextFiveMilestone = Math.ceil((levelInfo.level + 0.01) / 5) * 5;

  return (
    <div
      className="fixed inset-0 z-40 bg-black/82 flex items-center justify-center p-2 sm:p-4"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="rg-panel w-full max-w-4xl max-h-[92vh] rounded-xl border border-[#fbbf24]/70 flex flex-col overflow-hidden bg-[#080c1b]">
        {/* Header */}
        <header className="h-12 px-3 sm:px-4 border-b border-white/15 bg-[#0b1024] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Gift className="w-4 h-4 text-[#ff6a00] shrink-0" />
            <h2 className="text-sm font-black text-white truncate">
              {isAr ? 'مركز مكافآت النخبة والرتب' : 'Elite Rewards & Ranks Center'}
            </h2>
            {boostActiveMin > 0 && (
              <span className="px-2 py-0.5 rounded bg-[#78350f] border border-[#fbbf24] text-[10px] font-black text-[#fde68a] flex items-center gap-1 shrink-0">
                <Zap className="w-3 h-3" />2× XP ({boostActiveMin}m)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-2.5 text-[11px] font-mono font-black bg-[#101630] px-2.5 py-1 rounded border border-white/15">
              <span className="flex items-center gap-1 text-[#fbbf24]">
                <Coins className="w-3.5 h-3.5" />
                {profile.coins.toLocaleString()}
              </span>
              <span className="flex items-center gap-1 text-[#38bdf8]">
                <Diamond className="w-3.5 h-3.5 fill-[#0ea5e9]/70" />
                {profile.gems}
              </span>
            </div>
            {readyCount > 0 && onClaimAllFreeFireRewards && (
              <button
                type="button"
                data-testid="btn-claim-all-rewards"
                onClick={() => {
                  playUiTone('buy', sfxEnabled);
                  onClaimAllFreeFireRewards();
                }}
                className="px-3 h-8 rounded bg-gradient-to-b from-[#fbbf24] to-[#ff6a00] text-[#070916] text-[11px] font-black cursor-pointer hover:brightness-110 active:scale-95 transition whitespace-nowrap"
              >
                {isAr ? `استلام الكل (${readyCount})` : `Claim All (${readyCount})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playUiTone('close', sfxEnabled);
                onClose();
              }}
              className="w-8 h-8 rounded bg-[#141a33] border border-white/20 flex items-center justify-center text-white hover:border-[#fbbf24] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Sub-Tabs */}
        <nav className="px-3 py-2 bg-[#0a0f22] border-b border-white/10 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {[
            { id: 'levels' as const, icon: Crown, labelAr: 'هدايا المستويات (×5 💎)', labelEn: 'Level Gifts (×5 💎)' },
            { id: 'daily' as const, icon: Sparkles, labelAr: 'اليومي والأسبوعي', labelEn: 'Daily & Weekly' },
            { id: 'challenges' as const, icon: Swords, labelAr: 'التحديات والرتب', labelEn: 'Challenges & Ranks' },
            { id: 'gems' as const, icon: Diamond, labelAr: 'متجر الجواهر النادر', labelEn: 'Diamond Exchange' },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playUiTone('select', sfxEnabled);
                  setTab(item.id);
                }}
                className={`px-3 h-8 rounded-lg text-[11px] font-black flex items-center gap-1.5 whitespace-nowrap cursor-pointer border transition ${
                  active
                    ? 'bg-gradient-to-r from-[#ff6a00] to-[#fbbf24] text-[#070916] border-white'
                    : 'bg-[#101630] text-slate-200 border-white/15 hover:border-[#fbbf24]/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {isAr ? item.labelAr : item.labelEn}
              </button>
            );
          })}
        </nav>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {tab === 'levels' && (
            <>
              <div className="rounded-xl bg-[#0e152e] border border-[#fbbf24]/50 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black text-[#fde047]">
                    {isAr
                      ? `المستوى الحالي: ${levelInfo.level} • الرتبة: ${levelInfo.rank.nameAr}`
                      : `Current Level: Lv.${levelInfo.level} • Rank: ${levelInfo.rank.nameEn}`}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    {isAr
                      ? `كل ترقية تمنح عملات ونقاط • المستوى ${nextFiveMilestone} يمنح +10 جواهر نادرة!`
                      : `Every level grants coins & points • Lv.${nextFiveMilestone} grants +10 Rare Diamonds!`}
                  </div>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-[#082f49] border border-[#38bdf8]/60 text-[11px] font-mono font-black text-[#7dd3fc] flex items-center gap-1.5">
                  <Diamond className="w-3.5 h-3.5 fill-[#0ea5e9]" />
                  {isAr ? 'كل 5 مستويات = +10 جواهر' : 'Every 5 Levels = +10 Gems'}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {levelRewards.map((r) => {
                  const status = isFreeFireRewardUnlocked(r, levelInfo.level, profile.stats);
                  const claimed = claimedSet.has(r.id);
                  const st = RARITY_STYLES[r.rarity] ?? RARITY_STYLES.common;
                  const isFive = (r.minLevel ?? 0) % 5 === 0;
                  return (
                    <div
                      key={r.id}
                      className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 ${
                        isFive ? 'bg-[#1a152e]' : 'bg-[#0c1228]'
                      } ${claimed ? 'border-[#34d399]/40 opacity-75' : status.unlocked ? 'border-[#fbbf24]' : st.border}`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${st.badge}`}>
                            Lv.{r.minLevel}
                          </span>
                          <span className="text-[11px] font-black text-white truncate">
                            {isAr ? r.titleAr : r.titleEn}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[10px] font-mono font-bold">
                          <span className="text-[#fbbf24] flex items-center gap-0.5">
                            <Coins className="w-3 h-3" />+{r.coins}
                          </span>
                          {r.gems > 0 && (
                            <span className="text-[#38bdf8] flex items-center gap-0.5">
                              <Diamond className="w-3 h-3 fill-[#0ea5e9]" />+{r.gems}
                            </span>
                          )}
                          <span className="text-slate-300">+{r.points}pt</span>
                        </div>
                        {r.unlockGlooSkinId && (
                          <div className="text-[9px] font-bold text-[#a7f3d0] mt-0.5">
                            {isAr ? 'يتضمن درع جلو نادر!' : 'Includes rare Gloo Wall!'}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={!status.unlocked || claimed || !onClaimFreeFireReward}
                        onClick={() => {
                          playUiTone('buy', sfxEnabled);
                          onClaimFreeFireReward?.(r.id);
                        }}
                        className={`px-2.5 h-8 rounded-lg text-[10px] font-black shrink-0 flex items-center gap-1 ${
                          claimed
                            ? 'bg-[#064e3b] text-[#6ee7b7] cursor-default'
                            : status.unlocked
                              ? 'bg-[#fbbf24] text-[#070916] cursor-pointer hover:brightness-110'
                              : 'bg-white/10 text-white/40 cursor-not-allowed'
                        }`}
                      >
                        {claimed ? (
                          <><Check className="w-3 h-3" />{isAr ? 'تم' : 'Done'}</>
                        ) : status.unlocked ? (
                          isAr ? 'استلام' : 'Claim'
                        ) : (
                          <><Lock className="w-3 h-3" />{r.minLevel}</>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'daily' && (
            <>
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-[#fbbf24]">
                    {isAr ? 'مكافآت تسجيل الدخول اليومية (7 أيام)' : 'Daily Login Rewards (7 Days)'}
                  </h3>
                  <button
                    type="button"
                    data-testid="btn-claim-daily-reward"
                    disabled={!dailyReady}
                    onClick={onClaimDaily}
                    className={`px-3.5 h-8 rounded text-[11px] font-black ${
                      dailyReady
                        ? 'bg-gradient-to-b from-[#fbbf24] to-[#ff6a00] text-[#070916] cursor-pointer hover:brightness-110'
                        : 'bg-white/10 text-white/40 cursor-not-allowed'
                    }`}
                  >
                    {dailyReady ? (isAr ? 'استلام مكافأة اليوم' : 'Claim Today') : isAr ? 'تم الاستلام اليوم' : 'Claimed'}
                  </button>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {DAILY_REWARD_SCHEDULE.map((d) => {
                    const isClaimed = !dailyReady && d.day <= (profile.dailyRewardStreak ?? 0);
                    const isNext = dailyReady && d.day === nextStreakDay;
                    return (
                      <div
                        key={d.day}
                        className={`rounded-lg border p-2 text-center ${
                          isNext
                            ? 'bg-[#2a1f05] border-[#fbbf24]'
                            : isClaimed
                              ? 'bg-[#062e22] border-[#34d399]/60'
                              : 'bg-[#0d1329] border-white/15'
                        }`}
                      >
                        <div className="text-[10px] font-black text-white">
                          {isAr ? d.labelAr : d.labelEn}
                        </div>
                        <div className="text-[10px] font-mono text-[#fbbf24] flex items-center justify-center gap-0.5 mt-1">
                          <Coins className="w-2.5 h-2.5" />
                          {d.coins}
                        </div>
                        <div className="text-[9px] font-mono text-[#60a5fa]">+{d.xp} XP</div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-lg bg-[#0d1329] border border-[#38bdf8]/45 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#38bdf8]" />
                    {isAr ? 'المكافأة الأسبوعية الكبرى' : 'Weekly Grand Bonus'}
                  </div>
                  <div className="text-[10px] font-mono text-[#94a3b8] mt-0.5 inline-block" dir="ltr">
                    +800 Coins • +350 XP • +8 Gems • +40 Points
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="btn-claim-weekly-reward"
                  disabled={!weeklyReady}
                  onClick={onClaimWeekly}
                  className={`px-3.5 h-8 rounded text-xs font-black ${
                    weeklyReady
                      ? 'bg-[#38bdf8] text-[#041d2e] cursor-pointer hover:brightness-110'
                      : 'bg-white/10 text-white/40 cursor-not-allowed'
                  }`}
                >
                  {weeklyReady ? (isAr ? 'استلام' : 'Claim') : isAr ? 'قريباً' : 'Cooldown'}
                </button>
              </section>
            </>
          )}

          {tab === 'challenges' && (
            <>
              <section className="space-y-2">
                <div className="flex items-center justify-between text-xs font-black text-white">
                  <span className="flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-[#fbbf24]" />
                    {isAr ? 'سلم الرتب التنافسي (برونزي ← جراند ماستر)' : 'Ranked Ladder (Bronze → Grandmaster)'}
                  </span>
                  <span className="text-[10px] font-mono text-[#fbbf24]">
                    {isAr ? `حد العملات: ${levelInfo.maxCoinsCap.toLocaleString()}` : `Coin Cap: ${levelInfo.maxCoinsCap.toLocaleString()}`}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {RANK_TIERS.map((r) => {
                    const active = levelInfo.rank.id === r.id;
                    const unlocked = levelInfo.level >= r.minLevel;
                    return (
                      <div
                        key={r.id}
                        style={{ borderColor: active ? r.colorHex : undefined }}
                        className={`rounded-lg border p-2 text-center ${
                          active
                            ? 'bg-[#171d38] border-2'
                            : unlocked
                              ? 'bg-[#0e152e] border-white/30'
                              : 'bg-[#090d1a] border-white/10 opacity-55'
                        }`}
                      >
                        <div className="text-[11px] font-black" style={{ color: r.colorHex }}>
                          {isAr ? r.nameAr : r.nameEn}
                        </div>
                        <div className="text-[9px] font-mono text-white/75">Lv.{r.minLevel}+</div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {rankAndChallengeRewards.map((r) => {
                  const status = isFreeFireRewardUnlocked(r, levelInfo.level, profile.stats);
                  const claimed = claimedSet.has(r.id);
                  const pct = Math.min(100, Math.round((status.current / Math.max(1, status.target)) * 100));
                  const st = RARITY_STYLES[r.rarity] ?? RARITY_STYLES.common;
                  return (
                    <div
                      key={r.id}
                      className={`rounded-xl border p-2.5 bg-[#0c1228] flex flex-col gap-1.5 ${
                        claimed ? 'border-[#34d399]/40 opacity-75' : status.unlocked ? 'border-[#fbbf24]' : st.border
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[11px] font-black text-white truncate">
                            {isAr ? r.titleAr : r.titleEn}
                          </div>
                          <div className="text-[10px] text-slate-300 truncate">
                            {isAr ? r.descAr : r.descEn}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!status.unlocked || claimed || !onClaimFreeFireReward}
                          onClick={() => {
                            playUiTone('buy', sfxEnabled);
                            onClaimFreeFireReward?.(r.id);
                          }}
                          className={`px-2.5 h-7 rounded text-[10px] font-black shrink-0 ${
                            claimed
                              ? 'bg-[#064e3b] text-[#6ee7b7] cursor-default'
                              : status.unlocked
                                ? 'bg-[#fbbf24] text-[#070916] cursor-pointer hover:brightness-110'
                                : 'bg-white/10 text-white/40 cursor-not-allowed'
                          }`}
                        >
                          {claimed ? (isAr ? 'مستلم' : 'Claimed') : status.unlocked ? (isAr ? 'استلام' : 'Claim') : `${status.current}/${status.target}`}
                        </button>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#ff6a00] to-[#fbbf24]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center gap-2.5 text-[10px] font-mono font-bold">
                        <span className="text-[#fbbf24] flex items-center gap-0.5"><Coins className="w-3 h-3" />+{r.coins}</span>
                        {r.gems > 0 && <span className="text-[#38bdf8] flex items-center gap-0.5"><Diamond className="w-3 h-3 fill-[#0ea5e9]" />+{r.gems}</span>}
                        <span className="text-slate-300">+{r.points}pt</span>
                      </div>
                    </div>
                  );
                })}
              </section>
            </>
          )}

          {tab === 'gems' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {DIAMOND_EXCHANGE_BUNDLES.map((b) => {
                const owned = b.unlockGlooSkinId ? ownedGlooSet.has(b.unlockGlooSkinId as typeof profile.ownedGlooSkins extends (infer T)[] | undefined ? T : never) : false;
                const canAfford = profile.gems >= b.costGems;
                const st = RARITY_STYLES[b.rarity] ?? RARITY_STYLES.rare;
                return (
                  <div
                    key={b.id}
                    className={`rounded-xl border p-3 bg-[#0c1228] flex flex-col justify-between gap-2.5 ${st.border}`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-1">
                        <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${st.badge}`}>
                          {isAr ? st.labelAr : st.labelEn}
                        </span>
                        <span className="text-[11px] font-mono font-black text-[#38bdf8] flex items-center gap-1">
                          <Diamond className="w-3.5 h-3.5 fill-[#0ea5e9]" />
                          {b.costGems}
                        </span>
                      </div>
                      <div className="text-xs font-black text-white">
                        {isAr ? b.titleAr : b.titleEn}
                      </div>
                      <div className="text-[10px] text-slate-300 mt-0.5">
                        {isAr ? b.descAr : b.descEn}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={owned || !canAfford || !onPurchaseDiamondBundle}
                      onClick={() => {
                        playUiTone('buy', sfxEnabled);
                        onPurchaseDiamondBundle?.(b.id);
                      }}
                      className={`w-full h-8 rounded-lg text-[11px] font-black ${
                        owned
                          ? 'bg-[#064e3b] text-[#6ee7b7] cursor-default'
                          : canAfford
                            ? 'bg-gradient-to-r from-[#0284c7] to-[#38bdf8] text-[#041d2e] cursor-pointer hover:brightness-110'
                            : 'bg-white/10 text-white/40 cursor-not-allowed'
                      }`}
                    >
                      {owned
                        ? isAr ? 'مملوك بالفعل' : 'Owned'
                        : canAfford
                          ? isAr ? `شراء بـ ${b.costGems} جواهر` : `Buy (${b.costGems} Gems)`
                          : isAr ? 'جواهر غير كافية' : 'Not enough Gems'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
