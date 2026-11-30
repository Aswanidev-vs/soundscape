/*
 * Soundscape — application controller
 * ==================================
 * Wires the engine, mixer, library, gallery, timer, favourites, saved mixes,
 * popovers and toasts together. Everything the user clicks routes through
 * here, so there is one place where state changes.
 */

(function (global) {
  'use strict';

  var CONFIG = global.SOUNDCONFIG;
  var Env = global.Environments;
  var Store = global.Store;
  var Icons = global.Icons;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var els = {
    sceneSlides: $('sceneSlides'),
    heroInner: $('heroInner'),
    envPlace: $('envPlace'),
    envName: $('envName'),
    envDesc: $('envDesc'),
    envState: $('envState'),
    envStateText: $('envStateText'),
    envMixCount: $('envMixCount'),
    favBtn: $('favBtn'),
    playBtn: $('playBtn'),
    prevEnv: $('prevEnv'),
    nextEnv: $('nextEnv'),
    galleryTrack: $('galleryTrack'),
    galPrev: $('galPrev'),
    galNext: $('galNext'),
    mixerSub: $('mixerSub'),
    strips: $('strips'),
    mixerEmpty: $('mixerEmpty'),
    mixerStatus: $('mixerStatus'),
    attributionNote: $('attributionNote'),
    masterVol: $('masterVol'),
    masterOut: $('masterOut'),
    clearMix: $('clearMixBtn'),
    saveMix: $('saveMixBtn'),
    addSounds: $('addSoundsBtn'),
    mixList: $('mixList'),
    mixEmpty: $('mixEmpty'),
    mixCount: $('mixCount'),
    favList: $('favList'),
    favEmpty: $('favEmpty'),
    favCount: $('favCount'),
    library: $('library'),
    drawerScrim: $('drawerScrim'),
    closeLibrary: $('closeLibrary'),
    drawerDone: $('drawerDone'),
    libSearch: $('libSearch'),
    libCats: $('libCats'),
    libBody: $('libBody'),
    libCount: $('libCount'),
    libMixCount: $('libMixCount'),
    timerBtn: $('timerBtn'),
    timerBadge: $('timerBadge'),
    timerPop: $('timerPop'),
    timerChoices: $('timerChoices'),
    timerActive: $('timerActive'),
    timerClock: $('timerClock'),
    timerCancel: $('timerCancel'),
    settingsBtn: $('settingsBtn'),
    settingsPop: $('settingsPop'),
    recToggle: $('recToggle'),
    recDownload: $('recDownload'),
    recRow: $('recRow'),
    recNote: $('recNote'),
    motionToggle: $('motionToggle'),
    engStat: $('engStat'),
    toasts: $('toasts'),
    studioBtn: $('studioBtn'),
    studio: $('studio'),
    studioScrim: $('studioScrim'),
    closeStudio: $('closeStudio'),
    resetStudio: $('resetStudio'),
    randomiseBtn: $('randomiseBtn'),
    masterBass: $('masterBass'),
    masterBassOut: $('masterBassOut'),
    masterTreble: $('masterTreble'),
    masterTrebleOut: $('masterTrebleOut'),
    masterSpace: $('masterSpace'),
    masterSpaceOut: $('masterSpaceOut'),
    masterWidth: $('masterWidth'),
    masterWidthOut: $('masterWidthOut'),
    crossfadeLen: $('crossfadeLen'),
    crossfadeLenOut: $('crossfadeLenOut'),
    timerFade: $('timerFade'),
    timerFadeNote: $('timerFadeNote'),
    timerCustom: $('timerCustom'),
    timerCustomGo: $('timerCustomGo'),
    nav: document.querySelector('.nav'),
    stage: $('stage')
  };

  var engine = new global.SoundEngine();
  var mixer, library, timer;
  var currentEnvId = null;
  var isPlaying = false;
  var recordingBlob = null;

  /* ── toasts ──────────────────────────────────────────────────── */

  function toast(message, kind) {
    var el = document.createElement('div');
    el.className = 'toast';
    el.dataset.kind = kind || 'info';
    el.textContent = message;
    els.toasts.appendChild(el);
    setTimeout(function () {
      el.dataset.leaving = 'true';
      setTimeout(function () { el.remove(); }, 260);
    }, 3200);
  }

  /* ── scenes ──────────────────────────────────────────────────── */

  function buildScene() {
    els.sceneSlides.innerHTML = '';
    Env.list.forEach(function (env, i) {
      var slide = document.createElement('div');
      slide.className = 'scene__slide';
      slide.dataset.env = env.id;
      if (i === 0) slide.dataset.state = 'active';
      // Load the neighbour eagerly so the crossfade has pixels ready.
      slide.style.backgroundImage = 'url("' + Env.heroImage(env, 2000) + '")';
      els.sceneSlides.appendChild(slide);
    });
  }

  function setScene(envId) {
    Array.prototype.forEach.call(els.sceneSlides.children, function (s) {
      s.dataset.state = s.dataset.env === envId ? 'active' : 'idle';
    });
  }

  /* ── hero ────────────────────────────────────────────────────── */

  function renderHero(env) {
    els.heroInner.dataset.swapping = 'true';
    setTimeout(function () {
      els.envPlace.textContent = env.place + ' · ' + env.mood;
      els.envName.textContent = env.name;
      els.envDesc.textContent = env.desc;
      els.heroInner.dataset.swapping = 'false';
    }, 220);

    setScene(env.id);
    els.favBtn.setAttribute('aria-pressed', String(Store.isFavourite(env.id)));
    document.title = env.name + ' — Soundscape';
    renderGallerySelection();
  }

  function renderPlayState() {
    els.playBtn.parentElement.dataset.playing = String(isPlaying);
    els.playBtn.setAttribute('aria-label', isPlaying ? 'Pause ambience' : 'Play ambience');
    var anyError = false;
    var anyLoading = false;
    mixer.tracks.forEach(function (t) {
      var st = mixer._statusFor(t.id);
      if (st.state === 'error') anyError = true;
      if (st.state === 'loading') anyLoading = true;
    });

    if (isPlaying && anyError) {
      els.envState.dataset.state = 'error';
      els.envStateText.textContent = 'Some sounds failed';
    } else if (isPlaying && anyLoading) {
      els.envState.dataset.state = 'loading';
      els.envStateText.textContent = 'Starting';
    } else if (isPlaying) {
      els.envState.dataset.state = 'playing';
      els.envStateText.textContent = 'Playing';
    } else {
      els.envState.dataset.state = 'paused';
      els.envStateText.textContent = mixer.count() ? 'Paused' : 'Silent';
    }
    updateMixCount();
    updateEngineLabel();
  }

  function updateMixCount() {
    var n = mixer.count();
    els.envMixCount.textContent = n + (n === 1 ? ' sound' : ' sounds');
  }

  function updateEngineLabel() {
    els.engStat.textContent = engine.stateLabel();
  }

  /* ── gallery ─────────────────────────────────────────────────── */

  function renderGallery() {
    els.galleryTrack.innerHTML = '';
    Env.list.forEach(function (env) {
      var card = document.createElement('div');
      card.className = 'env-card';
      card.dataset.env = env.id;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-current', 'false');

      var fav = Store.isFavourite(env.id);

      card.innerHTML =
        '<div class="env-card__frame" data-loaded="false">' +
          '<img class="env-card__img" alt="' + esc(env.name) + ' landscape" loading="lazy" decoding="async">' +
          '<span class="env-card__veil"></span>' +
          '<span class="env-card__cue"><i></i>Now open</span>' +
        '</div>' +
        '<button class="env-card__fav" type="button" aria-pressed="' + fav + '" aria-label="Favourite ' + esc(env.name) + '">' +
          Icons.get('heart') +
        '</button>' +
        '<div class="env-card__body">' +
          '<h3 class="env-card__name">' + esc(env.name) + '</h3>' +
          '<p class="env-card__desc">' + esc(env.desc) + '</p>' +
        '</div>';

      var img = card.querySelector('img');
      var frame = card.querySelector('.env-card__frame');
      img.addEventListener('load', function () { frame.dataset.loaded = 'true'; });
      img.addEventListener('error', function () {
        // Keep the card usable; the frame's ink background stands in.
        frame.dataset.loaded = 'true';
        img.style.display = 'none';
      });
      img.src = Env.thumbImage(env, 720);

      function select() { selectEnvironment(env.id, true); }

      card.addEventListener('click', function (e) {
        if (e.target.closest('.env-card__fav')) return;
        select();
      });
      card.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(); }
      });

      card.querySelector('.env-card__fav').addEventListener('click', function (e) {
        e.stopPropagation();
        var nowFav = Store.toggleFavourite(env.id);
        this.setAttribute('aria-pressed', String(nowFav));
        toast(nowFav ? env.name + ' added to favourites' : env.name + ' removed from favourites');
        els.favBtn.setAttribute('aria-pressed', String(Store.isFavourite(currentEnvId)));
        renderFavourites();
      });

      els.galleryTrack.appendChild(card);
    });
    renderGallerySelection();
  }

  function renderGallerySelection() {
    Array.prototype.forEach.call(els.galleryTrack.children, function (card) {
      card.setAttribute('aria-current', String(card.dataset.env === currentEnvId));
    });
    var active = els.galleryTrack.querySelector('[aria-current="true"]');
    if (active && active.scrollIntoView) {
      var box = els.galleryTrack.getBoundingClientRect();
      var ab = active.getBoundingClientRect();
      if (ab.left < box.left || ab.right > box.right) {
        active.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    }
  }

  /* ── environment switching ───────────────────────────────────── */

  function selectEnvironment(envId, applyMix) {
    var env = Env.get(envId);
    if (!env) return;
    currentEnvId = env.id;
    renderHero(env);
    els.mixerSub.textContent = env.name;
    Store.setPref('lastEnvironment', env.id);

    var apply = applyMix ? mixer.loadEnvironment(env, crossfadeSeconds) : Promise.resolve();
    return Promise.resolve(apply).then(function () {
      mixer.currentEnv = env.id;
      renderPlayState();
      library.refresh();
    });
  }

  function stepEnvironment(delta) {
    var i = Env.indexOf(currentEnvId);
    if (i === -1) i = 0;
    var next = (i + delta + Env.list.length) % Env.list.length;
    selectEnvironment(Env.list[next].id, true);
  }

  /* ── playback ────────────────────────────────────────────────── */

  function togglePlayback() {
    if (isPlaying) {
      isPlaying = false;
      engine.pause();
      renderPlayState();
      return;
    }
    if (!mixer.count()) {
      toast('Add a sound from the library first', 'error');
      library.show();
      return;
    }

    els.playBtn.parentElement.dataset.busy = 'true';
    engine.play().then(function () {
      isPlaying = true;
      els.playBtn.parentElement.dataset.busy = 'false';
      renderPlayState();
      // Refresh statuses once buffers settle.
      setTimeout(renderPlayState, 700);
    }).catch(function () {
      els.playBtn.parentElement.dataset.busy = 'false';
      isPlaying = false;
      renderPlayState();
      toast('Playback could not start. Check that the browser allows audio on this page.', 'error');
    });
  }

  /* ── saved mixes & favourites panels ─────────────────────────── */

  function renderMixes() {
    var mixes = Store.mixes();
    els.mixCount.textContent = String(mixes.length);
    els.mixEmpty.hidden = mixes.length > 0;
    els.mixList.innerHTML = '';

    mixes.forEach(function (mix) {
      var env = Env.get(mix.environment);
      var li = document.createElement('li');
      li.className = 'card';
      li.dataset.id = mix.id;
      li.innerHTML =
        '<img class="card__thumb" alt="" loading="lazy">' +
        '<div class="card__main">' +
          '<div class="card__title"></div>' +
          '<div class="card__meta"></div>' +
        '</div>' +
        '<div class="card__tools">' +
          '<button class="icon-btn" type="button" data-act="load" title="Load mix" aria-label="Load mix">' + Icons.get('play') + '</button>' +
          '<button class="icon-btn" type="button" data-act="rename" title="Rename" aria-label="Rename mix">' + Icons.get('pencil') + '</button>' +
          '<button class="icon-btn icon-btn--danger" type="button" data-act="delete" title="Delete" aria-label="Delete mix">' + Icons.get('trash') + '</button>' +
        '</div>';

      li.querySelector('.card__title').textContent = mix.name;
      var names = (mix.sounds || []).map(function (s) {
        var c = CONFIG.get(s.id);
        return c ? c.name : null;
      }).filter(Boolean);
      li.querySelector('.card__meta').textContent =
        (env ? env.name : 'Unknown place') + ' · ' + names.length + (names.length === 1 ? ' sound' : ' sounds') +
        (names.length ? ': ' + names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '') : '');

      var thumb = li.querySelector('.card__thumb');
      thumb.addEventListener('error', function () { thumb.style.visibility = 'hidden'; });
      if (env) thumb.src = Env.thumbImage(env, 160);
      else thumb.removeAttribute('src');

      li.querySelector('[data-act="load"]').addEventListener('click', function () { loadMix(mix); });
      li.querySelector('[data-act="rename"]').addEventListener('click', function () { renameMix(mix); });
      li.querySelector('[data-act="delete"]').addEventListener('click', function () { deleteMix(mix); });

      els.mixList.appendChild(li);
    });
  }

  function renderFavourites() {
    var ids = Store.favourites();
    els.favCount.textContent = String(ids.length);
    els.favEmpty.hidden = ids.length > 0;
    els.favList.innerHTML = '';

    ids.forEach(function (id) {
      var env = Env.get(id);
      if (!env) return;
      var li = document.createElement('li');
      li.className = 'card';
      li.innerHTML =
        '<img class="card__thumb" alt="" loading="lazy">' +
        '<div class="card__main">' +
          '<div class="card__title">' + esc(env.name) + '</div>' +
          '<div class="card__meta">' + esc(env.place) + ' · ' + esc(env.mood) + '</div>' +
        '</div>' +
        '<div class="card__tools">' +
          '<button class="icon-btn" type="button" data-act="open" title="Open" aria-label="Open ' + esc(env.name) + '">' + Icons.get('play') + '</button>' +
          '<button class="icon-btn icon-btn--danger" type="button" data-act="unfav" title="Remove" aria-label="Remove ' + esc(env.name) + ' from favourites">' + Icons.get('heart') + '</button>' +
        '</div>';

      var thumb = li.querySelector('.card__thumb');
      thumb.addEventListener('error', function () { thumb.style.visibility = 'hidden'; });
      thumb.src = Env.thumbImage(env, 160);

      li.querySelector('[data-act="open"]').addEventListener('click', function () {
        selectEnvironment(env.id, true);
        els.stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      li.querySelector('[data-act="unfav"]').addEventListener('click', function () {
        Store.toggleFavourite(env.id);
        els.favBtn.setAttribute('aria-pressed', String(Store.isFavourite(currentEnvId)));
        renderFavourites();
        renderGallery();
      });

      els.favList.appendChild(li);
    });
  }

  function saveCurrentMix() {
    if (!mixer.count()) {
      toast('Add sounds before saving a mix', 'error');
      return;
    }
    var snap = mixer.snapshot();
    var env = Env.get(snap.environment);
    var name = (env ? env.name : 'Untitled') + ' mix';
    Store.saveMix({
      name: name,
      environment: snap.environment,
      master: snap.master,
      masterFx: snap.masterFx,
      sounds: snap.sounds
    });
    toast('Saved “' + name + '” in this browser');
    renderMixes();
  }

  function renameMix(mix) {
    var next = global.prompt('Name this mix', mix.name);
    if (next == null) return;
    Store.renameMix(mix.id, next);
    renderMixes();
  }

  function deleteMix(mix) {
    if (!global.confirm('Delete “' + mix.name + '”? This cannot be undone.')) return;
    Store.deleteMix(mix.id);
    renderMixes();
    toast('Deleted “' + mix.name + '”');
  }

  function loadMix(mix) {
    var env = Env.get(mix.environment);
    if (env) {
      currentEnvId = env.id;
      renderHero(env);
      setScene(env.id);
      els.mixerSub.textContent = env.name;
    }
    mixer.loadMix(mix);
    engine.setMasterVolume(typeof mix.master === 'number' ? mix.master : CONFIG.masterDefault, true);
    if (mix.masterFx) applyMasterFx(mix.masterFx, true);
    els.masterVol.value = String(Math.round((mix.master || CONFIG.masterDefault) * 100));
    syncMasterFill();
    renderPlayState();
    if (isPlaying) {
      // Re-assert playback for the new channels.
      engine.play().then(function () { renderPlayState(); }).catch(function () {});
    }
    toast('Loaded “' + mix.name + '”');
  }

  /* ── master volume ───────────────────────────────────────────── */

  function syncMasterFill() {
    var v = Number(els.masterVol.value);
    els.masterVol.style.setProperty('--fill', v + '%');
    els.masterOut.textContent = v + '%';
  }

  /* ── popovers ────────────────────────────────────────────────── */

  function closePops(except) {
    [els.timerPop, els.settingsPop].forEach(function (p) {
      if (p === except) return;
      p.hidden = true;
    });
    [els.timerBtn, els.settingsBtn].forEach(function (b) {
      if (except === els.timerPop && b === els.timerBtn) return;
      if (except === els.settingsPop && b === els.settingsBtn) return;
      b.setAttribute('aria-expanded', 'false');
    });
  }

  function togglePop(pop, btn) {
    var willOpen = pop.hidden;
    closePops(willOpen ? pop : null);
    pop.hidden = !willOpen;
    btn.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      var focusable = pop.querySelector('button, input');
      if (focusable) setTimeout(function () { focusable.focus(); }, 40);
    }
  }

  /* ── studio: master bus and switching ────────────────────────── */

  var MASTER_DEFAULTS = { bass: 0, treble: 0, space: 1.2, width: 1 };
  var CROSSFADE_DEFAULT = 2;
  var crossfadeSeconds = CROSSFADE_DEFAULT;
  var studioOpen = false;

  function signed(n) {
    return (n > 0 ? '+' : '') + n;
  }

  function fillTo(percent) {
    return Math.max(0, Math.min(100, percent)) + '%';
  }

  /* Centre-origin sliders (bass, treble) draw from the midpoint outward. */
  function paintCentre(input, value, min, max) {
    var pos = ((value - min) / (max - min)) * 100;
    input.style.setProperty('--a', fillTo(Math.min(50, pos)));
    input.style.setProperty('--b', fillTo(Math.max(50, pos)));
  }

  function syncStudio() {
    var fx = engine.masterFx;

    els.masterBass.value = String(fx.bass);
    els.masterBassOut.textContent = signed(fx.bass) + ' dB';
    paintCentre(els.masterBass, fx.bass, -12, 12);

    els.masterTreble.value = String(fx.treble);
    els.masterTrebleOut.textContent = signed(fx.treble) + ' dB';
    paintCentre(els.masterTreble, fx.treble, -12, 12);

    els.masterSpace.value = String(Math.round(fx.space * 10));
    els.masterSpaceOut.textContent = fx.space.toFixed(1) + ' s';
    els.masterSpace.style.setProperty('--fill', fillTo(((fx.space * 10 - 4) / 28) * 100));

    els.masterWidth.value = String(Math.round(fx.width * 100));
    els.masterWidthOut.textContent = Math.round(fx.width * 100) + '%';
    els.masterWidth.style.setProperty('--fill', fillTo((fx.width / 2) * 100));

    els.crossfadeLen.value = String(Math.round(crossfadeSeconds * 10));
    els.crossfadeLenOut.textContent = crossfadeSeconds.toFixed(1) + ' s';
    els.crossfadeLen.style.setProperty('--fill', fillTo((crossfadeSeconds / 5) * 100));
  }

  function persistMasterFx() {
    Store.setPref('masterFx', {
      bass: engine.masterFx.bass,
      treble: engine.masterFx.treble,
      space: engine.masterFx.space,
      width: engine.masterFx.width
    });
  }

  /* Draws on saved prefs as well as live sliders, so a half-written record
     from an older session must not push NaN into the graph. */
  function applyMasterFx(fx, immediate) {
    if (!fx) return;
    var pick = function (key, fallback) {
      return typeof fx[key] === 'number' && isFinite(fx[key]) ? fx[key] : fallback;
    };
    engine.setMasterTone({ bass: pick('bass', MASTER_DEFAULTS.bass), treble: pick('treble', MASTER_DEFAULTS.treble) });
    engine.setMasterSpace(pick('space', MASTER_DEFAULTS.space));
    engine.setMasterWidth(pick('width', MASTER_DEFAULTS.width));
    if (immediate) syncStudio();
  }

  function openStudio() {
    if (studioOpen) return;
    studioOpen = true;
    syncStudio();
    els.studio.dataset.open = 'true';
    els.studio.setAttribute('aria-hidden', 'false');
    els.studioBtn.setAttribute('aria-expanded', 'true');
    els.studioScrim.hidden = false;
    requestAnimationFrame(function () { els.studioScrim.dataset.open = 'true'; });
    document.body.dataset.locked = 'true';
    var first = els.studio.querySelector('input, button');
    if (first) setTimeout(function () { first.focus(); }, 60);
  }

  function hideStudio() {
    if (!studioOpen) return;
    studioOpen = false;
    els.studio.dataset.open = 'false';
    els.studio.setAttribute('aria-hidden', 'true');
    els.studioBtn.setAttribute('aria-expanded', 'false');
    els.studioScrim.dataset.open = 'false';
    setTimeout(function () {
      if (!studioOpen) els.studioScrim.hidden = true;
    }, 340);
    document.body.dataset.locked = 'false';
    if (els.studioBtn.focus) els.studioBtn.focus();
  }

  /* ── randomise ───────────────────────────────────────────────── */

  var BEDS = ['weather', 'water', 'noise'];
  var SUPPORTS = ['nature', 'fire', 'interior'];
  var ACCENTS = ['tonal', 'atmosphere'];

  function pickOne(pool, taken) {
    var options = pool.filter(function (s) { return !taken[s.id]; });
    if (!options.length) return null;
    return options[Math.floor(Math.random() * options.length)];
  }

  function range(low, high) {
    return low + Math.random() * (high - low);
  }

  function randomiseMix() {
    var all = CONFIG.list();
    var byGroup = function (groups) {
      return all.filter(function (s) { return groups.indexOf(s.category) !== -1; });
    };

    var taken = Object.create(null);
    var picks = [];

    var bed = pickOne(byGroup(BEDS), taken) || pickOne(byGroup(SUPPORTS), taken);
    if (!bed) { toast('The library is empty', 'error'); return; }
    taken[bed.id] = true;
    picks.push({ sound: bed, volume: Math.round(range(0.6, 0.8) * 100) / 100 });

    var supports = byGroup(SUPPORTS);
    var supportCount = Math.random() < 0.5 ? 1 : 2;
    for (var i = 0; i < supportCount; i++) {
      var support = pickOne(supports, taken);
      if (!support) break;
      taken[support.id] = true;
      picks.push({ sound: support, volume: Math.round(range(0.2, 0.45) * 100) / 100 });
    }

    if (Math.random() < 0.6) {
      var accent = pickOne(byGroup(ACCENTS), taken);
      if (accent) {
        taken[accent.id] = true;
        picks.push({ sound: accent, volume: Math.round(range(0.12, 0.3) * 100) / 100 });
      }
    }

    // Spread the pans so the result is actually stereo rather than a stack.
    var pans = [-0.55, 0.55, -0.25, 0.25, 0];
    picks.forEach(function (pick, index) {
      pick.pan = pans[index % pans.length];
    });

    mixer.clear();
    mixer.currentEnv = null;
    els.mixerSub.textContent = 'Random mix';

    picks.forEach(function (pick) {
      mixer.add(pick.sound.id, pick.volume, { pan: pick.pan, tone: 0.8, space: 0.15 });
    });

    var names = picks.map(function (p) { return p.sound.name; }).join(', ');
    toast('Built a mix: ' + names);

    if (!isPlaying) togglePlayback();
    else engine.play().catch(function () {});
    renderPlayState();
  }

  /* ── recording ───────────────────────────────────────────────── */

  var recordSupported = !!(global.MediaRecorder && global.AudioContext);

  function startRecording() {
    if (!recordSupported) {
      els.recNote.hidden = false;
      els.recNote.textContent = 'This browser cannot record audio. Chrome, Edge and Firefox can.';
      return;
    }
    if (!isPlaying) {
      toast('Start playback before recording', 'error');
      return;
    }
    els.recNote.hidden = true;
    engine.recordMix(20).then(function (blob) {
      recordingBlob = blob;
      els.recDownload.disabled = false;
      els.recRow.hidden = false;
      toast('Captured the last 20 seconds. Save it below.');
    }).catch(function () {
      els.recNote.hidden = false;
      els.recNote.textContent = 'The recording could not be captured. Try a different browser.';
    });
  }

  function downloadRecording() {
    if (!recordingBlob) return;
    var url = URL.createObjectURL(recordingBlob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'soundscape-mix.webm';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ── prefs ───────────────────────────────────────────────────── */

  var motionQuery = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function applyMotionPref() {
    var pref = Store.prefs().motion;         // 'system' | 'reduced' | 'full'
    if (pref === 'reduced' || (pref !== 'full' && motionQuery && motionQuery.matches)) {
      document.documentElement.dataset.motion = 'reduced';
      els.motionToggle.setAttribute('aria-checked', 'true');
    } else {
      delete document.documentElement.dataset.motion;
      els.motionToggle.setAttribute('aria-checked', 'false');
    }
  }

  /* ── wiring ──────────────────────────────────────────────────── */

  function bind() {
    // Navigation.
    els.playBtn.addEventListener('click', togglePlayback);
    els.prevEnv.addEventListener('click', function () { stepEnvironment(-1); });
    els.nextEnv.addEventListener('click', function () { stepEnvironment(1); });
    els.favBtn.addEventListener('click', function () {
      var on = Store.toggleFavourite(currentEnvId);
      els.favBtn.setAttribute('aria-pressed', String(on));
      toast(on ? 'Added to favourites' : 'Removed from favourites');
      renderFavourites();
      renderGallery();
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-scroll]'), function (b) {
      b.addEventListener('click', function (e) {
        var id = b.dataset.scroll;
        var target = id === 'scene' ? els.stage : $(id);
        if (!target) return;
        e.preventDefault();
        var behavior = document.documentElement.dataset.motion === 'reduced' ? 'auto' : 'smooth';
        if (id === 'scene') global.scrollTo({ top: 0, behavior: behavior });
        else target.scrollIntoView({ behavior: behavior, block: 'start' });
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-open-library]'), function (b) {
      b.addEventListener('click', function () { library.show(); });
    });

    // Gallery paging.
    function page(dir) {
      var card = els.galleryTrack.children[0];
      var step = card ? card.getBoundingClientRect().width + 16 : 300;
      els.galleryTrack.scrollBy({ left: dir * step * 2, behavior: 'smooth' });
    }
    els.galPrev.addEventListener('click', function () { page(-1); });
    els.galNext.addEventListener('click', function () { page(1); });

    // Library drawer.
    els.closeLibrary.addEventListener('click', function () { library.hide(); });
    els.drawerDone.addEventListener('click', function () { library.hide(); });
    els.drawerScrim.addEventListener('click', function () { library.hide(); });

    // Mixer.
    els.masterVol.addEventListener('input', function () {
      var v = Number(els.masterVol.value) / 100;
      engine.setMasterVolume(v);
      syncMasterFill();
      Store.setPref('master', v);
    });
    els.clearMix.addEventListener('click', function () {
      if (!mixer.count()) return;
      mixer.clear();
      toast('Mix cleared');
    });
    els.saveMix.addEventListener('click', saveCurrentMix);
    els.addSounds.addEventListener('click', function () { library.show(); });
    els.randomiseBtn.addEventListener('click', randomiseMix);

    // Studio drawer.
    els.studioBtn.addEventListener('click', function () {
      if (studioOpen) hideStudio(); else openStudio();
    });
    els.closeStudio.addEventListener('click', hideStudio);
    els.studioScrim.addEventListener('click', hideStudio);

    els.masterBass.addEventListener('input', function () {
      var v = Number(els.masterBass.value);
      els.masterBassOut.textContent = signed(v) + ' dB';
      paintCentre(els.masterBass, v, -12, 12);
      engine.setMasterTone({ bass: v });
      persistMasterFx();
    });
    els.masterTreble.addEventListener('input', function () {
      var v = Number(els.masterTreble.value);
      els.masterTrebleOut.textContent = signed(v) + ' dB';
      paintCentre(els.masterTreble, v, -12, 12);
      engine.setMasterTone({ treble: v });
      persistMasterFx();
    });
    els.masterSpace.addEventListener('input', function () {
      var seconds = Number(els.masterSpace.value) / 10;
      els.masterSpaceOut.textContent = seconds.toFixed(1) + ' s';
      els.masterSpace.style.setProperty('--fill', fillTo(((seconds - 0.4) / 2.8) * 100));
      engine.setMasterSpace(seconds);
      persistMasterFx();
    });
    els.masterWidth.addEventListener('input', function () {
      var w = Number(els.masterWidth.value) / 100;
      els.masterWidthOut.textContent = Math.round(w * 100) + '%';
      els.masterWidth.style.setProperty('--fill', fillTo((w / 2) * 100));
      engine.setMasterWidth(w);
      persistMasterFx();
    });
    els.crossfadeLen.addEventListener('input', function () {
      crossfadeSeconds = Number(els.crossfadeLen.value) / 10;
      els.crossfadeLenOut.textContent = crossfadeSeconds.toFixed(1) + ' s';
      els.crossfadeLen.style.setProperty('--fill', fillTo((crossfadeSeconds / 5) * 100));
      Store.setPref('crossfade', crossfadeSeconds);
    });
    els.resetStudio.addEventListener('click', function () {
      applyMasterFx(MASTER_DEFAULTS, true);
      persistMasterFx();
      crossfadeSeconds = CROSSFADE_DEFAULT;
      Store.setPref('crossfade', crossfadeSeconds);
      syncStudio();
      toast('Studio reset');
    });

    // Timer.
    els.timerBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      togglePop(els.timerPop, els.timerBtn);
    });
    els.timerCancel.addEventListener('click', function () {
      timer.cancel();
      engine.cancelFade();
      els.timerBadge.hidden = true;
      toast('Sleep timer cancelled');
    });
    els.timerFade.addEventListener('change', function () {
      var seconds = Number(els.timerFade.value);
      timer.setFade(seconds);
      Store.setPref('timerFade', seconds);
      els.timerFadeNote.textContent = 'Audio fades out over the last ' + seconds + ' seconds.';
    });
    els.timerCustomGo.addEventListener('click', function () {
      var minutes = Number(els.timerCustom.value);
      if (!minutes || minutes < 1) { els.timerCustom.focus(); return; }
      minutes = Math.min(600, Math.round(minutes));
      els.timerCustom.value = String(minutes);
      Store.setPref('timerCustom', minutes);
      timer.start(minutes);
      toast('Sleep timer set for ' + minutes + (minutes === 1 ? ' minute' : ' minutes'));
    });
    els.timerCustom.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); els.timerCustomGo.click(); }
    });

    // Settings.
    els.settingsBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      togglePop(els.settingsPop, els.settingsBtn);
    });
    els.recToggle.addEventListener('click', function () {
      var on = els.recToggle.getAttribute('aria-checked') !== 'true';
      els.recToggle.setAttribute('aria-checked', String(on));
      if (on) startRecording();
      else toast('Recording is captured in 20-second takes');
    });
    els.recDownload.addEventListener('click', downloadRecording);
    els.motionToggle.addEventListener('click', function () {
      var on = els.motionToggle.getAttribute('aria-checked') !== 'true';
      Store.setPref('motion', on ? 'reduced' : 'full');
      applyMotionPref();
    });

    // Dismiss popovers on outside click or Escape.
    document.addEventListener('click', function (e) {
      if (els.timerPop.hidden && els.settingsPop.hidden) return;
      if (els.timerPop.contains(e.target) || els.settingsPop.contains(e.target)) return;
      if (els.timerBtn.contains(e.target) || els.settingsBtn.contains(e.target)) return;
      closePops(null);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (library.open) { library.hide(); return; }
        if (studioOpen) { hideStudio(); return; }
        closePops(null);
        return;
      }
      // Focus trap for whichever drawer is open.
      var drawer = library.open ? els.library : (studioOpen ? els.studio : null);
      if (e.key === 'Tab' && drawer) {
        var f = drawer.querySelectorAll('button, input, select, [href], [tabindex]:not([tabindex="-1"])');
        var list = Array.prototype.filter.call(f, function (el) { return !el.disabled && el.offsetParent !== null; });
        if (!list.length) return;
        var first = list[0];
        var last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    // Space toggles playback when nothing else has focus.
    document.addEventListener('keydown', function (e) {
      if (e.code !== 'Space') return;
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (/INPUT|TEXTAREA|BUTTON|A|SELECT/.test(tag)) return;
      if (library.open || studioOpen) return;
      e.preventDefault();
      togglePlayback();
    });

    // Condense the nav once the page scrolls.
    var onScroll = function () {
      els.nav.dataset.condensed = String(global.scrollY > 24);
    };
    global.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (motionQuery && motionQuery.addEventListener) {
      motionQuery.addEventListener('change', applyMotionPref);
    }
  }

  function updateTimerBadge() {
    var left = timer.remaining();
    if (left > 0) {
      var mins = Math.ceil(left / 60000);
      els.timerBadge.hidden = false;
      els.timerBadge.textContent = String(mins);
      els.timerBadge.style.width = 'auto';
      els.timerBadge.style.padding = '0 5px';
      els.timerBadge.style.fontSize = '10px';
      els.timerBadge.style.lineHeight = '12px';
      els.timerBadge.style.color = 'var(--accent-ink)';
    } else {
      els.timerBadge.hidden = true;
    }
  }

  /* ── boot ────────────────────────────────────────────────────── */

  function init() {
    buildScene();
    renderGallery();

    mixer = new global.SoundMixer({
      els: { strips: els.strips, empty: els.mixerEmpty, clear: els.clearMix, note: els.attributionNote },
      engine: engine,
      onChange: function () { renderPlayState(); updateMixCount(); library.refresh(); },
      onError: function (ch) {
        if (!ch || !ch.id) {
          els.mixerStatus.dataset.kind = 'error';
          els.mixerStatus.textContent = 'Audio is unavailable: ' + (ch && ch.error ? ch.error.message : 'unknown reason') + '.';
          return;
        }
        if (ch.status === 'error' && ch.error && ch.error.message === 'unconfigured') {
          toast(CONFIG.get(ch.id) ? CONFIG.get(ch.id).name + ' has no recording configured' : 'Sound unavailable', 'error');
        }
        renderPlayState();
      }
    });

    library = new global.SoundLibrary({
      els: {
        drawer: els.library,
        scrim: els.drawerScrim,
        cats: els.libCats,
        search: els.libSearch,
        body: els.libBody,
        count: els.libCount,
        mixCount: els.libMixCount
      },
      engine: engine,
      mixer: mixer,
      onAdd: function (id) {
        mixer.add(id, 0.5);
        renderPlayState();
      },
      onRemove: function (id) {
        mixer.remove(id);
        renderPlayState();
      },
      onError: function (sound, err) {
        if (sound) toast(sound.name + ' could not be loaded', 'error');
      }
    });

    var prefs = Store.prefs();
    var fadePref = typeof prefs.timerFade === 'number' ? prefs.timerFade : 30;

    timer = new global.SleepTimer({
      els: { choices: els.timerChoices, active: els.timerActive, clock: els.timerClock },
      fadeSeconds: fadePref,
      onTick: function (left, running) {
        if (running) updateTimerBadge();
      },
      onFade: function (seconds) {
        // The fade is what actually ends the session, so start it here.
        engine.fadeOut(seconds);
        toast('Fading out over ' + seconds + ' seconds');
      },
      onExpire: function () {
        isPlaying = false;
        // Stop first, then abort any fade still in flight: restoring the level
        // while sources are silent avoids a muted next play.
        engine.pause();
        engine.cancelFade();
        els.timerBadge.hidden = true;
        renderPlayState();
        toast('Sleep timer finished. Audio stopped.');
      }
    });

    // Master volume from prefs, then the environment's own default mix.
    var savedMaster = Store.prefs().master;
    if (typeof savedMaster === 'number') {
      els.masterVol.value = String(Math.round(savedMaster * 100));
    }
    engine.setMasterVolume(Number(els.masterVol.value) / 100, true);
    syncMasterFill();
    applyMotionPref();

    // Studio, crossfade and timer preferences.
    if (prefs.masterFx) applyMasterFx(prefs.masterFx, false);
    crossfadeSeconds = typeof prefs.crossfade === 'number' ? prefs.crossfade : CROSSFADE_DEFAULT;
    if (typeof prefs.timerCustom === 'number') els.timerCustom.value = String(prefs.timerCustom);
    els.timerFade.value = String(fadePref);
    els.timerFadeNote.textContent = 'Audio fades out over the last ' + fadePref + ' seconds.';
    syncStudio();

    var lastEnvId = Store.prefs().lastEnvironment;
    var startEnv = Env.get(lastEnvId) || Env.list[0];

    bind();
    renderMixes();
    renderFavourites();

    selectEnvironment(startEnv.id, true).then(function () {
      renderPlayState();
    });

    // Resume a suspended context when the user returns, and re-sync the timer
    // badge in case the tab was backgrounded through a tick.
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (timer && timer.isRunning()) updateTimerBadge();
      if (engine.ctx && engine.ctx.state === 'suspended' && isPlaying) {
        engine.resume().catch(function () {});
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Exposed for debugging from the console; not used by the UI.
  global.Soundscape = {
    engine: engine,
    get mixer() { return mixer; },
    get library() { return library; },
    get timer() { return timer; },
    get playing() { return isPlaying; },
    get environment() { return currentEnvId; }
  };
})(window);