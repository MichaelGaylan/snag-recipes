// Snag sounds (RCP-005): little synthesised noises, made on the spot (no sound files, nothing downloaded).
// Used by the snag moment on the page, the phone app's snag, shiny stickers and cook-mode timers.
// "sounds" in storage turns them off (Settings › Sounds). Kept on this device only.
(() => {
  const g = typeof window !== 'undefined' ? window : self;
  if (g.SnagSound) return;
  let ctx = null, on = true;
  try { chrome.storage.local.get('sounds').then(d => { on = d.sounds !== false; }).catch(() => {}); } catch (e) {}
  try { chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c.sounds) on = c.sounds.newValue !== false; }); } catch (e) {}

  function ac() {
    const C = g.AudioContext || g.webkitAudioContext;
    if (!C) return null;
    if (!ctx) { try { ctx = new C(); } catch (e) { return null; } }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  // One note: a wave that slides from f0 to f1, fading in fast and out slowly.
  function note(c, at, f0, f1, dur, type, vol) {
    const o = c.createOscillator(), v = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, at);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    v.gain.setValueAtTime(0.0001, at);
    v.gain.exponentialRampToValueAtTime(vol || 0.2, at + 0.012);
    v.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(v).connect(c.destination);
    o.start(at); o.stop(at + dur + 0.05);
  }
  // A soft rush of air (filtered noise) for the hand swooping down.
  function whoosh(c, at, dur) {
    const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, at); f.frequency.exponentialRampToValueAtTime(1800, at + dur);
    v.gain.value = 0.22;
    s.connect(f).connect(v).connect(c.destination);
    s.start(at);
  }
  const SOUNDS = {
    reach: (c, t) => whoosh(c, t, 0.45),
    grab: (c, t) => { note(c, t, 520, 160, 0.12, 'sine', 0.35); note(c, t + 0.1, 784, 0, 0.18, 'triangle', 0.18); note(c, t + 0.2, 1175, 0, 0.35, 'triangle', 0.16); },
    nope: (c, t) => { note(c, t, 392, 0, 0.16, 'triangle', 0.18); note(c, t + 0.17, 294, 0, 0.3, 'triangle', 0.18); },
    sparkle: (c, t) => { [1319, 1568, 2093, 2637].forEach((f, i) => note(c, t + i * 0.07, f, 0, 0.3, 'sine', 0.1)); },
    tick: (c, t) => note(c, t, 1200, 0, 0.05, 'square', 0.04),
    timer: (c, t) => { for (let i = 0; i < 3; i++) { note(c, t + i * 0.32, 880, 0, 0.16, 'square', 0.12); note(c, t + i * 0.32 + 0.16, 1175, 0, 0.14, 'square', 0.1); } },
  };
  // force: play even when sounds are off (cook-mode timers still ring; that is their job).
  function play(name, force) {
    if (!on && !force) return;
    const c = ac(), fn = SOUNDS[name];
    if (!c || !fn) return;
    try { fn(c, c.currentTime + 0.02); } catch (e) {}
  }
  const setOn = (v) => { on = !!v; try { chrome.storage.local.set({ sounds: !!v }); } catch (e) {} };
  g.SnagSound = { play, isOn: () => on, setOn, unlock: () => ac() };
})();
