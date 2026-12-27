import { Crown, RotateCcw, Settings, User } from 'lucide-react';
import { calculateLevelFromXp } from '../../data/progression';
import { PlayerProfile } from '../../shared/types/lobby';
import { OperatorGlyph } from '../player/OperatorGlyph';

interface TopPlayerBarProps {
  profile: PlayerProfile;
  levelPrefix: string;
  profileLabel: string;
  settingsLabel: string;
  resetViewLabel: string;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onResetView: () => void;
}

export function TopPlayerBar({
  profile,
  levelPrefix,
  profileLabel,
  settingsLabel,
  resetViewLabel,
  onOpenProfile,
  onOpenSettings,
  onResetView,
}: TopPlayerBarProps) {
  const levelInfo = calculateLevelFromXp(profile.totalXp);

  return (
    <header
      className="fixed top-0 inset-x-0 z-20 flex items-center justify-between gap-2 px-3 sm:px-5 pt-[max(0.55rem,env(safe-area-inset-top))] pointer-events-none"
      dir="ltr"
    >
      {/* Player Profile Pill (real local data only — no fake coins/gems!) */}
      <button
        type="button"
        onClick={onOpenProfile}
        aria-label={profileLabel}
        className="pointer-events-auto rg-panel flex items-center gap-2.5 rounded-xl pe-4 ps-1.5 py-1.5 hover:border-[#f2cf66] transition-colors cursor-pointer max-w-[270px]"
      >
        <div className="w-10 h-10 rounded-lg overflow-hidden border-2 border-[#d4af37] shrink-0">
          <OperatorGlyph characterId={profile.avatarCharacterId} />
        </div>
        <div className="text-left min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs sm:text-sm font-extrabold text-white truncate">
              {profile.playerName}
            </span>
            <Crown className="w-3.5 h-3.5 text-[#d4af37] fill-[#d4af37] shrink-0" />
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-[11px] font-extrabold font-mono text-[#f2cf66] leading-none">
              {levelPrefix}
              {levelInfo.level}
            </span>
            <div className="w-16 h-1.5 rounded-full bg-[#1e1e24] border border-[#8c6d1f]/60 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#a67c1e] via-[#d4af37] to-[#f2cf66]"
                style={{ width: `${levelInfo.progressPercent}%` }}
              />
            </div>
            <span className="text-[9px] font-mono text-[#949494] hidden sm:inline">
              {levelInfo.totalXp} XP
            </span>
          </div>
        </div>
      </button>

      {/* Right Action Icons (Strict Black/Gold/White) */}
      <div className="flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={onOpenProfile}
          className="rg-btn-dark w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer"
          aria-label={profileLabel}
          title={profileLabel}
        >
          <User className="w-4 h-4 text-[#d4af37]" />
        </button>
        <button
          type="button"
          onClick={onResetView}
          className="rg-btn-dark w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer"
          aria-label={resetViewLabel}
          title={resetViewLabel}
        >
          <RotateCcw className="w-4 h-4 text-white" />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="rg-btn-dark w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer"
          aria-label={settingsLabel}
          title={settingsLabel}
        >
          <Settings className="w-4 h-4 text-[#d4af37]" />
        </button>
      </div>
    </header>
  );
}
