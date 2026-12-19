import { useState } from 'react';
import { Bot, Eye, Loader2, Lock, MapPin, Mic, Server, Shield, Users, X } from 'lucide-react';
import { MAPS_CATALOG } from '../data/characters';
import { GameMode, Language, MapId, VoiceMode } from '../types/lobby';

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
      allowSpectators,
      voiceMode,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
      <form
        onSubmit={handleSubmit}
        className="rg-panel w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl overflow-hidden"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="flex items-start justify-between gap-2 px-4 py-3.5 border-b border-[#8c6d1f]/40 bg-[#0b0b0d]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#141418] border border-[#d4af37]/60 flex items-center justify-center">
              <Server className="w-5 h-5 text-[#d4af37]" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-white leading-tight">
                {isAr ? 'إنشاء غرفة محلية جديدة' : 'Create Local Room'}
              </h2>
              <p className="text-[11px] text-[#949494] mt-0.5">
                {isAr
                  ? 'يبدأ سيرفر الغرفة عند التأكيد فقط'
                  : 'Room server starts only after you confirm'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rg-btn-dark w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer disabled:opacity-50"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Room Name */}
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
              className="w-full h-10 rounded-xl bg-[#141418] border border-[#8c6d1f]/50 px-3 text-sm text-white placeholder:text-[#949494] focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          {/* Password (Optional) */}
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
              className="w-full h-10 rounded-xl bg-[#141418] border border-[#8c6d1f]/50 px-3 text-sm text-white placeholder:text-[#949494] focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          {/* Match Mode */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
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
                  className={`h-10 rounded-xl border text-xs font-extrabold font-mono transition cursor-pointer ${
                    mode === m.id
                      ? 'bg-[#d4af37] border-[#f2cf66] text-[#050506]'
                      : 'bg-[#141418] border-white/15 text-white hover:border-[#8c6d1f]'
                  }`}
                >
                  {m.id}
                </button>
              ))}
            </div>
          </div>

          {/* Map */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-white mb-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#d4af37]" />
              {isAr ? 'الخريطة' : 'Arena Map'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MAPS_CATALOG.map((mp) => (
                <button
                  key={mp.id}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setMapId(mp.id)}
                  className={`h-10 rounded-xl border text-xs font-bold transition cursor-pointer px-2 truncate ${
                    mapId === mp.id
                      ? 'bg-[#1c1c21] border-[#d4af37] text-[#f2cf66]'
                      : 'bg-[#141418] border-white/15 text-white hover:border-[#8c6d1f]'
                  }`}
                >
                  {isAr ? mp.nameAr : mp.nameEn}
                </button>
              ))}
            </div>
          </div>

          {/* Rounds To Win */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-white mb-1.5">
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
                  className={`h-9 rounded-xl border text-xs font-extrabold font-mono transition cursor-pointer ${
                    roundsToWin === r
                      ? 'bg-[#d4af37] border-[#f2cf66] text-[#050506]'
                      : 'bg-[#141418] border-white/15 text-white hover:border-[#8c6d1f]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles: Bots & Spectators */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setFillBots((v) => !v)}
              className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 cursor-pointer transition ${
                fillBots
                  ? 'bg-[#1c1c21] border-[#d4af37]'
                  : 'bg-[#141418] border-white/15'
              }`}
            >
              <span className="flex items-center gap-2 text-xs font-bold text-white">
                <Bot className="w-4 h-4 text-[#d4af37]" />
                {isAr ? 'ملء بالبوتات' : 'Fill with Bots'}
              </span>
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${
                  fillBots ? 'bg-[#d4af37] text-[#050506]' : 'bg-black text-[#949494]'
                }`}
              >
                {fillBots ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'إيقاف' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAllowSpectators((v) => !v)}
              className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 cursor-pointer transition ${
                allowSpectators
                  ? 'bg-[#1c1c21] border-[#d4af37]'
                  : 'bg-[#141418] border-white/15'
              }`}
            >
              <span className="flex items-center gap-2 text-xs font-bold text-white">
                <Eye className="w-4 h-4 text-[#d4af37]" />
                {isAr ? 'السماح بالمشاهدين' : 'Spectators'}
              </span>
              <span
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${
                  allowSpectators ? 'bg-[#d4af37] text-[#050506]' : 'bg-black text-[#949494]'
                }`}
              >
                {allowSpectators ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'إيقاف' : 'OFF'}
              </span>
            </button>
          </div>

          {/* Voice Mode Preference (honest offline note) */}
          <div className="rg-card rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Mic className="w-3.5 h-3.5 text-[#d4af37]" />
                {isAr ? 'إعداد الصوت داخل الغرفة' : 'Room Voice Preference'}
              </span>
              <select
                value={voiceMode}
                onChange={(e) => setVoiceMode(e.target.value as VoiceMode)}
                className="h-7 rounded-lg bg-[#050506] border border-[#8c6d1f]/50 px-2 text-[11px] font-bold text-white focus:outline-none"
              >
                <option value="off">{isAr ? 'مغلق' : 'Off'}</option>
                <option value="listen">{isAr ? 'استماع فقط' : 'Listen'}</option>
                <option value="talk">{isAr ? 'تحدث' : 'Talk'}</option>
                <option value="both">{isAr ? 'استماع وتحدث' : 'Both'}</option>
              </select>
            </div>
            <p className="text-[10px] text-[#949494] leading-relaxed">
              {isAr
                ? 'ملاحظة: نقل الصوت الفعلي عبر شبكة LAN (WebRTC/PCM) قيد الإعداد ولم يُختبر بعد على الهواتف المتعددة.'
                : 'Note: Live LAN voice audio transport (WebRTC/PCM) is not yet implemented for multi-device testing.'}
            </p>
          </div>

          {errorMessage && (
            <div className="rounded-xl bg-[#1c1c21] border border-[#d4af37] px-3 py-2 text-xs font-bold text-[#f2cf66]">
              {errorMessage}
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-[#8c6d1f]/30 bg-[#0b0b0d] flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rg-btn-dark h-11 px-4 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rg-btn-gold flex-1 h-11 rounded-xl text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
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
        </div>
      </form>
    </div>
  );
}
