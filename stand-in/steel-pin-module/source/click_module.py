"""Writes the SolidCraft command script for the click module on its test handle.

    python click_module.py OUT.json        then   solidcraft-cli run OUT.json --save click-module.sc
Needs numpy and shapely. Side profiles come from click_geometry.py. X-direction sizes, pins and
clearances are named parameters in the design.
"""
import json, sys
from math import cos, sin, pi, radians
from click_geometry import *

S = []
def cmd(c, **k): S.append({'command': c, 'params': k})
PARAMS = [('clr_move', 0.3, 'moving parts, each side'), ('clr_snug', 0.15, 'snug fits, each side'),
          ('clr_pivot', 0.1, 'hub on its dowel, each side'), ('clr_pin', 0.05, 'dowel in housing, each side'),
          ('pin_d', 3, 'dowel'), ('part_w', 10, 'width of trigger and hammer'), ('plate', 4.7, 'housing side thickness'),
          ('cheek_w', 4, 'trigger cheek'), ('screw_d', 3.4, 'M3 clearance'), ('tap_d', 2.6, 'M3 cut into plastic'),
          ('nut_af', 5.5, 'M3 nut across flats'), ('grip_w', 30, 'grip width'), ('back_w', 4.8, 'handle side plate')]
for n_, v, d in PARAMS: cmd('parameters.add', name=n_, expression=f'{v} mm', comment=d)
V = {n_: v for n_, v, _ in PARAMS}
R = lambda p: [round(float(p[0]), 4), round(float(p[1]), 4)]
count = 0
def prism(name, pts, x0, length, op='new', body=None, targets=None):
    """Extrude a side profile from x0 towards +x."""
    cmd('sketch.create', plane='YZ', offset=str(x0), name='sk ' + name)
    cmd('sketch.line', points=[R(p) for p in pts], closed=True)
    cmd('sketch.constraint.fix', entities=[f'l{i+1}' for i in range(len(pts))], fixed=True)
    cmd('sketch.finish')
    k = dict(distance=str(length), operation=op, name=name, sketch='sk ' + name)
    if op == 'new': k['body_name'] = body
    else: k['targets'] = targets or [body]
    cmd('solid.extrude', **k)
def cyl(name, c, d, x0, length, op='new', body=None, axis='X', base=None):
    k = dict(diameter=str(d), height=str(length), base=base or [str(x0), round(float(c[0]), 4), round(float(c[1]), 4)], axis=axis, operation=op, name=name)
    if op == 'new': k['body_name'] = body
    else: k['targets'] = [body]
    cmd('solid.cylinder', **k)
def hexagon(c, af, turn=0): return [(c[0] + af / 3**.5 * cos(radians(60*i + turn)), c[1] + af / 3**.5 * sin(radians(60*i + turn))) for i in range(6)]
HOLE = 'pin_d + 2*clr_pivot'; BORE = 'pin_d + 2*clr_pin'
CAV = 'part_w/2 + clr_move'            # half width of the cavity
OUT = f'({CAV} + plate)'               # half width of the module
PX = '-(part_w/2 - cheek_w) + clr_move'   # inner face of pawl and dog
PW = 'part_w - cheek_w - clr_move'

