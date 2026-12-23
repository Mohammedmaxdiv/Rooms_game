import { useEffect, useRef } from 'react';
import {
  Crosshair,
  Eye,
  Heart,
  PackageOpen,
  Pause,
  RefreshCw,
  Shield,
  Volume2,
} from 'lucide-react';
import { MatchHudSnapshot, MatchInputState } from '../game/MatchEngine';
import { HudControlId, HudControlPlacement } from '../storage/hudLayoutStore';
import { Language, VoiceMode } from '../types/lobby';
import { WEAPON_CATALOG } from '../weapons/weaponCatalog';
import {
  CrouchPersonIcon,
  FistIcon,
  HelmetIcon,
  JumpPersonIcon,
  VestIcon,
  WeaponGlyph,
} from './WeaponGlyph';

interface MatchHudProps {
  hud: MatchHudSnapshot;
  layout: Record<HudControlId, HudControlPlacement>;
  lang: Language;
  voiceMode: VoiceMode;
  onInput: (patch: Partial<MatchInputState>) => void;
  onLookDelta: (dx: number, dy: number) => void;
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

function getZoomLabel(scopeFov: number): string {
  if (scopeFov <= 20) return 'x8';
  if (scopeFov <= 28) return 'x4';
  if (scopeFov <= 36) return 'x3';
  return 'x2';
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
    <div className="relative w-[min(46vw,430px)] h-7 overflow-hidden select-none bg-[#070916]/70 border-x border-b border-[#3b82f6]/25">
      {/* Subtle fading hairline track */}
      <div
        className="absolute inset-x-0 top-1.5 h-[1px]"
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

export function MatchHud({
  hud,
  layout,
  lang,
  voiceMode,
  onInput,
  onLookDelta,
  onPause,
  onCycleSpectator,
}: MatchHudProps) {
  const isAr = lang === 'ar';
  const joystickRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const lookRef = useRef<{ id: number; lastX: number; lastY: number } | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Joystick-style drag-to-aim Fire buttons (zero React re-render during drag!)
  const fireKnobRef = useRef<HTMLDivElement | null>(null);
  const fireLeftKnobRef = useRef<HTMLDivElement | null>(null);
  const fireStickRef = useRef<{
    id: number;
    side: 'right' | 'left';
    cx: number;
    cy: number;
    lastX: number;
    lastY: number;
    tiltX: number;
    tiltY: number;
    maxR: number;
  } | null>(null);
  const fireRafRef = useRef<number>(0);

  const onLookDeltaRef = useRef(onLookDelta);
  onLookDeltaRef.current = onLookDelta;

  useEffect(() => {
    return () => {
      cancelAnimationFrame(fireRafRef.current);
    };
  }, []);

  const stopFireStickLoop = () => {
    cancelAnimationFrame(fireRafRef.current);
    fireRafRef.current = 0;
  };

  const startFireStickLoop = () => {
    stopFireStickLoop();
    const step = () => {
      const st = fireStickRef.current;
      if (!st) return;
      if (Math.abs(st.tiltX) > 14 || Math.abs(st.tiltY) > 14) {
        onLookDeltaRef.current(st.tiltX * 0.2, st.tiltY * 0.14);
      }
      fireRafRef.current = requestAnimationFrame(step);
    };
    fireRafRef.current = requestAnimationFrame(step);
  };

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
      tiltX: 0,
      tiltY: 0,
      maxR,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    onInput({ isFiring: true });
    startFireStickLoop();
  };

  const handleFireStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = fireStickRef.current;
    if (!st || st.id !== e.pointerId) return;
    e.stopPropagation();
    const stepDx = e.clientX - st.lastX;
    const stepDy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;

    let ox = e.clientX - st.cx;
    let oy = e.clientY - st.cy;
    const dist = Math.hypot(ox, oy);
    if (dist > st.maxR) {
      ox = (ox / dist) * st.maxR;
      oy = (oy / dist) * st.maxR;
    }
    st.tiltX = ox;
    st.tiltY = oy;

    const knobEl = st.side === 'right' ? fireKnobRef.current : fireLeftKnobRef.current;
    if (knobEl) {
      knobEl.style.transform = `translate(${ox}px, ${oy}px)`;
    }
    // Only rotate when user intentionally tilts the Fire-Stick beyond lock deadzone
    if (dist > 14) {
      onLookDelta(stepDx * 1.1, stepDy * 1.1);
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
    stopFireStickLoop();
    onInput({ isFiring: false });
  };

  const weapon = WEAPON_CATALOG[hud.weaponIndex] ?? WEAPON_CATALOG[0];
  const magPct = weapon.magSize > 0 ? Math.min(100, (hud.ammoInMag / weapon.magSize) * 100) : 0;
  const totalAlive = hud.alphaAlive + hud.bravoAlive;

  // Build exactly 3 bottom mini-slots from real unlocked weaponSlots (fallback to Fist slot if <3)
  const slotsData = hud.weaponSlots ?? [
    { index: hud.weaponIndex, ammoInMag: hud.ammoInMag, magSize: weapon.magSize, reserveAmmo: hud.reserveAmmo },
  ];

  // Draw crisp 10Hz minimap on canvas (Black, Gold, White only!)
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

    ctx.strokeStyle = 'rgba(59,130,246,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(half, 0);
    ctx.lineTo(half, size);
    ctx.moveTo(0, half);
    ctx.lineTo(size, half);
    ctx.stroke();

    const halfX = hud.arenaHalfX ?? hud.arenaHalfSize;
    const halfZ = hud.arenaHalfZ ?? hud.arenaHalfSize;
    const maxSpan = Math.max(10, hud.arenaHalfSize, halfX, halfZ);
    const scale = (half - 8) / maxSpan;

    ctx.strokeStyle = 'rgba(251,191,36,0.75)';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(
      half - halfX * scale,
      half - halfZ * scale,
      halfX * 2 * scale,
      halfZ * 2 * scale,
    );

    for (const a of hud.minimapActors) {
      if (!a.alive) continue;
      const mx = half + a.x * scale;
      const mz = half + a.z * scale;
      ctx.beginPath();
      ctx.arc(mx, mz, a.isSelf ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = a.isSelf ? '#fbbf24' : a.team === 'alpha' ? '#3b82f6' : '#ef4444';
      ctx.fill();
    }
  }, [hud.minimapActors, hud.arenaHalfSize, hud.arenaHalfX, hud.arenaHalfZ]);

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

