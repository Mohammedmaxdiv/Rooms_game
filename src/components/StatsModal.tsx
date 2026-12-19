import { Award, CheckCircle2, Lock, Trophy, X } from 'lucide-react';
import { calculateLevelFromXp, computeAchievements } from '../data/progression';
import { Translations } from '../data/i18n';
import { Language, PlayerProfile } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';

interface StatsModalProps {
  profile: PlayerProfile;
  lang: Language;
  t: Translations;
  onClose: () => void;
}

export function StatsModal({ profile, lang, t, onClose }: StatsModalProps) {
  const levelInfo = calculateLevelFromXp(profile.totalXp);
  const achievements = computeAchievements(profile.stats);

  const statRows = [
    { label: t.statMatches, value: profile.stats.matchesPlayed, color: 'text-white' },
    { label: t.statWins, value: profile.stats.wins, color: 'text-emerald-300' },
    { label: t.statLosses, value: profile.stats.losses, color: 'text-rose-300' },
    { label: t.statEliminations, value: profile.stats.eliminations, color: 'text-amber-300' },
    { label: t.statRoomsCreated, value: profile.stats.roomsCreated, color: 'text-violet-300' },
    { label: t.statRoomsJoined, value: profile.stats.roomsJoined, color: 'text-sky-300' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-2xl bg-[#130d2f]/96 border border-violet-400/45 shadow-2xl overflow-hidden"
        dir={t.dir}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-white truncate">{t.statsTitle}</h2>
              <p className="text-[11px] text-slate-300 truncate">{t.statsSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Dynamic Level & XP Progress */}
          <div className="rounded-2xl bg-gradient-to-r from-violet-900/50 to-indigo-900/45 border border-violet-400/35 p-3.5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl overflow-hidden ring-2 ring-amber-400 shrink-0">
                <OperatorGlyph characterId={profile.avatarCharacterId} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-white truncate">
                    {profile.playerName}
                  </span>
                  <span className="text-sm font-extrabold font-mono text-amber-300">
                    {t.levelPrefix}
                    {levelInfo.level}
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-black/35 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 transition-all"
                    style={{ width: `${levelInfo.progressPercent}%` }}
                  />
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-slate-300 font-mono">
                  <span>
                    {levelInfo.currentLevelXp} / {levelInfo.xpRequiredForNext} {t.xp}
                  </span>
                  <span>
                    Total: {levelInfo.totalXp} {t.xp}
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-[10px] text-slate-300 leading-relaxed">{t.levelFormulaNote}</p>
          </div>

          {/* Real Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {statRows.map((row) => (
              <div
                key={row.label}
                className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col gap-1"
              >
                <span className="text-[11px] font-semibold text-slate-300">{row.label}</span>
                <span className={`text-xl font-extrabold font-mono tabular-nums ${row.color}`}>
                  {row.value.toLocaleString('en-US')}
                </span>
              </div>
            ))}
          </div>

          {/* Dynamic Achievements */}
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-white mb-2">
              <Award className="w-4 h-4 text-amber-300" />
              <span>{t.achievementsTitle}</span>
            </div>
            <div className="space-y-2">
              {achievements.map((ach) => (
                <div
                  key={ach.id}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                    ach.unlocked
                      ? 'bg-emerald-500/12 border-emerald-400/40'
                      : 'bg-white/5 border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ach.unlocked ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                    ) : (
                      <Lock className="w-5 h-5 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {lang === 'ar' ? ach.titleAr : ach.titleEn}
                      </div>
                      <div className="text-[10px] text-slate-300 truncate">
                        {lang === 'ar' ? ach.descAr : ach.descEn}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-mono font-extrabold shrink-0 ${
                      ach.unlocked ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                  >
                    {ach.unlocked ? t.unlockedBadge : `${ach.current}/${ach.target}`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Ledger */}
          <div>
            <h3 className="text-xs font-extrabold text-white mb-2">{t.recentLedgerTitle}</h3>
            {profile.ledger.length === 0 ? (
              <div className="rounded-xl bg-black/25 border border-white/10 p-4 text-center text-[11px] text-slate-400">
                {t.ledgerEmpty}
              </div>
            ) : (
              <div className="space-y-1.5">
                {profile.ledger.slice(0, 8).map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-lg bg-white/5 border border-white/10 px-3 py-1.5 flex items-center justify-between text-[11px]"
                  >
                    <span className="text-slate-200 truncate">{tx.reason}</span>
                    <span
                      className={`font-mono font-bold shrink-0 ${
                        tx.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {tx.amount >= 0 ? '+' : ''}
                      {tx.amount} {tx.currency.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