# Trigger: full width hub, blade and shelf; the cheek on the left carries the pawl pin
cyl('Hub', T, 2*R_HUB, '-part_w/2', 'part_w', body='Trigger')
prism('Blade', BLADE, '-part_w/2', 'part_w', 'join', 'Trigger')
prism('Cheek', CHEEK, '-part_w/2', 'cheek_w', 'join', 'Trigger')
cyl('Cheek boss', P, 2*R_CHEEK, '-part_w/2', 'cheek_w', 'join', 'Trigger')
prism('Shelf', SHELF, '-part_w/2', 'part_w', 'join', 'Trigger')
cyl('Trigger pivot hole', T, HOLE, '-part_w', '2*part_w', 'cut', 'Trigger')
cyl('Pawl pin hole', P, BORE, '-part_w', '2*part_w', 'cut', 'Trigger')
# Pawl
prism('Pawl arm', PAWL, PX, PW, body='Pawl')
cyl('Pawl boss', P, 2*R_PAWL, PX, PW, 'join', 'Pawl')
cyl('Pawl hole', P, HOLE, '-part_w', '2*part_w', 'cut', 'Pawl')
cx = (V['part_w']/2 + -(V['part_w']/2 - V['cheek_w']) + V['clr_move'])/2
# spring nub, 45 degree underside in print orientation (+x side down)
cmd('sketch.create', plane='XZ', offset=str(RET_Y - 1.3), name='sk Nub')
cmd('sketch.line', points=[[cx + 1.7, -(SEAT_Z - .5)], [cx + 1.2, -SEAT_Z], [cx - .3, -(SEAT_Z + 1.5)], [cx - 1.5, -(SEAT_Z + 1.5)], [cx - 1.5, -(SEAT_Z - .5)]], closed=True)
cmd('sketch.constraint.fix', entities=[f'l{i}' for i in range(1, 6)], fixed=True)
cmd('sketch.finish'); cmd('solid.extrude', distance='2.6', operation='join', targets=['Pawl'], name='Nub', sketch='sk Nub')
# Hammer
cyl('Hammer boss', H, 2*R_HAM, '-part_w/2', 'part_w', body='Hammer')
prism('Hammer head', HEAD, '-part_w/2', 'part_w', 'join', 'Hammer')
prism('Dog', DOG, PX, PW, 'join', 'Hammer')
cyl('Hammer pivot hole', H, HOLE, '-part_w', '2*part_w', 'cut', 'Hammer')
cyl('Striker hole', 0, 'tap_d', 0, 6, 'cut', 'Hammer', axis=[0, -1, 0], base=['0', round(STRIKE_Y - 3, 4), STRIKE_Z])
cyl('Hammer spring pocket', 0, 5.8, 0, POCKET, 'cut', 'Hammer', axis=[0, 1, 0], base=['0', round(HAM_BACK, 4), SPRING_Z])
# Housing tray and cover
prism('Tray outline', OUTER, f'-{OUT}', f'{OUT} + {CAV}', body='Tray')
prism('Cavity', CAVITY, f'-({CAV})', f'4*part_w', 'cut', 'Tray')
prism('Return spring slot', RET_SLOT, cx - 2.9, 20, 'cut', 'Tray')
prism('Hammer spring slot', HAM_SLOT, -2.9, 20, 'cut', 'Tray')
prism('Cover outline', OUTER, CAV, 'plate', body='Cover')
ry = SPRING_REAR; g = V['clr_move']
prism('Spring key', [(ry + g, SPRING_Z - 2.9 + g), (-47.4, SPRING_Z - 2.9 + g), (-47.4, SPRING_Z + 2.9 - g), (ry + g, SPRING_Z + 2.9 - g)],
      3.2, f'{CAV} - 3.2', 'join', 'Cover')
for nm, c_ in (('Trigger', T), ('Hammer', H), ('Anvil', ANVIL)):
    for b in ('Tray', 'Cover'): cyl(f'{nm} pin bore {b}', c_, BORE, '-8.15', '16.3', 'cut', b)
for i, c_ in enumerate(MOUNT):
    for b in ('Tray', 'Cover'): cyl(f'Mount hole {i+1} {b}', c_, 'screw_d', '-20', '40', 'cut', b)
for i, c_ in enumerate(COVER_SCREW):
    for b in ('Tray', 'Cover'): cyl(f'Cover screw {i+1} {b}', c_, 'screw_d', '-20', '40', 'cut', b)
    cyl(f'Cover screw head {i+1}', c_, 6.4, f'{OUT} - 2.1', 10, 'cut', 'Cover')
    prism(f'Cover nut {i+1}', hexagon(c_, V['nut_af'] + 2*V['clr_snug']), '-20', f'20 - {OUT} + 4.2', 'cut', 'Tray')
# Test handle: prints on its left side
k = np.tan(radians(18))
GRIP = [(-22, 6.3), (-22, 0), (-22 - 98*k, -98), (-70 - 98*k, -98), (-70, 0), (-71, 4), (-66, 13), (-57, 24), (-51.9, 24), (-51.9, 9.5), (-48.7, 6.3)]
prism('Grip', GRIP, '-grip_w/2', 'grip_w', body='Handle')
g_ = lambda y, z: (y + z*k, z)      # follows the rake
prism('Grip window', [g_(-35, -14), g_(-35, -84), g_(-57, -84), g_(-57, -14)], '-grip_w', '2*grip_w', 'cut', 'Handle')
PLATE = [(-51.9, 6.3), (-15.6, 6.3), (-14.4, 9.7), (3, 9.7), (6, 9.7), (6, 42.4), (-48.6, 42.4), (-51.9, 39.1)]
prism('Side plate', PLATE, '-grip_w/2', 'back_w', 'join', 'Handle')
# trigger guard, opening 36 x 27 mm
GO = [(2.9, 9.7), (2.9, 32), (9, 32), (20, 21), (20, -19), (13, -26), (-31, -26), (-26, -10)]
GI = [(-23.5, 6), (-26, -9), (-28.5, -21), (11, -21), (15, -17), (15, 9.7), (2.9, 9.7)]
prism('Guard front', [(2.9, 9.7), (2.9, 32), (9, 32), (20, 21), (20, 9.7)], '-grip_w/2', '20', 'join', 'Handle')
prism('Guard bow', [(20, 9.7), (20, -19), (13, -26), (-31, -26), (-31, -21), (11, -21), (15, -17), (15, 9.7)], '-grip_w/2', '20', 'join', 'Handle')
for i, c_ in enumerate(MOUNT):
    cyl(f'Handle mount {i+1}', c_, 'screw_d', '-20', '40', 'cut', 'Handle')
    prism(f'Handle nut {i+1}', hexagon(c_, V['nut_af'] + 2*V['clr_snug']), '-20', '20 - grip_w/2 + 2.6', 'cut', 'Handle')
