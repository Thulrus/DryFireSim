"""Writes the SolidCraft script for the universal clamp: a small vise that holds the phone under any object.

    python clamp.py out.json
    solidcraft-cli run out.json --save clamp.sc
The object lies along Y in the V of the two jaws. The phone holder is the handgun's, so the same lower jaw fits.
Everything on the body starts at the same back plane, so it prints on its back with no support and the layers
run along the arms, not across them. Shared parts and fits are in stand_in.py.
"""
from stand_in import *
PREFIX[0] = 'Clamp '
UP = 53.0                       # phone holder at the handgun's height, so all its sizes carry over
BACK, FRONT = COL[0], 94.0      # vise, front to back
FLOOR = 66.0                    # top of the vise floor
AX = (75.0, FLOOR + 32)         # screw axis and middle of the V: Y, Z
TOP = FLOOR + 46
FIX, ARM = -25.0, 57.0          # inner faces of the fixed arm and the nut arm
OUTER = 80.0
VD, VH = 6.0, 10.4              # V depth and half height: 120 degrees
LIPW, LIPH = 3.0, 2.5           # ridge that keeps the moving jaw from sliding off the screw
JT = 19.0                       # moving jaw thickness
NUTW, NUTL = 24.0, 12.0         # printed nut
CL = 0.3                        # gap a side
THREAD = 'Custom 16x3x60'
def vee(face, s): return [(face, AX[1] - VH), (face + s*VD, AX[1]), (face, AX[1] + VH)]

phone_params(UP)
cmd('parameters.add', name='gap', expression='22.8 mm', comment='space between the jaw faces, 2 to 62; rubber takes some of it')
cmd('parameters.add', name='thr', expression='0.25 mm', comment='thread clearance on the screw, and again on the nut')

# --- body: vise, upper phone jaw and column in one piece
prism_y('Vise', [(-62, 54), (OUTER, 54), (OUTER, FLOOR + 46), (OUTER - 3, FLOOR + 49), (ARM + 3, FLOOR + 49), (ARM, FLOOR + 46), (ARM, FLOOR),
                 (FIX + 5, FLOOR), (FIX, FLOOR + 5)] + vee(FIX, -1) + [(FIX, TOP - 1), (FIX - 1, TOP), (FIX - 12, TOP), (FIX - 15, TOP - 3), (FIX - 15, FLOOR), (-62, FLOOR)], BACK, FRONT - BACK, body='Body')
box('Column', (-COLW, COLW), COL, (-39, 55), body='Body')
upper_pads(UP, 55, body='Body')
for nm, x in (('left', -PADS[1]), ('right', PADS[0])):      # 45 degrees under each pad, because the body prints on its back
    y = YC - GO - LIP; prism(f'Pad support {nm}', [(y - GD - 1, 54), (y, UP - GD), (y + .5, UP - GD), (y + .5, 55), (y - GD - 1, 55)], x, PADS[1] - PADS[0], 'join', 'Body')
clamp_slot(-50, 15, body='Body')
box('Jaw ridge', (FIX - 2, ARM - JT - 1.5), (BACK, BACK + LIPW), (FLOOR - 1, FLOOR + LIPH), body='Body')
box('Nut slot', (ARM + 4, ARM + 4 + NUTL + 2*CL), (AX[0] - NUTW/2 - CL, FRONT + 1), (AX[1] - NUTW/2 - CL, AX[1] + NUTW/2 + CL), 'cut', 'Body')
cyl('Screw hole', [ARM - 1, *AX], 17, 30, 'X', 'Body')
r = 8.5; q = r*math.sqrt(.5)    # 45 degree roof over the hole, so it prints without support
prism('Screw hole roof', [(AX[0] + q, AX[1] - q), (AX[0] + r + 2, AX[1] - 2*q + r + 2), (AX[0] + r + 2, AX[1] + 2*q - r - 2), (AX[0] + q, AX[1] + q)], ARM - 1, 30, 'cut', 'Body')
cyl('Tether hole', [-55, BACK - 1, 60], 5, 60, 'Y', 'Body')

