# DryFireSim

A static, browser-based dry-fire practice range for rifles. A phone clamped to an unloaded rifle watches eight fiducial markers around your computer monitor and listens for the trigger click; the PC simulates the shot at true angular scale using a G1/G7 point-mass ballistics solver.

No backend, no build step, no special hardware required — just a phone, a mount, and a monitor. Video and audio stay on the phone; only tracking numbers and click timestamps are sent over WebRTC.

**Try it: https://thulrus.github.io/DryFireSim/**

## Safety First

Always verify before dry-fire practice:
1. The rifle is **unloaded** and the chamber is visually and physically verified empty.
2. There is **no live ammunition** in the room.
3. There is a **safe backstop** behind the monitor.

A **Mouse Mode** is built in so you can test the range, ballistics, movers, and timed stages without a firearm or phone.

## Quick Start

### Option A: GitHub Pages (recommended for real phone use)
Phone cameras and microphones require HTTPS, which GitHub Pages provides. To host your own copy, fork this repo and set **Settings > Pages > Source** to **GitHub Actions**.
1. Open https://thulrus.github.io/DryFireSim/ on your PC.
2. Confirm the safety check. The **Setup** tab then walks you through each step, starting with screen size and viewing distance.
3. Scan the QR code with your phone (opens `phone.html`).
4. On the phone, the blue button at the bottom always shows the next step: **Start Camera**, **Turn Mic On**, then **Train Trigger**. Point the phone at the screen until the markers are outlined, and tap **Refocus & Lock** if the picture is blurry. To train, press **Listen** just before each of four trigger pulls. It records only that click and ignores everything in between, so reset at your own pace, and tap **Undo** if it caught the wrong sound. You can skip the mic and tap **FIRE** instead.
5. On the PC: tap **Start Zero (3×)**, aim at the center dot, and dry fire 3 times.
6. Pick a stage in the **Range** tab and practice. **Start** on the phone's Shoot screen begins scored stages.

### Option B: Local HTTPS Server (offline / LAN)
```bash
node tools/serve.mjs
```
This generates a self-signed certificate in `.cert/` (using `openssl`) and serves both `index.html` and `phone.html` over HTTPS on port `8443`. Accept the browser certificate warning once on the phone.

For quick same-machine testing without a real phone camera, click **Open Phone Page in a Tab** under Setup > Advanced (uses `BroadcastChannel` with room code `local-demo`).

Both screens stay on while you practice, if the browser allows it, and say so if it does not. If the connection drops or either page reloads, the phone pairs again by itself while both pages are open.

The phone sets its camera exposure from the markers on your screen and holds it there, so a dark room does not blow out the picture. Use the **Brightness** slider if you want it lighter or darker, and **Lock Exposure** (or **More > Exp** on the Shoot Screen) to stop it changing at all. This needs a browser with manual exposure, such as Chrome on most Android phones. Elsewhere it can only nudge the camera's own auto exposure.

The phone's Shoot Screen has an **Armed/Safe** switch. On Safe, nothing fires, so you can handle the rifle freely. It only controls this app: it does not make a firearm safe. To change or hide the marker that follows your aim, use **Aim Marker** in the Range tab, or **More > Aim** on the phone.

## Mouse Mode Controls
- **Move cursor**: aim
- **Click** or **Space**: fire shot
- **Scroll wheel** or **↑ / ↓**: dial elevation (0.1 mrad per click)
- **← / →**: dial windage (0.1 mrad per click)
- **Tab**: toggle side panel

## Stages
- **Long range:** known-distance steel, PRS ladder, troop line, Know Your Limits, unknown distance, shifting wind, extreme long range, movers
- **Hills and valleys:** hillside steel, a valley overlook and a timed canyon run, with targets above and below you
- **Pistol:** plate rack, First Shot, Bill Drill, three-target transitions, ten dots, bullseye, walk-back steel
- **Rimfire:** open practice and a timed match
- **Groups:** group paper and a dot drill

Scored stages start with a beep from the **Start** button on the PC or phone, and keep your best result. Each stage picks a suitable load, which you can change in the **Ballistics** tab.

## Features
- **Subpixel Fiducial Tracking**: 8 coded 6×6 markers with linear-light edge fitting (~0.003 mrad RMS synthetic accuracy) and single-parameter radial lens distortion calibration.
- **Parallax & Cant Correction**: camera-to-scope offset correction from image scale, live cant readout, and `aimAtBreak()` linear fit evaluated just before the trigger break.
- **Real Turret Dialing**: dialing your rifle's turrets shifts the reticle relative to the bore; no turret input needed.
- **On-Device Trigger Detection**: Web Audio API transient detector that adapts to room noise and ignores the PC's own sounds, with 4-pull training that records only the click you ask it to.
- **G1/G7 Ballistics Solver**: RK4 3-DOF point-mass solver with moist-air atmosphere, wind vector, cant deflection, and Litz spin drift — verified to `< 0.07 in` against `py-ballisticcalc` across 0–1200 yd.
- **3D Range (Three.js)**: true angular scale matching monitor size and viewing distance; steel gongs/plates/IPSC silhouettes with swing recoil, paper targets with scoring/group size (ES & MOA), movers, custom targets, bullet vapor trace, dirt miss puffs, wind flags, delayed metallic steel ring, spotter inset, wobble trace, and CSV shot log export.

## Running Tests
Requires Node.js 22+ (no `npm install` needed):
```bash
npm test
```
Two trigger tests use a private recording that is not in the repo, so they are skipped in a fresh clone.

## Known Hardware Limitations
- Many high-magnification rifle scopes cannot focus cleanly at 3–5 m; a small aperture cap or weak close-up diopter lens may help.
- Optical image stabilization (OIS) on some phone cameras can shift the image independently of the rifle; compare your phone's ultrawide vs. main camera.
- Browser support for manual focus/exposure/zoom locking varies across mobile browsers (Chrome on Android generally supports the most controls).
- Very small targets at long simulated distances cover only a few pixels on a standard monitor.

## License
MIT (see `LICENSE`). Vendored libraries retain their own MIT licenses in `vendor/`.
