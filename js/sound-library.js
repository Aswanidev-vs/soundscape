/*
 * Soundscape — sound library
 * =========================
 * The right-hand drawer: search, category filter, per-sound preview and
 * add/remove against the active mix.
 *
 * Preview is deliberately separate from the mix. It plays one channel at a
 * time through the engine so the same volume rules and error reporting apply.
 */

(function (global) {
  'use strict';

  var CONFIG = global.SOUNDCONFIG;
  var Icons = global.Icons;

  function SoundLibrary(opts) {
    this.els = opts.els;
    this.engine = opts.engine;
    this.onAdd = opts.onAdd;          // (soundId) -> void
    this.onRemove = opts.onRemove;    // (soundId) -> void
    this.mixer = opts.mixer;          // for isAdded()
    this.open = false;
    this.query = '';
    this.category = 'all';
    this.previewing = null;           // sound id currently previewing
    this._lastFocus = null;
    this._buildCategories();
    this._bind();
    this.render();
  }

  SoundLibrary.prototype._buildCategories = function () {
    var self = this;
    var host = this.els.cats;
    host.innerHTML = '';
    CONFIG.categories.forEach(function (cat) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-btn';
      b.textContent = cat.name;
      b.dataset.cat = cat.id;
      b.setAttribute('aria-pressed', String(cat.id === self.category));
      b.addEventListener('click', function () {
        self.category = cat.id;
        Array.prototype.forEach.call(host.children, function (c) {
          c.setAttribute('aria-pressed', String(c.dataset.cat === self.category));
        });
        self.render();
      });
      host.appendChild(b);
    });
  };

  SoundLibrary.prototype._bind = function () {
    var self = this;
    this.els.search.addEventListener('input', function () {
      self.query = self.els.search.value.trim().toLowerCase();
      self.render();
    });
    this.els.search.addEventListener('search', function () {
      self.query = self.els.search.value.trim().toLowerCase();
      self.render();
    });
  };

  SoundLibrary.prototype.isAdded = function (id) {
    return this.mixer ? this.mixer.has(id) : false;
  };

  SoundLibrary.prototype.matches = function (sound) {
    if (this.category !== 'all' && sound.category !== this.category) return false;
    if (!this.query) return true;
    var haystack = [sound.name, sound.blurb, sound.category, sound.author]
      .join(' ').toLowerCase();
    return haystack.indexOf(this.query) !== -1;
  };

  SoundLibrary.prototype.render = function () {
    var self = this;
    var host = this.els.body;
    var all = CONFIG.list().filter(function (s) { return self.matches(s); });

    this.els.count.textContent = all.length === 0
      ? 'No sounds match that search.'
      : all.length + (all.length === 1 ? ' sound' : ' sounds');

    if (!all.length) {
      host.innerHTML = '<div class="lib-empty"><p>Nothing matches “' +
        this._esc(this.query || this.category) + '”. Try a broader word such as rain or water.</p></div>';
      this._updateFoot();
      return;
    }

    var groups = [];
    var byCat = Object.create(null);
    all.forEach(function (s) {
      (byCat[s.category] || (byCat[s.category] = [])).push(s);
    });
    CONFIG.categories.forEach(function (c) {
      if (c.id !== 'all' && byCat[c.id]) groups.push({ name: c.name, sounds: byCat[c.id] });
    });

    host.innerHTML = groups.map(function (g) {
      return '<section class="lib-group">' +
        '<div class="lib-group__head"><h3 class="lib-group__name">' + g.name + '</h3><span class="lib-group__rule"></span></div>' +
        g.sounds.map(self._soundRow.bind(self)).join('') +
        '</section>';
    }).join('');

    Array.prototype.forEach.call(host.querySelectorAll('[data-action]'), function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.dataset.sound;
        var action = btn.dataset.action;
        if (action === 'toggle') {
          if (self.isAdded(id)) self.onRemove(id); else self.onAdd(id);
        } else if (action === 'preview') {
          self._togglePreview(id);
        }
        self.render();
      });
    });

    this._updateFoot();
  };

  SoundLibrary.prototype._soundRow = function (sound) {
    var added = this.isAdded(sound.id);
    var previewing = this.previewing === sound.id;
    var state = previewing ? (this.previewState || 'loading') : '';
    var disabled = !sound.url && !sound.synth;
    var meta = sound.generated
      ? 'Generated in the browser'
      : (sound.license || '') +
        (sound.author ? ' · ' + sound.author : '') +
        (disabled ? ' · not configured' : '');

    return '<div class="sound" data-added="' + added + '">' +
      '<span class="sound__icon">' + Icons.get(sound.icon) + '</span>' +
      '<div class="sound__body">' +
        '<div class="sound__name">' + this._esc(sound.name) + '</div>' +
        '<div class="sound__blurb">' + this._esc(sound.blurb) + '</div>' +
        '<span class="sound__lic">' + this._esc(meta) + '</span>' +
      '</div>' +
      '<div class="sound__tools">' +
        '<button class="pill-btn pill-btn--preview" type="button" data-action="preview" data-sound="' + sound.id + '"' +
          (disabled ? ' disabled' : '') +
          ' data-state="' + state + '" aria-label="Preview ' + this._esc(sound.name) + '">' +
          (previewing ? Icons.get('pause') : Icons.get('play')) +
          '<span>' + this._previewLabel(previewing, state, sound.generated) + '</span>' +
        '</button>' +
        '<button class="pill-btn" type="button" data-action="toggle" data-sound="' + sound.id + '"' +
          ' aria-pressed="' + added + '">' +
          (added ? Icons.get('check') : Icons.get('plus')) +
          '<span>' + (added ? 'Added' : 'Add') + '</span>' +
        '</button>' +
      '</div>' +
    '</div>';
  };

  SoundLibrary.prototype._previewLabel = function (previewing, state, generated) {
    if (!previewing) return 'Preview';
    if (state === 'loading') return 'Loading';
    if (state === 'error') return 'Retry';
    if (state === 'synth') return generated ? 'Stop' : 'Placeholder';
    return 'Stop';
  };

  SoundLibrary.prototype._esc = function (str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  SoundLibrary.prototype._updateFoot = function () {
    var n = this.mixer ? this.mixer.count() : 0;
    this.els.mixCount.textContent = n + (n === 1 ? ' sound in the mix' : ' sounds in the mix');
  };

  /* ── preview ─────────────────────────────────────────────────── */

  SoundLibrary.prototype._togglePreview = function (id) {
    var self = this;
    var sound = CONFIG.get(id);
    if (!sound) return;

    if (this.previewing === id) {
      this._stopPreview();
      return;
    }
    this._stopPreview();

    var tmpId = 'preview-' + id;
    // Remove any stale preview channel from the engine.
    if (this.engine.has(tmpId)) this.engine.removeChannel(tmpId);

    this.previewing = id;
    this.previewState = 'loading';

    this.engine.resume().catch(function () {});

    var pseudo = Object.assign({}, sound, { id: tmpId });
    this.engine.addChannel(pseudo, 0.6).then(function (ch) {
      if (!ch || self.previewing !== id) return;
      if (ch.status === 'error') {
        self.previewState = 'error';
        self.onError && self.onError(sound, ch.error);
      } else {
        self.previewState = ch.status === 'synth' ? 'synth' : 'ready';
      }
      self.render();
    });
  };

  SoundLibrary.prototype._stopPreview = function () {
    if (!this.previewing) return;
    var id = 'preview-' + this.previewing;
    if (this.engine.has(id)) this.engine.removeChannel(id);
    this.previewing = null;
    this.previewState = null;
    this.render();
  };

  /* ── drawer ──────────────────────────────────────────────────── */

  SoundLibrary.prototype.show = function () {
    this._lastFocus = document.activeElement;
    this.open = true;
    this.els.drawer.dataset.open = 'true';
    this.els.drawer.setAttribute('aria-hidden', 'false');
    this.els.scrim.hidden = false;
    // Force a frame so the transition runs.
    requestAnimationFrame(function () { this.els.scrim.dataset.open = 'true'; }.bind(this));
    document.body.dataset.locked = 'true';
    var first = this.els.drawer.querySelector('input, button');
    if (first) setTimeout(function () { first.focus(); }, 60);
  };

  SoundLibrary.prototype.hide = function () {
    if (!this.open) return;
    this.open = false;
    this._stopPreview();
    this.els.drawer.dataset.open = 'false';
    this.els.drawer.setAttribute('aria-hidden', 'true');
    this.els.scrim.dataset.open = 'false';
    var self = this;
    setTimeout(function () {
      if (!self.open) self.els.scrim.hidden = true;
    }, 340);
    document.body.dataset.locked = 'false';
    if (this._lastFocus && this._lastFocus.focus) this._lastFocus.focus();
  };

  SoundLibrary.prototype.refresh = function () { this.render(); };

  global.SoundLibrary = SoundLibrary;
})(window);