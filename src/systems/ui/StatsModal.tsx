import { Award, CheckCircle2, History, Lock } from 'lucide-react';
import { PageHeader } from '../lobby/PageHeader';
import { calculateLevelFromXp, computeAchievements } from '../../data/progression';
import { MAP_DEFS } from '../maps/mapDefs';
import { Language, PlayerProfile } from '../../shared/types/lobby';
import { OperatorGlyph } from '../player/OperatorGlyph';

interface StatsModalProps {
  profile: PlayerProfile;
  lang: Language;
  onClose: () => void;
}

export function StatsModal({ profile, lang, onClose }: StatsModalProps) {
  const isAr = lang === 'ar';
  const levelInfo = calculateLevelFromXp(profile.totalXp);
  const achievements = computeAchievements(profile.stats);
  const winRate =
    profile.stats.matchesPlayed > 0
      ? Math.round((profile.stats.wins / profile.stats.matchesPlayed) * 100)
      : 0;

  const statRows = [
    { label: isAr ? 'المباريات' : 'Matches', value: profile.stats.matchesPlayed },
    { label: isAr ? 'الانتصارات' : 'Wins', value: profile.stats.wins },
    { label: isAr ? 'الهزائم' : 'Losses', value: profile.stats.losses },
    { label: isAr ? 'نسبة الفوز' : 'Win Rate', value: `${winRate}%` },
    { label: isAr ? 'الإقصاءات' : 'Eliminations', value: profile.stats.eliminations },
    { label: isAr ? 'الغرف المُنشأة' : 'Rooms Created', value: profile.stats.roomsCreated },
    { label: isAr ? 'الغرف المنضَم إليها' : 'Rooms Joined', value: profile.stats.roomsJoined },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#070916]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'الإحصائيات وسجل المباريات' : 'Stats & Match History'}
        subtitle={
          isAr
            ? 'بيانات حقيقية محسوبة من نشاطك المحلي فقط'
            : 'Calculated from real local gameplay only'
        }
        onBack={onClose}
      />

      <main className="flex-1 overflow-y-auto p-3 sm:p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="max-w-4xl mx-auto space-y-3.5">
          {/* Level & XP Curve */}
          <div className="rg-card rounded-xl p-3 border-[#fbbf24]/35">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-lg overflow-hidden border-2 border-[#fbbf24] shrink-0">
                <OperatorGlyph characterId={profile.avatarCharacterId} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-white truncate">
                    {profile.playerName}
                  </span>
                  <span className="text-sm font-extrabold font-mono text-[#fbbf24]">
                    Lv.{levelInfo.level}
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-[#070916] border border-white/15 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#8b5cf6] via-[#3b82f6] to-[#fbbf24] transition-all"
                    style={{ width: `${levelInfo.progressPercent}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[#94a3b8] font-mono">
                  <span>
                    {levelInfo.currentLevelXp} / {levelInfo.xpRequiredForNext} XP
                  </span>
                  <span>
                    Total: {levelInfo.totalXp} XP
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Real Stats Grid */}
          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
            {statRows.map((row) => (
              <div
                key={row.label}
                className="rg-card rounded-lg p-2.5 flex flex-col gap-0.5"
              >
                <span className="text-[10px] font-semibold text-[#94a3b8] truncate">{row.label}</span>
                <span className="text-lg font-extrabold font-mono tabular-nums text-white">
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          {/* Match History & Achievements side by side in landscape */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-extrabold text-white mb-1.5">
                <History className="w-4 h-4 text-[#fbbf24]" />
                <span>{isAr ? 'سجل المباريات الأخيرة' : 'Recent Match History'}</span>
              </div>
              {profile.matchHistory.length === 0 ? (
                <div className="rg-card rounded-xl p-4 text-center text-[11px] text-[#94a3b8]">
                  {isAr
                    ? 'لا توجد مباريات مسجّلة بعد. العب أول مباراة لحساب إحصائياتك.'
                    : 'No matches played yet. Finish a match to record real stats.'}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {profile.matchHistory.slice(0, 8).map((m) => {
                    const won = m.winningTeam === m.playerTeam;
                    const mapDef = MAP_DEFS[m.mapId];
                    return (
                      <div
                        key={m.id}
                        className="rg-card rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {m.roomName} · {mapDef ? (isAr ? mapDef.nameAr : mapDef.nameEn) : m.mapId}
                          </div>
                          <div className="text-[10px] text-[#94a3b8] font-mono">
                            {m.mode} · {m.alphaScore}-{m.bravoScore} · {m.eliminations} {isAr ? 'إقصاء' : 'elims'}
                          </div>
                        </div>
                        <div className="text-end shrink-0">
                          <div className={`font-extrabold ${won ? 'text-[#fbbf24]' : 'text-[#cbd5e1]'}`}>
                            {won ? (isAr ? 'فوز' : 'WIN') : isAr ? 'خسارة' : 'LOSS'}
                          </div>
                          <div className="text-[10px] font-mono text-[#94a3b8]">+{m.xpEarned} XP</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2 text-xs font-extrabold text-white mb-1.5">
                <Award className="w-4 h-4 text-[#fbbf24]" />
                <span>{isAr ? 'الإنجازات' : 'Achievements'}</span>
              </div>
              <div className="space-y-1.5">
                {achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 ${
                      ach.unlocked
                        ? 'bg-[#171d3a] border-[#fbbf24]/75'
                        : 'bg-[#0b1024] border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {ach.unlocked ? (
                        <CheckCircle2 className="w-4 h-4 text-[#fbbf24] shrink-0" />
                      ) : (
                        <Lock className="w-4 h-4 text-[#94a3b8] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {isAr ? ach.titleAr : ach.titleEn}
                        </div>
                        <div className="text-[10px] text-[#94a3b8] truncate">
                          {isAr ? ach.descAr : ach.descEn}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-mono font-extrabold shrink-0 ${
                        ach.unlocked ? 'text-[#fbbf24]' : 'text-[#94a3b8]'
                      }`}
                    >
                      {ach.unlocked ? (isAr ? 'مكتمل' : 'Unlocked') : `${ach.current}/${ach.target}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
