import { useEffect, useState } from 'react';
import { getCachedWeaponThumbnail, subscribeWeaponThumbnail } from '../weapons/weaponThumbnailRenderer';
import { WeaponDef } from '../weapons/weaponCatalog';
import { WeaponGlyph } from '../weapons/WeaponGlyph';

/**
 * Real rendered 3D weapon card thumbnail with automatic SVG fallback while warming up.
 */
export function WeaponThumb3D({
  weaponId,
  className = 'w-full h-full',
}: {
  weaponId: WeaponDef['id'];
  className?: string;
}) {
  const [url, setUrl] = useState<string | null>(() => getCachedWeaponThumbnail(weaponId));

  useEffect(() => {
    setUrl(getCachedWeaponThumbnail(weaponId));
    return subscribeWeaponThumbnail(weaponId, (next) => setUrl(next));
  }, [weaponId]);

  if (url) {
    return (
      <img
        src={url}
        alt={weaponId}
        className={`${className} object-cover block select-none`}
        draggable={false}
      />
    );
  }

  return (
    <div className={`${className} flex items-center justify-center px-2 bg-[#0b1024]`}>
      <WeaponGlyph weaponId={weaponId} className="w-full h-8 text-white/90" />
    </div>
  );
}

/**
 * Distinct layered SVG artwork per Vault item, Outfit, and Hair Style.
 */
