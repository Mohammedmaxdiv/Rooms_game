import { CHARACTER_MAP } from '../data/characters';
import { CharacterId } from '../types/lobby';

interface OperatorGlyphProps {
  characterId: CharacterId;
  className?: string;
  showFormatBadge?: boolean;
}

const AVATAR_STYLES: Record<
  CharacterId,
  {
    bgFrom: string;
    bgTo: string;
    hair: string;
    suit: string;
    accent: string;
    skin: string;
    kind: 'soldier' | 'striker' | 'hvgirl' | 'michelle' | 'xbot' | 'orion' | 'cesium' | 'robot';
  }
> = {
  soldier_alpha: {
    bgFrom: '#450a0a',
    bgTo: '#1e1b4b',
    hair: '#1f2937',
    suit: '#1f2937',
    accent: '#ef4444',
    skin: '#e0b89d',
    kind: 'soldier',
  },
  tactical_striker: {
    bgFrom: '#3b0764',
    bgTo: '#0f172a',
    hair: '#e2e8f0',
    suit: '#1e1b4b',
    accent: '#a855f7',
    skin: '#d9b195',
    kind: 'striker',
  },
  hvgirl: {
    bgFrom: '#0c4a6e',
    bgTo: '#1e1b4b',
    hair: '#2563eb',
    suit: '#1e293b',
    accent: '#38bdf8',
    skin: '#f2ccb2',
    kind: 'hvgirl',
  },
  michelle: {
    bgFrom: '#831843',
    bgTo: '#1e1b4b',
    hair: '#451a03',
    suit: '#312e81',
    accent: '#f472b6',
    skin: '#ecc1a1',
    kind: 'michelle',
  },
  xbot: {
    bgFrom: '#164e63',
    bgTo: '#090d22',
    hair: '#94a3b8',
    suit: '#cbd5e1',
    accent: '#22d3ee',
    skin: '#64748b',
    kind: 'xbot',
  },
  avatar_orion: {
    bgFrom: '#713f12',
    bgTo: '#1e1b4b',
    hair: '#f8fafc',
    suit: '#1e293b',
    accent: '#fbbf24',
    skin: '#cbd5e1',
    kind: 'orion',
  },
  cesium_man: {
    bgFrom: '#064e3b',
    bgTo: '#0f172a',
    hair: '#1e293b',
    suit: '#065f46',
    accent: '#34d399',
    skin: '#e2bda2',
    kind: 'cesium',
  },
  robot_expressive: {
    bgFrom: '#78350f',
    bgTo: '#1e1b4b',
    hair: '#f59e0b',
    suit: '#d97706',
    accent: '#fde047',
    skin: '#facc15',
    kind: 'robot',
  },
};

export function OperatorGlyph({
  characterId,
  className = 'w-full h-full',
  showFormatBadge = false,
}: OperatorGlyphProps) {
  const s = AVATAR_STYLES[characterId] ?? AVATAR_STYLES.soldier_alpha;
  const def = CHARACTER_MAP[characterId];
  const gradId = `og-${characterId}`;

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <svg viewBox="0 0 80 80" className="w-full h-full block" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={s.bgFrom} />
            <stop offset="100%" stopColor={s.bgTo} />
          </linearGradient>
        </defs>

        <rect width="80" height="80" fill={`url(#${gradId})`} />
        <circle cx="40" cy="30" r="24" fill={s.accent} opacity="0.2" />

        {/* Shoulders / Bust */}
        <path d="M12 80 C16 58, 28 53, 40 53 C52 53, 64 58, 68 80 Z" fill={s.suit} />
        <path d="M27 56 L40 67 L53 56" stroke={s.accent} strokeWidth="2.8" fill="none" strokeLinecap="round" />

        {/* Neck */}
        <rect x="34" y="45" width="12" height="11" rx="3" fill={s.skin} />

        {/* Head silhouette by character model */}
        {s.kind === 'robot' ? (
          <>
            <rect x="21" y="18" width="38" height="30" rx="8" fill={s.suit} stroke="#fde68a" strokeWidth="1.5" />
            <rect x="26" y="25" width="28" height="12" rx="4" fill="#0f172a" />
            <circle cx="33" cy="31" r="3" fill="#38bdf8" />
            <circle cx="47" cy="31" r="3" fill="#38bdf8" />
            <line x1="40" y1="18" x2="40" y2="10" stroke={s.accent} strokeWidth="2.5" />
            <circle cx="40" cy="9" r="3.5" fill={s.accent} />
          </>
        ) : s.kind === 'soldier' || s.kind === 'striker' ? (
          <>
            <path d="M22 33 C22 15, 58 15, 58 33 L56 44 C52 50, 28 50, 24 44 Z" fill="#1e293b" stroke={s.accent} strokeWidth="1.5" />
            <path d="M25 28 C33 24, 47 24, 55 28 L53 38 C46 41, 34 41, 27 38 Z" fill={s.accent} opacity="0.92" />
            <path d="M29 30 L42 29" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
          </>
        ) : s.kind === 'xbot' || s.kind === 'orion' ? (
          <>
            <ellipse cx="40" cy="32" rx="15" ry="17" fill={s.skin} stroke={s.accent} strokeWidth="1.5" />
            <path d="M28 30 L52 30" stroke={s.accent} strokeWidth="3.5" strokeLinecap="round" />
            <path d="M33 40 Q40 44 47 40" stroke={s.suit} strokeWidth="1.6" fill="none" opacity="0.7" />
            {s.kind === 'orion' && (
              <path d="M26 23 L40 12 L54 23" stroke={s.accent} strokeWidth="2" fill="none" opacity="0.85" />
            )}
          </>
        ) : (
          <>
            {/* Humanoid stylized bust for Nova / Michelle / Recon */}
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
            <circle cx="34.5" cy="34" r="2.1" fill="#0f172a" />
            <circle cx="45.5" cy="34" r="2.1" fill="#0f172a" />
            <path d="M35.5 41.5 Q40 44.5 44.5 41.5" stroke="#9a3412" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </>
        )}
      </svg>

      {showFormatBadge && def && (
        <span
          className="absolute top-1 end-1 rounded px-1 py-0.5 text-[8px] font-extrabold tracking-wide leading-none text-white border border-white/20"
          style={{
            backgroundColor: def.format === 'VRM' ? 'rgba(217, 119, 6, 0.92)' : 'rgba(76, 29, 149, 0.88)',
          }}
        >
          {def.format}
        </span>
      )}
    </div>
  );
}
