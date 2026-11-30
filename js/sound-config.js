/*
 * Soundscape — central sound configuration
 * ======================================
 * This is the only place where external audio is configured.
 *
 * Rules that keep this file honest:
 *  1. Every recording must be freely licensed (public domain, CC0, CC BY or
 *     CC BY-SA) and must permit streaming from its host. The `license` and
 *     `source` fields are shown in the UI; do not leave them blank.
 *  2. Nothing is bundled. `url` points at a hosted file; the app streams it.
 *  3. `download: true` is only allowed when the licence explicitly permits
 *     redistribution (CC0 / public domain / CC BY). CC BY-SA material is not
 *     offered for download here because a redistribution of it would carry
 *     the same share-alike obligation and the app cannot attach a licence
 *     file to an extracted track.
 *  4. If a URL is empty, the app does not pretend the sound works. It falls
 *     back to generated sound only where `synth` is defined, and otherwise
 *     reports the sound as unconfigured.
 *  5. A sound with `generated: true` has no recording at all. It is made in
 *     the browser by the synth engine, so there is no licence to attribute
 *     and nothing to download. The UI says so instead of showing a licence.
 *  6. Every URL in this file was checked by hand: a range request must return
 *     HTTP 206 with an audio content type. If a recording drops off its host,
 *     it falls back to `fallbackUrl` and then to generated sound.
 *
 * Audio hosts used (both send `Access-Control-Allow-Origin: *`, so the Web
 * Audio API can decode them):
 *  - upload.wikimedia.org (Wikimedia Commons)
 */

