<p align="center">
  <img src="assets/images/favicon.svg" width="96" height="96" alt="Soundscape logo">
</p>

# Soundscape

A window into a quiet place. Ten places you can open, listen to, and mix into your own ambience — layered recordings and generated textures, with no account, no server and nothing to install.

Plain HTML, CSS and JavaScript. No build step, no framework, no dependencies.

## Quick start

Nothing to compile. Serve the folder over HTTP so the audio can be fetched:

```sh
python -m http.server 8080
# then open http://localhost:8080
```

Opening `index.html` straight from the filesystem works for layout but `fetch()` of the recordings may be blocked by the browser's file-origin rules.

## The sound library

**43 sounds** across eight categories — 30 streamed field recordings and 13 generated in the browser.

| Category | Sounds | Includes |
|---|---|---|
| Weather | 7 | rain, heavy rain, thunder, wind, breeze, hail, snow hush |
| Nature | 9 | birds, crickets, cicadas, frogs, forest ambience, waterfall, little owl, gulls, rain on leaves |
| Water | 7 | river, ocean, lake, dripping, brook, waves on pebbles, boat at a wharf |
| Fire | 4 | campfire, bonfire, crackling embers, wood stove |
| Interior | 4 | rain on a window, café murmur, room tone, clock ticking |
| Tonal | 4 | chimes, singing bowl, soft pad, low drone |
| Noise | 3 | brown noise, pink noise, fan hum |
| Atmosphere | 5 | night ambience, distant storm, rain and far thunder, leaves, wind through trees |

Every recording and every generated sound has a preview button in the library drawer.

## Mixing

**Per sound** — open a strip's chevron for:

- **Pan**, equal-power, hard left to hard right
- **Tone**, a low-pass sweep from 400 Hz to 18 kHz
- **Space**, how much of that sound goes to the reverb

**Studio** — the master bus, from the button above the mixer:

- **Bass and treble**, ±12 dB shelves
- **Room**, the reverb decay, 0.4 s to 3.2 s. One shared, procedurally generated impulse response is the room every layer sits in.
- **Width**, 0 collapses the mix to mono, 1 is unchanged, 2 is wide
- **Crossfade**, how long one environment takes to hand over to the next

**Other controls**

- **Surprise me** builds a coherent random mix, with the pans spread so it is actually stereo
- **Sleep timer**, 15/30/45/60/90 minutes or anything from 1 to 600, with a fade-out of 5/10/30/60 seconds
- **Save mix** stores the whole state — per-sound pan, tone and space included — in `localStorage`
- **Download mixer recording** captures a 20-second WebM of what you hear

## Keyboard

| Key | Action |
|---|---|
| `Space` | Play / pause, when nothing else has focus |
| `Esc` | Close the library, studio, or an open popover |
| `Tab` | Trapped inside an open drawer; focus starts on its close button |
| Arrow keys | Move any focused slider |

## Files

| File | What it holds |
|---|---|
| `index.html` | Page shell: hero, gallery, mixer, library drawer, studio drawer, popovers |
| `js/sound-config.js` | **The catalogue** — every sound, its licence, its URL, and the synth profiles |
| `js/environments.js` | The ten places, their photographs and default mixes |
| `js/audio-engine.js` | Web Audio graph, buffers, reverb, generated sources, transport |
| `js/sound-mixer.js` | Active tracks, channel strips, crossfade, mix snapshots |
| `js/sound-library.js` | The library drawer: search, categories, preview, add/remove |
| `js/app.js` | Wires everything together; owns UI state |
| `js/storage.js` | Versioned `localStorage` for mixes, favourites and preferences |
| `js/timer.js` | Sleep timer countdown and fade window |
| `js/icons.js` | The inline stroke icon set |
| `css/style.css` | Design tokens, layout, components |
| `css/responsive.css` | Breakpoints, reduced motion, print |

## Adding a sound

`js/sound-config.js` is the only place audio is configured, and it has rules:

1. Every recording must be freely licensed — public domain, CC0, CC BY or CC BY-SA — and its host must allow streaming.
2. Nothing is bundled. `url` points at a hosted file; the app streams it.
3. `download: true` only where the licence permits redistribution. CC BY-SA material is **streaming only**, because redistributing it would carry the share-alike obligation and a downloaded track cannot carry its licence file.
4. A sound with no URL falls back to generated sound only if it declares a `synth` profile. Otherwise it reports itself as unconfigured rather than pretending to work.
5. Every URL is checked by hand before it ships.

To find and verify a recording on Wikimedia Commons:

```sh
# 1. Search audio files, with licence and author in the response
curl -s "https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2\
&generator=search&gsrsearch=campfire+filetype:audio&gsrnamespace=6&gsrlimit=10\
&prop=imageinfo&iiprop=url%7Cmime%7Csize%7Cextmetadata&iiextmetadatafilter=LicenseShortName%7CArtist"

# 2. Confirm the exact URL returns audio before adding it
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" -r 0-1024 "<the url, utm params stripped>"
# expect: 206 audio/mpeg
```

Two traps worth knowing: Wikimedia rate-limits bursty clients (space requests out, a 429 is not a missing file), and there is **no transcoded mp3 for an `.mp3` original** — asking for one returns 404. `commonsAudio()` in the config picks the rendition that exists.

Generated sounds need no file. Add a profile to `SYNTH_PROFILES` and set `generated: true`; four kinds are available:

| Kind | Makes | Used for |
|---|---|---|
| `noise` | a looping filtered noise bed | rain, wind, surf, room tone, noise colours |
| `grains` | short percussive grains at irregular intervals | fire crackle, cicadas, drips, hail, a clock |
| `tonal` | enveloped partials drawn from a scale | chimes, singing bowl |
| `drone` | detuned oscillators through a moving low-pass | pads, low drone |

## Licensing

Recordings are streamed from [Wikimedia Commons](https://commons.wikimedia.org) and never redistributed. The licence for every recording in your mix is printed under the mixer, and each sound's licence and author are listed in the library. 19 of the 30 recordings are downloadable; the rest are marked *streaming only*.

Generated sounds are synthesised in the browser and have no licence — the UI says so rather than inventing an attribution.

Environment photographs are streamed from [Unsplash](https://unsplash.com) and credited in `js/environments.js`.

## Browser support

Needs the Web Audio API and `fetch`. It targets current Chrome, Edge, Firefox and Safari; the AudioContext is only created from a user gesture, as autoplay policy requires. Where an optional API is missing the app degrades instead of breaking:

- **No `StereoPannerNode`** — playback still works and the pan control is not shown.
- **No `MediaRecorder`** — the download-recording switch reports that the browser cannot record.
- **A recording fails to load** — the channel says why (404, decode failure, blocked request) and falls back to generated sound if the sound declares one.

## Known limitations

- Nothing is cached between visits; a sound is fetched the first time you use it.
- Pan uses the equal-power law, so a centred mono recording sits about 3 dB below a hard-panned one. This is standard, and master volume covers it.
- Three controls are below the 44px comfortable-touch size on phones: the nav links, the gallery favourite heart, and the library category chips.
- Library blurbs are truncated with an ellipsis at the drawer width.
- Clearing a mix while it is playing leaves the status chip reading "Playing" with no sounds in it.
