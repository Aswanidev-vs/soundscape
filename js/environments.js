/*
 * Soundscape — environments
 * =======================
 * Six places, each with a large photograph (streamed from Unsplash's image
 * CDN, free to use under the Unsplash licence) and a default set of sounds
 * drawn from the sound config.
 *
 * Photo credits are shown in the environment card and in the hero meta so the
 * attribution travels with the image.
 */

(function (global) {
  'use strict';

  function unsplash(id, w) {
    return 'https://images.unsplash.com/' + id +
      '?auto=format&fit=crop&w=' + w + '&q=80';
  }

  var ENVIRONMENTS = [
    {
      id: 'rainy-countryside',
      name: 'Rainy countryside',
      place: 'Wetterau, Germany',
      mood: 'Dusk, under the eaves',
      desc: 'Rain crossing open farmland at dusk, heard from under the eaves of a barn.',
      photo: 'photo-1500534314209-a25ddb2bd429',
      credit: 'Photo by Johannes Plenio on Unsplash',
      creditUrl: 'https://unsplash.com/photos/aerial-photo-of-green-trees',
      accent: '#8aa891',
      sounds: [
        { id: 'rain', volume: 0.75 },
        { id: 'distantStorm', volume: 0.22 },
        { id: 'wind', volume: 0.34 },
        { id: 'breeze', volume: 0.2 }
      ]
    },
    {
      id: 'forest-morning',
      name: 'Forest morning',
      place: 'Bavaria, Germany',
      mood: 'First light, mist on the trunks',
      desc: 'Cold air, wet leaves and the first birds testing the morning.',
      photo: 'photo-1441974231531-c6227db76b6e',
      credit: 'Photo by Sebastian Unrau on Unsplash',
      creditUrl: 'https://unsplash.com/photos/green-trees',
      accent: '#9db08a',
      sounds: [
        { id: 'birds', volume: 0.6 },
        { id: 'breeze', volume: 0.4 },
        { id: 'leaves', volume: 0.3 },
        { id: 'forestAmbience', volume: 0.45 }
      ]
    },
    {
      id: 'riverside',
      name: 'Riverside',
      place: 'Slovenia',
      mood: 'Late afternoon, low water',
      desc: 'Water working over a stony bed, moving faster than it looks.',
      photo: 'photo-1500530855697-b586d89ba3ee',
      credit: 'Photo by Luca Bravo on Unsplash',
      creditUrl: 'https://unsplash.com/photos/river',
      accent: '#8fa6ad',
      sounds: [
        { id: 'river', volume: 0.7 },
        { id: 'birds', volume: 0.32 },
        { id: 'leaves', volume: 0.26 },
        { id: 'breeze', volume: 0.28 }
      ]
    },
    {
      id: 'ocean-waves',
      name: 'Ocean waves',
      place: 'Atlantic coast',
      mood: 'Wind off the water',
      desc: 'A long swell arriving on sand, one set after another, no hurry.',
      photo: 'photo-1518837695005-2083093ee35b',
      credit: 'Photo by Matt Hardy on Unsplash',
      creditUrl: 'https://unsplash.com/photos/ocean',
      accent: '#8ba3b8',
      sounds: [
        { id: 'ocean', volume: 0.72 },
        { id: 'wind', volume: 0.4 },
        { id: 'breeze', volume: 0.26 },
        { id: 'lake', volume: 0.18 }
      ]
    },
    {
      id: 'night-forest',
      name: 'Night forest',
      place: 'Black Forest, Germany',
      mood: 'Two hours after sunset',
      desc: 'Insects close by, cold air above, nothing else moving.',
      photo: 'photo-1519681393784-d120267933ba',
      credit: 'Photo by Vincentiu Solomon on Unsplash',
      creditUrl: 'https://unsplash.com/photos/night',
      accent: '#7f92b0',
      sounds: [
        { id: 'crickets', volume: 0.5 },
        { id: 'night', volume: 0.62 },
        { id: 'frogs', volume: 0.28 },
        { id: 'softWind', volume: 0.3 }
      ]
    },
    {
      id: 'kerala-monsoon',
      name: 'Kerala monsoon',
      place: 'Western Ghats, India',
      mood: 'Mid-June, rain on everything',
      desc: 'Warm rain on dense leaves, steady enough to become a single sound.',
      photo: 'photo-1470252649378-9c29740c9fa8',
      credit: 'Photo by Kelly Sikkema on Unsplash',
      creditUrl: 'https://unsplash.com/photos/rain',
      accent: '#7f9d8f',
      sounds: [
        { id: 'heavyRain', volume: 0.78 },
        { id: 'thunder', volume: 0.24 },
        { id: 'forestAmbience', volume: 0.4 },
        { id: 'dripping', volume: 0.3 },
        { id: 'frogs', volume: 0.24 }
      ]
    },
    {
      id: 'campfire-night',
      name: 'Campfire, high desert',
      place: 'Utah, United States',
      mood: 'Clear night, fire burning down',
      desc: 'A small fire outside a tent, the whole sky visible above it, insects in the scrub.',
      photo: 'photo-1517824806704-9040b037703b',
      credit: 'Photo from Unsplash',
      creditUrl: 'https://unsplash.com/photos/campfire-under-the-milky-way',
      accent: '#c49a72',
      sounds: [
        { id: 'campfire', volume: 0.68 },
        { id: 'crackle', volume: 0.42 },
        { id: 'crickets', volume: 0.3 },
        { id: 'softWind', volume: 0.22 }
      ]
    },
    {
      id: 'mountain-ridge',
      name: 'High valley',
      place: 'Bernese Oberland, Switzerland',
      mood: 'Exposed, mid-afternoon',
      desc: 'Air moving down a glacial valley, weather still an hour away on the far side.',
      photo: 'photo-1464822759023-fed622ff2c3b',
      credit: 'Photo from Unsplash',
      creditUrl: 'https://unsplash.com/photos/alpine-valley',
      accent: '#9aa9b4',
      sounds: [
        { id: 'wind', volume: 0.6 },
        { id: 'breeze', volume: 0.38 },
        { id: 'distantStorm', volume: 0.2 },
        { id: 'birds', volume: 0.18 }
      ]
    },
    {
      id: 'city-rain',
      name: 'Rain on the glass',
      place: 'Copenhagen, Denmark',
      mood: 'Evening, third floor',
      desc: 'Rain on a single-glazed window, a room behind it, the street four floors down.',
      photo: 'photo-1534274988757-a28bf1a57c17',
      credit: 'Photo from Unsplash',
      creditUrl: 'https://unsplash.com/photos/rain-on-a-window',
      accent: '#8d9aa8',
      sounds: [
        { id: 'rainOnWindow', volume: 0.7 },
        { id: 'roomTone', volume: 0.4 },
        { id: 'cafeMurmur', volume: 0.24 },
        { id: 'distantStorm', volume: 0.16 }
      ]
    },
    {
      id: 'desert-night',
      name: 'Desert night',
      place: 'Monument Valley, United States',
      mood: 'Two hours after sunset',
      desc: 'Sand giving up its heat, insects in the scrub, nothing else for a mile.',
      photo: 'photo-1509316785289-025f5b846b35',
      credit: 'Photo from Unsplash',
      creditUrl: 'https://unsplash.com/photos/desert-buttes',
      accent: '#b09280',
      sounds: [
        { id: 'night', volume: 0.55 },
        { id: 'crickets', volume: 0.4 },
        { id: 'wind', volume: 0.28 },
        { id: 'owl', volume: 0.18 }
      ]
    }
  ];

  var ENV_MAP = Object.create(null);
  ENVIRONMENTS.forEach(function (e) { ENV_MAP[e.id] = e; });

  global.Environments = {
    list: ENVIRONMENTS,
    heroImage: function (env, width) { return unsplash(env.photo, width || 2000); },
    thumbImage: function (env, width) { return unsplash(env.photo, width || 640); },
    get: function (id) { return ENV_MAP[id] || null; },
    indexOf: function (id) {
      for (var i = 0; i < ENVIRONMENTS.length; i++) if (ENVIRONMENTS[i].id === id) return i;
      return -1;
    }
  };
})(window);