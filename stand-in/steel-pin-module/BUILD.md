# Steel-pin click module: build guide

Status 2026-12-25: the **first click module**, with steel pins and wire springs, on a test handle. Checked in CAD, never
printed. The all-printed module in `../click-module/BUILD.md` is the one in use, and the handgun and rifle are built around that;
this one is kept as a fallback and does not fit them as drawn. For the whole picture see `../STATUS.md`.

![Click module with the cover off](steel-pin-module.png)

## How it works

The trigger (blue) carries a small pawl (yellow). Pulling the trigger lifts the pawl, which turns the hammer (red) back
against its spring. After about 8 mm the pawl slips off, and the hammer's steel screw head hits a steel dowel. On the
way back the pawl folds up past the hammer and drops under it again. One spring presses on the pawl, so it returns both
the pawl and the trigger.

## Parts to print

PETG, 0.2 mm layers, 4 walls, 40% infill, no supports. The files are already the right way down.

| File | Notes |
|---|---|
| `print/tray.3mf`, `print/cover.3mf` | module housing |
| `print/trigger.3mf`, `print/pawl.3mf`, `print/hammer.3mf` | 100% infill, 0.12-0.16 mm layers |
| `print/handle.3mf` | test handle, 122 x 140 mm on the bed |

## Parts to buy

| Qty | Part | Use |
|---|---|---|
| 3 | steel dowel pin 3 x 16 mm | trigger pivot, hammer pivot, anvil |
| 1 | steel dowel pin 3 x 10 mm | pawl pivot |
| 1 | M3 x 6 socket head screw | striker, in the hammer |
| 2 | M3 x 16 button head screw + nut | cover |
| 2 | M3 x 25 screw + nut | module to handle |
| 1 | compression spring 0.5 wire x 5 OD x 15 mm | trigger return |
| 1 | compression spring for the hammer, see below | hammer |
| - | 1 mm self-adhesive felt | two stops |

Hammer spring choices. The pull is calculated without friction, so expect roughly 20-40% more.

| Spring (wire x OD x length, about 5 working coils) | Calculated peak pull | Strike energy |
|---|---|---|
| 0.5 x 5 x 15 | 6 N | 19 mJ |
| 0.6 x 5 x 14, **start here** | 10 N | 35 mJ |
| 0.6 x 5 x 16, for the handgun | 13 N | 52 mJ |

## Assembly

1. Run a 3.0 mm drill through the housing bores and a 3.1-3.2 mm drill through the pivot holes in the trigger, pawl and
   hammer. All three must swing freely.
2. Drive the M3 x 6 screw into the front of the hammer until its head is tight against the plastic.
3. Push the 3 x 10 pin into the trigger's side cheek and hang the pawl on it. It must fold upwards freely.
4. Stick felt in the tray on the floor under the trigger's shelf, and on the floor's front edge behind the blade.
5. Lay the tray flat. Push in the three 3 x 16 pins, then drop on the trigger with its pawl, then the hammer.
   The hammer's nose sits above the pawl's tip.
6. Fit the hammer spring between the hammer and the rear slot, and the return spring between the pawl's nub and the top
   slot. **Wear eye protection**: the springs can jump out.
7. Put two nuts in the back of the tray, fit the cover, and tighten the M3 x 16 screws. Work the trigger slowly.
8. Put two nuts in the left side of the handle and fit the module with the M3 x 25 screws. Leave them easy to undo.

## Print test (do this before anything else is designed)

Hold or tape the phone about 10 cm in front of the module, never over the trigger opening.

1. In the app, train the microphone on four pulls: hold the button, pull the trigger, and let go of the button before the reset.
2. Do 50 slow pulls with slow releases. **Pass: at least 49 shots, and none on release.**
3. Do 20 quick pulls, then shake the handle. Shaking should not fire a shot.

| Problem | Try |
|---|---|
| Release counts as a shot | thicker felt under the shelf; a softer return spring |
| Rejected as "not a click" | tighten the striker; add a drop of glue at the anvil's ends to stop buzzing |
| Too quiet | the next stronger hammer spring |
| Pawl slips off early or skips | pivots too loose: reprint with a smaller `clr_pivot` |
| Pawl sticks on the way back | polish the pawl's tip and the hammer's nose |

## Check results

| Check | Target | Result |
|---|---|---|
| Hammer releases per pull (2D model) | exactly 1 | 1, also with the pivots 0.3 mm too close or too far apart |
| Pawl passes the hammer on reset (2D) | yes | yes, same range |
| Collisions through a full pull and reset (3D, 53 positions) | none | none |
| Trigger travel to release / to the stop | handgun 8-10, rifle 5-8 mm | 8.3 / 9.4 mm: **slightly long for the rifle** |
| Release to strike | under 10 ms | under 3 ms, calculated |
| Hammer mass with screw | under 5 g | about 3 g |
| Gap between moving parts in the side view | 0.3 mm | 0.45 mm or more, except where they are meant to touch |
| Side gap to housing | 0.3 mm | 0.3 mm |
| Overhangs past 45 degrees | none | only small bridges over nut and screw recesses and two short sideways holes |
| Fits the bed | 220 x 220 mm | yes |
| Rebuilds when changed | yes | yes, with `clr_move` 0.2 and 0.4, `clr_pivot` 0.15, `clr_snug` 0.2, `grip_w` 34 |
| Walls on loaded parts | 3 mm | **not everywhere**: 1.0 mm behind the striker's tip, 1.9 mm round the pawl pin, 2.7 mm round its pin in the trigger |

Not provable in CAD: loudness, ringing, reset noise, trigger feel, wear over 5,000 pulls.

## Differences from the brief

- The module is 54 x 36 x 20 mm, not 45 x 30 x 20: a pivoting trigger, pawl and spring did not fit in less.
- Dowel pins are added, because screw threads make rough pivots.
- Pivot holes have 0.1 mm clearance per side instead of 0.3. The pawl overlaps the hammer by only 0.9 mm, so loose
  pivots would use that up.
- Spring rates are calculated from wire size, not taken from a supplier.

## Assumptions until the owner answers

Right- or left-handed use, average hand, PETG on a 220 x 220 x 250 mm printer. The phone matters only from step 2 on.

## Changing the design

`steel-pin-module.sc` opens in SolidCraft, with the clearances, widths and hole sizes as named parameters. The side
profiles are fixed points from `source/click_geometry.py`, because the release depends on them together. To change those,
edit that file, run it to check the mechanism, then:

    python source/click_module.py out.json
    solidcraft-cli run out.json --save steel-pin-module.sc
