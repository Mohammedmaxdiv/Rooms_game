import { useState } from 'react';
import { Crosshair, MapPin, Play, Users, X } from 'lucide-react';
import { GameMode, Language, MapId } from '../../shared/types/lobby';
import { MAP_DEFS, MAP_LIST } from '../maps/mapDefs';

interface ModesModalProps {
  lang: Language;
  onStartQuickMatch: (opts: { mode: GameMode; mapId: MapId; isTraining: boolean; label: string }) => void;
  onClose: () => void;
}

const MODE_OPTIONS: { id: 'solo' | 'duo' | 'squad' | 'training'; mode: GameMode; ar: string; en: string; descAr: string; descEn: string }[] = [
  { id: 'solo', mode: '1v1', ar: 'فردي ضد بوتات', en: 'Solo vs Bots', descAr: '1 ضد 1 سريعة ضد الذكاء الاصطناعي', descEn: 'Fast 1v1 match vs AI' },
  { id: 'duo', mode: '2v2', ar: 'طور ثنائي', en: 'Duo Mode', descAr: 'فريق من لاعبين مع نظام الإحياء', descEn: '2v2 team combat with revive' },
  { id: 'squad', mode: '4v4', ar: 'طور سكواد', en: 'Squad Mode', descAr: 'معركة فرق 4 ضد 4 كاملة', descEn: 'Full 4v4 tactical squad fight' },
  { id: 'training', mode: '1v1', ar: 'طور تدريب', en: 'Training Mode', descAr: 'اختبر الأسلحة والقفز والحركة', descEn: 'Test weapons, jump & aim' },
];

export function ModesModal({ lang, onStartQuickMatch, onClose }: ModesModalProps) {
  const isAr = lang === 'ar';
  const [selectedMode, setSelectedMode] = useState<'solo' | 'duo' | 'squad' | 'training'>('squad');
  const [selectedMap, setSelectedMap] = useState<MapId>('white_room');

  const modeDef = MODE_OPTIONS.find((m) => m.id === selectedMode) ?? MODE_OPTIONS[0];
  const mapDef = MAP_DEFS[selectedMap] ?? MAP_LIST[0];

  return (
    <div
      className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-2.5 sm:p-4"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="rg-panel w-full max-w-3xl max-h-[92vh] rounded-xl border border-[#fbbf24]/60 flex flex-col overflow-hidden bg-[#080c1b]">
        <header className="h-11 px-3 sm:px-4 border-b border-white/15 bg-[#0b1024] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Crosshair className="w-4 h-4 text-[#fbbf24]" />
            <h2 className="text-sm font-black text-white">
              {isAr ? 'اختيار الطور والخريطة' : 'Select Mode & Map'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded bg-[#141a33] border border-white/20 flex items-center justify-center text-white hover:border-[#fbbf24] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Modes */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-black text-[#fbbf24] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              {isAr ? 'الأطوار' : 'Game Modes'}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`mode-opt-${opt.id}`}
                  onClick={() => setSelectedMode(opt.id)}
                  className={`rounded-lg border p-2.5 text-start cursor-pointer ${
                    selectedMode === opt.id
                      ? 'bg-[#281f08] border-[#fbbf24]'
                      : 'bg-[#0d1329] border-white/15 hover:border-white/40'
                  }`}
                >
                  <div className="text-xs font-black text-white">{isAr ? opt.ar : opt.en}</div>
                  <div className="text-[10px] text-[#94a3b8] mt-0.5">{isAr ? opt.descAr : opt.descEn}</div>
                </button>
              ))}
            </div>
          </section>

          {/* Maps */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-black text-[#38bdf8] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              {isAr ? 'الخرائط' : 'Maps'}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MAP_LIST.map((mp) => (
                <button
                  key={mp.id}
                  type="button"
                  data-testid={`map-opt-${mp.id}`}
                  onClick={() => setSelectedMap(mp.id)}
                  className={`rounded-lg border overflow-hidden text-start cursor-pointer transition-colors ${
                    selectedMap === mp.id
                      ? 'bg-[#082238] border-[#fbbf24] ring-1 ring-[#fbbf24]/60'
                      : 'bg-[#0d1329] border-white/15 hover:border-white/40'
                  }`}
                >
                  <div className="h-20 w-full bg-[#070916] relative overflow-hidden">
                    <img
                      src={`/assets/maps/${mp.id}.jpg`}
                      alt={isAr ? mp.nameAr : mp.nameEn}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-2">
                    <div className="text-xs font-black text-white truncate">
                      {isAr ? mp.nameAr : mp.nameEn}
                    </div>
                    <div className="text-[10px] text-[#94a3b8] mt-0.5 truncate">
                      {isAr ? mp.subtitleAr : mp.subtitleEn}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>

        <footer className="h-12 px-4 border-t border-white/15 bg-[#0b1024] flex items-center justify-between gap-2 shrink-0">
          <div className="text-xs font-bold text-[#cbd5e1] truncate">
            {isAr ? `${modeDef.ar} • ${mapDef.nameAr}` : `${modeDef.en} • ${mapDef.nameEn}`}
          </div>
          <button
            type="button"
            data-testid="btn-launch-quick-match"
            onClick={() =>
              onStartQuickMatch({
                mode: modeDef.mode,
                mapId: selectedMap,
                isTraining: selectedMode === 'training',
                label: isAr ? `${modeDef.ar} - ${mapDef.nameAr}` : `${modeDef.en} - ${mapDef.nameEn}`,
              })
            }
            className="h-8 px-5 rounded bg-[#fbbf24] hover:brightness-110 text-[#070916] text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isAr ? 'بدء اللعبة' : 'Start Match'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
