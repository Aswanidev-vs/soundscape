/*
 * Soundscape — audio engine
 * =========================
 * Web Audio graph:
 *
 *   source ─► tone ─► pan ─► channelGain ─┬─► dry ──────────────────────────┐
 *                                         └─► wetSend ─► reverb ───────────┤
 *                                                                          ▼
 *   master ─► bass ─► treble ─► widthIn ─► splitter ─► matrix ─► merger ─► analyser ─► destination
 *
 * Every sound gets its own AudioBufferSourceNode (looping) or, when no
 * recording is available, a generated source built from noise, grains,
 * tones or a drone. Channels are independent so volume, pan, tone, reverb
 * send, mute and removal never touch the others.
 *
 * Design notes:
 *  - Nothing here claims success it cannot verify. A channel reports one of
 *    idle / loading / ready / playing / synth / error, and the UI reads that
 *    state.
 *  - Autoplay policy: the context is only created/resumed from a user gesture.
 *  - External audio is fetched with `crossOrigin = 'anonymous'` so the graph
 *    stays untainted. If the fetch fails, the channel reports `error` and,
 *    where the config declares a synth profile, falls back to generated sound
 *    marked as a placeholder.
 *  - The reverb tap sits *after* channelGain. Tapping before it would mean
 *    mute and the fader only silence the dry path and leave the tail ringing.
 *  - The boxed channel nodes are the only ones that set channelCount. The
 *    width up-mix point is explicit on purpose: ChannelSplitter is fixed to
 *    'discrete', so a mono input would otherwise arrive as (signal, silence)
 *    and collapse to one side at every width setting.
 */

