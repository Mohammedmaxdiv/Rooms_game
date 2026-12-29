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
  | 'equip'
  | 'error'
  | 'level_up'
  | 'close'
  | 'perk'
  | 'round_start'
  | 'sprint_lock';

/**
 * Crisp Free Fire inspired synthesized UI button, shop, equip & level-up SFX.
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
      gain.gain.linearRampToValueAtTime(vol, now + delay + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.015);
    };

    switch (kind) {
      case 'select':
        // Glassy-metallic Free Fire tactical UI tap
        playBeep(1480, 920, 0.032, 0.068, 'triangle', 0);
        playBeep(2960, 1840, 0.018, 0.032, 'sine', 0);
        playBeep(640, 480, 0.028, 0.03, 'sine', 0.006);
        break;
      case 'confirm':
        // Ready / Start Match resonant metallic double-chime
        playBeep(740, 1120, 0.055, 0.08, 'triangle', 0);
        playBeep(1120, 1680, 0.085, 0.075, 'sine', 0.038);
        playBeep(2240, 2240, 0.045, 0.028, 'sine', 0.048);
        break;
      case 'buy':
        // Gold-coin & vault unlock crystal cascade
        playBeep(987.77, 1318.5, 0.055, 0.085, 'triangle', 0);
        playBeep(1318.5, 1760, 0.08, 0.09, 'sine', 0.045);
        playBeep(1975.5, 2637, 0.14, 0.075, 'sine', 0.095);
        break;
      case 'equip':
        // Mechanical chamber rack & lock click
        playBeep(520, 860, 0.032, 0.075, 'square', 0);
        playBeep(1420, 980, 0.042, 0.065, 'triangle', 0.034);
        break;
      case 'error':
        // Crisp low double denial buzz
        playBeep(280, 190, 0.075, 0.07, 'sawtooth', 0);
        playBeep(210, 150, 0.09, 0.065, 'sawtooth', 0.075);
        break;
      case 'level_up':
        // Grand golden Lobby rank-up ascending chord arpeggio + crystal tail
        playBeep(523.25, 523.25, 0.14, 0.09, 'triangle', 0);
        playBeep(659.25, 659.25, 0.15, 0.095, 'triangle', 0.085);
        playBeep(783.99, 783.99, 0.16, 0.1, 'triangle', 0.17);
        playBeep(1046.5, 1046.5, 0.36, 0.115, 'sine', 0.255);
        playBeep(1318.5, 1318.5, 0.34, 0.08, 'sine', 0.27);
        playBeep(1567.98, 2093, 0.42, 0.06, 'sine', 0.31);
        break;
      case 'perk':
        playBeep(587.33, 880, 0.085, 0.075, 'sine', 0);
        playBeep(880, 1174.66, 0.12, 0.078, 'triangle', 0.048);
        break;
      case 'close':
        playBeep(780, 410, 0.048, 0.058, 'triangle', 0);
        playBeep(1320, 620, 0.03, 0.025, 'sine', 0);
        break;
      case 'sprint_lock':
        playBeep(680, 960, 0.038, 0.058, 'sine', 0);
        break;
      case 'round_start':
        playBeep(330, 440, 0.14, 0.075, 'sawtooth', 0);
        playBeep(440, 660, 0.18, 0.08, 'triangle', 0.1);
        playBeep(880, 1100, 0.24, 0.05, 'sine', 0.18);
        break;
      case 'open':
      default:
        playBeep(480, 820, 0.062, 0.065, 'triangle', 0);
        playBeep(960, 1440, 0.04, 0.03, 'sine', 0.015);
        break;
    }
  } catch {
    // Audio playback failure should never disrupt UI interaction
  }
}
