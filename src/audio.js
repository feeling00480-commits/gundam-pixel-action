// Hybrid Gundam Web Audio SFX Engine
// - Preloads authentic Gundam MP3 samples (Beam Rifle, Boss Warning Alarm, Vulcan/MG, Beam Magnum, Sortie)
// - Seamless procedural Web Audio synth fallback for explosions, thrusters, footsteps, blades & before decode completes

const SAMPLE_MANIFEST = {
  beam_rifle:   './assets/audio/beam_rifle.mp3',
  boss_warning: './assets/audio/boss_warning.mp3',
  vulcan_mg:    './assets/audio/vulcan_mg.mp3?v=1.5.2',
  beam_magnum:  './assets/audio/beam_magnum.mp3',
  sortie:       './assets/audio/sortie.mp3',
  melee_swing:  './assets/audio/melee_swing.mp3',
};

const BGM_MANIFEST = {
  zeon: './assets/audio/bgm_zeon.mp3',
  efsf: './assets/audio/bgm_efsf.mp3',
  gameover: './assets/audio/bgm_gameover.mp3?v=1.5.2',
};
const BGM_VOLUME = 0.16; // Soft background level so combat SFX stays crisp!
const BGM_GAMEOVER_VOLUME = 0.25; // Matches perceived loudness of battle BGM for soft piano intro

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuf = null;
    this.samples = new Map();
    this.lastPlayed = new Map();
    this.pendingOneShot = new Map();
    this.loadingStarted = false;
    this.bgmEl = null;
    this.bgmFaction = null;
    this._bgmWasPlayingBeforeHide = false;
    this.activeVoices = 0;
    this.maxVoices = 24;
    this.explosionCurve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 128) - 1;
      this.explosionCurve[i] = Math.tanh(x * 3.2);
    }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      // Pre-generate 1.5s white noise buffer for crunchy explosions & thrusters
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loadingStarted && this.ctx) {
      this.loadingStarted = true;
      this.preloadSamples();
    }
  }

  preloadSamples() {
    for (const [key, url] of Object.entries(SAMPLE_MANIFEST)) {
      fetch(url)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (!decoded) return;
          this.samples.set(key, decoded);
          const pending = this.pendingOneShot.get(key);
          if (pending && performance.now() - pending.ts < 900) {
            this.pendingOneShot.delete(key);
            this.playSample(key, pending.opts);
          }
        })
        .catch(() => {});
    }
  }

  playSample(key, opts = {}) {
    if (this.muted || !this.ctx) return false;
    const { volume = 0.42, rate = 1.0, offset = 0, duration = null, minGap = 0, queueIfLoading = false } = opts;
    const buf = this.samples.get(key);
    if (!buf) {
      if (queueIfLoading) {
        this.pendingOneShot.set(key, { ts: performance.now(), opts: { ...opts, queueIfLoading: false } });
      }
      return false;
    }
    const now = this.ctx.currentTime;
    const prev = this.lastPlayed.get(key) ?? -99;
    if (minGap > 0 && now - prev < minGap) return true; // Rate-limited cleanly
    if (this.activeVoices >= this.maxVoices) return true; // Prevent mobile audio thread overload
    this.lastPlayed.set(key, now);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(rate, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);

    const avail = Math.max(0.05, (buf.duration - offset) / Math.max(0.25, rate));
    const playDur = duration ? Math.min(duration, avail) : avail;
    if (duration && playDur > 0.04) {
      gain.gain.setValueAtTime(volume, now + playDur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + playDur);
    }

    src.connect(gain).connect(this.ctx.destination);
    this.activeVoices++;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try { src.disconnect(); gain.disconnect(); } catch {}
    };
    src.start(now, offset, playDur * Math.max(0.25, rate));
    return true;
  }

  playBgm(faction) {
    const url = BGM_MANIFEST[faction];
    if (!url) return;
    const targetVol = faction === 'gameover' ? BGM_GAMEOVER_VOLUME : BGM_VOLUME;
    if (!this.bgmEl) {
      this.bgmEl = new Audio();
      this.bgmEl.loop = true;
      this.bgmEl.preload = 'auto';
      this.bgmEl.volume = targetVol;
    }
    if (this.bgmFaction !== faction) {
      this.bgmFaction = faction;
      this.bgmEl.src = url;
      this.bgmEl.currentTime = 0;
    }
    this.bgmEl.volume = targetVol;
    this.bgmEl.muted = this.muted;
    if (!this.muted) {
      this.bgmEl.play().catch(() => {});
    }
  }

  stopBgm() {
    this.bgmFaction = null;
    this._bgmWasPlayingBeforeHide = false;
    if (this.bgmEl) {
      this.bgmEl.pause();
      this.bgmEl.currentTime = 0;
    }
  }

  setBackgroundHidden(hidden) {
    if (hidden) {
      if (this.bgmEl && !this.bgmEl.paused) {
        this._bgmWasPlayingBeforeHide = true;
        this.bgmEl.pause();
      }
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this._bgmWasPlayingBeforeHide && this.bgmEl && this.bgmFaction && !this.muted) {
        this._bgmWasPlayingBeforeHide = false;
        this.bgmEl.play().catch(() => {});
      }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.bgmEl) {
      this.bgmEl.muted = this.muted;
      if (!this.muted && this.bgmFaction) {
        this.bgmEl.play().catch(() => {});
      }
    }
    return this.muted;
  }

  playSortie() {
    if (this.muted || !this.ctx) return;
    if (!this.playSample('sortie', { volume: 0.48, minGap: 0.5, queueIfLoading: true })) {
      this.playQuickBoost();
    }
  }

  playCardFlip(idx = 0) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    // Crisp metallic HUD card-flip swish + high-tech click
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const baseFreq = 520 + idx * 95;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 0.72, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, now + 0.065);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(2200 + idx * 350, now);
      flt.Q.value = 2.4;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.045, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      src.connect(flt).connect(ng).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.06);
    }
  }

  playBossWarning() {
    if (this.muted || !this.ctx) return;
    if (!this.playSample('boss_warning', { volume: 0.46, minGap: 1.8, queueIfLoading: true })) {
      this.playQuickBoost();
    }
  }

  playBeamMagnum() {
    if (this.muted || !this.ctx) return;
    if (!this.playSample('beam_magnum', { volume: 0.54, minGap: 0.12, queueIfLoading: true })) {
      this.playBeam(true);
    }
  }

  playBeam(rifle) {
    if (this.muted || !this.ctx) return;
    const played = this.playSample('beam_rifle', {
      volume: rifle ? 0.44 : 0.28,
      rate: rifle ? (0.98 + Math.random() * 0.05) : (1.26 + Math.random() * 0.06),
      duration: rifle ? null : 0.28,
      minGap: 0.05,
    });
    if (played) return;
    const now=this.ctx.currentTime, duration=rifle?.32:.14;
    for(const harmonic of [1,2]){
      const osc=this.ctx.createOscillator(), gain=this.ctx.createGain();
      osc.type=harmonic===1?'triangle':'sine';
      osc.frequency.setValueAtTime((rifle?1150:1680)*harmonic,now);
      osc.frequency.exponentialRampToValueAtTime((rifle?95:290)*harmonic,now+duration);
      gain.gain.setValueAtTime((rifle?.18:.11)/harmonic,now);
      gain.gain.exponentialRampToValueAtTime(.001,now+duration);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now+duration);
    }
  }

  playAutocannon(vulcan=false) {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const played = this.playSample('vulcan_mg', {
      volume: vulcan ? 0.22 : 0.36,
      rate: vulcan ? (1.22 + Math.random() * 0.08) : (0.86 + Math.random() * 0.06),
      offset: vulcan ? 0.01 : 0.0,
      duration: vulcan ? 0.14 : 0.19,
      minGap: vulcan ? 0.068 : 0.060,
    });
    const now = this.ctx.currentTime;
    if (!vulcan) {
      // Heavy 120mm/100mm MS Machine Gun low-end bolt thump + metallic breech punch layered with authentic sample!
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 + Math.random() * 18, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.075);
      g.gain.setValueAtTime(played ? 0.14 : 0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.085);
    }
    if (played) return;

    // Fallback crisp muzzle transient crack if sample hasn't decoded yet
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(vulcan ? 2200 : 1200, now);
    bp.Q.value = 1.4;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vulcan ? 0.055 : 0.15, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    src.connect(bp).connect(ng).connect(this.ctx.destination);
    src.start(now, Math.random() * 0.5, 0.06);
  }

  playShotgun() {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    this.playSample('vulcan_mg', { volume: 0.42, rate: 0.68 + Math.random() * 0.05, duration: 0.28, minGap: 0.12 });
    // Deep booming 12-gauge MS shotgun thump
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    og.gain.setValueAtTime(0.28, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(og).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
    // Wide explosive scatter crack
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(360, now + 0.22);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.26, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    src.connect(lp).connect(ng).connect(this.ctx.destination);
    src.start(now, Math.random() * 0.4, 0.24);
  }

  playQuickBoost() {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    // Turbine ignition blast
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(950, now);
    flt.frequency.exponentialRampToValueAtTime(240, now + 0.28);
    flt.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    src.connect(flt).connect(g).connect(this.ctx.destination);
    src.start(now, 0, 0.32);

    // Sub-bass boost kick
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    og.gain.setValueAtTime(0.22, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(og).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playMissileLaunch() {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1800, now);
    hp.frequency.exponentialRampToValueAtTime(520, now + 0.16);
    hp.Q.value = 2.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(hp).connect(g).connect(this.ctx.destination);
    src.start(now, Math.random() * 0.4, 0.2);
  }

  playPlasmaBlade() {
    if (this.muted || !this.ctx) return;
    if (this.playSample('melee_swing', { volume: 0.44, rate: 0.96 + Math.random() * 0.08, minGap: 0.06 })) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.22);
    osc2.frequency.setValueAtTime(1240, now);
    osc2.frequency.exponentialRampToValueAtTime(340, now + 0.22);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    osc2.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.25);
    osc2.stop(now + 0.25);
  }

  playHitClank() {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get('_clank') ?? -99) < 0.035) return;
    this.lastPlayed.set('_clank', now);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(780 + Math.random() * 260, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playFootstep(inWater = false, heavyLanding = false) {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    if (!heavyLanding && now - (this.lastPlayed.get('_step') ?? -99) < 0.07) return;
    this.lastPlayed.set('_step', now);
    const dur = heavyLanding ? 0.24 : 0.14;
    const vol = heavyLanding ? 0.22 : 0.12;

    // Deep 55-ton ground impact sub-thud
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((heavyLanding ? 82 : 68) + Math.random() * 10, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + dur);
    og.gain.setValueAtTime(vol, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(og).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    // Steel joint / hydraulic actuator clunk
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(inWater ? 920 : (heavyLanding ? 380 : 310), now);
    flt.frequency.exponentialRampToValueAtTime(inWater ? 340 : 120, now + dur * 0.85);
    flt.Q.value = inWater ? 1.1 : 1.9;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(inWater ? vol * 0.85 : vol * 0.55, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.9);
    src.connect(flt).connect(ng).connect(this.ctx.destination);
    src.start(now, Math.random() * 0.6, dur);
  }

  playMetalSlugExplosion(big = true) {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get('_boom') ?? -99) < 0.06) return;
    this.lastPlayed.set('_boom', now);
    const dur = big ? 0.68 : 0.36;
    const vol = big ? 0.32 : 0.18;

    // Crunchy low-passed noise rumble (classic arcade explosion crunch)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(big ? 1100 : 1400, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + dur);

    // Precomputed waveshaper crunch (zero per-explosion Float32Array allocation)
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.explosionCurve;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(lp).connect(shaper).connect(g).connect(this.ctx.destination);
    src.start(now, Math.random() * 0.2, dur + 0.05);

    // Deep chest-thumping sub-drop
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(big ? 105 : 130, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + dur * 0.75);
    og.gain.setValueAtTime(vol * 0.9, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.8);
    osc.connect(og).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur * 0.85);
  }

  playCommsBeep(urgent = false) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = urgent ? [1320, 980, 1480] : [1180, 1520];
    for (let i = 0; i < freqs.length; i++) {
      const t0 = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freqs[i], t0);
      g.gain.setValueAtTime(0.08, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.045);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.05);
    }
  }
}
