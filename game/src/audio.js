// Procedural sound: every effect is synthesised with WebAudio, so the game
// ships no audio files and makes no network request.
let ctx = null;
let muted = false;

function audioCtx() {
  if (!ctx) {
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      ctx = new AC();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, gain, slideTo) {
  if (muted) return;
  const ac = audioCtx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur + 0.02);
}

function noise(dur, gain, lowpass) {
  if (muted) return;
  const ac = audioCtx();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(ac.destination);
  src.start();
}

export function playThud(strength) {
  if (strength < 0.12) return;
  noise(0.12, Math.min(0.5, strength * 0.5), 400 + strength * 600);
  tone(90 + strength * 60, 0.1, 'sine', Math.min(0.3, strength * 0.3), 50);
}

export function playPop() {
  tone(520, 0.08, 'triangle', 0.18, 760);
}

export function playPlace() {
  tone(240, 0.07, 'square', 0.1, 180);
}

export function playBoom() {
  noise(0.7, 0.6, 900);
  tone(70, 0.6, 'sine', 0.5, 30);
}

export function playWin() {
  const notes = [523, 659, 784, 1046];
  notes.forEach((n, i) => {
    setTimeout(() => tone(n, 0.22, 'triangle', 0.2), i * 110);
  });
}

export function playLose() {
  tone(320, 0.3, 'sawtooth', 0.12, 140);
  setTimeout(() => tone(210, 0.4, 'sawtooth', 0.12, 90), 160);
}
