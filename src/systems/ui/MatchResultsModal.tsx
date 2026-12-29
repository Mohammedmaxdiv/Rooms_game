import { Crown, Trophy } from 'lucide-react';
import { PageHeader } from '../lobby/PageHeader';
import { MAP_DEFS } from '../maps/mapDefs';
import { Language, MatchResultSummary } from '../../shared/types/lobby';
import { playUiTone } from '../audio/uiAudio';

interface MatchResultsModalProps {
  result: MatchResultSummary;
  lang: Language;
  onReturnLobby: () => void;
  onReturnMain: () => void;
  sfxEnabled?: boolean;
}

export function MatchResultsModal({
  result,
  lang,
  onReturnLobby,
  onReturnMain,
  sfxEnabled = true,
}: MatchResultsModalProps) {
  const isAr = lang === 'ar';
  const won = result.winningTeam === result.playerTeam;
  const mapDef = MAP_DEFS[result.mapId];

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#070916]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'نتيجة المباراة' : 'Match Results'}
        subtitle={`${mapDef ? (isAr ? mapDef.nameAr : mapDef.nameEn) : result.mapId} · ${result.mode}`}
        backLabel={isAr ? 'الرئيسية' : 'Main Menu'}
        onBack={() => {
          playUiTone('close', sfxEnabled);
          onReturnMain();
        }}
      />

      <main className="flex-1 overflow-y-auto px-4 py-2.5 flex justify-center">
        <div className="my-auto w-full max-w-md rounded-2xl bg-[#0b1024] border border-[#3b82f6]/35 p-4 text-center space-y-2.5 shadow-2xl">
          <div className="flex items-center justify-center gap-2.5">
            {won ? (
              <Crown className="w-8 h-8 text-[#fbbf24] fill-[#fbbf24]" />
            ) : (
              <Trophy className="w-8 h-8 text-[#93c5fd]" />
            )}
            <h2 className="text-xl font-black text-white tracking-wide">
              {won ? (isAr ? 'BOOYAH! انتصار' : 'BOOYAH!') : isAr ? 'هزيمة' : 'DEFEAT'}
            </h2>
          </div>

          <div className="rounded-xl bg-[#121938] border border-[#3b82f6]/30 py-2 px-4 flex items-center justify-around font-mono">
            <div>
              <div className="text-[10px] font-bold text-[#60a5fa]">ALPHA</div>
              <div className="text-2xl font-black text-white leading-tight">{result.alphaScore}</div>
            </div>
            <span className="text-[#94a3b8] text-xl font-bold">-</span>
            <div>
              <div className="text-[10px] font-bold text-[#f87171]">BRAVO</div>
              <div className="text-2xl font-black text-[#fbbf24] leading-tight">{result.bravoScore}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-lg bg-[#121938] border border-white/10 p-2">
              <div className="text-[10px] text-[#94a3b8]">{isAr ? 'الإقصاءات' : 'Elims'}</div>
              <div className="text-lg font-extrabold font-mono text-white leading-tight">{result.eliminations}</div>
            </div>
            <div className="rounded-lg bg-[#121938] border border-white/10 p-2">
              <div className="text-[10px] text-[#94a3b8]">{isAr ? 'هيدشوت' : 'Headshots'}</div>
              <div className="text-lg font-extrabold font-mono text-[#ff6b6b] leading-tight">{result.headshots ?? 0}</div>
            </div>
            <div className="rounded-lg bg-[#121938] border border-white/10 p-2">
              <div className="text-[10px] text-[#94a3b8]">{isAr ? 'الضرر' : 'Damage'}</div>
              <div className="text-lg font-extrabold font-mono text-white leading-tight">{result.damageDealt}</div>
            </div>
            <div className="rounded-lg bg-[#1b2450] border border-[#fbbf24] p-2">
              <div className="text-[10px] text-[#fbbf24]">{isAr ? 'خبرة XP' : 'XP Earned'}</div>
              <div className="text-lg font-extrabold font-mono text-[#fbbf24] leading-tight">+{result.xpEarned}</div>
            </div>
          </div>

          <div className="flex flex-row gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={() => {
                playUiTone('confirm', sfxEnabled);
                onReturnLobby();
              }}
              className="flex-1 h-9 rounded-xl rg-btn-gold text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'العودة إلى الغرفة' : 'Return to Room'}
            </button>
            <button
              type="button"
              onClick={() => {
                playUiTone('close', sfxEnabled);
                onReturnMain();
              }}
              className="flex-1 h-9 rounded-xl rg-btn-dark text-xs font-bold cursor-pointer"
            >
              {isAr ? 'القائمة الرئيسية' : 'Main Menu'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
