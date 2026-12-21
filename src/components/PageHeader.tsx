import { ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Language } from '../types/lobby';

interface PageHeaderProps {
  lang: Language;
  title: string;
  subtitle?: string;
  backLabel?: string;
  onBack: () => void;
  rightSlot?: ReactNode;
}

export function PageHeader({
  lang,
  title,
  subtitle,
  backLabel,
  onBack,
  rightSlot,
}: PageHeaderProps) {
  const isAr = lang === 'ar';
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  return (
    <header className="px-4 sm:px-6 py-3 border-b border-[#8c6d1f]/40 bg-[#0b0b0d] flex items-center justify-between gap-3 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onBack}
          className="rg-btn-dark h-10 px-3.5 rounded-xl flex items-center gap-1.5 text-xs font-extrabold cursor-pointer shrink-0 hover:border-[#f2cf66]"
          aria-label={backLabel ?? (isAr ? 'رجوع' : 'Back')}
        >
          <BackIcon className="w-4 h-4 text-[#d4af37]" />
          <span>{backLabel ?? (isAr ? 'رجوع' : 'Back')}</span>
        </button>
        <div className="min-w-0">
          <h1 className="text-base sm:text-xl font-extrabold text-white truncate leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[11px] text-[#949494] truncate mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {rightSlot && <div className="shrink-0 flex items-center gap-2">{rightSlot}</div>}
    </header>
  );
}
