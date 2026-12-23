let audioCtx = null;
let unlocked = false;

function getCtx() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state !== 'running') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, duration, type = 'square', volume = 0.08, slideTo = null, delay = 0) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
  }
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export const sfx = {
  unlock() {
    const ctx = getCtx();
    if (!ctx || unlocked) return;
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      unlocked = true;
    } catch {
      // ignore
    }
  },
  jump(muted) {
    if (muted) return;
    playTone(320, 0.11, 'square', 0.07, 620);
  },
  flap(muted) {
    if (muted) return;
    playTone(420, 0.08, 'triangle', 0.09, 680);
  },
  bone(muted) {
    if (muted) return;
    playTone(587, 0.07, 'square', 0.06);
    playTone(880, 0.11, 'square', 0.06, null, 0.06);
  },
  takeoff(muted) {
    if (muted) return;
    playTone(392, 0.09, 'square', 0.07, null, 0);
    playTone(523, 0.09, 'square', 0.07, null, 0.08);
    playTone(659, 0.09, 'square', 0.07, null, 0.16);
    playTone(784, 0.18, 'square', 0.08, null, 0.24);
  },
  hit(muted) {
    if (muted) return;
    playTone(210, 0.18, 'sawtooth', 0.09, 75);
  },
  season(muted) {
    if (muted) return;
    playTone(523, 0.08, 'triangle', 0.07, null, 0);
    playTone(659, 0.08, 'triangle', 0.07, null, 0.08);
    playTone(784, 0.14, 'triangle', 0.08, null, 0.16);
  },
  gameOver(muted) {
    if (muted) return;
    playTone(392, 0.14, 'sawtooth', 0.08, 330, 0);
    playTone(311, 0.14, 'sawtooth', 0.08, 240, 0.14);
    playTone(220, 0.32, 'sawtooth', 0.09, 110, 0.28);
  }
};
