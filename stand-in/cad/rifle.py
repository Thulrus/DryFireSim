"""Writes the SolidCraft script for the rifle stand-in, built around the all-printed click module.

    python rifle.py out.json
    solidcraft-cli run out.json --in printed-module.sc --save rifle.sc
Shared parts and fits are in stand_in.py. The stock, forend, butt and cheek rest are half-lap joints 24-27 mm thick,
so every joint takes the same M3 x 20 screw.
"""
from stand_in import *
PREFIX[0] = 'Rifle '
TOP_Z = 88.0                    # flat top of the bridge and rail
SIGHT = TOP_Z - 3.5             # sight line, inside the groove along the top
UP = SIGHT - 10
DY = 80.0                       # phone holder this much further forward than on the handgun
CL = 0.3                        # gap round sliding and keyed parts
SCREWS = (-34.0, -6.0)          # bridge to receiver, nuts from below
FRONT_SCREW = 30.0              # third one, nut from the side
phone_params(UP)
cmd('parameters.add', name='lop', expression='340 mm', comment='length of pull, butt to trigger: 320 to 360 in steps of 10')
cmd('parameters.add', name='cheek_up', expression='16 mm', comment='cheek rest height: 0 to 32 in steps of 8')
cmd('solid.remove', bodies=['Handle', 'Hammer steel', 'Anvil steel'], name='Leave out test handle and steel parts')

def rect(y0, y1, z0, z1): return [(y0, z0), (y1, z0), (y1, z1), (y0, z1)]
def bolt(name, y, z, head, nut, headside, nutside):
    """Joint screw along X. head/nut = (outer face, depth of recess); side +1 means that outer face looks towards +X."""
    for b in (headside[0], nutside[0]): cyl(f'{name} hole {b}', [-20, *R((y, z))], M3, 40, 'X', b)
    x, s = headside[1:]; cyl(f'{name} head', [min(x, x - s*head) if s > 0 else x - 1, *R((y, z))], 6.4, head + 1, 'X', headside[0])
    x, s = nutside[1:]; r = NUT/math.sqrt(3)
    prism(f'{name} nut', [(y + r*math.sin(math.radians(60*i)), z + r*math.cos(math.radians(60*i))) for i in range(6)], x - nut if s > 0 else x - 1, nut + 1, 'cut', nutside[0])

# --- receiver: grip, module mount and half-laps for stock and forend. Prints on its left side
frame_core('Receiver')
prism('Rear lap', rect(-107, -60, 24, SEAT), -15, 15, 'join', 'Receiver')
prism('Front lap', [(19, 4), (62, 4), (62, 34), (38, 34), (38, SEAT), (12, SEAT), (12, 30), (19, 24)], -15, 15, 'join', 'Receiver')
prism('Front seat', rect(12, 38, 38, SEAT), -15, 26, 'join', 'Receiver')
prism('Rear key', rect(-102, -70, 33, 41), -1, 4.5, 'join', 'Receiver')
prism('Front key', rect(26, 57, 15, 23), -1, 4.5, 'join', 'Receiver')
module_mounts('Receiver', SCREWS)
cyl('Front bridge screw', [0, FRONT_SCREW, 40], M3, 12, 'Z', 'Receiver')
box('Front bridge nut', (-NUT/2, 20), (FRONT_SCREW-NUT/2, FRONT_SCREW+NUT/2), (43.2, NUT_Z), 'cut', 'Receiver')

# --- bridge: rail, peep, front post and upper phone jaw in one piece. Prints upside down on its flat top
Y0, Y1 = -42.0, 160.0
C0, C1 = COL[0] + DY, COL[1] + DY
prism('Web', [(Y0, SEAT), (38, SEAT), (42, 38), (118, 38), (127, 47), (C0+1, 47), (C0+1, 80), (Y0, 80)], -6, 12, body='Bridge')
prism_y('Foot', [(-11, SEAT), (11, SEAT), (11, 53), (6, 58), (-6, 58), (-11, 53)], Y0, 38 - Y0, 'join', 'Bridge')
prism_y('Top beam', [(-6, 66), (6, 66), (11, 71), (11, TOP_Z), (-11, TOP_Z), (-11, 71)], Y0, C1 - Y0, 'join', 'Bridge')      # stops short of the phone
box('Column', (-COLW, COLW), (C0, C1), (-17.5, 77), body='Bridge')
box('Crossbar', (-PADS[1], PADS[1]), (140, Y1), (77, TOP_Z), body='Bridge')
upper_pads(UP, TOP_Z, DY)
for i, y in enumerate((58, 82, 106)): prism(f'Window {i+1}', [(y-10, 54), (y, 44), (y+10, 54), (y, 64)], -20, 40, 'cut', 'Bridge')
# rail profile from MIL-STD-1913 figure 1, 0.1 mm under size; depths are from the top
RAIL = (-22.0, 50.0)
prof = [(8.0, 0), (10.5, 2.5), (10.5, 3.05), (7.75, 5.8), (7.75, 9.4), (11, 12.65)]
for s in (-1, 1):
    prism_y('Rail side ' + ('left' if s < 0 else 'right'), [(s*8.0, TOP_Z + 1)] + [(s*x, TOP_Z - d) for x, d in prof] + [(s*13, TOP_Z - 12.65), (s*13, TOP_Z + 1)], RAIL[0], RAIL[1] - RAIL[0], 'cut', 'Bridge')
