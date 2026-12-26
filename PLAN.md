# DryFireSim build plan

**Shape:** static ES modules, no build step, libraries vendored. Works by dropping the folder on GitHub Pages.
- `index.html`: the range, on the PC. `phone.html`: the sensor, on the rifle.
- The phone sends numbers only (screen position, click times). Video and audio never leave it.

**1. Tracking** (highest risk, so first)
- Eight coded markers around the screen edge; own detector with subpixel edge fitting.
- Any subset of markers gives an aim point, so the camera need not see the whole monitor.
- Synthetic-camera tests with blur, noise and tilt report the error in mrad.

**2. Zero and aim**
- Fire a few dry shots at a dot; that fixes the boresight pixel.
- Corrects for camera/scope offset when you move, measures cant, and respects real turret dialing.
- Optional lens-distortion sweep. Works with any monitor size, distance, camera and zoom.

**3. Trigger**
- Phone microphone, trained on your rifle's own click; ignored when the aim is moving.
- Uses the aim from just before the click. Keyboard or remote as fallback.

**4. Ballistics:** G1/G7 point-mass solver, atmosphere, wind, spin drift; checked against an independent solver.

**5. Range**
- Three.js scene at true angular scale: steel, paper, movers, timed stages, custom targets.
- Trace, splash, delayed steel ring, spotter inset, shot log, wobble trace, CSV export.
- Mouse mode, so anyone can try it without a rifle or phone.

**6. Connection:** QR pairing over WebRTC with the public PeerJS broker; a local HTTPS server for offline use.

**7. Checks:** unit tests, then a full browser run with a simulated camera feed. README and Pages workflow.

**Can't be tested here:** real phone, real scope focus, real trigger sound, camera stabilization effects.
