import { Lock } from 'lucide-react';
import { Language } from '../types/lobby';
import { PageHeader } from './PageHeader';

interface StoreModalProps {
  lang: Language;
  onClose: () => void;
}

export function StoreModal({ lang, onClose }: StoreModalProps) {
  const isAr = lang === 'ar';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col bg-[#050506]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'المتجر' : 'Store'}
        subtitle={
          isAr
            ? 'جميع المحتويات الأساسية متاحة مباشرة داخل المخزون'
            : 'All starter gear is available directly inside Inventory'
        }
        onBack={onClose}
      />

      <main className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
        <div className="rg-panel w-full max-w-lg rounded-2xl p-8 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#141418] border border-[#d4af37]/60 flex items-center justify-center">
            <Lock className="w-8 h-8 text-[#d4af37]" />
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-white">
            {isAr ? 'المتجر غير متاح في النسخة غير المتصلة' : 'Store Unavailable in Offline Build'}
          </h2>
          <p className="text-xs sm:text-sm text-[#949494] leading-relaxed">
            {isAr
              ? 'هذه النسخة من ROOM GAMES تعمل محلياً دون متجر إلكتروني أو عمليات شراء وهمية. جميع الشخصيات والملابس والأسلحة المرفقة متاحة مباشرة داخل صفحة الشخصيات والمخزون والتخصيص.'
              : 'This offline LAN build of ROOM GAMES does not include fake prices, fake coin packs, or simulated purchases. All bundled characters, outfits, and weapons are ready in Characters, Inventory, and Customize.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-gold h-11 px-8 rounded-xl text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'العودة للرئيسية' : 'Back to Lobby'}
          </button>
        </div>
      </main>
    </div>
  );
}
