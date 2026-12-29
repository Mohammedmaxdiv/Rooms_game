import { Coins, Gift, Sparkles, Trophy, X, Zap } from 'lucide-react';
import { DAILY_REWARD_SCHEDULE } from '../../data/missions';
import { calculateLevelFromXp, RANK_TIERS } from '../../data/progression';
import { Language, PlayerProfile } from '../../shared/types/lobby';
import { playUiTone } from '../audio/uiAudio';

interface RewardsModalProps {
  profile: PlayerProfile;
  lang: Language;
  onClaimDaily: () => void;
  onClaimWeekly: () => void;
  sfxEnabled?: boolean;
  onClose: () => void;
}

export function RewardsModal({
  profile,
  lang,
  onClaimDaily,
  onClaimWeekly,
  sfxEnabled = true,
  onClose,
}: RewardsModalProps) {
  const isAr = lang === 'ar';
  const now = Date.now();
  const levelInfo = calculateLevelFromXp(profile.totalXp);
  const dailyReady = now - (profile.dailyRewardLastClaimMs ?? 0) >= 86_400_000;
  const weeklyReady = now - (profile.weeklyRewardLastClaimMs ?? 0) >= 7 * 86_400_000;
  const nextStreakDay = dailyReady ? ((profile.dailyRewardStreak ?? 0) % 7) + 1 : profile.dailyRewardStreak ?? 1;
  const boostActiveMin =
    (profile.xpBoostUntil ?? 0) > now
      ? Math.ceil(((profile.xpBoostUntil ?? 0) - now) / 60_000)
      : 0;

  return (
    <div
      className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-2.5 sm:p-4"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="rg-panel w-full max-w-3xl max-h-[92vh] rounded-xl border border-[#fbbf24]/60 flex flex-col overflow-hidden bg-[#080c1b]">
        <header className="h-11 px-3 sm:px-4 border-b border-white/15 bg-[#0b1024] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-[#fbbf24]" />
            <h2 className="text-sm font-black text-white">
              {isAr ? 'المكافآت والرتب' : 'Rewards & Ranks'}
            </h2>
            {boostActiveMin > 0 && (
              <span className="px-2 py-0.5 rounded bg-[#78350f] border border-[#fbbf24] text-[10px] font-black text-[#fde68a] flex items-center gap-1">
                <Zap className="w-3 h-3" />2× XP ({boostActiveMin}m)
              </span>
            )}
          </div>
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
        </header>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Daily 7-Day Login Track */}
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
                className={`px-3.5 h-7 rounded text-[11px] font-black ${
                  dailyReady
                    ? 'bg-[#fbbf24] text-[#070916] cursor-pointer hover:brightness-110'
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

          {/* Weekly Bonus */}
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

          {/* Rank Progression Ladder & Level Coin Cap */}
          <section className="space-y-2">
            <div className="flex items-center justify-between text-xs font-black text-white">
              <span className="flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-[#fbbf24]" />
                {isAr ? 'نظام الرتب والمستويات (تقدم تدريجي)' : 'Rank Ladder (Progressive XP)'}
              </span>
              <span className="text-[10px] font-mono text-[#fbbf24]">
                {isAr ? `حد العملات: ${levelInfo.maxCoinsCap}` : `Coin Cap: ${levelInfo.maxCoinsCap}`}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {RANK_TIERS.map((r) => {
                const active = levelInfo.rank.id === r.id;
                const unlocked = levelInfo.level >= r.minLevel;
                return (
                  <div
                    key={r.id}
                    className={`rounded-lg border p-2 text-center ${
                      active
                        ? 'bg-[#171d38] border-[#fbbf24]'
                        : unlocked
                          ? 'bg-[#0e152e] border-white/30'
                          : 'bg-[#090d1a] border-white/10 opacity-55'
                    }`}
                  >
                    <div className="text-[11px] font-black" style={{ color: r.colorHex }}>
                      {isAr ? r.nameAr : r.nameEn}
                    </div>
                    <div className="text-[9px] font-mono text-white/70">Lv.{r.minLevel}+</div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
