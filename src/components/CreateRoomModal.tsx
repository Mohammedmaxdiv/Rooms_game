import { useState } from 'react';
import { Bot, Eye, Loader2, Lock, MapPin, Mic, Shield, Users } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { MAPS_CATALOG } from '../data/characters';
import { BotDifficulty, GameMode, Language, MapId, VoiceMode } from '../types/lobby';

interface CreateRoomModalProps {
  lang: Language;
  defaultRoomName: string;
  isSubmitting: boolean;
  errorMessage: string;
  onSubmit: (payload: {
    name: string;
    password: string;
    mode: GameMode;
    mapId: MapId;
    roundsToWin: number;
    fillBots: boolean;
    botDifficulty: BotDifficulty;
    allowSpectators: boolean;
    voiceMode: VoiceMode;
  }) => void;
  onClose: () => void;
}

const MODES: { id: GameMode; maxPlayers: number }[] = [
  { id: '1v1', maxPlayers: 2 },
  { id: '2v2', maxPlayers: 4 },
  { id: '3v3', maxPlayers: 6 },
  { id: '4v4', maxPlayers: 8 },
];

const ROUND_OPTIONS = [1, 3, 5, 7];

const BOT_DIFFICULTIES: { id: BotDifficulty; ar: string; en: string }[] = [
  { id: 'easy', ar: 'سهل', en: 'Easy' },
  { id: 'medium', ar: 'متوسط', en: 'Medium' },
  { id: 'hard', ar: 'صعب', en: 'Hard' },
  { id: 'pro', ar: 'محترف', en: 'Pro' },
];

