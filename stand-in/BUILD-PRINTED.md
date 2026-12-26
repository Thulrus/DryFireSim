# All-printed click module: build guide

Status 2026-12-25: a second design for step 1 of the brief, with **no bought parts**. The first design, with steel pins
and wire springs, is in `BUILD.md` and is unchanged. This one is printed and working, apart from slow resets; the spring below fixes that but is not printed yet.
Overall progress is in `STATUS.md`.

**Fit fix, 2026-12-25.** In the first print, no part fitted on the posts. The gaps were too small for a printed fit. All
the tight fits are now looser, and the post holes have chamfered ends. The mechanism has not changed.

| Fit, gap on each side | First files | Now |
|---|---|---|
| Trigger and hammer on their posts | 0.15 mm (6.3 mm hole) | 0.3 mm (6.6 mm hole) |
| Cover on the posts | 0.1 mm (6.2 mm hole) | 0.3 mm (6.6 mm hole) |
| Push pins in their holes | 0.2 mm | 0.3 mm |
| Anvil in its slot | 0.1 mm | 0.15-0.25 mm |
| Spring's thick end in its pocket | 0.15-0.2 mm | 0.15-0.3 mm |

The owner's parts printed after this fix fit and work.

**Reset fix, 2026-12-25.** With the first spring the trigger stuck at the end of a pull. The nose on top of the trigger
slides forward under the foot of the upper spring arm; the foot was too short, so the nose slipped out in front of it.
The foot now reaches 1.0 mm further forward, with a ramp ahead of that so the nose can slide back under it. **Only
`spring.3mf` changed.**

**Stronger return, 2026-12-25.** The printed module reset after a quick pull but only about half the time after a slow one:
the return arm barely beat the friction. The upper arm is now thicker (4.2 mm, was 3.8) and pressed further at rest (2.0 mm,
was 1.2), so it pushes about twice as hard near the end of the return. The pull goes up by about 2.4 N. **Only `spring.3mf`
changed.** A little candle wax or silicone grease on the posts and under the arm's foot also helps.

![All-printed module with the cover off](cad/printed-module.png)

The handgun and rifle replace the test handle.

## How it works

The trigger (blue), its folding pawl and a small front bumper are one print. Pulling the trigger lifts the pawl, which
turns the hammer (red). After about 7 mm the hammer slips off and its lower end hits the anvil (yellow, bottom).
The green part does the work of both springs: the lower arm drives the hammer, the upper one returns the trigger.

Printed springs weaken mainly when they are left bent. These are only slightly bent at rest (0.3% strain in the lower arm, 0.5% in the upper) and bend
fully only during a pull (up to 1.2%). The spring and the anvil are separate parts, so they can be replaced.

## Print

PETG, 0.4 mm nozzle, no supports, files already the right way down. **Do not use PLA for the spring or trigger**: it is
stiffer, creeps more and is likely to crack.

| File in `print/printed/` | Settings |
|---|---|
| `spring.3mf`, `trigger.3mf` | 0.16-0.2 mm layers, 100% infill, walls only (8 or more), slow |
| `hammer.3mf`, `anvil.3mf`, `pins-x2.3mf` (print twice) | 0.2 mm layers, 100% infill |
| `tray.3mf`, `cover.3mf`, `handle.3mf` | 0.2 mm layers, 4 walls, 40% infill |

The strip that holds the pawl is 0.8 mm thick. Check in the slicer that it comes out as two solid lines, and that the
gap under the pawl stays open.

## Assembly

1. Fold the pawl up and down a few times to check it is free. Test that the trigger and hammer turn freely on the posts;
   if not, open their holes with a 6.6 mm drill (6.5 mm is close enough).
2. Lay the tray flat with its posts up. Slide the anvil into its slot, hook at the rear.
3. Drop the hammer on the rear post, head down against the anvil.
4. Drop the trigger on the front post, with the pawl's tip under the hammer's nose.
5. Slide the spring's thick end into the rear pocket while lifting the lower arm onto the hammer and the upper arm onto
   the trigger. Both press lightly.
