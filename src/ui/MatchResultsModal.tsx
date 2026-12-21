import { Crown, Trophy } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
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
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050506]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'نتيجة المباراة' : 'Match Results'}
        subtitle={`${mapDef ? (isAr ? mapDef.nameAr : mapDef.nameEn) : result.mapId} · ${result.mode}`}
        backLabel={isAr ? 'الرئيسية' : 'Main Menu'}
        onBack={onReturnMain}
      />

      <main className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
        <div className="rg-panel w-full max-w-lg rounded-2xl p-8 text-center space-y-6">
          <div className="flex flex-col items-center gap-2.5">
            {won ? (
              <Crown className="w-14 h-14 text-[#d4af37] fill-[#d4af37]" />
            ) : (
              <Trophy className="w-14 h-14 text-white" />
            )}
            <h2 className="text-3xl font-extrabold text-white tracking-wide">
              {won ? (isAr ? 'انتصار' : 'VICTORY') : isAr ? 'هزيمة' : 'DEFEAT'}
            </h2>
          </div>

          <div className="rg-card rounded-2xl p-5 flex items-center justify-around font-mono">
            <div>
              <div className="text-xs font-bold text-[#d4af37]">ALPHA</div>
              <div className="text-4xl font-extrabold text-white mt-1">{result.alphaScore}</div>
            </div>
            <span className="text-[#949494] text-2xl font-bold">-</span>
            <div>
              <div className="text-xs font-bold text-white">BRAVO</div>
              <div className="text-4xl font-extrabold text-[#f2cf66] mt-1">{result.bravoScore}</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rg-card rounded-xl p-3.5">
              <div className="text-[11px] text-[#949494]">{isAr ? 'الإقصاءات' : 'Elims'}</div>
              <div className="text-2xl font-extrabold font-mono text-white mt-0.5">{result.eliminations}</div>
            </div>
            <div className="rg-card rounded-xl p-3.5">
              <div className="text-[11px] text-[#949494]">{isAr ? 'الضرر' : 'Damage'}</div>
              <div className="text-2xl font-extrabold font-mono text-white mt-0.5">{result.damageDealt}</div>
            </div>
            <div className="rg-card rounded-xl p-3.5 border-[#d4af37]">
              <div className="text-[11px] text-[#d4af37]">{isAr ? 'خبرة XP' : 'XP Earned'}</div>
              <div className="text-2xl font-extrabold font-mono text-[#f2cf66] mt-0.5">+{result.xpEarned}</div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={onReturnLobby}
              className="flex-1 h-12 rounded-xl rg-btn-gold text-sm font-extrabold cursor-pointer"
            >
              {isAr ? 'العودة إلى الغرفة' : 'Return to Room'}
            </button>
            <button
              type="button"
              onClick={onReturnMain}
              className="flex-1 h-12 rounded-xl rg-btn-dark text-sm font-bold cursor-pointer"
            >
              {isAr ? 'القائمة الرئيسية' : 'Main Menu'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