# --- moving jaw, drawn closed (gap 0). The screw's head drops into a pocket open at the front
j0 = BACK + LIPW + CL
prism_y('Jaw block', [(FIX + 6, FLOOR + .4), (FIX, FLOOR + 6.4)] + vee(FIX, 1) + [(FIX, TOP - 1), (FIX + 1, TOP), (FIX + JT - 1, TOP), (FIX + JT, TOP - 1), (FIX + JT, FLOOR + .4)], j0, FRONT - j0, body='Jaw')
P = FIX + 10                    # where the screw's tip pushes
prism_y('Head pocket', [(P, AX[1] - 6.7), (P + 3.8, AX[1] - 6.7), (P + 6.1, AX[1] - 4.4), (FIX + JT + 1, AX[1] - 4.4), (FIX + JT + 1, AX[1] + 4.4), (P + 6.1, AX[1] + 4.4), (P + 3.8, AX[1] + 6.7), (P, AX[1] + 6.7)],
        AX[0] - 6.7, 40, 'cut', 'Jaw')

# --- screw, pointing left, and its nut. Both print standing up
TH0, TH1 = FIX + JT + 1, OUTER + 3 - 2      # thread, at gap 0: at gap 2 the knob is 3 mm from the arm
KNOB = 12.0
cmd('solid.cylinder', diameter='16', height=str(TH1 - TH0), base=[TH0, *AX], axis='X', operation='new', name='Thread rod', body_name='Screw')
cmd('solid.thread', faces=[{'body': 'Screw', 'point': [(TH0 + TH1)/2, AX[0], AX[1] + 8]}], series='custom', designation=THREAD, modeled=True, clearance='thr', tip='both', **{'from': [TH0, *AX]}, name='Screw thread')
cyl('Knob', [TH1, *AX], 36, KNOB, 'X', 'Screw', 'join')
for i in range(8):
    a = math.radians(45*i); cyl(f'Knob flute {i+1}', [TH1 - 1, round(AX[0] + 20*math.cos(a), 4), round(AX[1] + 20*math.sin(a), 4)], 9, KNOB + 2, 'X', 'Screw')
prof = [(P, 0), (P, 2.5), (P + 2, 6.2), (P + 3, 6.2), (P + 5.4, 3.8), (TH0 + .5, 3.8), (TH0 + .5, 0)]
cmd('sketch.create', plane='XZ', offset=str(AX[0]), name='sk Tip'); cmd('sketch.line', points=[R((x, -(AX[1] + rr))) for x, rr in prof], closed=True)
cmd('sketch.constraint.fix', entities=[f'l{i+1}' for i in range(len(prof))], fixed=True); cmd('sketch.finish')
cmd('solid.revolve', sketch='sk Tip', axis={'origin': [P, *AX], 'dir': [1, 0, 0]}, angle='360', operation='join', targets=['Screw'], name='Tip')
n0 = ARM + 4 + CL
box('Nut block', (n0, n0 + NUTL), (AX[0] - NUTW/2, AX[0] + NUTW/2), (AX[1] - NUTW/2, AX[1] + NUTW/2), 'new', 'Nut')
cyl('Nut bore', [n0 - 1, *AX], 13, NUTL + 2, 'X', 'Nut')
cmd('solid.thread', faces=[{'body': 'Nut', 'point': [n0 + NUTL/2, AX[0], AX[1] + 6.5]}], series='custom', designation=THREAD, modeled=True, clearance='thr', tip='both', **{'from': [n0, *AX]}, name='Nut thread')
soften('Nut corners', 'Nut', [(n0 + NUTL/2, AX[0] + a*NUTW/2, AX[1] + b*NUTW/2) for a in (-1, 1) for b in (-1, 1)], 2)
cmd('solid.move', bodies=['Jaw', 'Screw'], translate=['gap', 0, 0], name='Set jaw to object')

lower_jaw()
references(UP)
colours([('Body', '#f2c230', 1), ('Jaw', '#2f6fb4', 1), ('Lower jaw', '#2f6fb4', 1), ('Screw', '#f28c28', 1), ('Nut', '#4c9a4a', 1)])
write()
