# DryFireSim stand-ins: design brief

For the agent designing these in SolidCraft. This describes what to build and why; the shapes are yours to choose.
Progress is in `STATUS.md`; this page is the original requirements. Numbers marked *(app)* come from the app's code or geometry and are firm. The
rest are starting points: change them if you have a reason, and say so.

## Goal

Two 3D-printed training props, a **handgun** and a **rifle**, that replace a real gun when using DryFireSim. Each
one holds a phone, gives the shooter something to aim with, and makes a sharp click when the trigger is pulled.

They need the right feel in the hands, not the right look. An open frame with a grip, a trigger, sights and a phone
is ideal.

## How the app uses them

- The phone's **rear camera** watches markers on a computer monitor, usually about 3 m away, and works out where the
  prop points. The user zeroes once on a dot, so exact alignment is not needed, but **the phone must not shift
  relative to the sights afterwards**.
- The phone's **microphone** hears the click. The app then uses the aim from 30 ms before it.
- The phone's screen shows Fire, Zero, Mic and Setup buttons, so it should face the shooter.

## Safety rules (must hold)

1. It can never be a firearm: no barrel, bore, chamber, magazine well, firing pin or any tube along the aiming line.
   Nothing may hold a cartridge or accept a firearm part. The exceptions, agreed with the owner, are a standard rail for sights and
   standard mounts for a fore grip or pistol grip. The receiver stays solid: no room for a trigger group, bolt or magazine.
2. It must be obviously not a gun at a glance: open, skeletal shape and bright filament (orange, yellow or blue).
   Do not copy a real model's outline.
3. No sharp edges or pinch points. The spring and hammer sit inside a closed cover.

## Shared parts

Design these three once and use them in both props.

### 1. Click module

A small cartridge, about 45 x 30 x 20 mm, held by two screws, so it can be tuned or replaced by itself.

Suggested mechanism: pulling the trigger pushes back a small spring-loaded hammer until it slips off and strikes a
hard anvil. When the trigger is released, its tip flexes or pivots back past the hammer. No cocking needed.

| Requirement | Target | Why |
|---|---|---|
| Clicks per pull | exactly 1 | each click is a shot |
| Loudness | far louder than handling noise at the phone | the app needs 4x the room's usual peaks *(app)* |
| Start of sound | sudden, no scraping or creaking before it | must be 5x the level of the 25 ms before it *(app)* |
| End of sound | below 18% of its peak within 40 ms, no ringing or rattle | longer sounds are rejected *(app)* |
| **Trigger reset** | **silent if possible, under 20% of the click's peak** | training teaches the app the strike, and the reset is ignored only if it sounds different; untrained, a loud reset more than 0.32 s later counts as a second shot *(app)* |
| Release to strike | under 10 ms | keeps the 30 ms look-back valid *(app)* |
| Moving mass | under 5 g, striking along the aiming line | less jolt to the aim |
| Repeatability | same sound every time | the app is trained on four pulls |
| Life | 5,000 pulls, spring replaceable | normal practice use |

- Return the trigger with its own light spring, and land it on a soft bumper (felt or TPU).
- Prefer a metal-on-hard-plastic or metal-on-metal strike, such as a screw head on a steel washer.
- Use a real spring for the hammer. Printed plastic springs lose force over time.
- Snap-action microswitches are tempting, but they usually click on reset too.

### 2. Phone cradle

- The phone sits **across** the aiming line in landscape: rear camera facing the target, screen facing the shooter.
- It is the **frontmost part** of the prop. Nothing may enter a cone of 45 degrees around the lens axis (60
  preferred, for ultrawide cameras).
- Hold the phone by its edges. Lens position varies by phone, so leave the back open except for edge lips no more
  than 4 mm wide.
- The lens axis must be parallel to the sight line within 2 degrees.
- Adjustable for phones 140-170 mm long, 65-82 mm wide and 7-14 mm thick (with case). Avoid pressing side buttons.
- The phone's top edge sits at least 10 mm below the sight line.
- Do not cover the microphone, usually on a short edge. Give the click a solid path and an open-air path to it.
- Firm clamping with a screw or cam plus thin grip pads. Rubber bands or springs alone will let it move.
- A phone weighs up to about 240 g and must not fall out if the prop is turned upside down or bumped.

### 3. Sights and stiffness

- Simple post front sight and notch rear sight (post 3.0 mm wide, notch 3.6 mm). On the rifle, a rear peep instead.
- Put the sights and the phone cradle on **one rigid part**, the *bridge*. Flex anywhere else does no harm, because
  the camera and sights still move together.
