import { Crown, Trophy } from 'lucide-react';
import { PageHeader } from '../lobby/PageHeader';
import { MAP_DEFS } from '../maps/mapDefs';
import { CHARACTER_MAP } from '../../data/characters/characters';
import { Language, MatchResultSummary, MatchScoreboardEntry } from '../../shared/types/lobby';
import { playUiTone } from '../audio/uiAudio';

interface MatchResultsModalProps {
  result: MatchResultSummary;
  lang: Language;
  onReturnLobby: () => void;
  onReturnMain: () => void;
  sfxEnabled?: boolean;
}

function TeamScoreTable({
  team,
  entries,
  mvpPlayerId,
  isAr,
}: {
  team: 'alpha' | 'bravo';
  entries: MatchScoreboardEntry[];
  mvpPlayerId?: string;
  isAr: boolean;
}) {
  if (entries.length === 0) return null;
  const isAlpha = team === 'alpha';
  return (
    <div className="rounded-xl bg-[#0e1530] border border-white/10 overflow-hidden">
      <div
        className={`px-3 py-1.5 flex items-center justify-between text-xs font-black tracking-wide ${
          isAlpha ? 'bg-[#005eb8]/35 text-[#93c5fd]' : 'bg-[#b83f00]/35 text-[#fdba74]'
        }`}
      >
        <span>{isAlpha ? (isAr ? 'فريق ألفا (ALPHA)' : 'TEAM ALPHA') : isAr ? 'فريق برافو (BRAVO)' : 'TEAM BRAVO'}</span>
        <span className="font-mono tabular-nums text-[11px] opacity-85">
          {entries.length} {isAr ? 'لاعبين' : 'PLAYERS'}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="text-[#94a3b8] border-b border-white/10 text-[10px]">
              <th className="py-1.5 px-2.5 text-start font-bold">{isAr ? 'اللاعب' : 'Player'}</th>
              <th className="py-1.5 px-1.5 text-center font-mono font-bold">K</th>
              <th className="py-1.5 px-1.5 text-center font-mono font-bold">D</th>
              <th className="py-1.5 px-1.5 text-center font-mono font-bold">HS</th>
              <th className="py-1.5 px-1.5 text-center font-mono font-bold">DMG</th>
              <th className="py-1.5 px-2 text-center font-mono font-bold">REV</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((row) => {
              const isMvp = row.id === mvpPlayerId;
              const charName = CHARACTER_MAP[row.characterId]
                ? isAr
                  ? CHARACTER_MAP[row.characterId].nameAr
                  : CHARACTER_MAP[row.characterId].nameEn
                : '';
              return (
                <tr
                  key={row.id}
                  className={`border-b border-white/5 last:border-b-0 ${
                    row.isLocal ? 'bg-[#1e293b]/70' : ''
                  }`}
                >
                  <td className="py-1.5 px-2.5 text-start">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isMvp && <Crown className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />}
                      <div className="min-w-0">
                        <div className="font-extrabold text-white truncate flex items-center gap-1">
                          <span className="truncate">{row.name}</span>
                          {row.isLocal && (
                            <span className="text-[10px] font-bold text-[#fbbf24] shrink-0">
                              {isAr ? '(أنت)' : '(You)'}
                            </span>
                          )}
                        </div>
                        {charName && (
                          <div className="text-[9.5px] text-white/55 truncate">{charName}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-1.5 px-1.5 text-center font-mono tabular-nums font-bold text-white">
                    {row.kills}
                  </td>
                  <td className="py-1.5 px-1.5 text-center font-mono tabular-nums text-white/75">
                    {row.deaths}
                  </td>
                  <td className="py-1.5 px-1.5 text-center font-mono tabular-nums font-bold text-[#f87171]">
                    {row.headshots}
                  </td>
                  <td className="py-1.5 px-1.5 text-center font-mono tabular-nums text-white/90">
                    {row.damage}
                  </td>
                  <td className="py-1.5 px-2 text-center font-mono tabular-nums text-[#34d399]">
                    {row.revives}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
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
  const scoreboard = result.scoreboard ?? [];
  const alphaEntries = scoreboard
    .filter((e) => e.team === 'alpha')
    .sort((a, b) => b.score - a.score);
  const bravoEntries = scoreboard
    .filter((e) => e.team === 'bravo')
    .sort((a, b) => b.score - a.score);
  const mvpEntry =
    scoreboard.find((e) => e.id === result.mvpPlayerId) ??
    [...scoreboard].sort((a, b) => b.score - a.score)[0] ??
    null;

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

      <main className="flex-1 overflow-y-auto px-4 py-3 flex justify-center">
        <div className="my-auto w-full max-w-3xl rounded-2xl bg-[#0b1024] border border-[#3b82f6]/35 p-4 sm:p-5 text-center space-y-3.5 shadow-2xl">
          <div className="flex items-center justify-center gap-2.5">
            {won ? (
              <Crown className="w-8 h-8 text-[#fbbf24] fill-[#fbbf24]" />
            ) : (
              <Trophy className="w-8 h-8 text-[#93c5fd]" />
            )}
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-wide">
              {won ? (isAr ? 'BOOYAH! انتصار' : 'BOOYAH!') : isAr ? 'هزيمة' : 'DEFEAT'}
            </h2>
          </div>

          <div className="rounded-xl bg-[#121938] border border-[#3b82f6]/30 py-2.5 px-4 flex items-center justify-around font-mono tabular-nums">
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

          {mvpEntry && (
            <div className="rounded-xl bg-[#181f3f] border border-[#fbbf24]/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-[#fbbf24] shrink-0" />
                <div className="text-start">
                  <div className="text-[10px] font-bold text-[#fbbf24]">
                    {isAr ? 'أفضل لاعب في المباراة (MVP)' : 'MATCH MVP'}
                  </div>
                  <div className="text-sm font-black text-white">
                    {mvpEntry.name}
                    <span className="text-white/55 font-bold ms-1.5 text-xs">
                      · {mvpEntry.team.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-white/90">
                <span>{mvpEntry.kills} {isAr ? 'إقصاء' : 'K'}</span>
                <span aria-hidden="true" className="text-white/35">·</span>
                <span className="text-[#f87171]">{mvpEntry.headshots} HS</span>
                <span aria-hidden="true" className="text-white/35">·</span>
                <span>{mvpEntry.damage} DMG</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-lg bg-[#121938] border border-white/10 p-2">
              <div className="text-[10px] text-[#94a3b8]">{isAr ? 'الإقصاءات' : 'Elims'}</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-white leading-tight">
                {result.eliminations}
              </div>
            </div>
            <div className="rounded-lg bg-[#121938] border border-white/10 p-2">
              <div className="text-[10px] text-[#94a3b8]">{isAr ? 'هيدشوت' : 'Headshots'}</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-[#ff6b6b] leading-tight">
                {result.headshots ?? 0}
              </div>
            </div>
            <div className="rounded-lg bg-[#121938] border border-white/10 p-2">
              <div className="text-[10px] text-[#94a3b8]">{isAr ? 'الضرر' : 'Damage'}</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-white leading-tight">
                {result.damageDealt}
              </div>
            </div>
            <div className="rounded-lg bg-[#1b2450] border border-[#fbbf24] p-2">
              <div className="text-[10px] text-[#fbbf24]">{isAr ? 'خبرة XP' : 'XP Earned'}</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-[#fbbf24] leading-tight">
                +{result.xpEarned}
              </div>
            </div>
          </div>

          {scoreboard.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-start">
              <TeamScoreTable
                team="alpha"
                entries={alphaEntries}
                mvpPlayerId={mvpEntry?.id}
                isAr={isAr}
              />
              <TeamScoreTable
                team="bravo"
                entries={bravoEntries}
                mvpPlayerId={mvpEntry?.id}
                isAr={isAr}
              />
            </div>
          )}

          <div className="flex flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                playUiTone('confirm', sfxEnabled);
                onReturnLobby();
              }}
              className="flex-1 h-10 rounded-xl rg-btn-gold text-xs font-extrabold cursor-pointer"
            >
              {isAr ? 'العودة إلى الغرفة' : 'Return to Room'}
            </button>
            <button
              type="button"
              onClick={() => {
                playUiTone('close', sfxEnabled);
                onReturnMain();
              }}
              className="flex-1 h-10 rounded-xl rg-btn-dark text-xs font-bold cursor-pointer"
            >
              {isAr ? 'القائمة الرئيسية' : 'Main Menu'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

