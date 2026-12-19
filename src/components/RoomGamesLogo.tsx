import { Crown } from 'lucide-react';

export function RoomGamesLogo() {
  return (
    <div className="inline-flex flex-col items-center select-none pointer-events-none" dir="ltr">
      <div className="flex items-center justify-center mb-0.5 drop-shadow-[0_4px_12px_rgba(251,191,36,0.5)]">
        <Crown className="w-7 h-7 sm:w-9 sm:h-9 text-amber-400 fill-amber-400/90" aria-hidden="true" />
      </div>
      <div className="font-display text-2xl sm:text-3xl font-extrabold italic tracking-wider leading-none text-white drop-shadow-[0_3px_14px_rgba(124,58,237,0.75)]">
        ROOM
      </div>
      <div className="font-display text-2xl sm:text-3xl font-extrabold italic tracking-wider leading-none bg-gradient-to-b from-amber-200 via-amber-400 to-orange-500 bg-clip-text text-transparent drop-shadow-[0_3px_12px_rgba(245,158,11,0.55)]">
        GAMES
      </div>
    </div>
  );
}
