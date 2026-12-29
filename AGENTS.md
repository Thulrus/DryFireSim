# DryFireSim: handoff for coding agents

Read this first, then `PLAN.md` for the full build plan. Status as of 2026-12-25 (after pistol and long-range stages were added).

## End goal

A browser-based dry-fire practice range. A phone clamped to an unloaded rifle watches a computer
monitor that shows a simulated range. The phone works out where the rifle points and hears the trigger
click; the PC then simulates the shot at the target's simulated distance and shows the result.

Requirements from the project owner:
- Hostable on GitHub Pages, so static files only, with no backend of ours.
- Generic: any monitor size, viewing distance and phone. The owner's phone is an Android.
- No special hardware beyond a phone and a way to mount it.

## Where it stands

The app works end to end: `index.html` is the range on the PC, `phone.html` the sensor on the rifle. The owner
has used it with a real phone and reports that tracking is smooth. The click detector passes
on a phone recording of the printed trigger (`test/stand-in-pulls.wav`), but the version with guided training has not
yet been tried live on the phone. It is published at https://thulrus.github.io/DryFireSim/
from the public repo `Thulrus/DryFireSim`; every push to `main` deploys. Recordings and videos are private and must stay out of git.

## Tests

`npm test` (Node 22, no dependencies to install, about 25 seconds, mostly the tracking tests). All pass.
Fix causes rather than loosening the limits. There are no automated browser tests; check UI changes by hand.
Run `node tools/serve.mjs` for a phone (HTTPS, port 8443), or add `--http` for this machine only.

Two trigger tests need the private `test/stand-in-pulls.wav` and are skipped where it is missing, so run them on the
owner's machine after changing `trigger.js`.

## Recording a session to find faults

`node tools/serve.mjs --debug` makes both pages record to `debug-logs/` (private, not in git): camera and tracker figures each second,
images when tracking is lost, all microphone audio, and why each sound was accepted or rejected. The phone shows a "Recording" label.
VS Code task: **Serve HTTPS + RECORD**. Never make this the default. Then run `node tools/debug-report.mjs`. The code is in `js/core/debug-log.js` and `js/phone/camera-log.js`; it does nothing without that server.

## Files

- `js/core/`: `markers.js` (eight coded markers), `detector.js` (`MarkerTracker`), `homography.js`, `lens.js`
  (one-parameter distortion), `aim.js` (`makeZero`, `solveAim`, `aimAtBreak`), `ballistics.js` (G1/G7 solver),
  `drag.js` (tables from py-ballisticcalc 3.1.1), `keep-awake.js` (screen wake lock, used by both pages).
- `js/net/link.js`: WebRTC pairing through PeerJS, clock sync, and a BroadcastChannel link for `local-` codes.
- `js/phone/app.js`: phone UI. `js/phone/trigger.js`: `TriggerDetector`, the microphone click detector.
  `js/phone/exposure.js`: `ExposureControl`, sets shutter and ISO from the brightness of the markers' white squares.
  `js/phone/mic-worklet.js`: captures audio off the main thread, so camera tracking cannot cause gaps.
- `js/range/app.js`: PC UI, modes, setup steps, shots, log. `scene.js`: three.js range. `targets.js`: stage
  list, hit tests and scoring. `course.js`: rules and timer for scored stages (no DOM, unit tested). `landscapes.js`: each stage's setting as data (ground, light, sky, plants, props, flags). `terrain.js`: ground height, scattered plants and line of sight (no three.js, unit tested). `scenery.js`: draws the setting. `sound.js`: synthesized sounds.
- `test/synthcam.js`: simulated camera images with known true aim. `test/reference-trajectories.json`: four loads.
- `vendor/`: three.js 0.188.0, PeerJS 1.5.5, qrcode-generator 2.0.4 (all MIT). `three.module.js` needs
  `three.core.js` beside it.
- `stand-in/`: 3D-printed handgun and rifle props, and a clamp and two mounts (rail, M-LOK) that hold the phone on other objects. **Read `stand-in/STATUS.md` first** for what is designed, printed and
  waiting, and for the folder layout (one folder per design; the Python is in `stand-in/source/`). `stand-in/DESIGN-BRIEF.md` quotes the limits in `trigger.js`, so update it if those change.

## Behaviour to preserve

- **Phone Mode means a real rifle.** `setMode('phone')` refuses until the safety check is confirmed. Clicks from
  the phone never fire at the mouse cursor.
- **No ground, plant, prop or wind flag may hide a target**; `test/terrain.test.js` checks this. Target `yFt` is measured from the
  ground at the shooter's feet, so set it with `onHill()` where the ground is not flat. The view stays level: only about 2° up or down
  fits on screen, so the DOPE card still assumes level fire.
- **Small targets must stand out.** Haze is off on target faces, and far ground must not get too pale: keep steel at least 2:1
  brighter than what is behind it (paint it on snow). Ten Dots, Bullseye and the Groups stages are plain on purpose.
- **Shooting text is sized from viewing distance** (`--read-px`), and everything on screen stays inside the
  marker safe rectangle (`--safe-*`). The open panel covers three markers, so zeroing and timed stages close it.