(function (global) {
  'use strict';

  var CONFIG = global.SOUNDCONFIG;

  var TONE_MIN = 400;
  var TONE_RATIO = 45;          // 400 Hz .. 18 kHz
  var TONE_Q = Math.SQRT1_2;    // Butterworth: no resonant honk while sweeping
  var REVERB_FADE = 0.15;

  function clamp(value, low, high) {
    return value < low ? low : value > high ? high : value;
  }

  function number(value, fallback) {
    return typeof value === 'number' && isFinite(value) ? value : fallback;
  }

  function AudioEngine() {
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.output = null;             // final node before the analyser
    this.fx = null;                 // master bus nodes
    this.reverb = null;             // { input, convolver, out }
    this.channels = Object.create(null);
    this.state = 'idle';            // idle | suspended | running
    this.masterVolume = CONFIG.masterDefault;
    this.masterFx = { bass: 0, treble: 0, width: 1, space: 1.2 };
    this.muted = false;
    this.fading = false;
    this._fadeTimer = null;
    this._listeners = Object.create(null);
    this._bufferCache = Object.create(null);
    this._pending = Object.create(null);
    this._wantsPlayback = false;
  }

  AudioEngine.prototype.on = function (event, fn) {
    (this._listeners[event] || (this._listeners[event] = [])).push(fn);
    return this;
  };

  AudioEngine.prototype._emit = function (event, payload) {
    var list = this._listeners[event];
    if (!list) return;
    for (var i = 0; i < list.length; i++) list[i](payload);
  };

  /* ── context and graph ───────────────────────────────────────── */

  AudioEngine.prototype._ensureContext = function () {
    if (this.ctx) return this.ctx;
    var Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) {
      this._emit('error', { message: 'This browser has no Web Audio support.' });
      return null;
    }
    this.ctx = new Ctx();
    this._buildMasterBus();
    this._buildReverb(this.masterFx.space);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.output.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    return this.ctx;
  };

  AudioEngine.prototype._buildMasterBus = function () {
    var ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.masterVolume;

    var bass = ctx.createBiquadFilter();
    bass.type = 'lowshelf';
    bass.frequency.value = 220;
    bass.gain.value = this.masterFx.bass;

    var treble = ctx.createBiquadFilter();
    treble.type = 'highshelf';
    treble.frequency.value = 3200;
    treble.gain.value = this.masterFx.treble;

    // Force the up-mix to stereo here: the splitter below is 'discrete', so a
    // mono source would land entirely in channel 0 and hard-pan left.
    var widthIn = ctx.createGain();
    widthIn.channelCount = 2;
    widthIn.channelCountMode = 'explicit';

    var splitter = ctx.createChannelSplitter(2);
    var merger = ctx.createChannelMerger(2);

    // L' = a·L + b·R,  R' = b·L + a·R  with a = (1+w)/2, b = (1-w)/2.
    var ll = ctx.createGain();
    var lr = ctx.createGain();
    var rl = ctx.createGain();
    var rr = ctx.createGain();

    splitter.connect(ll, 0);
    ll.connect(merger, 0, 0);
    splitter.connect(rl, 0);
    rl.connect(merger, 0, 1);
    splitter.connect(lr, 1);
    lr.connect(merger, 0, 0);
    splitter.connect(rr, 1);
    rr.connect(merger, 0, 1);

    this.master.connect(bass);
    bass.connect(treble);
    treble.connect(widthIn);
    widthIn.connect(splitter);

    this.fx = { bass: bass, treble: treble, widthIn: widthIn, splitter: splitter, merger: merger, ll: ll, lr: lr, rl: rl, rr: rr };
    this.output = merger;
    this._applyWidth(this.masterFx.width);
  };

  AudioEngine.prototype._applyWidth = function (width) {
    if (!this.fx) return;
    var w = clamp(width, 0, 2);
    var a = (1 + w) / 2;
    var b = (1 - w) / 2;
    var now = this.ctx ? this.ctx.currentTime : 0;
    var nodes = [this.fx.ll, this.fx.rr];
    var values = [a, a];
    var cross = [this.fx.lr, this.fx.rl];
    var crossValues = [b, b];
    for (var i = 0; i < nodes.length; i++) nodes[i].gain.setTargetAtTime(values[i], now, 0.02);
    for (var j = 0; j < cross.length; j++) cross[j].gain.setTargetAtTime(crossValues[j], now, 0.02);
  };

  AudioEngine.prototype.setMasterTone = function (opts) {
    if (!this.fx) {
      this.masterFx.bass = number(opts && opts.bass, this.masterFx.bass);
      this.masterFx.treble = number(opts && opts.treble, this.masterFx.treble);
      return;
    }
    var now = this.ctx.currentTime;
    if (typeof opts.bass === 'number') {
      this.masterFx.bass = clamp(opts.bass, -12, 12);
      this.fx.bass.gain.setTargetAtTime(this.masterFx.bass, now, 0.05);
    }
    if (typeof opts.treble === 'number') {
      this.masterFx.treble = clamp(opts.treble, -12, 12);
      this.fx.treble.gain.setTargetAtTime(this.masterFx.treble, now, 0.05);
    }
  };

  AudioEngine.prototype.setMasterWidth = function (width) {
    this.masterFx.width = clamp(number(width, this.masterFx.width), 0, 2);
    this._applyWidth(this.masterFx.width);
  };

  /* ── reverb ──────────────────────────────────────────────────── */

  /* Procedural impulse response: a darkening noise burst with an exponential
     tail. Two convolvers are kept while the room size changes so the wet
     return can be crossfaded; swapping .buffer on a live node glitches. */
  AudioEngine.prototype._impulseResponse = function (seconds) {
    var ctx = this.ctx;
    var decay = clamp(seconds, 0.3, 4);
    var length = Math.max(1, Math.floor(ctx.sampleRate * decay));
    var buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (var channel = 0; channel < 2; channel++) {
      var data = buffer.getChannelData(channel);
      var last = 0;
      for (var i = 0; i < length; i++) {
        var t = i / length;
        // One-pole lowpass darkens the tail so the room reads as wood and air
        // rather than as a bright metal plate.
        last += 0.35 * ((Math.random() * 2 - 1) - last);
        var env = Math.pow(1 - t, 2.4) * Math.exp(-t * 3);
        // Short pre-delay keeps the wet image off the dry transient.
        var predelay = i < ctx.sampleRate * 0.008 ? 0.1 : 1;
        data[i] = last * env * predelay;
      }
    }
    return buffer;
  };

  AudioEngine.prototype._buildReverb = function (seconds) {
    var ctx = this.ctx;
    var input = ctx.createGain();
    var convolver = ctx.createConvolver();
    convolver.normalize = true;
    convolver.buffer = this._impulseResponse(seconds);
    var out = ctx.createGain();
    out.gain.value = 1;
    input.connect(convolver);
    convolver.connect(out);
    out.connect(this.master);
    this.reverb = { input: input, convolver: convolver, out: out };
  };

  AudioEngine.prototype.setMasterSpace = function (seconds) {
    this.masterFx.space = clamp(number(seconds, this.masterFx.space), 0.3, 4);
    if (!this.ctx || !this.reverb) return;

    var previous = this.reverb;
    var ctx = this.ctx;

    var input = previous.input;
    var convolver = ctx.createConvolver();
    convolver.normalize = true;
    convolver.buffer = this._impulseResponse(this.masterFx.space);
    var out = ctx.createGain();
    out.gain.value = 0;
    input.connect(convolver);
    convolver.connect(out);
    out.connect(this.master);

    var now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(0, now);
    out.gain.linearRampToValueAtTime(1, now + REVERB_FADE);
    previous.out.gain.cancelScheduledValues(now);
    previous.out.gain.setValueAtTime(previous.out.gain.value, now);
    previous.out.gain.linearRampToValueAtTime(0, now + REVERB_FADE);

    this.reverb = { input: input, convolver: convolver, out: out };

    setTimeout(function () {
      try { previous.convolver.disconnect(); } catch (e) {}
      try { previous.out.disconnect(); } catch (e) {}
    }, REVERB_FADE * 1000 + 200);
  };

  AudioEngine.prototype.resume = function () {
    var ctx = this._ensureContext();
    if (!ctx) return Promise.reject(new Error('no-web-audio'));
    if (ctx.state === 'suspended') {
      return ctx.resume().then(function () { return ctx.state; });
    }
    return Promise.resolve(ctx.state);
  };

  AudioEngine.prototype.stateLabel = function () {
    if (!this.ctx) return 'idle';
    return this.ctx.state;
  };

  /* ── master volume ───────────────────────────────────────────── */

  AudioEngine.prototype.setMasterVolume = function (value, immediate) {
    this.masterVolume = clamp(value, 0, 1);
    if (!this.master) return;
    var target = this.muted ? 0 : this.masterVolume;
    this._ramp(this.master.gain, target, immediate ? 0.01 : 0.12);
  };

  AudioEngine.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    if (!this.master) return;
    this._ramp(this.master.gain, this.muted ? 0 : this.masterVolume, 0.15);
  };

  /* Hold the live value before ramping. Reading param.value after
     cancelScheduledValues snaps a ramp that is already in flight. */
  AudioEngine.prototype._ramp = function (param, value, seconds) {
    if (!this.ctx) return;
    var now = this.ctx.currentTime;
    if (param.cancelAndHoldAtTime) {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
    param.linearRampToValueAtTime(value, now + seconds);
  };

  /* ── buffers ─────────────────────────────────────────────────── */

  /* Load and decode an external recording. Resolves with a cache entry or
     rejects with a reason the UI can name. */
  AudioEngine.prototype.loadBuffer = function (id, url) {
    var self = this;
    var cached = this._bufferCache[id];
    if (cached && cached.status === 'ready') return Promise.resolve(cached);
    if (cached && cached.status === 'error') return Promise.reject(cached.error);
    if (this._pending[id]) return this._pending[id];

    var ctx = this._ensureContext();
    if (!ctx) return Promise.reject(new Error('no-web-audio'));

    var entry = { status: 'loading', buffer: null, error: null };
    this._bufferCache[id] = entry;

    var promise = fetch(url, { mode: 'cors', credentials: 'omit' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(function (data) {
        return new Promise(function (resolve, reject) {
          // Callback form works in every browser, including Safari.
          var p = ctx.decodeAudioData(data, resolve, function () {
            reject(new Error('decode-failed'));
          });
          if (p && p.then) p.then(resolve, reject);
        });
      })
      .then(function (buffer) {
        entry.status = 'ready';
        entry.buffer = buffer;
        delete self._pending[id];
        return entry;
      })
      .catch(function (err) {
        entry.status = 'error';
        entry.error = err;
        delete self._pending[id];
        throw err;
      });

    this._pending[id] = promise;
    return promise;
  };

  AudioEngine.prototype.dropBuffer = function (id) {
    delete this._bufferCache[id];
    delete this._pending[id];
  };

  /* ── generated noise beds ────────────────────────────────────── */

  AudioEngine.prototype._noiseBuffer = function (colour) {
    var key = 'noise-' + colour;
    if (this._bufferCache[key] && this._bufferCache[key].buffer) {
      return this._bufferCache[key].buffer;
    }
    var ctx = this.ctx;
    var seconds = 4;
    var length = ctx.sampleRate * seconds;
    var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var i = 0; i < length; i++) {
      var white = Math.random() * 2 - 1;
      if (colour === 'brown') {
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
      } else if (colour === 'pink') {
        last = 0.98 * last + 0.02 * white;
        data[i] = (last * 3 + white * 0.35) * 0.6;
      } else {
        data[i] = white;
      }
    }
    // Remove the seam so the loop is inaudible.
    var fade = Math.floor(ctx.sampleRate * 0.05);
    for (var j = 0; j < fade; j++) {
      var k = j / fade;
      data[j] *= k;
      data[length - 1 - j] *= k;
    }
    this._bufferCache[key] = { status: 'ready', buffer: buffer };
    return buffer;
  };

  /* ── generated sources ───────────────────────────────────────────
   * Every builder returns { tail, start, stop }. `tail` is connected to the
   * channel gain; start/stop are idempotent so transport can toggle them.
   */

  AudioEngine.prototype._buildNoise = function (profile) {
    var ctx = this.ctx;
    var buffer = this._noiseBuffer(profile.colour || 'white');

    var filter = ctx.createBiquadFilter();
    filter.type = profile.filter.type;
    filter.frequency.value = profile.filter.freq;
    filter.Q.value = profile.filter.q;

    var out = ctx.createGain();
    out.gain.value = 0;

    filter.connect(out);

    var lfo = null;
    if (profile.lfo) {
      // Slow movement so the texture breathes instead of sitting still.
      lfo = ctx.createOscillator();
      var depth = ctx.createGain();
      lfo.frequency.value = profile.lfo.rate;
      depth.gain.value = profile.lfo.depth;
      lfo.connect(depth);
      depth.connect(out.gain);
      lfo.start();
    }

    var source = null;
    return {
      tail: out,
      start: function () {
        // An AudioBufferSourceNode can only be started once, so every resume
        // builds a fresh one rather than reusing the stopped node.
        if (source) return;
        var fresh = ctx.createBufferSource();
        fresh.buffer = buffer;
        fresh.loop = true;
        fresh.connect(filter);
        try { fresh.start(0); } catch (e) { return; }
        source = fresh;
        out.gain.setTargetAtTime(profile.gain, ctx.currentTime, 0.25);
      },
      stop: function () {
        if (!source) return;
        out.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
        var dying = source;
        source = null;
        try { dying.stop(ctx.currentTime + 0.3); } catch (e) {}
        dying.onended = function () { try { dying.disconnect(); } catch (e) {} };
      },
      teardown: function () {
        if (source) { try { source.stop(); } catch (e) {} source = null; }
        if (lfo) { try { lfo.stop(); } catch (e) {} }
      }
    };
  };

  /* Short percussive grains at irregular intervals: fire crackle, cicadas,
     drips, hail. */
  AudioEngine.prototype._buildGrains = function (profile) {
    var ctx = this.ctx;
    var out = ctx.createGain();
    out.gain.value = 0;

    var filter = ctx.createBiquadFilter();
    filter.type = profile.filter.type;
    filter.frequency.value = profile.filter.freq;
    filter.Q.value = profile.filter.q;
    filter.connect(out);

    var spec = profile.grain;
    var buffer = this._noiseBuffer(profile.colour || 'pink');
    var scheduler = null;
    var running = false;
    var horizon = 0.35;                     // schedule this far ahead
    var nextAt = 0;

    function spawnGrain(at) {
      var src = ctx.createBufferSource();
      src.buffer = buffer;
      var decay = spec.decay[0] + Math.random() * (spec.decay[1] - spec.decay[0]);
      var freq = spec.freq[0] + Math.random() * (spec.freq[1] - spec.freq[0]);
      var amp = spec.gain[0] + Math.random() * (spec.gain[1] - spec.gain[0]);

      var band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = freq;
      band.Q.value = 1.6;

      var env = ctx.createGain();
      env.gain.value = 0.0001;

      src.connect(band);
      band.connect(env);
      env.connect(filter);

      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(amp, at + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, at + decay);

      src.start(at, Math.random() * 3.5, Math.min(decay + 0.02, 0.3));
      src.stop(at + decay + 0.02);
      src.onended = function () {
        try { src.disconnect(); } catch (e) {}
        try { band.disconnect(); } catch (e) {}
        try { env.disconnect(); } catch (e) {}
      };
    }

    function tick() {
      var now = ctx.currentTime;
      if (nextAt < now) nextAt = now;
      while (nextAt < now + horizon) {
        spawnGrain(nextAt);
        nextAt += spec.gap[0] + Math.random() * (spec.gap[1] - spec.gap[0]);
      }
    }

    return {
      tail: out,
      start: function () {
        if (running) return;
        running = true;
        nextAt = 0;
        out.gain.setTargetAtTime(profile.gain, ctx.currentTime, 0.2);
        tick();
        scheduler = setInterval(tick, 120);
      },
      stop: function () {
        if (!running) return;
        running = false;
        if (scheduler) { clearInterval(scheduler); scheduler = null; }
        out.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
      },
      teardown: function () {
        if (scheduler) { clearInterval(scheduler); scheduler = null; }
      }
    };
  };

  /* Enveloped partials drawn from a scale at irregular intervals: chimes,
     singing bowl, a distant bell. */
  AudioEngine.prototype._buildTonal = function (profile) {
    var ctx = this.ctx;
    var out = ctx.createGain();
    out.gain.value = 0;

    var spec = profile;
    var scheduler = null;
    var running = false;
    var nextAt = 0;
    var horizon = 0.4;

    function strike(at, freq) {
      var decay = spec.decay[0] + Math.random() * (spec.decay[1] - spec.decay[0]);
      for (var i = 0; i < spec.partials.length; i++) {
        var partial = spec.partials[i];
        var osc = ctx.createOscillator();
        osc.type = spec.shape || 'sine';
        osc.frequency.value = freq * partial.ratio;
        var env = ctx.createGain();
        var amp = partial.gain * spec.gain;
        osc.connect(env);
        env.connect(out);
        env.gain.setValueAtTime(0.0001, at);
        env.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), at + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, at + decay / partial.ratio);
        osc.start(at);
        osc.stop(at + decay / partial.ratio + 0.05);
        osc.onended = function (node, gain) {
          return function () {
            try { node.disconnect(); } catch (e) {}
            try { gain.disconnect(); } catch (e) {}
          };
        }(osc, env);
      }
    }

    function tick() {
      var now = ctx.currentTime;
      if (nextAt < now) nextAt = now;
      while (nextAt < now + horizon) {
        var freq = spec.notes[Math.floor(Math.random() * spec.notes.length)];
        strike(nextAt, freq);
        nextAt += spec.gap[0] + Math.random() * (spec.gap[1] - spec.gap[0]);
      }
    }

    return {
      tail: out,
      start: function () {
        if (running) return;
        running = true;
        nextAt = 0;
        out.gain.setTargetAtTime(1, ctx.currentTime, 0.05);
        tick();
        scheduler = setInterval(tick, 150);
      },
      stop: function () {
        if (!running) return;
        running = false;
        if (scheduler) { clearInterval(scheduler); scheduler = null; }
        out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
      },
      teardown: function () {
        if (scheduler) { clearInterval(scheduler); scheduler = null; }
      }
    };
  };

  /* Detuned sustained oscillators through a slowly moving lowpass: pads,
     hums, an air conditioner. */
  AudioEngine.prototype._buildDrone = function (profile) {
    var ctx = this.ctx;

    var filter = ctx.createBiquadFilter();
    filter.type = profile.filter.type;
    filter.frequency.value = profile.filter.freq;
    filter.Q.value = profile.filter.q;

    var out = ctx.createGain();
    out.gain.value = 0;

    filter.connect(out);

    var sources = [];
    var running = false;

    function spawn() {
      sources = profile.notes.map(function (freq) {
        var osc = ctx.createOscillator();
        osc.type = profile.shape || 'sine';
        osc.frequency.value = freq;
        osc.detune.value = (Math.random() * 2 - 1) * (profile.detune || 0);
        osc.connect(filter);
        osc.start(0);
        return osc;
      });
    }

    var lfo = null;
    if (profile.lfo) {
      lfo = ctx.createOscillator();
      var depth = ctx.createGain();
      lfo.frequency.value = profile.lfo.rate;
      depth.gain.value = profile.lfo.depth;
      lfo.connect(depth);
      depth.connect(filter.frequency);
      lfo.start();
    }

    return {
      tail: out,
      start: function () {
        if (running) return;
        running = true;
        spawn();
        out.gain.setTargetAtTime(profile.gain, ctx.currentTime, 0.5);
      },
      stop: function () {
        if (!running) return;
        running = false;
        out.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
        var at = ctx.currentTime + 0.6;
        sources.forEach(function (osc) { try { osc.stop(at); } catch (e) {} });
        sources = [];
      },
      teardown: function () {
        if (lfo) { try { lfo.stop(); } catch (e) {} }
      }
    };
  };

  AudioEngine.prototype._buildSynth = function (sound) {
    var profile = CONFIG.synthProfiles[sound.synth];
    if (!profile) return null;
    switch (profile.kind) {
      case 'grains': return this._buildGrains(profile);
      case 'tonal': return this._buildTonal(profile);
      case 'drone': return this._buildDrone(profile);
      default: return this._buildNoise(profile);
    }
  };

  /* ── channels ────────────────────────────────────────────────── */

  AudioEngine.prototype._toneFrequency = function (tone) {
    var hz = TONE_MIN * Math.pow(TONE_RATIO, clamp(tone, 0, 1));
    var ceiling = this.ctx ? this.ctx.sampleRate * 0.45 : 20000;
    return Math.min(hz, ceiling);
  };

  AudioEngine.prototype._createChannel = function (sound, volume, params) {
    var ctx = this.ctx;
    var p = params || {};

    var channel = {
      id: sound.id,
      sound: sound,
      status: 'loading',            // loading | ready | playing | synth | error
      volume: number(volume, 0.5),
      muted: !!p.muted,
      pan: clamp(number(p.pan, 0), -1, 1),
      tone: clamp(number(p.tone, 0.8), 0, 1),
      space: clamp(number(p.space, 0.15), 0, 1),
      error: null,
      source: null,
      builder: null,
      bufferEntry: null,
      retireTimer: null,
      gain: ctx.createGain(),
      toneFilter: ctx.createBiquadFilter(),
      panner: null,
      dry: ctx.createGain(),
      wet: ctx.createGain()
    };

    // Sources connect here; the chain ends at `gain`, and the reverb tap is
    // taken *after* gain so mute and the fader silence the tail too.
    channel.head = channel.toneFilter;
    channel.gain.gain.value = 0;

    channel.toneFilter.type = 'lowpass';
    channel.toneFilter.Q.value = TONE_Q;
    channel.toneFilter.frequency.value = this._toneFrequency(channel.tone);

    if (typeof ctx.createStereoPanner === 'function') {
      channel.panner = ctx.createStereoPanner();
      channel.panner.pan.value = channel.pan;
      channel.toneFilter.connect(channel.panner);
      channel.panner.connect(channel.gain);
    } else {
      channel.toneFilter.connect(channel.gain);
    }

    channel.dry.gain.value = 1;
    channel.wet.gain.value = channel.space;
    channel.gain.connect(channel.dry);
    channel.dry.connect(this.master);
    if (this.reverb) {
      channel.gain.connect(channel.wet);
      channel.wet.connect(this.reverb.input);
    }

    return channel;
  };

  AudioEngine.prototype._applyChannelGain = function (channel, seconds) {
    var target = channel.muted ? 0 : channel.volume;
    var now = this.ctx.currentTime;
    var param = channel.gain.gain;
    var ramp = typeof seconds === 'number' ? seconds : 0.06;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
    if (ramp <= 0.001) param.setValueAtTime(target, now);
    else param.linearRampToValueAtTime(target, now + ramp);
  };

  /*
   * Add a channel for a sound id. `sound` is a config entry. Resolves with a
   * status object; never rejects for a missing recording — the caller needs
   * the channel so the UI can show why it is silent.
   */
  AudioEngine.prototype.addChannel = function (sound, volume, params, opts) {
    var existing = this.channels[sound.id];
    if (existing) {
      this.cancelRetire(sound.id);
      if (typeof volume === 'number') this.setChannelVolume(sound.id, volume);
      if (params) {
        if (typeof params.pan === 'number') this.setChannelPan(sound.id, params.pan);
        if (typeof params.tone === 'number') this.setChannelTone(sound.id, params.tone);
        if (typeof params.space === 'number') this.setChannelSpace(sound.id, params.space);
        if (typeof params.muted === 'boolean') this.setChannelMuted(sound.id, params.muted);
      }
      return Promise.resolve(existing);
    }

    var ctx = this._ensureContext();
    if (!ctx) return Promise.resolve(null);

    var self = this;
    var channel = this._createChannel(sound, volume, params);
    channel.fadeIn = opts && typeof opts.fadeIn === 'number' ? opts.fadeIn : 0.06;
    this.channels[sound.id] = channel;
    this._emit('channel', channel);

    if (!sound.url) {
      if (sound.synth && CONFIG.synthProfiles[sound.synth]) {
        return Promise.resolve(this._startSynth(channel));
      }
      channel.status = 'error';
      channel.error = new Error('unconfigured');
      this._emit('channel', channel);
      return Promise.resolve(channel);
    }

    var urlToLoad = sound._triedFallback && sound.fallbackUrl ? sound.fallbackUrl : sound.url;

    return this.loadBuffer(sound.id, urlToLoad)
      .then(function (entry) {
        channel.bufferEntry = entry;
        channel.status = 'ready';
        self._emit('channel', channel);
        if (self._wantsPlayback) self._startChannel(channel);
        return channel;
      })
      .catch(function (err) {
        if (sound.fallbackUrl && !sound._triedFallback) {
          sound._triedFallback = true;
          self.dropBuffer(sound.id);
          delete self.channels[sound.id];
          return self.addChannel(sound, channel.volume, {
            pan: channel.pan, tone: channel.tone, space: channel.space, muted: channel.muted
          }, opts);
        }
        sound._triedFallback = false;
        channel.status = 'error';
        channel.error = err;
        self._emit('channel', channel);
        return channel;
      });
  };

  AudioEngine.prototype._startChannel = function (channel) {
    if (channel.status !== 'ready' || channel.source) return;
    var ctx = this.ctx;
    var src = ctx.createBufferSource();
    src.buffer = channel.bufferEntry.buffer;
    src.loop = true;
    src.connect(channel.head);
    try {
      src.start(0);
    } catch (err) {
      channel.status = 'error';
      channel.error = err;
      this._emit('channel', channel);
      return;
    }
    channel.source = src;
    channel.status = 'playing';
    this._applyChannelGain(channel, channel.fadeIn);
    this._emit('channel', channel);
  };

  AudioEngine.prototype._startSynth = function (channel) {
    if (!channel.builder) {
      channel.builder = this._buildSynth(channel.sound);
      if (!channel.builder) {
        channel.status = 'error';
        channel.error = new Error('unconfigured');
        this._emit('channel', channel);
        return channel;
      }
      channel.builder.tail.connect(channel.gain);
    }
    channel.builder.start();
    channel.status = 'synth';
    this._applyChannelGain(channel, channel.fadeIn);
    this._emit('channel', channel);
    return channel;
  };

  AudioEngine.prototype.setChannelVolume = function (id, volume, ramp) {
    var ch = this.channels[id];
    if (!ch) return;
    ch.volume = clamp(volume, 0, 1);
    if (!this.ctx) return;
    ch.gain.gain.setTargetAtTime(ch.muted ? 0 : ch.volume, this.ctx.currentTime, ramp || 0.03);
    this._emit('channel', ch);
  };

  AudioEngine.prototype.setChannelMuted = function (id, muted) {
    var ch = this.channels[id];
    if (!ch) return;
    ch.muted = !!muted;
    if (!this.ctx) return;
    ch.gain.gain.setTargetAtTime(ch.muted ? 0 : ch.volume, this.ctx.currentTime, 0.04);
    this._emit('channel', ch);
  };

  AudioEngine.prototype.setChannelPan = function (id, pan) {
    var ch = this.channels[id];
    if (!ch) return;
    ch.pan = clamp(pan, -1, 1);
    if (ch.panner && this.ctx) ch.panner.pan.setTargetAtTime(ch.pan, this.ctx.currentTime, 0.03);
    this._emit('channel', ch);
  };

  AudioEngine.prototype.setChannelTone = function (id, tone) {
    var ch = this.channels[id];
    if (!ch) return;
    ch.tone = clamp(tone, 0, 1);
    if (this.ctx) ch.toneFilter.frequency.setTargetAtTime(this._toneFrequency(ch.tone), this.ctx.currentTime, 0.05);
    this._emit('channel', ch);
  };

  AudioEngine.prototype.setChannelSpace = function (id, space) {
    var ch = this.channels[id];
    if (!ch) return;
    ch.space = clamp(space, 0, 1);
    if (this.ctx) ch.wet.gain.setTargetAtTime(ch.space, this.ctx.currentTime, 0.06);
    this._emit('channel', ch);
  };

  AudioEngine.prototype.hasPan = function () {
    return !!(this.ctx && typeof this.ctx.createStereoPanner === 'function');
  };

  /* Ramp one channel to a new level over `seconds` without restarting it.
     Used by the environment crossfade. */
  AudioEngine.prototype.fadeChannelTo = function (id, volume, seconds) {
    var ch = this.channels[id];
    if (!ch) return;
    ch.volume = clamp(volume, 0, 1);
    if (!this.ctx) return;
    var target = ch.muted ? 0 : ch.volume;
    var now = this.ctx.currentTime;
    var param = ch.gain.gain;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
    if (!seconds) param.setValueAtTime(target, now);
    else param.linearRampToValueAtTime(target, now + seconds);
    this._emit('channel', ch);
  };

  /* Fade out, then remove. Removal tears down nodes, so it must not happen
     while the sound is still audible. */
  AudioEngine.prototype.retireChannel = function (id, seconds) {
    var ch = this.channels[id];
    if (!ch) return;
    var self = this;
    var ms = Math.max(120, (seconds || 0) * 1000);
    if (ch.retireTimer) clearTimeout(ch.retireTimer);
    if (!this.ctx) { this.removeChannel(id); return; }
    var now = this.ctx.currentTime;
    var param = ch.gain.gain;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
    param.linearRampToValueAtTime(0.0001, now + ms / 1000);
    ch.retireTimer = setTimeout(function () { self.removeChannel(id); }, ms + 150);
  };

  AudioEngine.prototype.cancelRetire = function (id) {
    var ch = this.channels[id];
    if (!ch || !ch.retireTimer) return;
    clearTimeout(ch.retireTimer);
    ch.retireTimer = null;
  };

  AudioEngine.prototype.removeChannel = function (id) {
    var ch = this.channels[id];
    if (!ch) return;
    if (ch.retireTimer) { clearTimeout(ch.retireTimer); ch.retireTimer = null; }
    var ctx = this.ctx;
    if (ctx) {
      var now = ctx.currentTime;
      var param = ch.gain.gain;
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
      else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
      param.linearRampToValueAtTime(0, now + 0.18);
      try {
        if (ch.source) ch.source.stop(now + 0.2);
        if (ch.builder) ch.builder.stop();
      } catch (err) { /* already stopped */ }
    }
    var nodes = [ch.toneFilter, ch.panner, ch.gain, ch.dry, ch.wet];
    var builder = ch.builder;
    setTimeout(function () {
      if (builder) builder.teardown();
      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i]) { try { nodes[i].disconnect(); } catch (e) {} }
      }
    }, 320);
    delete this.channels[id];
    this._emit('channel', { id: id, removed: true });
  };

  AudioEngine.prototype.has = function (id) { return !!this.channels[id]; };

  AudioEngine.prototype.channel = function (id) { return this.channels[id] || null; };

  AudioEngine.prototype.channelIds = function () { return Object.keys(this.channels); };

  /* ── transport ───────────────────────────────────────────────── */

  AudioEngine.prototype.play = function (onStatus) {
    var self = this;
    this._wantsPlayback = true;
    return this.resume().then(function () {
      self.channelIds().forEach(function (id) {
        var ch = self.channels[id];
        if (ch.status === 'ready') { ch.fadeIn = 0.12; self._startChannel(ch); }
        else if (ch.status === 'synth') self._startSynth(ch);
      });
      if (onStatus) onStatus(self.ctx ? self.ctx.state : 'closed');
      self._emit('transport', 'playing');
      return self.ctx.state;
    }).catch(function () {
      self._wantsPlayback = false;
      throw new Error('blocked');
    });
  };

  AudioEngine.prototype.pause = function () {
    this._wantsPlayback = false;
    if (!this.ctx) return;
    var self = this;
    this.channelIds().forEach(function (id) {
      var ch = self.channels[id];
      if (ch.retireTimer) { self.removeChannel(id); return; }
      var now = self.ctx.currentTime;
      var param = ch.gain.gain;
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
      else { param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); }
      param.linearRampToValueAtTime(0, now + 0.08);
      if (ch.source) {
        try { ch.source.stop(now + 0.1); } catch (e) {}
        ch.source = null;
        ch.status = 'ready';
      } else if (ch.status === 'synth' && ch.builder) {
        ch.builder.stop();
      }
    });
    this._emit('transport', 'paused');
  };

  AudioEngine.prototype.stopAll = function () {
    var self = this;
    this._wantsPlayback = false;
    this.channelIds().forEach(function (id) { self.removeChannel(id); });
    if (this.fading) { this.fading = false; if (this._fadeTimer) clearTimeout(this._fadeTimer); }
  };

  /* Fade everything out over `seconds`, then park the transport. Channels and
     decoded buffers are kept so play() can pick the mix back up. */
  AudioEngine.prototype.fadeOut = function (seconds) {
    if (!this.ctx) return Promise.resolve();
    var self = this;
    this.fading = true;
    this._ramp(this.master.gain, 0.0001, seconds);
    return new Promise(function (resolve) {
      self._fadeTimer = setTimeout(function () {
        if (!self.fading) { resolve(); return; }
        self.fading = false;
        self._fadeTimer = null;
        self.pause();
        if (self.master) {
          self.master.gain.cancelScheduledValues(self.ctx.currentTime);
          self.master.gain.setValueAtTime(self.muted ? 0 : self.masterVolume, self.ctx.currentTime);
        }
        resolve();
      }, seconds * 1000 + 140);
    });
  };

  /* Abort a fade in progress and come back to the current master level. */
  AudioEngine.prototype.cancelFade = function () {
    if (!this.fading) return;
    this.fading = false;
    if (this._fadeTimer) { clearTimeout(this._fadeTimer); this._fadeTimer = null; }
    if (this.master) this._ramp(this.master.gain, this.muted ? 0 : this.masterVolume, 0.35);
  };

  /* Live output level 0..1 for the "now playing" indicator. */
  AudioEngine.prototype.level = function () {
    if (!this.analyser || !this._wantsPlayback) return 0;
    var arr = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(arr);
    var sum = 0;
    for (var i = 0; i < arr.length; i++) sum += arr[i];
    return Math.min(1, sum / arr.length / 96);
  };

  /* ── mixdown recording (user-initiated download of their own mix) ── */

  AudioEngine.prototype.recordMix = function (seconds) {
    var Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx || !this.ctx) return Promise.reject(new Error('no-web-audio'));
    if (!global.MediaRecorder) return Promise.reject(new Error('no-recorder'));

    var self = this;
    // Capture the finished chain (post tone and width), not the raw master.
    var tap = this.output;
    var dest = this.ctx.createMediaStreamDestination();
    tap.connect(dest);
    var recorder = new MediaRecorder(dest.stream, { mimeType: 'audio/webm' });
    var chunks = [];
    recorder.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };

    return new Promise(function (resolve, reject) {
      recorder.onerror = function (e) {
        try { tap.disconnect(dest); } catch (err) {}
        reject(e.error || new Error('recorder-failed'));
      };
      recorder.onstop = function () {
        try { tap.disconnect(dest); } catch (e) {}
        resolve(new Blob(chunks, { type: 'audio/webm' }));
      };
      recorder.start();
      setTimeout(function () { try { recorder.stop(); } catch (e) {} }, seconds * 1000);
    });
  };

  global.SoundEngine = AudioEngine;
})(window);

