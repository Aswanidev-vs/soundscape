/*
 * Soundscape — sound mixer
 * =======================
 * Owns the active channel list and renders one strip per sound: name, live
 * status, volume, pan, tone, reverb send, mute, remove, and a download action
 * when the source's licence allows it.
 *
 * The mixer is the source of truth for what is playing. The library asks it
 * whether a sound is already added; the app asks it to serialise a mix.
 *
 * Rendering note: a full innerHTML rebuild on every fader move would destroy
 * the input the pointer is holding. The structure is rebuilt only when the set
 * of tracks changes; otherwise rows are synced in place.
 */

(function (global) {
  'use strict';

  var CONFIG = global.SOUNDCONFIG;
  var Icons = global.Icons;

  var DEFAULTS = { pan: 0, tone: 0.8, space: 0.15 };

  function SoundMixer(opts) {
    this.els = opts.els;
    this.engine = opts.engine;
    this.onChange = opts.onChange || function () {};
    this.onError = opts.onError || function () {};
    this.tracks = [];                 // [{ id, volume, muted, pan, tone, space }]
    this.currentEnv = null;
    this.expanded = Object.create(null);
    this._signature = null;
    this._renderQueued = false;
    this._bindEngine();
  }

  /* ── engine events ───────────────────────────────────────────── */

  SoundMixer.prototype._bindEngine = function () {
    var self = this;
    this.engine.on('channel', function (ch) {
      self._queueRender();
      if (ch && ch.removed) return;
      if (ch && ch.status === 'error' && ch.error) {
        self.onError(ch);
      }
    });
    this.engine.on('error', function (e) { self.onError({ id: null, error: e }); });
  };

  SoundMixer.prototype._queueRender = function () {
    if (this._renderQueued) return;
    this._renderQueued = true;
    var self = this;
    requestAnimationFrame(function () {
      self._renderQueued = false;
      self.render();
    });
  };

  /* ── track management ────────────────────────────────────────── */

  SoundMixer.prototype.has = function (id) {
    for (var i = 0; i < this.tracks.length; i++) if (this.tracks[i].id === id) return true;
    return false;
  };

  SoundMixer.prototype.count = function () { return this.tracks.length; };

  SoundMixer.prototype.add = function (soundId, volume, params) {
    if (this.has(soundId)) {
      if (typeof volume === 'number') this.setVolume(soundId, volume);
      return Promise.resolve(this.engine.channel(soundId));
    }
    var sound = CONFIG.get(soundId);
    if (!sound) return Promise.resolve(null);
    var p = params || {};

    var track = {
      id: soundId,
      volume: typeof volume === 'number' ? volume : 0.5,
      muted: !!p.muted,
      pan: typeof p.pan === 'number' ? p.pan : DEFAULTS.pan,
      tone: typeof p.tone === 'number' ? p.tone : DEFAULTS.tone,
      space: typeof p.space === 'number' ? p.space : DEFAULTS.space
    };
    this.tracks.push(track);
    this._queueRender();
    this.onChange(this.snapshot());

    return this.engine.addChannel(sound, track.volume, {
      pan: track.pan, tone: track.tone, space: track.space, muted: track.muted
    });
  };

  SoundMixer.prototype.remove = function (soundId) {
    this.tracks = this.tracks.filter(function (t) { return t.id !== soundId; });
    delete this.expanded[soundId];
    this.engine.removeChannel(soundId);
    this._queueRender();
    this.onChange(this.snapshot());
  };

  SoundMixer.prototype.setVolume = function (soundId, value) {
    var track = this._track(soundId);
    if (!track) return;
    track.volume = Math.max(0, Math.min(1, value));
    this.engine.setChannelVolume(soundId, track.volume);
    this._queueRender();
    this.onChange(this.snapshot());
  };

  SoundMixer.prototype.setPan = function (soundId, value) {
    var track = this._track(soundId);
    if (!track) return;
    track.pan = Math.max(-1, Math.min(1, value));
    this.engine.setChannelPan(soundId, track.pan);
    this._queueRender();
    this.onChange(this.snapshot());
  };

  SoundMixer.prototype.setTone = function (soundId, value) {
    var track = this._track(soundId);
    if (!track) return;
    track.tone = Math.max(0, Math.min(1, value));
    this.engine.setChannelTone(soundId, track.tone);
    this._queueRender();
    this.onChange(this.snapshot());
  };

  SoundMixer.prototype.setSpace = function (soundId, value) {
    var track = this._track(soundId);
    if (!track) return;
    track.space = Math.max(0, Math.min(1, value));
    this.engine.setChannelSpace(soundId, track.space);
    this._queueRender();
    this.onChange(this.snapshot());
  };

  SoundMixer.prototype.toggleMute = function (soundId) {
    var track = this._track(soundId);
    if (!track) return;
    track.muted = !track.muted;
    this.engine.setChannelMuted(soundId, track.muted);
    this._queueRender();
    this.onChange(this.snapshot());
  };

  SoundMixer.prototype.clear = function () {
    var self = this;
    this.tracks.slice().forEach(function (t) { self.remove(t.id); });
    this.tracks = [];
    this.expanded = Object.create(null);
    this._queueRender();
    this.onChange(this.snapshot());
  };

  SoundMixer.prototype._track = function (id) {
    for (var i = 0; i < this.tracks.length; i++) if (this.tracks[i].id === id) return this.tracks[i];
    return null;
  };

  /* ── environments, crossfade and mixes ───────────────────────── */

  /*
   * Replace the mix with the environment's set. Sounds present in both sets
   * keep their channel (and their pan/tone/space) and only ramp their level;
   * everything else is faded out and torn down after the fade, never before.
   */
  SoundMixer.prototype.crossfadeTo = function (env, seconds) {
    var self = this;
    var fade = Math.max(0, typeof seconds === 'number' ? seconds : 0);
    var next = env ? env.sounds : [];
    var wanted = Object.create(null);
    next.forEach(function (s) { wanted[s.id] = s; });

    var previous = this.tracks;
    var nextTracks = [];
    var pending = [];

    previous.forEach(function (track) {
      if (wanted[track.id]) return;
      self.engine.retireChannel(track.id, fade);
      delete self.expanded[track.id];
    });

    next.forEach(function (entry) {
      var sound = CONFIG.get(entry.id);
      if (!sound) return;
      var kept = self._trackFrom(previous, entry.id);
      var track = {
        id: entry.id,
        volume: entry.volume,
        muted: kept ? kept.muted : false,
        pan: kept ? kept.pan : DEFAULTS.pan,
        tone: kept ? kept.tone : DEFAULTS.tone,
        space: kept ? kept.space : DEFAULTS.space
      };
      nextTracks.push(track);

      if (self.engine.has(entry.id) || kept) {
        self.engine.cancelRetire(entry.id);
        self.engine.fadeChannelTo(entry.id, track.volume, fade);
      } else {
        pending.push(self.engine.addChannel(sound, track.volume, {
          pan: track.pan, tone: track.tone, space: track.space, muted: track.muted
        }, { fadeIn: fade }));
      }
    });

    this.tracks = nextTracks;
    this.currentEnv = env ? env.id : null;
    this._queueRender();
    this.onChange(this.snapshot());

    return Promise.all(pending).then(function () {
      self.render();
    });
  };

  SoundMixer.prototype._trackFrom = function (list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  };

  SoundMixer.prototype.loadEnvironment = function (env, seconds) {
    return this.crossfadeTo(env, seconds || 0);
  };

  SoundMixer.prototype.loadMix = function (mix) {
    var self = this;
    this.currentEnv = mix.environment || null;
    this.tracks.slice().forEach(function (t) { self.engine.removeChannel(t.id); });
    this.tracks = [];
    this.expanded = Object.create(null);

    (mix.sounds || []).forEach(function (s) {
      var sound = CONFIG.get(s.id);
      if (!sound) return;
      var track = {
        id: s.id,
        volume: typeof s.volume === 'number' ? s.volume : 0.5,
        muted: !!s.muted,
        pan: typeof s.pan === 'number' ? s.pan : DEFAULTS.pan,
        tone: typeof s.tone === 'number' ? s.tone : DEFAULTS.tone,
        space: typeof s.space === 'number' ? s.space : DEFAULTS.space
      };
      self.tracks.push(track);
      self.engine.addChannel(sound, track.volume, {
        pan: track.pan, tone: track.tone, space: track.space, muted: track.muted
      });
    });

    this._signature = null;
    this.render();
    this.onChange(this.snapshot());
    return Promise.resolve();
  };

  SoundMixer.prototype.snapshot = function () {
    var fx = this.engine.masterFx || {};
    return {
      environment: this.currentEnv,
      master: this.engine.masterVolume,
      masterFx: { bass: fx.bass, treble: fx.treble, space: fx.space, width: fx.width },
      sounds: this.tracks.map(function (t) {
        return {
          id: t.id, volume: t.volume, muted: t.muted,
          pan: t.pan, tone: t.tone, space: t.space
        };
      })
    };
  };

  /* ── rendering ───────────────────────────────────────────────── */

  SoundMixer.prototype._statusFor = function (id) {
    var ch = this.engine.channel(id);
    if (!ch) return { state: 'loading', note: 'Waiting for audio.' };
    switch (ch.status) {
      case 'playing': return { state: 'playing', note: '' };
      case 'ready': return { state: 'ready', note: 'Ready' };
      case 'loading': return { state: 'loading', note: 'Loading' };
      case 'synth': return { state: 'synth', note: CONFIG.get(id) && CONFIG.get(id).generated ? 'Generated' : 'Generated placeholder' };
      case 'error': return { state: 'error', note: this._errorText(ch) };
      default: return { state: 'loading', note: 'Waiting' };
    }
  };

  SoundMixer.prototype._errorText = function (ch) {
    var err = ch && ch.error;
    if (!err) return 'This sound could not be loaded.';
    if (err.message === 'unconfigured') {
      return 'No recording is configured for this sound yet, and there is no generated fallback. Add an external URL in js/sound-config.js.';
    }
    if (err.message === 'HTTP 404') {
      return 'The recording is missing from its host (404). Check the URL in js/sound-config.js.';
    }
    if (err.message === 'decode-failed') {
      return 'The browser could not decode this recording. The file format may be unsupported.';
    }
    if (err instanceof TypeError || /failed to fetch|network/i.test(err.message)) {
      return 'The recording could not be fetched. This usually means the host blocked the request or you are offline.';
    }
    return 'This recording could not be loaded.';
  };

  SoundMixer.prototype.render = function () {
    var host = this.els.strips;
    var empty = this.els.empty;

    if (!this.tracks.length) {
      host.innerHTML = '';
      empty.hidden = false;
      this.els.clear.disabled = true;
      this._signature = '';
      this._renderAttribution([]);
      return;
    }

    empty.hidden = true;
    this.els.clear.disabled = false;

    var signature = this.tracks.map(function (t) { return t.id; }).join(',');
    if (signature === this._signature && host.children.length === this.tracks.length) {
      this._sync();
      this._renderAttribution(this.tracks);
      return;
    }

    var self = this;
    host.innerHTML = this.tracks.map(function (track) {
      return self._stripMarkup(track);
    }).join('');
    this._signature = signature;
    this._wire();
    this._renderAttribution(this.tracks);
  };

  SoundMixer.prototype._panLabel = function (pan) {
    if (Math.abs(pan) < 0.04) return 'C';
    var pct = Math.round(Math.abs(pan) * 100);
    return (pan < 0 ? 'L' : 'R') + pct;
  };

  SoundMixer.prototype._stripMarkup = function (track) {
    var sound = CONFIG.get(track.id);
    if (!sound) return '';
    var status = this._statusFor(track.id);
    var vol = Math.round(track.volume * 100);
    var tone = Math.round(track.tone * 100);
    var space = Math.round(track.space * 100);
    var canDownload = !!sound.download && !!sound.url;
    var expanded = !!this.expanded[track.id];
    var panPos = Math.round((track.pan + 1) * 50);
    var hasPan = this.engine.hasPan();

    return '<li class="strip" data-id="' + track.id + '"' + (track.muted ? ' data-muted="true"' : '') + '>' +
      '<span class="strip__icon">' + Icons.get(sound.icon) + '</span>' +
      '<div class="strip__body">' +
        '<div class="strip__top">' +
          '<span class="strip__name">' + this._esc(sound.name) + '</span>' +
          '<span class="strip__state" data-state="' + status.state + '"><i></i>' + status.note + '</span>' +
        '</div>' +
        (status.state === 'error' ? '<p class="strip__err">' + this._esc(status.note) + '</p>' : '') +
        (status.state === 'synth' && !sound.generated ? '<p class="strip__err">No recording is configured for this sound, so a generated placeholder is playing instead.</p>' : '') +
      '</div>' +
      '<div class="strip__vol">' +
        '<label class="visually-hidden" for="vol-' + track.id + '">' + this._esc(sound.name) + ' volume</label>' +
        '<input class="range" type="range" id="vol-' + track.id + '" min="0" max="100" step="1" value="' + vol + '"' +
          ' data-role="vol" style="--fill:' + vol + '%">' +
        '<output class="strip__out" for="vol-' + track.id + '">' + vol + '%</output>' +
      '</div>' +
      '<div class="strip__tools">' +
        '<button class="icon-btn strip__more" type="button" data-role="more" aria-expanded="' + expanded + '"' +
          ' title="Pan, tone and space" aria-label="More controls for ' + this._esc(sound.name) + '">' +
          Icons.get('sliders') + '</button>' +
        (canDownload
          ? '<a class="icon-btn" href="' + this._esc(sound.url) + '" download target="_blank" rel="noopener" title="Download this recording" aria-label="Download ' + this._esc(sound.name) + '">' + Icons.get('download') + '</a>'
          : '') +
        '<button class="icon-btn' + (track.muted ? '' : ' is-solid') + '" type="button" data-role="mute"' +
          ' aria-pressed="' + track.muted + '" title="' + (track.muted ? 'Unmute' : 'Mute') + '" aria-label="' + (track.muted ? 'Unmute ' : 'Mute ') + this._esc(sound.name) + '">' +
          Icons.get(track.muted ? 'mute' : 'sound') + '</button>' +
        '<button class="icon-btn icon-btn--danger" type="button" data-role="remove" title="Remove" aria-label="Remove ' + this._esc(sound.name) + '">' +
          Icons.get('trash') + '</button>' +
      '</div>' +
      '<div class="strip__adv" data-role="adv"' + (expanded ? '' : ' hidden') + '>' +
        (hasPan
          ? '<div class="adv">' +
              '<span class="adv__label">Pan</span>' +
              '<input class="range range--pan" type="range" min="-100" max="100" step="5" value="' + Math.round(track.pan * 100) + '"' +
                ' data-role="pan" aria-label="' + this._esc(sound.name) + ' stereo position"' +
                ' style="--a:' + Math.min(50, panPos) + '%;--b:' + Math.max(50, panPos) + '%">' +
              '<output class="adv__out" data-out="pan">' + this._panLabel(track.pan) + '</output>' +
            '</div>'
          : '') +
        '<div class="adv">' +
          '<span class="adv__label">Tone</span>' +
          '<input class="range" type="range" min="0" max="100" step="1" value="' + tone + '"' +
            ' data-role="tone" aria-label="' + this._esc(sound.name) + ' tone" style="--fill:' + tone + '%">' +
          '<output class="adv__out" data-out="tone">' + tone + '%</output>' +
        '</div>' +
        '<div class="adv">' +
          '<span class="adv__label">Space</span>' +
          '<input class="range" type="range" min="0" max="100" step="1" value="' + space + '"' +
            ' data-role="space" aria-label="' + this._esc(sound.name) + ' reverb amount" style="--fill:' + space + '%">' +
          '<output class="adv__out" data-out="space">' + space + '%</output>' +
        '</div>' +
      '</div>' +
    '</li>';
  };

  SoundMixer.prototype._wire = function () {
    var self = this;
    Array.prototype.forEach.call(this.els.strips.querySelectorAll('.strip'), function (row) {
      var id = row.dataset.id;

      var vol = row.querySelector('[data-role="vol"]');
      vol.addEventListener('input', function () {
        vol.style.setProperty('--fill', vol.value + '%');
        row.querySelector('.strip__out').textContent = vol.value + '%';
        self.setVolume(id, Number(vol.value) / 100);
      });

      var pan = row.querySelector('[data-role="pan"]');
      if (pan) {
        pan.addEventListener('input', function () {
          var value = Number(pan.value) / 100;
          var pos = Math.round((value + 1) * 50);
          pan.style.setProperty('--a', Math.min(50, pos) + '%');
          pan.style.setProperty('--b', Math.max(50, pos) + '%');
          row.querySelector('[data-out="pan"]').textContent = self._panLabel(value);
          self.setPan(id, value);
        });
      }

      var tone = row.querySelector('[data-role="tone"]');
      tone.addEventListener('input', function () {
        tone.style.setProperty('--fill', tone.value + '%');
        row.querySelector('[data-out="tone"]').textContent = tone.value + '%';
        self.setTone(id, Number(tone.value) / 100);
      });

      var space = row.querySelector('[data-role="space"]');
      space.addEventListener('input', function () {
        space.style.setProperty('--fill', space.value + '%');
        row.querySelector('[data-out="space"]').textContent = space.value + '%';
        self.setSpace(id, Number(space.value) / 100);
      });

      var more = row.querySelector('[data-role="more"]');
      more.addEventListener('click', function () {
        var open = more.getAttribute('aria-expanded') !== 'true';
        more.setAttribute('aria-expanded', String(open));
        self.expanded[id] = open;
        row.querySelector('[data-role="adv"]').hidden = !open;
      });

      row.querySelector('[data-role="mute"]').addEventListener('click', function () {
        self.toggleMute(id);
      });

      row.querySelector('[data-role="remove"]').addEventListener('click', function () {
        self.remove(id);
      });
    });
  };

  /* Update a row in place so a slider being dragged keeps its node. */
  SoundMixer.prototype._sync = function () {
    var self = this;
    Array.prototype.forEach.call(this.els.strips.children, function (row) {
      var track = self._track(row.dataset.id);
      if (!track) return;

      var status = self._statusFor(track.id);
      var state = row.querySelector('.strip__state');
      if (state) {
        state.dataset.state = status.state;
        state.innerHTML = '<i></i>' + status.note;
      }
      row.dataset.muted = String(track.muted);
      var mute = row.querySelector('[data-role="mute"]');
      if (mute) mute.setAttribute('aria-pressed', String(track.muted));

      var active = document.activeElement;
      var vol = row.querySelector('[data-role="vol"]');
      if (vol && vol !== active) {
        vol.value = String(Math.round(track.volume * 100));
        vol.style.setProperty('--fill', vol.value + '%');
      }
      var pan = row.querySelector('[data-role="pan"]');
      if (pan && pan !== active) {
        var pos = Math.round((track.pan + 1) * 50);
        pan.style.setProperty('--a', Math.min(50, pos) + '%');
        pan.style.setProperty('--b', Math.max(50, pos) + '%');
        row.querySelector('[data-out="pan"]').textContent = self._panLabel(track.pan);
      }
      var tone = row.querySelector('[data-role="tone"]');
      if (tone && tone !== active) {
        tone.value = String(Math.round(track.tone * 100));
        tone.style.setProperty('--fill', tone.value + '%');
        row.querySelector('[data-out="tone"]').textContent = tone.value + '%';
      }
      var space = row.querySelector('[data-role="space"]');
      if (space && space !== active) {
        space.value = String(Math.round(track.space * 100));
        space.style.setProperty('--fill', space.value + '%');
        row.querySelector('[data-out="space"]').textContent = space.value + '%';
      }
    });
  };

  SoundMixer.prototype._renderAttribution = function (tracks) {
    var seen = Object.create(null);
    var parts = [];
    tracks.forEach(function (t) {
      var s = CONFIG.get(t.id);
      if (!s || seen[s.id]) return;
      seen[s.id] = true;
      if (s.generated) {
        parts.push(s.name + ' — generated in the browser');
        return;
      }
      parts.push(s.name + ' — ' + s.license + (s.download ? '' : ' (streaming only)'));
    });

    if (!parts.length) {
      this.els.note.innerHTML = 'Every recording is streamed from Wikimedia Commons under its own licence. ' +
        'Sounds marked as streaming only cannot be downloaded because their licence does not permit redistribution. ' +
        'Sounds marked generated are made by the browser and have no licence.';
      return;
    }

    this.els.note.innerHTML = 'Licences for this mix: ' + this._esc(parts.join(' · ')) +
      '. Recordings stream from Wikimedia Commons; nothing is bundled with this page.';
  };

  SoundMixer.prototype._esc = function (str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  global.SoundMixer = SoundMixer;
})(window);
