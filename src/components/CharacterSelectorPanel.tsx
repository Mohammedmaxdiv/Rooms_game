import { Check, Pencil } from 'lucide-react';
import { CHARACTERS } from '../data/characters';
import { CharacterId, Language } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';

interface CharacterSelectorPanelProps {
  selectedId: CharacterId;
  lang: Language;
  title: string;
  editLabel: string;
  onSelect: (id: CharacterId) => void;
  onOpenCustomize: () => void;
}

export function CharacterSelectorPanel({
  selectedId,
  lang,
  title,
  editLabel,
  onSelect,
  onOpenCustomize,
}: CharacterSelectorPanelProps) {
  const activeDef = CHARACTERS.find((c) => c.id === selectedId) ?? CHARACTERS[0];

  return (
    <section className="rg-panel w-[224px] sm:w-[248px] rounded-2xl p-3" aria-label={title}>
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#8c6d1f]/40">
        <h2 className="text-xs sm:text-sm font-extrabold text-white">{title}</h2>
        <span className="text-[10px] font-bold text-[#d4af37] truncate max-w-[96px]">
          {lang === 'ar' ? activeDef.nameAr : activeDef.nameEn}
        </span>
      </div>

      {/* All 8 real GLB/VRM characters in a crisp 4x2 grid */}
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
              className={`relative aspect-square rounded-lg overflow-hidden transition cursor-pointer ${
                isSelected
                  ? 'border-2 border-[#f2cf66] rg-gold-glow scale-[1.03]'
                  : 'border border-[#8c6d1f]/40 opacity-85 hover:opacity-100 hover:border-[#d4af37]'
              }`}
            >
              <OperatorGlyph characterId={char.id} showFormatBadge />
              {isSelected && (
                <span className="absolute bottom-0.5 end-0.5 w-4 h-4 rounded-full bg-[#d4af37] text-[#050506] flex items-center justify-center">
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
        className="rg-btn-gold mt-2.5 w-full h-9 rounded-xl flex items-center justify-center gap-2 text-xs sm:text-sm font-extrabold cursor-pointer"
      >
        <Pencil className="w-3.5 h-3.5" />
        <span>{editLabel}</span>
      </button>
    </section>
  );
}
