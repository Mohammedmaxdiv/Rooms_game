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

const LUXURY_WEAPON_IDS = new Set<string>([
  'ak_dragon_gold',
  'scar_titanium_royal',
  'mp5_cyber_ruby',
  'awm_obsidian_crown',
  'shotgun_inferno_damascus',
  'deagle_imperial_gold',
]);

export function playGunshotSfx(
  weaponId: WeaponDef['id'],
  enabled: boolean,
  volumeScale = 1,
): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const v = Math.max(0.08, Math.min(1, volumeScale));
  const isLuxury = LUXURY_WEAPON_IDS.has(weaponId);

  if (
    weaponId === 'sniper' ||
    weaponId === 'awm' ||
    weaponId === 'm24' ||
    weaponId === 'awm_obsidian_crown'
  ) {
    // Thunderous Free Fire AWM shockwave + supersonic whip + bolt ring
    playNoiseBurst(ctx, 0.025, 'highpass', 3600, 1200, 0.34 * v);
    playNoiseBurst(ctx, 0.34, 'bandpass', 1800, 180, 0.36 * v, 0.004);
    playTone(ctx, 'sawtooth', weaponId === 'awm' || weaponId === 'awm_obsidian_crown' ? 132 : 155, 34, 0.28, 0.34 * v);
    playTone(ctx, 'triangle', 420, 72, 0.14, 0.18 * v, 0.006);
    playTone(ctx, 'square', 1340, 880, 0.04, 0.07 * v, 0.09);
  } else if (weaponId === 'shotgun' || weaponId === 'shotgun_inferno_damascus') {
    // Deep M1014 / M1887 chest punch + crisp buckshot blast + pump rack snap
    playNoiseBurst(ctx, 0.024, 'highpass', 2800, 950, 0.34 * v);
    playNoiseBurst(ctx, 0.24, 'lowpass', 2400, 145, 0.38 * v, 0.003);
    playTone(ctx, 'triangle', 148, 34, 0.19, 0.3 * v);
    playTone(ctx, 'sawtooth', 260, 52, 0.12, 0.16 * v, 0.005);
    playTone(ctx, 'square', 720, 540, 0.032, 0.06 * v, 0.11);
  } else if (
    weaponId === 'tactical_smg' ||
    weaponId === 'mp5a5' ||
    weaponId === 'mp5_cyber_ruby'
  ) {
    // Rapid staccato MP5/MP40 pop with bright mechanical bolt clatter
    playNoiseBurst(ctx, 0.014, 'highpass', 3400, 1400, 0.2 * v);
    playNoiseBurst(ctx, 0.062, 'bandpass', 2650, 780, 0.2 * v, 0.002);
    playTone(ctx, 'triangle', 275, 92, 0.045, 0.14 * v);
    playTone(ctx, 'square', 1220, 740, 0.018, 0.045 * v, 0.012);
  } else if (
    weaponId === 'pistol' ||
    weaponId === 'm1911' ||
    weaponId === 'deagle_imperial_gold'
  ) {
    // Desert Eagle / M1911 sharp crack & metallic slide slap
    const isDeagle = weaponId === 'deagle_imperial_gold';
    playNoiseBurst(ctx, 0.018, 'highpass', 3200, 1100, (isDeagle ? 0.32 : 0.22) * v);
    playNoiseBurst(ctx, isDeagle ? 0.14 : 0.095, 'bandpass', 2100, 480, (isDeagle ? 0.28 : 0.21) * v);
    playTone(ctx, 'sawtooth', isDeagle ? 185 : 220, isDeagle ? 48 : 68, isDeagle ? 0.11 : 0.075, (isDeagle ? 0.22 : 0.14) * v);
    playTone(ctx, 'triangle', 1460, 920, 0.025, 0.055 * v, 0.015);
  } else if (weaponId === 'scarl' || weaponId === 'm4a1' || weaponId === 'scar_titanium_royal') {
    // Surgical Free Fire SCAR / M4A1 snappy crack + tight low punch
    playNoiseBurst(ctx, 0.016, 'highpass', 3500, 1300, 0.26 * v);
    playNoiseBurst(ctx, 0.095, 'bandpass', 2350, 520, 0.24 * v, 0.002);
    playTone(ctx, 'triangle', 225, 64, 0.072, 0.19 * v);
    playTone(ctx, 'square', 1120, 680, 0.022, 0.052 * v, 0.014);
  } else {
    // AK-47 / M249 heavy punchy chest kick + sharp metallic bolt ring
    playNoiseBurst(ctx, 0.018, 'highpass', 3100, 1050, 0.28 * v);
    playNoiseBurst(ctx, 0.125, 'bandpass', 1950, 380, 0.27 * v, 0.002);
    playTone(ctx, 'sawtooth', 182, 48, 0.095, 0.22 * v);
    playTone(ctx, 'square', 960, 590, 0.026, 0.06 * v, 0.016);
  }

  // Luxury Rare/Epic/Legendary crystal-gold chamber harmonic tail
  if (isLuxury) {
    playTone(ctx, 'sine', 2480, 1860, 0.085, 0.048 * v, 0.008);
    playTone(ctx, 'sine', 3720, 2940, 0.065, 0.028 * v, 0.016);
  }
}

