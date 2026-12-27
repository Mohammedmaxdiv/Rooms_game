import { ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Language } from '../../shared/types/lobby';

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
    <header className="px-3 sm:px-5 py-2 border-b border-[#3b82f6]/35 bg-[#0b1024] flex items-center justify-between gap-2.5 shrink-0 pt-[max(0.4rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          className="rg-btn-dark h-8 px-3 rounded-lg flex items-center gap-1.5 text-xs font-extrabold cursor-pointer shrink-0 hover:border-[#fbbf24]"
          aria-label={backLabel ?? (isAr ? 'رجوع' : 'Back')}
        >
          <BackIcon className="w-3.5 h-3.5 text-[#fbbf24]" />
          <span>{backLabel ?? (isAr ? 'رجوع' : 'Back')}</span>
        </button>
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-extrabold text-white truncate leading-tight">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[10px] text-[#94a3b8] truncate leading-tight">{subtitle}</p>
          )}
        </div>
      </div>
      {rightSlot && <div className="shrink-0 flex items-center gap-2">{rightSlot}</div>}
    </header>
  );
}
