import { Check, Pencil } from 'lucide-react';
import { CHARACTERS } from '../data/characters';
import { Translations } from '../data/i18n';
import { CharacterId, Language } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';

interface CharacterSelectorPanelProps {
  selectedId: CharacterId;
  lang: Language;
  t: Translations;
  onSelect: (id: CharacterId) => void;
  onOpenCustomize: () => void;
}

export function CharacterSelectorPanel({
  selectedId,
  lang,
  t,
  onSelect,
  onOpenCustomize,
}: CharacterSelectorPanelProps) {
  const activeDef = CHARACTERS.find((c) => c.id === selectedId) ?? CHARACTERS[0];

  return (
    <section
      className="w-[218px] sm:w-[244px] rounded-2xl bg-gradient-to-b from-[#29175c]/88 via-[#191141]/86 to-[#130e33]/88 border border-violet-400/45 p-2.5 sm:p-3 backdrop-blur-md shadow-[0_14px_38px_rgba(0,0,0,0.5)]"
      aria-label={t.chooseCharacter}
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
        <h2 className="text-xs sm:text-sm font-extrabold text-white tracking-wide">
          {t.chooseCharacter}
        </h2>
        <span className="text-[10px] font-bold text-amber-300 truncate max-w-[92px]">
          {lang === 'ar' ? activeDef.nameAr : activeDef.nameEn}
        </span>
      </div>

      {/* All 8 real GLB/VRM characters in a clean 4x2 grid */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {CHARACTERS.map((char) => {
          const isSelected = char.id === selectedId;
          const label = lang === 'ar' ? char.nameAr : char.nameEn;
          return (
            <button
              key={char.id}
              type="button"
              onClick={() => onSelect(char.id)}
              title={`${label} (${char.format})`}
              aria-label={`${label} (${char.format})`}
              aria-pressed={isSelected}
              className={`group relative aspect-square rounded-lg overflow-hidden transition-all cursor-pointer ${
                isSelected
                  ? 'ring-2 ring-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.55)] scale-[1.03]'
                  : 'ring-1 ring-white/20 hover:ring-violet-300/75 opacity-85 hover:opacity-100'
              }`}
            >
              <OperatorGlyph characterId={char.id} showFormatBadge />
              {isSelected && (
                <span className="absolute bottom-0.5 end-0.5 w-4 h-4 rounded-full bg-amber-400 text-[#120b2e] flex items-center justify-center shadow">
                  <Check className="w-2.5 h-2.5 stroke-[3.2]" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenCustomize}
        className="mt-2.5 w-full h-9 rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 hover:brightness-110 active:scale-[0.985] border border-violet-300/45 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-white shadow-[0_6px_18px_rgba(124,58,237,0.45)] transition cursor-pointer"
      >
        <Pencil className="w-3.5 h-3.5" />
        <span>{t.editCharacter}</span>
      </button>
    </section>
  );
}
