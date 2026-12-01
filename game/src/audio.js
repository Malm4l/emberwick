// Tiny WebAudio synth: every sound is generated, so the entry ships no audio files and stays original.
// The context is built on the first real input, the way a browser allows it.

let ctx = null;

function ac() {
  if (ctx === null) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

function tone(freq, dur, type, gain = 0.08, slide = 0) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.06, cut = 1400) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cut;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(a.destination);
  src.start(t);
}

const VOICES = {
  chop: () => { noise(0.12, 0.1, 900); tone(180, 0.09, 'square', 0.05, -60); },
  build: () => { tone(320, 0.1, 'triangle', 0.07, 120); tone(480, 0.16, 'triangle', 0.05, 60); },
  hit: () => { noise(0.14, 0.12, 600); tone(120, 0.1, 'sawtooth', 0.06, -40); },
  hurt: () => { tone(220, 0.2, 'sawtooth', 0.08, -120); },
  eat: () => { tone(520, 0.1, 'sine', 0.07, 180); tone(660, 0.12, 'sine', 0.05, 120); },
  night: () => { tone(90, 0.8, 'sine', 0.09, -20); tone(136, 0.7, 'sine', 0.04, -10); },
  day: () => { tone(392, 0.3, 'triangle', 0.06, 80); tone(587, 0.4, 'triangle', 0.045, 40); },
};

export function play(name) {
  const voice = VOICES[name];
  if (voice) voice();
}

/** Called once per frame with the world's queued sounds. */
export function drain(world) {
  const queue = world.audio;
  if (!queue || queue.length === 0) return;
  // one voice per sound per frame: five hits landing together used to sum into a single click
  const seen = new Set();
  for (const name of queue) {
    if (seen.has(name)) continue;
    seen.add(name);
    play(name);
    if (seen.size === 3) break;
  }
  queue.length = 0;
}

export function unlock() {
  const a = ac();
  if (a && a.state === 'suspended') a.resume();
}
