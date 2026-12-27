# Handgun stand-in: build guide

Status 2026-12-26: steps 2 and 3 of the brief together. Checked in CAD; `fit-test` and `lower-jaw`
are printed and fit well, the rest is **not printed yet**. It uses the click module from
`../click-module/BUILD.md` as it is, and replaces the test handle, so `handle.3mf` is not needed.

![Handgun stand-in](handgun.png)

## Parts

| File in `print/` | What it is | About |
|---|---|---|
| `fit-test.3mf` | short copy of the phone holder's column, for trying the fit | 15 g |
| `../shared/lower-jaw.3mf` | slides up to clamp the phone | 32 g |
| `bridge.3mf` | sights, upper phone jaw and column in one piece | 87 g |
| `frame.3mf` | grip, trigger guard and seat for the click module | 121 g |
| `ar-grip/ar-frame.3mf` | **instead of `frame.3mf`**, for a bought AR-15 style grip; see "Real pistol grip" | 47 g |
| `weight-cover.3mf` | optional, closes the pocket low in the grip | 4 g |

Bought: **3 M3 x 10 (bridge) and 2 M3 x 14 (phone clamp) socket head screws, 5 M3 nuts**, and a 2.5 mm hex key. Do not
swap them: a 14 mm screw in the bridge hits the click module. For the weight cover, 2 more M3 x 10 screws, no nuts.
Thin rubber (bicycle tube, rubber band or grip tape) on the four phone pads is optional but recommended.

## Print

PETG or PLA, 0.2 mm layers, 5 walls, 25% infill, no supports. The files are the right way down: the bridge prints upside
down on its flat top, so use a brim. Use a bright colour.

**Print `fit-test` and `lower-jaw` first.** The column should slide through the jaw by hand, and the nuts should slide
down the channel without turning. If not, stop there: the bridge uses the same sizes (`M3` and `NUT` in `../source/stand_in.py`).

## Assembly

1. Press 3 nuts up into the pockets under the top bar of the frame.
2. Set the bridge on the frame and put the 3 M3 x 10 screws down through the groove between the sights. Tighten.
3. Slide the click module into the frame from the right. Push its two square pins through until they click.
4. Start 2 nuts on the 2 M3 x 14 clamp screws, just a turn or two, through the back of the lower jaw. Slide the jaw onto the
   column from below, with the nuts in the channel.
5. Put the phone in sideways with its screen toward you. Slide it left or right until no pad presses a side button or
   blocks the microphone or camera. Squeeze the jaw up firmly and tighten both clamp screws.
6. Turn the prop over above a bed or cushion to check that the phone is held.

The hex key's short end reaches the clamp screws through the 25 mm gap in front of the trigger guard.

## Real pistol grip

`print/ar-grip/ar-frame.3mf` takes a bought AR-15 style grip, such as a Magpul MOE, in place of the printed one. The bridge, lower jaw and click
module stay the same. There is no weight pocket; a hollow grip can hold some weight instead.

![Handgun with a bought pistol grip](handgun-ar.png)

**Print `../shared/ar-grip-test.3mf` first** to try the grip on. The mount is the same as on the rifle, so the bolt, the supports under the mount and the
fitting steps are in "Real pistol grip" in `../rifle/BUILD.md`. It needs the click module from 2026-12-27 or later.

These grips are raked more than the printed one. From the back of the grip to
the trigger is about 67 mm, against 64 mm with the printed grip.

## In the app

Zero after fitting the phone, and again whenever it has been moved. Under Setup > Advanced, enter how far the sight line
is above and to the right of the camera. Measure this on your phone; the figures below assume a lens 18 mm from both edges.

| Phone | Sight line above the lens | Sideways |
|---|---|---|
| 165 x 78 x 9.5 mm | 29 mm | 64 mm |
| 140 x 65 x 7 mm | 28 mm | 52 mm |
| 170 x 82 x 14 mm | 31 mm | 67 mm |

Sideways is negative when the lens is to the right of the sights as you hold it, positive when it is to the left.

## Print test

1. Zero, then dry-fire 20 times and check the zero again.
2. Take the phone out, put it back in the same place, and see how far the zero has moved.
3. Set the prop down, pick it up and tap it a few times, then check the zero again.

## Check results

| Check | Target | Result |
|---|---|---|
| Phones fit, no collisions | 140-170 x 65-82 x 7-14 mm | pass at all four extremes of width and thickness, and at 165 x 78 x 9.5 |
| Camera view, 45 degrees | clear | clear with the assumed lens. At 60 degrees, one pad just touches the edge of the view (0.2 mm3) for the smallest phone |
| Phone below the sight line | 10 mm | 10.2-13 mm |
| Lens and sight line parallel | 2 degrees | parallel as drawn |
| Bending, phone to sights | 2 mrad | about 0.8 mrad for the phone's whole weight, by hand calculation |
| Sight radius | 150 mm | 150 mm, back of the rear sight to back of the front post |
| Phone ahead of trigger | 60-100 mm | 84 mm |
| Reach, back of grip to trigger | 70 mm | 64 mm since 2026-12-27, at the owner's request; it was 70 |
| Finger room, trigger to the front of the guard | - | 20 mm; it was 15 |
| Trigger guard opening | 30 x 25 mm | 37 x 26 mm at its lowest |
| Mass with a 240 g phone | - | about 530 g, balancing 38 mm ahead of the trigger face |
| Same with 100 g in the grip | - | about 630 g, balancing 22 mm ahead |
| With a bought grip of about 90 g, assumed | - | about 550 g, balancing 34 mm ahead |
| Bed | 256 x 256 mm | largest part 168 x 124 mm, 102 mm tall |
| Overhangs past 45 degrees | none | short bridges only: the 3 mm wide floor of the sight groove, screw heads, nut pockets, pin catches |
| Trigger pull | 15-25 N | about 14-17 N with friction, with the low-friction module; not measured |
| Walls on loaded parts | 3 mm | met except beside slots, nuts and pin catches (1-1.5 mm) and behind the clamp screw tips (2 mm) |

Not provable in CAD: grip on the phone, zero after refitting, comfort, and whether the app hears the click. The click
tested poorly with the app at first; the detector has since been rewritten (see `../STATUS.md`). If the sound has to change, only the click module needs replacing.

## Safety

This is a training prop with nothing that could hold or fire a cartridge. From a distance its outline can still be mistaken
for a gun. Print it in bright colours, keep it indoors, and never carry or show it in public.

## Changing the design

Edit `../source/handgun.py`, or `../source/stand_in.py` for anything shared with the rifle, then:

    python source/build.py /tmp/standin --install      # in the stand-in folder

In SolidCraft, `phone_l`, `phone_w` and `phone_t` move the jaw and the reference phone to suit another phone.
