import { WeaponDef } from './weaponCatalog';

/** Crisp white weapon silhouette icons matching the reference weapon selector panel */
export function WeaponGlyph({
  weaponId,
  className = 'w-14 h-6',
}: {
  weaponId: WeaponDef['id'];
  className?: string;
}) {
  switch (weaponId) {
    case 'awm':
    case 'm24':
    case 'sniper':
    case 'awm_obsidian_crown':
      return (
        <svg viewBox="0 0 88 28" fill="currentColor" className={className} aria-hidden="true">
          {/* Scope on top */}
          <rect x="28" y="3.5" width="22" height="4.8" rx="1" />
          <rect x="33" y="8" width="2.5" height="3.5" />
          <rect x="44" y="8" width="2.5" height="3.5" />
          {/* Long barrel & bolt body */}
          <path d="M4 13.5h15l3-2h34l2.5 2H82v2.4H58v2.6h-9l-2 2.2h-4.5l2-4.2h-7l-3.5 8h-4.5l2.5-8h-5.5L19 20.5H5v-3h2v-4z" />
          {(weaponId === 'awm' || weaponId === 'awm_obsidian_crown') && (
            <path d="M59 15.5l2 9M63 15.5l1.5 9" stroke="currentColor" strokeWidth="1.6" />
          )}
          <rect x="81" y="12.5" width="4" height="4.2" rx="0.5" />
        </svg>
      );
    case 'shotgun':
    case 'shotgun_inferno_damascus':
      return (
        <svg viewBox="0 0 84 28" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 14l14-2.5h42v2.8H40v1.4h14v2.6H35l-2 2h-6l-2.5-2.6H19L8 23.5H4.5L7 17z" />
          <rect x="59" y="11.5" width="19" height="2.6" rx="0.5" />
          <rect x="44" y="15.8" width="11" height="2.8" rx="0.6" />
        </svg>
      );
    case 'pistol':
    case 'm1911':
    case 'deagle_imperial_gold':
      return (
        <svg viewBox="0 0 48 34" fill="currentColor" className={className} aria-hidden="true">
          <path d="M6 7h32c1.2 0 2 .8 2 2v4.8c0 .8-.6 1.4-1.4 1.4H24l-.5 2.5H19l-2.5 11.5H9.5l3.2-13.5H7c-1 0-1.6-.7-1.6-1.6V8.6C5.4 7.7 5.6 7 6 7z" />
          <path d="M22.5 15.2l-1.3 4.8h-4.2l.8-2.2h2.2l.7-2.6z" fillOpacity="0.85" />
          <rect x="38" y="8.2" width="3.5" height="2.2" rx="0.4" />
        </svg>
      );
    case 'tactical_smg':
    case 'mp5a5':
    case 'mp5_cyber_ruby':
      return (
        <svg viewBox="0 0 74 30" fill="currentColor" className={className} aria-hidden="true">
          <path d="M5 10h9l2 2h38l3 1.5h12v2.8H56v2.2H42l-1 8.5h-4.5l1.2-8.5H27l-2.5 7.5h-4.2l2-7.5h-6L9 21H5v-2.2h2.5V12.5H5V10z" />
          <rect x="20" y="7.5" width="22" height="2.5" rx="0.6" />
          <rect x="46" y="18.2" width="3.2" height="7" rx="0.6" />
        </svg>
      );
    case 'scarl':
    case 'scar_titanium_royal':
      return (
        <svg viewBox="0 0 84 30" fill="currentColor" className={className} aria-hidden="true">
          <path d="M5 10h15l2-1.8h38l2.5 2h16v2.5H62v3.5H49l1.8 9.2h-4.8l-1.8-9.2H31l-2.5 8h-4.8l2.2-8H19l-6 4.8H5v-11z" />
          <rect x="28" y="5.8" width="4" height="2.5" />
          <rect x="56" y="5.8" width="3" height="2.5" />
        </svg>
      );
    case 'm4a1':
      return (
        <svg viewBox="0 0 88 30" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 11h12l2.5-2h32l2.5 2h29v2.4H54v3H46l2 9.2h-4.6l-2-9.2H30l-2.4 7.8h-4.6l2-7.8h-7L9 20.5H4v-9.5z" />
          <rect x="27" y="6.2" width="14" height="2.8" rx="0.6" />
          <rect x="56" y="16" width="3" height="6.8" rx="0.5" />
          <rect x="75" y="10.2" width="10" height="4" rx="0.6" />
        </svg>
      );
    case 'm249':
      return (
        <svg viewBox="0 0 92 32" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 11h13l2.5-2h37l2.5 2h25v2.6H58v3.4H48v7.5H33v-7.5h-5l-2.5 6.8H21l2-6.8H17L8 21.5H4v-10.5z" />
          <rect x="29" y="6" width="16" height="3" rx="0.6" />
          <rect x="33.5" y="17.5" width="13.5" height="8" rx="1.2" />
          <path d="M64 13.5l2.5 9M69 13.5l1.8 9" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case 'ar_heavy':
    case 'ak_dragon_gold':
      return (
        <svg viewBox="0 0 84 30" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 11h14l2.5-2h34l3 2.2h18v2.6H57v3.2h-8l-2 9.5h-5l1.6-9.5H31l-2.6 8.2H23.5l2.2-8.2H18l-8 5.2H4v-3.5h2.5v-4.5H4V11z" />
          <rect x="24" y="6.8" width="16" height="2.8" rx="0.6" />
          <rect x="74" y="10.2" width="5" height="4.2" rx="0.5" />
        </svg>
      );
    case 'assault_rifle':
    default:
      return (
        <svg viewBox="0 0 84 30" fill="currentColor" className={className} aria-hidden="true">
          <path d="M4 11.5h14l2.5-2h29l3.5 2h20v2.6H53.5v2.8H43.5l2.6 9.6h-5.2l-2.4-9.6h-9l-2.4 7.8H22l2.1-7.8H18L7.5 21.8H4v-3.2h2.2v-4H4v-3.1z" />
          <rect x="25" y="7" width="4" height="2.5" />
          <rect x="65" y="8" width="2.4" height="3.5" />
          <path d="M42 16.8l3.5 9.2h-4.6l-3.2-9.2z" />
        </svg>
      );
  }
}

/** Crisp fist icon for 3rd fallback slot matching reference #4 */
export function FistIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="currentColor" className={className} aria-hidden="true">
      <path d="M8 10.5c0-1.4 1.1-2.5 2.5-2.5s2.5 1.1 2.5 2.5V12h1V9.5C14 8.1 15.1 7 16.5 7S19 8.1 19 9.5V12h1v-1.2c0-1.3 1-2.3 2.3-2.3s2.3 1 2.3 2.3v5.4c0 3.7-2.8 6.8-6.5 6.8H11c-2.8 0-5-2.2-5-5v-2.4c0-1.3 1-2.3 2.3-2.3H10v-2.8H8z" />
      <rect x="6" y="13" width="6.5" height="3.2" rx="1.6" fill="#0b0b0d" />
    </svg>
  );
}

