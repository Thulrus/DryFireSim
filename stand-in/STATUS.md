# Stand-ins: where we are

Start here for the 3D-printed props. Last updated 2026-12-27. Update this page when something is printed or changed.

## Now

| Piece | Design | Printed | Next |
|---|---|---|---|
| Click module | low-friction redesign of 2026-12-27, with the trigger 5.5 mm further back | only the version before it: works with the cover off, much worse with it on | print tray, cover, trigger, hammer and spring; test with the cover on |
| Handgun | done, bridge and frame changed to suit the owner's screws | `fit-test` and `lower-jaw`: jaw slides well, screws and nuts work | print bridge and frame |
| Rifle | second draft: 180 mm rail, clip-on sights, fore grip | no | print `rail-test` and try a mount on it; the rest waits until the handgun holds its zero |
| Handgun frame for a bought AR-15 style grip | first draft, replaces only the frame | no | print `shared/ar-grip-test` first, then the frame if you prefer that grip |
| Rifle receiver for a bought AR-15 style grip | first draft, replaces only the receiver; now takes a 1 inch grip screw | no | print `ar-grip-test` and try the real grip on it |
| Universal clamp, holds the phone on any object | first draft, uses the shared `lower-jaw` | no | print `screw` and `nut`, then the rest (`clamp/BUILD.md`) |
| Rail and M-LOK phone mounts | first draft, use the shared `lower-jaw` | no | print the one that suits the object (`mounts/BUILD.md`) |
| Click module with steel pins (first design) | done | no | kept as a fallback, at the owner's request |

The owner has written off the printed click module. Its anvil and push pins fit the new one; the other parts do not. The handle is only for testing without the
handgun or rifle.

## Waiting on the owner

1. **New click module:** does the trigger feel the same with the cover on and off? Then 20 very slow pulls and releases with the cover on. If it sticks,
   look for shiny marks and follow the table in `click-module/BUILD.md`.
2. **`ar-grip-test`:** does the grip slide on, sit flat and line up with the screw? Which grip and screw length is it? (The file changed on 2026-12-27: the screw hole is longer.)
3. **`rail-test`:** do your rings or red dot clamp on firmly without marking it?

Then: print the handgun bridge and frame, check that the zero holds (tests in `handgun/BUILD.md`), and only then the rifle.

## Known about the owner's setup

Printer bed about 256 x 256 mm. The owner has M3 x 10 and M3 x 14 screws: the bridge
uses the 10s and the phone clamp the 14s. The rifle's joints and fore grip still need 10 M3 x 20, and a bought
pistol grip needs one M5 x 20 with washer and nut, or its own 1/4-28 screw. The phone holder stays adjustable; no phone size was given. Handedness
and hand size were not given, so the props suit either hand.

## The app and the sound

The first app test of the printed module went badly. The click detector was then rewritten in separate work (see `AGENTS.md`):
it now learns the strike and the reset separately, and passes on a recording of the module. That recording
is from **before the redesign**, whose stronger return, lighter hammer and thinner parts will probably sound different. With the new module, train again and repeat the 50-pull test; the detector may need a new recording. If the click is too quiet or
too like the reset, try `hammer-steel` and `anvil-steel` with two M3 x 6 screws.

## Lessons from the prints

- 0.15 mm a side was too tight for printed parts on printed posts. 0.3 mm works.
- Springs must be checked bent and moving, with play in the pivots, not only for force. The trigger once slid off a foot
  that was too short.
- Count friction at every contact, and judge the reset by a slow release. A quick one hides a weak spring.
- Test with the cover on. Flat sides 0.3 mm from the walls rubbed; parts that turn should touch only near the pivot, and nothing should let the cover pinch them.
- Leave room past the end of a screw. The clamp screws hit the back of the nut channel, so it now has a relief slot.
- Keep fixes to the smallest part. The last two needed only a new spring.

## Files

Each design has its own folder with a `BUILD.md` (parts, printing, assembly, tests, check results), pictures, the CAD files and `print/`.

| Folder | Holds |
|---|---|
| `click-module/` | the trigger mechanism in both props. Variant: `print/steel-strike/`, a louder strike with two screws. `print/test-handle/` is for testing it alone |
| `handgun/` | the handgun. Variant: `print/ar-grip/`, a frame for a bought AR-15 style grip |
| `rifle/` | the rifle. Variant: `print/ar-grip/`, a receiver for a bought AR-15 style grip |
| `clamp/` | universal phone clamp |
| `mounts/rail/`, `mounts/mlok/` | phone mounts for a Picatinny rail or M-LOK slot |
| `shared/` | `lower-jaw.3mf`, which holds the phone in all of the above. One print fits them all. Also `ar-grip-test.3mf`, to try a bought grip on before printing either AR variant |
| `source/` | the Python that makes everything above |
| `steel-pin-module/` | the first click module, with its own source. A fallback that does not fit the props |

`DESIGN-BRIEF.md` has the requirements and safety rules. In `source/`:

| File | Holds |
|---|---|
| `click_geometry.py` | click module side profiles, widths, spring sizes and the 2D mechanism checks |
| `click_module.py` | builds the click module from those |
| `stand_in.py` | shared by handgun, rifle, clamp and mounts: grip, rail clamp, bought-grip mount, module mount, phone holder, lower jaw, fits |
| `handgun.py`, `rifle.py`, `clamp.py`, `mount.py` | the rest of each design |
| `build.py` | rebuilds, checks and exports everything except the steel-pin module |

The `.sc`, `.step` and `.3mf` files are generated: change the Python, not these.

## Changing the design

Needs `solidcraft-cli`, and Python with `numpy` and `shapely`. If those two are not installed, put `uv run --no-project --with numpy --with shapely` in front.

    python source/build.py /tmp/standin                      # rebuild and check, takes about two minutes
    python source/build.py /tmp/standin --install            # the same, and copy into the design folders if all checks pass
    python source/build.py /tmp/standin --only click-module  # one design: click-module, clamp, rail-mount or mlok-mount; also takes --install

The handgun and rifle contain the click module, so after changing it do a full `--install`.

It lists which print files changed, so the owner knows what to reprint. It does not check overhangs, wall thickness or bending, so
redo those by hand after changing shapes, and update the tables in the build guides and the pictures.

SolidCraft notes: a cut that misses only gives a warning (`build.py` treats it as a failure). On the XZ sketch plane the
second axis is -Z. The spring is drawn unbent, so its overlap with the hammer and trigger is intended.