  // Drag look handler on open viewport
  const onLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookRef.current !== null) return;
    lookRef.current = { id: e.pointerId, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!lookRef.current || lookRef.current.id !== e.pointerId) return;
    const dx = e.clientX - lookRef.current.lastX;
    const dy = e.clientY - lookRef.current.lastY;
    lookRef.current.lastX = e.clientX;
    lookRef.current.lastY = e.clientY;
    onLookDelta(dx, dy);
  };
  const onLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookRef.current?.id === e.pointerId) {
      lookRef.current = null;
    }
  };

  // Virtual Joystick Handlers
  const onJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    joystickRef.current = {
      id: e.pointerId,
      cx: rect.left + rect.width / 2,
      cy: rect.top + rect.height / 2,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joystickRef.current || joystickRef.current.id !== e.pointerId) return;
    const maxR = 42;
    let dx = e.clientX - joystickRef.current.cx;
    let dy = e.clientY - joystickRef.current.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    onInput({ moveX: dx / maxR, moveY: -dy / maxR });
  };
  const onJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joystickRef.current?.id !== e.pointerId) return;
    joystickRef.current = null;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
    onInput({ moveX: 0, moveY: 0 });
  };

  const hitColor =
    hud.hitConfirmKind === 'head'
      ? '#ff2d2d'
      : hud.hitConfirmKind === 'body'
        ? '#ffd93d'
        : '#d4af37';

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

      {/* REAL Telescopic Scope Overlay when Aiming */}
      {!hud.isSpectating && hud.isAiming && (
        <div className="fixed inset-0 pointer-events-none z-[1]">
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 27%, rgba(0,0,0,0.45) 33%, rgba(0,0,0,0.92) 41%, #000000 56%)',
            }}
          />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[56vmin] h-[56vmin] rounded-full border-2 border-[#d4af37]/85 shadow-[0_0_0_4px_rgba(5,5,6,0.95)]" />
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[1.5px] bg-[#d4af37]/75" />
          <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1.5px] bg-[#d4af37]/75" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[14vmin] h-[14vmin] rounded-full border border-[#d4af37]/45" />
          <div className="absolute left-1/2 top-[calc(50%+3.5vmin)] -translate-x-1/2 w-4 h-[1.5px] bg-[#d4af37]/90" />
          <div className="absolute left-1/2 top-[calc(50%+7vmin)] -translate-x-1/2 w-6 h-[1.5px] bg-[#d4af37]/90" />
          <div className="absolute left-1/2 top-[calc(50%+10.5vmin)] -translate-x-1/2 w-3.5 h-[1.5px] bg-[#d4af37]/90" />
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            className="absolute left-1/2 top-[calc(50%+20vmin)] -translate-x-1/2 px-2.5 py-0.5 rounded bg-[#050506]/90 border border-[#d4af37] text-[10px] font-mono font-extrabold text-[#f2cf66] whitespace-nowrap"
          >
            {isAr ? weapon.nameAr : weapon.nameEn} • {getZoomLabel(hud.scopeFov)}
          </div>
        </div>
      )}

      {/* Floating Damage Numbers (Explicit user override: Red = Headshot, Yellow = Body shot) */}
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
                color: d.isHeadshot ? '#ff2d2d' : '#ffd93d',
                textShadow: '0 2px 6px rgba(0,0,0,0.95), 0 0 2px #000000',
              }}
              className="font-mono font-black tracking-tight leading-none select-none flex items-center gap-0.5"
            >
              <span className={d.isHeadshot ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'}>
                {d.amount}
              </span>
              {d.isHeadshot && (
                <span className="text-[10px] font-extrabold align-top">HS</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Hit Flash Vignette when local player takes damage (Gold strictly) */}
      {hud.hitFlash && (
        <div
          className="fixed inset-0 pointer-events-none border-4 border-[#f2cf66] z-[12]"
          style={{ boxShadow: 'inset 0 0 60px rgba(242,207,102,0.4)' }}
        />
      )}

      {/* Center Reticle + Locked Target Red Highlight + Hit Confirm Flash */}
      {!hud.isSpectating && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-[10]">
          {hud.hitConfirmKind !== 'none' && (
            <svg viewBox="0 0 28 28" className="w-8 h-8 absolute -inset-1" style={{ color: hitColor }}>
              <path
                d="M4 4L10 10M24 4L18 10M4 24L10 18M24 24L18 18"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </svg>
          )}
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform duration-75 ${
              hud.isAiming
                ? 'border border-transparent scale-75'
                : hud.isEnemyTargetLocked
                  ? 'border-2 border-[#ef4444] scale-105 shadow-[0_0_10px_rgba(239,68,68,0.75)]'
                  : hud.isFiring
                    ? 'border-2 border-[#fbbf24] scale-90 shadow-[0_0_8px_rgba(251,191,36,0.55)]'
                    : 'border border-white/85'
            }`}
          >
            <div
              className={`rounded-full ${hud.isFiring || hud.isEnemyTargetLocked ? 'w-2 h-2' : 'w-1.5 h-1.5'}`}
              style={{
                backgroundColor:
                  hud.hitConfirmKind !== 'none'
                    ? hitColor
                    : hud.isEnemyTargetLocked
                      ? '#ef4444'
                      : hud.isFiring
                        ? '#fbbf24'
                        : '#ffffff',
              }}
            />
          </div>
          {hud.isFiring && !hud.isAiming && (
            <div className="absolute -inset-2 pointer-events-none border border-[#f59e0b]/45 rounded-full" />
          )}
        </div>
      )}

      {/* Top-Center Wide Degree Compass + Compact Score Bar */}
      <div className="fixed top-1 left-1/2 -translate-x-1/2 flex flex-col items-center gap-0.5 pointer-events-none z-[20]">
        <DegreeCompass yawDeg={hud.yawDeg} />
        <div className="bg-[#0b1024]/88 border border-[#3b82f6]/45 rounded px-2.5 py-0.5 flex items-center gap-2.5 text-[10px] font-extrabold tracking-wide">
          <div className="flex items-center gap-1 text-[#60a5fa]">
            <span>A</span>
            <span className="font-mono text-xs text-white">{hud.alphaScore}</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono">
            <span className="text-[#fbbf24]">R{hud.roundNumber}</span>
            <span className={hud.roundTimeLeftSec <= 15 ? 'text-[#ef4444] animate-pulse' : 'text-white'}>
              {formatTimer(hud.roundTimeLeftSec)}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[#f87171]">
            <span className="font-mono text-xs text-white">{hud.bravoScore}</span>
            <span>B</span>
          </div>
        </div>
      </div>

      {/* Top-Right ALIVE (Teal) / KILL (Crimson) Split Counter + Audio + Pause */}
      <div className="fixed top-1.5 right-2.5 flex items-center gap-1.5 pointer-events-auto z-[25]">
        <div className="flex items-stretch rounded overflow-hidden border border-white/25 bg-[#0b1024]/92 text-[10px] font-mono font-extrabold leading-none shadow-md">
          <div className="px-2 py-1.5 flex items-center gap-1 bg-[#128987] text-white border-r border-white/20">
            <span className="tracking-wider opacity-90">ALIVE</span>
            <span className="text-xs font-black">{totalAlive}</span>
          </div>
          <div className="px-2 py-1.5 flex items-center gap-1 bg-[#d1362a] text-white">
            <span className="tracking-wider opacity-90">KILL</span>
            <span className="text-xs font-black">{hud.eliminations}</span>
          </div>
        </div>
        <div
          className="hidden sm:flex items-center gap-1 rounded bg-[#0b1024]/90 border border-[#3b82f6]/35 px-1.5 py-1 text-[9px] font-mono font-bold text-[#dbeafe]"
          title={voiceMode}
        >
          <Volume2 className="w-3.5 h-3.5 text-[#60a5fa]" />
          <span>{voiceMode === 'off' ? 'OFF' : voiceMode.toUpperCase()}</span>
        </div>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onPause();
          }}
          className="w-7 h-7 rounded bg-[#0b1024]/92 border border-[#f59e0b]/70 flex items-center justify-center cursor-pointer hover:bg-[#1e293b]"
          aria-label="Pause"
        >
          <Pause className="w-3.5 h-3.5 text-[#fbbf24]" />
        </button>
      </div>

      {/* Kill / Round Banners */}
      {hud.killBanner && (
        <div className="fixed top-[4.65rem] left-1/2 -translate-x-1/2 rg-panel px-4 py-1 text-xs font-extrabold text-[#f2cf66] pointer-events-none z-[22]">
          {isAr ? `تم الإقصاء: ${hud.killBanner}` : `ELIMINATED: ${hud.killBanner}`}
        </div>
      )}
      {hud.roundTransitionText && (
        <div className="fixed top-1/3 left-1/2 -translate-x-1/2 rg-panel px-6 py-3 text-base font-extrabold text-[#f2cf66] pointer-events-none z-[22]">
          {hud.roundTransitionText}
        </div>
      )}

      {/* Spectator Banner */}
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

      {/* Top-Left Square Minimap (10Hz) */}
      <div style={placeStyle('minimap')} className="pointer-events-none z-[20]">
        <div className="overflow-hidden rounded border border-[#3b82f6]/55 bg-[#070916] shadow-lg">
          <canvas
            ref={minimapCanvasRef}
            width={88}
            height={88}
            className="block w-[72px] h-[72px] sm:w-[88px] sm:h-[88px]"
          />
        </div>
      </div>

      {/* Bottom-Center Vitals Bar */}
      {!hud.isSpectating && (
        <div style={placeStyle('vitals')} className="pointer-events-none z-[20]">
          <div className="flex items-end gap-2 sm:gap-2.5 rounded bg-[#070916]/75 px-2 py-1 border border-[#3b82f6]/30">
            {/* Gold Helmet & Tactical Vest Icons */}
            <div className="flex items-center gap-1 pb-0.5 shrink-0">
              <HelmetIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#f2cf66]" />
              <VestIcon className="w-5 h-5 sm:w-6 sm:h-6 text-[#f2cf66]" />
            </div>

            {/* Stacked AR (EP-style slim Gold bar) + HP (wide White bar) */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] sm:text-[11px] font-mono font-extrabold text-white w-[74px] sm:w-[82px] text-right leading-none whitespace-nowrap">
                  AR {hud.armor}/{hud.maxArmor}
                </span>
                <div className="w-32 sm:w-44 h-[6px] bg-black/80 border border-black overflow-hidden">
                  <div
                    className="h-full bg-[#f2cf66] transition-[width] duration-150"
                    style={{ width: `${Math.min(100, (hud.armor / hud.maxArmor) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] sm:text-[11px] font-mono font-extrabold text-white w-[74px] sm:w-[82px] text-right leading-none whitespace-nowrap">
                  HP {hud.hp}/{hud.maxHp}
                  {hud.pendingHeal > 0 && (
                    <span className="text-[#f2cf66] ml-0.5">+{hud.pendingHeal}</span>
                  )}
                </span>
                <div className="w-40 sm:w-56 h-[10px] sm:h-[12px] bg-black/80 border border-black overflow-hidden relative">
                  {hud.pendingHeal > 0 && (
                    <div
                      className="h-full bg-[#d4af37]/80 absolute inset-y-0 left-0 animate-pulse"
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
        </div>
      )}

      {/* Interactive Controls when Alive */}
      {!hud.isSpectating && (
        <div className="z-[30] relative">
          {/* Top-Right Weapon Selector & Ammo Box + Horizontal Interactive Crate Loot Strip */}
          <div
            style={{
              position: 'fixed',
              left: `${layout.weapon_switch.xPct}%`,
              top: `max(38px, ${layout.weapon_switch.yPct}%)`,
              transform: `translate(-50%, 0) scale(${layout.weapon_switch.scale})`,
              transformOrigin: 'top center',
              opacity: layout.weapon_switch.opacity,
            }}
            className="w-[178px] sm:w-[210px] z-[30] select-none flex flex-col gap-1"
          >
            <div className="bg-[#0b1024]/92 border border-[#3b82f6]/50 text-white rounded overflow-hidden shadow-lg">
              {/* Upper Main Active Weapon Area */}
              <div className="px-2 pt-1 pb-1">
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
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        onInput({ reloadQueued: true });
                      }}
                      className="mt-0.5 text-[9px] sm:text-[10px] font-bold text-[#fbbf24] hover:text-white cursor-pointer leading-none whitespace-nowrap"
                    >
                      {hud.isReloading
                        ? isAr ? 'جاري التلقيم...' : 'Reloading...'
                        : isAr ? 'تلقيم سريع' : 'Quick Reload'}
                    </button>
                  </div>

                  <WeaponGlyph
                    weaponId={weapon.id}
                    className="w-[66px] sm:w-[86px] h-6 sm:h-7 text-white shrink-0"
                  />
                </div>

                {/* Crisp solid White magazine fill bar */}
                <div className="mt-1 h-[3.5px] sm:h-[4px] w-full bg-[#070916]/90 overflow-hidden rounded-full">
                  <div
                    className="h-full bg-white transition-[width] duration-100"
                    style={{ width: `${magPct}%` }}
                  />
                </div>
              </div>

              {/* Bottom 3 Clickable Weapon Mini-Slots */}
              <div className="grid grid-cols-3 border-t border-white/25">
                {[0, 1, 2].map((slotPos) => {
                  const slot = slotsData[slotPos];
                  if (!slot) {
                    return (
                      <button
                        key={`empty-slot-${slotPos}`}
                        type="button"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          onInput({ switchWeaponQueued: true });
                        }}
                        className={`h-[34px] sm:h-[40px] px-1 pt-1 pb-1 flex flex-col justify-between cursor-pointer ${
                          slotPos < 2 ? 'border-r border-white/20' : ''
                        } bg-[#070916]/65 hover:bg-white/10`}
                      >
                        <div className="flex-1 flex items-center justify-center">
                          <FistIcon className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex items-center justify-between text-[9px] font-mono font-bold text-white leading-none">
                          <span>∞</span>
                        </div>
                      </button>
                    );
                  }

                  const wDef = WEAPON_CATALOG[slot.index] ?? WEAPON_CATALOG[0];
                  const isActive = slot.index === hud.weaponIndex;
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
                      className={`h-[34px] sm:h-[40px] px-1 pt-0.5 pb-1 flex flex-col justify-between cursor-pointer relative ${
                        slotPos < 2 ? 'border-r border-white/20' : ''
                      } ${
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

          {/* Virtual Joystick */}
          <div
            style={placeStyle('joystick')}
            onPointerDown={onJoyDown}
            onPointerMove={onJoyMove}
            onPointerUp={onJoyUp}
            onPointerCancel={onJoyUp}
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-[#0b1024]/60 border-2 border-[#3b82f6]/55 flex items-center justify-center touch-none cursor-pointer z-[30]"
          >
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border border-white/20 flex items-center justify-center pointer-events-none">
              <div
                ref={knobRef}
                className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#fbbf24] border-2 border-white shadow-lg pointer-events-none"
              />
            </div>
          </div>

          {/* Primary Right Fire-Stick (joystick-style drag-to-aim + fire!) */}
          <div
            style={placeStyle('fire')}
            onPointerDown={(e) => handleFireStickDown(e, 'right', 36)}
            onPointerMove={handleFireStickMove}
            onPointerUp={handleFireStickUp}
            onPointerCancel={handleFireStickUp}
            className="w-28 h-28 rounded-full bg-[#0b0b0d]/30 border-2 border-[#d4af37]/50 flex items-center justify-center touch-none cursor-pointer z-[30]"
            aria-label={isAr ? 'إطلاق وتصويب' : 'Fire and Aim'}
          >
            <div
              ref={fireKnobRef}
              className="rg-btn-gold w-20 h-20 rounded-full flex flex-col items-center justify-center gap-0.5 pointer-events-none border-2 border-white/90 shadow-lg"
            >
              <BulletFireIcon className="w-9 h-9 text-[#050506]" />
              <span className="text-[10px] font-extrabold text-[#050506] leading-none">
                {hud.isGlooPreviewing ? (isAr ? 'وضع' : 'PLACE') : isAr ? 'إطلاق' : 'FIRE'}
              </span>
            </div>
          </div>

          {/* Secondary Left Fire-Stick (aim & fire while scoped) */}
          <div
            style={placeStyle('fire_left')}
            onPointerDown={(e) => handleFireStickDown(e, 'left', 26)}
            onPointerMove={handleFireStickMove}
            onPointerUp={handleFireStickUp}
            onPointerCancel={handleFireStickUp}
            className="w-[74px] h-[74px] rounded-full bg-[#0b0b0d]/35 border border-white/45 flex items-center justify-center touch-none cursor-pointer z-[30]"
            aria-label={isAr ? 'إطلاق يسار' : 'Left Fire'}
          >
            <div
              ref={fireLeftKnobRef}
              className="w-12 h-12 rounded-full bg-[#0b0b0d]/90 border-2 border-[#f2cf66] flex items-center justify-center pointer-events-none shadow-lg"
            >
              <BulletFireIcon className="w-6 h-6 text-white -rotate-45" />
            </div>
          </div>

          {/* Scope / Telescope Toggle Button */}
          <button
            type="button"
            style={placeStyle('aim')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onInput({ isAiming: !hud.isAiming });
            }}
            className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full flex flex-col items-center justify-center gap-0.5 border-2 cursor-pointer touch-none z-[30] ${
              hud.isAiming
                ? 'bg-[#f59e0b] text-[#070916] border-white'
                : 'bg-[#0b1024]/88 text-white border-[#3b82f6]/65'
            }`}
            aria-label={isAr ? 'سكوب' : 'Scope'}
          >
            <ScopeLensIcon className="w-5.5 h-5.5" />
            {hud.isAiming && (
              <span className="text-[8px] font-mono font-extrabold leading-none">
                {getZoomLabel(hud.scopeFov)}
              </span>
            )}
          </button>

          {/* Jump */}
          <button
            type="button"
            style={placeStyle('jump')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onInput({ jumpQueued: true });
            }}
            className="w-11 h-11 rounded-full bg-[#0b1024]/85 border border-[#3b82f6]/55 flex items-center justify-center cursor-pointer touch-none z-[30]"
            aria-label="Jump"
          >
            <JumpPersonIcon className="w-5.5 h-5.5 text-white" />
          </button>

          {/* Crouch */}
          <button
            type="button"
            style={placeStyle('crouch')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onInput({ isCrouching: !hud.isCrouching });
            }}
            className={`w-11 h-11 rounded-full flex items-center justify-center border cursor-pointer touch-none z-[30] ${
              hud.isCrouching
                ? 'bg-[#f59e0b] text-[#070916] border-white'
                : 'bg-[#0b1024]/85 text-white border-[#3b82f6]/55'
            }`}
            aria-label="Crouch"
          >
            <CrouchPersonIcon className="w-5.5 h-5.5" />
          </button>

          {/* Reload */}
          <button
            type="button"
            style={placeStyle('reload')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onInput({ reloadQueued: true });
            }}
            className="w-10 h-10 rounded-full bg-[#0b1024]/85 border border-[#f59e0b]/70 flex items-center justify-center cursor-pointer touch-none z-[30]"
            aria-label="Reload"
          >
            <RefreshCw className={`w-4 h-4 text-[#fbbf24] ${hud.isReloading ? 'animate-spin' : ''}`} />
          </button>

          {/* Gloo Wall (Preview Toggle / Confirm + Max-4 Active Indicator) */}
          <button
            type="button"
            style={placeStyle('gloo')}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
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
            <span className="text-[10px] font-mono font-extrabold leading-none">
              {hud.glooCharges}
            </span>
            <span
              className={`text-[8px] font-mono font-bold leading-none ${
                hud.isGlooPreviewing ? 'text-[#070916]/85' : 'text-[#fbbf24]'
              }`}
            >
              {hud.activeGlooCount}/4
            </span>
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
        </div>
      )}
    </div>
  );
}
