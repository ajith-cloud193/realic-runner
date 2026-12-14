/* All sound is synthesised with the Web Audio API - no files needed. */
(function () {
  let ctx = null, master, musicGain, sfxGain, noiseBuf, timer = null;
  let nextNote = 0, step = 0;
  let muted = TR.store.get(TR.CONFIG.storage.muted, '0') === '1';

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = 0.3; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.7; sfxGain.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function tone(freq, when, dur, { type = 'sine', vol = 0.3, to = null, out = sfxGain, attack = 0.005 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, when);
    if (to) o.frequency.exponentialRampToValueAtTime(to, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g).connect(out);
    o.start(when); o.stop(when + dur + 0.02);
  }

  function noise(when, dur, { vol = 0.3, freq = 1000, to = null, type = 'lowpass', q = 1, out = sfxGain } = {}) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, when);
    if (to) f.frequency.exponentialRampToValueAtTime(to, when + dur);
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    s.connect(f).connect(g).connect(out);
    s.start(when, Math.random() * 0.5); s.stop(when + dur + 0.02);
  }

  // Background jungle track: hand drums, shaker, pentatonic flute, bird calls.
  const scale = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33];
  const melody = [0, -1, 2, -1, 3, 2, -1, -1, 1, -1, 3, -1, 4, 3, 2, -1, 0, -1, 0, 2, 3, -1, 5, -1, 4, -1, 3, 2, 0, -1, -1, -1];
  const beat = 60 / 112 / 2;

  function schedule() {
    while (nextNote < ctx.currentTime + 0.25) {
      const s = step % 16, t = nextNote;
      if (s === 0 || s === 6 || s === 8) tone(110, t, 0.22, { to: 55, vol: 0.55, out: musicGain });
      if (s === 3 || s === 11 || s === 14) tone(190, t, 0.13, { to: 120, vol: 0.28, out: musicGain });
      noise(t, 0.05, { vol: s % 2 ? 0.1 : 0.04, freq: 6000, type: 'highpass', out: musicGain });
      const n = melody[step % melody.length];
      if (n >= 0) tone(scale[n], t, beat * 1.8, { type: 'triangle', vol: 0.16, attack: 0.05, out: musicGain });
      if (s === 0) tone(73.4, t, beat * 14, { vol: 0.22, attack: 0.6, out: musicGain });
      if (Math.random() < 0.035) {
        const f = TR.utils.rand(1800, 2800);
        for (let i = 0; i < 3; i++) tone(f, t + i * 0.09, 0.07, { to: f * 1.35, vol: 0.07, out: musicGain });
      }
      nextNote += beat; step++;
    }
  }

  const sfx = {
    step: (t) => noise(t, 0.07, { vol: 0.22, freq: 500, to: 150 }),
    lane: (t) => noise(t, 0.12, { vol: 0.14, freq: 700, to: 2200, type: 'bandpass' }),
    coin: (t) => { tone(988, t, 0.09, { type: 'square', vol: 0.12 }); tone(1319, t + 0.07, 0.22, { type: 'square', vol: 0.12 }); },
    jump: (t) => { tone(260, t, 0.24, { to: 620, type: 'triangle', vol: 0.25 }); noise(t, 0.18, { vol: 0.12, freq: 900, to: 3000, type: 'bandpass' }); },
    slide: (t) => noise(t, 0.55, { vol: 0.35, freq: 2600, to: 300, type: 'bandpass', q: 0.8 }),
    crash: (t) => { noise(t, 0.5, { vol: 0.8, freq: 1800, to: 120 }); tone(150, t, 0.4, { to: 35, vol: 0.7 }); },
    fall: (t) => { tone(600, t, 0.8, { to: 80, type: 'triangle', vol: 0.3 }); noise(t + 0.7, 0.6, { vol: 0.5, freq: 1400, to: 200 }); },
    over: (t) => [392, 330, 262, 196].forEach((f, i) => tone(f, t + i * 0.22, 0.4, { type: 'triangle', vol: 0.3 }))
  };

  TR.audio = {
    /* Must be called from a click/tap/key press (browser autoplay rules). */
    unlock() { if (init() && ctx.state === 'suspended') ctx.resume(); },
    play(name) { if (ctx && !muted && ctx.state === 'running') sfx[name](ctx.currentTime); },
    startMusic() {
      if (!init() || timer) return;
      nextNote = ctx.currentTime + 0.05; step = 0;
      timer = setInterval(schedule, 60);
    },
    stopMusic() { clearInterval(timer); timer = null; },
    pause() { if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() {
      muted = !muted;
      TR.store.set(TR.CONFIG.storage.muted, muted ? '1' : '0');
      if (master) master.gain.value = muted ? 0 : 1;
      return muted;
    },
    get muted() { return muted; },
    get state() { return ctx ? ctx.state : 'none'; }
  };
})();
