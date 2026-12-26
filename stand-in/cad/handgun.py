"""Writes the SolidCraft script for the handgun stand-in, built around the all-printed click module.

    python handgun.py out.json
    solidcraft-cli run out.json --in printed-module.sc --save handgun.sc
Millimetres: X right, Y forward, Z up, origin at the trigger face. No numpy or shapely needed.
"""
import json, math, sys
S = []
def cmd(c, **k):
    # feature names get a prefix, because the click module's design already uses some of them
    if c.startswith(('solid.', 'sketch.')):
        for f in ('name', 'sketch'):
            if f in k: k[f] = 'Gun ' + k[f]
    S.append({'command': c, 'params': k})
R = lambda p: [round(float(p[0]), 4), round(float(p[1]), 4)]
def prism(name, pts, x0, length, op='new', body=None):
    """YZ outline extruded towards +X."""
    cmd('sketch.create', plane='YZ', offset=str(x0), name='sk ' + name)
    cmd('sketch.line', points=[R(p) for p in pts], closed=True)
    cmd('sketch.constraint.fix', entities=[f'l{i+1}' for i in range(len(pts))], fixed=True); cmd('sketch.finish')
    k = dict(distance=str(length), operation=op, name=name, sketch='sk ' + name)
    k.update(dict(body_name=body) if op == 'new' else dict(targets=[body])); cmd('solid.extrude', **k)
def box(name, x, y, z, op='join', body=None):
    k = dict(corner=[x[0], y[0], z[0]], length=x[1]-x[0], width=y[1]-y[0], height=z[1]-z[0], operation=op, name=name)
    k.update(dict(body_name=body) if op == 'new' else dict(targets=[body])); cmd('solid.box', **k)
def cyl(name, base, d, h, axis, body, op='cut'): cmd('solid.cylinder', diameter=str(d), height=str(h), base=base, axis=axis, operation=op, name=name, targets=[body])
def hexcut(name, c, af, z0, h, body):
    """Nut pocket, axis Z, flats facing X."""
    r = af/math.sqrt(3); cmd('sketch.create', plane='XY', offset=str(z0), name='sk ' + name)
    cmd('sketch.line', points=[R((c[0] + r*math.sin(math.radians(60*i)), c[1] + r*math.cos(math.radians(60*i)))) for i in range(6)], closed=True)
    cmd('sketch.constraint.fix', entities=[f'l{i+1}' for i in range(6)], fixed=True); cmd('sketch.finish')
    cmd('solid.extrude', distance=str(h), operation='cut', name=name, sketch='sk ' + name, targets=[body])
def soften(name, body, pts, d): cmd('solid.chamfer', name=name, body=body, distance=d, edges=[[round(float(v), 4) for v in p] for p in pts])

# --- layout
SIGHT = 63.0            # sight line height
SEAT = 49.5             # where the bridge sits on the frame
YC = 78.0               # middle of the phone, front to back
UP = SIGHT - 10         # floor of the upper groove: the phone's top edge can never be higher
GD, GO, GF = 4.2, 8.5, 3.2      # phone groove: depth, half width at the mouth, half width at the floor
LIP = 1.6
COL = (53.0, 67.0); COLW = 15.0
M3, NUT = 3.6, 6.0       # holes for M3 screws; slots for M3 nuts (5.5 across flats)
PADS = (46.0, 62.0)     # the four places that touch the phone, left and right of centre
SCREWS = (-50.0, -28.0, -6.0)   # bridge to frame
JAW = (3.0, 23.0)       # clamp screws, above the lower groove's floor
for n, v, d in (('phone_l', 165, 'phone length'), ('phone_w', 78, 'phone width'), ('phone_t', 9.5, 'phone thickness with case'),
                ('lens_in', 18, 'lens to both nearest edges, assumed')): cmd('parameters.add', name=n, expression=f'{v} mm', comment=d)
cmd('parameters.add', name='seat_d', expression=f'({GO} mm - phone_t/2)*{GD/(GO-GF):.6f}', comment='how deep the phone sits in a groove')
cmd('parameters.add', name='jaw_z', expression=f'{UP - 2*GD} mm + 2*seat_d - phone_w', comment='height of the lower groove floor')
cmd('solid.remove', bodies=['Handle', 'Hammer steel', 'Anvil steel'], name='Leave out test handle and steel parts')

