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

const FLIGHT_BPM = 115;
const FLIGHT_STEP_SEC = 60 / FLIGHT_BPM / 4;
const FLIGHT_TOTAL_STEPS = 128;

const FLIGHT_N = {
  C2: 65.41, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0,
  C3: 130.81, F3: 174.61, G3: 196.0, E3: 164.81,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5
};

const FLIGHT_CHORDS = [
  { bass: [FLIGHT_N.C3, FLIGHT_N.C2], arp: [FLIGHT_N.C5, FLIGHT_N.E5, FLIGHT_N.G5, FLIGHT_N.E5] },
  { bass: [FLIGHT_N.A2, FLIGHT_N.A2], arp: [FLIGHT_N.A4, FLIGHT_N.C5, FLIGHT_N.E5, FLIGHT_N.C5] },
  { bass: [FLIGHT_N.F2, FLIGHT_N.F3], arp: [FLIGHT_N.F4, FLIGHT_N.A4, FLIGHT_N.C5, FLIGHT_N.A4] },
  { bass: [FLIGHT_N.G2, FLIGHT_N.G3], arp: [FLIGHT_N.G4, FLIGHT_N.B4, FLIGHT_N.D5, FLIGHT_N.B4] },
  { bass: [FLIGHT_N.C3, FLIGHT_N.C2], arp: [FLIGHT_N.C5, FLIGHT_N.E5, FLIGHT_N.G5, FLIGHT_N.C6] },
  { bass: [FLIGHT_N.E2, FLIGHT_N.E3], arp: [FLIGHT_N.E4, FLIGHT_N.G4, FLIGHT_N.B4, FLIGHT_N.G4] },
  { bass: [FLIGHT_N.F2, FLIGHT_N.F3], arp: [FLIGHT_N.F4, FLIGHT_N.A4, FLIGHT_N.C5, FLIGHT_N.A4] },
  { bass: [FLIGHT_N.G2, FLIGHT_N.G3], arp: [FLIGHT_N.G4, FLIGHT_N.B4, FLIGHT_N.D5, FLIGHT_N.G5] }
];

const FLIGHT_LEAD = [
  [0, FLIGHT_N.E5, 3], [3, FLIGHT_N.G5, 3], [6, FLIGHT_N.C6, 4], [10, FLIGHT_N.B5, 2], [12, FLIGHT_N.G5, 4],
  [16, FLIGHT_N.A5, 4], [20, FLIGHT_N.G5, 2], [22, FLIGHT_N.E5, 4], [26, FLIGHT_N.C5, 2], [28, FLIGHT_N.E5, 4],
  [32, FLIGHT_N.F5, 3], [35, FLIGHT_N.G5, 3], [38, FLIGHT_N.A5, 4], [42, FLIGHT_N.G5, 2], [44, FLIGHT_N.F5, 4],
  [48, FLIGHT_N.D5, 4], [52, FLIGHT_N.E5, 2], [54, FLIGHT_N.G5, 6], [60, FLIGHT_N.D5, 4],
  [64, FLIGHT_N.E5, 3], [67, FLIGHT_N.G5, 3], [70, FLIGHT_N.C6, 4], [74, FLIGHT_N.B5, 2], [76, FLIGHT_N.G5, 4],
  [80, FLIGHT_N.B5, 4], [84, FLIGHT_N.A5, 2], [86, FLIGHT_N.G5, 4], [90, FLIGHT_N.E5, 2], [92, FLIGHT_N.G5, 4],
  [96, FLIGHT_N.A5, 3], [99, FLIGHT_N.G5, 3], [102, FLIGHT_N.F5, 4], [106, FLIGHT_N.E5, 2], [108, FLIGHT_N.F5, 4],
  [112, FLIGHT_N.G5, 6], [118, FLIGHT_N.A5, 2], [120, FLIGHT_N.B5, 4], [124, FLIGHT_N.G5, 4]
];

let musicGain = null;
let musicPlaying = false;
let musicTimer = null;
let musicStep = 0;
let musicNextTime = 0;

function ensureMusicGain(ctx) {
  if (!musicGain) {
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.7;
    musicGain.connect(ctx.destination);
  }
  return musicGain;
}