export function VaultItemArtwork({
  id,
  accentHex,
  className = 'w-11 h-11',
}: {
  id: string;
  accentHex: string;
  className?: string;
}) {
  switch (id) {
    // BACKPACKS
    case 'pack_scout':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect x="17" y="14" width="30" height="38" rx="7" fill="#1e293b" stroke={accentHex} strokeWidth="2.5" />
          <path d="M22 14v-3a10 10 0 0 1 20 0v3" fill="none" stroke="#94a3b8" strokeWidth="3" />
          <rect x="20" y="21" width="24" height="12" rx="3" fill="#334155" stroke="#94a3b8" strokeWidth="1.5" />
          <rect x="21" y="36" width="22" height="11" rx="3" fill="#0f172a" stroke={accentHex} strokeWidth="1.5" />
          <rect x="28" y="25" width="8" height="4" rx="1" fill="#fbbf24" />
        </svg>
      );
    case 'pack_cobalt':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M16 20L6 14l4 18 6 4zM48 20l10-6-4 18-6 4z" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="1.6" />
          <path d="M20 12h24l4 10v24l-8 8H24l-8-8V22z" fill="#0f172a" stroke={accentHex} strokeWidth="2.4" />
          <polygon points="32,19 41,30 32,44 23,30" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.5" />
          <circle cx="32" cy="30" r="3.5" fill="#e0f2fe" />
        </svg>
      );
    case 'pack_dragon':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M18 22L4 10l5 16-4 8 13-2zM46 22L60 10l-5 16 4 8-13-2z" fill="#6b21a8" stroke="#e879f9" strokeWidth="1.6" />
          <path d="M20 14l12-5 12 5 3 16-5 21H22l-5-21z" fill="#1e1b4b" stroke={accentHex} strokeWidth="2.4" />
          <path d="M26 24l6 4 6-4-2 16-4 4-4-4z" fill="#a855f7" stroke="#f0abfc" strokeWidth="1.4" />
          <circle cx="32" cy="29" r="2.8" fill="#fbbf24" />
        </svg>
      );
    case 'pack_phantom':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M17 16L7 12l3 14 7 6zM47 16l10-4-3 14-7 6z" fill="#b45309" stroke="#fde047" strokeWidth="1.5" />
          <path d="M19 13h26l4 13-5 25H20l-5-25z" fill="#1c1917" stroke="#fbbf24" strokeWidth="2.5" />
          <polygon points="32,16 42,27 32,45 22,27" fill="#d97706" stroke="#fef08a" strokeWidth="1.5" />
          <circle cx="32" cy="28" r="4" fill="#fef08a" />
        </svg>
      );

    // MELEE WEAPONS
    case 'melee_baton':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g transform="rotate(-38 32 32)">
            <rect x="29" y="6" width="6" height="33" rx="2.5" fill="#475569" stroke="#cbd5e1" strokeWidth="1.5" />
            <rect x="28" y="39" width="8" height="17" rx="2" fill="#0f172a" stroke={accentHex} strokeWidth="2" />
            <rect x="27" y="10" width="10" height="5" rx="1" fill="#38bdf8" />
            <path d="M23 11l-4 3 3 3M41 11l4 3-3 3" fill="none" stroke="#60a5fa" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        </svg>
      );
    case 'melee_katana':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g transform="rotate(-38 32 32)">
            <path d="M30 4c3 8 3.5 22 3 34h-5c.2-12 0-25 2-34z" fill="url(#katanaGrad)" stroke="#f0abfc" strokeWidth="1.2" />
            <defs>
              <linearGradient id="katanaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#60a5fa" />
                <stop offset="55%" stopColor="#c084fc" />
                <stop offset="100%" stopColor="#f43f5e" />
              </linearGradient>
            </defs>
            <rect x="23" y="38" width="15" height="3.5" rx="1.5" fill="#fbbf24" />
            <rect x="28.5" y="41.5" width="4.5" height="16" rx="1.2" fill="#1e1b4b" stroke="#fbbf24" strokeWidth="1.2" />
          </g>
        </svg>
      );
    case 'melee_knife':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g transform="rotate(-40 32 32)">
            <path d="M29 5l5 10v21h-6V15z" fill="#e2e8f0" stroke="#38bdf8" strokeWidth="1.4" />
            <path d="M32 6l2 9v21h-2z" fill="#94a3b8" />
            <rect x="24" y="36" width="16" height="3.5" rx="1.2" fill="#f59e0b" />
            <rect x="28.5" y="39.5" width="7" height="17" rx="2" fill="#0f172a" stroke="#64748b" strokeWidth="1.4" />
            <line x1="29.5" y1="44" x2="34.5" y2="44" stroke="#475569" strokeWidth="1.2" />
            <line x1="29.5" y1="48" x2="34.5" y2="48" stroke="#475569" strokeWidth="1.2" />
            <line x1="29.5" y1="52" x2="34.5" y2="52" stroke="#475569" strokeWidth="1.2" />
          </g>
        </svg>
      );
    case 'melee_scythe':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect x="29" y="13" width="4.5" height="45" rx="2" transform="rotate(-22 32 35)" fill="#18181b" stroke="#f59e0b" strokeWidth="1.5" />
          <path d="M20 14C34 4 52 10 56 26c-8-7-19-8-32-2z" fill="#0f172a" stroke="#fbbf24" strokeWidth="2" />
          <path d="M26 12C37 6 49 11 54 24c-7-5-16-6-26-2z" fill="#38bdf8" opacity="0.85" />
          <circle cx="23" cy="17" r="4" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.2" />
        </svg>
      );
    case 'melee_pan':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g transform="rotate(-30 32 32)">
            <circle cx="32" cy="24" r="15" fill="#1c1917" stroke="#f59e0b" strokeWidth="2.8" />
            <circle cx="32" cy="24" r="10.5" fill="#292524" stroke="#d97706" strokeWidth="1" />
            <polygon points="32,16 37,24 32,32 27,24" fill="#fbbf24" />
            <rect x="29.5" y="38.5" width="5" height="18" rx="2.2" fill="#0f172a" stroke="#f59e0b" strokeWidth="1.6" />
          </g>
        </svg>
      );

    // SURFBOARDS
    case 'board_indigo':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g transform="rotate(-32 32 32)">
            <path d="M32 6C39 16 40 38 36 55h-8C24 38 25 16 32 6z" fill="#1e293b" stroke="#94a3b8" strokeWidth="2.2" />
            <path d="M32 14l4 14-4 18-4-18z" fill="#64748b" />
          </g>
        </svg>
      );
    case 'board_cyber':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g transform="rotate(-32 32 32)">
            <path d="M32 5l9 14-2 32-7 7-7-7-2-32z" fill="#0f172a" stroke="#3b82f6" strokeWidth="2.2" />
            <path d="M32 11l4 12v25l-4 4-4-4V23z" fill="#1d4ed8" />
            <line x1="25" y1="28" x2="39" y2="28" stroke="#93c5fd" strokeWidth="2" />
            <line x1="26" y1="38" x2="38" y2="38" stroke="#93c5fd" strokeWidth="2" />
          </g>
        </svg>
      );
    case 'board_flame':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g transform="rotate(-32 32 32)">
            <path d="M32 5c8 12 9 34 6 52l-6-5-6 5c-3-18-2-40 6-52z" fill="#3b0764" stroke="#a855f7" strokeWidth="2.2" />
            <path d="M32 14c4 10 4 24 2 35l-2-3-2 3c-2-11-2-25 2-35z" fill="#e879f9" />
          </g>
        </svg>
      );
    case 'board_wing':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <g transform="rotate(-28 32 32)">
            <path d="M25 22L10 14l5 16 9 4zM39 22l15-8-5 16-9 4z" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.4" />
            <path d="M32 6l7 15-3 35h-8l-3-35z" fill="#1c1917" stroke="#fbbf24" strokeWidth="2.2" />
            <polygon points="32,14 36,27 32,46 28,27" fill="#fbbf24" />
          </g>
        </svg>
      );

    // EMOTES
    case 'emote_salute':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="14" r="6" fill={accentHex} stroke="#e2e8f0" strokeWidth="1.6" />
          <path d="M22 25h20l2 14h-6v16h-5V41h-2v14h-5V39h-6z" fill="#cbd5e1" />
          <path d="M39 26l6-8-5-3" fill="none" stroke="#fbbf24" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'emote_victory':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="15" r="5.8" fill="#60a5fa" stroke="#ffffff" strokeWidth="1.5" />
          <path d="M13 13l11 12h16l11-12" fill="none" stroke="#60a5fa" strokeWidth="4.2" strokeLinecap="round" />
          <path d="M25 25h14l-1 15 6 15h-6l-6-11-6 11h-6l6-15z" fill="#e2e8f0" />
        </svg>
      );
    case 'emote_taunt':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="30" cy="16" r="5.5" fill="#c084fc" stroke="#ffffff" strokeWidth="1.5" />
          <path d="M23 25l14-2 3 15-5 17h-5l1-15-6 15h-5l5-17z" fill="#f3e8ff" />
          <path d="M37 24l11-2 4-5" fill="none" stroke="#e879f9" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="52" cy="16" r="2.6" fill="#fbbf24" />
        </svg>
      );
    case 'emote_throne':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M16 14h32l-3 36H19z" fill="#292524" stroke="#fbbf24" strokeWidth="2.2" />
          <path d="M22 8l5 5 5-6 5 6 5-5v6H22z" fill="#fbbf24" />
          <circle cx="32" cy="24" r="5" fill="#fef08a" />
          <path d="M24 31h16l3 14h-6l-2 9h-6l-2-9h-6z" fill="#f59e0b" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <polygon points="32,8 54,24 46,52 18,52 10,24" fill="#1e293b" stroke={accentHex} strokeWidth="2.5" />
          <circle cx="32" cy="32" r="8" fill={accentHex} />
        </svg>
      );
  }
}