6. Fit the cover over the posts, put the module on the handle, and push the two square pins through until they click.
   To remove a pin, squeeze its two ends together from the left side. The pins also hold the cover on, so keep the
   module together with your hand when you take it off the handle.

## Optional: steel strike, two screws

If the plastic click is too quiet, print `hammer-steel.3mf` and `anvil-steel.3mf` in place of the plain ones and drive
an M3 x 6 socket head screw into each. The two screw heads then hit each other. Nothing else changes.

## Print test

Same as in `BUILD.md`: train on four pulls, then 50 slow pulls, with the phone about 10 cm away. **Pass: at least 49
shots, none on release.** Then repeat after about 500 pulls to see whether the spring has weakened.

## Check results

| Check | Target | Result |
|---|---|---|
| Hammer releases per pull (2D model) | exactly 1 | 1, also with the pivots 0.3 mm too close or too far apart |
| Still releases and resets with play in the pivots (2D) | yes | yes up to 0.3 mm too close; at 0.4 mm it releases at or too near the stop |
| Pawl passes the hammer on reset (2D) | yes | yes, same range |
| Collisions through a full pull and reset (3D, 49 positions) | none | none; the spring is checked separately in 2D, next row |
| Spring through a full pull and reset (2D, bent shape, with pivot and seat play, up to 2 degrees past the stop) | trigger nose stays under the foot; nothing else touches | at least 1.2 mm of foot left; 0.5 mm or more to the housing, over 1.6 mm to other parts |
| Trigger travel to release / to the stop | handgun 8-10, rifle 5-8 mm | 7.0 / 8.9 mm |
| Peak pull | handgun 15-25, rifle 8-15 N | 13 N calculated, perhaps 15-18 N with friction |
| Slow reset: spring force over what is needed after friction | above 1 | 3.3-6.2 expected; 1.1 in the worst case tried (high friction, loose pivots, pawl strip twice as stiff). The previous spring: 1.6-3.0 and 0.5 |
| Strike energy | - | 32 mJ, close to the first design with its suggested spring |
| Release to strike | under 10 ms | under 2 ms, calculated |
| Hammer mass | under 5 g | 2.7 g |
| Highest spring strain | about 1.2% chosen as the limit | hammer arm 1.2%, return arm 1.2%, pawl strip under 0.5% |
| Gaps between moving parts | 0.3 mm | 0.3 mm or more, except where they are meant to touch between the bumper and the front wall (0.24 mm), and the seats of the anvil and spring (0.15 mm at the tightest side) |
| Overhangs past 45 degrees | none | only small ledges in the handle's pin holes, and the screw holes of the steel parts |
| Rebuilds when changed | yes | yes, with `clr_move` 0.2 and 0.4, `clr_pivot` 0.2 and 0.4, `grip_w` 34 |
| Walls on loaded parts | 3 mm | **not everywhere**: the spring arms and pawl strip are thin on purpose; the hammer's nose thins to about 1 mm at its tip |

Spring figures assume printed PETG with a stiffness of 2000 MPa. Real prints vary by perhaps a quarter either way.
CAD cannot show loudness, reset noise, feel or how long the spring lasts.

## Compared with the first design

| | First design | All-printed |
|---|---|---|
| Bought parts | 4 dowels, 5 screws, 4 nuts, 2 springs, felt | none (2 screws for the steel strike) |
| Printed pieces with handle | 6 | 9 |
| Module size | 54 x 36 x 20 mm | 62 x 39 x 20 mm |
| Click | steel on steel, likely louder and sharper | plastic on plastic, **the main thing to test** |
| Changing the pull | swap a wire spring | reprint the spring thicker or thinner |

## Changing the design

`cad/printed-module.sc` opens in SolidCraft. The spring is drawn unbent, so it overlaps the hammer and trigger slightly;
that overlap is its preload. The steel hammer and anvil are in the file too, in the same place as the plain ones. To change the side profiles or the
spring thickness (`MAIN_T`, `RET_T`), edit `cad/printed_geometry.py`, run it to check the mechanism, then:

    python cad/build.py /tmp/standin --install

That checks and exports the handgun and rifle too, since both contain this module.
