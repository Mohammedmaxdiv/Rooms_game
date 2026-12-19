import { Crown } from 'lucide-react';

export function RoomGamesLogo() {
  return (
    <div className="inline-flex flex-col items-center select-none pointer-events-none" dir="ltr">
      <Crown
        className="w-7 h-7 sm:w-9 sm:h-9 text-[#d4af37] fill-[#d4af37] mb-0.5 drop-shadow-[0_4px_14px_rgba(212,175,55,0.45)]"
        aria-hidden="true"
      />
      <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-[0.14em] leading-none text-white">
        ROOM
      </div>
      <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-[0.14em] leading-none text-[#d4af37]">
        GAMES
      </div>
    </div>
  );
}
