# Click module: build guide

Status 2026-12-27: **low-friction redesign, checked in CAD, not printed yet.** No bought parts. The version before it worked with the
cover off but much worse with it on. Overall progress is in `../STATUS.md`; an older design with steel pins is in `../steel-pin-module/`.

![The module with the cover off, and the inside of the cover](click-module.png)

## What changed on 2026-12-27

Before, the trigger, hammer and spring filled the housing to within 0.3 mm a side, so with the cover on their whole sides could rub, far
out from the pivots where friction holds them back most.

| | Before | Now |
|---|---|---|
| Trigger and hammer width | 13.0 mm | 10.8 mm |
| Gap to the side walls | 0.3 mm | 1.4 mm |
| What they can rub on | the whole wall, up to 17 mm from the pivot | raised rings round the posts, at most 4.8 mm from it |
| Play between the rings | - | 0.4 mm a side |
| Spring width; gap beside its arms | 13.0; 0.3 mm | 11.6; 1.0 mm. Only the thick end is held, between two pads |
| Pressing on the cover | could pinch the parts | the cover lands on a step on each post, which keeps at least 0.6 mm of play |
| Trigger face | - | 5.5 mm further back: shorter reach, more finger room in the guard |
| End of the pull | the trigger stopped inside the housing, at about 11 mm | its rear lands on the housing's front lip, at 9.7 mm |
| Bottom of the housing | flat | notch for the tip of a 1 inch pistol grip screw |

The rings work as built-in washers. They are on the housing because the trigger and hammer print flat on their sides, where a ring underneath
would need supports. The spring's lower arm is 0.1 mm thicker, so the narrower spring strikes about as hard.

**Print again: tray, cover, trigger, hammer and spring.** Old and new ones do not mix. The anvil, push pins and handle have not changed, and the
module still fits the same handgun and rifle.

## How it works

The trigger (blue), its folding pawl and a small front bumper are one print. Pulling the trigger lifts the pawl, which
turns the hammer (red). After about 7 mm the hammer slips off and its lower end hits the anvil (yellow, bottom).
The green part does the work of both springs: the lower arm drives the hammer, the upper one returns the trigger.

Printed springs weaken mainly when they are left bent. These are only slightly bent at rest (0.3% strain in the lower arm, 0.5% in the upper) and bend
fully only during a pull (up to 1.2%). The spring and the anvil are separate parts, so they can be replaced.

## Print

PETG, 0.4 mm nozzle, no supports, files already the right way down. **Do not use PLA for the spring or trigger**: it is
stiffer, creeps more and is likely to crack.

| File in `print/` | Settings |
|---|---|
| `spring.3mf`, `trigger.3mf` | 0.16-0.2 mm layers, 100% infill, walls only (8 or more), slow |
| `hammer.3mf`, `anvil.3mf`, `pins-x2.3mf` (print twice) | 0.2 mm layers, 100% infill |
| `tray.3mf`, `cover.3mf`, `test-handle/handle.3mf` | 0.2 mm layers, 4 walls, 40% infill. The handle is only for testing without the handgun or rifle |

The strip that holds the pawl is 0.8 mm thick. Check in the slicer that it comes out as two solid lines, and that the
gap under the pawl stays open.

## Assembly

Scrape any burrs off the rings and off the edges of the trigger, hammer and spring first.

1. Fold the pawl up and down a few times to check it is free. Test that the trigger and hammer turn freely on the posts;
   if not, open their holes with a 6.6 mm drill (6.5 mm is close enough).
2. Lay the tray flat with its posts up. Slide the anvil into its slot, hook at the rear.
3. Drop the hammer on the rear post, head down against the anvil.
4. Drop the trigger on the front post, with the pawl's tip under the hammer's nose.
5. Slide the spring's thick end into the rear pocket while lifting the lower arm onto the hammer and the upper arm onto
   the trigger. Both press lightly.
6. Fit the cover over the thin ends of the posts. **Before going on, hold it shut and work the trigger.** It should feel the same as with the cover
   off, and the trigger and hammer should slide sideways a little. If not, see below. Then put the module on the handle, and push the two square pins through until they click.
   To remove a pin, squeeze its two ends together from the left side. The pins also hold the cover on, so keep the
   module together with your hand when you take it off the handle.

**If it is still stiffer with the cover on,** take the cover off and look for shiny marks:

| Marks | Try |
|---|---|
| on the rings | sand the two rings on the cover a little; a drop of silicone grease or candle wax there helps too |
| on the side of the spring's arms or the walls | check that the spring's thick end is fully down on its pad and sits square |
| on the edge of the trigger or hammer | the part leans too much: the post is undersized, or the hole is worn or too large |

## Optional: steel strike, two screws

If the plastic click is too quiet, print the two parts in `print/steel-strike/` in place of the plain ones and drive
an M3 x 6 socket head screw into each. The two screw heads then hit each other. Nothing else changes.

## Print test