export function CreateRoomModal({
  lang,
  defaultRoomName,
  isSubmitting,
  errorMessage,
  onSubmit,
  onClose,
}: CreateRoomModalProps) {
  const isAr = lang === 'ar';
  const [name, setName] = useState(defaultRoomName);
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<GameMode>('2v2');
  const [mapId, setMapId] = useState<MapId>('white_room');
  const [roundsToWin, setRoundsToWin] = useState(3);
  const [fillBots, setFillBots] = useState(true);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [allowSpectators, setAllowSpectators] = useState(true);
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('off');

  const selectedModeObj = MODES.find((m) => m.id === mode) ?? MODES[1];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    onSubmit({
      name: name.trim() || defaultRoomName,
      password: password.trim(),
      mode,
      mapId,
      roundsToWin,
      fillBots,
      botDifficulty,
      allowSpectators,
      voiceMode,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="fixed inset-0 z-40 flex flex-col bg-[#050506]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'إنشاء غرفة جديدة' : 'Create Room'}
        subtitle={
          isAr
            ? 'يتصل بالسيرفر المحلي إن وجد، أو ينشئ سيرفراً تلقائياً فوراً'
            : 'Uses LAN server if available, or auto-hosts immediately'
        }
        onBack={onClose}
      />

      <main className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* Column 1: Basic Info & Mode */}
          <div className="space-y-4">
            <div className="rg-card rounded-2xl p-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">
                  {isAr ? 'اسم الغرفة' : 'Room Name'}
                </label>
                <input
                  type="text"
                  value={name}
                  maxLength={32}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-xl bg-[#0b0b0d] border border-[#8c6d1f]/50 px-3 text-sm text-white placeholder:text-[#949494] focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <Lock className="w-3.5 h-3.5 text-[#d4af37]" />
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </label>
                  <span className="text-[10px] text-[#949494]">
                    {isAr ? 'اختيارية' : 'Optional'}
                  </span>
                </div>
                <input
                  type="password"
                  value={password}
                  maxLength={32}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isAr ? 'اتركها فارغة لغرفة مفتوحة' : 'Leave empty for open room'}
                  disabled={isSubmitting}
                  className="w-full h-11 rounded-xl bg-[#0b0b0d] border border-[#8c6d1f]/50 px-3 text-sm text-white placeholder:text-[#949494] focus:outline-none focus:border-[#d4af37]"
                />
              </div>
            </div>

            <div className="rg-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Users className="w-3.5 h-3.5 text-[#d4af37]" />
                  {isAr ? 'نمط المواجهة' : 'Match Mode'}
                </span>
                <span className="text-[11px] font-bold text-[#d4af37]">
                  {isAr ? 'الحد الأقصى' : 'Max'}: {selectedModeObj.maxPlayers}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setMode(m.id)}
                    className={`h-11 rounded-xl border text-xs font-extrabold font-mono transition cursor-pointer ${
                      mode === m.id
                        ? 'bg-[#d4af37] border-[#f2cf66] text-[#050506]'
                        : 'bg-[#0b0b0d] border-white/15 text-white hover:border-[#8c6d1f]'
                    }`}
                  >
                    {m.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="rg-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Shield className="w-3.5 h-3.5 text-[#d4af37]" />
                {isAr ? 'عدد الجولات للفوز' : 'Rounds to Win'}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {ROUND_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setRoundsToWin(r)}
                    className={`h-10 rounded-xl border text-xs font-extrabold font-mono transition cursor-pointer ${
                      roundsToWin === r
                        ? 'bg-[#d4af37] border-[#f2cf66] text-[#050506]'
                        : 'bg-[#0b0b0d] border-white/15 text-white hover:border-[#8c6d1f]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Column 2: Map, Toggles & Voice */}
          <div className="space-y-4">
            <div className="rg-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <MapPin className="w-3.5 h-3.5 text-[#d4af37]" />
                {isAr ? 'الخريطة' : 'Arena Map'}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {MAPS_CATALOG.map((mp) => (
                  <button
                    key={mp.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setMapId(mp.id)}
                    className={`h-12 rounded-xl border text-xs font-bold transition cursor-pointer px-3 truncate ${
                      mapId === mp.id
                        ? 'bg-[#1c1c21] border-2 border-[#d4af37] text-[#f2cf66]'
                        : 'bg-[#0b0b0d] border-white/15 text-white hover:border-[#8c6d1f]'
                    }`}
                  >
                    {isAr ? mp.nameAr : mp.nameEn}
                  </button>
                ))}
              </div>
            </div>

            <div className="rg-card rounded-2xl p-4 space-y-2.5">
              <button
                type="button"
                onClick={() => setFillBots((v) => !v)}
                className={`w-full rounded-xl border p-3 flex items-center justify-between gap-2 cursor-pointer transition ${
                  fillBots ? 'bg-[#1c1c21] border-[#d4af37]' : 'bg-[#0b0b0d] border-white/15'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-bold text-white">
                  <Bot className="w-4 h-4 text-[#d4af37]" />
                  {isAr ? 'ملء المقاعد بالبوتات' : 'Fill with Bots'}
                </span>
                <span
                  className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded ${
                    fillBots ? 'bg-[#d4af37] text-[#050506]' : 'bg-black text-[#949494]'
                  }`}
                >
                  {fillBots ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'إيقاف' : 'OFF'}
                </span>
              </button>

              {fillBots && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold text-[#d4af37]">
                    {isAr ? 'مستوى صعوبة البوتات' : 'Bot Difficulty'}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {BOT_DIFFICULTIES.map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setBotDifficulty(lvl.id)}
                        className={`h-9 rounded-xl border text-[11px] font-extrabold transition cursor-pointer ${
                          botDifficulty === lvl.id
                            ? 'bg-[#d4af37] border-[#f2cf66] text-[#050506]'
                            : 'bg-[#0b0b0d] border-white/15 text-white hover:border-[#8c6d1f]'
                        }`}
                      >
                        {isAr ? lvl.ar : lvl.en}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setAllowSpectators((v) => !v)}
                className={`w-full rounded-xl border p-3 flex items-center justify-between gap-2 cursor-pointer transition ${
                  allowSpectators ? 'bg-[#1c1c21] border-[#d4af37]' : 'bg-[#0b0b0d] border-white/15'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-bold text-white">
                  <Eye className="w-4 h-4 text-[#d4af37]" />
                  {isAr ? 'السماح بالمشاهدين' : 'Allow Spectators'}
                </span>
                <span
                  className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded ${
                    allowSpectators ? 'bg-[#d4af37] text-[#050506]' : 'bg-black text-[#949494]'
                  }`}
                >
                  {allowSpectators ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'إيقاف' : 'OFF'}
                </span>
              </button>
            </div>

            <div className="rg-card rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Mic className="w-3.5 h-3.5 text-[#d4af37]" />
                  {isAr ? 'إعداد الصوت داخل الغرفة' : 'Room Voice Preference'}
                </span>
                <select
                  value={voiceMode}
                  onChange={(e) => setVoiceMode(e.target.value as VoiceMode)}
                  className="h-8 rounded-lg bg-[#050506] border border-[#8c6d1f]/50 px-2.5 text-xs font-bold text-white focus:outline-none"
                >
                  <option value="off">{isAr ? 'مغلق' : 'Off'}</option>
                  <option value="listen">{isAr ? 'استماع فقط' : 'Listen'}</option>
                  <option value="talk">{isAr ? 'تحدث' : 'Talk'}</option>
                  <option value="both">{isAr ? 'استماع وتحدث' : 'Both'}</option>
                </select>
              </div>
              <p className="text-[11px] text-[#949494] leading-relaxed">
                {isAr
                  ? 'ملاحظة: بث الصوت الفعلي عبر شبكة LAN بين الهواتف غير مكتمل بعد.'
                  : 'Note: Live LAN voice audio streaming between devices is not yet available.'}
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="md:col-span-2 rounded-xl bg-[#1c1c21] border border-[#d4af37] px-4 py-3 text-xs font-bold text-[#f2cf66]">
              {errorMessage}
            </div>
          )}
        </div>
      </main>

      <footer className="px-4 sm:px-6 py-3 border-t border-[#8c6d1f]/40 bg-[#0b0b0d] flex items-center justify-between gap-3 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="rg-btn-dark h-11 px-5 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-50"
        >
          {isAr ? 'رجوع' : 'Back'}
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="rg-btn-gold h-11 px-7 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isAr ? 'جاري تشغيل السيرفر...' : 'Starting Server...'}</span>
            </>
          ) : (
            <span>{isAr ? 'تأكيد وإنشاء الغرفة' : 'Confirm & Host Room'}</span>
          )}
        </button>
      </footer>
    </form>
  );
}