# Edges that meet the hand
mid = lambda p, q: [(p[0] + q[0])/2, (p[1] + q[1])/2]
def soften(name, body, segs, xs, d):
    cmd('solid.chamfer', name=name, body=body, distance=d, edges=[[x] + [round(float(v), 4) for v in mid(*s_)] for s_ in segs for x in xs])
soften('Grip edges', 'Handle', [(GRIP[1], GRIP[2]), (GRIP[2], GRIP[3]), (GRIP[3], GRIP[4])], (-15, 15), 5)
soften('Blade edges', 'Trigger', [(BLADE[i], BLADE[i+1]) for i in range(3, 7)], (-5, 5), 1)
GB = [(15, 9.7), (15, -17), (11, -21), (-28.5, -21)]
soften('Guard edges', 'Handle', [(GB[1], GB[2])] + [((20, 9.7), (20, -19)), ((20, -19), (13, -26))], (-15, 5), 1)
if True:
    cyl('REF trigger dowel', T, 3, -8, 16, body='REF dowel trigger'); cyl('REF hammer dowel', H, 3, -8, 16, body='REF dowel hammer')
    cyl('REF anvil', ANVIL, 3, -8, 16, body='REF dowel anvil'); cyl('REF pawl dowel', P, 3, -5, 10, body='REF dowel pawl')
    cyl('REF striker head', 0, 5.5, 0, 3, body='REF striker', axis=[0, 1, 0], base=[0, round(STRIKE_Y - 3, 4), STRIKE_Z])
    cyl('REF striker shank', 0, 2.6, 0, 5.9, 'join', 'REF striker', axis=[0, -1, 0], base=[0, round(STRIKE_Y - 3, 4), STRIKE_Z])
for b, col in dict(Tray='#f28c28', Cover='#f28c28', Trigger='#2f6fb4', Pawl='#f2c230', Hammer='#c0392b', Handle='#f2a03c').items():
    cmd('appearance.assign', bodies=[b], color=col)
for nm in ('trigger', 'hammer', 'anvil', 'pawl'): cmd('appearance.assign', bodies=[f'REF dowel {nm}'], color='#8a9099')
cmd('appearance.assign', bodies=['REF striker'], color='#8a9099')
# Assembly: one component per moving part, driven through a whole pull and reset
COMP = {'Housing': ['Tray', 'Cover', 'REF dowel trigger', 'REF dowel hammer', 'REF dowel anvil'], 'Trigger lever': ['Trigger', 'REF dowel pawl'],
        'Pawl lever': ['Pawl'], 'Hammer lever': ['Hammer', 'REF striker'], 'Test handle': ['Handle']}
for n_, bs in COMP.items():
    cmd('component.create', name=n_, parent='root', activate=False); cmd('component.move_bodies', bodies=bs, component=n_)
cmd('occurrence.ground', occurrence='Housing:1', grounded=True)
cmd('joint.rigid_group', occurrences=['Housing:1', 'Test handle:1'])
for n_, x, y, c_ in (('Trigger pivot', 'Housing', 'Trigger lever', T), ('Hammer pivot', 'Housing', 'Hammer lever', H), ('Pawl pivot', 'Trigger lever', 'Pawl lever', P)):
    pt = [0] + R(c_)
    cmd('joint.create', type='revolute', name=n_, flip=True, a=dict(occurrence=x, point=pt, z=[1, 0, 0]), b=dict(occurrence=y, point=pt, z=[1, 0, 0]))
pl, rel = pull(1.0); rs = reset(1.0)
rows = [(d, h + (.15 if h else 0), 0) for d, h in pl if d < rel] + [(23, 0, 0), (24, 0, 0), (25, 0, 0)] + [(d, 0, l + (.15 if l else 0)) for d, l in rs]
key = lambda j, f: dict(joint=j, points=[[i, round(float(f(r)), 3)] for i, r in enumerate(rows)])
cmd('motion.study', name='Pull and reset', steps=len(rows) - 1,
    keys=[key('Trigger pivot', lambda r: -r[0]), key('Hammer pivot', lambda r: r[1]), key('Pawl pivot', lambda r: -r[2])])
json.dump({'commands': S}, open(sys.argv[1], 'w'), indent=1)
print(len(S), 'steps')