First, with the cover on, make 20 very slow pulls and releases. **Pass: the trigger returns every time.** Then train the app on four pulls and
do 50 slow pulls, with the phone about 10 cm away. **Pass: at least 49 shots, none on release.** The trigger now stops
soon after the click; if the app rejects clicks, stick 0.5 mm felt on the lip where the trigger lands and train again. Then repeat after about 500 pulls to see whether the spring has weakened.

## Check results

| Check | Target | Result |
|---|---|---|
| Hammer releases per pull (2D model) | exactly 1 | 1, also with the pivots 0.3 mm too close or too far apart |
| Still releases and resets with play in the pivots (2D) | yes | yes up to 0.3 mm too close; at 0.4 mm it releases at or too near the stop |
| Pawl passes the hammer on reset (2D) | yes | yes, same range |
| Collisions through a full pull and reset (3D, 49 positions) | none | none; the spring is checked separately in 2D, next row |
| Spring through a full pull and reset (2D, bent shape, with pivot and seat play, up to 2 degrees past the stop) | trigger nose stays under the foot; nothing else touches | at least 1.2 mm of foot left; 0.5 mm or more to the housing, over 1.6 mm to other parts |
| Trigger travel to release / to the stop | handgun 8-10, rifle 5-8 mm | 7.0 / 9.7 mm. With play the stop is 1.0 degree earlier or 0.9 later, always after the reset point used in the checks |
| Trigger at its stop, to the grip behind it | clear | 2.3 mm to the printed grip, 1.7 mm to the post in front of a bought one |
| Peak pull | handgun 15-25, rifle 8-15 N | 12 N calculated, perhaps 14-17 N with friction |
| Slow reset: spring force over what is needed after friction | above 1 | 3.5-6.6 expected; 1.2 in the worst case tried (high friction, loose pivots, pawl strip twice as stiff). Rubbing on the sides is not included |
| Leaning as far as the play on the posts allows | off the walls | 0.21 mm left at the trigger, 0.43 mm at the hammer |
| Pushed sideways (3D) | touches only the rings | yes, trigger and hammer, both sides |
| 1 inch grip screw, rifle with a bought grip | clear | clear; the wall above the notch is 1.2 mm thick |
| Strike energy | - | 31 mJ, close to the first design with its suggested spring |
| Release to strike | under 10 ms | under 2 ms, calculated |
| Hammer mass | under 5 g | 2.2 g |
| Highest spring strain | about 1.2% chosen as the limit | hammer arm 1.22%, return arm 1.2%, pawl strip under 0.5% |
| Gaps between moving parts | 0.3 mm | 0.3 mm or more, except where they are meant to touch between the bumper and the front wall (0.24 mm), and the seats of the anvil and spring (0.15 mm at the tightest side) |
| Overhangs past 45 degrees | none | only small ledges in the handle's pin holes, and the screw holes of the steel parts |
| Rebuilds when changed | yes | yes, with `clr_move` 0.3 and 0.5, `clr_pivot` 0.2 and 0.4, `grip_w` 34 |
| Walls on loaded parts | 3 mm | **not everywhere**: the spring arms and pawl strip are thin on purpose; the hammer's nose thins to about 1 mm at its tip, and the trigger blade is about 3 to 4 mm thick (about 10 MPa at a hard 30 N pull on its tip, by hand calculation) |

Spring figures assume printed PETG with a stiffness of 2000 MPa. Real prints vary by perhaps a quarter either way.
CAD cannot show loudness, reset noise, feel or how long the spring lasts.

## Compared with the steel-pin module

| | Steel pins | This one |
|---|---|---|
| Bought parts | 4 dowels, 5 screws, 4 nuts, 2 springs, felt | none (2 screws for the steel strike) |
| Printed pieces with handle | 6 | 9 |
| Module size | 54 x 36 x 20 mm | 62 x 39 x 20 mm |
| Click | steel on steel, likely louder and sharper | plastic on plastic, **the main thing to test** |
| Changing the pull | swap a wire spring | reprint the spring thicker or thinner |

## Changing the design

`click-module.sc` opens in SolidCraft. The spring is drawn unbent, so it overlaps the hammer and trigger slightly;
that overlap is its preload. The steel hammer and anvil are in the file too, in the same place as the plain ones. To change the side profiles or the
spring thickness (`MAIN_T`, `RET_T`), edit `../source/click_geometry.py`, run it to check the mechanism, then:

    python source/build.py /tmp/standin --only click-module      # in the stand-in folder: a quick check
    python source/build.py /tmp/standin --install

The second one checks and exports the handgun and rifle too, since both contain this module.

## Earlier fixes

These came from printing the first versions, and still apply.

- **Fits:** 0.15 mm a side was too tight for holes on posts, so nothing went on. Posts have 0.3 mm a side, and holes have chamfered ends.
- **Stuck at the end of a pull:** the nose on top of the trigger slipped out in front of the foot of the upper spring arm. The foot is now 1.0 mm
  longer, with a ramp.
- **Slow resets failed about half the time:** the upper arm is thicker (4.2 mm, was 3.8) and pressed further at rest (2.0 mm, was 1.2).
