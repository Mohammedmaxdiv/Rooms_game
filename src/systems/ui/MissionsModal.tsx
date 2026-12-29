import { useState } from 'react';
import { Award, CheckCircle2, Coins, Sparkles, Target, X } from 'lucide-react';
import {
  getMissionProgress,
  MissionCategory,
  MISSIONS_CATALOG,
} from '../../data/missions';
import { calculateLevelFromXp, computeAchievements } from '../../data/progression';
import { ItemRarity, Language, PlayerProfile } from '../../shared/types/lobby';
import { playUiTone } from '../audio/uiAudio';

interface MissionsModalProps {
  profile: PlayerProfile;
  lang: Language;
  onClaimMission: (missionId: string) => { ok: boolean; error?: string };
  sfxEnabled?: boolean;
  onClose: () => void;
}

const RARITY_BORDER: Record<ItemRarity, string> = {
  common: 'border-white/25',
  rare: 'border-[#3b82f6]/70',
  epic: 'border-[#a855f7]/80',
  legendary: 'border-[#fbbf24]',
};

export function MissionsModal({
  profile,
  lang,
  onClaimMission,
  sfxEnabled = true,
  onClose,
}: MissionsModalProps) {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<MissionCategory | 'badges'>('daily');
  const claimedSet = new Set(profile.claimedMissionIds ?? []);
  const levelInfo = calculateLevelFromXp(profile.totalXp);
  const badges = computeAchievements(profile.stats).filter((a) => a.isBadge);
  const filtered = MISSIONS_CATALOG.filter((m) => m.category === tab);

  const tabs: { id: MissionCategory | 'badges'; ar: string; en: string }[] = [
    { id: 'daily', ar: 'يومية', en: 'Daily' },
    { id: 'weekly', ar: 'أسبوعية', en: 'Weekly' },
    { id: 'monthly', ar: 'شهرية', en: 'Monthly' },
    { id: 'event', ar: 'أحداث', en: 'Events' },
    { id: 'badges', ar: 'الشارات', en: 'Badges' },
  ];

  return (
    <div
      className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-2.5 sm:p-4"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="rg-panel w-full max-w-3xl max-h-[92vh] rounded-xl border border-[#3b82f6]/50 flex flex-col overflow-hidden bg-[#080c1b]">
        {/* Header */}
        <header className="h-11 px-3 sm:px-4 border-b border-white/15 bg-[#0b1024] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Target className="w-4 h-4 text-[#fbbf24] shrink-0" />
            <h2 className="text-sm font-black text-white truncate">
              {isAr ? 'المهام اليومية والإنجازات' : 'Missions & Badges'}
            </h2>
            <span
              className="px-2 py-0.5 rounded text-[10px] font-black border"
              style={{ borderColor: levelInfo.rank.colorHex, color: levelInfo.rank.colorHex }}
            >
              {isAr ? levelInfo.rank.nameAr : levelInfo.rank.nameEn} • Lv.{levelInfo.level}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono font-extrabold text-[#38bdf8] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              {profile.rewardPoints ?? 0}
            </span>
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

        {/* Tabs */}
        <div className="px-3 py-2 border-b border-white/10 bg-[#0a0f21] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`missions-tab-${t.id}`}
              onClick={() => {
                playUiTone('select', sfxEnabled);
                setTab(t.id);
              }}
              className={`px-3 h-7 rounded text-[11px] font-black whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'bg-[#fbbf24] text-[#070916]'
                  : 'bg-[#121830] text-[#cbd5e1] border border-white/15 hover:border-[#fbbf24]'
              }`}
            >
              {isAr ? t.ar : t.en}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {tab !== 'badges'
            ? filtered.map((m) => {
                const prog = getMissionProgress(m, profile.stats);
                const pct = Math.min(100, Math.round((prog / m.target) * 100));
                const done = prog >= m.target;
                const claimed = claimedSet.has(m.id);
                return (
                  <div
                    key={m.id}
                    className={`rounded-lg bg-[#0d1329] border p-3 flex flex-col justify-between gap-2 ${RARITY_BORDER[m.rarity]}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-black text-white">
                          {isAr ? m.titleAr : m.titleEn}
                        </div>
                        <span className="text-[9px] font-mono uppercase text-[#fbbf24]">
                          {m.rarity}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#94a3b8] mt-0.5">
                        {isAr ? m.descAr : m.descEn}
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex-1 h-2 bg-black/60 rounded-full overflow-hidden border border-white/10">
                          <div
                            className={`h-full ${done ? 'bg-[#34d399]' : 'bg-[#fbbf24]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono font-bold text-white">
                          {prog}/{m.target}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                      <div className="flex items-center gap-2 text-[10px] font-mono font-bold">
                        <span className="text-[#fbbf24] flex items-center gap-0.5">
                          <Coins className="w-3 h-3" />+{m.rewardCoins}
                        </span>
                        <span className="text-[#60a5fa]">+{m.rewardXp} XP</span>
                        <span className="text-[#38bdf8]">+{m.rewardPoints} pt</span>
                      </div>
                      {claimed ? (
                        <span className="text-[10px] font-black text-[#34d399] flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isAr ? 'تم الاستلام' : 'Claimed'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!done}
                          onClick={() => onClaimMission(m.id)}
                          className={`px-3 h-7 rounded text-[10px] font-black ${
                            done
                              ? 'bg-[#34d399] text-[#052e16] cursor-pointer hover:brightness-110'
                              : 'bg-white/10 text-white/40 cursor-not-allowed'
                          }`}
                        >
                          {isAr ? 'استلام' : 'Claim'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            : badges.map((b) => (
                <div
                  key={b.id}
                  className={`rounded-lg border p-3 flex items-center gap-3 ${
                    b.unlocked
                      ? 'bg-[#1a1506] border-[#fbbf24]'
                      : 'bg-[#0d1329] border-white/15 opacity-80'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                      b.unlocked
                        ? 'bg-[#fbbf24] text-[#070916] border-white'
                        : 'bg-[#141a33] text-white/40 border-white/20'
                    }`}
                  >
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black text-white">
                      {isAr ? b.titleAr : b.titleEn}
                    </div>
                    <div className="text-[10px] text-[#94a3b8]">
                      {isAr ? b.descAr : b.descEn}
                    </div>
                    <div className="mt-1 text-[10px] font-mono text-[#fbbf24]">
                      {b.current}/{b.target}
                    </div>
                  </div>
                </div>
              ))}
        </div>
      </div>
    </div>
  );
}