export function playHitConfirmSfx(
  isHeadshot: boolean,
  enabled: boolean,
  weaponId?: WeaponDef['id'] | 'melee_scythe' | 'melee_knife' | 'fist',
): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  if (isHeadshot) {
    // Free-Fire-style crisp sharp snap/crack + lingering metallic ringing chime
    playNoiseBurst(ctx, 0.055, 'bandpass', 4600, 1450, 0.28);
    playTone(ctx, 'square', 2180, 1480, 0.045, 0.16);
    playTone(ctx, 'sine', 1680, 2460, 0.11, 0.26, 0.012);
    // High metallic ring tail ("ting")
    playTone(ctx, 'sine', 2920, 2760, 0.26, 0.13, 0.025);
    playTone(ctx, 'sine', 4380, 4120, 0.22, 0.065, 0.032);
    return;
  }

  // Distinct per-weapon body hit confirmation
  if (weaponId === 'sniper' || weaponId === 'awm' || weaponId === 'm24') {
    playNoiseBurst(ctx, 0.065, 'lowpass', 1400, 280, 0.22);
    playTone(ctx, 'triangle', 260, 95, 0.09, 0.22);
    playTone(ctx, 'sine', 880, 420, 0.045, 0.09);
  } else if (weaponId === 'shotgun') {
    playNoiseBurst(ctx, 0.085, 'bandpass', 1200, 220, 0.25);
    playTone(ctx, 'triangle', 320, 110, 0.08, 0.19);
  } else if (weaponId === 'melee_scythe' || weaponId === 'melee_knife') {
    playNoiseBurst(ctx, 0.075, 'highpass', 1900, 620, 0.2);
    playTone(ctx, 'sawtooth', weaponId === 'melee_scythe' ? 420 : 620, 180, 0.065, 0.14);
  } else if (weaponId === 'fist') {
    playNoiseBurst(ctx, 0.055, 'lowpass', 950, 160, 0.22);
    playTone(ctx, 'sine', 190, 65, 0.075, 0.24);
  } else if (weaponId === 'tactical_smg' || weaponId === 'mp5a5') {
    playTone(ctx, 'triangle', 920, 460, 0.042, 0.13);
    playNoiseBurst(ctx, 0.025, 'highpass', 2600, 1400, 0.07);
  } else if (weaponId === 'pistol' || weaponId === 'm1911') {
    playTone(ctx, 'triangle', 760, 360, 0.05, 0.14);
  } else {
    // Assault rifles crisp body tick
    playTone(ctx, 'triangle', 700, 320, 0.052, 0.15);
    playNoiseBurst(ctx, 0.028, 'bandpass', 2400, 1100, 0.08);
  }
}

export function playMeleeSwingSfx(
  kind: 'scythe' | 'knife' | 'fist',
  enabled: boolean,
): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  if (kind === 'scythe') {
    playNoiseBurst(ctx, 0.22, 'bandpass', 420, 2100, 0.22);
    playTone(ctx, 'sawtooth', 240, 88, 0.16, 0.08);
  } else if (kind === 'knife') {
    playNoiseBurst(ctx, 0.1, 'highpass', 1800, 4200, 0.18);
    playTone(ctx, 'sine', 640, 280, 0.07, 0.06);
  } else {
    playNoiseBurst(ctx, 0.09, 'lowpass', 980, 240, 0.16);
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

export function playFootstepSfx(
  enabled: boolean,
  volumeScale = 1,
  isEnemy = false,
  surface: 'dirt' | 'wood' | 'metal' | 'sand' | 'grass' | 'asphalt' | 'rock' = 'dirt',
  isRunning = false,
): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const runMult = isRunning ? 1.38 : 1.0;
  const v = Math.max(0.03, Math.min(1, volumeScale * runMult));

  if (surface === 'metal') {
    // High crisp metallic ring tap
    playNoiseBurst(ctx, 0.042, 'highpass', 1800, 900, 0.14 * v);
    playTone(ctx, 'triangle', isEnemy ? 620 : 780, 320, 0.055, 0.1 * v);
  } else if (surface === 'wood') {
    // Clear hollow wooden knock
    playNoiseBurst(ctx, 0.05, 'bandpass', 920, 360, 0.13 * v);
    playTone(ctx, 'triangle', isEnemy ? 210 : 250, 120, 0.06, 0.11 * v);
  } else if (surface === 'asphalt' || surface === 'rock') {
    playNoiseBurst(ctx, 0.048, 'bandpass', 1100, 320, 0.1 * v);
    playTone(ctx, 'sine', 160, 82, 0.04, 0.06 * v);
  } else if (isEnemy) {
    // Muffled dirt/sand/grass with slightly heavier crunch for enemy readability
    playNoiseBurst(ctx, 0.055, 'bandpass', 580, 190, 0.12 * v);
    playTone(ctx, 'sine', 115, 58, 0.045, 0.06 * v);
  } else {
    playNoiseBurst(ctx, 0.046, 'lowpass', 640, 165, 0.078 * v);
  }
}

