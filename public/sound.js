// Sound effects, a tiny music-box christmas jingle (public-domain tunes, synthesised), and mic "blow" detection.
let AC, NB, master, music = { on: true, playing: false, tune: 0, idx: 0, next: 0, timer: 0, el: null };

export function audio() {
  if (!AC) {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 1; master.connect(AC.destination); } catch { }
  }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
const noiseBuf = () => {
  if (NB) return NB;
  NB = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
  const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return NB;
};
const rand = (a, b) => a + Math.random() * (b - a);
function burst({ f = 2000, q = 1, type = 'bandpass', dur = .08, gain = .3, f2 }) {
  const a = audio(); if (!a) return;
  const s = a.createBufferSource(); s.buffer = noiseBuf(); s.playbackRate.value = rand(.8, 1.2);
  const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, a.currentTime + dur);
  const g = a.createGain(); g.gain.setValueAtTime(gain, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + dur);
  s.connect(fl).connect(g).connect(master); s.start(a.currentTime, rand(0, .5)); s.stop(a.currentTime + dur + .02);
}
function tone(freq, { dur = .25, type = 'sine', gain = .15, at = 0, slideTo, out } = {}) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(freq, a.currentTime + at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + at + dur);
  g.gain.setValueAtTime(0.0001, a.currentTime + at); g.gain.exponentialRampToValueAtTime(gain, a.currentTime + at + .008);
  g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + at + dur);
  o.connect(g).connect(out || master); o.start(a.currentTime + at); o.stop(a.currentTime + at + dur + .05);
}
let lastPop = 0, lastSwish = 0, lastWind = 0;
export const sfx = {
  pop() { const n = performance.now(); if (n - lastPop < 24) return; lastPop = n; burst({ f: rand(900, 2600), q: .8, dur: .07, gain: .35 }); tone(rand(260, 380), { dur: .07, gain: .12, slideTo: 90 }); },
  swish() { const n = performance.now(); if (n - lastSwish < 110) return; lastSwish = n; burst({ f: 3200, f2: 900, type: 'lowpass', dur: .16, gain: .07 }); },
  whoosh() { const n = performance.now(); if (n - lastWind < 300) return; lastWind = n; burst({ f: 500, f2: 2600, q: .5, type: 'bandpass', dur: .5, gain: .12 }); },
  tear() { burst({ f: 2400, q: .6, type: 'highpass', dur: .35, gain: .2 }); },
  boing() { tone(300, { dur: .3, type: 'triangle', gain: .2, slideTo: 700 }); },
  chime() { [659, 784, 988, 1318].forEach((f, i) => tone(f, { dur: .8, type: 'triangle', gain: .13, at: i * .11 })); },
  shutter() { burst({ f: 4000, type: 'highpass', dur: .05, gain: .3 }); setTimeout(() => burst({ f: 3000, type: 'highpass', dur: .07, gain: .25 }), 70); },
  tick() { tone(1500, { dur: .05, gain: .06 }); },
  beep() { tone(880, { dur: .12, type: 'square', gain: .05 }); },
  go() { tone(1320, { dur: .25, type: 'triangle', gain: .1 }); },
};

/* ───────── music: music-box jingle ───────── */
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = s => { const m = /^([A-G])(\d)$/.exec(s); return 440 * Math.pow(2, (N[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
const T = (bpm, beatsPerBar, s) => ({ bpm, bar: beatsPerBar, notes: s.split(' ').map(x => { const [n, b] = x.split(':'); return [n === 'r' ? null : hz(n), +b]; }) });
const TUNES = [
  // jingle bells (chorus)
  T(128, 4, 'E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2 r:2'),
  // we wish you a merry christmas
  T(150, 3, 'G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1 E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:3 r:3'),
];
let fx;
function musicBus() {
  if (fx) return fx;
  const a = audio(), bus = a.createGain(); bus.gain.value = .5;
  const dl = a.createDelay(1); dl.delayTime.value = .27; const fb = a.createGain(); fb.gain.value = .32; const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  bus.connect(master); bus.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(master);
  return fx = bus;
}
function bell(f, at, len) {
  const a = audio(), bus = musicBus();
  tone(f, { dur: Math.max(.5, len * 1.6), type: 'sine', gain: .11, at, out: bus });
  tone(f * 2, { dur: .5, type: 'triangle', gain: .035, at, out: bus });
  tone(f * 3.01, { dur: .18, type: 'sine', gain: .015, at, out: bus });
}
function pump() {
  if (!music.on || !music.playing || !AC) return;
  const tune = TUNES[music.tune], spb = 60 / tune.bpm;
  if (music.next < AC.currentTime) music.next = AC.currentTime + .05;
  while (music.next < AC.currentTime + .4) {
    const [f, b] = tune.notes[music.idx];
    if (f) { bell(f, music.next - AC.currentTime, b * spb); if (music.idx % 2 === 0) burst({ f: 7000, type: 'highpass', dur: .05, gain: .012 }); }
    music.next += b * spb; music.idx++;
    if (music.idx >= tune.notes.length) { music.idx = 0; music.tune = (music.tune + 1) % TUNES.length; return pumpLater(); }
  }
  pumpLater();
}
const pumpLater = () => { clearTimeout(music.timer); music.timer = setTimeout(pump, 120); };
export async function startMusic() {
  if (music.playing || !music.on) return; audio(); music.playing = true;
  if (music.el === null) { try { const r = await fetch('/music.mp3', { method: 'HEAD' }); const ct = r.headers.get('content-type') || ''; music.el = r.ok && /audio|mpeg|octet/.test(ct) ? new Audio('/music.mp3') : false; } catch { music.el = false; } if (music.el) { music.el.loop = true; music.el.volume = .55; } }
  if (music.el) music.el.play().catch(() => { }); else pump();
}
export function toggleMusic() {
  music.on = !music.on;
  if (!music.on) { clearTimeout(music.timer); music.playing = false; music.el && music.el.pause(); } else startMusic();
  return music.on;
}
export const musicOn = () => music.on;

/* ───────── mic: blow detection ───────── */
export const mic = { ok: false, blow: 0, rms: 0 };
let an, td, fd, floor = .01;
export function attachMic(stream) {
  try {
    const a = audio(); if (!a || !stream.getAudioTracks().length) return;
    an = a.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .3;
    a.createMediaStreamSource(stream).connect(an); td = new Float32Array(an.fftSize); fd = new Uint8Array(an.frequencyBinCount); mic.ok = true;
  } catch (e) { console.warn('mic', e); }
}
export function updateMic() {
  if (!an) return;
  an.getFloatTimeDomainData(td); an.getByteFrequencyData(fd);
  let s = 0; for (let i = 0; i < td.length; i++) s += td[i] * td[i]; const rms = Math.sqrt(s / td.length); mic.rms = rms;
  const bins = fd.length, low = avg(fd, 1, Math.floor(bins * .06)), mid = avg(fd, Math.floor(bins * .06), Math.floor(bins * .3)), high = avg(fd, Math.floor(bins * .3), bins);
  if (rms < floor * 2 + .01) floor += (rms - floor) * .02;
  // a breath is loud, noisy and low-heavy; speech has a clear mid-band peak
  const noisy = low > mid * .9 && low > high * 1.1 ? 1 : .35;
  const target = Math.max(0, Math.min(1, (rms - Math.max(.05, floor * 3.5)) / .1)) * noisy;
  mic.blow += (target - mic.blow) * .35;
}
const avg = (a, i, j) => { let s = 0, n = 0; for (; i < j; i++, n++) s += a[i]; return n ? s / n : 0; };
