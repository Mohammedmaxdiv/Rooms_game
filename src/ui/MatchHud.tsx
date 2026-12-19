import { useEffect, useRef } from 'react';
import {
  ArrowUp,
  Crosshair,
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

    const scale = (half - 8) / Math.max(10, hud.arenaHalfSize);
    for (const a of hud.minimapActors) {
      if (!a.alive) continue;
      const mx = half + a.x * scale;
      const mz = half + a.z * scale;
      ctx.beginPath();
      ctx.arc(mx, mz, a.isSelf ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = a.isSelf ? '#f2cf66' : a.team === 'alpha' ? '#d4af37' : '#ffffff';
      ctx.fill();
    }
  }, [hud.minimapActors, hud.arenaHalfSize]);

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

      {/* Hit Flash Vignette (White/Gold strictly) */}
      {hud.hitFlash && (
        <div
          className="fixed inset-0 pointer-events-none border-4 border-[#f2cf66]"
          style={{ boxShadow: 'inset 0 0 60px rgba(242,207,102,0.4)' }}
        />
      )}

      {/* Center Crosshair */}
      {!hud.isSpectating && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className={`w-6 h-6 rounded-full border ${hud.isAiming ? 'border-[#f2cf66] scale-75' : 'border-white/75'} transition-transform flex items-center justify-center`}>
            <div className="w-1 h-1 rounded-full bg-[#d4af37]" />
          </div>
        </div>
      )}

      {/* Top Score + Compass Bar */}
      <div className="fixed top-2 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none">
        <div className="rg-panel rounded-xl px-4 py-1.5 flex items-center gap-4 text-xs font-extrabold">
          <div className="flex items-center gap-1.5 text-[#d4af37]">
            <span>ALPHA</span>
            <span className="font-mono text-base text-white">{hud.alphaScore}</span>
            <span className="text-[10px] text-[#949494]">({hud.alphaAlive})</span>
          </div>
          <div className="text-[10px] font-mono text-[#d4af37] px-2 py-0.5 rounded bg-[#141418] border border-[#8c6d1f]/60">
            R{hud.roundNumber}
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
      <div className="fixed top-2.5 end-3 flex items-center gap-2 pointer-events-auto">
        <div className="rg-panel rounded-lg px-2 py-1.5 text-[10px] font-bold text-[#d4d4d4] flex items-center gap-1">
          <Volume2 className="w-3.5 h-3.5 text-[#d4af37]" />
          <span>{voiceMode === 'off' ? 'OFF' : voiceMode.toUpperCase()}</span>
        </div>
        <button
          type="button"
          onClick={onPause}
          className="rg-btn-dark w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
          aria-label="Pause"
        >
          <Pause className="w-4 h-4 text-[#d4af37]" />
        </button>
      </div>

      {/* Kill / Round Banners */}
      {hud.killBanner && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 rg-panel rounded-xl px-4 py-1.5 text-xs font-extrabold text-[#f2cf66] pointer-events-none">
          {isAr ? `تم الإقصاء: ${hud.killBanner}` : `ELIMINATED: ${hud.killBanner}`}
        </div>
      )}
      {hud.roundTransitionText && (
        <div className="fixed top-1/3 left-1/2 -translate-x-1/2 rg-panel rounded-2xl px-6 py-3 text-base font-extrabold text-[#f2cf66] pointer-events-none">
          {hud.roundTransitionText}
        </div>
      )}

      {/* Spectator Banner */}
      {hud.isSpectating && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 rg-panel rounded-2xl px-5 py-3 flex items-center gap-3 pointer-events-auto">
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
      <div style={placeStyle('minimap')} className="pointer-events-none">
        <div className="rounded-xl overflow-hidden border-2 border-[#d4af37] bg-[#09090b] shadow-lg">
          <canvas ref={minimapCanvasRef} width={96} height={96} className="block w-24 h-24" />
        </div>
      </div>

      {/* Vitals (HP & Armor) */}
      {!hud.isSpectating && (
        <div style={placeStyle('vitals')} className="pointer-events-none">
          <div className="rg-panel rounded-xl px-3 py-2 w-48 space-y-1.5">
            <div className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
              <div className="flex-1 h-2 rounded-full bg-[#1e1e24] overflow-hidden">
                <div className="h-full bg-[#d4af37]" style={{ width: `${(hud.armor / hud.maxArmor) * 100}%` }} />
              </div>
              <span className="text-[10px] font-mono text-white w-7 text-right">{hud.armor}</span>
            </div>
            <div className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-white shrink-0" />
              <div className="flex-1 h-2.5 rounded-full bg-[#1e1e24] overflow-hidden">
                <div className="h-full bg-white" style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }} />
              </div>
              <span className="text-[10px] font-mono text-white w-7 text-right">{hud.hp}</span>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Controls when Alive */}
      {!hud.isSpectating && (
        <>
          {/* Virtual Joystick */}
          <div
            style={placeStyle('joystick')}
            onPointerDown={onJoyDown}
            onPointerMove={onJoyMove}
            onPointerUp={onJoyUp}
            onPointerCancel={onJoyUp}
            className="w-28 h-28 rounded-full bg-[#0b0b0d]/65 border-2 border-[#d4af37]/60 flex items-center justify-center touch-none cursor-pointer"
          >
            <div
              ref={knobRef}
              className="w-11 h-11 rounded-full bg-[#d4af37] border-2 border-white shadow-lg pointer-events-none"
            />
          </div>

          {/* Fire Button */}
          <button
            type="button"
            style={placeStyle('fire')}
            onPointerDown={(e) => {
              e.stopPropagation();
              onInput({ isFiring: true });
            }}
            onPointerUp={() => onInput({ isFiring: false })}
            onPointerLeave={() => onInput({ isFiring: false })}
            onPointerCancel={() => onInput({ isFiring: false })}
            className="rg-btn-gold w-20 h-20 rounded-full flex items-center justify-center touch-none cursor-pointer"
            aria-label="Fire"
          >
            <Crosshair className="w-9 h-9 text-[#050506]" />
          </button>

          {/* ADS Aim */}
          <button
            type="button"
            style={placeStyle('aim')}
            onClick={(e) => {
              e.stopPropagation();
              onInput({ isAiming: !hud.isAiming });
            }}
            className={`w-12 h-12 rounded-full flex items-center justify-center text-[10px] font-extrabold border-2 cursor-pointer ${
              hud.isAiming
                ? 'bg-[#d4af37] text-[#050506] border-white'
                : 'bg-[#0b0b0d]/85 text-white border-[#d4af37]'
            }`}
          >
            ADS
          </button>

          {/* Jump */}
          <button
            type="button"
            style={placeStyle('jump')}
            onPointerDown={(e) => {
              e.stopPropagation();
              onInput({ jumpQueued: true });
            }}
            className="rg-btn-dark w-12 h-12 rounded-full flex items-center justify-center cursor-pointer"
            aria-label="Jump"
          >
            <ArrowUp className="w-5 h-5 text-white" />
          </button>

          {/* Crouch */}
          <button
            type="button"
            style={placeStyle('crouch')}
            onClick={(e) => {
              e.stopPropagation();
              onInput({ isCrouching: !hud.isCrouching });
            }}
            className={`w-12 h-12 rounded-full text-[9px] font-extrabold border cursor-pointer ${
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
            onClick={(e) => {
              e.stopPropagation();
              onInput({ reloadQueued: true });
            }}
            className="rg-btn-dark w-12 h-12 rounded-full flex items-center justify-center cursor-pointer"
            aria-label="Reload"
          >
            <RefreshCw className={`w-5 h-5 text-[#d4af37] ${hud.isReloading ? 'animate-spin' : ''}`} />
          </button>

          {/* Gloo Wall */}
          <button
            type="button"
            style={placeStyle('gloo')}
            onClick={(e) => {
              e.stopPropagation();
              onInput({ glooQueued: true });
            }}
            className="rg-btn-dark w-12 h-12 rounded-full flex flex-col items-center justify-center cursor-pointer"
            aria-label="Gloo Wall"
          >
            <Shield className="w-4 h-4 text-[#f2cf66]" />
            <span className="text-[9px] font-mono font-bold text-white leading-none">{hud.glooCharges}</span>
          </button>

          {/* Loot Pickup */}
          {hud.nearLootLabel && (
            <button
              type="button"
              style={placeStyle('loot')}
              onClick={(e) => {
                e.stopPropagation();
                onInput({ lootQueued: true });
              }}
              className="rg-btn-gold px-3.5 h-10 rounded-xl flex items-center gap-1.5 text-xs font-extrabold cursor-pointer"
            >
              <PackageOpen className="w-4 h-4" />
              <span>{hud.nearLootLabel}</span>
            </button>
          )}

          {/* Weapon Switch & Ammo */}
          <button
            type="button"
            style={placeStyle('weapon_switch')}
            onClick={(e) => {
              e.stopPropagation();
              onInput({ switchWeaponQueued: true });
            }}
            className="rg-panel rounded-xl px-3.5 py-2 flex items-center gap-3 cursor-pointer"
          >
            <Repeat className="w-4 h-4 text-[#d4af37]" />
            <div className="text-left">
              <div className="text-[10px] font-bold text-[#d4af37] leading-none">
                {isAr ? weapon.nameAr : weapon.nameEn}
              </div>
              <div className="text-sm font-extrabold font-mono text-white leading-tight mt-0.5">
                {hud.isReloading ? '...' : hud.ammoInMag} / <span className="text-[#949494]">{hud.reserveAmmo}</span>
              </div>
            </div>
          </button>
        </>
      )}
    </div>
  );
}
