# Universal clamp: build guide

Status 2026-12-26: first design, checked in CAD, **not printed yet**. A small vise that holds the phone under an airsoft gun,
a toy blaster, a length of pipe or anything else you can aim. It works by itself; the click module and the props are not needed.
If the object has a Picatinny rail or M-LOK slot, the lighter mounts in `../mounts/BUILD.md` suit it better.

![Clamp on a 30 mm bar](clamp.png)

## What it fits

| | Range |
|---|---|
| Round objects (barrels, tubes) | 14 to 56 mm |
| Flat-sided objects (rails, handguards, frames) | up to about 58 mm wide, with 2 mm rubber on each jaw |
| Phones, with case | 140-170 x 65-82 x 7-14 mm, as on the handgun |

It needs about 45 mm of clear length, with nothing hanging down where the phone goes.

## Parts

| File | What it is |
|---|---|
| `print/body.3mf` | vise, upper phone jaw and column in one piece |
| `print/jaw.3mf` | moving jaw |
| `print/screw.3mf`, `nut.3mf` | the big printed screw and its nut |
| `../shared/lower-jaw.3mf` | clamps the phone. **The same part as on the handgun**, so one already printed fits |

Also needed: 2 M3 x 14 socket head screws, 2 M3 nuts, a 2.5 mm hex key, thin rubber (bicycle inner tube, 1-2 mm)
with double-sided tape, and about 50 cm of cord.

## Print

PETG or PLA, 0.2 mm layers, 5 walls, 25% infill, no supports. The files are the right way down. The body lies on its back, so
the layers run along the arms. Use a brim on the screw, which stands on its knob.

**Print `screw` and `nut` first.** The nut should run the whole length by hand. If it is tight, work it back and forth a few
times. If it still binds, raise `thr` in `../source/clamp.py` from 0.25 to 0.3 mm.

## Assembly

1. Tape rubber into both V-shaped jaws, over the edges too, and on the four phone pads. **Do not skip this**: it protects the
   object and stops the clamp from slipping.
2. Drop the nut into the slot in the thick arm. Turn the screw in from outside until its tip sticks out about 10 mm inside the
   vise.
3. Hold the moving jaw behind the vise (the side the phone screen faces), against the thick arm, with its pocket toward the screw.
   Slide it forward over the screw's tip until it stops, then turn the screw in a little. The ridge on the vise floor now
   keeps the jaw on. To take it off, open the jaws all the way.
4. Fit the lower jaw and phone as in steps 4 and 5 of `../handgun/BUILD.md`.

## Use

1. **Make it safe first.** Airsoft: magazine out, chamber cleared, battery or gas out. Blaster: no darts. Real firearm: unloaded and
   checked, no ammunition in the room. Take the clamp off before any live fire.
2. Clamp near the front, on a part that does not move, with the object pointing the same way as the camera. Up to 30 cm of
   barrel ahead of the phone should stay out of the way at 3 m. Leave the trigger, controls and slide free.
3. Tighten with your fingertips only, until the clamp no longer twists by hand. Thin plastic shells can crack, so stop if one flexes.
4. Tie the cord through the hole in the body and round the object, in case the clamp slips.
5. Zero in the app, and again whenever the clamp or phone has moved.

The clamp can also go on sideways or upside down, if the space below is taken. The app measures tilt from the zero, so this
does not matter to it. Keep the phone clear of your line of sight.

Under Setup > Advanced, enter how far the sights are above and to the right of the camera. The middle of a round object is
about 64 mm above the lens, plus the height of the sights above that. The app accepts up to 150 mm. The app listens for a click:
train it on your trigger, since a quiet one may not be heard.

## Print test

1. Twist and tug the clamp on the object. It should not creep.
2. Zero, dry-fire 20 times, then check the zero again.
3. Set the object down, pick it up, tap it a few times and check again.
4. Leave it clamped for an hour and check that the knob is still tight, because rubber and plastic relax.

## Check results

| Check | Result |
|---|---|
| Collisions, jaws 2, 32 and 62 mm apart | none |
| Bars of 14, 25, 41 and 56 mm | held by the jaws, clear of everything else |
| Phones, all four extremes of width and thickness, and 165 x 78 x 9.5 | fit, no collisions |
| Camera view, 45 degrees | clear with the assumed lens, 18 mm from both edges |
| Camera view, 60 degrees (preferred) | the body's front edge cuts slightly into it with thin phones |
| Thread play | at least 0.2 mm along the screw |
| Overhangs past 45 degrees | thread flanks (60 degrees, 1.6 mm deep), and short bridges in the screw slot and hole roof |
| Stress in the arms and floor, by hand calculation | about 10 MPa at 250 N, a firm fingertip grip; about 25 MPa at 600 N |
| Bed | largest part 154 x 142 mm, 41 mm tall |
| Weight | about 200 g without the phone, estimated |

Not provable in CAD: grip, whether the zero holds, how the thread prints, and how the extra 440 g or so at the front feels.

## Changing the design

Edit `../source/clamp.py`, then run `python source/build.py /tmp/standin --only clamp --install` in the stand-in folder. In SolidCraft, `gap` opens the jaws.
