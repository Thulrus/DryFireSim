# Rail and M-LOK phone mounts: build guide

Status 2026-12-26: first design, checked in CAD, **not printed yet**. Two mounts that hold the phone straight under a Picatinny
rail or an M-LOK slot. They are about half the weight of the universal clamp (`../clamp/BUILD.md`), so use one of these if the
object has a rail or slot near the front.

![Rail mount, left, and M-LOK mount, right](mounts.png)

## Which one

| | Rail mount | M-LOK mount |
|---|---|---|
| Fits | Picatinny (MIL-STD-1913), and most Weaver rails | one M-LOK slot, 7 x 32 mm |
| Length needed | 41 mm of rail | the slot, and flat space 48 mm long and 22 mm wide |
| Print | `rail/print/body.3mf` and `jaw.3mf` | `mlok/print/body.3mf` |
| To fix it on | 2 M3 x 14 screws, 2 M3 nuts | 2 standard M-LOK T-nuts with their screws |
| Weight without phone, estimated | 100 g | 85 g |
| Middle of the lens to the rail or slot face | 41 mm | 34 mm |

Both also need `../shared/lower-jaw.3mf` (**the same part as on the handgun**, so one already printed fits), 2 more M3 x 14
screws and M3 nuts for the phone, a 2.5 mm hex key, thin rubber for the phone pads, and about 50 cm of cord.

- **Toy blaster rails are not Picatinny.** Nerf's own rail has a different shape. Use the universal clamp there.
- **M-LOK T-nuts are sold as sets with screws**, usually #10-24, sometimes M5. Both go through the holes. Buy screws 9.5 to
  11 mm long (3/8 or 7/16 inch), heads up to 9.5 mm wide. Do not mix the two threads.
- **KeyMod or another slot?** Fit a short Picatinny rail section made for it, and use the rail mount.

## Print

PETG or PLA, 0.2 mm layers, 5 walls, 25% infill, no supports. The files are the right way down: the bodies lie on their backs.

## Before fitting

**Make it safe first.** Airsoft: magazine out, chamber cleared, battery or gas out. Real firearm: unloaded and checked, no
ammunition in the room. Take the mount off before any live fire.

## Fitting the rail mount

1. Drop 2 M3 nuts into the slots in the top of the seat.
2. Put 2 M3 x 14 screws through the jaw and into the nuts, 2 or 3 turns.
3. Hook the fixed side under one edge of the rail, with the rib in a rail slot, and swing the other side up. If the jaw is in the
   way, loosen it further or take it off and fit it last.
4. Push the mount forward so the rib touches the end of the slot, then tighten the screws a little at a time, in turn. Stop when
   they are firm: the threads are steel but the jaw is plastic.
5. Fit the lower jaw and phone, as in steps 4 and 5 of `../handgun/BUILD.md`.

Pushing it forward every time helps it go back in the same place, but zero again anyway.

## Fitting the M-LOK mount

1. **Leave the lower jaw and phone off**: they block the screws.
2. Put the screws up through the body and start the T-nuts on them. Set each nut so it clears the wall of the handguard by a little
   once the mount is seated. If the gap is too big the nut spins, and if it is too small it jams in the slot.
3. Turn the nuts in line with the slot and seat the mount, with the small key between the nuts in the slot.
4. Pull the mount gently away from the handguard and turn each screw clockwise. The nut should swing across the slot in the first
   quarter turn and then tighten. **Look inside or tug hard to check that both nuts are across the slot.**
5. Tighten to at most 1.7 Nm (15 inch-pounds), Magpul's limit for plastic: firm with a short key, no more.
6. Fit the lower jaw and phone, as in steps 4 and 5 of `../handgun/BUILD.md`.

## Use

Tie the cord through the hole in the body and round the object. Zero in the app, and again whenever the mount or phone has
moved. A side or top rail or slot works too, because the app measures tilt from the zero, as long as the phone stays out of your
line of sight. Under Setup > Advanced, enter how far the sights are above and to the right of the camera, starting from the
lens figures in the table. They assume a 165 x 78 mm phone with its lens 18 mm from both edges.

## Print test

1. Tug and twist the mount. Nothing should move or click.
2. Zero, dry-fire 20 times, then check the zero again.
3. Take the mount off, put it back, and see how far the zero has moved.

## Check results

| Check | Rail | M-LOK |
|---|---|---|
| Collisions, with rail or handguard and phone | none | none, with a 2.5 mm thick handguard and the nuts turned |
| Phones, all four extremes of width and thickness, and 165 x 78 x 9.5 | fit | fit |
| Camera view, 45 degrees | clear | clear |
| Camera view, 60 degrees (preferred) | one pad just touches the edge for the smallest phone | same |
| Room for the key | clear with phone fitted | clear before the lower jaw is fitted |
| Overhangs past 45 degrees | short bridges, and the 2 mm rib | short bridges, and the 1.5 mm key |
| Stress in the hooks, by hand calculation | about 8 MPa at 200 N a screw | - |

The rail sizes come from MIL-STD-1913. The M-LOK slot and T-nut sizes come from public descriptions, not Magpul's own drawings, so
**measure your slot and nuts before printing**. Not provable in CAD: whether the zero holds, and how the T-nuts turn.

## Changing the design

Edit `../source/mount.py`, then run `python source/build.py /tmp/standin --only rail-mount --install` (or `mlok-mount`) in the stand-in folder.