# --- frame: grip, guard and a closed loop round the click module. Prints on its left side
k = math.tan(math.radians(18)); g = lambda y, z: (y + z*k, z)
GRIP = [(-22, 2.9), (-22, 0), g(-22, -98), g(-70, -98), (-70, 0), (-71, 4), (-67, 13), (-65, 22), (-58.8, 22), (-58.8, 5.9), (-55.8, 2.9)]
prism('Grip', GRIP, -15, 30, body='Frame')
prism('Side plate', [(-58.8, 2.9), (-19.8, 2.9), (-18, 8.7), (6.5, 8.7), (6.5, SEAT), (-58.8, SEAT)], -15, 'back_w', 'join', 'Frame')
prism('Rear wall', [(-65, 14), (-65, SEAT), (-58.8, SEAT), (-58.8, 14)], -15, 26, 'join', 'Frame')
prism('Bridge seat', [(-65, 42.1), (13, 42.1), (13, SEAT), (-65, SEAT)], -15, 26, 'join', 'Frame')
prism('Front post', [(3.9, 8.7), (3.9, SEAT), (13, SEAT), (13, 30), (20, 23), (20, 8.7)], -15, 20, 'join', 'Frame')
prism('Guard bow', [(20, 8.7), (20, -21), (13, -28), (-31, -28), (-31, -23), (11, -23), (15, -19), (15, 8.7)], -15, 20, 'join', 'Frame')
prism('Grip window', [g(-35, -14), g(-35, -50), g(-57, -50), g(-57, -14)], -30, 60, 'cut', 'Frame')
soften('Grip edges', 'Frame', [(x, *R(((p[0]+q[0])/2, (p[1]+q[1])/2))) for p, q in zip(GRIP[1:4], GRIP[2:5]) for x in (-15, 15)], 5)
soften('Guard edges', 'Frame', [(x, y, z) for y, z in ((13, -21), (20, -6), (16.5, -24.5)) for x in (-15, 5)], 1)
prism('Weight pocket', [g(-33.5, -60.8), g(-33.5, -85.2), g(-58, -85.2), g(-58, -60.8)], -9, 40, 'cut', 'Frame')
prism('Cover recess', [g(-30, -54), g(-30, -92), g(-61.5, -92), g(-61.5, -54)], 12, 10, 'cut', 'Frame')
prism('Weight cover', [g(-30.3, -54.3), g(-30.3, -91.7), g(-61.2, -91.7), g(-61.2, -54.3)], 12, 3, body='Weight cover')
for i, c in enumerate((g(-45.75, -57.3), g(-45.75, -88.4))):
    cyl(f'Cover screw pilot {i+1}', [2, *R(c)], 2.6, 20, 'X', 'Frame'); cyl(f'Cover screw hole {i+1}', [0, *R(c)], M3, 30, 'X', 'Weight cover')
PINS = [(-48.5, 10.0), (-2.0, 35.0)]        # same holes and catches as the test handle, for the same push pins
for i, (y, z) in enumerate(PINS):
    prism(f'Pin hole {i+1}', [(y-2.4, z-2.4), (y+2.4, z-2.4), (y+2.4, z+2.4), (y-2.4, z+2.4)], -20, 12, 'cut', 'Frame')
    prism(f'Pin catch {i+1}', [(y-3.8, z-2.4), (y+3.8, z-2.4), (y+3.8, z+2.4), (y-3.8, z+2.4)], -20, 7.5, 'cut', 'Frame')
for i, y in enumerate(SCREWS):
    cyl(f'Bridge screw {i+1}', [0, y, 40], M3, 12, 'Z', 'Frame'); hexcut(f'Bridge nut {i+1}', (0, y), NUT, 42, 3.1, 'Frame')

# --- bridge: sights and upper phone jaw in one piece. Prints upside down on its flat top
prism('Spine', [(-80, 55), (-66, SEAT), (16, SEAT), (COL[0], 30), (COL[1], 30), (COL[1], 54), (80, 54), (80, SIGHT), (-80, SIGHT)], -11, 22, body='Bridge')
box('Column', (-COLW, COLW), COL, (-39, 54), body='Bridge')
box('Crossbar', (-PADS[1], PADS[1]), (60, 80), (54, SIGHT), body='Bridge')
def groove(z, s):
    """Phone groove outline; s=1 opens downward from floor z, s=-1 opens upward."""
    return [(YC-GO-LIP, z-s*GD), (YC-GO, z-s*GD), (YC-GF, z), (YC+GF, z), (YC+GO, z-s*GD), (YC+GO+LIP, z-s*GD)]
for nm, x in (('left', -PADS[1]), ('right', PADS[0])):
    prism(f'Upper pad {nm}', groove(UP, 1) + [(YC+GO+LIP, SIGHT), (YC-GO-LIP, SIGHT)], x, PADS[1]-PADS[0], 'join', 'Bridge')
