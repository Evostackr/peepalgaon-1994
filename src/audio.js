// PEEPALGAON 1994 — procedural horror audio (no assets, pure WebAudio)
// v3: realistic synced thunder + dynamic rain w/ indoor muffling + wind/micro-scares.
// Backwards compatible: every v2 public method keeps its signature (extra optional
// `pos` arg where it had one). New: flashThunder, setIndoor, tick, deadSilence,
// distantThud, whisperBehind, windGust, unlock.
export class HorrorAudio {
  constructor() {
    this.on = false;
    this.heartTimer = null;
    this.chaseNodes = null;
    this.rainGain = null;
    this.vol = 0.9;
    this.drone = null;
    this._proxHeart = false;
    // v3 state
    this.ambBus = null;      // duckable ambience bus (rain/wind/drone/thunder) -> master
    this.weatherLP = null;   // indoor/outdoor muffle filter -> ambBus
    this.windGain = null;
    this.whistleGain = null;
    this._indoorTarget = 0;
    this._white8 = null; this._pink8 = null; this._brown8 = null;
    this._lis = { x: 0, y: 1.6, z: 0, fx: 0, fy: 0, fz: -1 };
    this._gustT = 8; this._dropT = 0.2; this._stingT = 28;
    this._silUntil = 0;
    this._shellUntil = 0;
    this._unlocked = false;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.vol;
    // simple reverb via feedback delay
    this.verb = this.ctx.createDelay(1.0);
    this.verb.delayTime.value = 0.23;
    this.verbFb = this.ctx.createGain(); this.verbFb.gain.value = 0.35;
    this.verbWet = this.ctx.createGain(); this.verbWet.gain.value = 0.3;
    this.verb.connect(this.verbFb); this.verbFb.connect(this.verb);
    this.verb.connect(this.verbWet); this.verbWet.connect(this.master);
    this.master.connect(this.ctx.destination);
    // ambience bus (duckable for dead-silence) + weather low-pass (indoor muffle)
    this.ambBus = this.ctx.createGain(); this.ambBus.gain.value = 1;
    this.ambBus.connect(this.master);
    this.weatherLP = this.ctx.createBiquadFilter();
    this.weatherLP.type = 'lowpass';
    this.weatherLP.frequency.value = 17000; // outdoor: wide open
    this.weatherLP.Q.value = 0.4;
    this.weatherLP.connect(this.ambBus);
    this.on = true;
    this.startRain();
    this.startWind();
    this._installUnlock();
  }
  // AudioContext must resume inside (or after) a user gesture. init() runs on press,
  // from the start button, but some browsers still start suspended — so also
  // resume on the first pointer/key gesture, and expose unlock() for callers.
  _installUnlock() {
    if (this._unlocked || !this.ctx) return;
    this._unlocked = true;
    const resume = () => {
      try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); } catch (ignored) {}
    };
    try {
      resume();
      ['pointerdown', 'touchstart', 'keydown'].forEach(ev =>
        window.addEventListener(ev, resume, { passive: true }));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
    } catch (ignored) {}
  }
  unlock() {
    try { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); } catch (ignored) {}
  }
  setMasterVolume(v) {
    this.vol = Math.max(0, Math.min(1, v));
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.vol, this.ctx.currentTime, 0.05);
    }
  }
  // 3D listener (call every frame with camera world pos + forward)
  updateListener(px, py, pz, fx, fy, fz) {
    const c = this.ctx; if (!c) return;
    this._lis = { x: px, y: py, z: pz, fx, fy, fz };
    if (!c.listener) return;
    try {
      const L = c.listener;
      const t = c.currentTime;
      if (L.positionX) {
        L.positionX.setTargetAtTime(px, t, 0.03);
        L.positionY.setTargetAtTime(py, t, 0.03);
        L.positionZ.setTargetAtTime(pz, t, 0.03);
        L.forwardX.setTargetAtTime(fx, t, 0.03);
        L.forwardY.setTargetAtTime(fy, t, 0.03);
        L.forwardZ.setTargetAtTime(fz, t, 0.03);
        if (L.upX) { L.upX.setValueAtTime(0, t); L.upY.setValueAtTime(1, t); L.upZ.setValueAtTime(0, t); }
      } else if (L.setPosition) {
        L.setPosition(px, py, pz);
        if (L.setOrientation) L.setOrientation(fx, fy, fz, 0, 1, 0);
      }
    } catch (ignored) {}
  }
  send(node, wet = 0.4) {
    if (!this.ctx) return;
    node.connect(this.master);
    const s = this.ctx.createGain(); s.gain.value = wet;
    node.connect(s); s.connect(this.verb);
  }
  // Spatial output bus: returns an input GainNode routed through HRTF panner
  // to master (+ reverb). Caller connects sources to it; it self-cleans.
  bus(x, y, z, wet = 0.5) {
    const c = this.ctx; if (!c) return null;
    const input = c.createGain();
    try {
      const p = c.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'exponential';
      p.refDistance = 1.6;
      p.maxDistance = 60;
      p.rolloffFactor = 1.6;
      if (p.positionX) {
        p.positionX.setValueAtTime(x, c.currentTime);
        p.positionY.setValueAtTime(y ?? 1.4, c.currentTime);
        p.positionZ.setValueAtTime(z, c.currentTime);
      } else if (p.setPosition) p.setPosition(x, y ?? 1.4, z);
      input.connect(p);
      p.connect(this.master);
      const s = c.createGain(); s.gain.value = wet;
      p.connect(s); s.connect(this.verb);
      // Nodes are GC'd once sources stop; explicit disconnect not needed per-voice.
      return input;
    } catch (e) {
      // fallback: stereo pan by x, or plain master
      try {
        if (c.createStereoPanner) {
          const pan = c.createStereoPanner();
          pan.pan.value = Math.max(-0.9, Math.min(0.9, (x || 0) / 12));
          input.connect(pan); pan.connect(this.master);
          this.send(pan, wet);
        } else { input.connect(this.master); this.send(input, wet); }
        return input;
      } catch (e2) { return null; }
    }
  }
  outFor(pos, wet = 0.5) {
    if (!this.ctx) return null;
    if (pos && typeof pos.x === 'number' && typeof pos.z === 'number') {
      return this.bus(pos.x, pos.y ?? 1.4, pos.z, wet);
    }
    // non-spatial: plain gain into master + verb (v1 behavior)
    const c = this.ctx;
    const g = c.createGain();
    g.connect(this.master);
    const s = c.createGain(); s.gain.value = wet;
    g.connect(s); s.connect(this.verb);
    return g;
  }
  // Non-spatial weather voice: gain -> indoor/outdoor low-pass -> ambience bus
  // (+ a touch of verb). Rain, thunder and wind all pass through here so the
  // old Haveli walls naturally muffle them when setIndoor(1) is active.
  weatherOut(panX = 0, wet = 0.5) {
    const c = this.ctx; if (!c) return null;
    const g = c.createGain();
    let node = g;
    if (panX && c.createStereoPanner) {
      const pan = c.createStereoPanner();
      pan.pan.value = Math.max(-0.8, Math.min(0.8, panX));
      g.connect(pan); node = pan;
    }
    if (this.weatherLP) node.connect(this.weatherLP);
    else if (this.ambBus) node.connect(this.ambBus);
    else node.connect(this.master);
    if (wet > 0 && this.verb) {
      const s = c.createGain(); s.gain.value = wet;
      node.connect(s); s.connect(this.verb);
    }
    return g;
  }
  noiseBuffer(sec = 2) {
    const sr = this.ctx.sampleRate, b = this.ctx.createBuffer(1, Math.max(1, Math.floor(sr * sec)), sr);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  // Paul Kellet pink noise (~3dB/octave, natural rain wash)
  pinkBuffer(sec = 4) {
    if (this._pink8 && sec <= 8) return this._pink8;
    const sr = this.ctx.sampleRate, n = Math.max(1, Math.floor(sr * sec));
    const b = this.ctx.createBuffer(1, n, sr);
    const d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    if (sec >= 8) this._pink8 = b;
    return b;
  }
  // Brown noise (deep rolling thunder body)
  brownBuffer(sec = 7) {
    if (this._brown8 && sec <= 8) return this._brown8;
    const sr = this.ctx.sampleRate, n = Math.max(1, Math.floor(sr * sec));
    const b = this.ctx.createBuffer(1, n, sr);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
    if (sec >= 8) this._brown8 = b;
    return b;
  }
  whiteBuffer(sec = 2) {
    if (this._white8 && sec <= 8) return this._white8;
    const b = this.noiseBuffer(sec);
    if (sec >= 8) this._white8 = b;
    return b;
  }
  startRain() {
    const c = this.ctx; if (!c) return;
    // Layer 1: heavy pink-noise wash (the main downpour bed)
    const src = c.createBufferSource();
    src.buffer = this.pinkBuffer(8); src.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.4;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380;
    this.rainGain = c.createGain(); this.rainGain.gain.value = 0.16;
    src.connect(lp); lp.connect(hp); hp.connect(this.rainGain);
    this.rainGain.connect(this.weatherLP || this.master);
    src.start();
    // Layer 2: brighter hiss layer (roof runoff / splatter), loops at a
    // different rate so the two layers never phase-lock.
    const src2 = c.createBufferSource();
    src2.buffer = this.pinkBuffer(8); src2.loop = true; src2.playbackRate.value = 1.73;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 4200; bp.Q.value = 0.5;
    const g2 = c.createGain(); g2.gain.value = 0.035;
    src2.connect(bp); bp.connect(g2); g2.connect(this.weatherLP || this.master);
    src2.start();
    // patter LFO: slow swell of the downpour
    const lfo = c.createOscillator(); lfo.frequency.value = 0.13;
    const lg = c.createGain(); lg.gain.value = 0.045;
    lfo.connect(lg); lg.connect(this.rainGain.gain); lfo.start();
    // distant rumble bed (valley thunder breathing under the rain)
    const r = c.createBufferSource(); r.buffer = this.brownBuffer(8); r.loop = true; r.playbackRate.value = 0.5;
    const rlp = c.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 110;
    const rg = c.createGain(); rg.gain.value = 0.06;
    r.connect(rlp); rlp.connect(rg);
    if (this.weatherLP) rg.connect(this.weatherLP); else rg.connect(this.master);
    r.start();
  }
  // Continuous howling wind: brown-noise moan + whistling band that wanders
  // like draughts through the corridors. Gusts swell/fade via tick().
  startWind() {
    const c = this.ctx; if (!c || !this.weatherLP) return;
    try {
      const src = c.createBufferSource();
      src.buffer = this.brownBuffer(8); src.loop = true; src.playbackRate.value = 0.8;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 380; bp.Q.value = 0.55;
      this.windGain = c.createGain(); this.windGain.gain.value = 0.045;
      src.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.weatherLP);
      src.start();
      // whistle layer: narrow band wandering 600-1200Hz (corridor howl)
      const w2 = c.createBufferSource();
      w2.buffer = this.whiteBuffer(8); w2.loop = true; w2.playbackRate.value = 0.6;
      const wbp = c.createBiquadFilter(); wbp.type = 'bandpass'; wbp.frequency.value = 850; wbp.Q.value = 7;
      this.whistleGain = c.createGain(); this.whistleGain.gain.value = 0.012;
      const wlfo = c.createOscillator(); wlfo.frequency.value = 0.07;
      const wg = c.createGain(); wg.gain.value = 320;
      wlfo.connect(wg); wg.connect(wbp.frequency); wlfo.start();
      const wglfo = c.createOscillator(); wglfo.frequency.value = 0.11;
      const wgg = c.createGain(); wgg.gain.value = 0.008;
      wglfo.connect(wgg); wgg.connect(this.whistleGain.gain); wglfo.start();
      w2.connect(wbp); wbp.connect(this.whistleGain); this.whistleGain.connect(this.weatherLP);
      w2.start();
    } catch (ignored) {}
  }
  // One gust: swell the wind up, then let it die back down.
  windGust(strength = 1) {
    const c = this.ctx; if (!c || !this.windGain) return;
    try {
      const t = c.currentTime;
      const peak = 0.10 + Math.random() * 0.10 * strength;
      this.windGain.gain.cancelScheduledValues(t);
      this.windGain.gain.setTargetAtTime(peak, t, 1.6);
      setTimeout(() => {
        try { this.windGain.gain.setTargetAtTime(0.045, this.ctx.currentTime, 2.5); } catch (ignored) {}
      }, 2500 + Math.random() * 4500);
    } catch (ignored) {}
  }
  // Indoor/outdoor muffling: smooth low-pass on the whole weather bed.
  // indoor=true (Haveli rooms) -> dark muffle through walls/roof;
  // indoor=false (Aangan / outside) -> wide open.
  setIndoor(indoor, tau = 0.9) {
    const c = this.ctx; if (!c || !this.weatherLP) return;
    const target = indoor ? 1 : 0;
    if (target === this._indoorTarget && this._indoorInit) return;
    this._indoorTarget = target; this._indoorInit = true;
    if (performance.now() < (this._shellUntil || 0)) return; // shell-shock holds 400Hz
    try {
      const t = c.currentTime;
      this.weatherLP.frequency.setTargetAtTime(target ? 480 : 17000, t, tau);
      this.weatherLP.Q.setTargetAtTime(target ? 0.7 : 0.4, t, tau);
    } catch (ignored) {}
  }
  // Per-frame ambience driver. Call every frame from the main loop:
  //   audio.tick(dt, { indoor: bool, danger: 0..1 })
  // danger ~ chase/whisper level; stingers stay quiet while danger is high.
  tick(dt, opts = {}) {
    if (!this.ctx || !this.on) return;
    if (this.ctx.state !== 'running') return;
    try {
      if (opts.indoor !== undefined) {
        const target = opts.indoor ? 1 : 0;
        if (target !== this._indoorTarget || !this._indoorInit) this.setIndoor(!!opts.indoor, 1.0);
      }
      const danger = Math.max(0, Math.min(1, opts.danger || 0));
      // wind gusts swell and fade
      this._gustT -= dt;
      if (this._gustT <= 0) {
        this._gustT = 6 + Math.random() * 12;
        if (Math.random() < 0.75) this.windGust(0.7 + Math.random() * 0.8 + danger * 0.4);
      }
      // droplet crackles pattering on stone/leaves
      this._dropT -= dt;
      if (this._dropT <= 0) {
        this._dropT = 0.05 + Math.random() * 0.18;
        this._droplet();
      }
      // sporadic spatialized micro-scare, low frequency so it stays unpredictable
      if (!opts.silent && danger < 0.6 && !document.hidden) {
        this._stingT -= dt;
        if (this._stingT <= 0) {
          this._stingT = 34 + Math.random() * 42;
          this._ambientStinger();
        }
      }
    } catch (ignored) {}
  }
  _droplet() {
    const c = this.ctx; if (!c || !this.weatherLP) return;
    try {
      const t0 = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.whiteBuffer(2);
      src.playbackRate.value = 1.5 + Math.random();
      const hp = c.createBiquadFilter(); hp.type = 'highpass';
      hp.frequency.value = 3200 + Math.random() * 3200;
      const g = c.createGain();
      const v = 0.006 + Math.random() * 0.022 * (this._indoorTarget ? 0.5 : 1);
      g.gain.setValueAtTime(v, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04 + Math.random() * 0.05);
      let node = g;
      if (c.createStereoPanner) {
        const pan = c.createStereoPanner();
        pan.pan.value = Math.random() * 1.6 - 0.8;
        g.connect(pan); node = pan;
      }
      src.connect(hp); hp.connect(g); node.connect(this.weatherLP);
      const dur = 0.12;
      src.start(t0, Math.random() * 1.5, dur); src.stop(t0 + dur + 0.02);
    } catch (ignored) {}
  }
  // Picks one faint spatialized fright around the listener's current position.
  _ambientStinger() {
    try {
      const L = this._lis || { x: 0, y: 1.5, z: 0, fx: 0, fz: -1 };
      const a = Math.random() * Math.PI * 2;
      const roll = Math.random();
      if (roll < 0.34) {
        // faint metallic anklets (ghungroo) jingling briefly in a dark corner
        const d = 5 + Math.random() * 4;
        this.ghungroo(1.2 + Math.random() * 0.8,
          { x: L.x + Math.cos(a) * d, y: 0.6, z: L.z + Math.sin(a) * d });
      } else if (roll < 0.62) {
        // slow heavy wooden creak somewhere down the corridor
        const d = 6 + Math.random() * 6;
        this.doorCreak(Math.random() < 0.5,
          { x: L.x + Math.cos(a) * d, y: 1.4, z: L.z + Math.sin(a) * d },
          2.2 + Math.random() * 1.4);
      } else if (roll < 0.82) {
        // distant dull thud, far away
        const d = 10 + Math.random() * 8;
        this.distantThud({ x: L.x + Math.cos(a) * d, y: 1.0, z: L.z + Math.sin(a) * d });
      } else {
        // uncanny breathy whisper drifting behind the ears
        this.whisperBehind(1.8 + Math.random() * 1.2);
      }
    } catch (ignored) {}
  }
  setRain(v) { if (this.rainGain) this.rainGain.gain.setTargetAtTime(0.05 + v * 0.12, this.ctx.currentTime, 0.5); }
  // realistic thunder
  // delayMs honours the old call convention (ms of distance delay). When
  // omitted, a natural 0.3s–1.8s distance delay is chosen. Close strikes
  // (short delay) get a sharp initial crack; far strikes roll in low and long.
  // Tail decays 4–7 seconds with sub-bass weight for headphones.
  thunder(delayMs = null, opts = null) {
    const c = this.ctx; if (!c) return;
    let delay = (typeof delayMs === 'number' && isFinite(delayMs)) ? delayMs
      : 300 + Math.random() * 1500;
    delay = Math.max(0, delay);
    const o = (opts && typeof opts === 'object') ? opts : {};
    const close = o.close !== undefined ? Math.max(0, Math.min(1, o.close))
      : Math.max(0, Math.min(1, 1 - (delay - 300) / 1500));
    const gainMul = o.gain || 1;
    const t0 = c.currentTime + delay / 1000;
    const dur = 4 + Math.random() * 3; // 4–7 s echoing decay
    const out = this.weatherOut((Math.random() - 0.5) * 0.5, 0.7);
    if (!out) return;
    try {
      // Body: layered brown + pink noise, low-pass sweeping down as the
      // high frequencies die first with distance.
      const body = c.createBufferSource(); body.buffer = this.brownBuffer(8);
      body.playbackRate.value = 0.85 + Math.random() * 0.3;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
      lp.frequency.setValueAtTime(900 + close * 2300, t0);
      lp.frequency.exponentialRampToValueAtTime(55, t0 + Math.min(dur, 2.8));
      const bg = c.createGain();
      const peak = (0.45 + close * 0.65) * gainMul;
      bg.gain.setValueAtTime(0.0001, t0);
      bg.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t0 + 0.045 + (1 - close) * 0.28);
      bg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      body.connect(lp); lp.connect(bg); bg.connect(out);
      const endT = t0 + dur + 0.1;
      body.start(t0, Math.random() * 3, dur + 0.05); body.stop(endT);
      this.send(bg, 0.7);
      // Wash: pink-noise hiss of the strike's first half-second.
      const wash = c.createBufferSource(); wash.buffer = this.pinkBuffer(8);
      const hlp = c.createBiquadFilter(); hlp.type = 'lowpass';
      hlp.frequency.setValueAtTime(6500, t0);
      hlp.frequency.exponentialRampToValueAtTime(280, t0 + 1.1);
      const wg = c.createGain();
      wg.gain.setValueAtTime(0.0001, t0);
      wg.gain.exponentialRampToValueAtTime(0.09 + close * 0.22, t0 + 0.015);
      wg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.25);
      wash.connect(hlp); hlp.connect(wg); wg.connect(out);
      wash.start(t0, Math.random() * 5, 1.3); wash.stop(t0 + 1.35);
      // Sub-bass rumble 35–80 Hz: two detuned sines sagging downward.
      const subG = c.createGain();
      subG.gain.setValueAtTime(0.0001, t0);
      subG.gain.exponentialRampToValueAtTime(0.30 + close * 0.30, t0 + 0.09 + (1 - close) * 0.3);
      subG.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      const s1 = c.createOscillator(); s1.type = 'sine';
      s1.frequency.setValueAtTime(52 + close * 22, t0);
      s1.frequency.exponentialRampToValueAtTime(33, t0 + dur * 0.7);
      const s2 = c.createOscillator(); s2.type = 'sine';
      s2.frequency.setValueAtTime(58 + close * 22, t0);
      s2.frequency.exponentialRampToValueAtTime(36, t0 + dur * 0.7);
      s1.connect(subG); s2.connect(subG); subG.connect(out);
      s1.start(t0); s1.stop(endT); s2.start(t0); s2.stop(endT);
      // Sharp initial crack for close strikes.
      if (close > 0.32) {
        const cr = c.createBufferSource(); cr.buffer = this.whiteBuffer(2);
        const chp = c.createBiquadFilter(); chp.type = 'highpass'; chp.frequency.value = 700;
        const clp = c.createBiquadFilter(); clp.type = 'lowpass';
        clp.frequency.setValueAtTime(9000, t0);
        clp.frequency.exponentialRampToValueAtTime(400, t0 + 0.4);
        const cg = c.createGain();
        cg.gain.setValueAtTime(0.0001, t0);
        cg.gain.exponentialRampToValueAtTime((0.35 + close * 0.55) * gainMul, t0 + 0.006);
        cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35 + close * 0.25);
        cr.connect(chp); chp.connect(clp); clp.connect(cg); cg.connect(out);
        cr.start(t0, Math.random() * 1.2, 0.8); cr.stop(t0 + 0.85);
      }
    } catch (ignored) {}
  }
  // Convenience: call right after a lightning flash. Picks its own natural
  // 0.3s–1.8s distance delay (heavier storms lean closer/louder).
  flashThunder(intensity = 1, pos = null) {
    const k = Math.max(0.2, Math.min(1.5, intensity));
    // higher intensity biases toward close, fast, violent strikes
    const r = Math.random();
    const delay = 300 + Math.pow(r, 1.4 - 0.5 * k) * 1500;
    const close = Math.max(0, Math.min(1, 1 - (delay - 300) / 1500)) * (0.7 + 0.3 * k);
    this.thunder(delay, { close, gain: 0.8 + 0.4 * k, pos });
  }
  // Brief "dead silence": the whole ambience bed drops for ~1s right before a
  // major scare, then breathes back. Scare stingers route to master (not the
  // ducked ambience bus) so they still crack over the silence.
  deadSilence(sec = 1.0) {
    const c = this.ctx; if (!c || !this.ambBus) return;
    try {
      const t = c.currentTime;
      const s = Math.max(0.4, Math.min(2.5, sec));
      this._silUntil = performance.now() + s * 1000;
      this.ambBus.gain.cancelScheduledValues(t);
      this.ambBus.gain.setTargetAtTime(0.015, t, 0.05);
      setTimeout(() => {
        try {
          if (!this.ctx || !this.ambBus) return;
          this.ambBus.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.28);
        } catch (ignored) {}
      }, s * 1000);
    } catch (ignored) {}
  }
  // alias with a scare-oriented name
  preScareSilence(sec = 1.0) { this.deadSilence(sec); }
  // Distant dull thud: heavy object (or body) hitting a far floor.
  distantThud(pos = null) {
    const c = this.ctx; if (!c) return;
    try {
      const t0 = c.currentTime;
      const out = this.outFor(pos || null, 0.8);
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(68, t0);
      o.frequency.exponentialRampToValueAtTime(27, t0 + 0.55);
      const g = c.createGain();
      g.gain.setValueAtTime(0.5, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
      o.connect(g);
      if (out) g.connect(out); else this.send(g, 0.8);
      o.start(t0); o.stop(t0 + 1.2);
      const n = c.createBufferSource(); n.buffer = this.whiteBuffer(1);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.22, t0);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      n.connect(lp); lp.connect(ng);
      if (out) ng.connect(out); else this.send(ng, 0.6);
      n.start(t0); n.stop(t0 + 0.45);
    } catch (ignored) {}
  }
  // Breathy whisper that drifts from one ear to the other, as if circling
  // behind the listener.
  whisperBehind(dur = 2.2) {
    const c = this.ctx; if (!c) return;
    try {
      const t0 = c.currentTime;
      const src = c.createBufferSource(); src.buffer = this.noiseBuffer(dur + 0.5);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(1100, t0);
      for (let i = 0; i < 8; i++) {
        bp.frequency.linearRampToValueAtTime(600 + Math.random() * 2000, t0 + (i / 8) * dur);
      }
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.42, t0 + 0.3);
      for (let i = 0; i < 5; i++) {
        const tt = t0 + 0.3 + i * (dur / 5);
        g.gain.setValueAtTime(0.42, tt);
        g.gain.exponentialRampToValueAtTime(0.10, tt + dur / 10);
      }
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.3);
      src.connect(bp); bp.connect(g);
      if (c.createStereoPanner) {
        const pan = c.createStereoPanner();
        pan.pan.setValueAtTime(-0.9, t0);
        const steps = 6;
        for (let i = 1; i <= steps; i++) {
          pan.pan.linearRampToValueAtTime(i % 2 ? 0.9 : -0.9, t0 + (i / steps) * dur);
        }
        g.connect(pan); pan.connect(this.master); this.send(pan, 0.8);
      } else {
        g.connect(this.master); this.send(g, 0.8);
      }
      src.start(t0); src.stop(t0 + dur + 0.6);
    } catch (ignored) {}
  }
  // Dark courtyard convolver for the temple bell: generated stereo IR with
  // exponential decay, darkened, band-limited ~1800Hz so strikes echo
  // hauntingly across the rainy courtyard. Built once, shared by all bells.
  _ensureBellVerb() {
    const c = this.ctx; if (!c || this._bellConv) return;
    try {
      const dur = 3.2, sr = c.sampleRate, len = Math.floor(sr * dur);
      const ir = c.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const w = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
          lp = lp * 0.72 + w * 0.28; // darken the tail
          d[i] = lp * 0.9;
        }
      }
      const conv = c.createConvolver(); conv.buffer = ir;
      const damp = c.createBiquadFilter();
      damp.type = 'lowpass'; damp.frequency.value = 1800; // dark bell-courtyard air
      const wet = c.createGain(); wet.gain.value = 0.55;
      const input = c.createGain();
      input.connect(damp); damp.connect(conv); conv.connect(wet); wet.connect(this.master);
      this._bellConv = conv; this._bellVerbIn = input;
    } catch (ignored) {}
  }
  _bellVerbSend(node, amt = 0.9) {
    if (!this.ctx || !this._bellVerbIn) return;
    try {
      const s = this.ctx.createGain(); s.gain.value = amt;
      node.connect(s); s.connect(this._bellVerbIn);
    } catch (ignored) {}
  }
  // Mandir ki Ghanti — heavy Indian brass temple bell, fully procedural.
  // Same signature as before: bell(pan, pos). Fundamental 220–280Hz.
  bell(pan = 0, pos = null) {
    const c = this.ctx; if (!c) return;
    try {
      this._ensureBellVerb();
      const t0 = c.currentTime;
      const f0 = 235 + Math.random() * 45; // deep fundamental, large haunted bell
      const voice = c.createGain(); // dry voice bus
      // honor the old pan arg for non-spatial calls; spatial calls keep HRTF
      if (!pos && pan && c.createStereoPanner) {
        const sp = c.createStereoPanner();
        sp.pan.value = Math.max(-0.9, Math.min(0.9, pan));
        voice.connect(sp); sp.connect(this.master); this.send(sp, 0.7);
      } else {
        const out = pos ? this.outFor(pos, 0.7) : this.outFor(null, 0.7);
        if (out) voice.connect(out);
        else voice.connect(this.master);
      }
      // 1) Metallic clapper impact at t=0: 20ms high-passed noise burst +
      // sharp FM click (iron on heavy bronze).
      const nb = c.createBufferSource(); nb.buffer = this.whiteBuffer(1);
      const nhp = c.createBiquadFilter(); nhp.type = 'highpass'; nhp.frequency.value = 4500;
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.28, t0);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.02);
      nb.connect(nhp); nhp.connect(ng); ng.connect(voice);
      nb.start(t0, Math.random(), 0.05); nb.stop(t0 + 0.06);
      const car = c.createOscillator(); car.type = 'sine';
      car.frequency.value = 2500 + Math.random() * 600;
      const mod = c.createOscillator(); mod.type = 'sine'; mod.frequency.value = 1700;
      const mg = c.createGain();
      mg.gain.setValueAtTime(2200, t0);
      mg.gain.exponentialRampToValueAtTime(40, t0 + 0.02);
      mod.connect(mg); mg.connect(car.frequency);
      const cg = c.createGain();
      cg.gain.setValueAtTime(0.22, t0);
      cg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.025);
      car.connect(cg); cg.connect(voice);
      car.start(t0); car.stop(t0 + 0.05); mod.start(t0); mod.stop(t0 + 0.05);
      // 2) Authentic inharmonic brass partials [ratio, peak, decay].
      // Hum 8–10s, prime 6–7s, tierce 4.5s, fifth 3.5s, nominal 3s loud,
      // uppers 0.8–1.8s shimmer.
      const partials = [
        [0.5, 0.20, 9.0], [1.0, 0.30, 6.5], [1.183, 0.18, 4.5],
        [1.506, 0.14, 3.5], [2.0, 0.34, 3.0], [2.756, 0.10, 1.8],
        [3.41, 0.08, 1.2], [4.07, 0.06, 0.8],
      ];
      partials.forEach(([ratio, peak, decay]) => {
        const f = f0 * ratio;
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = c.createGain();
        g.gain.setValueAtTime(Math.max(0.001, peak), t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
        o.connect(g); g.connect(voice);
        o.start(t0); o.stop(t0 + decay + 0.2);
        // beating pair on prime + nominal: ±1.5–3Hz partner for the slow
        // natural wobble of real temple bronze.
        if (ratio === 1.0 || ratio === 2.0) {
          const ob = c.createOscillator(); ob.type = 'sine';
          ob.frequency.value = f + (1.5 + Math.random() * 1.5) * (Math.random() < 0.5 ? 1 : -1);
          const gb = c.createGain();
          gb.gain.setValueAtTime(Math.max(0.001, peak * 0.4), t0);
          gb.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
          ob.connect(gb); gb.connect(voice);
          ob.start(t0); ob.stop(t0 + decay + 0.2);
        }
      });
      // 3) Dark courtyard space: heavy convolver send (+ touch of live verb
      // via outFor). Spatial calls stay on their 3D PannerNode.
      this._bellVerbSend(voice, 0.9);
    } catch (ignored) {}
  }
  ghungroo(dur = 2.2, pos = null) {
    const c = this.ctx; if (!c) return;
    if (pos && typeof pos !== 'object') { dur = Number(dur) || 2.2; pos = null; }
    const t0 = c.currentTime;
    const out = this.outFor(pos || null, 0.2);
    for (let i = 0; i < 26; i++) {
      const t = t0 + (i / 26) * dur + Math.random() * 0.03;
      const o = c.createOscillator(); o.type = 'triangle';
      o.frequency.value = 5200 + Math.random() * 3200;
      const g = c.createGain();
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g);
      if (out) g.connect(out); else g.connect(this.master);
      o.start(t); o.stop(t + 0.12);
      // shaky rhythm: approaching steps
    }
  }
  whisperSpeak(text = 'Raghav...', dur = 2.0, pos = null) {
    const c = this.ctx; if (!c) return;
    if (typeof dur === 'object' && dur && 'x' in dur) { pos = dur; dur = 2.0; }
    const t0 = c.currentTime;
    // breathy filtered noise shaped like speech
    const src = c.createBufferSource(); src.buffer = this.noiseBuffer(dur + 0.5);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(900, t0);
    // formant wobble
    for (let i = 0; i < 8; i++) {
      bp.frequency.linearRampToValueAtTime(600 + Math.random() * 2200, t0 + (i / 8) * dur);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + 0.3);
    // syllable chop
    for (let i = 0; i < 5; i++) {
      const tt = t0 + 0.3 + i * (dur / 5);
      g.gain.setValueAtTime(0.5, tt);
      g.gain.exponentialRampToValueAtTime(0.12, tt + dur / 10);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.3);
    src.connect(bp); bp.connect(g);
    if (pos) { const out = this.outFor(pos, 0.4); g.connect(out); }
    else {
      // v1 stereo wander
      const pan = c.createStereoPanner ? c.createStereoPanner() : null;
      if (pan) { g.connect(pan); pan.connect(this.master); this.send(pan, 0.8); pan.pan.setValueAtTime(-0.8, t0); pan.pan.linearRampToValueAtTime(0.8, t0 + dur); }
      else { g.connect(this.master); this.send(g, 0.8); }
    }
    src.start(t0); src.stop(t0 + dur + 0.6);
    void text;
  }
  nameCall(pos = null) {
    // Dadaji voice: low + whisper layer: "Raghavaa... beta... idhar dekh..."
    this.whisperSpeak('Raghavaa', 2.4, pos || undefined);
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime + 0.15;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t0);
    o.frequency.linearRampToValueAtTime(70, t0 + 2.0);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2);
    o.connect(lp); lp.connect(g);
    if (pos) g.connect(this.outFor(pos, 0.7)); else this.send(g, 0.7);
    o.start(t0); o.stop(t0 + 2.4);
  }
  heartbeatStart() {
    if (this.heartTimer || !this.ctx) return;
    const thump = (vol = 0.7) => {
      const c = this.ctx; if (!c) return;
      const t0 = c.currentTime;
      [55, 48].forEach((f, k) => {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = c.createGain();
        const tt = t0 + k * 0.18;
        g.gain.setValueAtTime(0.0001, tt);
        g.gain.exponentialRampToValueAtTime(vol, tt + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.22);
        o.connect(g); g.connect(this.master);
        o.start(tt); o.stop(tt + 0.3);
      });
    };
    this._heartVol = 0.7; this._heartRate = 700;
    const loop = () => { thump(this._heartVol); this.heartTimer = setTimeout(loop, this._heartRate); };
    loop();
  }
  heartbeatSet(rateMs, vol) { this._heartRate = rateMs; this._heartVol = vol; }
  heartbeatStop() { if (this.heartTimer) { clearTimeout(this.heartTimer); this.heartTimer = null; } this._proxHeart = false; }
  // proximity tension: sub-bass drone + heartbeat that follows enemy distance
  ensureDrone() {
    const c = this.ctx; if (!c || this.drone) return;
    const g = c.createGain(); g.gain.value = 0.0001;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 120;
    const o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 36;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 38.3;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.4;
    const lg = c.createGain(); lg.gain.value = 6;
    lfo.connect(lg); lg.connect(o1.frequency);
    o1.connect(lp); o2.connect(lp); lp.connect(g);
    // dread belongs to the duckable ambience bed (dies in dead-silence)
    g.connect(this.ambBus || this.master);
    o1.start(); o2.start(); lfo.start();
    this.drone = { g, o1, o2, lfo };
  }
  setTension(level) {
    if (!this.ctx || !this.ctx.currentTime) return;
    this.ensureDrone();
    if (!this.drone) return;
    const l = Math.max(0, Math.min(1, level));
    this.drone.g.gain.setTargetAtTime(l * 0.30, this.ctx.currentTime, 0.8);
  }
  // dist = meters to Brahmarakshas. chase/whisper flags let those systems own the heartbeat.
  updateProximity(dist, { chase = false, whisper = false } = {}) {
    if (!this.ctx) return;
    const level = Math.max(0, Math.min(1, 1 - (dist || 99) / 22));
    if (chase) { this.ensureDrone(); this.setTension(Math.max(0.7, level)); return; }
    if (whisper) { this.ensureDrone(); this.setTension(Math.max(0.4, level)); return; }
    this.setTension(level * level);
    if ((dist || 99) < 14) {
      const rate = Math.round(880 - (1 - dist / 14) * 500); // 880ms far -> 380ms close
      const vol = 0.35 + (1 - dist / 14) * 0.5;
      if (!this.heartTimer) { this.heartbeatStart(); this._proxHeart = true; }
      if (this._proxHeart) this.heartbeatSet(rate, vol);
    } else if (this._proxHeart && !this.chaseNodes) {
      this.heartbeatStop();
    }
  }
  radioBhajan(normal = true, pos = null) {
    const c = this.ctx; if (!c) return;
    // 1960s bhajan-ish phrase on detuned harmonium (saw + lowpass), 8 sec
    const notes = normal
      ? [261.6, 293.7, 329.6, 392, 392, 329.6, 293.7, 261.6, 246.9, 261.6]
      : [261.6, 246.9, 261.6, 196, 164, 196, 220, 174, 130, 98]; // reversed/possessed variant
    const t0 = c.currentTime + 0.05;
    const out = this.outFor(pos || null, 0.5);
    // static bed
    const st = c.createBufferSource(); st.buffer = this.noiseBuffer(9); st.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    const sg = c.createGain(); sg.gain.value = normal ? 0.015 : 0.06;
    st.connect(hp); hp.connect(sg);
    if (out) sg.connect(out); else sg.connect(this.master);
    st.start(t0); st.stop(t0 + 9);
    notes.forEach((f, i) => {
      const t = t0 + 0.4 + i * 0.75;
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t);
      if (!normal) o.frequency.linearRampToValueAtTime(f * 0.82, t + 0.7); // pitch sag
      o.detune.value = normal ? 4 : -38;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = normal ? 1400 : 700;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      o.connect(lp); lp.connect(g);
      if (out) g.connect(out); else this.send(g, 0.5);
      o.start(t); o.stop(t + 0.8);
      // tabla-ish tick
      const tk = c.createOscillator(); tk.type = 'sine'; tk.frequency.setValueAtTime(180, t); tk.frequency.exponentialRampToValueAtTime(60, t + 0.1);
      const tg = c.createGain(); tg.gain.setValueAtTime(0.12, t); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      tk.connect(tg);
      if (out) tg.connect(out); else tg.connect(this.master);
      tk.start(t); tk.stop(t + 0.16);
    });
  }
  radioStatic(pos = null, dur = 1.6) {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime;
    const out = this.outFor(pos || null, 0.4);
    const src = c.createBufferSource(); src.buffer = this.noiseBuffer(dur + 0.3);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.08);
    // crackle: random dips
    for (let i = 0; i < 6; i++) {
      const tt = t0 + (i / 6) * dur;
      g.gain.setValueAtTime(0.22, tt);
      g.gain.exponentialRampToValueAtTime(0.05, tt + dur / 12);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(g);
    if (out) g.connect(out); else { g.connect(this.master); this.send(g, 0.4); }
    src.start(t0); src.stop(t0 + dur + 0.3);
  }
  sting(big = true) {
    const c = this.ctx; if (!c) return;
    const t0 = c.currentTime;
    if (!big) {
      // small scare: filtered noise wash, no beats
      const src = c.createBufferSource(); src.buffer = this.noiseBuffer(1.2);
      const g = c.createGain();
      g.gain.setValueAtTime(0.35, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(8000, t0); lp.frequency.exponentialRampToValueAtTime(200, t0 + 1.0);
      src.connect(lp); lp.connect(g); this.send(g, 0.3);
      src.start(t0); src.stop(t0 + 1.2);
      return;
    }
    // cinematic jumpscare: ONE multi-layered hit, no repetitive banging
    const out = this.outFor(null, 0.9); // wide, drenched in dark verb
    if (!out) return;
    try {
      // Layer A — sub-bass impact: single drop sweeping 90Hz -> 28Hz over 0.8s
      const sub = c.createOscillator(); sub.type = 'sine';
      sub.frequency.setValueAtTime(90, t0);
      sub.frequency.exponentialRampToValueAtTime(28, t0 + 0.8);
      const clip = c.createWaveShaper();
      clip.curve = this._distCurve(); clip.oversample = '2x';
      const sg = c.createGain();
      sg.gain.setValueAtTime(0.85, t0);
      sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
      sub.connect(clip); clip.connect(sg); sg.connect(out);
      sub.start(t0); sub.stop(t0 + 1.25);
      // chest-thump riding the very front of the drop
      const th = c.createOscillator(); th.type = 'sine';
      th.frequency.setValueAtTime(150, t0);
      th.frequency.exponentialRampToValueAtTime(45, t0 + 0.25);
      const tg = c.createGain();
      tg.gain.setValueAtTime(0.4, t0);
      tg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      th.connect(tg); tg.connect(out); th.start(t0); th.stop(t0 + 0.45);
    } catch (ignored) {}
    try {
      // Layer B — demonic shriek: dissonant chord (minor 2nd + tritone) of
      // detuned saws sagging downward, through a formant band, plus raspy
      // white noise chopped by a fast 14Hz LFO.
      const R = 300 + Math.random() * 60;
      const chord = [1, 1.0595, 1.4142, 2.0, 2.119];
      const shriek = c.createGain(); shriek.gain.value = 1;
      const formant = c.createBiquadFilter();
      formant.type = 'bandpass'; formant.frequency.value = 950; formant.Q.value = 1.6;
      shriek.connect(formant); formant.connect(out);
      chord.forEach((r, i) => {
        const o = c.createOscillator(); o.type = 'sawtooth';
        const f = R * r;
        o.frequency.setValueAtTime(f * (1 + (Math.random() - .5) * 0.01), t0);
        o.frequency.linearRampToValueAtTime(f * 0.82, t0 + 1.1); // inhuman sag
        o.detune.value = (Math.random() - .5) * 24;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.11, t0 + 0.03 + i * 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);
        o.connect(g); g.connect(shriek);
        o.start(t0); o.stop(t0 + 1.45);
      });
      const n = c.createBufferSource(); n.buffer = this.whiteBuffer(2);
      const nbp = c.createBiquadFilter();
      nbp.type = 'bandpass'; nbp.frequency.value = 2300; nbp.Q.value = 1.2;
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.exponentialRampToValueAtTime(0.30, t0 + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
      const chop = c.createOscillator(); chop.frequency.value = 14; // raspy flutter
      const chg = c.createGain(); chg.gain.value = 0.14;
      chop.connect(chg); chg.connect(ng.gain); chop.start(t0); chop.stop(t0 + 1.3);
      const sweep = c.createOscillator(); sweep.frequency.value = 0.9;
      const swg = c.createGain(); swg.gain.value = 700;
      sweep.connect(swg); swg.connect(nbp.frequency); sweep.start(t0); sweep.stop(t0 + 1.3);
      n.connect(nbp); nbp.connect(ng); ng.connect(out);
      n.start(t0, Math.random(), 1.3); n.stop(t0 + 1.35);
      this.send(formant, 0.9); this.send(ng, 0.7);
    } catch (ignored) {}
    try {
      // Layer C — metallic scrape: sharp echoing screech decaying over 2s
      [2794, 3520, 4698].forEach((f, i) => {
        const o = c.createOscillator(); o.type = i === 2 ? 'square' : 'sawtooth';
        o.frequency.setValueAtTime(f, t0);
        o.frequency.exponentialRampToValueAtTime(f * 0.55, t0 + 1.8);
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 9;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.05 + i * 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.0);
        o.connect(bp); bp.connect(g); g.connect(out);
        o.start(t0); o.stop(t0 + 2.1);
      });
      this.send(out, 0.9);
    } catch (ignored) {}
  }
  // soft-clipping curve for the cinematic sub drop (built once)
  _distCurve(k = 3) {
    if (this._clipCurve) return this._clipCurve;
    const n = 256, cur = new Float32Array(n);
    const t = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      cur[i] = Math.tanh(k * x) / t;
    }
    this._clipCurve = cur;
    return cur;
  }
  // ghost appearance / stalking stinger (no banging, no beats)
  // Classic waterphone / bowed-metal screech: 4 closely-detuned high
  // oscillators (sine + triangle, subtle FM shimmer, slow upward bend) through
  // a resonant bandpass + long dark reverb, paired with a slow reverse-cymbal
  // cold-wind whoosh so the arrival feels eerie and cinematic.
  ghostStinger(pos = null, dur = 2.8, vol = 1) {
    const c = this.ctx; if (!c) return;
    try {
      const t0 = c.currentTime;
      const d = Math.max(1.5, Math.min(4.5, dur));
      const v = Math.max(0.2, Math.min(1.5, vol));
      const out = this.outFor(pos || null, 0.95);
      if (!out) return;
      const partials = [1, 1.483, 2.09, 2.94]; // inharmonic, waterphone-like
      const base = 1350 + Math.random() * 500;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9;
      bp.frequency.setValueAtTime(1500, t0);
      bp.frequency.linearRampToValueAtTime(3100, t0 + d);
      bp.connect(out);
      partials.forEach((p, i) => {
        const o = c.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(base * p, t0);
        o.frequency.linearRampToValueAtTime(base * p * 1.07, t0 + d); // uneasy rise
        o.detune.value = (i % 2 ? 1 : -1) * (14 + Math.random() * 14);
        const fm = c.createOscillator(); fm.frequency.value = 5 + i * 1.7;
        const fg = c.createGain(); fg.gain.value = base * p * 0.006;
        fm.connect(fg); fg.connect(o.frequency);
        const wob = c.createOscillator(); wob.frequency.value = 0.3 + Math.random() * 0.5;
        const wg = c.createGain(); wg.gain.value = 6;
        wob.connect(wg); wg.connect(o.detune);
        const g = c.createGain();
        const peak = (i === 0 ? 0.10 : 0.06) * v;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.7 + i * 0.15);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        o.connect(g); g.connect(bp);
        o.start(t0); o.stop(t0 + d + 0.1);
        fm.start(t0); fm.stop(t0 + d + 0.1);
        wob.start(t0); wob.stop(t0 + d + 0.1);
      });
      this.send(bp, 1.0);
      // reverse-cymbal whoosh: slow swell, sudden vanish
      const n = c.createBufferSource(); n.buffer = this.pinkBuffer(4);
      const nhp = c.createBiquadFilter(); nhp.type = 'highpass'; nhp.frequency.value = 900;
      const nsweep = c.createBiquadFilter();
      nsweep.type = 'bandpass'; nsweep.Q.value = 1.1;
      nsweep.frequency.setValueAtTime(500, t0);
      nsweep.frequency.exponentialRampToValueAtTime(4600, t0 + d * 0.85);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.exponentialRampToValueAtTime(0.16 * v, t0 + d * 0.85);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + d * 0.85 + 0.06);
      n.connect(nhp); nhp.connect(nsweep); nsweep.connect(ng); ng.connect(out);
      n.start(t0, Math.random() * 2, d); n.stop(t0 + d + 0.05);
    } catch (ignored) {}
  }
  // post-attack shell-shock (tinnitus)
  // Muffles rain/thunder to 400Hz for ~2.5s while a faint 4.5–5.5kHz
  // ear-ringing tone fades in, then everything breathes back as you recover.
  shellShock(dur = 2.5) {
    const c = this.ctx; if (!c || !this.weatherLP) return;
    try {
      const t = c.currentTime;
      const s = Math.max(1, Math.min(4, dur));
      this._shellUntil = performance.now() + s * 1000;
      this.weatherLP.frequency.cancelScheduledValues(t);
      this.weatherLP.frequency.setTargetAtTime(400, t, 0.12);
      const f = 4500 + Math.random() * 1000;
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.055, t + 0.5);
      g.gain.setValueAtTime(0.055, t + Math.max(0.5, s - 1.2));
      g.gain.exponentialRampToValueAtTime(0.0001, t + s + 0.6);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + s + 0.8);
      setTimeout(() => {
        try {
          if (!this.ctx || !this.weatherLP) return;
          if (performance.now() < (this._shellUntil || 0)) return; // re-triggered
          this.weatherLP.frequency.setTargetAtTime(
            this._indoorTarget ? 480 : 17000, this.ctx.currentTime, 0.7);
        } catch (ignored) {}
      }, s * 1000 + 80);
    } catch (ignored) {}
  }
  chaseStart() {
    if (this.chaseNodes || !this.ctx) return;
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 55;
    const o2 = c.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 58.3;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const g = c.createGain(); g.gain.value = 0.0001;
    g.gain.setTargetAtTime(0.22, c.currentTime, 0.6);
    o.connect(lp); o2.connect(lp); lp.connect(g); this.send(g, 0.6); g.connect(this.master);
    o.start(); o2.start();
    // pulse LFO
    const lfo = c.createOscillator(); lfo.frequency.value = 6;
    const lg = c.createGain(); lg.gain.value = 120;
    lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    this.chaseNodes = { o, o2, lfo, g };
  }
  chaseStop() {
    if (!this.chaseNodes) return;
    const { o, o2, lfo, g } = this.chaseNodes;
    try {
      g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.4);
      setTimeout(() => { try { o.stop(); o2.stop(); lfo.stop(); } catch (ignored) {} }, 1500);
    } catch (ignored) {}
    this.chaseNodes = null;
  }
  coin(pos = null) {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime;
    const out = this.outFor(pos || null, 0.5);
    [1567, 2093, 2637].forEach((f, i) => {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = c.createGain(); const t = t0 + i * 0.09;
      g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g);
      if (out) g.connect(out); else this.send(g, 0.5);
      o.start(t); o.stop(t + 0.55);
    });
  }
  door(pos = null) {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t0); o.frequency.linearRampToValueAtTime(70, t0 + 1.4);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.5);
    o.connect(lp); lp.connect(g);
    if (pos) g.connect(this.outFor(pos, 0.7)); else this.send(g, 0.7);
    o.start(t0); o.stop(t0 + 1.6);
  }
  // synced hinge creak: stick-slip groan that plays across the swing animation
  doorCreak(opening = true, pos = null, dur = 1.1) {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime;
    const out = this.outFor(pos || null, 0.7);
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(opening ? 160 : 110, t0);
    o.frequency.linearRampToValueAtTime(opening ? 70 : 150, t0 + dur);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.15);
    // stick-slip shudder
    for (let i = 0; i < 5; i++) {
      const tt = t0 + 0.15 + (i / 5) * (dur - 0.2);
      g.gain.setValueAtTime(0.16, tt);
      g.gain.exponentialRampToValueAtTime(0.06, tt + dur / 12);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.1);
    o.connect(lp); lp.connect(g);
    if (out) g.connect(out); else this.send(g, 0.7);
    o.start(t0); o.stop(t0 + dur + 0.2);
    // wooden knock at the end of travel
    const t1 = t0 + dur;
    const k = c.createOscillator(); k.type = 'sine';
    k.frequency.setValueAtTime(140, t1); k.frequency.exponentialRampToValueAtTime(60, t1 + 0.12);
    const kg = c.createGain();
    kg.gain.setValueAtTime(0.14, t1); kg.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.18);
    k.connect(kg);
    if (out) kg.connect(out); else kg.connect(this.master);
    k.start(t1); k.stop(t1 + 0.2);
  }
  doorSlam(pos = null) {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime;
    const out = this.outFor(pos || null, 0.8);
    // low thud
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(90, t0); o.frequency.exponentialRampToValueAtTime(38, t0 + 0.5);
    const g = c.createGain();
    g.gain.setValueAtTime(0.55, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
    o.connect(g);
    if (out) g.connect(out); else this.send(g, 0.8);
    o.start(t0); o.stop(t0 + 1.0);
    // wood crack burst
    const n = c.createBufferSource(); n.buffer = this.noiseBuffer(0.4);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.35, t0); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
    n.connect(lp); lp.connect(ng);
    if (out) ng.connect(out); else this.send(ng, 0.5);
    n.start(t0); n.stop(t0 + 0.45);
  }
  diya() {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = t0 + i * 0.12;
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 1200 + Math.random() * 800;
      const g = c.createGain(); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.12);
    }
    this.bell();
  }
  footstep(run = false, surface = 'stone') {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noiseBuffer(0.25);
    const g = c.createGain();
    let lpF = 450, dur = 0.14, vol = 0.08;
    if (surface === 'wood') { lpF = 320; dur = 0.16; vol = run ? 0.15 : 0.09; }
    else if (surface === 'mud') { lpF = 240; dur = 0.19; vol = run ? 0.12 : 0.07; }
    else { lpF = run ? 900 : 700; dur = run ? 0.12 : 0.10; vol = run ? 0.13 : 0.075; } // wet stone
    // surface EQ
    let node = src;
    if (surface === 'stone') {
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lpF * 4;
      src.connect(hp); hp.connect(lp); node = lp;
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    } else if (surface === 'wood') {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = lpF; bp.Q.value = 1.1;
      src.connect(bp); node = bp;
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      // hollow knock + faint creak
      const k = c.createOscillator(); k.type = 'triangle';
      k.frequency.setValueAtTime(190, t0); k.frequency.exponentialRampToValueAtTime(120, t0 + 0.12);
      const kg = c.createGain();
      kg.gain.setValueAtTime(vol * 0.7, t0); kg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      k.connect(kg); kg.connect(this.master); k.start(t0); k.stop(t0 + 0.16);
    } else {
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lpF;
      src.connect(lp); node = lp;
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    }
    node.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }
  bartan(pos = null) {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime;
    const out = this.outFor(pos || null, 0.6);
    for (let i = 0; i < 5; i++) {
      const t = t0 + i * 0.16 + Math.random() * 0.05;
      const o = c.createOscillator(); o.type = 'square';
      o.frequency.value = 700 + Math.random() * 1800;
      const g = c.createGain();
      g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2000; bp.Q.value = 4;
      o.connect(bp); bp.connect(g);
      if (out) g.connect(out); else this.send(g, 0.6);
      o.start(t); o.stop(t + 0.32);
    }
  }
  mantra() {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime;
    // deep chanting pulse + bell
    for (let i = 0; i < 7; i++) {
      const t = t0 + i * 0.55;
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 82;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(lp); lp.connect(g); this.send(g, 0.7);
      o.start(t); o.stop(t + 0.55);
    }
    setTimeout(() => this.bell(), 3800);
  }
  kalashBreak() {
    const c = this.ctx; if (!c) return; const t0 = c.currentTime;
    // clay shatter
    const src = c.createBufferSource(); src.buffer = this.noiseBuffer(0.8);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    const g = c.createGain();
    g.gain.setValueAtTime(0.6, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.7);
    src.connect(hp); hp.connect(g); this.send(g, 0.4); src.start(t0); src.stop(t0 + 0.8);
    // release wail that fades into dawn
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(600, t0 + 0.2); o.frequency.exponentialRampToValueAtTime(60, t0 + 4);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200;
    const og = c.createGain();
    og.gain.setValueAtTime(0.0001, t0 + 0.2); og.gain.exponentialRampToValueAtTime(0.3, t0 + 0.6);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.2);
    o.connect(lp); lp.connect(og); this.send(og, 0.8); o.start(t0 + 0.2); o.stop(t0 + 4.3);
  }
}
