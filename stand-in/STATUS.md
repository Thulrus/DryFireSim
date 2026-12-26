# Stand-ins: where we are

Start here for the 3D-printed props. Last updated 2026-12-26. Update this page when something is printed or changed.

## Now

| Piece | Design | Printed | Next |
|---|---|---|---|
| Click module, all printed | done, revised 3 times | yes, works; slow resets fail about half the time | print the new `spring.3mf`, test slow resets |
| Handgun | done, bridge and frame changed to suit the owner's screws | `fit-test` and `lower-jaw`: jaw slides well, screws and nuts work | print bridge and frame |
| Rifle | second draft: 180 mm rail, clip-on sights, fore grip | no | print `rail-test` and try a mount on it; the rest waits until the handgun holds its zero |
| Rifle receiver for a bought AR-15 style grip | first draft, replaces only the receiver | no | print `ar-grip-test` and try the real grip on it |
| Universal clamp, holds the phone on any object | first draft, uses the handgun's `lower-jaw` | no | print `screw` and `nut`, then the rest (`BUILD-CLAMP.md`) |
| Rail and M-LOK phone mounts | first draft, use the handgun's `lower-jaw` | no | print the one that suits the object (`BUILD-MOUNTS.md`) |
| Click module with steel pins (first design) | done | no | kept as a fallback, at the owner's request |

**The current `spring.3mf` is newer than the owner's printed one.** The other module files match what was printed after the
fit fix, except that the test handle was never printed. The handgun frame replaces it.

## Waiting on the owner

1. **New spring:** 20 very slow pulls and releases. If it sticks, roughly where does the trigger stop? Candle wax on the
   posts and under the upper arm's foot was suggested as a first try, before reprinting.
2. **`ar-grip-test`:** does the grip slide on, sit flat and line up with the screw? Which grip is it?
3. **`rail-test`:** do your rings or red dot clamp on firmly without marking it?

Then: print the handgun bridge and frame, check that the zero holds (tests in `BUILD-HANDGUN.md`), and only then the rifle.

## Known about the owner's setup

Printer bed about 256 x 256 mm. The owner has M3 x 10 and M3 x 14 screws: the bridge
uses the 10s and the phone clamp the 14s. The rifle's joints and fore grip still need 10 M3 x 20, and a bought
pistol grip needs one M5 x 20 with washer and nut. The phone holder stays adjustable; no phone size was given. Handedness
and hand size were not given, so the props suit either hand.

## The app and the sound

The first app test of the printed module went badly. The click detector was then rewritten in separate work (see `AGENTS.md`):
it now learns the strike and the reset separately, and passes on a recording of the module. That recording
is from **before the stronger spring**, which will make the return harder and probably change its sound. After fitting
the spring, train again and repeat the 50-pull test; the detector may need a new recording. If the click is too quiet or
too like the reset, try `hammer-steel` and `anvil-steel` with two M3 x 6 screws.

## Lessons from the prints

- 0.15 mm a side was too tight for printed parts on printed posts. 0.3 mm works.
- Springs must be checked bent and moving, with play in the pivots, not only for force. The trigger once slid off a foot
  that was too short.
- Count friction at every contact, and judge the reset by a slow release. A quick one hides a weak spring.
- Leave room past the end of a screw. The clamp screws hit the back of the nut channel, so it now has a relief slot.
- Keep fixes to the smallest part. The last two needed only a new spring.

## Files

| File | Holds |
|---|---|
| `DESIGN-BRIEF.md` | the requirements and safety rules |
| `BUILD-PRINTED.md`, `BUILD-HANDGUN.md`, `BUILD-RIFLE.md`, `BUILD-CLAMP.md`, `BUILD-MOUNTS.md` | parts, printing, assembly, tests and check results |
| `BUILD.md` | the same for the first click module |
| `cad/printed_geometry.py` | click module side profiles, spring sizes and the 2D mechanism checks |
| `cad/printed_module.py` | builds the click module from those profiles |
| `cad/stand_in.py` | shared by handgun, rifle, clamp and mounts: grip, rail clamp, bought-grip mount, module mount, phone holder, lower jaw, fits |
| `cad/handgun.py`, `cad/rifle.py`, `cad/clamp.py`, `cad/mount.py` | the rest of each design |
| `cad/build.py` | rebuilds, checks and exports everything except the first click module |
| `cad/*.sc`, `*.step`, `print/` | generated: change the Python, not these |

## Changing the design

Needs `solidcraft-cli`, and Python with `numpy` and `shapely`.

    python cad/build.py /tmp/standin              # rebuild and check, takes one to two minutes
    python cad/build.py /tmp/standin --install    # the same, and copy into cad/ and print/ if all checks pass
    python cad/build.py /tmp/standin --only clamp # one design, without numpy and shapely: clamp, rail-mount or mlok-mount; also takes --install

It lists which print files changed, so the owner knows what to reprint. It does not check overhangs, wall thickness or bending, so
redo those by hand after changing shapes, and update the tables in the build guides and the pictures in `cad/`.

SolidCraft notes: a cut that misses only gives a warning (`build.py` treats it as a failure). On the XZ sketch plane the
second axis is -Z. The spring is drawn unbent, so its overlap with the hammer and trigger is intended.
