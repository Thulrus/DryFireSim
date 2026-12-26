# Rifle stand-in: build guide (draft)

Status 2026-12-26: complete first draft of step 4 of the brief, checked in CAD, **not printed**. The phone holder's fit
test passed, but **wait until the handgun holds its zero before printing this.** The holder's fits are shared with the handgun and kept in
`cad/stand_in.py`, so a change there updates both props.

![Rifle stand-in](cad/rifle.png)

## Parts

| File in `print/rifle/` | What it is | About |
|---|---|---|
| `receiver.3mf` | grip, trigger guard, seat for the click module, joints front and rear | 154 g |
| `bridge.3mf` | sight rail, peep, front post and upper phone jaw in one piece | 145 g |
| `stock.3mf` | joins the receiver to the butt | 85 g |
| `butt.3mf` | slides on the stock to set the length | 70 g |
| `cheek-rest.3mf` | five heights | 36 g |
| `forend.3mf` | for the support hand, flat underneath | 38 g |
| `print/handgun/lower-jaw.3mf` | **same part as on the handgun** | 32 g |

Plus the click module from `BUILD-PRINTED.md`, unchanged and without its test handle.

Bought: **3 M3 x 10 (bridge), 2 M3 x 14 (phone clamp) and 8 M3 x 20 (joints) socket head screws, 13 M3 nuts**, and a 2.5 mm hex key with an arm of at least 40 mm.
Do not swap the short ones: a 14 mm screw in the bridge hits the click module.

## Print

PETG or PLA, 0.2 mm layers, 5 walls, 25% infill, no supports, files already the right way down. The bridge prints upside
down, so use a brim. The largest part is 210 x 124 mm. Use bright colours.

## Assembly

1. Press 2 nuts up into the pockets under the receiver's top bar, and slide the third in from the right, ahead of them.
2. Put 3 M3 x 10 screws down through the holes in the bridge's top groove and tighten.
3. Slide the click module in from the right and push its two square pins through until they click.
4. Join the forend and the stock to the receiver. Each has a ridge that fits a groove, and 2 M3 x 20 screws from the
   left with nuts on the right.
5. Lay the butt on the stock's ledge, choose the length, and fit 2 M3 x 20 screws from the right, 4 holes apart.
6. Do the same with the cheek rest at the height you want.
7. Fit the lower jaw and phone as in `BUILD-HANDGUN.md`.

## Settings

- **Length, butt to trigger:** 320 to 360 mm in steps of 10.
- **Cheek rest:** 42 to 10 mm below the built-in sights, in steps of 8. Use the high settings for a red dot.
- **Sight line above an assumed lens, 18 mm from both edges:** 28-31 mm with the built-in sights. A red dot adds its own
  height above the rail plus 3.5 mm. Sideways: 52-67 mm, as in the handgun guide. Measure these on your phone.

## Check results

| Check | Target | Result |
|---|---|---|
| Collisions | none | none at five combinations covering the smallest and largest phones, 320 and 360 mm length, lowest and highest cheek rest |
| Camera view, 45 degrees | clear | clear. At 60 degrees one pad just touches the view with the smallest phone |
| Phone below the sight line | 10 mm | at least 10.2 mm |
| Bending, phone to sights | 0.5 mrad | about 0.3 mrad for the phone's whole weight, 0.5 at worst, by hand calculation |
| Bridge length | up to 210 mm | 210 mm, with about 190 mm between peep and post |
| Trigger travel and pull | 5-8 mm, 8-15 N | 7.0 mm to release; about 15-18 N with friction since the stronger return spring, so **slightly heavy** |
| Mass with a 240 g phone | - | about 850 g, balancing 9 mm ahead of the trigger face |
| Overhangs past 45 degrees | none | short bridges only: sight groove floor, rail slots, screw and nut recesses |
| Walls on loaded parts | 3 mm | met except beside screw, nut and pin recesses (1.2-1.5 mm) and the rail's edges |
| Sight rail | MIL-STD-1913 | drawn from the standard's figures 1 and 2, 0.1 mm under size. A groove for the built-in sights runs through its top |

Not provable in CAD: comfort, how solid the joints feel, whether a sight clamps well on a printed rail, and whether the
zero holds. The built-in sights are blocked while a sight is on the rail.

## Safety

As for the handgun: nothing can hold or fire a cartridge, but the outline can be mistaken for a gun. Use bright colours,
keep it indoors, and never carry or show it in public.

## Changing the design

Edit `cad/rifle.py`, or `cad/stand_in.py` for anything shared with the handgun, then:

    python cad/build.py /tmp/standin --install

`lop`, `cheek_up` and the phone sizes are parameters in `cad/rifle.sc`. Hole, nut and phone holder sizes are in
`cad/stand_in.py`; rebuild the handgun as well after changing them.