export function OutfitArtwork({
  tintHex,
  className = 'w-12 h-12',
}: {
  tintHex: string;
  className?: string;
}) {
  const isLight =
    tintHex.toLowerCase() === '#ffffff' ||
    tintHex.toLowerCase() === '#f4f4f5' ||
    tintHex.toLowerCase() === '#d4af37';
  const trim = isLight ? '#0f172a' : '#fbbf24';
  const seam = isLight ? '#475569' : 'rgba(255,255,255,0.45)';

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {/* Shoulders + Hooded Jacket */}
      <path
        d="M21 12l5 4h12l5-4 13 8-5 15-6-2v21H19V33l-6 2-5-15z"
        fill={tintHex}
        stroke={trim}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Tactical Armor Chest Rig */}
      <path d="M23 23h18v15H23z" fill={isLight ? 'rgba(15,23,42,0.12)' : 'rgba(7,9,22,0.34)'} stroke={seam} strokeWidth="1.4" />
      <line x1="32" y1="16" x2="32" y2="54" stroke={trim} strokeWidth="1.8" />
      <rect x="25" y="27" width="5" height="6" rx="1" fill={trim} opacity="0.7" />
      <rect x="34" y="27" width="5" height="6" rx="1" fill={trim} opacity="0.7" />
      {/* Tactical Belt */}
      <rect x="19" y="45" width="26" height="4" fill={trim} />
      <rect x="29" y="44.5" width="6" height="5" rx="0.8" fill="#fbbf24" />
    </svg>
  );
}

