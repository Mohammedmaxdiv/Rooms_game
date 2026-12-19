import { BarChart3, Coins, Crown, Gem, Plus, RotateCcw, Settings, ShoppingCart } from 'lucide-react';
import { calculateLevelFromXp } from '../data/progression';
import { Translations } from '../data/i18n';
import { PlayerProfile } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';

interface TopPlayerBarProps {
  profile: PlayerProfile;
  t: Translations;
  onOpenProfile: () => void;
  onOpenStats: () => void;
  onOpenStore: (tab?: 'outfits' | 'hair' | 'ledger') => void;
  onOpenSettings: () => void;
  onResetView: () => void;
}

export function TopPlayerBar({
  profile,
  t,
  onOpenProfile,
  onOpenStats,
  onOpenStore,
  onOpenSettings,
  onResetView,
}: TopPlayerBarProps) {
  const levelInfo = calculateLevelFromXp(profile.totalXp);

  return (
    <header
      className="fixed top-0 inset-x-0 z-20 flex items-center justify-between gap-2 px-3 sm:px-5 pt-[max(0.55rem,env(safe-area-inset-top))] pointer-events-none"
      dir="ltr"
    >
      {/* Left: Dynamic Player Profile + Crown */}
      <div className="flex items-center gap-2 pointer-events-auto min-w-0">
        <button
          type="button"
          onClick={onOpenProfile}
          className="group flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#241354]/92 via-[#1c1347]/88 to-[#12163b]/82 border border-violet-400/40 pe-3.5 ps-1.5 py-1.5 backdrop-blur-md shadow-[0_8px_28px_rgba(0,0,0,0.45)] hover:border-amber-300/65 transition-colors cursor-pointer max-w-[235px]"
          aria-label={t.customizeTitle}
        >
          <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-lg overflow-hidden ring-2 ring-amber-400/80 shrink-0">
            <OperatorGlyph characterId={profile.avatarCharacterId} />
          </div>
          <div className="text-left min-w-0">
            <div className="text-xs sm:text-sm font-bold text-white truncate leading-tight">
              {profile.playerName}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-bold text-amber-300 leading-none">
              <span className="font-mono tabular-nums">
                {t.levelPrefix}
                {levelInfo.level}
              </span>
              <span className="inline-block w-11 h-1 rounded-full bg-white/15 overflow-hidden">
                <span
                  className="block h-full bg-gradient-to-r from-amber-300 to-orange-400"
                  style={{ width: `${levelInfo.progressPercent}%` }}
                />
              </span>
            </div>
          </div>
        </button>

        <div className="hidden sm:flex items-center justify-center w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 backdrop-blur-sm">
          <Crown className="w-5 h-5 text-amber-400 fill-amber-400/85 drop-shadow-[0_0_8px_rgba(251,191,36,0.65)]" />
        </div>
      </div>

      {/* Center: Dynamic Coins & Gems Balances (start at 0 honestly) */}
      <div className="hidden md:flex items-center gap-2 pointer-events-auto rounded-xl bg-[#161038]/88 border border-violet-400/35 px-2.5 py-1.5 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.42)]">
        <button
          type="button"
          onClick={() => onOpenStore('ledger')}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          title={t.coins}
        >
          <span className="w-6 h-6 rounded-full bg-amber-400/20 border border-amber-300/60 flex items-center justify-center">
            <Coins className="w-3.5 h-3.5 text-amber-300" />
          </span>
          <span className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-white min-w-[2.2rem] text-right">
            {profile.coins.toLocaleString('en-US')}
          </span>
        </button>

        <div className="h-5 w-px bg-white/15" />

        <button
          type="button"
          onClick={() => onOpenStore('ledger')}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          title={t.gems}
        >
          <span className="w-6 h-6 rounded-full bg-sky-400/20 border border-sky-300/60 flex items-center justify-center">
            <Gem className="w-3.5 h-3.5 text-sky-300" />
          </span>
          <span className="text-xs sm:text-sm font-extrabold font-mono tabular-nums text-white min-w-[1.8rem] text-right">
            {profile.gems.toLocaleString('en-US')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenStore('ledger')}
          className="w-7 h-7 rounded-lg bg-gradient-to-b from-violet-500 to-indigo-700 border border-violet-300/50 flex items-center justify-center text-white hover:brightness-110 transition cursor-pointer"
          aria-label={t.storeTabLedger}
          title={t.storeTabLedger}
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>

      {/* Right: Quick Action Icons */}
      <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={onOpenStats}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#1a1345]/88 border border-violet-400/35 hover:border-amber-300/55 hover:bg-violet-900/60 flex items-center justify-center text-slate-100 backdrop-blur-md transition cursor-pointer"
          aria-label={t.statsBtn}
          title={t.statsBtn}
        >
          <BarChart3 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        </button>
        <button
          type="button"
          onClick={() => onOpenStore('outfits')}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#1a1345]/88 border border-violet-400/35 hover:border-amber-300/55 hover:bg-violet-900/60 flex items-center justify-center text-slate-100 backdrop-blur-md transition cursor-pointer"
          aria-label={t.storeBtn}
          title={t.storeBtn}
        >
          <ShoppingCart className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#1a1345]/88 border border-violet-400/35 hover:border-sky-300/55 hover:bg-violet-900/60 flex items-center justify-center text-slate-100 backdrop-blur-md transition cursor-pointer"
          aria-label={t.settingsBtn}
          title={t.settingsBtn}
        >
          <Settings className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        </button>
        <button
          type="button"
          onClick={onResetView}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#1a1345]/88 border border-violet-400/35 hover:border-rose-300/55 hover:bg-rose-900/40 flex items-center justify-center text-slate-100 backdrop-blur-md transition cursor-pointer"
          aria-label={t.resetViewBtn}
          title={t.resetViewBtn}
        >
          <RotateCcw className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        </button>
      </div>
    </header>
  );
}
