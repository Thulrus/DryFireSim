# Rifle stand-in: build guide (draft)

Status 2026-12-26: second draft of step 4 of the brief, checked in CAD, **not printed**. It now has a full-length sight rail, clip-on
sights and a fore grip. The phone holder's fit
test passed, but **wait until the handgun holds its zero before printing this.** The holder's fits are shared with the handgun and kept in
`../source/stand_in.py`, so a change there updates both props.

![Rifle stand-in](rifle.png)

## Parts

| File in `print/` | What it is | About |
|---|---|---|
| `rail-test.3mf` | 40 mm of the sight rail, for trying your rings or red dot. **Print this first** | 10 g |
| `receiver.3mf` | grip, trigger guard, seat for the click module, joints front and rear | 154 g |
| `bridge.3mf` | sight rail and upper phone jaw in one piece | 140 g |
| `stock.3mf` | joins the receiver to the butt | 85 g |
| `butt.3mf` | slides on the stock to set the length | 70 g |
| `cheek-rest.3mf` | five heights | 36 g |
| `forend.3mf` | carries the fore grip, with an M-LOK slot underneath | 40 g |
| `fore-grip.3mf` | vertical grip for the support hand | 55 g |
| `rear-sight.3mf`, `front-sight.3mf`, `sight-jaw.3mf` | clip-on sights. **Print the jaw twice** | 15 g together |
| `../shared/lower-jaw.3mf` | **same part as on the handgun** | 32 g |

Plus the click module from `../click-module/BUILD.md`, unchanged and without its test handle.

Bought: **3 M3 x 10 (bridge), 4 M3 x 14 (phone clamp and sights) and 10 M3 x 20 (joints and fore grip) socket head screws, 17 M3 nuts**, and a 2.5 mm hex key with an arm of at least 40 mm.
Do not swap the short ones: a 14 mm screw in the bridge hits the click module.

**Have an AR-15 style pistol grip, such as a Magpul MOE?** Print the other receiver instead; see "Real pistol grip" below.

## Print

PETG or PLA, 0.2 mm layers, 5 walls, 25% infill, no supports, files already the right way down. The bridge prints upside
down on its rail, so use a brim. The fore grip prints upside down and the forend on its flat underside. The largest part is
210 x 124 mm. Use bright colours.

## Assembly

1. Press 2 nuts up into the pockets under the receiver's top bar, and slide the third in from the right, ahead of them.
2. Fit the fore grip to the forend now, because the bridge will cover its screws: slide one nut into the slot at the back of the
   grip and press one up into the front plate from below. Then put 2 M3 x 20 screws down through the forend.
3. Slide the click module in from the right and push its two square pins through until they click.
4. Join the forend and the stock to the receiver. Each has a ridge that fits a groove, and 2 M3 x 20 screws from the
   left with nuts on the right. Then set the bridge on and put 3 M3 x 10 screws down through the holes in the rail.
5. Lay the butt on the stock's ledge, choose the length, and fit 2 M3 x 20 screws from the right, 4 holes apart.
6. Do the same with the cheek rest at the height you want.
7. Fit the lower jaw and phone as in `../handgun/BUILD.md`.

8. Put the sights on the rail, one near each end, with the rib in a rail slot. Hook the fixed side on, then tighten the jaw's M3 x 14
   screw into the nut in the sight. Leave them off if you use a scope or red dot.

## Rail and fore grip

- **Rail:** 180 mm of full-width Picatinny with 17 slots, for rings, a red dot or a one-piece mount. It stops at the phone's crossbar,
  which is level with the top of the rail, so a longer mount or scope can reach over it. Three screw holes pass through the rail.
- **It is plastic.** Tighten mounts gently, well below the torque printed on them, and use ones with a wide clamp. Check that the
  scope focuses at your viewing distance before buying a mount: many cannot at 3 m.
- **Another fore grip:** the slot under the forend takes a short vertical M-LOK grip with standard T-nuts, in place of the printed one.
  The holes in the forend's sides show whether the nuts have turned. Tighten to at most 1.7 Nm. Its base must fit in the 60 mm of flat
  underside, and long angled grips will not. There is about 12 mm between the knuckles and the phone holder with the printed grip.

## Real pistol grip

`print/ar-grip/ar-receiver.3mf` replaces `receiver.3mf` and takes a bought AR-15 style grip in place of the printed one. Every other
part, and the click module, stays the same. It uses about half the plastic of the normal receiver.

![Rifle with a bought pistol grip](rifle-ar.png)