- At 3 m, 1 mrad is 3 mm on the screen, and 0.1 mm of slip across a 100 mm mount is already 1 mrad.
  Under normal handling, hold the phone-to-sight angle within **0.5 mrad on the rifle and 2 mrad on the handgun**.

## Handgun

| Item | Starting value |
|---|---|
| Grip | 50 mm front to back, 30 mm wide, 100 mm tall, raked 18 degrees |
| Trigger reach, back of grip to trigger face | 70 mm (64 mm since 2026-12-27, at the owner's request) |
| Trigger | 8-10 mm travel, 15-25 N pull |
| Trigger guard opening | at least 30 x 25 mm |
| Sight radius | 150 mm |
| Phone, ahead of trigger | 60-100 mm, as close as a two-handed grip allows |
| Printed parts | about 5, plus the click module |

The phone makes it front-heavy. Keep it close, leave room for the support hand's fingers, and add a pocket low in
the grip for optional weight (washers or coins).

## Rifle

| Item | Starting value |
|---|---|
| Length of pull, butt to trigger | 340 mm, adjustable 320-360 mm |
| Trigger | 5-8 mm travel, 8-15 N pull |
| Pistol grip | same shape as the handgun grip if possible |
| Cheek rest | adjustable height, so the eye lines up with the sights |
| Support-hand grip | behind the phone, clear of the camera |
| Bridge | one part up to 210 mm long, with phone cradle, sights and rail |
| Sight rail | at least 150 mm of solid Picatinny (MIL-STD-1913), for rings, a red dot or a one-piece mount; many scopes cannot focus at 3 m |
| Printed parts | about 8, plus the click module |

- Join the long sections with keyed joints and through-bolts, not glue.
- A flat underside so it can rest on a bag or bipod is a bonus.
- If an all-printed body is too flexible or uses too much plastic, offer a version around a bought 20 x 20 mm
  aluminium extrusion.

## Printing

- Assumed printer: 220 x 220 x 250 mm bed, 0.4 mm nozzle, PLA or PETG. TPU only for optional pads.
- Walls at least 3 mm on loaded parts. Avoid supports; no unsupported overhang past 45 degrees.
- Orient the grip and trigger so layers are not pulled apart in use.
- Clearances per side: 0.3 mm for moving parts, 0.15 mm for snug fits. Make both parameters.
- Hardware: M3 screws and nuts, M3 washers, common compression springs. List every bought part with its size.
- Usable in either hand.

## Model setup

- Millimetres. X right, **Y forward toward the screen**, Z up. Origin at the centre of the trigger face, at rest, as first drawn. The face is now 5.5 mm behind it.
- Drive the design from named parameters: phone length, width and thickness, clearances, trigger reach, length of pull.
- Include a phone-sized block (165 x 78 x 9.5 mm) and a camera cone as reference bodies for the checks.

## Checks before calling it done

1. The trigger moves through its full travel and returns with no collisions, and the hammer releases exactly once.
2. Moving parts keep at least the set clearance.
3. Smallest and largest phones both fit, and the design rebuilds at both.
4. Nothing enters the 45 degree camera cone, and the phone clears the sight line by 10 mm.
5. Lens axis and sight line are parallel within 2 degrees.
6. Every part fits the bed and meets the wall and overhang limits.
7. The assembly order works, and a screwdriver reaches every screw.
8. Total mass and balance point with a 240 g phone are reported for each prop.
9. **The sight line's height above, and offset right of, the camera are reported in mm.** The user enters these in
   the app under Setup > Advanced. Each must be within 150 mm *(app)*.

Sound, grip slip and trigger feel cannot be proven in CAD. Say so, and leave them for the print tests.

## Build order

1. **Click module on a small test handle.** Print it and test it with the app: train it, then do 50 slow pulls. Aim
   for at least 49 shots counted and no extras from resets. Do not go on until this works.
2. Phone cradle and bridge. Check that the zero holds after handling and after removing and refitting the phone.
3. Handgun.
4. Rifle, reusing the parts that worked.

## Files to deliver

One folder per design, holding:

- the SolidCraft design file and STEP export
- `print/`: one 3MF per part, already in its print orientation
- `BUILD.md`: parts list, print settings, assembly steps, check results and the camera offsets

## Ask the owner first

1. Which phone, and is it used in a case? Measure its length, width, thickness and where the lens is.
2. Which printer, bed size and filament?
3. Right- or left-handed, and rough hand size?
4. Is there a red dot or scope to mount on the rifle?

Without answers, use the values above and list them as assumptions.

## Not part of this job

App changes. The app currently has only rifle loads and rifle-distance stages, so a handgun stage, a pistol load and
safety-check wording for props would be separate work.
