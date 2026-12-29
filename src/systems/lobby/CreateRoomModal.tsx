import { useState } from 'react';
import { Bot, Eye, Loader2, Lock, MapPin, Shield, SlidersHorizontal, Users } from 'lucide-react';
import { PageHeader } from './PageHeader';
import { MAPS_CATALOG } from '../../data/characters/characters';
import { BotDifficulty, GameMode, Language, MapId, VoiceMode } from '../../shared/types/lobby';
import {
  DEFAULT_ROOM_SETTINGS,
  RoomCustomSettings,
} from '../../shared/types/roomSettings';
import { RoomSettingsPanel } from './RoomSettingsPanel';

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
    roomSettings?: RoomCustomSettings;
  }) => void;
  onClose: () => void;
}

const MODES: { id: GameMode; maxPlayers: number }[] = [
  { id: '1v1', maxPlayers: 2 },
  { id: '2v2', maxPlayers: 4 },
  { id: '3v3', maxPlayers: 6 },
  { id: '4v4', maxPlayers: 8 },
];

const QUICK_ROUNDS = [3, 5, 10];

function parseLocalizedRounds(raw: string): number | null {
  const normalized = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^0-9]/g, '');
  if (!normalized) return null;
  const parsed = Number.parseInt(normalized, 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(1, Math.min(999, parsed));
}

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
  const [roundsInput, setRoundsInput] = useState('3');
  const [fillBots, setFillBots] = useState(true);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('medium');
  const [allowSpectators, setAllowSpectators] = useState(true);
  const [voiceMode] = useState<VoiceMode>('off');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [roomSettings, setRoomSettings] = useState<RoomCustomSettings>({
    ...DEFAULT_ROOM_SETTINGS,
    roomTheme: 'white',
    extendedMap: 'white_room',
  });

  const selectedModeObj = MODES.find((m) => m.id === mode) ?? MODES[1];
  const resolvedRounds = parseLocalizedRounds(roundsInput) ?? 3;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    onSubmit({
      name: name.trim() || defaultRoomName,
      password: password.trim(),
      mode,
      mapId,
      roundsToWin: resolvedRounds,
      fillBots,
      botDifficulty,
      allowSpectators,
      voiceMode,
      roomSettings: {
        ...roomSettings,
        roomTheme: mapId === 'white_room' ? 'white' : roomSettings.roomTheme,
      },
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="fixed inset-0 z-40 flex flex-col bg-[#070916]"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <PageHeader
        lang={lang}
        title={isAr ? 'إنشاء غرفة جديدة' : 'Create Room'}
        subtitle={
          isAr
            ? 'يتصل بالسيرفر المحلي أو يستضيف على جهازك مباشرة'
            : 'Uses LAN server if available, or auto-hosts immediately'
        }
        onBack={onClose}
      />

      <main className="flex-1 overflow-y-auto px-3 py-2.5 sm:px-5 sm:py-3.5">
        <div className="max-w-4xl mx-auto grid grid-cols-2 gap-3">
          {/* Column 1: Basic Info, Mode & Custom Rounds */}
          <div className="space-y-2.5">
            <div className="rg-card rounded-xl p-2.5 sm:p-3 space-y-2.5">
              <div>
                <label className="block text-[11px] font-bold text-white mb-1">
                  {isAr ? 'اسم الغرفة' : 'Room Name'}
                </label>
                <input
                  type="text"
                  value={name}
                  maxLength={32}
                  onChange={(e) => setName(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full h-9 rounded-lg bg-[#070916] border border-[#3b82f6]/40 px-2.5 text-xs text-white placeholder:text-[#94a3b8] focus:outline-none focus:border-[#fbbf24]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="flex items-center gap-1 text-[11px] font-bold text-white">
                    <Lock className="w-3 h-3 text-[#fbbf24]" />
                    {isAr ? 'كلمة المرور' : 'Password'}
                  </label>
                  <span className="text-[10px] text-[#94a3b8]">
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
                  className="w-full h-9 rounded-lg bg-[#070916] border border-[#3b82f6]/40 px-2.5 text-xs text-white placeholder:text-[#94a3b8] focus:outline-none focus:border-[#fbbf24]"
                />
              </div>
            </div>

            <div className="rg-card rounded-xl p-2 sm:p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-[11px] font-bold text-white">
                  <Users className="w-3 h-3 text-[#3b82f6]" />
                  {isAr ? 'نمط المواجهة' : 'Match Mode'}
                </span>
                <span className="text-[10px] font-bold text-[#fbbf24]">
                  {isAr ? 'الحد الأقصى' : 'Max'}: {selectedModeObj.maxPlayers}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setMode(m.id)}
                    className={`h-8 rounded-lg border text-xs font-extrabold font-mono transition cursor-pointer ${
                      mode === m.id
                        ? 'bg-[#fbbf24] border-[#fde68a] text-[#070916]'
                        : 'bg-[#070916] border-white/15 text-white hover:border-[#3b82f6]'
                    }`}
                  >
                    {m.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="rg-card rounded-xl p-2 sm:p-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[11px] font-bold text-white">
                  <Shield className="w-3 h-3 text-[#fbbf24]" />
                  {isAr ? 'عدد الجولات للفوز (1–999)' : 'Rounds to Win (1–999)'}
                </span>
                <span className="text-[10px] font-mono font-bold text-[#60a5fa]">
                  {resolvedRounds}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  data-testid="input-rounds"
                  aria-label={isAr ? 'عدد الجولات' : 'Rounds to Win'}
                  value={roundsInput}
                  maxLength={3}
                  onChange={(e) => setRoundsInput(e.target.value)}
                  onBlur={() => setRoundsInput(String(resolvedRounds))}
                  disabled={isSubmitting}
                  className="flex-1 h-8 rounded-lg bg-[#070916] border border-[#3b82f6]/50 px-2.5 text-xs font-mono font-bold text-white text-center focus:outline-none focus:border-[#fbbf24]"
                />
                {QUICK_ROUNDS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setRoundsInput(String(preset))}
                    className={`h-8 px-2.5 rounded-lg border text-[11px] font-extrabold font-mono transition cursor-pointer ${
                      resolvedRounds === preset
                        ? 'bg-[#3b82f6] border-[#93c5fd] text-white'
                        : 'bg-[#070916] border-white/15 text-[#cbd5e1] hover:border-[#3b82f6]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Column 2: Map & Toggles */}
          <div className="space-y-2">
            <div className="rg-card rounded-xl p-2 sm:p-2.5 space-y-1.5">
              <div className="flex items-center gap-1 text-[11px] font-bold text-white">
                <MapPin className="w-3 h-3 text-[#fbbf24]" />
                {isAr ? 'الخريطة' : 'Arena Map'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {MAPS_CATALOG.map((mp) => (
                  <button
                    key={mp.id}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setMapId(mp.id);
                      const mappedExt =
                        mp.id === 'white_room'
                          ? 'white_room'
                          : mp.id === 'abandoned_mansion'
                            ? 'abandoned_mansion'
                            : mp.id === 'clock_tower'
                              ? 'clock_tower'
                              : mp.id === 'cs_mill'
                                ? 'cs_mill'
                                : mp.id === 'small_island'
                                  ? 'purgatory'
                                  : mp.id === 'tower_room'
                                    ? 'alpine'
                                    : mp.id === 'jungle_ruins'
                                      ? 'frost_castle'
                                      : 'bermuda';
                      setRoomSettings((prev) => ({
                        ...prev,
                        roomTheme: mp.id === 'white_room' ? 'white' : 'red',
                        extendedMap: mappedExt,
                      }));
                    }}
                    className={`h-9 rounded-lg border text-[11px] font-bold transition cursor-pointer px-2 truncate ${
                      mapId === mp.id
                        ? 'bg-[#1b2450] border-2 border-[#fbbf24] text-[#fbbf24]'
                        : 'bg-[#070916] border-white/15 text-white hover:border-[#3b82f6]'
                    }`}
                  >
                    {isAr ? mp.nameAr : mp.nameEn}
                  </button>
                ))}
              </div>
            </div>

            <div className="rg-card rounded-xl p-2.5 sm:p-3 space-y-2">
              <button
                type="button"
                onClick={() => setFillBots((v) => !v)}
                className={`w-full rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition ${
                  fillBots ? 'bg-[#1b2450] border-[#3b82f6]' : 'bg-[#070916] border-white/15'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                  <Bot className="w-3.5 h-3.5 text-[#fbbf24]" />
                  {isAr ? 'ملء المقاعد بالبوتات' : 'Fill with Bots'}
                </span>
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${
                    fillBots ? 'bg-[#fbbf24] text-[#070916]' : 'bg-[#0b1024] text-[#94a3b8]'
                  }`}
                >
                  {fillBots ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'إيقاف' : 'OFF'}
                </span>
              </button>

              {fillBots && (
                <div className="space-y-1">
                  <div className="text-[10px] font-bold text-[#93c5fd]">
                    {isAr ? 'مستوى صعوبة البوتات' : 'Bot Difficulty'}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {BOT_DIFFICULTIES.map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setBotDifficulty(lvl.id)}
                        className={`h-7 rounded-lg border text-[10px] font-extrabold transition cursor-pointer ${
                          botDifficulty === lvl.id
                            ? 'bg-[#fbbf24] border-[#fde68a] text-[#070916]'
                            : 'bg-[#070916] border-white/15 text-white hover:border-[#3b82f6]'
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
                className={`w-full rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition ${
                  allowSpectators ? 'bg-[#1b2450] border-[#3b82f6]' : 'bg-[#070916] border-white/15'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                  <Eye className="w-3.5 h-3.5 text-[#3b82f6]" />
                  {isAr ? 'السماح بالمشاهدين' : 'Allow Spectators'}
                </span>
                <span
                  className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${
                    allowSpectators ? 'bg-[#3b82f6] text-white' : 'bg-[#0b1024] text-[#94a3b8]'
                  }`}
                >
                  {allowSpectators ? (isAr ? 'مفعّل' : 'ON') : isAr ? 'إيقاف' : 'OFF'}
                </span>
              </button>
            </div>
          </div>

          {errorMessage && (
            <div className="col-span-2 rounded-xl bg-[#1b2450] border border-[#fbbf24] px-3.5 py-2 text-xs font-bold text-[#fbbf24]">
              {errorMessage}
            </div>
          )}
        </div>
      </main>

      <footer className="px-3 sm:px-5 py-2 border-t border-[#3b82f6]/30 bg-[#0b1024] flex items-center justify-between gap-3 shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          data-testid="btn-open-room-settings"
          onClick={() => setAdvancedOpen(true)}
          className="h-10 px-4 rounded-xl bg-[#121938] border border-[#d4af37]/45 hover:border-[#d4af37] text-[#f5d77c] text-xs font-extrabold flex items-center gap-2 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>{isAr ? 'إعدادات الروم المتقدمة' : 'Room Settings'}</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
              roomSettings.roomTheme === 'red'
                ? 'bg-red-600/35 text-red-100'
                : 'bg-sky-500/30 text-sky-100'
            }`}
          >
            {roomSettings.roomTheme === 'red' ? (isAr ? 'أحمر' : 'Red') : isAr ? 'أبيض' : 'White'}
          </span>
        </button>

        <button
          type="submit"
          data-testid="btn-confirm-create-room"
          disabled={isSubmitting}
          className="rg-btn-gold h-10 px-6 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{isAr ? 'جاري تشغيل السيرفر...' : 'Starting Server...'}</span>
            </>
          ) : (
            <span>{isAr ? 'تأكيد وإنشاء الغرفة' : 'Confirm & Host Room'}</span>
          )}
        </button>
      </footer>

      <RoomSettingsPanel
        open={advancedOpen}
        value={roomSettings}
        onChange={setRoomSettings}
        onClose={() => setAdvancedOpen(false)}
      />
    </form>
  );
}