for i in range(7): y = -16 + 10.01*i; box(f'Rail slot {i+1}', (-13, 13), (round(y - 2.7, 3), round(y + 2.7, 3)), (TOP_Z - 3.1, TOP_Z + 1), 'cut', 'Bridge')
prism_y('Trough', [(-3.5, TOP_Z + 1), (-3.5, 82.5), (-1, 80), (1, 80), (3.5, 82.5), (3.5, TOP_Z + 1)], Y0 - 1, 220, 'cut', 'Bridge')
box('Peep wall', (-4, 4), (Y0, Y0 + 5), (79, TOP_Z), body='Bridge'); cyl('Peep', [0, Y0 - 1, SIGHT], 3, 7, 'Y', 'Bridge')
box('Front post sight', (-1.5, 1.5), (150, 154), (79, SIGHT), body='Bridge')
for i, y in enumerate((*SCREWS, FRONT_SCREW)):
    cyl(f'Bridge bolt hole {i+1}', [0, y, 45], M3, 20, 'Z', 'Bridge'); cyl(f'Bolt head {i+1}', [0, y, HEAD_Z], 6.4, 40, 'Z', 'Bridge')
clamp_slot(-28.5, 36.5, DY)
lower_jaw(DY)

# --- stock: a 12 mm web, thickened at the front and along the bottom. Prints on its right side
prism('Stock web', [(-65.2, 24), (-65.2, SEAT), (-118, SEAT), (-138, 32), (-285, 32), (-285, -4), (-135, -4), (-110, 24)], 0, 12, body='Stock')
prism('Stock front', [(-107.3, 24), (-107.3, SEAT), (-118, SEAT), (-138, 32), (-141.5, 32), (-141.5, -4), (-135, -4), (-110, 24)], -12, 13, 'join', 'Stock')
prism('Stock ledge', rect(-285, -182.5, -4, 6), -12, 13, 'join', 'Stock')
prism('Stock key', rect(-102.3, -60, 33 - CL, 41 + CL), -1, 4.8, 'cut', 'Stock')
for i, y in enumerate((-78, -96)): bolt(f'Stock bolt {i+1}', y, 37, 6.4, 3.2, ('Receiver', -15, -1), ('Stock', 12, 1))

# --- forend: flat underside. Prints on its right side
prism('Forend web', rect(20.2, 122, 4, 34), 0, 12, body='Forend')
prism('Forend front', rect(62.2, 122, 4, 34), -12, 13, 'join', 'Forend')
prism('Forend key', rect(10, 57.3, 15 - CL, 23 + CL), -1, 4.8, 'cut', 'Forend')
for i, y in enumerate((33, 51)): bolt(f'Forend bolt {i+1}', y, 19, 6.4, 3.2, ('Receiver', -15, -1), ('Forend', 12, 1))

# --- butt: rides on the stock's ledge, two screws in a row of holes 10 mm apart. Prints on its left side
prism('Butt', [(-306, 32), (-322, 40), (-340, 40), (-340, -75), (-328, -75), (-306, -10)], -12, 24, body='Butt')
prism('Butt lap', rect(-308, -205, 6 + CL, 32), -12, 11.9, 'join', 'Butt')
for i, y in enumerate((-215, -255)):
    r = NUT/math.sqrt(3); cyl(f'Butt hole {i+1}', [-20, y, 19], M3, 40, 'X', 'Butt')
    prism(f'Butt nut {i+1}', [(y + r*math.sin(math.radians(60*j)), 19 + r*math.cos(math.radians(60*j))) for j in range(6)], -13, 5.4, 'cut', 'Butt')
for i in range(9):
    y = -195 - 10*i; cyl(f'Length hole {i+1}', [-20, y, 19], M3, 40, 'X', 'Stock'); cyl(f'Length head {i+1}', [8.8, y, 19], 6.4, 5, 'X', 'Stock')

# --- cheek rest: five heights, 8 mm apart. Prints on its left side
prism('Cheek blade', rect(-181, -143, -21, 34), -12, 11.9, body='Cheek rest')
prism('Cheek pad', [(-141, 33), (-141, 38), (-145, 42), (-212, 42), (-216, 38), (-216, 33)], -12, 30, 'join', 'Cheek rest')
for i, y in enumerate((-151, -173)):
    cyl(f'Cheek screw {i+1}', [-20, y, 19], M3, 40, 'X', 'Stock'); cyl(f'Cheek head {i+1}', [8.8, y, 19], 6.4, 5, 'X', 'Stock')
    for j in range(5):
        z = 19 - 8*j; r = NUT/math.sqrt(3); cyl(f'Cheek hole {i+1}-{j+1}', [-20, y, z], M3, 20, 'X', 'Cheek rest')
        prism(f'Cheek nut {i+1}-{j+1}', [(y + r*math.cos(math.radians(60*q)), z + r*math.sin(math.radians(60*q))) for q in range(6)], -13, 5.4, 'cut', 'Cheek rest')

# soften what the hands, cheek and shoulder touch
soften('Cheek edges', 'Cheek rest', [(-12, -178, 42), (18, -178, 42)], 4)
soften('Forend edges', 'Forend', [(-12, 92, 4), (12, 92, 4), (-12, 92, 34), (12, 92, 34)], 3)
soften('Butt edges', 'Butt', [(-12, -340, -20), (12, -340, -20), (-12, -331, 40), (12, -331, 40)], 2)
cmd('solid.move', bodies=['Butt'], translate=[0, '340 mm - lop', 0], name='Set length of pull')
cmd('solid.move', bodies=['Cheek rest'], translate=[0, 0, 'cheek_up'], name='Set cheek height')
references(UP, DY)
colours([('Receiver', '#f2a03c', 1), ('Bridge', '#f2c230', 1), ('Lower jaw', '#2f6fb4', 1), ('Stock', '#f28c28', 1), ('Forend', '#f28c28', 1), ('Butt', '#2f6fb4', 1), ('Cheek rest', '#4c9a4a', 1)])
write()
