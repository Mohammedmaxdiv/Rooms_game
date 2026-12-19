import { CHARACTER_MAP } from '../data/characters';
import { CharacterId } from '../types/lobby';

interface OperatorGlyphProps {
  characterId: CharacterId;
  className?: string;
  showFormatBadge?: boolean;
}

const MONO_GOLD_STYLES: Record<
  CharacterId,
  {
    bgTop: string;
    bgBot: string;
    suit: string;
    accent: string;
    skin: string;
    hair: string;
    kind: 'soldier' | 'striker' | 'hvgirl' | 'michelle' | 'xbot' | 'orion' | 'cesium' | 'robot';
  }
> = {
  soldier_alpha: { bgTop: '#1f1c14', bgBot: '#09090b', suit: '#141418', accent: '#d4af37', skin: '#d8d8d8', hair: '#2a2a2f', kind: 'soldier' },
  tactical_striker: { bgTop: '#2a2312', bgBot: '#0b0b0d', suit: '#19191f', accent: '#f2cf66', skin: '#e0e0e0', hair: '#ffffff', kind: 'striker' },
  hvgirl: { bgTop: '#1d1d22', bgBot: '#09090b', suit: '#141418', accent: '#d4af37', skin: '#eaeaea', hair: '#f2cf66', kind: 'hvgirl' },
  michelle: { bgTop: '#24211a', bgBot: '#09090b', suit: '#18181c', accent: '#ffffff', skin: '#e5e5e5', hair: '#d4af37', kind: 'michelle' },
  xbot: { bgTop: '#202026', bgBot: '#070709', suit: '#d4d4d4', accent: '#d4af37', skin: '#a3a3a3', hair: '#ffffff', kind: 'xbot' },
  avatar_orion: { bgTop: '#2d2410', bgBot: '#09090b', suit: '#16161a', accent: '#f2cf66', skin: '#dedede', hair: '#ffffff', kind: 'orion' },
  cesium_man: { bgTop: '#1a1a1f', bgBot: '#08080a', suit: '#26262c', accent: '#d4af37', skin: '#e0e0e0', hair: '#1e1e24', kind: 'cesium' },
  robot_expressive: { bgTop: '#2b220e', bgBot: '#0a0a0c', suit: '#d4af37', accent: '#ffffff', skin: '#f2cf66', hair: '#f2cf66', kind: 'robot' },
};

export function OperatorGlyph({
  characterId,
  className = 'w-full h-full',
  showFormatBadge = false,
}: OperatorGlyphProps) {
  const s = MONO_GOLD_STYLES[characterId] ?? MONO_GOLD_STYLES.soldier_alpha;
  const def = CHARACTER_MAP[characterId];
  const gradId = `rg-og-${characterId}`;

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <svg viewBox="0 0 80 80" className="w-full h-full block" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={s.bgTop} />
            <stop offset="100%" stopColor={s.bgBot} />
          </linearGradient>
        </defs>

        <rect width="80" height="80" fill={`url(#${gradId})`} />
        <circle cx="40" cy="30" r="24" fill={s.accent} opacity="0.14" />

        <path d="M12 80 C16 58, 28 53, 40 53 C52 53, 64 58, 68 80 Z" fill={s.suit} />
        <path d="M27 56 L40 67 L53 56" stroke={s.accent} strokeWidth="2.6" fill="none" strokeLinecap="round" />

        <rect x="34" y="45" width="12" height="11" rx="3" fill={s.skin} />

        {s.kind === 'robot' ? (
          <>
            <rect x="21" y="18" width="38" height="30" rx="8" fill={s.suit} stroke="#ffffff" strokeWidth="1.4" />
            <rect x="26" y="25" width="28" height="12" rx="4" fill="#09090b" />
            <circle cx="33" cy="31" r="3" fill="#ffffff" />
            <circle cx="47" cy="31" r="3" fill="#f2cf66" />
            <line x1="40" y1="18" x2="40" y2="10" stroke="#f2cf66" strokeWidth="2.5" />
            <circle cx="40" cy="9" r="3.5" fill="#d4af37" />
          </>
        ) : s.kind === 'soldier' || s.kind === 'striker' ? (
          <>
            <path d="M22 33 C22 15, 58 15, 58 33 L56 44 C52 50, 28 50, 24 44 Z" fill="#141418" stroke={s.accent} strokeWidth="1.5" />
            <path d="M25 28 C33 24, 47 24, 55 28 L53 38 C46 41, 34 41, 27 38 Z" fill={s.accent} opacity="0.92" />
            <path d="M29 30 L42 29" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          </>
        ) : s.kind === 'xbot' || s.kind === 'orion' ? (
          <>
            <ellipse cx="40" cy="32" rx="15" ry="17" fill={s.skin} stroke={s.accent} strokeWidth="1.5" />
            <path d="M28 30 L52 30" stroke="#09090b" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M30 30 L50 30" stroke={s.accent} strokeWidth="1.8" strokeLinecap="round" />
            {s.kind === 'orion' && (
              <path d="M26 23 L40 12 L54 23" stroke={s.accent} strokeWidth="2" fill="none" opacity="0.88" />
            )}
          </>
        ) : (
          <>
            <ellipse cx="40" cy="33" rx="14" ry="16" fill={s.skin} />
            <path
              d={
                s.kind === 'hvgirl'
                  ? 'M23 36 C21 15, 59 15, 57 36 L60 51 L51 44 L51 28 C44 21, 36 21, 29 28 L29 44 L20 51 Z'
                  : s.kind === 'michelle'
                    ? 'M23 34 C22 14, 58 14, 57 34 L59 54 L49 46 L50 28 C42 22, 34 22, 30 28 L31 46 L21 54 Z'
                    : 'M24 30 C24 15, 56 15, 56 30 L52 24 C45 20, 35 20, 28 24 Z'
              }
              fill={s.hair}
            />
            <circle cx="34.5" cy="34" r="2.1" fill="#09090b" />
            <circle cx="45.5" cy="34" r="2.1" fill="#09090b" />
          </>
        )}
      </svg>

      {showFormatBadge && def && (
        <span
          className="absolute top-1 end-1 rounded px-1 py-0.5 text-[8px] font-extrabold tracking-wide leading-none border"
          style={
            def.format === 'VRM'
              ? { backgroundColor: '#d4af37', color: '#050506', borderColor: '#f2cf66' }
              : { backgroundColor: 'rgba(11,11,13,0.92)', color: '#d4af37', borderColor: 'rgba(212,175,55,0.6)' }
          }
        >
          {def.format}
        </span>
      )}
    </div>
  );
}
