import { Check, Pencil, Zap } from 'lucide-react';
import { CHARACTERS } from '../../data/characters/characters';
import { CharacterId, Language } from '../../shared/types/lobby';
import { OperatorGlyph } from './OperatorGlyph';
import { PageHeader } from '../lobby/PageHeader';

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
      className="fixed inset-0 z-40 flex flex-col bg-[#070916]"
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
            className="rg-btn-gold h-8 px-3.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>{isAr ? 'تخصيص' : 'Customize'}</span>
          </button>
        }
      />

      <main className="flex-1 overflow-y-auto px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {CHARACTERS.map((char) => {
              const isSelected = char.id === selectedId;
              const name = isAr ? char.nameAr : char.nameEn;
              const role = isAr ? char.roleAr : char.roleEn;
              const skillName = isAr ? char.skill.nameAr : char.skill.nameEn;
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={() => onSelect(char.id)}
                  aria-pressed={isSelected}
                  className={`rounded-xl border p-2 text-start flex flex-col gap-1.5 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#1b2450] border-2 border-[#fbbf24] rg-gold-glow'
                      : 'bg-[#0b1024] border-[#3b82f6]/30 hover:border-[#60a5fa]'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden border border-white/10 bg-[#121938]">
                    <OperatorGlyph characterId={char.id} />
                    {isSelected && (
                      <span className="absolute top-1.5 end-1.5 px-1.5 py-0.5 rounded bg-[#fbbf24] text-[#070916] text-[9px] font-extrabold flex items-center gap-0.5">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                        <span>{isAr ? 'مفعّل' : 'Active'}</span>
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">{name}</div>
                    <div className="text-[10px] font-semibold text-[#60a5fa] truncate">{role}</div>
                    <div className="mt-1 flex items-center gap-1 text-[9.5px] font-bold truncate" style={{ color: char.skill.accentHex }}>
                      <Zap className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{skillName}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>

      <footer className="px-3 sm:px-5 py-2 border-t border-[#3b82f6]/35 bg-[#0b1024] flex items-center justify-between gap-2.5 shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg overflow-hidden border border-[#fbbf24] shrink-0">
            <OperatorGlyph characterId={activeDef.id} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-white truncate flex items-center gap-1.5">
              <span>{isAr ? activeDef.nameAr : activeDef.nameEn}</span>
              <span className="text-[10px] font-bold" style={{ color: activeDef.skill.accentHex }}>
                · {isAr ? activeDef.skill.nameAr : activeDef.skill.nameEn} ({activeDef.skill.cooldownSec}s)
              </span>
            </div>
            <div className="text-[10px] text-[#cbd5e1] truncate">
              {isAr ? activeDef.skill.descAr : activeDef.skill.descEn}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenCustomize}
            className="rg-btn-dark h-8 px-3.5 rounded-lg text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'تعديل الملابس والأسلحة' : 'Edit Gear'}
          </button>
          <button
            type="button"
            onClick={onBack}
            className="rg-btn-gold h-8 px-4 rounded-lg text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'اعتماد والعودة' : 'Confirm & Back'}
          </button>
        </div>
      </footer>
    </div>
  );
}
