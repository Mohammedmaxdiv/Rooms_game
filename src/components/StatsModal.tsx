import { Award, CheckCircle2, History, Lock, Trophy, X } from 'lucide-react';
import { calculateLevelFromXp, computeAchievements } from '../data/progression';
import { MAP_DEFS } from '../maps/mapDefs';
import { Language, PlayerProfile } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
      <div
        className="rg-panel w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl overflow-hidden"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="px-4 py-3.5 border-b border-[#8c6d1f]/40 bg-[#0b0b0d] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="w-5 h-5 text-[#d4af37] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">
                {isAr ? 'الإحصائيات وسجل المباريات' : 'Stats & Match History'}
              </h2>
              <p className="text-[11px] text-[#949494] truncate">
                {isAr ? 'بيانات حقيقية محسوبة من نشاطك المحلي فقط' : 'Calculated from real local gameplay only'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-dark w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Level & XP Curve */}
          <div className="rg-card rounded-2xl p-3.5 border-[#8c6d1f]/50">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl overflow-hidden border-2 border-[#d4af37] shrink-0">
                <OperatorGlyph characterId={profile.avatarCharacterId} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-white truncate">
                    {profile.playerName}
                  </span>
                  <span className="text-sm font-extrabold font-mono text-[#d4af37]">
                    Lv.{levelInfo.level}
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-[#050506] border border-[#8c6d1f]/40 overflow-hidden">
                  <div
                    className="h-full bg-[#d4af37] transition-all"
                    style={{ width: `${levelInfo.progressPercent}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[#949494] font-mono">
                  <span>
                    {levelInfo.currentLevelXp} / {levelInfo.xpRequiredForNext} XP
                  </span>
                  <span>
                    Total: {levelInfo.totalXp} XP
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-[10px] text-[#949494]">
              {isAr
                ? 'معادلة الترقية: XP المطلوب لكل مستوى = 100 × المستوى.'
                : 'Level curve: XP required per level = 100 × level.'}
            </p>
          </div>

          {/* Real Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {statRows.map((row) => (
              <div
                key={row.label}
                className="rg-card rounded-xl p-3 flex flex-col gap-1"
              >
                <span className="text-[11px] font-semibold text-[#949494]">{row.label}</span>
                <span className="text-xl font-extrabold font-mono tabular-nums text-white">
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          {/* Match History */}
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-white mb-2">
              <History className="w-4 h-4 text-[#d4af37]" />
              <span>{isAr ? 'سجل المباريات الأخيرة' : 'Recent Match History'}</span>
            </div>
            {profile.matchHistory.length === 0 ? (
              <div className="rg-card rounded-xl p-5 text-center text-[11px] text-[#949494]">
                {isAr
                  ? 'لا توجد مباريات مسجّلة بعد. العب أول مباراة لحساب إحصائياتك.'
                  : 'No matches played yet. Finish a match to record real stats.'}
              </div>
            ) : (
              <div className="space-y-2">
                {profile.matchHistory.slice(0, 12).map((m) => {
                  const won = m.winningTeam === m.playerTeam;
                  const mapDef = MAP_DEFS[m.mapId];
                  return (
                    <div
                      key={m.id}
                      className="rg-card rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {m.roomName} · {mapDef ? (isAr ? mapDef.nameAr : mapDef.nameEn) : m.mapId}
                        </div>
                        <div className="text-[10px] text-[#949494] font-mono">
                          {m.mode} · {m.alphaScore}-{m.bravoScore} · {m.eliminations} {isAr ? 'إقصاء' : 'elims'}
                        </div>
                      </div>
                      <div className="text-end shrink-0">
                        <div className={`font-extrabold ${won ? 'text-[#d4af37]' : 'text-white'}`}>
                          {won ? (isAr ? 'فوز' : 'WIN') : isAr ? 'خسارة' : 'LOSS'}
                        </div>
                        <div className="text-[10px] font-mono text-[#d4d4d4]">+{m.xpEarned} XP</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dynamic Achievements */}
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-white mb-2">
              <Award className="w-4 h-4 text-[#d4af37]" />
              <span>{isAr ? 'الإنجازات' : 'Achievements'}</span>
            </div>
            <div className="space-y-2">
              {achievements.map((ach) => (
                <div
                  key={ach.id}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                    ach.unlocked
                      ? 'bg-[#1c1c21] border-[#d4af37]'
                      : 'bg-[#0b0b0d] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ach.unlocked ? (
                      <CheckCircle2 className="w-5 h-5 text-[#d4af37] shrink-0" />
                    ) : (
                      <Lock className="w-5 h-5 text-[#949494] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {isAr ? ach.titleAr : ach.titleEn}
                      </div>
                      <div className="text-[10px] text-[#949494] truncate">
                        {isAr ? ach.descAr : ach.descEn}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-mono font-extrabold shrink-0 ${
                      ach.unlocked ? 'text-[#d4af37]' : 'text-[#949494]'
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
    </div>
  );
}
