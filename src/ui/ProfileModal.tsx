import { Crown, Trophy, X } from 'lucide-react';
import { OperatorGlyph } from '../components/OperatorGlyph';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div
        className="rg-panel w-full max-w-xl max-h-[86vh] flex flex-col rounded-2xl overflow-hidden"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="px-4 py-3.5 border-b border-[#8c6d1f]/40 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-[#d4af37] fill-[#d4af37]" />
            <h2 className="text-base font-extrabold text-white">
              {isAr ? 'الملف الشخصي' : 'Player Profile'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-dark w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Header Card */}
          <div className="rg-card rounded-2xl p-4 flex items-center gap-4">
            <div className="w-16 h-16 rounded-xl overflow-hidden border-2 border-[#d4af37] shrink-0">
              <OperatorGlyph characterId={profile.avatarCharacterId} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-extrabold text-white truncate">
                  {profile.playerName}
                </span>
                <span className="text-sm font-mono font-extrabold text-[#d4af37]">
                  Lv.{lvl.level}
                </span>
              </div>
              <div className="text-[11px] text-[#949494] mt-0.5">
                {isAr ? 'الشخصية المجهزة' : 'Equipped'}:{' '}
                <span className="text-white font-bold">
                  {isAr ? charDef.nameAr : charDef.nameEn}
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-[#050506] border border-[#8c6d1f]/50 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#8c6d1f] via-[#d4af37] to-[#f2cf66]"
                  style={{ width: `${lvl.progressPercent}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[10px] font-mono text-[#d4d4d4]">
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: isAr ? 'المباريات' : 'Matches', val: profile.stats.matchesPlayed },
              { label: isAr ? 'الانتصارات' : 'Wins', val: profile.stats.wins },
              { label: isAr ? 'الخسائر' : 'Losses', val: profile.stats.losses },
              { label: isAr ? 'نسبة الفوز' : 'Win Rate', val: `${winRate}%` },
            ].map((s) => (
              <div key={s.label} className="rg-card rounded-xl p-3 text-center">
                <div className="text-[11px] text-[#949494] font-semibold">{s.label}</div>
                <div className="text-lg font-extrabold font-mono text-[#d4af37] mt-0.5">{s.val}</div>
              </div>
            ))}
          </div>

          {/* Real Match History */}
          <div>
            <div className="flex items-center gap-2 text-xs font-extrabold text-white mb-2">
              <Trophy className="w-4 h-4 text-[#d4af37]" />
              <span>{isAr ? 'سجل المباريات الحقيقي' : 'Match History'}</span>
            </div>
            {profile.matchHistory.length === 0 ? (
              <div className="rg-card rounded-xl p-6 text-center text-xs text-[#949494]">
                {isAr
                  ? 'لا توجد مباريات مكتملة مسجلة بعد.'
                  : 'No completed matches recorded yet.'}
              </div>
            ) : (
              <div className="space-y-2">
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
                      className="rg-card rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          {won ? (isAr ? 'فوز' : 'VICTORY') : isAr ? 'خسارة' : 'DEFEAT'} · {mapName} ({m.mode})
                        </div>
                        <div className="text-[10px] text-[#949494]">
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

        <div className="px-4 py-3 border-t border-[#8c6d1f]/40 bg-[#0b0b0d] flex justify-between gap-2">
          <button
            type="button"
            onClick={onEditIdentity}
            className="rg-btn-gold h-9 px-4 rounded-xl text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'تعديل الاسم والصورة' : 'Edit Name & Avatar'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-dark h-9 px-4 rounded-xl text-xs font-bold cursor-pointer"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
