import { memo, useEffect, useRef, useState } from 'react';
import {
  Bomb,
  Coins,
  Cross,
  Crosshair,
  DoorOpen,
  Eye,
  Footprints,
  Heart,
  HeartHandshake,
  MessageSquare,
  PackageOpen,
  Pause,
  RefreshCw,
  Shield,
  Skull,
  Smile,
  Wind,
  Zap,
} from 'lucide-react';
import { playUiTone } from '../audio/uiAudio';
import { EMOTE_CATALOG } from '../../data/characters/characters';
import { MatchHudSnapshot, MatchInputState } from '../game/MatchEngine';
import { HudControlId, HudControlPlacement } from '../player/hudLayoutStore';
import { EmoteId, Language, VoiceMode } from '../../shared/types/lobby';
import { WEAPON_CATALOG, WeaponScopeType } from '../weapons/weaponCatalog';
import {
  CrouchPersonIcon,
  FistIcon,
  HelmetIcon,
  JumpPersonIcon,
  VestIcon,
  WeaponGlyph,
} from '../weapons/WeaponGlyph';

interface MatchHudProps {
  hud: MatchHudSnapshot;
  layout: Record<HudControlId, HudControlPlacement>;
  lang: Language;
  voiceMode: VoiceMode;
  minimapMode?: 'rotate' | 'north_up';
  onInput: (patch: Partial<MatchInputState>) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFirePanVelocity?: (vx: number, vy: number) => void;
  onPause: () => void;
  onCycleSpectator: () => void;
}

const CARDINAL_BY_DEG: Record<number, string> = {
  0: 'N',
  45: 'NE',
  90: 'E',
  135: 'SE',
  180: 'S',
  225: 'SW',
  270: 'W',
  315: 'NW',
};

/** Clear tactical bullet + muzzle spark SVG */
function BulletFireIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <path
        d="M27 10L32 7M29 18H34M27 26L32 29"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M6 12.5H17L24.5 16.2C25.6 16.75 25.6 19.25 24.5 19.8L17 23.5H6C4.9 23.5 4 22.6 4 21.5V14.5C4 13.4 4.9 12.5 6 12.5Z"
        fill="currentColor"
      />
      <rect x="8" y="12.5" width="2.5" height="11" fill="#d4af37" />
    </svg>
  );
}

/** Distinct optical telescope / scope lens SVG */
function ScopeLensIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <circle cx="14" cy="14" r="9.5" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="14" cy="14" r="4" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M14 2V7M14 21V26M2 14H7M21 14H26"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="14" cy="14" r="1.4" fill="currentColor" />
    </svg>
  );
}

/** Flat-silhouette prone shooter icon matching Free Fire Clash Squad HUD */
function PronePersonIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="24" cy="9" r="3" />
      <path d="M5 18.5c-.6 0-1-.45-1-1s.4-1 1-1h8.8l3.6-4.2c.55-.65 1.45-.85 2.25-.5l3.7 1.6 5.9-1.1c.6-.1 1.15.3 1.25.9.1.6-.3 1.15-.9 1.25l-5.6 1.05v.5h5.2c.55 0 1 .45 1 1s-.45 1-1 1H5Z" />
      <path d="M27.5 11.2h5.2a.8.8 0 0 1 0 1.6h-5.2a.8.8 0 0 1 0-1.6Z" />
    </svg>
  );
}

function getZoomLabel(scopeType: WeaponScopeType): string {
  switch (scopeType) {
    case 'sniper_8x':
      return 'x8';
    case 'scope_4x':
      return 'x4';
    case 'scope_2x':
      return 'x2';
    case 'red_dot':
      return 'RD';
    case 'iron_spread':
      return 'SG';
  }
}

function WeaponScopeOverlay({
  scopeType,
  weaponName,
  scopeLabel,
  isAr,
  isEnemyTargetLocked,
}: {
  scopeType: WeaponScopeType;
  weaponName: string;
  scopeLabel: string;
  isAr: boolean;
  isEnemyTargetLocked: boolean;
}) {
  const reticleColor = isEnemyTargetLocked ? '#ef4444' : '#f2cf66';

  return (
    <div className="fixed inset-0 pointer-events-none z-[1] flex items-center justify-center">
      {scopeType === 'sniper_8x' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 0%, transparent 27.6vmin, rgba(0,0,0,0.46) 28.4vmin, rgba(0,0,0,0.58) 38vmin)',
            }}
          />
          <div className="relative w-[56vmin] h-[56vmin] rounded-full overflow-hidden border-2 border-[#d4af37] shadow-[0_0_0_4px_rgba(5,5,6,0.98)] flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="w-full h-full block">
              <line x1="0" y1="50" x2="100" y2="50" stroke="#d4af37" strokeOpacity="0.75" strokeWidth="0.65" />
              <line x1="50" y1="0" x2="50" y2="100" stroke="#d4af37" strokeOpacity="0.75" strokeWidth="0.65" />
              <circle cx="50" cy="50" r="12.5" fill="none" stroke="#d4af37" strokeOpacity="0.45" strokeWidth="0.6" />
              <line x1="46.5" y1="56.5" x2="53.5" y2="56.5" stroke="#d4af37" strokeOpacity="0.92" strokeWidth="0.7" />
              <line x1="44.5" y1="63" x2="55.5" y2="63" stroke="#d4af37" strokeOpacity="0.92" strokeWidth="0.7" />
              <line x1="47" y1="69.5" x2="53" y2="69.5" stroke="#d4af37" strokeOpacity="0.92" strokeWidth="0.7" />
              <circle cx="50" cy="50" r="1.45" fill={reticleColor} />
            </svg>
          </div>
        </>
      )}

      {scopeType === 'scope_4x' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 23vmin, rgba(0,0,0,0.34) 23.6vmin, rgba(0,0,0,0.5) 36vmin)',
            }}
          />
          <div className="relative w-[46vmin] h-[46vmin] rounded-full overflow-hidden border-[2px] border-[#0f172a] shadow-[0_0_0_1.5px_rgba(212,175,55,0.65)] flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="w-full h-full block">
              <line x1="6" y1="50" x2="41" y2="50" stroke={reticleColor} strokeWidth="0.9" strokeOpacity="0.85" />
              <line x1="59" y1="50" x2="94" y2="50" stroke={reticleColor} strokeWidth="0.9" strokeOpacity="0.85" />
              <line x1="50" y1="57" x2="50" y2="92" stroke={reticleColor} strokeWidth="1.2" strokeOpacity="0.9" />
              <path d="M46 54.5 L50 50 L54 54.5" fill="none" stroke={reticleColor} strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="50" cy="50" r="1.2" fill={reticleColor} />
              <line x1="46.5" y1="62" x2="53.5" y2="62" stroke={reticleColor} strokeWidth="0.9" />
              <line x1="47.5" y1="70" x2="52.5" y2="70" stroke={reticleColor} strokeWidth="0.9" />
            </svg>
          </div>
        </>
      )}

      {scopeType === 'scope_2x' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 18vmin, rgba(0,0,0,0.22) 18.6vmin, rgba(0,0,0,0.36) 34vmin)',
            }}
          />
          <div className="relative w-[36vmin] h-[36vmin] rounded-full overflow-hidden border-[2px] border-[#0f172a] shadow-[0_0_0_1.5px_rgba(96,165,250,0.65)] flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="w-full h-full block">
              <circle cx="50" cy="50" r="14" fill="none" stroke={reticleColor} strokeWidth="1.15" strokeDasharray="16 6" strokeOpacity="0.85" />
              <line x1="20" y1="50" x2="33" y2="50" stroke={reticleColor} strokeWidth="1.1" />
              <line x1="67" y1="50" x2="80" y2="50" stroke={reticleColor} strokeWidth="1.1" />
              <line x1="50" y1="20" x2="50" y2="33" stroke={reticleColor} strokeWidth="1.1" />
              <line x1="50" y1="67" x2="50" y2="80" stroke={reticleColor} strokeWidth="1.1" />
              <circle cx="50" cy="50" r="2.1" fill={reticleColor} />
            </svg>
          </div>
        </>
      )}

      {scopeType === 'red_dot' && (
        <>
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 16vmin, rgba(0,0,0,0.14) 34vmin)',
            }}
          />
          <div className="relative w-[30vmin] h-[24vmin] rounded-2xl border-[2px] border-[#0f172a] shadow-[0_0_0_1px_rgba(147,197,253,0.45)] flex items-center justify-center">
            <div
              className="w-2 h-2 rounded-full"
              style={{
                backgroundColor: isEnemyTargetLocked ? '#ff2d2d' : '#f87171',
                boxShadow: `0 0 6px ${isEnemyTargetLocked ? '#ff2d2d' : '#ef4444'}`,
              }}
            />
          </div>
        </>
      )}

      {scopeType === 'iron_spread' && (
        <div
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(circle at center, transparent 18vmin, rgba(0,0,0,0.18) 36vmin)',
          }}
        />
      )}

      <div
        dir={isAr ? 'rtl' : 'ltr'}
        style={{ backgroundColor: 'rgba(5,5,6,0.9)' }}
        className="absolute bottom-[13vh] px-2.5 py-0.5 rounded border border-[#d4af37] text-[10px] font-mono font-extrabold text-[#f2cf66] whitespace-nowrap flex items-center gap-1.5"
      >
        <bdi>{weaponName}</bdi>
        <span>•</span>
        <bdi dir="ltr">{scopeLabel}</bdi>
      </div>
    </div>
  );
}

