/*
 * Soundscape — localStorage layer
 * ==============================
 * Two keys, both versioned so a schema change can be detected and migrated
 * rather than crashing on stale data.
 */

(function (global) {
  'use strict';

  var KEY_MIXES = 'soundscape.mixes.v1';
  var KEY_FAVS = 'soundscape.favourites.v1';
  var KEY_PREFS = 'soundscape.prefs.v1';

  function read(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (err) {
      // Corrupt or blocked storage: degrade to an empty state, never throw.
      return fallback;
    }
  }

  function write(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  var Store = {
    /* ── saved mixes ─────────────────────────────────────────── */

    mixes: function () {
      var list = read(KEY_MIXES, []);
      if (!Array.isArray(list)) return [];
      // Drop entries written by an older or broken schema.
      return list.filter(function (m) {
        return m && typeof m.id === 'string' && typeof m.name === 'string' && Array.isArray(m.sounds);
      });
    },

    saveMix: function (mix) {
      var list = this.mixes();
      var now = new Date().toISOString();
      var entry = {
        id: mix.id || 'mix-' + now + '-' + Math.random().toString(36).slice(2, 7),
        name: String(mix.name || 'Untitled mix').slice(0, 60),
        environment: mix.environment,
        master: typeof mix.master === 'number' ? mix.master : 0.78,
        sounds: mix.sounds,
        updatedAt: now
      };
      var idx = -1;
      for (var i = 0; i < list.length; i++) if (list[i].id === entry.id) idx = i;
      if (idx >= 0) list[idx] = entry; else list.unshift(entry);
      write(KEY_MIXES, list);
      return entry;
    },

    deleteMix: function (id) {
      write(KEY_MIXES, this.mixes().filter(function (m) { return m.id !== id; }));
    },

    renameMix: function (id, name) {
      var list = this.mixes();
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          list[i].name = String(name).slice(0, 60) || 'Untitled mix';
          list[i].updatedAt = new Date().toISOString();
          break;
        }
      }
      write(KEY_MIXES, list);
      return list;
    },

    /* ── favourite environments ──────────────────────────────── */

    favourites: function () {
      var list = read(KEY_FAVS, []);
      return Array.isArray(list) ? list.filter(function (x) { return typeof x === 'string'; }) : [];
    },

    isFavourite: function (envId) {
      return this.favourites().indexOf(envId) !== -1;
    },

    toggleFavourite: function (envId) {
      var list = this.favourites();
      var at = list.indexOf(envId);
      if (at === -1) list.push(envId); else list.splice(at, 1);
      write(KEY_FAVS, list);
      return at === -1;
    },

    /* ── preferences ─────────────────────────────────────────── */

    prefs: function () {
      var p = read(KEY_PREFS, {});
      return p && typeof p === 'object' ? p : {};
    },

    setPref: function (key, value) {
      var p = this.prefs();
      p[key] = value;
      write(KEY_PREFS, p);
      return p;
    },

    clearAll: function () {
      [KEY_MIXES, KEY_FAVS].forEach(function (k) {
        try { global.localStorage.removeItem(k); } catch (e) {}
      });
    }
  };

  global.Store = Store;
})(window);