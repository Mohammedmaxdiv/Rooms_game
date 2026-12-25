import { useEffect, useState } from 'react';
import { Check, Trophy } from 'lucide-react';
import { OperatorGlyph } from '../components/OperatorGlyph';
import { PageHeader } from '../components/PageHeader';
import { CHARACTERS, CHARACTER_MAP } from '../data/characters';
import { calculateLevelFromXp } from '../data/progression';
import { MAP_DEFS } from '../maps/mapDefs';
import { CharacterId, Language, PlayerProfile } from '../types/lobby';

interface ProfileModalProps {
  profile: PlayerProfile;
  lang: Language;
  onChangeName: (name: string) => void;
  onChangeAvatar: (id: CharacterId) => void;
  onClose: () => void;
}

export function ProfileModal({
  profile,
  lang,
  onChangeName,
  onChangeAvatar,
  onClose,
}: ProfileModalProps) {
  const isAr = lang === 'ar';
  const lvl = calculateLevelFromXp(profile.totalXp);
  const charDef = CHARACTER_MAP[profile.selectedCharacterId];
  const winRate =
    profile.stats.matchesPlayed > 0
      ? Math.round((profile.stats.wins / profile.stats.matchesPlayed) * 100)
      : 0;

  const [draftName, setDraftName] = useState(profile.playerName);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setDraftName(profile.playerName);
  }, [profile.playerName]);

  const commitName = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return;
    onChangeName(trimmed);
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1200);
  };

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
      />

      <main className="flex-1 overflow-y-auto p-3 sm:p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="max-w-4xl mx-auto space-y-3">
          {/* Direct Inline Identity Editor + Avatar Picker Card */}
          <div className="rg-card rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-14 h-14 rounded-xl overflow-hidden border-2 border-[#fbbf24] shrink-0">
                <OperatorGlyph characterId={profile.avatarCharacterId} />
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[10px] font-bold text-[#93c5fd]">
                    {isAr ? 'اسم اللاعب (يُحفظ تلقائياً)' : 'Player Name (Auto-saved)'}
                  </label>
                  <span className="text-xs font-mono font-extrabold text-[#fbbf24]">
                    Lv.{lvl.level} · {lvl.totalXp} XP
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={draftName}
                    maxLength={18}
                    data-testid="profile-name-input"
                    onChange={(e) => {
                      const next = e.target.value;
                      setDraftName(next);
                      if (next.trim().length >= 2) {
                        onChangeName(next.trim());
                      }
                    }}
                    onBlur={() => commitName(draftName)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitName(draftName);
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                    placeholder={isAr ? 'أدخل اسمك' : 'Enter name'}
                    className="flex-1 h-8 rounded-lg bg-[#070916] border border-[#3b82f6]/55 px-2.5 text-xs font-bold text-white placeholder:text-[#94a3b8] focus:outline-none focus:border-[#fbbf24]"
                  />
                  <button
                    type="button"
                    data-testid="profile-name-save"
                    onClick={() => commitName(draftName)}
                    className="rg-btn-gold h-8 px-3 rounded-lg text-[11px] font-extrabold cursor-pointer flex items-center gap-1 shrink-0"
                  >
                    {savedFlag && <Check className="w-3 h-3 stroke-[3]" />}
                    <span>{savedFlag ? (isAr ? 'تم الحفظ' : 'Saved') : isAr ? 'حفظ' : 'Save'}</span>
                  </button>
                </div>
                <div className="h-1.5 rounded-full bg-[#070916] border border-white/15 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#8b5cf6] via-[#3b82f6] to-[#fbbf24]"
                    style={{ width: `${lvl.progressPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Direct Avatar Grid Picker inside Profile */}
            <div className="sm:w-[270px] shrink-0 border-t sm:border-t-0 sm:border-s border-white/10 pt-2 sm:pt-0 sm:ps-3">
              <div className="text-[10px] font-bold text-[#93c5fd] mb-1">
                {isAr ? 'صورة الحساب' : 'Account Avatar'}
              </div>
              <div className="grid grid-cols-8 sm:grid-cols-4 gap-1.5">
                {CHARACTERS.map((ch) => {
                  const active = profile.avatarCharacterId === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      data-testid={`profile-avatar-${ch.id}`}
                      onClick={() => {
                        onChangeAvatar(ch.id);
                        setSavedFlag(true);
                        window.setTimeout(() => setSavedFlag(false), 1200);
                      }}
                      className={`relative aspect-square rounded-lg overflow-hidden cursor-pointer ${
                        active
                          ? 'ring-2 ring-[#fbbf24]'
                          : 'ring-1 ring-white/20 opacity-80 hover:opacity-100'
                      }`}
                      title={isAr ? ch.nameAr : ch.nameEn}
                    >
                      <OperatorGlyph characterId={ch.id} />
                      {active && (
                        <span className="absolute bottom-0.5 end-0.5 w-3.5 h-3.5 rounded-full bg-[#fbbf24] text-[#070916] flex items-center justify-center">
                          <Check className="w-2 h-2 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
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
              <div key={s.label} className="rg-card rounded-xl p-2 text-center">
                <div className="text-[10px] text-[#94a3b8] font-semibold">{s.label}</div>
                <div className="text-base font-extrabold font-mono text-[#fbbf24] mt-0.5">{s.val}</div>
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
              <div className="rg-card rounded-xl p-3 text-center text-xs text-[#94a3b8]">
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