export function HeadgearArtwork({
  kind,
  colorHex,
  visorHex,
  className = 'w-12 h-12',
}: {
  kind?: string;
  colorHex: string;
  visorHex: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {/* Head Silhouette */}
      <ellipse cx="32" cy="36" rx="11" ry="13" fill="#d6b49c" stroke="#94a3b8" strokeWidth="1" />
      <path d="M24 47h16l4 9H20z" fill="#1e293b" stroke="#334155" strokeWidth="1.2" />

      {kind === 'cap' && (
        <>
          <path d="M18 30c0-9 6-14 14-14s14 5 14 14z" fill={colorHex} stroke="#fbbf24" strokeWidth="1.5" />
          <path d="M18 29h29l7 4-25 1-11-3z" fill={colorHex} stroke="#0f172a" strokeWidth="1.2" />
          <rect x="28" y="21" width="8" height="4" rx="1" fill="#fbbf24" />
        </>
      )}

      {kind === 'helmet' && (
        <>
          <path d="M16 34c0-11 7-19 16-19s16 8 16 19l-4 4H20z" fill={colorHex} stroke="#60a5fa" strokeWidth="1.8" />
          <rect x="22" y="28" width="20" height="5" rx="2" fill={visorHex} stroke="#070916" strokeWidth="1.2" />
        </>
      )}

      {kind === 'beret' && (
        <>
          <path d="M16 27c2-9 12-13 21-12 9 1 13 6 10 13l-15 2z" fill={colorHex} stroke="#fbbf24" strokeWidth="1.5" />
          <rect x="20" y="27" width="24" height="3.2" rx="1" fill="#0f172a" />
          <circle cx="38" cy="21" r="2.2" fill="#fbbf24" />
        </>
      )}

      {kind === 'aviator' && (
        <>
          <rect x="19" y="29" width="11" height="7.5" rx="3" fill={visorHex} stroke="#fbbf24" strokeWidth="1.6" />
          <rect x="34" y="29" width="11" height="7.5" rx="3" fill={visorHex} stroke="#fbbf24" strokeWidth="1.6" />
          <line x1="30" y1="31.5" x2="34" y2="31.5" stroke="#fbbf24" strokeWidth="2" />
        </>
      )}

      {kind === 'goggles' && (
        <>
          <rect x="17" y="29.5" width="30" height="4.5" rx="1.5" fill={colorHex} />
          <rect x="20" y="27.5" width="10.5" height="8" rx="2" fill={visorHex} stroke="#94a3b8" strokeWidth="1.5" />
          <rect x="33.5" y="27.5" width="10.5" height="8" rx="2" fill={visorHex} stroke="#94a3b8" strokeWidth="1.5" />
        </>
      )}

      {(!kind || kind === 'none') && (
        <circle cx="32" cy="36" r="14" fill="none" stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 3" />
      )}
    </svg>
  );
}

export function HairArtwork({
  hairHex,
  visorHex,
  kind,
  className = 'w-12 h-12',
}: {
  hairHex: string;
  visorHex: string;
  kind?: string;
  className?: string;
}) {
  return <HeadgearArtwork kind={kind} colorHex={hairHex} visorHex={visorHex} className={className} />;
}