function formatTimer(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

/** Wide horizontal degree compass ruler matching reference #2 */
function DegreeCompass({ yawDeg }: { yawDeg: number }) {
  const normYaw = ((yawDeg % 360) + 360) % 360;
  const centerTick = Math.round(normYaw / 15) * 15;
  const ticks: { key: number; deg: number; offsetDeg: number; label: string; isCardinal: boolean }[] = [];

  for (let i = -5; i <= 5; i++) {
    const raw = centerTick + i * 15;
    const deg = ((raw % 360) + 360) % 360;
    const offsetDeg = raw - normYaw;
    if (Math.abs(offsetDeg) > 76) continue;
    const card = CARDINAL_BY_DEG[deg];
    ticks.push({
      key: raw,
      deg,
      offsetDeg,
      label: card ?? String(deg),
      isCardinal: Boolean(card),
    });
  }

  return (
    <div
      className="relative w-[min(34vw,260px)] h-6 overflow-hidden select-none bg-[#070916]/75 border-x border-b border-[#3b82f6]/25"
      style={{
        maskImage: 'linear-gradient(90deg, transparent 0%, #000 18%, #000 82%, transparent 100%)',
        WebkitMaskImage:
          'linear-gradient(90deg, transparent 0%, #000 18%, #000 82%, transparent 100%)',
      }}
    >
      {/* Subtle fading hairline track */}
      <div
        className="absolute inset-x-0 top-1 h-[1px]"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(147,197,253,0.5) 18%, rgba(251,191,36,0.95) 50%, rgba(147,197,253,0.5) 82%, transparent 100%)',
        }}
      />
      {/* Crisp center bearing indicator */}
      <div className="absolute left-1/2 top-0 -translate-x-1/2 w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[5px] border-t-[#f2cf66]" />

      {ticks.map((t) => {
        const leftPct = 50 + (t.offsetDeg / 75) * 50;
        const fade = Math.max(0.28, 1 - Math.abs(t.offsetDeg) / 76);
        const isMajor = t.isCardinal;
        return (
          <div
            key={t.key}
            style={{ left: `${leftPct}%`, opacity: fade }}
            className="absolute top-1.5 -translate-x-1/2 flex flex-col items-center leading-none"
          >
            <div className={isMajor ? 'w-[1.5px] h-1.5 bg-[#f2cf66]' : 'w-[1px] h-1 bg-white/80'} />
            <span
              className={`mt-0.5 font-mono whitespace-nowrap ${
                isMajor
                  ? 'text-[11px] font-black text-white'
                  : 'text-[9px] font-bold text-white/90'
              }`}
            >
              {t.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export const MatchHud = memo(function MatchHud({
  hud,
  layout,
  lang,
  voiceMode: _voiceMode,
  minimapMode = 'rotate',
  onInput,
  onLookDelta,
  onFirePanVelocity,
  onPause,
  onCycleSpectator,
}: MatchHudProps) {
  const isAr = lang === 'ar';
  const [emoteMenuOpen, setEmoteMenuOpen] = useState(false);
  const [quickChatOpen, setQuickChatOpen] = useState(false);
  const joystickRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const lookRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const joyRingRef = useRef<HTMLDivElement | null>(null);
  const sprintBtnRef = useRef<HTMLButtonElement | null>(null);
  const runBtnRef = useRef<HTMLButtonElement | null>(null);
  const swipeSprintArmedRef = useRef(true);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Joystick-style drag-to-aim Fire buttons (zero React re-render during drag, dt-driven pan via MatchEngine)
  const fireKnobRef = useRef<HTMLDivElement | null>(null);
  const fireLeftKnobRef = useRef<HTMLDivElement | null>(null);
  const fireStickRef = useRef<{
    id: number;
    side: 'right' | 'left';
    cx: number;
    cy: number;
    lastX: number;
    lastY: number;
    maxR: number;
  } | null>(null);

  const onFirePanVelocityRef = useRef(onFirePanVelocity);
  onFirePanVelocityRef.current = onFirePanVelocity;

  useEffect(() => {
    const clearStalePointers = () => {
      lookRef.current = null;
      joystickRef.current = null;
      if (knobRef.current) knobRef.current.style.transform = 'translate(0px, 0px)';
      if (joyRingRef.current) joyRingRef.current.style.borderColor = '';
      if (fireStickRef.current) {
        fireStickRef.current = null;
        if (fireKnobRef.current) fireKnobRef.current.style.transform = 'translate(0px, 0px)';
        if (fireLeftKnobRef.current) fireLeftKnobRef.current.style.transform = 'translate(0px, 0px)';
        onFirePanVelocityRef.current?.(0, 0);
        onInput({ isFiring: false, isRunningHold: false, moveX: 0, moveY: 0 });
      } else {
        onInput({ isRunningHold: false });
      }
    };
    window.addEventListener('blur', clearStalePointers);
    window.addEventListener('pointercancel', clearStalePointers);
    return () => {
      window.removeEventListener('blur', clearStalePointers);
      window.removeEventListener('pointercancel', clearStalePointers);
      onFirePanVelocityRef.current?.(0, 0);
    };
  }, [onInput]);

  useEffect(() => {
    // Clear any residual fire-stick pan velocity whenever scope mode toggles so sniper view stays rock steady
    onFirePanVelocityRef.current?.(0, 0);
  }, [hud.isAiming]);

  const handleFireStickDown = (
    e: React.PointerEvent<HTMLDivElement>,
    side: 'right' | 'left',
    maxR: number,
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    fireStickRef.current = {
      id: e.pointerId,
      side,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
      lastX: e.clientX,
      lastY: e.clientY,
      maxR,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failure
    }
    onFirePanVelocityRef.current?.(0, 0);
    onInput({ isFiring: true });
  };

  const handleFireStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = fireStickRef.current;
    if (!st || st.id !== e.pointerId) return;
    e.stopPropagation();
    const stepDx = Math.max(-72, Math.min(72, e.clientX - st.lastX));
    const stepDy = Math.max(-72, Math.min(72, e.clientY - st.lastY));
    st.lastX = e.clientX;
    st.lastY = e.clientY;

    let ox = e.clientX - st.cx;
    let oy = e.clientY - st.cy;
    const dist = Math.hypot(ox, oy);
    if (dist > st.maxR) {
      ox = (ox / dist) * st.maxR;
      oy = (oy / dist) * st.maxR;
    }

    const knobEl = st.side === 'right' ? fireKnobRef.current : fireLeftKnobRef.current;
    if (knobEl) {
      knobEl.style.transform = `translate(${ox}px, ${oy}px)`;
    }
    // Subtle deadzone while scoped so thumb jitter when pressing Fire never drifts sniper crosshair
    const dragDeadzonePx = hud.isAiming ? 10 : 6;
    if (dist > dragDeadzonePx) {
      const aimFactor = hud.isAiming ? 0.92 : 1.0;
      onLookDelta(stepDx * aimFactor, stepDy * aimFactor);
    }
    // Continuous edge-pan velocity driven at fixed dt inside MatchEngine when intentionally held near rim
    const normDist = dist / st.maxR;
    const rimThreshold = hud.isAiming ? 0.88 : 0.78;
    if (normDist > rimThreshold) {
      onFirePanVelocityRef.current?.(ox / st.maxR, oy / st.maxR);
    } else {
      onFirePanVelocityRef.current?.(0, 0);
    }
  };

  const handleFireStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = fireStickRef.current;
    if (!st || st.id !== e.pointerId) return;
    const knobEl = st.side === 'right' ? fireKnobRef.current : fireLeftKnobRef.current;
    if (knobEl) {
      knobEl.style.transform = 'translate(0px, 0px)';
    }
    fireStickRef.current = null;
    onFirePanVelocityRef.current?.(0, 0);
    onInput({ isFiring: false });
  };

  const weapon = WEAPON_CATALOG[hud.weaponIndex] ?? WEAPON_CATALOG[0];
  const magPct = weapon.magSize > 0 ? Math.min(100, (hud.ammoInMag / weapon.magSize) * 100) : 0;
  const totalAlive = hud.alphaAlive + hud.bravoAlive;

  // Build exactly 3 bottom mini-slots from real unlocked weaponSlots (fallback to Fist slot if <3)
  const slotsData = hud.weaponSlots ?? [
    { index: hud.weaponIndex, ammoInMag: hud.ammoInMag, magSize: weapon.magSize, reserveAmmo: hud.reserveAmmo },
  ];

  // Real Architectural Top-Down Tactical Minimap (walls, bases, crates, shields, FOV cone, directional self)
  useEffect(() => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const half = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#070916';
    ctx.fillRect(0, 0, size, size);

    const halfX = hud.arenaHalfX ?? hud.arenaHalfSize;
    const halfZ = hud.arenaHalfZ ?? hud.arenaHalfSize;
    const maxSpan = Math.max(10, hud.arenaHalfSize, halfX, halfZ);
    const scale = (half - 7) / maxSpan;

    // Subtle radar grid lines
    ctx.strokeStyle = 'rgba(59,130,246,0.18)';
    ctx.lineWidth = 1;
    for (let g = 1; g < 4; g++) {
      const p = (size * g) / 4;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Arena boundary outline
    ctx.strokeStyle = 'rgba(251,191,36,0.65)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(
      half - halfX * scale,
      half - halfZ * scale,
      halfX * 2 * scale,
      halfZ * 2 * scale,
    );

    // Architectural walls & walkable platforms
    if (hud.minimapWalls) {
      for (const w of hud.minimapWalls) {
        const px = half + (w.x - w.w / 2) * scale;
        const pz = half + (w.z - w.d / 2) * scale;
        ctx.fillStyle = w.walkable ? 'rgba(96,165,250,0.34)' : 'rgba(203,213,225,0.48)';
        ctx.fillRect(px, pz, Math.max(1.5, w.w * scale), Math.max(1.5, w.d * scale));
      }
    }

    // Active Loot Crates (gold diamonds for unopened)
    if (hud.minimapCrates) {
      for (const cr of hud.minimapCrates) {
        if (cr.opened) continue;
        const cx = half + cr.x * scale;
        const cz = half + cr.z * scale;
        ctx.fillStyle = '#fbbf24';
        ctx.save();
        ctx.translate(cx, cz);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-2, -2, 4, 4);
        ctx.restore();
      }
    }

    // Active Gloo / Shield Walls
    if (hud.minimapGlooWalls) {
      for (const gl of hud.minimapGlooWalls) {
        const gx = half + gl.x * scale;
        const gz = half + gl.z * scale;
        ctx.save();
        ctx.translate(gx, gz);
        ctx.rotate(-gl.yaw);
        ctx.fillStyle = gl.team === 'alpha' ? '#38bdf8' : '#f87171';
        ctx.fillRect(-3.5, -1, 7, 2);
        ctx.restore();
      }
    }

    // Actors + Self Directional FOV Cone & Chevron
    for (const a of hud.minimapActors) {
      if (!a.alive) continue;
      const mx = half + a.x * scale;
      const mz = half + a.z * scale;
      if (a.isSelf) {
        ctx.save();
        ctx.translate(mx, mz);
        ctx.rotate(-a.yaw);
        // Vision cone
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 14, -Math.PI * 0.72, -Math.PI * 0.28);
        ctx.closePath();
        ctx.fillStyle = 'rgba(251,191,36,0.22)';
        ctx.fill();
        // Sharp directional player triangle
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(4, 4);
        ctx.lineTo(0, 2);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(mx, mz, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = a.team === 'alpha' ? '#3b82f6' : '#ef4444';
        ctx.fill();
        ctx.strokeStyle = '#070916';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Recon Pulse target lock rings on alive enemies while recon skill is active
        if (hud.reconActive && a.team !== (hud.minimapActors.find((s) => s.isSelf)?.team ?? 'alpha')) {
          ctx.beginPath();
          ctx.arc(mx, mz, 6.2, 0, Math.PI * 2);
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }
      }
    }
    // Shrinking Safe Zone circles (current storm ring + next target dashed ring)
    if (hud.zoneRadius > 0) {
      const zx = half + hud.zoneCenterX * scale;
      const zz = half + hud.zoneCenterZ * scale;
      const curR = Math.max(2, hud.zoneRadius * scale);
      const nextR = Math.max(2, hud.zoneTargetRadius * scale);
      ctx.save();
      ctx.beginPath();
      ctx.arc(zx, zz, curR, 0, Math.PI * 2);
      ctx.strokeStyle = hud.zoneIsShrinking || hud.zoneStage >= 3 ? '#fb7185' : '#22d3ee';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.setLineDash([3, 3]);
      ctx.arc(zx, zz, nextR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    }
  }, [
    hud.minimapActors,
    hud.minimapWalls,
    hud.minimapCrates,
    hud.minimapGlooWalls,
    hud.arenaHalfSize,
    hud.arenaHalfX,
    hud.arenaHalfZ,
    hud.zoneRadius,
    hud.zoneTargetRadius,
    hud.zoneCenterX,
    hud.zoneCenterZ,
    hud.zoneIsShrinking,
    hud.zoneStage,
    hud.reconActive,
  ]);

  const placeStyle = (id: HudControlId): React.CSSProperties => {
    const c = layout[id];
    return {
      position: 'fixed',
      left: `${c.xPct}%`,
      top: `${c.yPct}%`,
      transform: `translate(-50%, -50%) scale(${c.scale})`,
      opacity: c.opacity,
    };
  };

  // Drag look handler on open viewport (uses getCoalescedEvents for 90-120Hz touch precision)
  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && lookRef.current !== null && e.buttons === 1) {
      lookRef.current = null;
    }
    if (lookRef.current !== null) return;
    lookRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failure
    }
  };
  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lookRef.current || lookRef.current.id !== e.pointerId) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      lookRef.current = null;
      return;
    }
    const nativeEvt = e.nativeEvent as PointerEvent & { getCoalescedEvents?: () => PointerEvent[] };
    const samples = typeof nativeEvt.getCoalescedEvents === 'function' ? nativeEvt.getCoalescedEvents() : null;
    const directDx = e.clientX - lookRef.current.lastX;
    const directDy = e.clientY - lookRef.current.lastY;
    let totalDx = directDx;
    let totalDy = directDy;
    if (samples && samples.length > 0 && samples.length <= 16) {
      let sumX = 0;
      let sumY = 0;
      let prevX = lookRef.current.lastX;
      let prevY = lookRef.current.lastY;
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const sx = s.clientX - prevX;
        const sy = s.clientY - prevY;
        if (Math.abs(sx) < 90 && Math.abs(sy) < 90) {
          sumX += sx;
          sumY += sy;
          prevX = s.clientX;
          prevY = s.clientY;
        }
      }
      // Accept coalesced accumulation only when consistent with net pointer displacement (prevents driver spikes)
      if (Math.hypot(sumX - directDx, sumY - directDy) < 28) {
        totalDx = sumX;
        totalDy = sumY;
      }
    }
    lookRef.current.lastX = e.clientX;
    lookRef.current.lastY = e.clientY;
    const dx = Math.max(-135, Math.min(135, totalDx));
    const dy = Math.max(-135, Math.min(135, totalDy));
    if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1) {
      onLookDelta(dx, dy);
    }
  };
  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookRef.current?.id === e.pointerId) {
      lookRef.current = null;
    }
  };

  // Virtual Joystick Helper & Handlers (6% deadzone, immediate 0ms touch response, Walk/Run/Sprint curve)
  const applyJoySample = (clientX: number, clientY: number) => {
    if (!joystickRef.current) return;

    // Free Fire style swipe-over-Sprint / Run trigger: dragging thumb across button immediately locks sprint
    if (swipeSprintArmedRef.current) {
      const hitPad = 10;
      const inRect = (el: HTMLElement | null) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          clientX >= r.left - hitPad &&
          clientX <= r.right + hitPad &&
          clientY >= r.top - hitPad &&
          clientY <= r.bottom + hitPad
        );
      };
      if (inRect(sprintBtnRef.current) || inRect(runBtnRef.current)) {
        swipeSprintArmedRef.current = false;
        playUiTone('sprint_lock', true);
        if (!hud.isSprintLocked) {
          onInput({ sprintToggleQueued: true, isProne: false, isCrouching: false });
        }
      }
    }

    const maxR = 44;
    let dx = clientX - joystickRef.current.cx;
    let dy = clientY - joystickRef.current.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    const rawNorm = dist / maxR;
    const deadzone = 0.06;
    if (rawNorm <= deadzone) {
      if (joyRingRef.current) joyRingRef.current.style.borderColor = '';
      onInput({ moveX: 0, moveY: 0 });
      return;
    }
    const clampedNorm = Math.min(1, (rawNorm - deadzone) / (1 - deadzone));
    const ux = dist > 0 ? dx / dist : 0;
    const uy = dist > 0 ? dy / dist : 0;
    if (joyRingRef.current) {
      joyRingRef.current.style.borderColor = clampedNorm >= 0.88 ? 'rgba(0,149,255,0.95)' : '';
    }
    onInput({ moveX: ux * clampedNorm, moveY: -uy * clampedNorm });
  };

  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    swipeSprintArmedRef.current = true;
    const rect = e.currentTarget.getBoundingClientRect();
    joystickRef.current = {
      id: e.pointerId,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failure
    }
    applyJoySample(e.clientX, e.clientY);
  };
  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joystickRef.current || joystickRef.current.id !== e.pointerId) return;
    applyJoySample(e.clientX, e.clientY);
  };
  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joystickRef.current?.id !== e.pointerId) return;
    joystickRef.current = null;
    swipeSprintArmedRef.current = true;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
    if (joyRingRef.current) joyRingRef.current.style.borderColor = '';
    onInput({ moveX: 0, moveY: 0 });
  };

  const hitColor =
    hud.hitConfirmKind === 'head'
      ? '#ff2d2d'
      : hud.hitConfirmKind === 'body'
        ? '#ffffff'
        : '#d4af37';

  const bloodOpacity = !hud.isLocalDead ? Math.min(1, Math.max(0, hud.bloodIntensity01)) : 0;
  const sinSide = Math.sin(hud.bloodSideRad || 0);
  const cosSide = Math.cos(hud.bloodSideRad || 0);
  const meleeLabel =
    hud.equippedMeleeId === 'melee_scythe'
      ? isAr ? 'منجل فخم' : 'Scythe'
      : hud.equippedMeleeId === 'melee_knife'
        ? isAr ? 'سكين تكتيكية' : 'Knife'
        : hud.equippedMeleeId === 'melee_katana'
          ? isAr ? 'كاتانا' : 'Katana'
          : hud.equippedMeleeId === 'melee_pan'
            ? isAr ? 'مقلاة' : 'Pan'
            : isAr ? 'قبضة' : 'Fist';

  return (
    <div className="fixed inset-0 z-20 select-none overflow-hidden" dir="ltr">
      {/* Touch Look Surface */}
      <div
        className="absolute inset-0 touch-none"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
      />

      {/* REAL Weapon-Specific Optical Scope Overlay when Aiming */}
      {!hud.isSpectating && hud.isAiming && (
        <WeaponScopeOverlay
          scopeType={hud.scopeType}
          weaponName={isAr ? weapon.nameAr : weapon.nameEn}
          scopeLabel={hud.scopeLabel}
          isAr={isAr}
          isEnemyTargetLocked={hud.isEnemyTargetLocked}
        />
      )}

      {/* Floating Damage Numbers (Red = Headshot, White = Body shot) */}
      {!hud.isSpectating && hud.damageNumbers.length > 0 && (
        <div className="fixed inset-0 pointer-events-none z-[15] overflow-hidden">
          {hud.damageNumbers.map((d) => (
            <div
              key={d.id}
              style={{
                position: 'fixed',
                left: `${d.xPct}%`,
                top: `${d.yPct}%`,
                transform: `translate(-50%, -50%) scale(${d.scale})`,
                opacity: d.opacity,
                color: d.isHeadshot ? '#ff2d2d' : '#ffffff',
                textShadow: d.isHeadshot
                  ? '0 2px 8px rgba(0,0,0,0.95), 0 0 8px rgba(255,45,45,0.75)'
                  : '0 2px 6px rgba(0,0,0,0.95), 0 0 2px #000000',
              }}
              className="font-mono font-black tracking-tight leading-none select-none flex items-center gap-0.5"
            >
              <span className={d.isHeadshot ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'}>
                {d.amount}
              </span>
              {d.isHeadshot && (
                <span className="text-[8px] font-extrabold align-top">HS</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Big Red Headshot Marker Badge Projected Above Enemy */}
      {!hud.isSpectating && hud.headshotMarkers && hud.headshotMarkers.length > 0 && (
        <div className="fixed inset-0 pointer-events-none z-[16] overflow-hidden">
          {hud.headshotMarkers.map((hm) => (
            <div
              key={hm.id}
              style={{
                position: 'fixed',
                left: `${hm.xPct}%`,
                top: `${hm.yPct}%`,
                transform: `translate(-50%, -50%) scale(${hm.scale})`,
                opacity: hm.opacity,
              }}
              className="flex flex-col items-center select-none"
            >
              <svg
                viewBox="0 0 48 48"
                className="w-11 h-11 drop-shadow-[0_0_10px_rgba(255,35,35,0.9)]"
                aria-hidden="true"
              >
                <polygon
                  points="24,2 30,14 44,10 34,22 46,32 31,31 24,46 17,31 2,32 14,22 4,10 18,14"
                  fill="#dc2626"
                  stroke="#fef2f2"
                  strokeWidth="1.5"
                />
                <circle cx="24" cy="24" r="7.5" fill="#1a0505" stroke="#ffffff" strokeWidth="1.8" />
                <circle cx="24" cy="24" r="2.6" fill="#ff2d2d" />
              </svg>
            </div>
          ))}
        </div>
      )}

      {/* Lightweight GPU-Compositor Red Edge Damage Flash (zero boxShadow blur, zero full-screen SVG!) */}
      {bloodOpacity > 0.01 && (
        <div
          className="fixed inset-0 pointer-events-none z-[12] overflow-hidden"
          style={{ opacity: bloodOpacity, willChange: 'opacity' }}
          aria-hidden="true"
        >
          <div
            className="absolute inset-y-0 left-0 w-[10%]"
            style={{
              opacity: Math.max(0.3, Math.min(1, -sinSide * 0.8 + 0.45)),
              background: 'linear-gradient(to right, rgba(185,28,28,0.68), rgba(185,28,28,0))',
            }}
          />
          <div
            className="absolute inset-y-0 right-0 w-[10%]"
            style={{
              opacity: Math.max(0.3, Math.min(1, sinSide * 0.8 + 0.45)),
              background: 'linear-gradient(to left, rgba(185,28,28,0.68), rgba(185,28,28,0))',
            }}
          />
          <div
            className="absolute inset-x-0 top-0 h-[11%]"
            style={{
              opacity: Math.max(0.28, Math.min(0.95, cosSide * 0.55 + 0.4)),
              background: 'linear-gradient(to bottom, rgba(153,27,27,0.62), rgba(153,27,27,0))',
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-[11%]"
            style={{
              opacity: Math.max(0.28, Math.min(0.95, -cosSide * 0.55 + 0.4)),
              background: 'linear-gradient(to top, rgba(153,27,27,0.62), rgba(153,27,27,0))',
            }}
          />
        </div>
      )}

      {/* Red Directional Attacker Arrows orbiting center crosshair */}
      {!hud.isLocalDead && hud.damageArrows && hud.damageArrows.length > 0 && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-[14]">
          <div className="relative w-0 h-0">
          {hud.damageArrows.map((ar) => (
            <div
              key={ar.id}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                transform: `translate(-50%, -50%) rotate(${ar.angleDeg}deg) translateY(-64px)`,
                opacity: ar.opacity,
              }}
            >
              <svg
                viewBox="0 0 28 20"
                className="w-7 h-5 drop-shadow-[0_0_6px_rgba(239,68,68,0.9)]"
                aria-hidden="true"
              >
                <path
                  d="M14 2 L26 16 L14 11 L2 16 Z"
                  fill="#ef4444"
                  stroke="#fef2f2"
                  strokeWidth="1.2"
                />
              </svg>
            </div>
          ))}
          </div>
        </div>
      )}

      {/* Exact Free Fire Clash Squad Crosshair: Crisp Circular Ring + Solid Center Dot */}
      {!hud.isSpectating && !hud.isLocalDead && (
        <div className="fixed inset-0 pointer-events-none z-[10] flex items-center justify-center">
          {hud.hitConfirmKind !== 'none' && (
            <svg
              viewBox="0 0 28 28"
              className={`${
                hud.hitConfirmKind === 'head' ? 'w-11 h-11' : 'w-8 h-8'
              } absolute drop-shadow-[0_0_6px_rgba(0,0,0,0.85)]`}
              style={{ color: hitColor }}
            >
              <path
                d="M4 4L10 10M24 4L18 10M4 24L10 18M24 24L18 18"
                stroke="currentColor"
                strokeWidth={hud.hitConfirmKind === 'head' ? '3.4' : '2.6'}
                strokeLinecap="round"
              />
            </svg>
          )}
          {(!hud.isAiming || hud.scopeType === 'iron_spread') && (() => {
            const gap = hud.isAiming
              ? Math.max(3, Math.round(hud.crosshairSpreadPx * 0.55))
              : hud.crosshairSpreadPx;
            const ringDiameter = Math.max(26, Math.min(44, 22 + gap * 1.45));
            const dotColor =
              hud.hitConfirmKind !== 'none'
                ? hitColor
                : hud.isEnemyTargetLocked
                  ? '#ff2d2d'
                  : '#ffffff';
            const ringBorderColor =
              hud.hitConfirmKind !== 'none'
                ? hitColor
                : hud.isEnemyTargetLocked
                  ? 'rgba(255,45,45,0.95)'
                  : hud.isFiring
                    ? 'rgba(255,255,255,0.96)'
                    : 'rgba(255,255,255,0.82)';
            const ringShadow = hud.isEnemyTargetLocked
              ? '0 0 8px rgba(255,45,45,0.85), inset 0 0 4px rgba(255,45,45,0.35)'
              : '0 0 0 1px rgba(0,0,0,0.42), inset 0 0 0 1px rgba(0,0,0,0.28)';
            const dotShadow = hud.isEnemyTargetLocked
              ? '0 0 6px rgba(255,45,45,1)'
              : '0 0 2px rgba(0,0,0,0.95)';
            return (
              <div
                data-testid="hud-crosshair"
                className="relative flex items-center justify-center"
              >
                {/* Thin circular outer ring matching reference screenshots */}
                <div
                  className="rounded-full transition-[width,height,border-color] duration-75"
                  style={{
                    width: `${ringDiameter}px`,
                    height: `${ringDiameter}px`,
                    border: `1.5px solid ${ringBorderColor}`,
                    boxShadow: ringShadow,
                  }}
                />
                {/* Crisp solid center dot */}
                <div
                  className="absolute w-[3.5px] h-[3.5px] rounded-full"
                  style={{
                    backgroundColor: dotColor,
                    boxShadow: dotShadow,
                  }}
                />
              </div>
            );
          })()}

          {/* Compact Reload Progress Bar right beneath center reticle */}
          {hud.isReloading && (
            <div className="fixed left-1/2 top-[calc(50%+30px)] -translate-x-1/2 flex flex-col items-center gap-0.5 pointer-events-none">
              <div className="w-20 h-1.5 rounded-full bg-[#070916]/85 border border-white/30 overflow-hidden shadow">
                <div
                  className="h-full bg-gradient-to-r from-[#fbbf24] to-white transition-[width] duration-75"
                  style={{ width: `${Math.round((hud.reloadProgress01 ?? 0) * 100)}%` }}
                />
              </div>
              <span className="text-[8px] font-mono font-black text-[#fbbf24] tracking-wider drop-shadow">
                {isAr ? 'جاري التلقيم' : 'RELOADING'} {Math.round((hud.reloadProgress01 ?? 0) * 100)}%
              </span>
            </div>
          )}

          {/* Frag Grenade Proximity Warning */}
          {hud.grenadeDangerDistM !== null && (
            <div
              data-testid="hud-grenade-warning"
              className="fixed left-1/2 top-[calc(50%+54px)] -translate-x-1/2 px-2.5 py-0.5 rounded bg-[#991b1b]/95 border border-[#fca5a5] text-white flex items-center gap-1 shadow-lg pointer-events-none"
            >
              <Bomb className="w-3.5 h-3.5 text-[#fef08a]" />
              <span className="text-[10px] font-mono font-black tracking-tight">
                {hud.grenadeDangerDistM.toFixed(1)}m
              </span>
            </div>
          )}
        </div>
      )}

      {/* Top-Center Free Fire Clash Squad Scoreboard (Blue #0095ff vs Orange #ff6a00) */}
      <div className="fixed top-1 left-1/2 -translate-x-1/2 flex flex-col items-center gap-0.5 pointer-events-none z-[20]">
        <div className="flex items-stretch h-[30px] sm:h-[34px] drop-shadow-[0_3px_10px_rgba(0,0,0,0.65)]">
          {/* Alpha Blue Team Score + Segmented Round Pips */}
          <div className="flex items-center gap-1.5 pl-2.5 pr-1.5 bg-gradient-to-r from-[#005eb8]/90 via-[#0095ff]/95 to-[#29b6f6]/95 border-y border-l border-[#93e1ff]/65 rounded-l-md -skew-x-12">
            <div className="flex items-center gap-[3px] skew-x-12">
              {Array.from({ length: Math.min(8, Math.max(1, hud.roundsToWin || 4)) }).map((_, i) => (
                <span
                  key={`ap-${i}`}
                  className={`w-2.5 sm:w-3 h-2 rounded-[1px] border ${
                    i < hud.alphaScore
                      ? 'bg-[#e0f7ff] border-white shadow-[0_0_6px_rgba(255,255,255,0.9)]'
                      : 'bg-[#032544]/55 border-[#7dd3fc]/40'
                  }`}
                />
              ))}
            </div>
            <span className="skew-x-12 font-mono text-base sm:text-lg font-black text-white leading-none min-w-[16px] text-center drop-shadow">
              {hud.alphaScore}
            </span>
          </div>

          {/* Center Dark Timer & Target Rounds */}
          <div className="px-2.5 sm:px-3 bg-[#090d1a]/92 border-y border-white/25 flex flex-col items-center justify-center leading-none -skew-x-12 mx-[-1px] z-10">
            <span
              className={`skew-x-12 font-mono text-[11px] sm:text-xs font-black tracking-wider ${
                hud.roundTimeLeftSec <= 15 ? 'text-[#ff5252]' : 'text-white'
              }`}
            >
              {formatTimer(hud.roundTimeLeftSec)}
            </span>
            <span
              dir={isAr ? 'rtl' : 'ltr'}
              className="skew-x-12 text-[7.5px] sm:text-[8.5px] font-extrabold text-[#dbeafe]/90 mt-[1px] whitespace-nowrap"
            >
              {isAr ? `الهدف: ${hud.roundsToWin || 4}` : `FIRST TO ${hud.roundsToWin || 4}`}
            </span>
          </div>

          {/* Bravo Orange Team Score + Segmented Round Pips */}
          <div className="flex items-center gap-1.5 pr-2.5 pl-1.5 bg-gradient-to-l from-[#b83f00]/90 via-[#ff6a00]/95 to-[#fb923c]/95 border-y border-r border-[#fed7aa]/65 rounded-r-md -skew-x-12">
            <span className="skew-x-12 font-mono text-base sm:text-lg font-black text-white leading-none min-w-[16px] text-center drop-shadow">
              {hud.bravoScore}
            </span>
            <div className="flex items-center gap-[3px] skew-x-12">
              {Array.from({ length: Math.min(8, Math.max(1, hud.roundsToWin || 4)) }).map((_, i) => (
                <span
                  key={`bp-${i}`}
                  className={`w-2.5 sm:w-3 h-2 rounded-[1px] border ${
                    i < hud.bravoScore
                      ? 'bg-[#fff3e0] border-white shadow-[0_0_6px_rgba(255,255,255,0.9)]'
                      : 'bg-[#451702]/55 border-[#fdba74]/40'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Compact Zone Indicator & Compass Strip */}
        <div className="flex items-center gap-1.5">
          <div className="scale-[0.82] origin-top -mb-1 hidden sm:block">
            <DegreeCompass yawDeg={hud.yawDeg} />
          </div>
          <div
            data-testid="hud-zone-indicator"
            className={`flex items-center gap-1 font-mono text-[9px] font-extrabold px-1.5 py-[1px] rounded border ${
              hud.isOutsideZone
                ? 'bg-[#dc2626]/95 border-[#fecaca] text-white'
                : hud.zoneIsShrinking
                  ? 'bg-[#881337]/85 border-[#fb7185] text-[#fecdd3]'
                  : 'bg-[#083344]/85 border-[#22d3ee]/60 text-[#67e8f9]'
            }`}
          >
            <span>R{hud.roundNumber}</span>
            <span className="opacity-50">|</span>
            <span>Z{hud.zoneStage}</span>
            <span>{formatTimer(hud.zoneTimeLeftSec)}</span>
            {hud.isOutsideZone && <span className="text-[8px]">{hud.zoneDistOutside}m</span>}
          </div>
        </div>
        {(hud.energyBuffSec > 0 || hud.legSlowActive) && (
          <div className="flex items-center gap-1.5 text-[9px] font-mono font-extrabold">
            {hud.energyBuffSec > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[#78350f]/90 border border-[#fbbf24] text-[#fde68a] flex items-center gap-0.5">
                <Zap className="w-2.5 h-2.5" />+10% {hud.energyBuffSec}s
              </span>
            )}
            {hud.legSlowActive && (
              <span className="px-1.5 py-0.5 rounded bg-[#7f1d1d]/90 border border-[#f87171] text-[#fecaca]">
                {isAr ? 'تباطؤ ساق' : 'SLOW'}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Top-Right Round Coins + ALIVE / KILL Counter + Pause */}
      <div className="fixed top-1 right-2 flex items-center gap-1 pointer-events-auto z-[25]">
        <div className="px-1.5 py-1 rounded border border-[#fbbf24]/60 bg-[#090d1a]/88 flex items-center gap-1 text-[10px] font-mono font-black text-[#fbbf24] shadow-md">
          <Coins className="w-3 h-3 text-[#fbbf24]" />
          <span>{hud.roundCoins ?? 0}</span>
        </div>
        <div className="flex items-stretch rounded overflow-hidden border border-white/25 bg-[#0b1024]/92 text-[9px] sm:text-[10px] font-bold leading-none shadow-md">
          <div className="px-1.5 py-1 flex items-center gap-1 bg-[#128987] text-white border-r border-white/20">
            <span className="opacity-95">{isAr ? 'أحياء' : 'ALIVE'}</span>
            <span className="font-mono text-[11px] font-black">{totalAlive}</span>
          </div>
          <div className="px-1.5 py-1 flex items-center gap-1 bg-[#d1362a] text-white">
            <span className="opacity-95">{isAr ? 'إقصاء' : 'KILL'}</span>
            <span className="font-mono text-[11px] font-black">{hud.eliminations}</span>
          </div>
        </div>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            playUiTone('select', true);
            onPause();
          }}
          className="w-9 h-9 rounded-lg bg-[#090d1a]/88 border border-white/40 flex items-center justify-center cursor-pointer hover:bg-[#1e293b] active:scale-95"
          aria-label="Pause"
        >
          <Pause className="w-4 h-4 text-white" />
        </button>
      </div>

      {/* Red Room Barrier Countdown (Red Room ONLY; never rendered in White Room) */}
      {hud.redCubeActive && (
        <div
          data-testid="hud-red-cube-timer"
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed top-[3.3rem] left-1/2 -translate-x-1/2 bg-red-950/88 border border-red-400/70 rounded px-3 py-0.5 text-[11px] font-extrabold text-red-100 pointer-events-none z-[22] whitespace-nowrap"
        >
          {isAr
            ? `الحاجز الأحمر يفتح بعد ${hud.redCubeTimeLeftSec}ث`
            : `RED BARRIER OPENS IN ${hud.redCubeTimeLeftSec}s`}
        </div>
      )}

      {/* Live Kill Feed (top-right inside combat zone, max 3 entries) */}
      {hud.killFeed && hud.killFeed.length > 0 && (
        <div
          data-testid="hud-kill-feed"
          className="fixed right-[156px] sm:right-[188px] top-[94px] flex flex-col items-end gap-1 pointer-events-none z-[22]"
        >
          {hud.killFeed.slice(0, 3).map((kf) => (
            <div
              key={kf.id}
              style={{ opacity: kf.age > 3.6 ? Math.max(0, 1 - (kf.age - 3.6) / 0.9) : 1 }}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#070916]/85 border border-white/20 text-[9.5px] font-bold shadow-md whitespace-nowrap"
            >
              <span className={kf.attackerTeam === 'alpha' ? 'text-[#60a5fa]' : 'text-[#fb923c]'}>
                {kf.attackerName}
              </span>
              <span className="flex items-center gap-0.5 text-white/85">
                {kf.isKnockdown ? (
                  <span className="text-[8px] font-black text-[#fbbf24]">KD</span>
                ) : (
                  <Skull className="w-2.5 h-2.5 text-white/90" />
                )}
                {kf.isHeadshot && (
                  <span className="text-[8px] font-black text-[#ff3b3b]">HS</span>
                )}
              </span>
              <span className={kf.victimTeam === 'alpha' ? 'text-[#93c5fd]' : 'text-[#fdba74]'}>
                {kf.victimName}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Streak / Knockdown / Elimination Banners */}
      {hud.streakLabel ? (
        <div
          data-testid="hud-streak-banner"
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed top-[4.55rem] left-1/2 -translate-x-1/2 px-5 py-1 bg-gradient-to-r from-[#7f1d1d]/0 via-[#b91c1c]/95 to-[#7f1d1d]/0 border-y border-[#fbbf24]/80 flex items-center gap-2 pointer-events-none z-[23] drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
        >
          {hud.streakCount >= 2 && (
            <span className="px-1.5 py-0.5 rounded bg-[#fbbf24] text-[#070916] font-mono text-[10px] font-black leading-none">
              x{hud.streakCount}
            </span>
          )}
          <span className="text-xs sm:text-sm font-black tracking-wider text-[#fef08a] whitespace-nowrap">
            {hud.streakLabel}
          </span>
        </div>
      ) : (
        hud.killBanner && (
          <div className="fixed top-[4.65rem] left-1/2 -translate-x-1/2 rg-panel px-4 py-1 text-xs font-extrabold text-[#f2cf66] pointer-events-none z-[22]">
            {isAr ? `تم الإقصاء: ${hud.killBanner}` : `ELIMINATED: ${hud.killBanner}`}
          </div>
        )
      )}

      {hud.roundTransitionText && (() => {
        if (hud.isBooyah) {
          return (
            <div
              data-testid="hud-booyah-banner"
              className="fixed top-[24%] inset-x-0 flex flex-col items-center pointer-events-none z-[28]"
            >
              <div
                className="w-[min(94vw,640px)] px-8 py-4 flex flex-col items-center justify-center border-y-2 border-[#fef08a] shadow-[0_12px_40px_rgba(245,158,11,0.5)]"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(180,83,9,0) 0%, rgba(217,119,6,0.92) 18%, rgba(251,191,36,0.98) 50%, rgba(217,119,6,0.92) 82%, rgba(180,83,9,0) 100%)',
                }}
              >
                <div className="text-3xl sm:text-5xl font-black italic tracking-widest text-[#070916] drop-shadow-[0_2px_0_rgba(255,255,255,0.75)]">
                  BOOYAH!
                </div>
                <div
                  dir={isAr ? 'rtl' : 'ltr'}
                  className="mt-1 text-sm sm:text-base font-black text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                >
                  {hud.roundTransitionText}
                </div>
                <div className="mt-1 flex items-center gap-6 font-mono text-2xl sm:text-3xl font-black text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
                  <span>{hud.alphaScore}</span>
                  <span className="text-white/75 text-lg">-</span>
                  <span>{hud.bravoScore}</span>
                </div>
              </div>
            </div>
          );
        }
        const isVictory = /نصر|فوز|victory|win|booyah/i.test(hud.roundTransitionText);
        return (
          <div className="fixed top-[28%] inset-x-0 flex flex-col items-center pointer-events-none z-[24]">
            {isVictory && (
              <div
                className="w-[min(86vw,540px)] py-1 text-center font-black text-base sm:text-xl tracking-wide text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(217,119,6,0) 0%, rgba(245,158,11,0.92) 22%, rgba(251,191,36,0.98) 50%, rgba(245,158,11,0.92) 78%, rgba(217,119,6,0) 100%)',
                }}
              >
                {isAr ? 'النصر' : 'VICTORY'}
              </div>
            )}
            <div
              className="w-[min(92vw,600px)] px-8 py-3 sm:py-4 flex flex-col items-center justify-center relative overflow-hidden border-y border-white/55 shadow-[0_8px_32px_rgba(0,0,0,0.55)]"
              style={{
                background:
                  'linear-gradient(108deg, rgba(0,149,255,0) 0%, rgba(0,149,255,0.88) 12%, rgba(0,149,255,0.92) 48.2%, rgba(255,255,255,0.95) 49.5%, rgba(255,255,255,0.95) 50.5%, rgba(255,106,0,0.92) 51.8%, rgba(255,106,0,0.88) 88%, rgba(255,106,0,0) 100%)',
              }}
            >
              <div
                dir={isAr ? 'rtl' : 'ltr'}
                className="text-xl sm:text-3xl font-black text-white tracking-wide drop-shadow-[0_3px_10px_rgba(0,0,0,0.7)]"
              >
                {hud.roundTransitionText}
              </div>
              {isVictory && (
                <div className="mt-1 flex items-center gap-6 font-mono text-2xl sm:text-3xl font-black text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
                  <span>{hud.alphaScore}</span>
                  <span className="text-white/60 text-lg">-</span>
                  <span>{hud.bravoScore}</span>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Team Quick-Chat Toast Banner */}
      {hud.teamPingText && (
        <div
          data-testid="hud-team-ping-toast"
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed top-[5.95rem] left-1/2 -translate-x-1/2 bg-[#0b1024]/92 border border-[#22d3ee]/80 rounded-lg px-3 py-1 flex items-center gap-1.5 text-[10px] font-extrabold text-[#e0f2fe] pointer-events-none z-[24] shadow-lg whitespace-nowrap"
        >
          <MessageSquare className="w-3 h-3 text-[#22d3ee] shrink-0" />
          {hud.teamPingSender && <span dir="ltr" className="text-[#fbbf24]">{hud.teamPingSender}</span>}
          {hud.teamPingSender && <span className="text-white/50">•</span>}
          <span>{hud.teamPingText}</span>
        </div>
      )}

      {/* Local Downed Overlay (waiting for 10s teammate revive) */}
      {hud.isLocalDowned && !hud.isLocalDead && (
        <div
          data-testid="hud-downed-banner"
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed top-14 left-1/2 -translate-x-1/2 bg-[#450a0a]/92 border border-[#fb923c] rounded-xl px-4 py-2 flex flex-col items-center gap-1 pointer-events-none z-[26] shadow-xl"
        >
          <div className="text-xs font-black text-[#fdba74]">
            {isAr ? 'مصاب — بانتظار الإحياء' : 'DOWNED — AWAITING REVIVE'}
          </div>
          {hud.reviveProgress01 > 0 && (
            <div className="w-36 h-2 rounded bg-black/70 overflow-hidden border border-white/25">
              <div
                className="h-full bg-[#34d399]"
                style={{ width: `${Math.round(hud.reviveProgress01 * 100)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Clean Death Overlay (zero blood) / Spectator Banner */}
      {hud.isLocalDead && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 bg-[#0b1024]/92 border border-[#ef4444]/65 rounded-xl px-5 py-2 flex flex-col items-center gap-0.5 pointer-events-none z-[26] shadow-xl">
          <div className="text-sm font-black tracking-wide text-[#f87171]">
            {isAr ? 'تم إقصاؤك' : 'ELIMINATED'}
          </div>
          <div className="text-[10px] text-white/75 font-bold">
            {isAr ? 'انتظر نهاية الجولة أو شاهد الفريق' : 'Waiting for next round'}
          </div>
        </div>
      )}
      {hud.isSpectating && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 rg-panel px-5 py-3 flex items-center gap-3 pointer-events-auto z-[25]">
          <Eye className="w-5 h-5 text-[#d4af37]" />
          <div>
            <div className="text-[10px] uppercase tracking-widest text-[#d4af37] font-extrabold">
              {isAr ? 'وضع المشاهدة' : 'SPECTATING'}
            </div>
            <div className="text-sm font-extrabold text-white">{hud.spectateTargetName}</div>
          </div>
          <button
            type="button"
            onClick={onCycleSpectator}
            className="rg-btn-gold h-8 px-3 rounded-lg text-xs font-extrabold cursor-pointer"
          >
            {isAr ? 'التالي' : 'Next'}
          </button>
        </div>
      )}

      {/* Top-Left Square Minimap (10Hz) + Squad Member Panel + Consumable Quick-Select Strip */}
      <div style={placeStyle('minimap')} className="pointer-events-auto z-[20] relative flex flex-col items-start gap-1">
        <div className="relative flex items-start">
          <div className="overflow-hidden rounded border border-white/40 bg-[#070916] shadow-lg pointer-events-none shrink-0 relative">
            <canvas
              ref={minimapCanvasRef}
              width={88}
              height={88}
              style={
                minimapMode === 'rotate'
                  ? { transform: `rotate(${hud.yawDeg}deg) scale(1.18)` }
                  : undefined
              }
              className="block w-[72px] h-[72px] sm:w-[86px] sm:h-[86px] transition-transform duration-100"
            />
            {hud.reconActive && (
              <div className="absolute bottom-0.5 inset-x-0.5 bg-[#083344]/90 border border-[#22d3ee]/70 text-[#67e8f9] text-[7.5px] font-mono font-black text-center leading-tight rounded-sm">
                {isAr ? 'رادار نشط' : 'RECON'}
              </div>
            )}
          </div>
          {!hud.isSpectating && (
            <div
              data-testid="hud-consumable-strip"
              className="absolute left-[calc(100%+5px)] top-0 flex flex-col items-stretch gap-0.5 bg-[#090d1a]/82 border border-white/25 rounded p-0.5 text-[8.5px] font-mono font-extrabold shadow-md"
            >
              {(
                [
                  { id: 'bandage', label: 'B', count: hud.bandages, activeCls: 'bg-[#10b981] text-[#052e16]' },
                  { id: 'medkit', label: 'M', count: hud.medkits, activeCls: 'bg-[#34d399] text-[#052e16]' },
                  { id: 'energy', label: 'E', count: hud.energyDrinks, activeCls: 'bg-[#fbbf24] text-[#451a03]' },
                ] as const
              ).map((c) => {
                const active = hud.activeConsumable === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    data-testid={`hud-cons-${c.id}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      playUiTone('select', true);
                      onInput({ selectConsumable: c.id });
                    }}
                    className={`px-1.5 py-0.5 rounded cursor-pointer touch-none leading-none whitespace-nowrap ${
                      active ? c.activeCls : 'text-white/85 hover:bg-white/10'
                    } ${c.count <= 0 ? 'opacity-40' : ''}`}
                  >
                    {c.label}:{c.count}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Free Fire Clash Squad 4-Row Squad Member List directly underneath minimap */}
        {hud.squadMembers && hud.squadMembers.length > 0 && (
          <div className="flex flex-col gap-[2px] w-[108px] sm:w-[126px] pointer-events-none select-none">
            {hud.squadMembers.map((m) => {
              const slotColors = ['#22d3ee', '#fbbf24', '#f472b6', '#a78bfa'];
              const badgeHex = slotColors[(m.slotNumber - 1) % slotColors.length];
              const hpPct = m.maxHp > 0 ? Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100)) : 0;
              return (
                <div
                  key={m.id}
                  className={`flex items-center gap-1 pr-1 rounded-sm overflow-hidden bg-gradient-to-r from-[#090d1a]/88 to-[#090d1a]/45 ${
                    !m.alive ? 'opacity-55' : ''
                  }`}
                >
                  <span
                    className="w-3.5 h-4 flex items-center justify-center text-[9px] font-black text-[#050506] shrink-0"
                    style={{ backgroundColor: badgeHex }}
                  >
                    {m.slotNumber}
                  </span>
                  <div className="flex-1 min-w-0 py-[1px]">
                    <div className="flex items-center justify-between gap-1 leading-none">
                      <span className="text-[8.5px] font-bold text-white truncate drop-shadow">
                        {m.name}
                      </span>
                      {m.kills > 0 && (
                        <span className="text-[8px] font-mono font-black text-[#bae6fd] shrink-0">
                          {m.kills}x
                        </span>
                      )}
                    </div>
                    <div className="mt-[1.5px] h-[2.5px] w-full bg-black/75 overflow-hidden rounded-full">
                      <div
                        className="h-full transition-[width] duration-150"
                        style={{
                          width: `${m.alive ? hpPct : 0}%`,
                          backgroundColor: m.isDowned ? '#ef4444' : '#ffffff',
                        }}
                      />
                    </div>
                  </div>
                  {!m.alive && (
                    <Skull className="w-2.5 h-2.5 text-[#facc15] shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Heal Channeling Progress & Blocked Warning */}
      {!hud.isSpectating && hud.isHealing && (
        <div
          data-testid="hud-heal-progress"
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed bottom-[4.3rem] left-1/2 -translate-x-1/2 bg-[#064e3b]/95 border border-[#34d399] rounded-lg px-3 py-1.5 w-44 pointer-events-none z-[26] shadow-lg"
        >
          <div className="flex items-center justify-between text-[10px] font-extrabold text-white mb-1">
            <span>{isAr ? 'جاري لف الضمادة...' : 'Applying Medkit...'}</span>
            <span className="font-mono text-[#6ee7b7]">{Math.round(hud.healProgress01 * 100)}%</span>
          </div>
          <div className="h-1.5 w-full bg-black/75 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#34d399] transition-[width] duration-75"
              style={{ width: `${Math.min(100, hud.healProgress01 * 100)}%` }}
            />
          </div>
        </div>
      )}
      {!hud.isSpectating && !hud.isHealing && hud.healBlockedReason && (
        <div
          data-testid="hud-heal-blocked"
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed bottom-[4.3rem] left-1/2 -translate-x-1/2 bg-[#1e1b0a]/95 border border-[#f59e0b] rounded-lg px-3 py-1 text-[10px] font-extrabold text-[#fbbf24] pointer-events-none z-[26] shadow-lg whitespace-nowrap"
        >
          {hud.healBlockedReason}
        </div>
      )}

      {/* Bottom-Center Clean Free Fire CS Vitals Bar (HP 200/200) */}
      {!hud.isSpectating && (
        <div style={placeStyle('vitals')} className="pointer-events-none z-[20]">
          <div className="flex flex-col gap-0.5 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
            {hud.armor > 0 && (
              <div className="flex items-center gap-1.5">
                <HelmetIcon className="w-3.5 h-3.5 text-[#f2cf66] shrink-0" />
                <VestIcon className="w-3.5 h-3.5 text-[#f2cf66] shrink-0" />
                <div className="w-32 sm:w-44 h-[3.5px] bg-black/70 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#fbbf24] transition-[width] duration-150"
                    style={{ width: `${Math.min(100, (hud.armor / hud.maxArmor) * 100)}%` }}
                  />
                </div>
              </div>
            )}
            {hud.ep > 0 && (
              <div className="flex items-center gap-2" data-testid="hud-ep-bar">
                <span className="text-[9px] font-mono font-black text-[#fbbf24] leading-none whitespace-nowrap drop-shadow" dir="ltr">
                  EP {hud.ep}/{hud.maxEp}
                </span>
                <div className="w-36 sm:w-48 h-[4px] bg-black/65 border border-[#fbbf24]/30 rounded-[2px] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#f59e0b] to-[#fde047] transition-[width] duration-150"
                    style={{ width: `${Math.min(100, (hud.ep / Math.max(1, hud.maxEp)) * 100)}%` }}
                  />
                </div>
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="text-[10px] sm:text-[11px] font-mono font-black text-white leading-none whitespace-nowrap drop-shadow" dir="ltr">
                HP {hud.hp}/{hud.maxHp}
                {hud.pendingHeal > 0 && (
                  <span className="text-[#fbbf24] ml-1">+{hud.pendingHeal}</span>
                )}
              </span>
              <div className="w-40 sm:w-56 h-[6.5px] sm:h-[7.5px] bg-black/65 border border-white/25 rounded-[2px] overflow-hidden relative">
                {hud.pendingHeal > 0 && (
                  <div
                    className="h-full bg-[#d4af37]/80 absolute inset-y-0 left-0"
                    style={{
                      width: `${Math.min(100, ((hud.hp + hud.pendingHeal) / hud.maxHp) * 100)}%`,
                    }}
                  />
                )}
                <div
                  className="h-full bg-white relative transition-[width] duration-150"
                  style={{ width: `${Math.min(100, (hud.hp / hud.maxHp) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Controls when Alive */}
      {!hud.isSpectating && (
        <div className="z-[30] relative">
          {/* Top-Right Weapon Selector & Ammo Box + Fixed Horizontal Crate Loot Strip */}
          <div
            style={{
              position: 'fixed',
              left: `${layout.weapon_switch.xPct}%`,
              top: `max(40px, ${layout.weapon_switch.yPct}%)`,
              transform: `translate(-50%, 0) scale(${layout.weapon_switch.scale})`,
              transformOrigin: 'top center',
              opacity: layout.weapon_switch.opacity,
            }}
            className="w-[154px] sm:w-[178px] z-[30] select-none flex flex-col gap-1"
          >
            <div className="bg-[#0b1024]/92 border border-[#3b82f6]/50 text-white rounded overflow-hidden shadow-lg">
              {/* Upper Main Active Weapon or Unarmed/Melee Area */}
              <div className="px-2 pt-1 pb-1">
                {hud.isUnarmed ? (
                  <div className="flex items-center justify-between gap-1.5 min-h-[42px]">
                    <div className="min-w-0 leading-tight">
                      <div className="text-xs sm:text-sm font-black text-[#fbbf24] truncate">
                        {meleeLabel}
                      </div>
                      <div className="text-[10px] font-extrabold text-[#34d399] leading-tight">
                        {isAr ? '+22% سرعة' : '+22% Speed'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-testid="hud-switch-btn"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          playUiTone('select', true);
                          onInput({ switchWeaponQueued: true });
                        }}
                        className="px-1.5 py-0.5 rounded bg-[#3b82f6]/25 border border-[#60a5fa]/60 text-[9px] font-extrabold text-white cursor-pointer whitespace-nowrap"
                      >
                        {isAr ? 'تبديل' : 'SWAP'}
                      </button>
                      <span className="text-base font-mono font-black text-white">∞</span>
                      <FistIcon className="w-6 h-6 text-[#fbbf24]" />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="min-w-0 leading-none">
                        <div className="font-mono font-black tracking-tight flex items-baseline gap-0.5">
                          <span className="text-lg sm:text-2xl text-white">
                            {hud.isReloading ? '..' : hud.ammoInMag}
                          </span>
                          <span className="text-[11px] sm:text-xs text-[#93c5fd] font-bold">
                            /{hud.reserveAmmo}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1">
                          <button
                            type="button"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              playUiTone('select', true);
                              onInput({ reloadQueued: true });
                            }}
                            className="min-h-[24px] px-1.5 py-0.5 rounded bg-[#f59e0b]/15 border border-[#f59e0b]/45 text-[9px] font-extrabold text-[#fbbf24] hover:text-white cursor-pointer leading-tight tracking-normal whitespace-nowrap"
                          >
                            {hud.isReloading
                              ? isAr ? 'جاري...' : 'Reload...'
                              : isAr ? 'تلقيم' : 'Reload'}
                          </button>
                          <button
                            type="button"
                            data-testid="hud-switch-btn"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              playUiTone('select', true);
                              onInput({ switchWeaponQueued: true });
                            }}
                            className="min-h-[24px] px-1.5 py-0.5 rounded bg-[#3b82f6]/25 border border-[#60a5fa]/60 text-[9px] font-extrabold text-white cursor-pointer leading-tight whitespace-nowrap"
                          >
                            {isAr ? 'تبديل' : 'SWAP'}
                          </button>
                        </div>
                      </div>

                      <WeaponGlyph
                        weaponId={weapon.id}
                        className="w-[62px] sm:w-[80px] h-6 sm:h-7 text-white shrink-0"
                      />
                    </div>

                    {/* Crisp solid White magazine fill bar */}
                    <div className="mt-1 h-[3.5px] sm:h-[4px] w-full bg-[#070916]/90 overflow-hidden rounded-full">
                      <div
                        className="h-full bg-white transition-[width] duration-100"
                        style={{ width: `${magPct}%` }}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* EXACTLY 3 Clickable Slots: 2 Switchable Guns + 1 Fist/Melee Speed Slot */}
              <div className="grid grid-cols-3 border-t border-white/25">
                {[0, 1].map((slotPos) => {
                  const slot = slotsData[slotPos];
                  if (!slot) {
                    return (
                      <button
                        key={`empty-gun-${slotPos}`}
                        type="button"
                        disabled
                        className="h-[34px] sm:h-[40px] px-1 pt-1 pb-1 flex items-center justify-center border-r border-white/20 bg-[#070916]/45 text-white/30 text-[10px]"
                      >
                        —
                      </button>
                    );
                  }
                  const wDef = WEAPON_CATALOG[slot.index] ?? WEAPON_CATALOG[0];
                  const isActive = !hud.isUnarmed && slot.index === hud.weaponIndex;
                  const fillPct =
                    slot.magSize > 0 ? Math.min(100, (slot.ammoInMag / slot.magSize) * 100) : 0;

                  return (
                    <button
                      key={`wslot-${slot.index}`}
                      type="button"
                      aria-label={isAr ? wDef.nameAr : wDef.nameEn}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        onInput({ selectWeaponIndex: slot.index });
                      }}
                      className={`h-[34px] sm:h-[40px] px-1 pt-0.5 pb-1 flex flex-col justify-between cursor-pointer relative border-r border-white/20 ${
                        isActive
                          ? 'bg-[#1e1b4b]/95 shadow-[inset_0_0_0_1px_#fbbf24]'
                          : 'bg-[#070916]/65 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex-1 flex items-center justify-center overflow-hidden">
                        <WeaponGlyph
                          weaponId={wDef.id}
                          className="w-9 sm:w-11 h-3.5 sm:h-4 text-white -rotate-12"
                        />
                      </div>
                      <div className="w-full space-y-0.5">
                        <div className="text-[9px] font-mono font-black text-white leading-none text-left drop-shadow">
                          {slot.reserveAmmo}
                        </div>
                        <div className="h-[2.5px] w-full bg-[#070916] overflow-hidden">
                          <div
                            className={isActive ? 'h-full bg-[#fbbf24]' : 'h-full bg-[#60a5fa]'}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}

                {/* Dedicated Slot 3: Fist / Melee (+22% Fast Sprint) */}
                <button
                  key="slot-fist-melee"
                  type="button"
                  data-testid="hud-slot-fist"
                  aria-label={meleeLabel}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onInput({ selectUnarmed: true });
                  }}
                  className={`h-[34px] sm:h-[40px] px-1 pt-0.5 pb-1 flex flex-col justify-between cursor-pointer relative ${
                    hud.isUnarmed
                      ? 'bg-[#064e3b]/95 shadow-[inset_0_0_0_1.5px_#34d399]'
                      : 'bg-[#070916]/65 hover:bg-white/10'
                  }`}
                >
                  <div className="flex-1 flex items-center justify-center">
                    <FistIcon
                      className={`w-5 h-5 ${hud.isUnarmed ? 'text-[#34d399]' : 'text-white'}`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[8px] font-mono font-bold leading-none">
                    <span className="text-white">∞</span>
                    <span className={hud.isUnarmed ? 'text-[#6ee7b7]' : 'text-[#34d399]/80'}>
                      +22%
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Interactive Horizontal Crate Loot Strip directly underneath weapon box */}
            {hud.lootNearbyItems && hud.lootNearbyItems.length > 0 && (
              <div
                data-testid="hud-crate-strip"
                dir={isAr ? 'rtl' : 'ltr'}
                className="flex items-stretch gap-1 pointer-events-auto"
              >
                {hud.lootNearbyItems.map((item) => {
                  const lootWeapon =
                    item.weaponIndex !== undefined ? WEAPON_CATALOG[item.weaponIndex] : null;
                  return (
                    <button
                      key={`${item.crateId}-${item.kind}`}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        onInput({ lootQueued: true, lootItemKind: item.kind });
                      }}
                      className="flex-1 min-w-0 h-10 rounded bg-[#0b1024]/92 border border-[#f59e0b]/65 hover:border-[#fbbf24] px-1 py-0.5 flex flex-col items-center justify-between text-white cursor-pointer shadow"
                    >
                      {item.kind === 'weapon' && lootWeapon ? (
                        <WeaponGlyph weaponId={lootWeapon.id} className="w-9 h-4 text-[#fbbf24]" />
                      ) : item.kind === 'ammo' ? (
                        <Crosshair className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
                      ) : item.bonusKind === 'medkit' ? (
                        <Heart className="w-3.5 h-3.5 text-[#34d399] shrink-0" />
                      ) : (
                        <Shield className="w-3.5 h-3.5 text-[#c084fc] shrink-0" />
                      )}
                      <span className="text-[8px] font-bold truncate max-w-full leading-none">
                        {item.countText ?? (isAr ? item.labelAr : item.labelEn)}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onInput({ lootQueued: true, lootItemKind: 'all' });
                  }}
                  className="px-1.5 h-10 rounded rg-btn-gold flex flex-col items-center justify-center shrink-0 cursor-pointer"
                  aria-label={isAr ? 'أخذ الكل' : 'Loot All'}
                >
                  <PackageOpen className="w-3.5 h-3.5" />
                  <span className="text-[8px] font-extrabold leading-none">
                    {isAr ? 'الكل' : 'ALL'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Virtual Joystick (comfortable palm zone + large responsive grab knob) */}
          <div
            ref={joyRingRef}
            style={placeStyle('joystick')}
            onPointerDown={onJoyDown}
            onPointerMove={onJoyMove}
            onPointerUp={onJoyUp}
            onPointerCancel={onJoyUp}
            className="w-26 h-26 sm:w-28 sm:h-28 rounded-full bg-[#0b1024]/65 border-2 border-[#3b82f6]/65 flex items-center justify-center touch-none cursor-pointer z-[30] transition-colors duration-75"
          >
            <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-full border border-white/25 flex items-center justify-center pointer-events-none">
              <div
                ref={knobRef}
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#fbbf24] border-2 border-white shadow-lg pointer-events-none"
              />
            </div>
          </div>

          {/* Primary Right Fire-Stick (compact Free-Fire proportion + smooth drag-to-aim) */}
          <div
            data-testid="hud-fire-btn"
            style={placeStyle('fire')}
            onPointerDown={(e) => handleFireStickDown(e, 'right', 28)}
            onPointerMove={handleFireStickMove}
            onPointerUp={handleFireStickUp}
            onPointerCancel={handleFireStickUp}
            className="w-21 h-21 rounded-full bg-[#0b0b0d]/35 border-2 border-[#d4af37]/60 flex items-center justify-center touch-none cursor-pointer z-[30]"
            aria-label={isAr ? 'إطلاق وتصويب' : 'Fire and Aim'}
          >
            <div
              ref={fireKnobRef}
              className="w-15 h-15 rounded-full flex flex-col items-center justify-center gap-0.5 pointer-events-none border-2 border-white/95 shadow-lg bg-gradient-to-b from-[#fbbf24] via-[#f59e0b] to-[#d97706] text-[#050506]"
            >
              <BulletFireIcon className="w-6.5 h-6.5 text-[#050506]" />
              <span className="text-[9px] font-black text-[#050506] leading-none">
                {hud.isGlooPreviewing ? (isAr ? 'وضع' : 'PLACE') : isAr ? 'إطلاق' : 'FIRE'}
              </span>
            </div>
          </div>

          {/* Secondary Left Fire-Stick (aim & fire while scoped) */}
          <div
            style={placeStyle('fire_left')}
            onPointerDown={(e) => handleFireStickDown(e, 'left', 24)}
            onPointerMove={handleFireStickMove}
            onPointerUp={handleFireStickUp}
            onPointerCancel={handleFireStickUp}
            className="w-16 h-16 rounded-full bg-[#0b0b0d]/40 border border-white/50 flex items-center justify-center touch-none cursor-pointer z-[30]"
            aria-label={isAr ? 'إطلاق يسار' : 'Left Fire'}
          >
            <div
              ref={fireLeftKnobRef}
              className="w-11 h-11 rounded-full bg-[#0b1024]/92 border-2 border-[#f2cf66] flex items-center justify-center pointer-events-none shadow-lg"
            >
              <BulletFireIcon className="w-5 h-5 text-white -rotate-45" />
            </div>
          </div>

          {/* Scope / Telescope Toggle Button */}
          <button
            type="button"
            data-testid="hud-aim-btn"
            style={placeStyle('aim')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('select', true);
              onInput({ isAiming: !hud.isAiming });
            }}
            className={`w-12 h-12 rounded-full flex flex-col items-center justify-center gap-0.5 border-2 cursor-pointer touch-none z-[30] shadow-md ${
              hud.isAiming
                ? 'bg-[#0095ff] text-white border-white shadow-[0_0_12px_rgba(0,149,255,0.65)]'
                : 'bg-[#090d1a]/72 text-white border-white/55'
            }`}
            aria-label={isAr ? 'سكوب' : 'Scope'}
          >
            <ScopeLensIcon className="w-5 h-5" />
            {hud.isAiming && (
              <span className="text-[8px] font-mono font-extrabold leading-none">
                {getZoomLabel(hud.scopeType)}
              </span>
            )}
          </button>

          {/* Active Character Skill Button (Clash Squad Character Skill beside Scope) */}
          <button
            type="button"
            data-testid="hud-skill-btn"
            disabled={hud.skillCooldownLeftSec > 0 && hud.skillActiveLeftSec <= 0}
            style={{
              position: 'fixed',
              left: `calc(${layout.aim.xPct}% - ${Math.round(56 * layout.aim.scale)}px)`,
              top: `${layout.aim.yPct}%`,
              transform: `translate(-50%, -50%) scale(${layout.aim.scale})`,
              opacity: layout.aim.opacity,
              borderColor:
                hud.skillActiveLeftSec > 0
                  ? '#ffffff'
                  : hud.skillCooldownLeftSec > 0
                    ? 'rgba(255,255,255,0.28)'
                    : hud.skillAccentHex || '#38bdf8',
              boxShadow:
                hud.skillActiveLeftSec > 0 || hud.skillCooldownLeftSec <= 0
                  ? `0 0 12px ${hud.skillAccentHex || '#38bdf8'}66`
                  : undefined,
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              if (hud.skillCooldownLeftSec > 0 && hud.skillActiveLeftSec <= 0) return;
              playUiTone('perk', true);
              onInput({ skillQueued: true });
            }}
            className={`w-12 h-12 rounded-full flex flex-col items-center justify-center gap-0.5 border-2 cursor-pointer touch-none z-[30] transition-transform active:scale-95 ${
              hud.skillActiveLeftSec > 0
                ? 'bg-[#0c1d36]/95 text-white'
                : hud.skillCooldownLeftSec > 0
                  ? 'bg-[#090d1a]/75 text-white/45 cursor-not-allowed'
                  : 'bg-[#090d1a]/90 text-white'
            }`}
            aria-label={isAr ? hud.skillNameAr : hud.skillNameEn}
            title={isAr ? hud.skillNameAr : hud.skillNameEn}
          >
            <Zap
              className="w-4 h-4 shrink-0"
              style={{
                color:
                  hud.skillCooldownLeftSec > 0 && hud.skillActiveLeftSec <= 0
                    ? 'rgba(255,255,255,0.45)'
                    : hud.skillAccentHex || '#38bdf8',
              }}
            />
            <span className="text-[8px] font-mono font-black leading-none tabular-nums">
              {hud.skillActiveLeftSec > 0
                ? `${Math.ceil(hud.skillActiveLeftSec)}s`
                : hud.skillCooldownLeftSec > 0
                  ? `${Math.ceil(hud.skillCooldownLeftSec)}s`
                  : isAr
                    ? hud.skillNameAr.split(' ')[0]
                    : hud.skillNameEn.split(' ')[0]}
            </span>
          </button>

          {/* Jump (Free Fire CS crisp dark circle + white silhouette) */}
          <button
            type="button"
            style={placeStyle('jump')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('select', true);
              onInput({ jumpQueued: true, isProne: false, isCrouching: false });
            }}
            className="w-11.5 h-11.5 rounded-full bg-[#090d1a]/72 border-2 border-white/60 shadow-[0_2px_10px_rgba(0,0,0,0.65)] flex items-center justify-center cursor-pointer touch-none z-[30] active:bg-[#0095ff] active:scale-95 transition-transform"
            aria-label="Jump"
          >
            <JumpPersonIcon className="w-6 h-6 text-white" />
          </button>

          {/* Crouch (Free Fire CS crisp dark circle + white silhouette) */}
          <button
            type="button"
            style={placeStyle('crouch')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('select', true);
              const nextCrouch = !hud.isCrouching;
              onInput({ isCrouching: nextCrouch, ...(nextCrouch ? { isProne: false } : {}) });
            }}
            className={`w-11.5 h-11.5 rounded-full flex items-center justify-center border-2 shadow-[0_2px_10px_rgba(0,0,0,0.65)] cursor-pointer touch-none z-[30] active:scale-95 transition-transform ${
              hud.isCrouching
                ? 'bg-[#0095ff] text-white border-white shadow-[0_0_12px_rgba(0,149,255,0.65)]'
                : 'bg-[#090d1a]/72 text-white border-white/60'
            }`}
            aria-label="Crouch"
          >
            <CrouchPersonIcon className="w-6 h-6" />
          </button>

          {/* Prone (انبطاح) beside Crouch — zero change to existing HUD sliders/layout schema */}
          <button
            type="button"
            data-testid="hud-prone-btn"
            style={{
              position: 'fixed',
              left: `calc(${layout.crouch.xPct}% - ${Math.round(54 * layout.crouch.scale)}px)`,
              top: `${layout.crouch.yPct}%`,
              transform: `translate(-50%, -50%) scale(${layout.crouch.scale})`,
              opacity: layout.crouch.opacity,
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('select', true);
              const nextProne = !hud.isProne;
              onInput({ isProne: nextProne, ...(nextProne ? { isCrouching: false } : {}) });
            }}
            className={`w-11 h-11 rounded-full flex items-center justify-center border-2 shadow-[0_2px_10px_rgba(0,0,0,0.65)] cursor-pointer touch-none z-[30] active:scale-95 transition-transform ${
              hud.isProne
                ? 'bg-[#0095ff] text-white border-white shadow-[0_0_12px_rgba(0,149,255,0.65)]'
                : 'bg-[#090d1a]/72 text-white border-white/60'
            }`}
            aria-label={isAr ? 'انبطاح' : 'Prone'}
          >
            <PronePersonIcon className="w-6.5 h-5" />
          </button>

          {/* Reload */}
          <button
            type="button"
            style={placeStyle('reload')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('select', true);
              onInput({ reloadQueued: true });
            }}
            className="w-10 h-10 rounded-full bg-[#090d1a]/75 border border-white/55 flex items-center justify-center cursor-pointer touch-none z-[30] active:scale-95"
            aria-label="Reload"
          >
            <RefreshCw className={`w-4 h-4 text-white ${hud.isReloading ? 'animate-spin text-[#29b6f6]' : ''}`} />
          </button>

          {/* Medkit Heal Button (Dedicated HUD Heal + Channeling + Cooldown) */}
          <button
            type="button"
            data-testid="hud-heal-btn"
            style={placeStyle('heal')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onInput({ healQueued: true });
            }}
            className={`w-11.5 h-11.5 sm:w-12 sm:h-12 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer touch-none z-[30] border-2 shadow-md ${
              hud.isHealing
                ? 'bg-[#059669] text-white border-[#a7f3d0]'
                : hud.healCooldownSec > 0
                  ? 'bg-[#0b1024]/75 text-[#94a3b8] border-white/25'
                  : hud.hp < hud.maxHp
                    ? 'bg-[#0b1024]/94 text-[#34d399] border-[#34d399]'
                    : 'bg-[#0b1024]/85 text-[#94a3b8] border-white/35'
            }`}
            aria-label={isAr ? 'علاج' : 'Medkit'}
          >
            {hud.activeConsumable === 'energy' ? (
              <Zap className="w-4.5 h-4.5 shrink-0 text-[#fbbf24]" />
            ) : (
              <Cross className="w-4.5 h-4.5 shrink-0" />
            )}
            <span className="text-[7.5px] font-mono font-extrabold leading-none">
              {hud.isHealing
                ? `${Math.round(hud.healProgress01 * 100)}%`
                : hud.healCooldownSec > 0
                  ? `${hud.healCooldownSec.toFixed(1)}s`
                  : hud.activeConsumable === 'bandage'
                    ? `+20(${hud.bandages})`
                    : hud.activeConsumable === 'energy'
                      ? `E(${hud.energyDrinks})`
                      : `+100(${hud.medkits})`}
            </span>
          </button>

          {/* Hold Run Button (+30% Speed Boost while held; also supports swipe-from-joystick) */}
          <button
            ref={runBtnRef}
            type="button"
            data-testid="hud-run-btn"
            style={placeStyle('run')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('sprint_lock', true);
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              onInput({ isRunningHold: true, isProne: false, isCrouching: false });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              onInput({ isRunningHold: false });
            }}
            onPointerCancel={() => {
              onInput({ isRunningHold: false });
            }}
            onPointerLeave={(e) => {
              if (e.buttons === 0) onInput({ isRunningHold: false });
            }}
            className={`w-12 h-12 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer touch-none z-[30] border-2 shadow-md ${
              hud.isRunningHold
                ? 'bg-[#0095ff] text-white border-white shadow-[0_0_12px_rgba(0,149,255,0.7)]'
                : 'bg-[#090d1a]/78 text-[#38bdf8] border-[#38bdf8]/80'
            }`}
            aria-label={isAr ? 'جري (+30%)' : 'Run (+30%)'}
          >
            <Wind className="w-4.5 h-4.5 shrink-0" />
            <span className="text-[7px] font-extrabold leading-none">
              {isAr ? 'جري' : 'RUN'}
            </span>
          </button>

          {/* Sprint Lock Button (Auto-Run; tap OR drag thumb across from joystick) */}
          <button
            ref={sprintBtnRef}
            type="button"
            data-testid="hud-sprint-btn"
            style={placeStyle('sprint')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('sprint_lock', true);
              onInput({ sprintToggleQueued: true, isProne: false, isCrouching: false });
            }}
            className={`w-11 h-11 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer touch-none z-[30] border-2 shadow-md ${
              hud.isSprintLocked
                ? 'bg-[#0095ff] text-white border-white shadow-[0_0_12px_rgba(0,149,255,0.7)]'
                : 'bg-[#090d1a]/78 text-white border-white/60'
            }`}
            aria-label={isAr ? 'قفل الركض' : 'Sprint Lock'}
          >
            <Footprints className="w-4 h-4 shrink-0" />
            <span className="text-[7px] font-extrabold leading-none">
              {isAr ? 'قفل' : 'LOCK'}
            </span>
          </button>

          {/* In-Match Emote Button + Quick Emote Picker */}
          <button
            type="button"
            data-testid="hud-emote-btn"
            style={placeStyle('emote')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('select', true);
              setEmoteMenuOpen((v) => !v);
            }}
            className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer touch-none z-[30] border-2 shadow-md ${
              emoteMenuOpen || hud.activeEmoteId
                ? 'bg-[#fbbf24] text-[#070916] border-white'
                : 'bg-[#0b1024]/90 text-[#fbbf24] border-[#3b82f6]/70'
            }`}
            aria-label={isAr ? 'حركة' : 'Emote'}
          >
            <Smile className="w-4.5 h-4.5" />
          </button>

          {emoteMenuOpen && (
            <div
              data-testid="hud-emote-picker"
              dir={isAr ? 'rtl' : 'ltr'}
              className="fixed left-1/2 top-[4.5rem] -translate-x-1/2 rg-panel px-2.5 py-1.5 rounded-xl border border-[#fbbf24] flex items-center gap-1.5 z-[38] pointer-events-auto shadow-xl"
            >
              {EMOTE_CATALOG.map((em) => (
                <button
                  key={em.id}
                  type="button"
                  data-testid={`hud-emote-${em.id}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    playUiTone('select', true);
                    onInput({ emoteId: em.id as EmoteId });
                    setEmoteMenuOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#111833] hover:bg-[#fbbf24] hover:text-[#070916] border border-[#3b82f6]/45 text-[10px] font-extrabold text-white cursor-pointer whitespace-nowrap transition-colors"
                >
                  {isAr ? em.nameAr : em.nameEn}
                </button>
              ))}
            </div>
          )}

          {/* Gloo Wall (Unlimited ∞ Charges + Preview Toggle / Confirm + Max-4 Active Indicator) */}
          <button
            type="button"
            style={placeStyle('gloo')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('select', true);
              onInput({ glooQueued: true });
            }}
            className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer touch-none z-[30] border-2 ${
              hud.isGlooPreviewing
                ? 'bg-[#f59e0b] text-[#070916] border-white'
                : 'bg-[#0b1024]/88 border-[#8b5cf6]/70 text-white'
            }`}
            aria-label="Gloo Wall"
          >
            <Shield
              className={`w-4 h-4 shrink-0 ${
                hud.isGlooPreviewing ? 'text-[#070916]' : 'text-[#c084fc]'
              }`}
            />
            <span className="text-[11px] font-mono font-black leading-none">
              {hud.unlimitedGloo ? '∞' : hud.glooCharges}
            </span>
            <span
              className={`text-[8px] font-mono font-bold leading-none whitespace-nowrap ${
                hud.isGlooPreviewing ? 'text-[#070916]/85' : 'text-[#fbbf24]'
              }`}
              title={isAr ? 'الجدران النشطة على الأرض (الحد 4)' : 'Active walls (max 4)'}
            >
              {hud.activeGlooCount}/4
            </span>
          </button>

          {/* Smart Fast-Gloo 1-Tap Toggle Chip beside Gloo Button */}
          <button
            type="button"
            data-testid="hud-fast-gloo-btn"
            style={{
              position: 'fixed',
              left: `calc(${layout.gloo.xPct}% + ${Math.round(30 * layout.gloo.scale)}px)`,
              top: `calc(${layout.gloo.yPct}% - ${Math.round(22 * layout.gloo.scale)}px)`,
              transform: `translate(-50%, -50%) scale(${layout.gloo.scale})`,
              opacity: layout.gloo.opacity,
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              playUiTone('select', true);
              onInput({ toggleFastGlooQueued: true });
            }}
            className={`w-7 h-7 rounded-full flex items-center justify-center border cursor-pointer touch-none z-[31] shadow-md ${
              hud.fastGlooEnabled
                ? 'bg-[#fbbf24] text-[#070916] border-white'
                : 'bg-[#0b1024]/90 text-[#c084fc] border-[#8b5cf6]/65'
            }`}
            aria-label={isAr ? 'جلو سريع' : 'Fast Gloo'}
            title={isAr ? 'تفعيل الجلو السريع بنقرة واحدة' : '1-Tap Fast Gloo'}
          >
            <Zap className="w-3.5 h-3.5" />
          </button>

          {/* Compact Gloo Preview Confirm / Cancel Strip */}
          {hud.isGlooPreviewing && (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              className="fixed left-1/2 top-[4.5rem] -translate-x-1/2 rg-panel px-3 py-1 flex items-center gap-2 z-[35] pointer-events-auto border border-[#f59e0b] rounded-lg"
            >
              <Shield className="w-3.5 h-3.5 text-[#fbbf24] shrink-0" />
              <span className="text-[11px] font-extrabold text-white whitespace-nowrap">
                {isAr
                  ? `معاينة الجدار (${hud.activeGlooCount}/4)`
                  : `Gloo Preview (${hud.activeGlooCount}/4)`}
              </span>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onInput({ glooQueued: true });
                }}
                className="rg-btn-gold h-6 px-2.5 rounded text-[10px] font-extrabold cursor-pointer whitespace-nowrap"
              >
                {isAr ? 'تأكيد' : 'PLACE'}
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onInput({ glooCancelQueued: true });
                }}
                className="rg-btn-dark h-6 px-2 rounded text-[10px] font-bold text-white cursor-pointer whitespace-nowrap"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          )}
          {/* Compact Team Quick-Chat & Frag Grenade Action Pair (clear of weapon card & score bar) */}
          <div className="fixed right-[156px] sm:right-[188px] top-[52px] flex items-center gap-1 z-[32] pointer-events-auto">
            <button
              type="button"
              data-testid="hud-quickchat-btn"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setQuickChatOpen((v) => !v);
                setEmoteMenuOpen(false);
              }}
              className={`w-9 h-9 rounded-lg flex items-center justify-center border shadow-md cursor-pointer ${
                quickChatOpen
                  ? 'bg-[#22d3ee] text-[#070916] border-white'
                  : 'bg-[#0b1024]/90 text-[#67e8f9] border-[#22d3ee]/70'
              }`}
              aria-label={isAr ? 'رسائل الفريق' : 'Team Quick-Chat'}
            >
              <MessageSquare className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="hud-grenade-btn"
              disabled={hud.grenades <= 0}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                if (hud.grenades > 0) onInput({ grenadeQueued: true });
              }}
              className={`relative w-9 h-9 rounded-lg flex items-center justify-center border shadow-md cursor-pointer ${
                hud.grenades > 0
                  ? 'bg-[#0b1024]/90 text-[#fb923c] border-[#fb923c]/80 active:scale-95'
                  : 'bg-[#0b1024]/55 text-white/35 border-white/20 cursor-not-allowed'
              }`}
              aria-label={isAr ? 'قنبلة' : 'Grenade'}
            >
              <Bomb className="w-4 h-4" />
              <span className="absolute -bottom-1 -right-1 px-1 rounded bg-[#7c2d12] text-[8px] font-mono font-black text-[#fed7aa] leading-tight">
                {hud.grenades}
              </span>
            </button>
          </div>

          {quickChatOpen && (
            <div
              data-testid="hud-quickchat-picker"
              dir={isAr ? 'rtl' : 'ltr'}
              className="fixed left-1/2 top-[5.8rem] -translate-x-1/2 rg-panel px-2 py-1.5 rounded-xl border border-[#22d3ee] flex items-center gap-1.5 z-[38] pointer-events-auto shadow-xl"
            >
              {[
                { ar: 'عدو أمامي', en: 'Enemy ahead' },
                { ar: 'أحتاج علاج', en: 'Need heal' },
                { ar: 'لوت هنا', en: 'Loot here' },
                { ar: 'غادر المنطقة', en: 'Leave zone' },
              ].map((item, idx) => (
                <button
                  key={item.en}
                  type="button"
                  data-testid={`hud-quickchat-msg-${idx}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onInput({ teamPingMsg: isAr ? item.ar : item.en });
                    setQuickChatOpen(false);
                  }}
                  className="px-2 py-1 rounded-lg bg-[#0c1b30] hover:bg-[#22d3ee] hover:text-[#070916] border border-[#22d3ee]/45 text-[10px] font-extrabold text-white cursor-pointer whitespace-nowrap"
                >
                  {isAr ? item.ar : item.en}
                </button>
              ))}
            </div>
          )}

          {/* Contextual Interact Prompts (Door [F], Loot [E], Revive [B]) */}
          {(hud.nearbyDoorOpen !== null || hud.hasNearbyLoot || Boolean(hud.nearDownedTeammateId)) && (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              className="fixed left-1/2 bottom-[20%] -translate-x-1/2 flex items-center gap-2 z-[34] pointer-events-auto"
            >
              {hud.nearDownedTeammateId && (
                <button
                  type="button"
                  data-testid="hud-revive-btn"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onInput({ isRevivingHold: true });
                  }}
                  onPointerUp={() => onInput({ isRevivingHold: false })}
                  onPointerCancel={() => onInput({ isRevivingHold: false })}
                  onPointerLeave={() => onInput({ isRevivingHold: false })}
                  className="px-3 h-9 rounded-lg bg-[#064e3b]/95 border-2 border-[#34d399] text-white flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap"
                >
                  <HeartHandshake className="w-4 h-4 text-[#6ee7b7] shrink-0" />
                  <span className="text-[11px] font-extrabold">
                    {isAr ? `إحياء ${hud.nearDownedTeammateName}` : `Revive ${hud.nearDownedTeammateName}`}
                    {hud.reviveProgress01 > 0 && ` ${Math.round(hud.reviveProgress01 * 100)}%`}
                  </span>
                </button>
              )}
              {hud.nearbyDoorOpen !== null && (
                <button
                  type="button"
                  data-testid="hud-door-btn"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onInput({ doorInteractQueued: true });
                  }}
                  className="px-3 h-9 rounded-lg bg-[#0b1024]/92 border-2 border-[#fbbf24] text-white flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap"
                >
                  <DoorOpen className="w-4 h-4 text-[#fbbf24] shrink-0" />
                  <span className="text-[11px] font-extrabold">
                    {hud.nearbyDoorOpen
                      ? isAr ? 'إغلاق الباب [F]' : 'Close Door [F]'
                      : isAr ? 'فتح الباب [F]' : 'Open Door [F]'}
                  </span>
                </button>
              )}
              {hud.hasNearbyLoot && (
                <button
                  type="button"
                  data-testid="hud-loot-btn"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    onInput({ lootQueued: true, lootItemKind: 'all' });
                  }}
                  className="px-3 h-9 rounded-lg bg-[#0b1024]/92 border-2 border-[#34d399] text-white flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap"
                >
                  <PackageOpen className="w-4 h-4 text-[#34d399] shrink-0" />
                  <span className="text-[11px] font-extrabold">
                    {isAr ? 'التقاط [E]' : 'Pick Up [E]'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
