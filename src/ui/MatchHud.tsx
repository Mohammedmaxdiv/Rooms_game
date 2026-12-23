import { useEffect, useRef } from 'react';
import {
  ArrowUp,
  Eye,
  Heart,
  PackageOpen,
  Pause,
  RefreshCw,
  Repeat,
  Shield,
  Volume2,
} from 'lucide-react';
import { MatchHudSnapshot, MatchInputState } from '../game/MatchEngine';
import { HudControlId, HudControlPlacement } from '../storage/hudLayoutStore';
import { Language, VoiceMode } from '../types/lobby';
import { WEAPON_CATALOG } from '../weapons/weaponCatalog';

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

const COMPASS_LABELS = [
  { deg: 0, label: 'N' },
  { deg: 90, label: 'E' },
  { deg: 180, label: 'S' },
  { deg: 270, label: 'W' },
];

/** Clear tactical bullet + muzzle spark SVG (never confused with Scope reticle!) */
function BulletFireIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      {/* Muzzle flash rays */}
      <path
        d="M27 10L32 7M29 18H34M27 26L32 29"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* Cartridge casing + bullet tip */}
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
      if (Math.abs(st.tiltX) > 6 || Math.abs(st.tiltY) > 6) {
        onLookDeltaRef.current(st.tiltX * 0.22, st.tiltY * 0.16);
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
    // Immediate 1:1 aim rotation as you drag the Fire button
    onLookDelta(stepDx * 1.15, stepDy * 1.15);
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

  // Draw crisp 10Hz minimap on canvas (Black, Gold, White only!)
  useEffect(() => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = canvas.width;
    const half = size / 2;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(212,175,55,0.28)';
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

    // Crisp gold boundary outline matching real arena aspect (rectangular for White Room!)
    ctx.strokeStyle = 'rgba(212,175,55,0.65)';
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
      ctx.fillStyle = a.isSelf ? '#f2cf66' : a.team === 'alpha' ? '#d4af37' : '#ffffff';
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
          {/* Outer optical vignette masking screen corners around the circular lens */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 27%, rgba(0,0,0,0.45) 33%, rgba(0,0,0,0.92) 41%, #000000 56%)',
            }}
          />

          {/* Scope brass/gold lens ring */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[56vmin] h-[56vmin] rounded-full border-2 border-[#d4af37]/85 shadow-[0_0_0_4px_rgba(5,5,6,0.95)]" />

          {/* Precision mil-dot optical crosshairs */}
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[1.5px] bg-[#d4af37]/75" />
          <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1.5px] bg-[#d4af37]/75" />

          {/* Clear center inner ring & crisp range ticks */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[14vmin] h-[14vmin] rounded-full border border-[#d4af37]/45" />
          <div className="absolute left-1/2 top-[calc(50%+3.5vmin)] -translate-x-1/2 w-4 h-[1.5px] bg-[#d4af37]/90" />
          <div className="absolute left-1/2 top-[calc(50%+7vmin)] -translate-x-1/2 w-6 h-[1.5px] bg-[#d4af37]/90" />
          <div className="absolute left-1/2 top-[calc(50%+10.5vmin)] -translate-x-1/2 w-3.5 h-[1.5px] bg-[#d4af37]/90" />

          {/* Zoom magnification badge inside bottom edge of lens */}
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

      {/* Center Reticle + Hit Confirm Flash */}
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
            className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
              hud.isAiming
                ? 'border border-transparent scale-75'
                : 'border border-white/80'
            }`}
          >
            <div
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: hitColor }}
            />
          </div>
        </div>
      )}

      {/* Top Score + Compass Bar */}
      <div className="fixed top-2 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none z-[20]">
        <div className="rg-panel rounded-xl px-4 py-1.5 flex items-center gap-4 text-xs font-extrabold">
          <div className="flex items-center gap-1.5 text-[#d4af37]">
            <span>ALPHA</span>
            <span className="font-mono text-base text-white">{hud.alphaScore}</span>
            <span className="text-[10px] text-[#949494]">({hud.alphaAlive})</span>
          </div>
          <div className="flex flex-col items-center leading-none">
            <div className="text-[10px] font-mono text-[#d4af37] px-2 py-0.5 rounded bg-[#141418] border border-[#8c6d1f]/60">
              R{hud.roundNumber}
            </div>
            <div
              className={`text-[11px] font-mono font-extrabold mt-0.5 ${
                hud.roundTimeLeftSec <= 15 ? 'text-white animate-pulse' : 'text-[#f2cf66]'
              }`}
            >
              {formatTimer(hud.roundTimeLeftSec)}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-white">
            <span className="text-[10px] text-[#949494]">({hud.bravoAlive})</span>
            <span className="font-mono text-base text-[#f2cf66]">{hud.bravoScore}</span>
            <span>BRAVO</span>
          </div>
        </div>

        {/* Minimal Compass */}
        <div className="rounded-lg bg-[#0b0b0d]/85 border border-[#8c6d1f]/40 px-3 py-0.5 flex items-center gap-3 text-[10px] font-mono text-[#d4d4d4]">
          {COMPASS_LABELS.map((c) => {
            const diff = Math.abs(((hud.yawDeg - c.deg + 540) % 360) - 180);
            return (
              <span key={c.label} className={diff < 30 ? 'text-[#f2cf66] font-extrabold' : 'text-[#949494]'}>
                {c.label}
              </span>
            );
          })}
          <span className="text-[#d4af37] font-bold">{Math.round(hud.yawDeg)}°</span>
        </div>
      </div>

      {/* Top-Right Pause & Audio Indicator */}
      <div className="fixed top-2.5 end-3 flex items-center gap-2 pointer-events-auto z-[25]">
        <div className="rg-panel rounded-lg px-2 py-1.5 text-[10px] font-bold text-[#d4d4d4] flex items-center gap-1">
          <Volume2 className="w-3.5 h-3.5 text-[#d4af37]" />
          <span>{voiceMode === 'off' ? 'OFF' : voiceMode.toUpperCase()}</span>
        </div>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onPause();
          }}
          className="rg-btn-dark w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
          aria-label="Pause"
        >
          <Pause className="w-4 h-4 text-[#d4af37]" />
        </button>
      </div>

      {/* Kill / Round Banners */}
      {hud.killBanner && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 rg-panel rounded-xl px-4 py-1.5 text-xs font-extrabold text-[#f2cf66] pointer-events-none z-[22]">
          {isAr ? `تم الإقصاء: ${hud.killBanner}` : `ELIMINATED: ${hud.killBanner}`}
        </div>
      )}
      {hud.roundTransitionText && (
        <div className="fixed top-1/3 left-1/2 -translate-x-1/2 rg-panel rounded-2xl px-6 py-3 text-base font-extrabold text-[#f2cf66] pointer-events-none z-[22]">
          {hud.roundTransitionText}
        </div>
      )}

      {/* Spectator Banner */}
      {hud.isSpectating && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 rg-panel rounded-2xl px-5 py-3 flex items-center gap-3 pointer-events-auto z-[25]">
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

      {/* Minimap (10Hz) */}
      <div style={placeStyle('minimap')} className="pointer-events-none z-[20]">
        <div className="rounded-xl overflow-hidden border-2 border-[#d4af37] bg-[#09090b] shadow-lg">
          <canvas ref={minimapCanvasRef} width={96} height={96} className="block w-24 h-24" />
        </div>
      </div>

      {/* Vitals (HP & Armor) */}
      {!hud.isSpectating && (
        <div style={placeStyle('vitals')} className="pointer-events-none z-[20]">
          <div className="rg-panel rounded-xl px-3 py-2 w-40 sm:w-48 space-y-1.5">
            <div className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
              <div className="flex-1 h-2 rounded-full bg-[#1e1e24] overflow-hidden">
                <div className="h-full bg-[#d4af37]" style={{ width: `${(hud.armor / hud.maxArmor) * 100}%` }} />
              </div>
              <span className="text-[10px] font-mono text-white w-7 text-right">{hud.armor}</span>
            </div>
            <div className="flex items-center gap-2">
              <Heart className={`w-3.5 h-3.5 shrink-0 ${hud.pendingHeal > 0 ? 'text-[#f2cf66] animate-pulse' : 'text-white'}`} />
              <div className="flex-1 h-2.5 rounded-full bg-[#1e1e24] overflow-hidden relative">
                {hud.pendingHeal > 0 && (
                  <div
                    className="h-full bg-[#d4af37]/75 absolute inset-y-0 left-0 animate-pulse"
                    style={{ width: `${Math.min(100, ((hud.hp + hud.pendingHeal) / hud.maxHp) * 100)}%` }}
                  />
                )}
                <div
                  className="h-full bg-white relative transition-[width] duration-150"
                  style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-white w-12 text-right whitespace-nowrap">
                {hud.hp}
                {hud.pendingHeal > 0 && (
                  <span className="text-[#f2cf66] font-extrabold">+{hud.pendingHeal}</span>
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Controls when Alive (ALWAYS visible even in telescopic scope!) */}
      {!hud.isSpectating && (
        <div className="z-[30] relative">
          {/* Virtual Joystick */}
          <div
            style={placeStyle('joystick')}
            onPointerDown={onJoyDown}
            onPointerMove={onJoyMove}
            onPointerUp={onJoyUp}
            onPointerCancel={onJoyUp}
            className="w-28 h-28 rounded-full bg-[#0b0b0d]/65 border-2 border-[#d4af37]/60 flex items-center justify-center touch-none cursor-pointer z-[30]"
          >
            <div
              ref={knobRef}
              className="w-11 h-11 rounded-full bg-[#d4af37] border-2 border-white shadow-lg pointer-events-none"
            />
          </div>

          {/* Primary Right Fire-Stick (joystick-style drag-to-aim + fire!) */}
          <div
            style={placeStyle('fire')}
            onPointerDown={(e) => handleFireStickDown(e, 'right', 36)}
            onPointerMove={handleFireStickMove}
            onPointerUp={handleFireStickUp}
            onPointerCancel={handleFireStickUp}
            className="w-28 h-28 rounded-full bg-[#0b0b0d]/30 border-2 border-[#d4af37]/45 flex items-center justify-center touch-none cursor-pointer z-[30]"
            aria-label={isAr ? 'إطلاق وتصويب' : 'Fire and Aim'}
          >
            <div
              ref={fireKnobRef}
              className="rg-btn-gold w-20 h-20 rounded-full flex flex-col items-center justify-center gap-0.5 pointer-events-none border-2 border-white/85 transition-[box-shadow] shadow-lg"
            >
              <BulletFireIcon className="w-9 h-9 text-[#050506]" />
              <span className="text-[10px] font-extrabold text-[#050506] leading-none">
                {hud.isGlooPreviewing ? (isAr ? 'وضع' : 'PLACE') : isAr ? 'إطلاق' : 'FIRE'}
              </span>
            </div>
          </div>

          {/* Secondary Left Fire-Stick (ideal for aiming & firing while scoped!) */}
          <div
            style={placeStyle('fire_left')}
            onPointerDown={(e) => handleFireStickDown(e, 'left', 26)}
            onPointerMove={handleFireStickMove}
            onPointerUp={handleFireStickUp}
            onPointerCancel={handleFireStickUp}
            className="w-20 h-20 rounded-full bg-[#0b0b0d]/30 border-2 border-[#d4af37]/45 flex items-center justify-center touch-none cursor-pointer z-[30]"
            aria-label={isAr ? 'إطلاق يسار' : 'Left Fire'}
          >
            <div
              ref={fireLeftKnobRef}
              className="rg-btn-gold w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5 pointer-events-none border-2 border-white/85 shadow-lg"
            >
              <BulletFireIcon className="w-6 h-6 text-[#050506]" />
              <span className="text-[9px] font-extrabold text-[#050506] leading-none">
                {hud.isGlooPreviewing ? (isAr ? 'وضع' : 'PLACE') : isAr ? 'إطلاق' : 'FIRE'}
              </span>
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
            className={`w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5 border-2 cursor-pointer touch-none z-[30] ${
              hud.isAiming
                ? 'bg-[#d4af37] text-[#050506] border-white'
                : 'bg-[#0b0b0d]/90 text-white border-[#d4af37]'
            }`}
            aria-label={isAr ? 'سكوب' : 'Scope'}
          >
            <ScopeLensIcon className="w-5 h-5" />
            <span className="text-[9px] font-extrabold leading-none">
              {hud.isAiming ? getZoomLabel(hud.scopeFov) : isAr ? 'سكوب' : 'SCOPE'}
            </span>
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
            className="rg-btn-dark w-12 h-12 rounded-full flex items-center justify-center cursor-pointer touch-none z-[30]"
            aria-label="Jump"
          >
            <ArrowUp className="w-5 h-5 text-white" />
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
            className={`w-12 h-12 rounded-full text-[9px] font-extrabold border cursor-pointer touch-none z-[30] ${
              hud.isCrouching
                ? 'bg-[#d4af37] text-[#050506] border-white'
                : 'bg-[#0b0b0d]/85 text-white border-[#d4af37]/70'
            }`}
          >
            {isAr ? 'انحناء' : 'CRCH'}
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
            className="rg-btn-dark w-12 h-12 rounded-full flex items-center justify-center cursor-pointer touch-none z-[30]"
            aria-label="Reload"
          >
            <RefreshCw className={`w-5 h-5 text-[#d4af37] ${hud.isReloading ? 'animate-spin' : ''}`} />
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
            className={`w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer touch-none z-[30] border-2 ${
              hud.isGlooPreviewing
                ? 'bg-[#d4af37] text-[#050506] border-white'
                : 'rg-btn-dark border-[#d4af37]/85 text-white'
            }`}
            aria-label="Gloo Wall"
          >
            <Shield
              className={`w-4 h-4 shrink-0 ${
                hud.isGlooPreviewing ? 'text-[#050506]' : 'text-[#f2cf66]'
              }`}
            />
            <span className="text-[10px] font-mono font-extrabold leading-none">
              {hud.glooCharges}
            </span>
            <span
              className={`text-[8px] font-mono font-bold leading-none ${
                hud.isGlooPreviewing ? 'text-[#050506]/85' : 'text-[#d4af37]'
              }`}
            >
              {hud.activeGlooCount}/4
            </span>
          </button>

          {/* Compact Gloo Preview Confirm / Cancel Strip (clear of both compass and character/weapon card) */}
          {hud.isGlooPreviewing && (
            <div
              dir={isAr ? 'rtl' : 'ltr'}
              className="fixed left-1/2 top-[5.25rem] -translate-x-1/2 rg-panel rounded-xl px-3.5 py-1.5 flex items-center gap-2.5 z-[35] pointer-events-auto border border-[#d4af37]"
            >
              <Shield className="w-4 h-4 text-[#f2cf66] shrink-0" />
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
                className="rg-btn-gold h-7 px-3 rounded-lg text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
              >
                {isAr ? 'تأكيد الوضع' : 'PLACE'}
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onInput({ glooCancelQueued: true });
                }}
                className="rg-btn-dark h-7 px-2.5 rounded-lg text-[11px] font-bold text-white cursor-pointer whitespace-nowrap"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          )}

          {/* Loot Crate Pickup */}
          {hud.nearLootLabel && (
            <button
              type="button"
              style={placeStyle('loot')}
              onPointerDown={(e) => {
                e.stopPropagation();
                onInput({ lootQueued: true });
              }}
              className="rg-btn-gold px-3.5 h-10 rounded-xl flex items-center gap-1.5 text-xs font-extrabold cursor-pointer z-[30] whitespace-nowrap"
            >
              <PackageOpen className="w-4 h-4" />
              <span>{hud.nearLootLabel}</span>
            </button>
          )}

          {/* Weapon Switch & Ammo */}
          <button
            type="button"
            style={placeStyle('weapon_switch')}
            onPointerDown={(e) => {
              e.stopPropagation();
              onInput({ switchWeaponQueued: true });
            }}
            className="rg-panel rounded-xl px-3.5 py-2 flex items-center gap-3 cursor-pointer z-[30]"
          >
            <Repeat className="w-4 h-4 text-[#d4af37]" />
            <div className={isAr ? 'text-right' : 'text-left'} dir={isAr ? 'rtl' : 'ltr'}>
              <div className="text-[10px] font-bold text-[#d4af37] leading-none whitespace-nowrap">
                {isAr ? weapon.nameAr : weapon.nameEn}
              </div>
              <div className="text-sm font-extrabold font-mono text-white leading-tight mt-0.5" dir="ltr">
                {hud.isReloading ? '...' : hud.ammoInMag} / <span className="text-[#949494]">{hud.reserveAmmo}</span>
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
