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
      className="fixed inset-0 z-40 flex flex-col bg-[#050506]"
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
            className="rg-btn-gold h-10 px-4 rounded-xl text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'تعديل الاسم والصورة' : 'Edit Identity'}
          </button>
        }
      />

      <main className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto space-y-5">
          {/* Header Card */}
          <div className="rg-card rounded-2xl p-5 flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-[#d4af37] shrink-0">
              <OperatorGlyph characterId={profile.avatarCharacterId} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-extrabold text-white truncate">
                  {profile.playerName}
                </span>
                <span className="text-base font-mono font-extrabold text-[#d4af37]">
                  Lv.{lvl.level}
                </span>
              </div>
              <div className="text-xs text-[#949494] mt-1">
                {isAr ? 'الشخصية المجهزة' : 'Equipped'}:{' '}
                <span className="text-white font-bold">
                  {isAr ? charDef.nameAr : charDef.nameEn}
                </span>
              </div>
              <div className="mt-3 h-2.5 rounded-full bg-[#050506] border border-[#8c6d1f]/50 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#8c6d1f] via-[#d4af37] to-[#f2cf66]"
                  style={{ width: `${lvl.progressPercent}%` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] font-mono text-[#d4d4d4]">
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: isAr ? 'المباريات' : 'Matches', val: profile.stats.matchesPlayed },
              { label: isAr ? 'الانتصارات' : 'Wins', val: profile.stats.wins },
              { label: isAr ? 'الخسائر' : 'Losses', val: profile.stats.losses },
              { label: isAr ? 'نسبة الفوز' : 'Win Rate', val: `${winRate}%` },
            ].map((s) => (
              <div key={s.label} className="rg-card rounded-2xl p-4 text-center">
                <div className="text-xs text-[#949494] font-semibold">{s.label}</div>
                <div className="text-2xl font-extrabold font-mono text-[#d4af37] mt-1">{s.val}</div>
              </div>
            ))}
          </div>

          {/* Real Match History */}
          <div>
            <div className="flex items-center gap-2 text-sm font-extrabold text-white mb-2.5">
              <Trophy className="w-4 h-4 text-[#d4af37]" />
              <span>{isAr ? 'سجل المباريات الحقيقي' : 'Match History'}</span>
            </div>
            {profile.matchHistory.length === 0 ? (
              <div className="rg-card rounded-2xl p-8 text-center text-xs text-[#949494]">
                {isAr
                  ? 'لا توجد مباريات مكتملة مسجلة بعد.'
                  : 'No completed matches recorded yet.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {profile.matchHistory.slice(0, 12).map((m) => {
                  const won = m.winningTeam === m.playerTeam;
                  const mapName = MAP_DEFS[m.mapId]
                    ? isAr
                      ? MAP_DEFS[m.mapId].nameAr
                      : MAP_DEFS[m.mapId].nameEn
                    : m.mapId;
                  return (
                    <div
                      key={m.id}
                      className="rg-card rounded-xl px-4 py-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {won ? (isAr ? 'فوز' : 'VICTORY') : isAr ? 'خسارة' : 'DEFEAT'} · {mapName} ({m.mode})
                        </div>
                        <div className="text-[11px] text-[#949494] mt-0.5">
                          {m.alphaScore} - {m.bravoScore} · {isAr ? 'إقصاءات' : 'Elims'}: {m.eliminations}
                        </div>
                      </div>
                      <span className="font-mono font-extrabold text-[#d4af37] shrink-0">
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
