"""Writes the SolidCraft script for the phone mounts that go straight onto a Picatinny rail or an M-LOK slot.

    python mount.py out.json rail|mlok
    solidcraft-cli run out.json --save rail-mount.sc
The rail or slot is on the underside of the object and runs along Y. The phone holder is the handgun's, so the same lower
jaw fits. As on the clamp, everything starts at the same back plane and prints on its back without support.
"""
from stand_in import *
KIND = sys.argv[2]
PREFIX[0] = {'rail': 'Rail ', 'mlok': 'M-LOK '}[KIND]
UP = 53.0                       # phone holder at the handgun's height, so all its sizes carry over
PLATE = 62.0                    # top of the cross plate
BACK = COL[0]
phone_params(UP)

def roofed(name, y, z0, z1, d, body):
    """Upright hole with a 45 degree roof on its front side, because the part prints on its back."""
    cyl(name, [0, y, z0], d, z1 - z0, 'Z', body)
    r = d/2; q = r*math.sqrt(.5); t = r + .8       # the point of the roof is cut off flat
    cmd('sketch.create', plane='XY', offset=str(z0), name='sk ' + name + ' roof')
    cmd('sketch.line', points=[R(p) for p in ((-q, y + q), (q, y + q), (2*q - t, y + t), (t - 2*q, y + t))], closed=True)
    cmd('sketch.constraint.fix', entities=[f'l{i+1}' for i in range(4)], fixed=True); cmd('sketch.finish')
    cmd('solid.extrude', distance=str(z1 - z0), operation='cut', name=name + ' roof', sketch='sk ' + name + ' roof', targets=[body])

# --- cross plate, column and upper phone jaw
box('Plate', (-PADS[1], PADS[1]), (BACK, 75), (54, PLATE), 'new', 'Body')
for nm, x in (('left', (-PADS[1], -PADS[0])), ('right', PADS)): box(f'Pad block {nm}', x, (BACK, YC + GO + LIP), (54, PLATE), body='Body')
box('Column', (-COLW, COLW), COL, (-39, 55), body='Body')
upper_pads(UP, 55, body='Body'); pad_supports(UP, 'Body'); clamp_slot(-50, 15, body='Body')
cyl('Tether hole', [-38, BACK - 1, 58], 4, 40, 'Y', 'Body')

if KIND == 'rail':
    # rail sizes from MIL-STD-1913 figure 1. Both hooks press on the rail's outer 45 degree faces, which also pulls its top onto the seat
    F, FRONT = PLATE + 13, 94.0
    MID, SCREWS = 73.5, (62.5, 84.5)
    rail_grip(F, 1, BACK, FRONT - BACK, MID, SCREWS, 'Body', 'Jaw')
    # reference: a rail 0.1 mm under size, with slots 5.23 mm wide every 10.01 mm
    prof = [(8.0, 0), (10.5, 2.5), (10.5, 3.05), (7.75, 5.8), (7.75, 9.4)]
    prism_y('Rail', [(x, F + d) for x, d in prof] + [(-x, F + d) for x, d in prof[::-1]], 20, 110, body='Object')
    for i in range(9): y = MID + 10.01*(i - 4); box(f'Slot {i+1}', (-13, 13), (round(y - 2.615, 3), round(y + 2.615, 3)), (F - 1, F + 3), 'cut', 'Object')
    for i, y in enumerate(SCREWS): cmd('solid.cylinder', diameter='6', height='60', base=[18.5, y, F - 4.7], axis='X', operation='new', name=f'Hex key {i+1}', body_name=f'Key {i+1}')
else:
    # slot 7 x 32 mm; standard T-nuts are 11 x 6.9 x 4 mm. Two of them in one slot
    F, FRONT = PLATE + 6, 101.0
    MID, UNDER = 83.0, 4.0      # middle of the slot; plastic under the screw heads, for 3/8 in, 10 or 11 mm screws
    # the lower front edge slopes, to stay out of the camera's view
    prism('Slot seat', [(BACK, 54), (96, 54), (FRONT, 59), (FRONT, F), (BACK, F)], -11, 22, 'join', 'Body')
    box('Slot key', (-3.35, 3.35), (MID - 4.2, MID + 4.2), (F - 1, F + 1.5), body='Body')
    for i, y in enumerate((MID - 10, MID + 10)):
        roofed(f'T-nut screw {i+1}', y, F - 10, F + 2, 5.4, 'Body'); roofed(f'Head {i+1}', y, 40, F - UNDER, 10, 'Body')
    # reference: a handguard's underside 2.5 mm thick, turned nuts behind it, and room for the screwdriver
    box('Handguard', (-11, 11), (30, 140), (F, F + 2.5), 'new', 'Object'); box('Slot', (-3.5, 3.5), (MID - 16, MID + 16), (F - 1, F + 4), 'cut', 'Object')
    for i, y in enumerate((MID - 10, MID + 10)):
        box(f'T-nut {i+1}', (-5.5, 5.5), (y - 3.45, y + 3.45), (F + 2.5, F + 6.5), 'new', f'T-nut {i+1}')
        cmd('solid.cylinder', diameter='9.5', height='110', base=[0, y, F - UNDER - 110], axis='Z', operation='new', name=f'Screwdriver {i+1}', body_name=f'Key {i+1}')
lower_jaw()
references(UP)
colours([('Body', '#f2c230', 1), ('Lower jaw', '#2f6fb4', 1), ('Object', '#9aa3ad', .6)] + ([('Jaw', '#2f6fb4', 1)] if KIND == 'rail' else []))
write()