function playMusicVoice(ctx, freq, startTime, dur, type, vol) {
  const bus = ensureMusicGain(ctx);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(vol, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
  osc.connect(gain);
  gain.connect(bus);
  osc.start(startTime);
  osc.stop(startTime + dur + 0.02);
}

function scheduleFlightStep(ctx, step, time) {
  const bar = Math.floor(step / 16) % FLIGHT_CHORDS.length;
  const stepInBar = step % 16;
  const chord = FLIGHT_CHORDS[bar];

  if (stepInBar % 2 === 0) {
    const bassFreq = chord.bass[Math.floor(stepInBar / 2) % 2];
    playMusicVoice(ctx, bassFreq, time, FLIGHT_STEP_SEC * 1.7, 'sawtooth', 0.055);
  }

  const arpFreq = chord.arp[stepInBar % chord.arp.length];
  playMusicVoice(ctx, arpFreq, time, FLIGHT_STEP_SEC * 0.85, 'square', 0.022);

  for (let i = 0; i < FLIGHT_LEAD.length; i++) {
    if (FLIGHT_LEAD[i][0] === step) {
      const [, freq, lenSteps] = FLIGHT_LEAD[i];
      const dur = lenSteps * FLIGHT_STEP_SEC * 0.92;
      playMusicVoice(ctx, freq, time, dur, 'square', 0.06);
      playMusicVoice(ctx, freq * 1.003, time, dur, 'triangle', 0.048);
    }
  }
}

function runFlightScheduler() {
  if (!musicPlaying) return;
  const ctx = getCtx();
  if (!ctx) return;
  while (musicNextTime < ctx.currentTime + 0.14) {
    scheduleFlightStep(ctx, musicStep, musicNextTime);
    musicNextTime += FLIGHT_STEP_SEC;
    musicStep = (musicStep + 1) % FLIGHT_TOTAL_STEPS;
  }
  musicTimer = setTimeout(runFlightScheduler, 40);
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
  setMusicMuted(muted) {
    const ctx = getCtx();
    if (!ctx || !musicGain) return;
    musicGain.gain.setValueAtTime(muted ? 0 : 0.7, ctx.currentTime);
  },
  startFlightMusic(muted) {
    const ctx = getCtx();
    if (!ctx) return;
    const bus = ensureMusicGain(ctx);
    bus.gain.setValueAtTime(muted ? 0 : 0.7, ctx.currentTime);
    if (musicPlaying) return;
    musicPlaying = true;
    musicStep = 0;
    musicNextTime = ctx.currentTime + 0.06;
    runFlightScheduler();
  },
  stopFlightMusic() {
    musicPlaying = false;
    if (musicTimer) {
      clearTimeout(musicTimer);
      musicTimer = null;
    }
    const ctx = getCtx();
    if (ctx && musicGain) {
      musicGain.gain.setValueAtTime(0, ctx.currentTime);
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
  bone(muted, comboMult = 1) {
    if (muted) return;
    const pitchSteps = [1, 1.122, 1.26, 1.414];
    const mult = pitchSteps[Math.min(pitchSteps.length - 1, Math.max(0, comboMult - 1))];
    playTone(Math.round(587 * mult), 0.07, 'square', 0.06);
    playTone(Math.round(880 * mult), 0.11, 'square', 0.06, null, 0.06);
  },
  nearMiss(muted) {
    if (muted) return;
    playTone(740, 0.05, 'triangle', 0.06, 988, 0);
    playTone(1046, 0.08, 'triangle', 0.05, null, 0.05);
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
  windWarn(muted) {
    if (muted) return;
    playTone(320, 0.18, 'triangle', 0.05, 520, 0);
    playTone(480, 0.2, 'sine', 0.04, 280, 0.15);
  },
  mud(muted) {
    if (muted) return;
    playTone(170, 0.12, 'sawtooth', 0.06, 95, 0);
  },
  gameOver(muted) {
    if (muted) return;
    playTone(392, 0.14, 'sawtooth', 0.08, 330, 0);
    playTone(311, 0.14, 'sawtooth', 0.08, 240, 0.14);
    playTone(220, 0.32, 'sawtooth', 0.09, 110, 0.28);
  }
};
