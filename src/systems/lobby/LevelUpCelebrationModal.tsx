import { useEffect } from 'react';
import { Award, Coins, Diamond, Sparkles } from 'lucide-react';
import { getRankForLevel } from '../../data/progression';
import { Language, PendingLevelUp } from '../../shared/types/lobby';
import { playUiTone } from '../audio/uiAudio';

interface LevelUpCelebrationModalProps {
  pending: PendingLevelUp;
  lang: Language;
  sfxEnabled: boolean;
  onAcknowledge: () => void;
}

export function LevelUpCelebrationModal({
  pending,
  lang,
  sfxEnabled,
  onAcknowledge,
}: LevelUpCelebrationModalProps) {
  const isAr = lang === 'ar';
  const nextRank = getRankForLevel(pending.toLevel);

  useEffect(() => {
    playUiTone('level_up', sfxEnabled);
  }, [pending.toLevel, sfxEnabled]);

  const handleClaim = () => {
    playUiTone('confirm', sfxEnabled);
    onAcknowledge();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-auto bg-[#050712]/55"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-2xl border-2 border-[#fbbf24]/85 bg-[#090d1e]/95 shadow-[0_0_60px_rgba(251,191,36,0.35)]"
      >
        {/* Top Gold Shimmer Crest Bar */}
        <div
          className="h-1.5 w-full"
          style={{
            background: 'linear-gradient(90deg, #92400e 0%, #fde047 50%, #92400e 100%)',
          }}
        />

        <div className="p-5 sm:p-6 flex flex-col items-center text-center">
          {/* Emblem Crest */}
          <div className="relative flex items-center justify-center w-20 h-20 rounded-2xl border-2 border-[#fde047]/80 bg-[#141b38] shadow-[0_0_30px_rgba(251,191,36,0.4)] mb-3">
            <Award className="w-10 h-10 text-[#fde047]" />
            <Sparkles className="w-5 h-5 text-[#fde047] absolute -top-2 -end-2" />
          </div>

          <span className="text-[11px] font-black tracking-[0.22em] uppercase text-[#fde047]">
            {isAr ? 'ترقية مستوى جديد في اللوبي' : 'LOBBY RANK PROMOTION'}
          </span>

          <h2 className="mt-1 text-2xl sm:text-3xl font-black text-white">
            {isAr ? 'تهانينا! ارتقيت للمستوى التالي' : 'LEVEL UP!'}
          </h2>

          {/* Level Transition Banner */}
          <div className="mt-4 flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl bg-[#101630] border border-[#fbbf24]/45">
            <span className="text-lg font-black text-slate-300 font-mono">
              Lv.{pending.fromLevel}
            </span>
            <span className="text-[#fbbf24] font-black text-lg">→</span>
            <span className="text-2xl font-black text-[#fde047] font-mono">
              Lv.{pending.toLevel}
            </span>
          </div>

          {/* Rank Tier Display */}
          <div className="mt-3 flex items-center gap-2 text-xs font-extrabold text-slate-200">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: nextRank.colorHex }}
            />
            <span>
              {isAr
                ? `الرتبة الحالية: ${nextRank.nameAr}`
                : `Current Rank: ${nextRank.nameEn}`}
            </span>
          </div>

          {/* Milestone Rewards */}
          {(pending.rewardCoins > 0 || pending.rewardGems > 0) && (
            <div className="mt-4 w-full grid grid-cols-2 gap-2.5">
              <div className="flex items-center justify-center gap-2 rounded-xl bg-[#141a35] border border-[#fbbf24]/35 py-2.5 px-3">
                <Coins className="w-4 h-4 text-[#fbbf24]" />
                <span className="text-sm font-black font-mono text-[#fde047]">
                  +{pending.rewardCoins}G
                </span>
              </div>
              <div className="flex items-center justify-center gap-2 rounded-xl bg-[#141a35] border border-[#38bdf8]/45 py-2.5 px-3">
                <Diamond className="w-4 h-4 text-[#38bdf8] fill-[#0ea5e9]/80" />
                <span className="text-sm font-black font-mono text-[#bae6fd]">
                  {pending.rewardGems > 0
                    ? `+${pending.rewardGems} 💎`
                    : isAr
                      ? `المستوى ${Math.ceil(pending.toLevel / 5) * 5}: +10`
                      : `Lv.${Math.ceil(pending.toLevel / 5) * 5}: +10`}
                </span>
              </div>
            </div>
          )}

          <button
            type="button"
            data-testid="levelup-claim-btn"
            onClick={handleClaim}
            className="rg-btn-gold mt-5 w-full h-11 rounded-xl text-sm font-black tracking-wide cursor-pointer shadow-[0_6px_22px_rgba(251,191,36,0.35)] active:scale-[0.98] transition"
          >
            {isAr ? 'استلام والعودة إلى اللوبي' : 'CLAIM & CONTINUE'}
          </button>
        </div>
      </div>
    </div>
  );
}
