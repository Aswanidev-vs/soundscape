/*
 * Soundscape — sleep timer
 * =======================
 * Counts down, shows the remaining time, and fades the master out over the
 * last 30 seconds before stopping playback. Cancel is always available.
 *
 * Uses a single interval plus an absolute end timestamp, so a backgrounded
 * tab does not drift.
 */

(function (global) {
  'use strict';

  var OPTIONS = [15, 30, 45, 60, 90];

  function SleepTimer(opts) {
    this.els = opts.els;
    this.onExpire = opts.onExpire || function () {};   // called after fade
    this.onTick = opts.onTick || function () {};       // (msLeft, running)
    this.onFade = opts.onFade || function () {};       // (seconds)
    this.duration = 0;
    this.endsAt = 0;
    this.fadeSeconds = typeof opts.fadeSeconds === 'number' ? opts.fadeSeconds : 30;
    this._interval = null;
    this._fading = false;
    this._buildChoices();
  }

  SleepTimer.prototype.setFade = function (seconds) {
    this.fadeSeconds = Math.max(0, Math.min(120, Number(seconds) || 0));
  };

  SleepTimer.prototype._buildChoices = function () {
    var self = this;
    var host = this.els.choices;
    host.innerHTML = '';
    OPTIONS.forEach(function (min) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'timer-btn';
      b.textContent = min + ' min';
      b.dataset.minutes = String(min);
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { self.start(min); });
      host.appendChild(b);
    });
  };

  SleepTimer.prototype.start = function (minutes) {
    var ms = minutes * 60 * 1000;
    if (!(ms > 0)) return;
    this.duration = ms;
    this.endsAt = Date.now() + ms;
    this._fading = false;

    var self = this;
    if (this._interval) clearInterval(this._interval);
    this._updateButtons(minutes);
    this.els.active.hidden = false;
    this._tick();

    this._interval = setInterval(function () { self._tick(); }, 500);
  };

  SleepTimer.prototype._tick = function () {
    var left = this.endsAt - Date.now();
    if (left <= 0) { this._expire(); return; }

    this.els.clock.textContent = this._format(left);
    this.onTick(left, true);

    // Begin the fade one window before the end.
    if (!this._fading && left <= this.fadeSeconds * 1000 && left > 0) {
      this._fading = true;
      this.onFade(this.fadeSeconds);
    }
  };

  SleepTimer.prototype._expire = function () {
    this._clear();
    this.els.clock.textContent = '0:00';
    this.onExpire();
  };

  SleepTimer.prototype._clear = function () {
    if (this._interval) { clearInterval(this._interval); this._interval = null; }
    this.endsAt = 0;
  };

  SleepTimer.prototype.cancel = function () {
    this._clear();
    this._fading = false;
    this.duration = 0;
    this.els.active.hidden = true;
    this.els.clock.textContent = '';
    this._updateButtons(0);
    this.onTick(0, false);
  };

  SleepTimer.prototype.isRunning = function () { return !!this.endsAt; };

  SleepTimer.prototype.remaining = function () {
    return this.endsAt ? Math.max(0, this.endsAt - Date.now()) : 0;
  };

  SleepTimer.prototype._updateButtons = function (activeMinutes) {
    var self = this;
    Array.prototype.forEach.call(this.els.choices.children, function (b) {
      var on = Number(b.dataset.minutes) === activeMinutes;
      b.setAttribute('aria-pressed', String(on));
    });
  };

  SleepTimer.prototype._format = function (ms) {
    var total = Math.ceil(ms / 1000);
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  };

  global.SleepTimer = SleepTimer;
})(window);