import { WeaponDef } from '../weapons/weaponCatalog';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  if (!noiseBuffer && audioCtx) {
    const len = audioCtx.sampleRate * 0.5;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buf;
  }
  return audioCtx;
}

function playNoiseBurst(
  ctx: AudioContext,
  durationSec: number,
  filterType: BiquadFilterType,
  freqStart: number,
  freqEnd: number,
  gainPeak: number,
  delaySec = 0,
): void {
  if (!noiseBuffer) return;
  const now = ctx.currentTime + delaySec;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freqStart, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + durationSec);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + durationSec + 0.02);
}

function playTone(
  ctx: AudioContext,
  type: OscillatorType,
  freqStart: number,
  freqEnd: number,
  durationSec: number,
  gainPeak: number,
  delaySec = 0,
): void {
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + durationSec);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playGunshotSfx(
  weaponId: WeaponDef['id'],
  enabled: boolean,
  volumeScale = 1,
): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const v = Math.max(0.08, Math.min(1, volumeScale));

  if (weaponId === 'sniper' || weaponId === 'awm' || weaponId === 'm24') {
    playNoiseBurst(ctx, 0.28, 'bandpass', 2400, 260, 0.34 * v);
    playTone(ctx, 'sawtooth', weaponId === 'awm' ? 148 : 165, 40, 0.24, 0.3 * v);
  } else if (weaponId === 'shotgun') {
    playNoiseBurst(ctx, 0.22, 'lowpass', 2600, 180, 0.36 * v);
    playTone(ctx, 'triangle', 140, 38, 0.16, 0.24 * v);
  } else if (weaponId === 'tactical_smg' || weaponId === 'mp5a5') {
    playNoiseBurst(ctx, 0.065, 'bandpass', 2800, 900, 0.18 * v);
    playTone(ctx, 'square', 240, 95, 0.04, 0.09 * v);
  } else if (weaponId === 'pistol' || weaponId === 'm1911') {
    playNoiseBurst(ctx, 0.09, 'bandpass', 2200, 620, 0.2 * v);
    playTone(ctx, 'triangle', 210, 75, 0.06, 0.12 * v);
  } else {
    // Assault rifles (AK-47 / M4A1 / SCAR-L / AKS-74U)
    playNoiseBurst(ctx, 0.11, 'bandpass', 2100, 420, 0.25 * v);
    playTone(ctx, 'sawtooth', 190, 58, 0.08, 0.16 * v);
  }
}

export function playHitConfirmSfx(isHeadshot: boolean, enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  if (isHeadshot) {
    // Crisp high double-ping for satisfying headshot feedback
    playTone(ctx, 'sine', 1320, 1980, 0.085, 0.22);
    playTone(ctx, 'triangle', 1760, 2400, 0.11, 0.14, 0.03);
  } else {
    playTone(ctx, 'triangle', 680, 310, 0.055, 0.14);
  }
}

export function playReloadSfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playTone(ctx, 'square', 520, 320, 0.04, 0.07);
  playTone(ctx, 'square', 380, 720, 0.05, 0.08, 0.12);
}

export function playGlooDeploySfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playTone(ctx, 'sine', 180, 52, 0.18, 0.28);
  playNoiseBurst(ctx, 0.14, 'lowpass', 1100, 220, 0.2);
}

export function playGlooBreakSfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playNoiseBurst(ctx, 0.24, 'highpass', 1400, 480, 0.22);
  playTone(ctx, 'triangle', 460, 120, 0.16, 0.16);
}

export function playLootOpenSfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playTone(ctx, 'sine', 520, 780, 0.09, 0.14);
  playTone(ctx, 'triangle', 780, 1040, 0.12, 0.12, 0.07);
}

export function playFootstepSfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playNoiseBurst(ctx, 0.045, 'lowpass', 650, 180, 0.05);
}

export function playRoundEndSfx(won: boolean, enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  if (won) {
    playTone(ctx, 'triangle', 523.25, 659.25, 0.16, 0.14, 0);
    playTone(ctx, 'triangle', 659.25, 783.99, 0.18, 0.16, 0.14);
    playTone(ctx, 'sine', 783.99, 1046.5, 0.28, 0.18, 0.28);
  } else {
    playTone(ctx, 'sawtooth', 330, 246.94, 0.22, 0.12, 0);
    playTone(ctx, 'sawtooth', 246.94, 196, 0.34, 0.14, 0.2);
  }
}
