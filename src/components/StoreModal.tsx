import { Lock, X } from 'lucide-react';
import { Language } from '../types/lobby';

interface StoreModalProps {
  lang: Language;
  onClose: () => void;
}

export function StoreModal({ lang, onClose }: StoreModalProps) {
  const isAr = lang === 'ar';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
      <div
        className="rg-panel w-full max-w-md rounded-2xl overflow-hidden"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="px-4 py-3.5 border-b border-[#8c6d1f]/40 bg-[#0b0b0d] flex items-center justify-between">
          <h2 className="text-base font-extrabold text-white">
            {isAr ? 'المتجر' : 'Store'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-dark w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#141418] border border-[#d4af37]/60 flex items-center justify-center">
            <Lock className="w-7 h-7 text-[#d4af37]" />
          </div>
          <h3 className="text-base font-extrabold text-white">
            {isAr ? 'المتجر غير متاح في النسخة غير المتصلة' : 'Store Unavailable in Offline Build'}
          </h3>
          <p className="text-xs text-[#949494] leading-relaxed">
            {isAr
              ? 'هذه النسخة من ROOM GAMES تعمل محلياً عبر الشبكة المحلية LAN دون متجر إلكتروني أو عمليات شراء وهمية. جميع الشخصيات والملابس المرفقة محلياً متاحة مباشرة داخل المخزون والتخصيص.'
              : 'This offline LAN build of ROOM GAMES does not include fake prices, fake coin packs, or simulated purchases. All bundled characters and outfits are ready in your Inventory and Customize menu.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rg-btn-gold h-10 px-6 rounded-xl text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'حسناً' : 'Understood'}
          </button>
        </div>
      </div>
    </div>
  );
}
