import { Crown, Trophy } from 'lucide-react';
import { MAP_DEFS } from '../maps/mapDefs';
import { Language, MatchResultSummary } from '../types/lobby';

interface MatchResultsModalProps {
  result: MatchResultSummary;
  lang: Language;
  onReturnLobby: () => void;
  onReturnMain: () => void;
}

export function MatchResultsModal({
  result,
  lang,
  onReturnLobby,
  onReturnMain,
}: MatchResultsModalProps) {
  const isAr = lang === 'ar';
  const won = result.winningTeam === result.playerTeam;
  const mapDef = MAP_DEFS[result.mapId];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/88">
      <div
        className="rg-panel w-full max-w-md rounded-2xl p-6 text-center space-y-5"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="flex flex-col items-center gap-2">
          {won ? (
            <Crown className="w-12 h-12 text-[#d4af37] fill-[#d4af37]" />
          ) : (
            <Trophy className="w-11 h-11 text-white" />
          )}
          <h1 className="text-2xl font-extrabold text-white tracking-wide">
            {won ? (isAr ? 'انتصار' : 'VICTORY') : isAr ? 'هزيمة' : 'DEFEAT'}
          </h1>
          <p className="text-xs text-[#d4af37] font-bold">
            {mapDef ? (isAr ? mapDef.nameAr : mapDef.nameEn) : result.mapId} · {result.mode}
          </p>
        </div>

        {/* Final Score */}
        <div className="rg-card rounded-xl p-4 flex items-center justify-around font-mono">
          <div>
            <div className="text-[11px] font-bold text-[#d4af37]">ALPHA</div>
            <div className="text-3xl font-extrabold text-white">{result.alphaScore}</div>
          </div>
          <span className="text-[#949494] text-lg font-bold">-</span>
          <div>
            <div className="text-[11px] font-bold text-white">BRAVO</div>
            <div className="text-3xl font-extrabold text-[#f2cf66]">{result.bravoScore}</div>
          </div>
        </div>

        {/* Real Match Stats */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rg-card rounded-xl p-2.5">
            <div className="text-[10px] text-[#949494]">{isAr ? 'الإقصاءات' : 'Elims'}</div>
            <div className="text-lg font-extrabold font-mono text-white">{result.eliminations}</div>
          </div>
          <div className="rg-card rounded-xl p-2.5">
            <div className="text-[10px] text-[#949494]">{isAr ? 'الضرر' : 'Damage'}</div>
            <div className="text-lg font-extrabold font-mono text-white">{result.damageDealt}</div>
          </div>
          <div className="rg-card rounded-xl p-2.5 border-[#d4af37]">
            <div className="text-[10px] text-[#d4af37]">{isAr ? 'خبرة XP' : 'XP Earned'}</div>
            <div className="text-lg font-extrabold font-mono text-[#f2cf66]">+{result.xpEarned}</div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onReturnLobby}
            className="flex-1 h-10 rounded-xl rg-btn-gold text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'العودة إلى اللوبي' : 'Return to Lobby'}
          </button>
          <button
            type="button"
            onClick={onReturnMain}
            className="flex-1 h-10 rounded-xl rg-btn-dark text-xs font-bold cursor-pointer"
          >
            {isAr ? 'الشاشة الرئيسية' : 'Main Menu'}
          </button>
        </div>
      </div>
    </div>
  );
}