window.SOUNDCONFIG = (function () {
  'use strict';

  var COMMONS = 'https://upload.wikimedia.org/wikipedia/commons/';

  function commonsOriginal(dir, file) {
    return COMMONS + dir + '/' + file;
  }

  /*
   * Wikimedia publishes a browser-friendly mp3 rendition beside ogg/wav
   * originals, but there is no transcoded path for an .mp3 original — asking
   * for one returns 404. Pick the rendition that actually exists.
   */
  function commonsAudio(dir, file) {
    if (/\.mp3$/i.test(file)) return commonsOriginal(dir, file);
    return COMMONS + 'transcoded/' + dir + '/' + file + '/' + file + '.mp3';
  }

  var RECORDINGS = {
    /* ── Weather ─────────────────────────────────────────────── */
    rain: {
      id: 'rain',
      name: 'Rain',
      category: 'weather',
      icon: 'rain',
      blurb: 'Steady rain on open ground.',
      license: 'CC BY-SA 4.0',
      author: 'Robert EA Harvey',
      source: 'https://commons.wikimedia.org/wiki/File:Bourne_woods_rain_2020-05-10_0757.mp3',
      download: false,
      synth: 'rain',
      url: commonsAudio('b/ba', 'Bourne_woods_rain_2020-05-10_0757.mp3'),
      fallbackUrl: commonsOriginal('b/ba', 'Bourne_woods_rain_2020-05-10_0757.mp3')
    },
    heavyRain: {
      id: 'heavyRain',
      name: 'Heavy rain',
      category: 'weather',
      icon: 'rain-heavy',
      blurb: 'Downpour close to the microphone.',
      license: 'CC BY-SA 3.0',
      author: 'Sage Ross',
      source: 'https://commons.wikimedia.org/wiki/File:Heavy_rain_in_Glenshaw,_PA.ogg',
      download: false,
      synth: 'rain',
      url: commonsAudio('c/cb', 'Heavy_rain_in_Glenshaw%2C_PA.ogg'),
      fallbackUrl: commonsOriginal('c/cb', 'Heavy_rain_in_Glenshaw%2C_PA.ogg')
    },
    thunder: {
      id: 'thunder',
      name: 'Thunder',
      category: 'weather',
      icon: 'thunder',
      blurb: 'Long rolls after a nearby strike.',
      license: 'CC BY-SA 4.0',
      author: 'Serg Childed',
      source: 'https://commons.wikimedia.org/wiki/File:Summer_thunderstorm_in_the_woods.ogg',
      download: false,
      synth: null,
      url: commonsAudio('c/ce', 'Summer_thunderstorm_in_the_woods.ogg'),
      fallbackUrl: commonsOriginal('c/ce', 'Summer_thunderstorm_in_the_woods.ogg')
    },
    wind: {
      id: 'wind',
      name: 'Wind',
      category: 'weather',
      icon: 'wind',
      blurb: 'Open wind moving across a field.',
      license: 'CC BY-SA 4.0',
      author: 'Robert EA Harvey',
      source: 'https://commons.wikimedia.org/wiki/File:Bourne_woods_windy_2020-05-05_0757.mp3',
      download: false,
      synth: 'wind',
      url: commonsAudio('a/a3', 'Bourne_woods_windy_2020-05-05_0757.mp3'),
      fallbackUrl: commonsOriginal('a/a3', 'Bourne_woods_windy_2020-05-05_0757.mp3')
    },
    breeze: {
      id: 'breeze',
      name: 'Gentle breeze',
      category: 'weather',
      icon: 'breeze',
      blurb: 'Light air, barely moving the grass.',
      license: 'CC BY 4.0',
      author: 'Daniel Birch',
      source: 'https://commons.wikimedia.org/wiki/File:Daniel_Birch_-_03_-_Trees_In_The_Wind.ogg',
      download: true,
      synth: 'wind',
      url: commonsAudio('e/eb', 'Daniel_Birch_-_03_-_Trees_In_The_Wind.ogg'),
      fallbackUrl: commonsOriginal('e/eb', 'Daniel_Birch_-_03_-_Trees_In_The_Wind.ogg')
    },
    hail: {
      id: 'hail',
      name: 'Hail',
      category: 'weather',
      icon: 'hail',
      blurb: 'Small hard stones on a hard surface.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'hail',
      url: ''
    },
    snowHush: {
      id: 'snowHush',
      name: 'Snow hush',
      category: 'weather',
      icon: 'snow',
      blurb: 'The flat, muffled air of a field under snow.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'snowHush',
      url: ''
    },

    /* ── Nature ──────────────────────────────────────────────── */
    birds: {
      id: 'birds',
      name: 'Birds',
      category: 'nature',
      icon: 'bird',
      blurb: 'Mixed woodland birdsong, mid-morning.',
      license: 'Public domain',
      author: 'Barracuda1983',
      source: 'https://commons.wikimedia.org/wiki/File:Birds_forest.ogg',
      download: true,
      synth: null,
      url: commonsAudio('3/38', 'Birds_forest.ogg'),
      fallbackUrl: commonsOriginal('3/38', 'Birds_forest.ogg')
    },
    crickets: {
      id: 'crickets',
      name: 'Crickets',
      category: 'nature',
      icon: 'cricket',
      blurb: 'A single field cricket, close up.',
      license: 'CC BY-SA 3.0',
      author: 'Thatcher',
      source: 'https://commons.wikimedia.org/wiki/File:Field_cricket_unedited.ogg',
      download: false,
      synth: null,
      url: commonsAudio('0/0d', 'Field_cricket_unedited.ogg'),
      fallbackUrl: commonsOriginal('0/0d', 'Field_cricket_unedited.ogg')
    },
    cicada: {
      id: 'cicada',
      name: 'Cicadas',
      category: 'nature',
      icon: 'cicada',
      blurb: 'The dry electric pulse of high summer.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'cicada',
      url: ''
    },
    frogs: {
      id: 'frogs',
      name: 'Frogs',
      category: 'nature',
      icon: 'frog',
      blurb: 'Pond chorus after dark.',
      license: 'CC BY 3.0',
      author: 'Glaneur de sons',
      source: 'https://commons.wikimedia.org/wiki/File:Nature_sounds_ambience_in_a_Dordogne_pond.ogg',
      download: true,
      synth: null,
      url: commonsAudio('f/fe', 'Nature_sounds_ambience_in_a_Dordogne_pond.ogg'),
      fallbackUrl: commonsOriginal('f/fe', 'Nature_sounds_ambience_in_a_Dordogne_pond.ogg')
    },
    forestAmbience: {
      id: 'forestAmbience',
      name: 'Forest ambience',
      category: 'nature',
      icon: 'forest',
      blurb: 'Canopy, insects and distant movement.',
      license: 'CC BY 3.0',
      author: 'Glaneur de sons',
      source: 'https://commons.wikimedia.org/wiki/File:Nature_sounds_ambience_in_a_Dordogne_pond.ogg',
      download: true,
      synth: null,
      url: commonsAudio('f/fe', 'Nature_sounds_ambience_in_a_Dordogne_pond.ogg'),
      fallbackUrl: commonsOriginal('f/fe', 'Nature_sounds_ambience_in_a_Dordogne_pond.ogg')
    },
    waterfall: {
      id: 'waterfall',
      name: 'Waterfall',
      category: 'nature',
      icon: 'waterfall',
      blurb: 'Falling water with birds behind it.',
      license: 'CC BY-SA 4.0',
      author: 'Blight55',
      source: 'https://commons.wikimedia.org/wiki/File:Waterfall_and_birds_sounds.wav',
      download: false,
      synth: 'stream',
      url: commonsAudio('0/00', 'Waterfall_and_birds_sounds.wav'),
      fallbackUrl: commonsOriginal('0/00', 'Waterfall_and_birds_sounds.wav')
    },
    owl: {
      id: 'owl',
      name: 'Little owl',
      category: 'nature',
      icon: 'owl',
      blurb: 'Single calls, well spaced, with night between them.',
      license: 'Public domain',
      author: 'Rabe19',
      source: 'https://commons.wikimedia.org/wiki/File:Steinkauz.OGG',
      download: true,
      synth: null,
      url: commonsAudio('9/91', 'Steinkauz.OGG'),
      fallbackUrl: commonsOriginal('9/91', 'Steinkauz.OGG')
    },
    seagulls: {
      id: 'seagulls',
      name: 'Gulls',
      category: 'nature',
      icon: 'gull',
      blurb: 'Gulls overhead at first light, a town behind them.',
      license: 'Public domain',
      author: 'earthcalling',
      source: 'https://commons.wikimedia.org/wiki/File:Gulls_above_the_street_at_dawn.ogg',
      download: true,
      synth: null,
      url: commonsAudio('4/4e', 'Gulls_above_the_street_at_dawn.ogg'),
      fallbackUrl: commonsOriginal('4/4e', 'Gulls_above_the_street_at_dawn.ogg')
    },
    rainOnLeaves: {
      id: 'rainOnLeaves',
      name: 'Rain on leaves',
      category: 'nature',
      icon: 'rain',
      blurb: 'Rain landing on foliage rather than on the ground.',
      license: 'CC BY 4.0',
      author: 'Gravity Sound',
      source: 'https://commons.wikimedia.org/wiki/File:Rain_on_leaves_(Gravity_Sound).wav',
      download: true,
      synth: 'rainWindow',
      url: commonsAudio('9/92', 'Rain_on_leaves_%28Gravity_Sound%29.wav'),
      fallbackUrl: commonsOriginal('9/92', 'Rain_on_leaves_%28Gravity_Sound%29.wav')
    },

    /* ── Water ───────────────────────────────────────────────── */
    river: {
      id: 'river',
      name: 'Flowing river',
      category: 'water',
      icon: 'river',
      blurb: 'Shallow water over a stony bed.',
      license: 'CC0',
      author: 'jackthemurray',
      source: 'https://commons.wikimedia.org/wiki/File:433589_jackthemurray_stream-river-water-up-close.wav',
      download: true,
      synth: 'stream',
      url: commonsAudio('5/54', '433589_jackthemurray_stream-river-water-up-close.wav'),
      fallbackUrl: commonsOriginal('5/54', '433589_jackthemurray_stream-river-water-up-close.wav')
    },
    ocean: {
      id: 'ocean',
      name: 'Ocean waves',
      category: 'water',
      icon: 'ocean',
      blurb: 'Long swell breaking on sand.',
      license: 'CC BY 3.0',
      author: 'Luftrum',
      source: 'https://commons.wikimedia.org/wiki/File:Oceanwavescrushing.ogg',
      download: true,
      synth: 'surf',
      url: commonsAudio('f/f1', 'Oceanwavescrushing.ogg'),
      fallbackUrl: commonsOriginal('f/f1', 'Oceanwavescrushing.ogg')
    },
    lake: {
      id: 'lake',
      name: 'Lake water',
      category: 'water',
      icon: 'lake',
      blurb: 'Small waves against a low shore.',
      license: 'CC BY-SA 4.0',
      author: 'Andrew Migneault',
      source: 'https://commons.wikimedia.org/wiki/File:Lake_Okeechobee_Surf_in_April_2016.ogg',
      download: false,
      synth: 'surf',
      url: commonsAudio('b/b0', 'Lake_Okeechobee_Surf_in_April_2016.ogg'),
      fallbackUrl: commonsOriginal('b/b0', 'Lake_Okeechobee_Surf_in_April_2016.ogg')
    },
    dripping: {
      id: 'dripping',
      name: 'Dripping water',
      category: 'water',
      icon: 'drip',
      blurb: 'Slow drops into standing water.',
      license: 'CC BY-SA 3.0',
      author: 'ZooFari',
      source: 'https://commons.wikimedia.org/wiki/File:Water_drops_dripping.ogg',
      download: false,
      synth: 'drips',
      url: commonsAudio('1/1c', 'Water_drops_dripping.ogg'),
      fallbackUrl: commonsOriginal('1/1c', 'Water_drops_dripping.ogg')
    },
    brook: {
      id: 'brook',
      name: 'Shallow brook',
      category: 'water',
      icon: 'stream',
      blurb: 'Water pouring and trickling over a low step.',
      license: 'Public domain',
      author: 'stephan',
      source: 'https://commons.wikimedia.org/wiki/File:Water_flowing_pouring_trickling.ogg',
      download: true,
      synth: 'brook',
      url: commonsAudio('4/4f', 'Water_flowing_pouring_trickling.ogg'),
      fallbackUrl: commonsOriginal('4/4f', 'Water_flowing_pouring_trickling.ogg')
    },
    pebbles: {
      id: 'pebbles',
      name: 'Waves on pebbles',
      category: 'water',
      icon: 'pebbles',
      blurb: 'Small waves dragging back over shingle.',
      license: 'Public domain',
      author: 'earthcalling',
      source: 'https://commons.wikimedia.org/wiki/File:On_a_pebble_beach.ogg',
      download: true,
      synth: 'surf',
      url: commonsAudio('7/73', 'On_a_pebble_beach.ogg'),
      fallbackUrl: commonsOriginal('7/73', 'On_a_pebble_beach.ogg')
    },
    harbour: {
      id: 'harbour',
      name: 'Boat at a wharf',
      category: 'water',
      icon: 'harbour',
      blurb: 'Water slapping a hull, a quay close by.',
      license: 'Public domain',
      author: 'ezwa',
      source: 'https://commons.wikimedia.org/wiki/File:Boat_by_a_wharf_3.ogg',
      download: true,
      synth: 'surf',
      url: commonsAudio('7/74', 'Boat_by_a_wharf_3.ogg'),
      fallbackUrl: commonsOriginal('7/74', 'Boat_by_a_wharf_3.ogg')
    },

    /* ── Fire ────────────────────────────────────────────────── */
    campfire: {
      id: 'campfire',
      name: 'Campfire',
      category: 'fire',
      icon: 'campfire',
      blurb: 'Close to a small fire: hiss, pops, a warm low bed.',
      license: 'CC BY 3.0',
      author: 'Glaneur de sons',
      source: 'https://commons.wikimedia.org/wiki/File:Campfire_sound_ambience.ogg',
      download: true,
      synth: 'campfire',
      url: commonsAudio('b/b1', 'Campfire_sound_ambience.ogg'),
      fallbackUrl: commonsOriginal('b/b1', 'Campfire_sound_ambience.ogg')
    },
    bonfire: {
      id: 'bonfire',
      name: 'Bonfire',
      category: 'fire',
      icon: 'campfire',
      blurb: 'Something larger burning, with smoke in it.',
      license: 'CC BY 4.0',
      author: 'Work With Sounds / Werstas',
      source: 'https://commons.wikimedia.org/wiki/File:WWS_Bonfireburning.ogg',
      download: true,
      synth: 'campfire',
      url: commonsAudio('7/70', 'WWS_Bonfireburning.ogg'),
      fallbackUrl: commonsOriginal('7/70', 'WWS_Bonfireburning.ogg')
    },
    crackle: {
      id: 'crackle',
      name: 'Crackling embers',
      category: 'fire',
      icon: 'flame',
      blurb: 'Dry grass and twigs catching in an open grate.',
      license: 'Public domain',
      author: 'ezwa',
      source: 'https://commons.wikimedia.org/wiki/File:Dry_grass_burning_in_open_fireplace.ogg',
      download: true,
      synth: 'crackle',
      url: commonsAudio('d/d8', 'Dry_grass_burning_in_open_fireplace.ogg'),
      fallbackUrl: commonsOriginal('d/d8', 'Dry_grass_burning_in_open_fireplace.ogg')
    },
    woodStove: {
      id: 'woodStove',
      name: 'Wood stove',
      category: 'fire',
      icon: 'stove',
      blurb: 'A closed fire, breathing through its vents.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'woodStove',
      url: ''
    },

    /* ── Interior ────────────────────────────────────────────── */
    rainOnWindow: {
      id: 'rainOnWindow',
      name: 'Rain on a window',
      category: 'interior',
      icon: 'window',
      blurb: 'Steady rain against a single pane, heard from inside.',
      license: 'Public domain',
      author: 'cori',
      source: 'https://commons.wikimedia.org/wiki/File:Rain_against_the_window.ogg',
      download: true,
      synth: 'rainWindow',
      url: commonsAudio('4/41', 'Rain_against_the_window.ogg'),
      fallbackUrl: commonsOriginal('4/41', 'Rain_against_the_window.ogg')
    },
    cafeMurmur: {
      id: 'cafeMurmur',
      name: 'Café murmur',
      category: 'interior',
      icon: 'cup',
      blurb: 'Conversation at a distance, cups and chairs.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'cafe',
      url: ''
    },
    roomTone: {
      id: 'roomTone',
      name: 'Room tone',
      category: 'interior',
      icon: 'room',
      blurb: 'The quiet hum a room makes when nobody is talking.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'roomTone',
      url: ''
    },
    clockTick: {
      id: 'clockTick',
      name: 'Clock ticking',
      category: 'interior',
      icon: 'clock',
      blurb: 'One second at a time, from the next room.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'clock',
      url: ''
    },

    /* ── Tonal ───────────────────────────────────────────────── */
    chimes: {
      id: 'chimes',
      name: 'Chimes',
      category: 'tonal',
      icon: 'chime',
      blurb: 'Sparse metal tubes, struck by the wind.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'chimes',
      url: ''
    },
    singingBowl: {
      id: 'singingBowl',
      name: 'Singing bowl',
      category: 'tonal',
      icon: 'bowl',
      blurb: 'A struck bowl, left to ring itself out.',
      license: 'CC BY 4.0',
      author: 'Valera N. Trubin',
      source: 'https://commons.wikimedia.org/wiki/File:The_sound_of_a_singing_bowl.wav',
      download: true,
      synth: 'bowl',
      url: commonsAudio('7/70', 'The_sound_of_a_singing_bowl.wav'),
      fallbackUrl: commonsOriginal('7/70', 'The_sound_of_a_singing_bowl.wav')
    },
    softPad: {
      id: 'softPad',
      name: 'Soft pad',
      category: 'tonal',
      icon: 'pad',
      blurb: 'A slow chord that holds without moving.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'pad',
      url: ''
    },
    deepDrone: {
      id: 'deepDrone',
      name: 'Low drone',
      category: 'tonal',
      icon: 'drone',
      blurb: 'Two low tones beating slowly against each other.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'drone',
      url: ''
    },

    /* ── Noise ───────────────────────────────────────────────── */
    brownNoise: {
      id: 'brownNoise',
      name: 'Brown noise',
      category: 'noise',
      icon: 'noise',
      blurb: 'Low, even hiss. Masks a room without a tune.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'brown',
      url: ''
    },
    pinkNoise: {
      id: 'pinkNoise',
      name: 'Pink noise',
      category: 'noise',
      icon: 'noise-fine',
      blurb: 'Balanced hiss, brighter than brown.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'pink',
      url: ''
    },
    fanHum: {
      id: 'fanHum',
      name: 'Fan hum',
      category: 'noise',
      icon: 'fan',
      blurb: 'A desk fan two metres away.',
      generated: true,
      license: null,
      author: null,
      source: null,
      download: false,
      synth: 'fan',
      url: ''
    },

    /* ── Atmosphere ──────────────────────────────────────────── */
    night: {
      id: 'night',
      name: 'Night ambience',
      category: 'atmosphere',
      icon: 'moon',
      blurb: 'Insects and air after sunset.',
      license: 'CC BY-SA 4.0',
      author: 'Fortunamarco2003',
      source: 'https://commons.wikimedia.org/wiki/File:Night_original_format.wav',
      download: false,
      synth: null,
      url: commonsAudio('5/5f', 'Night_original_format.wav'),
      fallbackUrl: commonsOriginal('5/5f', 'Night_original_format.wav')
    },
    distantStorm: {
      id: 'distantStorm',
      name: 'Distant storm',
      category: 'atmosphere',
      icon: 'storm',
      blurb: 'Thunder several fields away.',
      license: 'CC BY-SA 4.0',
      author: 'Jud McCranie',
      source: 'https://commons.wikimedia.org/wiki/File:Spring_thunderstorm_in_surburbs.ogg',
      download: false,
      synth: null,
      url: commonsAudio('7/76', 'Spring_thunderstorm_in_surburbs.ogg'),
      fallbackUrl: commonsOriginal('7/76', 'Spring_thunderstorm_in_surburbs.ogg')
    },
    stormWoods: {
      id: 'stormWoods',
      name: 'Rain and far thunder',
      category: 'atmosphere',
      icon: 'storm',
      blurb: 'Woodland rain with thunder a long way off.',
      license: 'CC0',
      author: 'kvgarlic',
      source: 'https://commons.wikimedia.org/wiki/File:Light_Rain_Distant_Thunder_July_5th_2016.wav',
      download: true,
      synth: 'rain',
      url: commonsAudio('b/b6', 'Light_Rain_Distant_Thunder_July_5th_2016.wav'),
      fallbackUrl: commonsOriginal('b/b6', 'Light_Rain_Distant_Thunder_July_5th_2016.wav')
    },
    leaves: {
      id: 'leaves',
      name: 'Leaves rustling',
      category: 'atmosphere',
      icon: 'leaf',
      blurb: 'Dry leaves turning over in gusts.',
      license: 'CC BY-SA 4.0',
      author: 'Robert EA Harvey',
      source: 'https://commons.wikimedia.org/wiki/File:Bourne_woods_windy_2020-05-05_0757.mp3',
      download: false,
      synth: 'leaves',
      url: commonsAudio('a/a3', 'Bourne_woods_windy_2020-05-05_0757.mp3'),
      fallbackUrl: commonsOriginal('a/a3', 'Bourne_woods_windy_2020-05-05_0757.mp3')
    },
    softWind: {
      id: 'softWind',
      name: 'Wind through trees',
      category: 'atmosphere',
      icon: 'trees',
      blurb: 'Air moving high in the canopy.',
      license: 'CC BY 4.0',
      author: 'Daniel Birch',
      source: 'https://commons.wikimedia.org/wiki/File:Daniel_Birch_-_03_-_Trees_In_The_Wind.ogg',
      download: true,
      synth: 'leaves',
      url: commonsAudio('e/eb', 'Daniel_Birch_-_03_-_Trees_In_The_Wind.ogg'),
      fallbackUrl: commonsOriginal('e/eb', 'Daniel_Birch_-_03_-_Trees_In_The_Wind.ogg')
    }
  };

  var CATEGORIES = [
    { id: 'all', name: 'All' },
    { id: 'weather', name: 'Weather' },
    { id: 'nature', name: 'Nature' },
    { id: 'water', name: 'Water' },
    { id: 'fire', name: 'Fire' },
    { id: 'interior', name: 'Interior' },
    { id: 'tonal', name: 'Tonal' },
    { id: 'noise', name: 'Noise' },
    { id: 'atmosphere', name: 'Atmosphere' }
  ];

  /*
   * Generated sound, used when a recording is unavailable or when the sound is
   * generated by design. Four kinds:
   *
   *   noise  — a looping filtered noise bed
   *   grains — short percussive grains at irregular intervals
   *   tonal  — enveloped partials drawn from a scale
   *   drone  — detuned sustained oscillators through a moving lowpass
   *
   * It is a placeholder where a recording exists, and the whole sound where
   * `generated` is true.
   */
  var SYNTH_PROFILES = {
    /* beds */
    rain: { kind: 'noise', colour: 'white', filter: { type: 'highpass', freq: 900, q: 0.4 }, gain: 0.55, lfo: { rate: 0.08, depth: 0.06 } },
    wind: { kind: 'noise', colour: 'brown', filter: { type: 'lowpass', freq: 480, q: 0.7 }, gain: 0.75, lfo: { rate: 0.06, depth: 0.35 } },
    stream: { kind: 'noise', colour: 'pink', filter: { type: 'bandpass', freq: 1100, q: 0.9 }, gain: 0.5, lfo: { rate: 0.13, depth: 0.1 } },
    surf: { kind: 'noise', colour: 'brown', filter: { type: 'lowpass', freq: 700, q: 0.6 }, gain: 0.8, lfo: { rate: 0.09, depth: 0.55 } },
    leaves: { kind: 'noise', colour: 'pink', filter: { type: 'highpass', freq: 2200, q: 0.5 }, gain: 0.3, lfo: { rate: 0.17, depth: 0.3 } },
    rainWindow: { kind: 'noise', colour: 'pink', filter: { type: 'bandpass', freq: 1400, q: 0.7 }, gain: 0.45, lfo: { rate: 0.11, depth: 0.12 } },
    snowHush: { kind: 'noise', colour: 'brown', filter: { type: 'lowpass', freq: 320, q: 0.5 }, gain: 0.5, lfo: { rate: 0.03, depth: 0.1 } },
    roomTone: { kind: 'noise', colour: 'brown', filter: { type: 'lowpass', freq: 220, q: 0.4 }, gain: 0.35, lfo: { rate: 0.02, depth: 0.05 } },
    cafe: { kind: 'noise', colour: 'pink', filter: { type: 'bandpass', freq: 620, q: 0.9 }, gain: 0.32, lfo: { rate: 0.21, depth: 0.18 } },
    brown: { kind: 'noise', colour: 'brown', filter: { type: 'lowpass', freq: 1200, q: 0.5 }, gain: 0.5, lfo: { rate: 0.01, depth: 0.02 } },
    pink: { kind: 'noise', colour: 'pink', filter: { type: 'lowpass', freq: 5000, q: 0.5 }, gain: 0.4, lfo: { rate: 0.01, depth: 0.02 } },
    fan: { kind: 'noise', colour: 'brown', filter: { type: 'lowpass', freq: 420, q: 0.8 }, gain: 0.45, lfo: { rate: 0.02, depth: 0.04 } },
    brook: { kind: 'noise', colour: 'pink', filter: { type: 'bandpass', freq: 1500, q: 0.8 }, gain: 0.45, lfo: { rate: 0.19, depth: 0.14 } },

    /* grains */
    drips: { kind: 'grains', colour: 'white', filter: { type: 'bandpass', freq: 2000, q: 1.2 }, gain: 0.4, grain: { gap: [0.55, 2.4], decay: [0.05, 0.13], freq: [900, 2800], gain: [0.15, 0.5] } },
    hail: { kind: 'grains', colour: 'white', filter: { type: 'highpass', freq: 1600, q: 0.6 }, gain: 0.45, grain: { gap: [0.006, 0.05], decay: [0.008, 0.035], freq: [2000, 6500], gain: [0.04, 0.2] } },
    cicada: { kind: 'grains', colour: 'pink', filter: { type: 'bandpass', freq: 4200, q: 2 }, gain: 0.3, grain: { gap: [0.03, 0.055], decay: [0.015, 0.03], freq: [3600, 5400], gain: [0.08, 0.22] } },
    clock: { kind: 'grains', colour: 'white', filter: { type: 'bandpass', freq: 2600, q: 3 }, gain: 0.35, grain: { gap: [0.97, 1.03], decay: [0.008, 0.02], freq: [1700, 2600], gain: [0.18, 0.32] } },

    /* fire is a bed of low roar with a grain layer on top */
    campfire: { kind: 'noise', colour: 'brown', filter: { type: 'lowpass', freq: 620, q: 0.7 }, gain: 0.5, lfo: { rate: 0.24, depth: 0.14 } },
    crackle: { kind: 'grains', colour: 'pink', filter: { type: 'bandpass', freq: 1700, q: 1 }, gain: 0.5, grain: { gap: [0.02, 0.3], decay: [0.015, 0.07], freq: [900, 4200], gain: [0.12, 0.45] } },
    woodStove: { kind: 'grains', colour: 'pink', filter: { type: 'bandpass', freq: 700, q: 1.4 }, gain: 0.4, grain: { gap: [0.08, 0.7], decay: [0.03, 0.16], freq: [280, 1700], gain: [0.1, 0.3] } },

    /* tonal */
    chimes: { kind: 'tonal', shape: 'sine', gain: 0.22, notes: [523.25, 587.33, 698.46, 783.99, 880], gap: [2.4, 7], decay: [1.8, 3.6], partials: [{ ratio: 1, gain: 1 }, { ratio: 2.76, gain: 0.35 }, { ratio: 5.4, gain: 0.14 }] },
    bowl: { kind: 'tonal', shape: 'sine', gain: 0.2, notes: [196, 220, 261.63, 293.66], gap: [6, 15], decay: [5, 8], partials: [{ ratio: 1, gain: 1 }, { ratio: 2.32, gain: 0.28 }, { ratio: 4.1, gain: 0.1 }] },

    /* drone */
    pad: { kind: 'drone', shape: 'sine', gain: 0.16, notes: [110, 164.81, 220, 329.63], detune: 8, filter: { type: 'lowpass', freq: 900, q: 0.7 }, lfo: { rate: 0.05, depth: 220 } },
    drone: { kind: 'drone', shape: 'sine', gain: 0.28, notes: [55, 65.41], detune: 5, filter: { type: 'lowpass', freq: 240, q: 0.6 }, lfo: { rate: 0.02, depth: 60 } }
  };

  return {
    recordings: RECORDINGS,
    categories: CATEGORIES,
    synthProfiles: SYNTH_PROFILES,
    masterDefault: 0.78,
    get: function (id) { return RECORDINGS[id] || null; },
    list: function () {
      return Object.keys(RECORDINGS).map(function (k) { return RECORDINGS[k]; });
    }
  };
})();