- **Both screens must stay on.** Use `KeepAwake`, not the wake lock directly: it asks again after the page was hidden or the
  lock was lost, and both pages show a warning if the browser refuses. The PC holds it in Phone Mode, as a rifle never touches the mouse.
- **The phone shows one next step.** `nextStep()` in the phone's `app.js` decides the hint and the blue button. The PC's
  checklist has five steps, including the trigger sound, so nobody is told to dry fire while the mic is off.
- **The phone's Armed/Safe switch blocks every shot in Phone Mode**, including zeroing, stage starts and the PC's own Fire
  button (`isSafe()`). It travels in `hello`, so it survives a reconnect. Training still works on Safe.
- **Exposure holds still.** It changes only when marker white is clearly wrong, or the markers are lost for a while, and never
  while locked. Chrome skips a whole `advanced` constraint set, without an error, if one value is out of range, so put each camera
  setting in its own set. In Chrome on Android, manual exposure without `exposureTime` uses an old shutter time, and
  `getSettings().focusDistance` is what was asked for, not where autofocus ended up.
- **A lost link repairs itself.** The phone redials once it has paired, and the PC keeps its code across reloads (per tab).
- **A zero from an earlier visit is labelled** ("from last time"), because the phone may have moved on its mount.
- **The PC announces each sound it plays** (`sound` message) so the phone's microphone ignores it. New sounds must
  call `onPlay`.
- **Stages are data** in `targets.js`; the comment at its top lists the options. `test/stages.test.js` checks that
  targets fit a default screen (597 mm wide at 3 m), do not overlap, and can be hit with the load the stage picks.
- **Each stage sets eye height and load class.** Changing class swaps to the last load used for that class. Pistol
  stages report corrections in inches, the others in mrad.
- **A click is judged 60 ms after it starts** (sudden, brief, and like the trained click), but keeps its true time.
  "Like" compares loudness over time as well as tone: the printed trigger's strike is two hits 5 ms apart, its reset one
  hit with nearly the same tone. In training the user holds a button through each pull and lets go before the reset (`hold-button.js`), because the owner found
  that automatic listening picked up handling noise and resets. On the owner's recording, no reset fires without training on resets.
  Zeroing and shots both use the aim from just before that time.
- **A faint creak or tick must not stand in for the strike.** Training keeps the loudest sound in the hold, sounds much quieter than
  the trained pull are not looked at, and a rejected sound skips only 10 ms. Before 2026-12-26 the first sharp sound won, so training could learn
  a creak, after which strikes were ignored and resets fired.

## Conventions

- Plain ES modules, no build step, libraries vendored.
- Screen units are CSS pixels, origin top-left, y down. `H` maps screen units to *undistorted* camera pixels.
- Camera pixel centres are at whole numbers. Physical sizes are in millimetres, times in milliseconds.
- Marker corners run clockwise from the marker's own top-left.
- Cant is in radians, positive clockwise as seen from behind the rifle.

## Design decisions worth keeping

- **Aim is a fixed line in the camera's frame**, found by zeroing on a dot. No exact mounting is needed.
  A small correction from image scale handles the camera sitting beside the scope axis.
- **Real turrets need no input.** Dialing makes the shooter re-point the rifle, and the camera sees that.
  This requires mounting the phone to the rifle or scope body, not the eyepiece.
- **Viewing distance is typed in**, because it cannot be recovered reliably from a head-on view.
- **Use the aim from just before the click**, to leave out camera delay and movement after the break.
- **Render targets at true angular size**, so scope reticle markings read correctly.
- **Privacy:** process video and audio on the phone and send only numbers. Data goes over WebRTC, with the
  public PeerJS broker used only for pairing.

## Known risks

- Many scopes cannot focus at 3-5 m. A small aperture cap or a weak lens may be needed.
- Optical image stabilization can shift the picture independently of the rifle, and a web page may not be
  able to turn it off. Compare the phone's cameras.
- Refocusing or zooming after zeroing invalidates the zero, so lock both where the browser allows it.
- Phone cameras and microphones need HTTPS. GitHub Pages provides it; a plain LAN address does not.
- Small targets cover few pixels: 12 inches at 500 yards is about 2 mm on a monitor 3 m away.

## Safety

The app should open with a check the user must confirm: rifle unloaded and verified, no ammunition in the
room, safe backstop behind the monitor.

## Suggested next steps

- **Open fault:** the owner reports that tracking gets worse over about five minutes until it freezes or says it has no lock with the whole screen
  in view. The cause is not known. The marker tracker alone recovers in simulation. Get a `--debug` recording of it from the phone first.
0. For the printed props, follow `stand-in/STATUS.md`. The click module was redesigned for low friction on 2026-12-27; once it is
   printed, the strike and reset may sound different from the one in `test/stand-in-pulls.wav`, so train and test again.
1. Try the December 2026 setup changes on the real phone: whether the screen stays on, reconnecting after the phone was locked,
   and whether **Refocus & Lock** really refocuses. They were only tested in a desktop browser with a simulated camera.
2. Try the click detector live on the printed trigger and on real rifles, including bolt cycling, and adjust the defaults in `trigger.js`.
3. Continue with anything left in `PLAN.md`, such as ignoring clicks while the rifle is moving fast.
