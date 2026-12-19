import { useState } from 'react';
import { Coins, Gem, ReceiptText, ShieldCheck, Shirt, Sparkles, X } from 'lucide-react';
import { HAIRSTYLE_CATALOG, OUTFIT_CATALOG } from '../data/characters';
import { Translations } from '../data/i18n';
import { Language, PlayerProfile } from '../types/lobby';

interface StoreModalProps {
  profile: PlayerProfile;
  initialTab?: 'outfits' | 'hair' | 'ledger';
  lang: Language;
  t: Translations;
  onPurchaseOutfit: (outfitId: string) => { ok: boolean; error?: string };
  onPurchaseHairstyle: (hairId: string) => { ok: boolean; error?: string };
  onEquipOutfit: (outfitId: string, tintHex: string) => void;
  onEquipHairstyle: (hairId: string, colorHex: string, visorHex: string) => void;
  onClose: () => void;
}

export function StoreModal({
  profile,
  initialTab = 'outfits',
  lang,
  t,
  onPurchaseOutfit,
  onPurchaseHairstyle,
  onEquipOutfit,
  onEquipHairstyle,
  onClose,
}: StoreModalProps) {
  const [tab, setTab] = useState<'outfits' | 'hair' | 'ledger'>(initialTab);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);

  const activeCustom = profile.customizations[profile.selectedCharacterId];

  const handleBuyOutfit = (id: string, tintHex: string) => {
    const res = onPurchaseOutfit(id);
    if (!res.ok) {
      setFeedback({
        kind: 'error',
        text: res.error?.includes('gems') ? t.insufficientGems : t.insufficientCoins,
      });
      return;
    }
    onEquipOutfit(id, tintHex);
    setFeedback({ kind: 'ok', text: t.equipped });
    window.setTimeout(() => setFeedback(null), 1800);
  };

  const handleBuyHair = (id: string, colorHex: string, visorHex: string) => {
    const res = onPurchaseHairstyle(id);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: t.insufficientCoins });
      return;
    }
    onEquipHairstyle(id, colorHex, visorHex);
    setFeedback({ kind: 'ok', text: t.equipped });
    window.setTimeout(() => setFeedback(null), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div
        className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl bg-[#130d2f]/96 border border-violet-400/45 shadow-2xl overflow-hidden"
        dir={t.dir}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-white">{t.storeTitle}</h2>
            <p className="text-[11px] text-slate-300 truncate">{t.storeSub}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-2 rounded-xl bg-black/30 border border-white/10 px-2.5 py-1.5 text-xs font-mono font-bold">
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Coins className="w-3.5 h-3.5" />
                {profile.coins.toLocaleString('en-US')}
              </span>
              <span className="text-white/20">|</span>
              <span className="inline-flex items-center gap-1 text-sky-300">
                <Gem className="w-3.5 h-3.5" />
                {profile.gems.toLocaleString('en-US')}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-2.5 border-b border-white/10 bg-black/20">
          <button
            type="button"
            onClick={() => setTab('outfits')}
            className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'outfits' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Shirt className="w-4 h-4" />
            <span>{t.storeTabOutfits}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('hair')}
            className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'hair' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>{t.storeTabHair}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('ledger')}
            className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'ledger' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <ReceiptText className="w-4 h-4" />
            <span>{t.storeTabLedger}</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`mx-4 mt-3 rounded-xl px-3 py-2 text-xs font-bold border ${
              feedback.kind === 'error'
                ? 'bg-rose-500/15 border-rose-400/40 text-rose-100'
                : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-100'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {tab === 'outfits' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {OUTFIT_CATALOG.map((item) => {
                const isOwned = profile.ownedOutfits.includes(item.id);
                const isEquipped = activeCustom.outfitId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-2.5 flex flex-col justify-between gap-2 ${
                      isEquipped
                        ? 'bg-violet-700/35 border-amber-400'
                        : 'bg-white/5 border-white/12'
                    }`}
                  >
                    <div>
                      <div className="relative h-28 rounded-xl overflow-hidden bg-slate-900/80 mb-2 flex items-center justify-center">
                        {item.previewImageUrl ? (
                          <img
                            src={item.previewImageUrl}
                            alt={lang === 'ar' ? item.nameAr : item.nameEn}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Shirt className="w-10 h-10" style={{ color: item.tintHex }} />
                        )}
                        {item.isStarter && (
                          <span className="absolute top-1.5 start-1.5 rounded bg-emerald-600/90 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                            {t.freeStarter}
                          </span>
                        )}
                      </div>
                      <h3 className="text-xs font-extrabold text-white truncate">
                        {lang === 'ar' ? item.nameAr : item.nameEn}
                      </h3>
                      <p className="text-[10px] text-slate-400 truncate mt-0.5">{item.sourceLabel}</p>
                    </div>

                    {isOwned ? (
                      <button
                        type="button"
                        onClick={() => onEquipOutfit(item.id, item.tintHex)}
                        className={`h-8 rounded-lg text-xs font-extrabold cursor-pointer ${
                          isEquipped
                            ? 'bg-amber-400 text-[#120b2e]'
                            : 'bg-violet-600 hover:bg-violet-500 text-white'
                        }`}
                      >
                        {isEquipped ? t.equipped : t.equip}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleBuyOutfit(item.id, item.tintHex)}
                        className="h-8 rounded-lg bg-white/10 hover:bg-amber-400 hover:text-[#120b2e] border border-white/15 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        {item.priceCoins > 0 ? (
                          <>
                            <Coins className="w-3.5 h-3.5 text-amber-300" />
                            <span>
                              {item.priceCoins} · {t.buy}
                            </span>
                          </>
                        ) : (
                          <>
                            <Gem className="w-3.5 h-3.5 text-sky-300" />
                            <span>
                              {item.priceGems} · {t.buy}
                            </span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'hair' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {HAIRSTYLE_CATALOG.map((hs) => {
                const isOwned = profile.ownedHairstyles.includes(hs.id);
                const isEquipped = activeCustom.hairStyleId === hs.id;
                return (
                  <div
                    key={hs.id}
                    className={`rounded-2xl border p-3 flex flex-col justify-between gap-3 ${
                      isEquipped
                        ? 'bg-violet-700/35 border-amber-400'
                        : 'bg-white/5 border-white/12'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-10 h-10 rounded-full border-2 border-white/40 shrink-0 shadow-inner"
                        style={{ backgroundColor: hs.colorHex }}
                      />
                      <div className="min-w-0">
                        <h3 className="text-xs font-extrabold text-white truncate">
                          {lang === 'ar' ? hs.nameAr : hs.nameEn}
                        </h3>
                        <span
                          className="inline-block w-3 h-3 rounded-full mt-1 border border-white/40"
                          style={{ backgroundColor: hs.visorHex }}
                          title={t.visorColorLabel}
                        />
                      </div>
                    </div>

                    {isOwned ? (
                      <button
                        type="button"
                        onClick={() => onEquipHairstyle(hs.id, hs.colorHex, hs.visorHex)}
                        className={`h-8 rounded-lg text-xs font-extrabold cursor-pointer ${
                          isEquipped
                            ? 'bg-amber-400 text-[#120b2e]'
                            : 'bg-violet-600 hover:bg-violet-500 text-white'
                        }`}
                      >
                        {isEquipped ? t.equipped : t.equip}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleBuyHair(hs.id, hs.colorHex, hs.visorHex)}
                        className="h-8 rounded-lg bg-white/10 hover:bg-amber-400 hover:text-[#120b2e] border border-white/15 text-xs font-extrabold text-white flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Coins className="w-3.5 h-3.5 text-amber-300" />
                        <span>
                          {hs.priceCoins} · {t.buy}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'ledger' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 p-3.5 flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-emerald-200">
                    {t.ledgerHonestTitle}
                  </h3>
                  <p className="text-xs text-emerald-100/85 mt-1 leading-relaxed">
                    {t.ledgerHonestDesc}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">{t.coins}</span>
                  <span className="text-lg font-extrabold font-mono text-amber-300">
                    {profile.coins.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">{t.gems}</span>
                  <span className="text-lg font-extrabold font-mono text-sky-300">
                    {profile.gems.toLocaleString('en-US')}
                  </span>
                </div>
              </div>

              {profile.ledger.length === 0 ? (
                <div className="rounded-xl bg-black/25 border border-white/10 p-8 text-center text-xs text-slate-400">
                  {t.ledgerEmpty}
                </div>
              ) : (
                <div className="space-y-2">
                  {profile.ledger.map((tx) => (
                    <div
                      key={tx.id}
                      className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{tx.reason}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(tx.timestamp).toLocaleString()}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-extrabold shrink-0 ${
                          tx.amount >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {tx.amount >= 0 ? '+' : ''}
                        {tx.amount} {tx.currency.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