**Print `../shared/ar-grip-test.3mf` first** (about 6 g, no supports). It is the mount alone. The grip should slide on by hand, sit
flat on the sloped face, and the screw should line up.

- **Bolt:** 1 M5 x 20 screw, 1 M5 washer no wider than 10 mm and 1 M5 nut. A 1/4-28 nut is too wide to fit in the mount.
- **Or the grip's own 1/4-28 screw,** up to the usual 1 inch (25.4 mm) long. The click module has a notch underneath for its tip. **This needs the click
  module from 2026-12-27 or later**; with an older one, use at most 3/4 inch (19 mm). It cuts its own thread in the plastic, so turn it in slowly and
  keep it straight. The M5 bolt is stronger and can be taken out again and again.
- **Print the receiver with supports, but only under the mount,** the thin block in the middle of the grip area. It starts 10 mm above
  the bed. Paint them on in the slicer, then scrape that side clean so the grip slides on.

To fit it: push the M5 nut into the slot in the side of the mount, slide the grip on, then put the screw with its washer up through the
inside of the grip. Push the grip forward and up while tightening. Stop when it is firm.

From the back of the grip to the trigger is about 67 mm, against 64 mm with the printed grip.

| Check | Result |
|---|---|
| Two CAD models of Magpul-pattern grips on the mount | both fit: 0.3-0.6 mm clear all round, 0.1 mm a side in the slot, screw lined up |
| Trigger pulled fully, to the post behind it | 1.7 mm |
| Collisions with the rest of the rifle | none |
| 1 inch grip screw and the click module | clear, if the grip is at least 1 mm thick under the screw head |

Not every grip was checked. Ones with extra material in front, meant to fill the gap behind the trigger guard, may touch the
post there. The post starts 32 mm ahead of the back of the grip's slot, which you can measure on yours before printing.

## Settings

- **Length, butt to trigger:** 315 to 355 mm in steps of 10 (`lop` in the CAD file is 5 mm more, as the trigger moved back).
- **Cheek rest:** 68 to 36 mm below the clip-on sights, in steps of 8. Use the high settings for a scope or red dot.
- **Sight line above an assumed lens, 18 mm from both edges:** 53-57 mm with the clip-on sights, which are 22 mm above the
  rail. For a scope or red dot, use its own height above the rail plus 31-35 mm. Sideways: 52-67 mm, as in the handgun guide. Measure these on your phone.

## Check results

| Check | Target | Result |
|---|---|---|
| Collisions | none | none at five combinations covering the smallest and largest phones, 320 and 360 mm length, lowest and highest cheek rest |
| Camera view, 45 degrees | clear | clear. At 60 degrees one pad just touches the view with the smallest phone |
| Phone below the sight line | 10 mm | at least 34 mm |
| Room beside the rail for clamps | - | clear for 12 mm below its top, along its whole length |
| Hand on the fore grip, with 20 mm for fingers in front and 30 mm for the palm behind | clear | clear of the phone holder and trigger guard |
| Bending, phone to sights | 0.5 mrad | about 0.3 mrad for the phone's whole weight, 0.5 at worst, by hand calculation on the first draft. Not redone: the beam is as deep, and solid where it had a groove |
| Bridge length | up to 210 mm | 210 mm, with up to 150 mm between peep and post |
| Trigger travel and pull | 5-8 mm, 8-15 N | 7.0 mm to release; about 14-17 N with friction, so **slightly heavy** |
| Mass with a 240 g phone | - | about 920 g, balancing about 20 mm ahead of the trigger face, estimated |
| Overhangs past 45 degrees | none | short bridges only: rail slots, T-nut room (14 mm), screw and nut recesses |
| Walls on loaded parts | 3 mm | met except beside screw, nut and pin recesses (1.2-1.5 mm) and the rail's edges |
| Sight rail | MIL-STD-1913 | drawn from the standard's figures 1 and 2, 0.1 mm under size |

Not provable in CAD: comfort, how solid the joints feel, whether a sight clamps well on a printed rail, and whether the
zero holds, above all with a heavy scope.

## Safety

As for the handgun: nothing can hold or fire a cartridge, but the outline can be mistaken for a gun. Use bright colours,
keep it indoors, and never carry or show it in public.

## Changing the design

Edit `../source/rifle.py`, or `../source/stand_in.py` for anything shared with the handgun, then:

    python source/build.py /tmp/standin --install      # in the stand-in folder

`lop`, `cheek_up` and the phone sizes are parameters in `rifle.sc`. Hole, nut and phone holder sizes are in
`../source/stand_in.py`; rebuild the handgun as well after changing them.