# sighting trough with a gabled floor, so it prints without support (this plane's second axis is -Z)
cmd('sketch.create', plane='XZ', name='sk Trough')
cmd('sketch.line', points=[[-5, -70], [-5, -60], [-1.6, -56.6], [1.6, -56.6], [5, -60], [5, -70]], closed=True)
cmd('sketch.constraint.fix', entities=[f'l{i+1}' for i in range(6)], fixed=True); cmd('sketch.finish')
cmd('solid.extrude', distance='300', direction='symmetric', operation='cut', name='Trough', sketch='sk Trough', targets=['Bridge'])
box('Rear sight', (-6, 6), (-80, -75), (56, SIGHT), body='Bridge'); box('Notch', (-1.8, 1.8), (-90, -70), (58, 70), 'cut', 'Bridge')
box('Front post sight', (-1.5, 1.5), (70, 74), (56, SIGHT), body='Bridge')
for i, y in enumerate(SCREWS):
    cyl(f'Bridge bolt hole {i+1}', [0, y, 45], M3, 20, 'Z', 'Bridge'); cyl(f'Bolt head {i+1}', [0, y, 54.1], 6.4, 20, 'Z', 'Bridge')
box('Clamp slot', (-M3/2, M3/2), (50, 57), (-50, 15), 'cut', 'Bridge'); box('Nut channel', (-NUT/2, NUT/2), (56.5, 60.5), (-50, 15), 'cut', 'Bridge')

# short copy of the column, to try the jaw, screws and nuts on before printing the bridge
box('Fit test', (-COLW, COLW), (COL[0], COL[1]), (-100, -65), 'new', 'Fit test')
box('Test slot', (-M3/2, M3/2), (50, 57), (-101, -64), 'cut', 'Fit test'); box('Test channel', (-NUT/2, NUT/2), (56.5, 60.5), (-101, -64), 'cut', 'Fit test')
# --- lower jaw, drawn with its groove floor at Z 0, then moved to suit the phone
box('Clamp tab', (-20, 20), (COL[0]-5.3, COL[0]-.3), (-7, 28), 'new', 'Lower jaw')
for nm, x in (('left', (-20, -COLW-.3)), ('right', (COLW+.3, 20))): box(f'Cheek {nm}', x, (COL[0]-5.3, COL[1]), (-7, 28), body='Lower jaw')
for nm, x in (('left', (-20, -COLW-.3)), ('right', (COLW+.3, 20))): box(f'Cheek foot {nm}', x, (COL[0]-5.3, 72), (-8, -1), body='Lower jaw')
box('Jaw bar', (-PADS[1], PADS[1]), (YC-GO-LIP, 84), (-8, -1), body='Lower jaw')
box('Tab foot', (-20, 20), (COL[0]-5.3, COL[0]-.3), (-8, -6), body='Lower jaw')
for nm, x in (('left', -PADS[1]), ('right', PADS[0])):
    prism(f'Lower pad {nm}', groove(0, -1) + [(YC+GO+LIP, -8), (YC-GO-LIP, -8)], x, PADS[1]-PADS[0], 'join', 'Lower jaw')
for i, z in enumerate(JAW): cyl(f'Clamp screw hole {i+1}', [0, 40, z], M3, 20, 'Y', 'Lower jaw')
cmd('solid.move', bodies=['Lower jaw'], translate=[0, 0, 'jaw_z'], name='Set jaw to phone')

# --- reference bodies for the checks: phone, and the 45 and 60 degree camera cones
TOP = f'{UP - GD} mm + seat_d'
cmd('solid.box', corner=['-phone_l/2', f'{YC} mm - phone_t/2', f'{TOP} - phone_w'], length='phone_l', width='phone_t', height='phone_w', operation='new', name='Phone', body_name='Phone')
for a, t in ((45, 1.0), (60, math.sqrt(3))):
    cmd('solid.cone', diameter=6, top_radius=3 + 60*t, height=60, axis='Y', base=['phone_l/2 - lens_in', f'{YC} mm + phone_t/2', f'{TOP} - lens_in'], operation='new', name=f'Camera view {a}', body_name=f'View {a}')
for b, c, o in (('Frame', '#f2a03c', 1), ('Bridge', '#f2c230', 1), ('Lower jaw', '#2f6fb4', 1), ('Weight cover', '#f28c28', 1), ('Phone', '#4a4f57', .55), ('View 45', '#7fc4e8', .15), ('View 60', '#7fc4e8', .08)):
    cmd('appearance.assign', bodies=[b], color=c, opacity=o)
json.dump({'commands': S}, open(sys.argv[1], 'w'), indent=1); print(len(S), 'steps')
