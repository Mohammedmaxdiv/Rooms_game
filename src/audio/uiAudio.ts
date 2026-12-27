let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type UiToneKind =
  | 'select'
  | 'confirm'
  | 'open'
  | 'buy'
  | 'close'
  | 'perk'
  | 'round_start'
  | 'sprint_lock';

/**
 * Crisp Free Fire Clash Squad inspired synthesized UI button & shop SFX.
 * Zero latency, no external audio asset downloads.
 */
export function playUiTone(kind: UiToneKind, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const playBeep = (
      freqStart: number,
      freqEnd: number,
      dur: number,
      vol: number,
      type: OscillatorType = 'triangle',
      delay = 0,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + dur);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    };

    switch (kind) {
      case 'select':
        // Crisp tactile metallic tap
        playBeep(1180, 760, 0.042, 0.065, 'triangle', 0);
        playBeep(2350, 1480, 0.024, 0.025, 'sine', 0);
        break;
      case 'confirm':
        playBeep(680, 980, 0.055, 0.075, 'triangle', 0);
        playBeep(1040, 1380, 0.075, 0.065, 'sine', 0.04);
        break;
      case 'buy':
        // Cash/equip metallic chime
        playBeep(880, 1175, 0.06, 0.08, 'triangle', 0);
        playBeep(1320, 1760, 0.11, 0.085, 'sine', 0.045);
        playBeep(2640, 2640, 0.06, 0.028, 'sine', 0.05);
        break;
      case 'perk':
        playBeep(523, 784, 0.09, 0.07, 'sine', 0);
        playBeep(784, 1046, 0.12, 0.075, 'triangle', 0.05);
        break;
      case 'close':
        playBeep(720, 390, 0.055, 0.055, 'triangle', 0);
        break;
      case 'sprint_lock':
        playBeep(640, 920, 0.04, 0.055, 'sine', 0);
        break;
      case 'round_start':
        playBeep(330, 440, 0.14, 0.075, 'sawtooth', 0);
        playBeep(440, 660, 0.18, 0.08, 'triangle', 0.1);
        playBeep(880, 1100, 0.24, 0.05, 'sine', 0.18);
        break;
      case 'open':
      default:
        playBeep(420, 740, 0.07, 0.06, 'triangle', 0);
        break;
    }
  } catch {
    // Audio playback failure should never disrupt UI interaction
  }
}