export function playRecoilClickSfx(enabled: boolean, volumeScale = 0.65): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const v = Math.max(0.05, Math.min(1, volumeScale));
  playTone(ctx, 'square', 1120, 480, 0.018, 0.05 * v, 0.018);
  playNoiseBurst(ctx, 0.014, 'highpass', 3200, 1400, 0.045 * v, 0.022);
}

export function playExplosionSfx(enabled: boolean, volumeScale = 1): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const v = Math.max(0.1, Math.min(1, volumeScale));
  playNoiseBurst(ctx, 0.68, 'lowpass', 1400, 95, 0.42 * v);
  playTone(ctx, 'sawtooth', 110, 28, 0.52, 0.34 * v);
  playNoiseBurst(ctx, 0.32, 'bandpass', 2200, 380, 0.18 * v, 0.04);
}

export function playAmbientTickSfx(
  zone: 'mountain' | 'coast' | 'hills' | 'city',
  enabled: boolean,
): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  if (zone === 'mountain') {
    // Soft mountain wind breeze
    playNoiseBurst(ctx, 1.8, 'bandpass', 380, 620, 0.032);
  } else if (zone === 'coast') {
    // Gentle rolling sea waves
    playNoiseBurst(ctx, 2.1, 'lowpass', 520, 180, 0.042);
  } else if (zone === 'hills') {
    // Occasional distant forest bird chirp
    playTone(ctx, 'sine', 2480, 3120, 0.11, 0.025);
    playTone(ctx, 'sine', 2840, 2240, 0.14, 0.02, 0.14);
  } else {
    // Faint urban low air hum
    playNoiseBurst(ctx, 1.5, 'lowpass', 240, 140, 0.018);
  }
}

export function playBotCalloutSfx(
  kind: 'hurt' | 'alert',
  enabled: boolean,
  volumeScale = 0.7,
): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const v = Math.max(0.08, Math.min(1, volumeScale));
  if (kind === 'hurt') {
    playTone(ctx, 'sawtooth', 260, 145, 0.14, 0.075 * v);
    playNoiseBurst(ctx, 0.09, 'bandpass', 900, 420, 0.055 * v);
  } else {
    // Crisp tactical radio chirp
    playTone(ctx, 'sine', 1320, 1760, 0.06, 0.05 * v);
    playTone(ctx, 'sine', 1760, 1540, 0.05, 0.045 * v, 0.07);
  }
}

export function playTeamPingSfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playTone(ctx, 'sine', 880, 1320, 0.07, 0.085);
  playTone(ctx, 'triangle', 1320, 1760, 0.09, 0.06, 0.075);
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

export function playReloadDoneSfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playTone(ctx, 'triangle', 920, 1480, 0.045, 0.09, 0);
  playNoiseBurst(ctx, 0.03, 'highpass', 2400, 1200, 0.06, 0.01);
}

export function playKnockdownSfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playNoiseBurst(ctx, 0.08, 'bandpass', 1800, 420, 0.2, 0);
  playTone(ctx, 'triangle', 440, 220, 0.12, 0.16, 0);
  playTone(ctx, 'sine', 880, 1175, 0.11, 0.13, 0.03);
}

export function playKillStreakSfx(
  streak: number,
  isHeadshot: boolean,
  enabled: boolean,
): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const clamped = Math.max(1, Math.min(5, streak));
  const basePitch = 523.25 * Math.pow(1.12246, clamped - 1);
  playNoiseBurst(ctx, 0.07, 'highpass', 2600, 900, 0.16, 0);
  playTone(ctx, 'triangle', basePitch, basePitch * 1.5, 0.14, 0.18, 0);
  playTone(ctx, 'sine', basePitch * 1.5, basePitch * 2.0, 0.2, 0.15, 0.05);
  if (isHeadshot || clamped >= 3) {
    playTone(ctx, 'sine', basePitch * 2.5, basePitch * 3.0, 0.24, 0.11, 0.09);
  }
}

export function playGrenadePinSfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playTone(ctx, 'sine', 1650, 2200, 0.055, 0.09, 0);
  playNoiseBurst(ctx, 0.05, 'bandpass', 2800, 900, 0.07, 0.02);
}

export function playGrenadeBounceSfx(enabled: boolean, volumeScale = 0.7): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const v = Math.max(0.05, Math.min(1, volumeScale));
  playNoiseBurst(ctx, 0.045, 'bandpass', 1100, 320, 0.12 * v, 0);
  playTone(ctx, 'triangle', 310, 140, 0.055, 0.1 * v, 0);
}

export function playBooyahSfx(enabled: boolean): void {
  if (!enabled) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playTone(ctx, 'triangle', 523.25, 523.25, 0.14, 0.16, 0);
  playTone(ctx, 'triangle', 659.25, 659.25, 0.14, 0.16, 0.11);
  playTone(ctx, 'triangle', 783.99, 783.99, 0.16, 0.18, 0.22);
  playTone(ctx, 'sine', 1046.5, 1046.5, 0.45, 0.22, 0.34);
  playTone(ctx, 'triangle', 523.25, 1046.5, 0.42, 0.12, 0.34);
}