/** Gold Helmet icon matching reference #3 vitals bar */
export function HelmetIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 3C7.2 3 3.4 6.7 3.1 11.4c0 .5.4.9.9.9h1.6l1.3 4.1c.2.6.8 1 1.4 1h2.4v-2.2H9.2l-.7-2.9h8.8l-.6 2.9h-2.1v2.2h3.1c.7 0 1.2-.4 1.4-1l1.2-4.1h.7c.5 0 .9-.4.9-.9C20.6 6.7 16.8 3 12 3z" />
      <path d="M10.5 13h7.2v1.6h-7.2z" fill="#0b0b0d" opacity="0.55" />
    </svg>
  );
}

/** Gold Tactical Vest / Armor icon matching reference #3 vitals bar */
export function VestIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M7.5 3.5h2.7l.6 2.4h2.4l.6-2.4h2.7l1.8 4.4 1.7 1.3v9.3c0 1.1-.9 2-2 2H6c-1.1 0-2-.9-2-2V9.2l1.7-1.3 1.8-4.4z" />
      <rect x="8" y="10" width="8" height="2" rx="0.5" fill="#0b0b0d" opacity="0.5" />
      <rect x="7.5" y="13.5" width="3.5" height="4.2" rx="0.5" fill="#0b0b0d" opacity="0.5" />
      <rect x="13" y="13.5" width="3.5" height="4.2" rx="0.5" fill="#0b0b0d" opacity="0.5" />
    </svg>
  );
}

/** Clean Jump silhouette icon matching reference #2 */
export function JumpPersonIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="13.5" cy="4.8" r="2.2" />
      <path d="M10.2 8.2l5.4 1.2 3.2-2.6 1.3 1.5-3.8 3.1-2.5-.5-.6 3.1 3.3 2.7-.8 5.2-2-.3.5-3.7-2.8-2.2-2.8 2.6-1.5 3.6-1.9-.8 1.9-4.5 2.7-2.5.7-3.4-3 1.4-.9-1.8 4.6-2.1z" />
    </svg>
  );
}

/** Clean Crouch silhouette icon matching reference #2 */
export function CrouchPersonIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="11.5" cy="6.2" r="2.2" />
      <path d="M9.6 9.6l4.6 1.1 3.8-.3v1.9l-4.2.4-2.2-.5-.8 2.6 4.4 1.4 1.2 4.3-2 .6-1-3.3-4.6-1.4c-1-.3-1.6-1.3-1.3-2.3l1.2-3.9c.2-.6.5-.8.9-.6z" />
      <path d="M17.5 10.6h3.8v1.5h-3.8z" />
    </svg>
  );
}
