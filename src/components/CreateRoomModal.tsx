import { useState } from 'react';
import { Loader2, Lock, MapPin, Server, Users, X } from 'lucide-react';
import { MAPS_CATALOG } from '../data/characters';
import { Translations } from '../data/i18n';
import { GameMode, Language, MapId } from '../types/lobby';

interface CreateRoomModalProps {
  lang: Language;
  t: Translations;
  defaultRoomName: string;
  isSubmitting: boolean;
  errorMessage: string;
  onSubmit: (payload: {
    name: string;
    password: string;
    mode: GameMode;
    mapId: MapId;
  }) => void;
  onClose: () => void;
}

const MODES: { id: GameMode; maxPlayers: number }[] = [
  { id: '1v1', maxPlayers: 2 },
  { id: '2v2', maxPlayers: 4 },
  { id: '3v3', maxPlayers: 6 },
  { id: '4v4', maxPlayers: 8 },
];

export function CreateRoomModal({
  lang,
  t,
  defaultRoomName,
  isSubmitting,
  errorMessage,
  onSubmit,
  onClose,
}: CreateRoomModalProps) {
  const [name, setName] = useState(defaultRoomName);
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<GameMode>('2v2');
  const [mapId, setMapId] = useState<MapId>('tower_room');

  const selectedModeObj = MODES.find((m) => m.id === mode) ?? MODES[1];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    onSubmit({
      name: name.trim() || defaultRoomName,
      password: password.trim(),
      mode,
      mapId,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-[#130d2f]/96 border border-violet-400/50 shadow-[0_24px_64px_rgba(0,0,0,0.7)] overflow-hidden"
        dir={t.dir}
      >
        <div className="flex items-start justify-between gap-2 px-4 py-3.5 border-b border-white/10 bg-gradient-to-r from-violet-900/50 to-indigo-900/40">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-violet-500/25 border border-violet-300/40 flex items-center justify-center">
              <Server className="w-5 h-5 text-violet-200" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-white leading-tight">{t.createModalTitle}</h2>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">{t.createModalSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer disabled:opacity-50"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Room Name */}
          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1.5">{t.roomNameLabel}</label>
            <input
              type="text"
              value={name}
              maxLength={32}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.roomNamePlaceholder}
              disabled={isSubmitting}
              className="w-full h-10 rounded-xl bg-white/10 border border-white/15 px-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-violet-400"
            />
          </div>

          {/* Password (Optional) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Lock className="w-3.5 h-3.5 text-amber-300" />
                {t.roomPasswordLabel}
              </label>
              <span className="text-[10px] font-semibold text-slate-400">{t.roomPasswordOptional}</span>
            </div>
            <input
              type="password"
              value={password}
              maxLength={32}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.roomPasswordPlaceholder}
              disabled={isSubmitting}
              className="w-full h-10 rounded-xl bg-white/10 border border-white/15 px-3 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* Match Mode */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Users className="w-3.5 h-3.5 text-sky-300" />
                {t.modeLabel}
              </span>
              <span className="text-[11px] font-bold text-sky-300">
                {t.maxPlayersLabel}: {selectedModeObj.maxPlayers} {t.playersWord}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setMode(m.id)}
                  className={`h-10 rounded-xl border text-xs font-extrabold transition cursor-pointer ${
                    mode === m.id
                      ? 'bg-gradient-to-b from-violet-500 to-indigo-700 border-amber-300 text-white shadow'
                      : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {m.id}
                </button>
              ))}
            </div>
          </div>

          {/* Map */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200 mb-1.5">
              <MapPin className="w-3.5 h-3.5 text-emerald-300" />
              {t.mapLabel}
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
                      ? 'bg-emerald-600/40 border-emerald-300 text-emerald-100'
                      : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {lang === 'ar' ? mp.nameAr : mp.nameEn}
                </button>
              ))}
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/45 px-3 py-2 text-xs font-semibold text-rose-100">
              {errorMessage}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-50"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 h-11 rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 hover:brightness-110 border border-violet-300/50 text-sm font-extrabold text-white flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(124,58,237,0.45)] cursor-pointer disabled:opacity-70"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t.creatingRoom}</span>
                </>
              ) : (
                <span>{t.createAndHostBtn}</span>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
