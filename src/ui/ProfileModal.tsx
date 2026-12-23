import { Trophy } from 'lucide-react';
import { OperatorGlyph } from '../components/OperatorGlyph';
import { PageHeader } from '../components/PageHeader';
import { CHARACTER_MAP } from '../data/characters';
import { calculateLevelFromXp } from '../data/progression';
import { MAP_DEFS } from '../maps/mapDefs';
import { Language, PlayerProfile } from '../types/lobby';

interface ProfileModalProps {
  profile: PlayerProfile;
  lang: Language;
  onEditIdentity: () => void;
  onClose: () => void;
}

export function ProfileModal({ profile, lang, onEditIdentity, onClose }: ProfileModalProps) {
  const isAr = lang === 'ar';
  const lvl = calculateLevelFromXp(profile.totalXp);
  const charDef = CHARACTER_MAP[profile.selectedCharacterId];
  const winRate =
    profile.stats.matchesPlayed > 0
      ? Math.round((profile.stats.wins / profile.stats.matchesPlayed) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#070916]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'الملف الشخصي' : 'Player Profile'}
        subtitle={
          isAr
            ? `المستوى Lv.${lvl.level} — ${charDef.nameAr}`
            : `Lv.${lvl.level} — ${charDef.nameEn}`
        }
        onBack={onClose}
        rightSlot={
          <button
            type="button"
            onClick={onEditIdentity}
            className="rg-btn-gold h-8 px-3.5 rounded-lg text-[11px] font-extrabold cursor-pointer"
          >
            {isAr ? 'تعديل الاسم والصورة' : 'Edit Identity'}
          </button>
        }
      />

      <main className="flex-1 overflow-y-auto p-3 sm:p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto space-y-3.5">
          {/* Header Card */}
          <div className="rg-card rounded-xl p-3.5 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-xl overflow-hidden border-2 border-[#fbbf24] shrink-0">
              <OperatorGlyph characterId={profile.avatarCharacterId} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-extrabold text-white truncate">
                  {profile.playerName}
                </span>
                <span className="text-sm font-mono font-extrabold text-[#fbbf24]">
                  Lv.{lvl.level}
                </span>
              </div>
              <div className="text-[11px] text-[#94a3b8] mt-0.5">
                {isAr ? 'الشخصية المجهزة' : 'Equipped'}:{' '}
                <span className="text-white font-bold">
                  {isAr ? charDef.nameAr : charDef.nameEn}
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-[#070916] border border-white/15 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#8b5cf6] via-[#3b82f6] to-[#fbbf24]"
                  style={{ width: `${lvl.progressPercent}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[10px] font-mono text-[#cbd5e1]">
                <span>
                  {lvl.currentLevelXp} / {lvl.xpRequiredForNext} XP
                </span>
                <span>
                  {isAr ? 'الإجمالي' : 'Total'}: {lvl.totalXp} XP
                </span>
              </div>
            </div>
          </div>

          {/* Stats Summary */}
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: isAr ? 'المباريات' : 'Matches', val: profile.stats.matchesPlayed },
              { label: isAr ? 'الانتصارات' : 'Wins', val: profile.stats.wins },
              { label: isAr ? 'الخسائر' : 'Losses', val: profile.stats.losses },
              { label: isAr ? 'نسبة الفوز' : 'Win Rate', val: `${winRate}%` },
            ].map((s) => (
              <div key={s.label} className="rg-card rounded-xl p-2.5 text-center">
                <div className="text-[10px] text-[#94a3b8] font-semibold">{s.label}</div>
                <div className="text-lg font-extrabold font-mono text-[#fbbf24] mt-0.5">{s.val}</div>
              </div>
            ))}
          </div>

          {/* Real Match History */}
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-white mb-1.5">
              <Trophy className="w-4 h-4 text-[#fbbf24]" />
              <span>{isAr ? 'سجل المباريات الحقيقي' : 'Match History'}</span>
            </div>
            {profile.matchHistory.length === 0 ? (
              <div className="rg-card rounded-xl p-4 text-center text-xs text-[#94a3b8]">
                {isAr
                  ? 'لا توجد مباريات مكتملة مسجلة بعد.'
                  : 'No completed matches recorded yet.'}
              </div>
            ) : (
              <div className="space-y-1.5">
                {profile.matchHistory.slice(0, 10).map((m) => {
                  const won = m.winningTeam === m.playerTeam;
                  const mapName = MAP_DEFS[m.mapId]
                    ? isAr
                      ? MAP_DEFS[m.mapId].nameAr
                      : MAP_DEFS[m.mapId].nameEn
                    : m.mapId;
                  return (
                    <div
                      key={m.id}
                      className="rg-card rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {won ? (isAr ? 'فوز' : 'VICTORY') : isAr ? 'خسارة' : 'DEFEAT'} · {mapName} ({m.mode})
                        </div>
                        <div className="text-[10px] text-[#94a3b8]">
                          {m.alphaScore} - {m.bravoScore} · {isAr ? 'إقصاءات' : 'Elims'}: {m.eliminations}
                        </div>
                      </div>
                      <span className="font-mono font-extrabold text-[#fbbf24] shrink-0">
                        +{m.xpEarned} XP
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
