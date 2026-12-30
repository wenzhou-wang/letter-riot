// Sounds are synthesized, so there are no audio files to ship.
let ctx: AudioContext | undefined;
let muted = false;

export function setMuted(value: boolean): void {
  muted = value;
}

/** Set when the app is put away: iOS can bring the old context back silent, or not at all. */
let stale = false;

/** Must be called from a tap: mobile browsers block audio until then. */
export function unlockAudio(): void {
  if (typeof AudioContext === 'undefined') return;
  if (stale) {
    void ctx?.close().catch(() => {});
    ctx = undefined;
    stale = false;
  }
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') void ctx.resume().catch(() => {});
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    const current = ctx;
    if (!current) return;
    if (document.hidden) {
      stale = true;
      return;
    }
    // Wake it for sounds that come before the next touch, like a friend starting a round.
    void current.suspend().catch(() => {});
    setTimeout(() => {
      if (current === ctx) void current.resume().catch(() => {});
    }, 300);
  });
  // The first touch starts the sound (a link opened from another app can't), and after time away the next one swaps in a fresh context. Capture phase, so it is ready for that tap's own sound.
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
    document.addEventListener(type, unlockAudio, true);
  }
}

function tone(freq: number, length: number, type: OscillatorType = 'triangle', delay = 0, volume = 0.12): void {
  if (muted || !ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + length);
}

const buzz = (pattern: number | number[]) => {
  if (!muted) navigator.vibrate?.(pattern);
};

export const sfx = {
  tile(step: number) {
    tone(330 * 2 ** (step / 12), 0.09);
    buzz(8);
  },
  good(length: number) {
    [0, 4, 7, 12].slice(0, Math.min(4, length - 1)).forEach((n, i) => tone(523 * 2 ** (n / 12), 0.16, 'triangle', i * 0.06));
    buzz(30);
  },
  duplicate() {
    tone(300, 0.1, 'square', 0, 0.05);
    tone(300, 0.1, 'square', 0.12, 0.05);
  },
  bad() {
    tone(130, 0.2, 'sawtooth', 0, 0.07);
    buzz([30, 40, 30]);
  },
  count() {
    tone(520, 0.12);
  },
  go() {
    tone(1040, 0.35);
  },
  hint() {
    tone(880, 0.14, 'sine', 0, 0.06);
  },
  /** A soft bubble pop. */
  react() {
    tone(620, 0.08, 'sine', 0, 0.07);
    tone(930, 0.1, 'sine', 0.05, 0.05);
  },
  warn() {
    tone(988, 0.05, 'square', 0, 0.04);
  },
  /** Da-da-da-daaa: a held chord with sparkles on top. */
  win() {
    [523, 659, 784].forEach((f, i) => tone(f, 0.14, 'triangle', i * 0.12));
    [523, 659, 784, 1047].forEach((f) => tone(f, 0.9, 'triangle', 0.38, 0.07));
    [1568, 2093, 1760, 2637, 2093, 3136].forEach((f, i) => tone(f, 0.12, 'sine', 0.5 + i * 0.09, 0.04));
    buzz([60, 60, 60, 60, 220]);
  },
  end() {
    [784, 659, 523].forEach((f, i) => tone(f, 0.3, 'triangle', i * 0.14));
    buzz(200);
  },
};
