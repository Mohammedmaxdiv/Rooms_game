import { Check, Pencil } from 'lucide-react';
import { CHARACTERS } from '../data/characters';
import { CharacterId, Language } from '../types/lobby';
import { OperatorGlyph } from './OperatorGlyph';
import { PageHeader } from './PageHeader';

interface CharactersPageProps {
  selectedId: CharacterId;
  lang: Language;
  onSelect: (id: CharacterId) => void;
  onOpenCustomize: () => void;
  onBack: () => void;
}

export function CharactersPage({
  selectedId,
  lang,
  onSelect,
  onOpenCustomize,
  onBack,
}: CharactersPageProps) {
  const isAr = lang === 'ar';
  const activeDef = CHARACTERS.find((c) => c.id === selectedId) ?? CHARACTERS[0];

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050506]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'اختيار الشخصية' : 'Select Character'}
        subtitle={
          isAr
            ? `الشخصية المفعّلة الآن: ${activeDef.nameAr} — ${activeDef.roleAr}`
            : `Active hero: ${activeDef.nameEn} — ${activeDef.roleEn}`
        }
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={onOpenCustomize}
            className="rg-btn-gold h-10 px-4 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isAr ? 'تخصيص الشخصية' : 'Customize'}</span>
          </button>
        }
      />

      <main className="flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
        <div className="max-w-[880px] mx-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {CHARACTERS.map((char) => {
              const isSelected = char.id === selectedId;
              const name = isAr ? char.nameAr : char.nameEn;
              const role = isAr ? char.roleAr : char.roleEn;
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => onSelect(char.id)}
                  aria-pressed={isSelected}
                  className={`rounded-2xl border p-2.5 text-start flex flex-col gap-2 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#1c1c21] border-2 border-[#f2cf66] rg-gold-glow'
                      : 'bg-[#0b0b0d] border-[#8c6d1f]/35 hover:border-[#d4af37]'
                  }`}
                >
                  <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-white/10 bg-[#141418]">
                    <OperatorGlyph characterId={char.id} />
                    {isSelected && (
                      <span className="absolute top-2 end-2 px-2 py-0.5 rounded-lg bg-[#d4af37] text-[#050506] text-[10px] font-extrabold flex items-center gap-1">
                        <Check className="w-3 h-3 stroke-[3]" />
                        <span>{isAr ? 'مفعّل' : 'Active'}</span>
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs sm:text-sm font-extrabold text-white truncate">{name}</div>
                    <div className="text-[11px] font-semibold text-[#d4af37] truncate">{role}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      <footer className="px-4 sm:px-6 py-3 border-t border-[#8c6d1f]/40 bg-[#0b0b0d] flex items-center justify-between gap-3 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#d4af37] shrink-0">
            <OperatorGlyph characterId={activeDef.id} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white truncate">
              {isAr ? activeDef.nameAr : activeDef.nameEn}
            </div>
            <div className="text-[11px] text-[#949494] truncate">
              {isAr ? activeDef.roleAr : activeDef.roleEn}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCustomize}
            className="rg-btn-dark h-10 px-4 rounded-xl text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'تعديل الملابس والأسلحة' : 'Edit Gear'}
          </button>
          <button
            type="button"
            onClick={onBack}
            className="rg-btn-gold h-10 px-5 rounded-xl text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'اعتماد والعودة' : 'Confirm & Back'}
          </button>
        </div>
      </footer>
    </div>
  );
}
