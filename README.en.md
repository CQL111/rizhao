# Sunlight Simulator · Home-Buying Daylight Assessment

[中文](README.md) | **English**

> Stand at the window, take a look around, and trace the rooflines of the buildings across the street. Instantly see how many minutes of direct sun you get through the year, how open the view is, and whether winter sun reaches deep into the room.
> Fully client-side. Data stays on your device. Works in a mobile browser.

![Sunlight Simulator · Decision page](assets/screenshot.png)

---

## Use it directly (no install)

**🌐 Online (recommended — camera & location work on mobile):** <https://cql111.github.io/rizhao/>

Open it in **Safari / Chrome** (not an in-app browser such as WeChat), and allow Location / Camera on first use.

**💾 Offline single file (zero dependencies, shareable):**
- Download [`release/index.html`](https://github.com/CQL111/rizhao/raw/main/release/index.html) (~200 KB);
- **Double-click to open in a browser** — no server, no network, no install;
- It loads "Beijing + a sample skyline" on first launch so you see results immediately; replace with your own coordinates and rooflines (saved locally).
- ⚠️ When opened locally from a file, browsers **disable camera and orientation sensors** (security rule) — the AR "Live" page needs the online URL above; every other page works offline.

---

## What it is

A small tool that turns "natural light when buying a home" into numbers. It does one core thing — decide **whether the sun is blocked at a given moment**:

> Sun altitude at that moment **>** the skyline elevation (in the sun's azimuth) as seen from your window → direct sun; otherwise blocked.

So it needs no 3D model — only two quantities: **sun position** (astronomical algorithm) and a **skyline profile** (the "azimuth → elevation" line you trace). From there: daily/annual sun hours, view openness, indoor light-patch depth, north–south cross-ventilation, and more.

## Features

| Page | Contents |
|---|---|
| **Decision** (default) | At-a-glance cards: today's sun / view openness / N–S through-flow / tallest obstruction; **indoor light-patch depth** (how deep winter sun reaches; adjustable sill/head/room depth); through-flow; building-distance estimate |
| **Site** | Lat/lon, **auto-locate (with readable errors)**; "floors + distance → roofline elevation" estimator; **tap-to-trace the roofline** below |
| **Sky / Path** | Skyline profile + summer/equinox/winter sun paths + "sun now?" |
| **Today** | 24-h ribbon (sunlit / blocked / night), total, longest continuous, AM/PM split, sunlit intervals (with an uncertainty band) |
| **Year** | 365 × 24 heatmap + monthly averages — focus on the worst months |
| **Live** | Mobile AR: camera + sun marker; **one-tap playback** (hold still, the sun moves); turn the phone left/right to find the sun; **sunrise/sunset direction & time labels**; tap-to-calibrate |
| **Analysis** | Advanced: overlay your traced skyline, show "blocked/lit, by how many degrees" per moment, with clearance ruler and readout |

## 30-second start

1. Open the online version → **Site** page → tap **📍 Auto-locate** (or type lat/lon).
2. Under **Skyline**, pick the main facing (S/SE/…), then **tap a few points along the opposite roofline**. Don't know the height? Use "floors + distance" to add it in one tap.
3. Open **Decision** for the overview; **Today** / **Year** for exact hours; on a phone open **Live**, choose winter solstice, tap **▶ Play**, hold steady — watch where the sun is blocked by the building.

## How it works (why it's trustworthy)

- **Sun position**: `suncalc` azimuth/altitude (converted from suncalc's "from south, clockwise" to "from north, clockwise", locked by unit tests).
- **Skyline profile**: the "azimuth → elevation" polyline you trace, linearly interpolated.
- **Decision**: sample each day at 1-minute steps; `sun altitude > skyline elevation + 0.3°` counts as direct sun; merge into continuous intervals for total / longest / AM-PM. Annual uses 10-minute sampling aggregated by hour.
- **View openness**: a wall of elevation e at an azimuth blocks `sin(e)` of the sky solid angle; integrate `1 − sin(e)` over the profile and average.
- **Indoor light-patch depth**: `head height / tan(sun altitude)` = the deepest floor distance the sun reaches (side-view geometry).
- **N–S through-flow**: two windows ≥135° apart in azimuth count as basically cross-ventilating.

## Accuracy & limitations (please read)

- **Azimuth is the main error source**: phone compass indoors (rebar/concrete) is often off by ±10–30°. The Live page's "aim at the real sun and calibrate" zeroes it out; when no sun is visible, enter the skyline manually.
- **Hours vary with the profile by a few degrees**: the Today page shows a *band*, not a single number.
- **Indicative estimates**: openness / light patch / through-flow are geometric approximations (no window frames, occlusion details, or multiple reflections).
- **Not modeled**: glass glare, seasonal foliage, terrain, precise indoor illuminance.
- For reference only — **not equivalent to** an official GB 50180 daylight analysis.

## Mobile debugging (camera/sensors locally need HTTPS)

Over LAN http, browsers disable `getUserMedia` and orientation sensors. Use mkcert:

```bash
mkcert -install
mkcert <your-LAN-IP> localhost   # creates <IP>+1.pem / <IP>+1-key.pem
HTTPS=1 HTTPS_KEY=./<IP>+1-key.pem HTTPS_CERT=./<IP>+1.pem npm run dev
```

Trust the mkcert root CA on the phone, then open `https://<your-LAN-IP>:5173`. In-app browsers (WeChat etc.) usually block the camera — use Safari / Chrome.

## Development

```bash
npm install
npm run dev           # dev server on LAN (--host)
npm test              # unit tests (sun position / interpolation / daylight / decision math)
npm run build         # normal production build → dist/
npm run build:single  # single-file build → docs/index.html + release/index.html (double-click to run)
```

## Deployment (GitHub Pages)

`docs/` is the build output, published by `.github/workflows/deploy.yml` (GitHub Actions) on every push to `main`. After changing code, **rebuild and commit `docs/`**:

```bash
npm run build:single
git add docs release && git commit -m "rebuild" && git push
```

> `.nojekyll` lives in `docs/` to disable Jekyll. The repo is public (required for free Pages).

## Project layout

```
src/
  domain/                 pure, no UI, unit-tested
    angles.ts / time.ts   angles; IANA timezone / wall-clock
    solar/ephemeris.ts    suncalc wrapper (azimuth conversion)
    solar/daylight.ts     per-moment decision + intervals + uncertainty
    solar/annual.ts       annual heatmap / monthly averages
    skyline/model.ts      profile interpolation
    skyline/capture.ts    azimuth ↔ on-screen ratio
    skyline/estimate.ts   floors/distance ↔ elevation
    skyline/overlay.ts    sun-path projection
    decision/             openness / light patch / through-flow
  render/                 Canvas 2D: timeline / heatmap / overlay
  views/                  decision / site / sky-path / today / year / live / analysis
  capture/                orientation (device sensors) / geolocation
  storage/project.ts      localStorage persistence
  components/             SkylineEditor (tap-to-trace), etc.
```

## Roadmap

- Trace rooflines directly on a **real photo** (pixel → azimuth/elevation, FOV calibration + camera ray transform).
- Compare multiple candidate apartments side by side.
- GB 50180 major-cold-day / winter-solstice compliance verdict.
- PWA offline / install to home screen.

## License

Not specified. Add a LICENSE if you intend to open-source it.
