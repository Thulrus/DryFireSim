"""Writes the SolidCraft command script for the click module and its test handle.

    python click_module.py OUT.json            the design to print
    python click_module.py OUT.json --motion   same, with the pawl cut free so joints can drive it
Needs numpy and shapely. Side profiles come from click_geometry.py.
"""
import json, sys
from click_geometry import *
MOTION = '--motion' in sys.argv
S = []
def cmd(c, **k): S.append({'command': c, 'params': k})
PARAMS = [('clr_move', END_PLAY, 'trigger and hammer to the rings, each side'), ('clr_pivot', CLR_PIVOT, 'trigger, hammer and cover on the posts, each side'),
          ('post_d', POST, 'pivot posts'), ('tip_d', 4, 'thin end of the posts, in the cover'), ('part_w', W, 'width of trigger and hammer'), ('spring_w', SPRING_W, 'width of the spring'),
          ('ring_h', RING_H, 'rings round the posts, above the walls'), ('ring_d', RING_D, 'outside of those rings'),
          ('post_gap', 0.2, 'cover to the step on the posts'), ('clr_seat', 0.2, 'thick end of the spring to its pads, each side'),
          ('cav', 'part_w/2 + clr_move + ring_h', 'half width of the cavity'), ('plate', '10 mm - cav', 'housing side thickness; the module stays 20 wide'),
          ('pin_w', 4.2, 'square push pins, in 4.8 holes'), ('grip_w', 30, 'grip width'), ('back_w', 4.8, 'handle side plate')]
for n_, v, d in PARAMS: cmd('parameters.add', name=n_, expression=v if isinstance(v, str) else f'{v} mm', comment=d)
V = {n_: v for n_, v, _ in PARAMS}
R = lambda p: [round(float(p[0]), 4), round(float(p[1]), 4)]
def prism(name, pts, x0, length, op='new', body=None, plane='YZ'):
    cmd('sketch.create', plane=plane, offset=str(x0), name='sk ' + name)
    cmd('sketch.line', points=[R(p) for p in pts], closed=True)
    cmd('sketch.constraint.fix', entities=[f'l{i+1}' for i in range(len(pts))], fixed=True); cmd('sketch.finish')
    k = dict(distance=str(length), operation=op, name=name, sketch='sk ' + name)
    k.update(dict(body_name=body) if op == 'new' else dict(targets=[body])); cmd('solid.extrude', **k)
def cyl(name, c_, d, x0, length, op='new', body=None, axis='X', base=None):
    k = dict(diameter=str(d), height=str(length), base=base or [str(x0), *R(c_)], axis=axis, operation=op, name=name)
    k.update(dict(body_name=body) if op == 'new' else dict(targets=[body])); cmd('solid.cylinder', **k)
def fillet(name, body, pts, r): cmd('solid.fillet', name=name, body=body, radius=r, edges=[[x, *R((y, z))] for x, y, z in pts])
def soften(name, body, segs, xs, d):
    cmd('solid.chamfer', name=name, body=body, distance=d, edges=[[x, *R(((p[0]+q[0])/2, (p[1]+q[1])/2))] for p, q in segs for x in xs])
def bore_ease(body, centres, xs, d='post_d'):
    """Chamfer both ends of the post holes: clears the squashed first layer and guides the part on."""
    r = V[d]/2 + V['clr_pivot']
    cmd('solid.chamfer', name=body + ' bore ends', body=body, distance=BORE_EASE, edges=[[x, *R((c_[0] + r, c_[1]))] for c_ in centres for x in xs])
CAV = 'cav'; OUT = '(cav + plate)'; HW = '-part_w/2'; SW = '-spring_w/2'
RING = '(part_w/2 + clr_move)'      # inner face of the rings
sq = lambda c_, h: [(c_[0]-h, c_[1]-h), (c_[0]+h, c_[1]-h), (c_[0]+h, c_[1]+h), (c_[0]-h, c_[1]+h)]

# Trigger, one piece with the pawl, the strip it bends on and the front bumper
cyl('Hub', T, 2*R_HUB, HW, 'part_w', body='Trigger')
for nm, g in (('Blade', BLADE), ('Shelf', SHELF), ('Horn', HORN), ('Bumper', TONGUE)): prism(nm, g, HW, 'part_w', 'join', 'Trigger')
cyl('Horn nose', HORN_TIP, 2*HORN_R, HW, 'part_w', 'join', 'Trigger')
if MOTION: prism('Pawl', PAWL, HW, 'part_w', body='Pawl')
else: prism('Pawl strip', FLEX, HW, 'part_w', 'join', 'Trigger'); prism('Pawl', PAWL, HW, 'part_w', 'join', 'Trigger')
cyl('Trigger pivot hole', T, 'post_d + 2*clr_pivot', -20, 40, 'cut', 'Trigger')
bore_ease('Trigger', [T], (-W/2, W/2))
soften('Blade edges', 'Trigger', [(BLADE[i], BLADE[i+1]) for i in BLADE_FRONT], (-W/2, W/2), 1)
# Hammer: printed face, and a version that takes an M3 screw
def make_hammer(b, hd):
    cyl(b + ' boss', H, 2*R_HAM, HW, 'part_w', body=b)
    prism(b + ' dog', DOG, HW, 'part_w', 'join', b); prism(b + ' head', hd, HW, 'part_w', 'join', b)
    cyl(b + ' nose', BUMP, 2*BUMP_R, HW, 'part_w', 'join', b); cyl(b + ' pivot hole', H, 'post_d + 2*clr_pivot', -20, 40, 'cut', b)
    bore_ease(b, [H], (-W/2, W/2))
make_hammer('Hammer', HEAD_PLAIN)
ANVIL_X = ('0.3 mm - cav', '2*cav - 0.6 mm')
# Spring: drawn unbent, so it overlaps the hammer and trigger by its preload
prism('Spring root', ROOT, SW, 'spring_w', body='Spring')
for nm, g in (('Hammer leaf', MAIN), ('Return leaf', RET), ('Return leg', LEG)): prism(nm, g, SW, 'spring_w', 'join', 'Spring')
fillet('Leaf roots', 'Spring', [(0, ROOT_Y, MAIN_Z), (0, ROOT_Y, MAIN_Z + MAIN_T), (0, ROOT_Y, RET_Z)], 1.2)
prism('Anvil', ANVIL, *ANVIL_X, body='Anvil')
# Housing
prism('Tray outline', OUTER, f'-{OUT}', f'{OUT} + {CAV}', body='Tray')
prism('Cavity', CAVITY, '-cav', '4*part_w', 'cut', 'Tray')
prism('Anvil slot', ANVIL_SLOT, '-cav', '4*part_w', 'cut', 'Tray')
for nm, c_ in (('Trigger', T), ('Hammer', H)):
    # the cover's ring lands on the step where the post gets thinner, so pressing on the cover cannot pinch the parts
    cyl(nm + ' ring', c_, 'ring_d', '-cav - 1 mm', '1 mm + ring_h', 'join', 'Tray')
    cyl(nm + ' post', c_, 'post_d', '-cav - 1 mm', f'cav + 1 mm + {RING} - post_gap', 'join', 'Tray')
    cyl(nm + ' post tip', c_, 'tip_d', '0', 'cav + plate - 0.2 mm', 'join', 'Tray')
# Pads hold the spring by its thick end only, away from both walls
PAD_H = '(cav - spring_w/2 - clr_seat)'
pad = lambda g, rear: [(-55.65 + g - rear, 16.85 + g), (ROOT_Y + .2 - g, 16.85 + g), (ROOT_Y + .2 - g, RET_Z + RET_T + .15 - g), (-55.65 + g - rear, RET_Z + RET_T + .15 - g)]
prism('Spring pad', pad(0, .5), '-cav - 1 mm', f'1 mm + {PAD_H}', 'join', 'Tray')
prism('Cover outline', OUTER, CAV, 'plate', body='Cover')
prism('Cover spring pad', pad(.4, 0), f'cav - {PAD_H}', f'{PAD_H} + 1 mm', 'join', 'Cover')
for nm, c_ in (('Trigger', T), ('Hammer', H)):
    cyl(nm + ' cover ring', c_, 'ring_d', RING, 'ring_h + 1 mm', 'join', 'Cover'); cyl(nm + ' post bore', c_, 'tip_d + 2*clr_pivot', -20, 40, 'cut', 'Cover')
bore_ease('Cover', [T, H], (10,), 'tip_d')       # not the inner end: the step on the post needs that face
# Test handle, prints on its left side
k = np.tan(np.radians(18)); g_ = lambda y, z: (y + z*k, z)
GRIP = [(-22, 2.9), (-22, 0), g_(-22, -98), g_(-70, -98), (-70, 0), (-71, 4), (-67, 13), (-63, 22), (-58.8, 22), (-58.8, 5.9), (-55.8, 2.9)]
prism('Grip', GRIP, '-grip_w/2', 'grip_w', body='Handle')
prism('Grip window', [g_(-35, -14), g_(-35, -84), g_(-57, -84), g_(-57, -14)], '-grip_w', '2*grip_w', 'cut', 'Handle')
prism('Side plate', [(-58.8, 2.9), (-19.8, 2.9), (-18, 8.7), (6.5, 8.7), (6.5, 41.8), (-55.5, 41.8), (-58.8, 38.5)], '-grip_w/2', 'back_w', 'join', 'Handle')
prism('Guard front', [(3.9, 8.7), (3.9, 32), (9, 32), (20, 21), (20, 8.7)], '-grip_w/2', '20', 'join', 'Handle')
prism('Guard bow', [(20, 8.7), (20, -19), (13, -26), (-31, -26), (-31, -21), (11, -21), (15, -17), (15, 8.7)], '-grip_w/2', '20', 'join', 'Handle')
soften('Grip edges', 'Handle', [(GRIP[1], GRIP[2]), (GRIP[2], GRIP[3]), (GRIP[3], GRIP[4])], (-15, 15), 5)
soften('Guard edges', 'Handle', [((15, -17), (11, -21)), ((20, 8.7), (20, -19)), ((20, -19), (13, -26))], (-15, 5), 1)
# Two push pins hold cover, tray and handle together
for i, c_ in enumerate(PINS):
    for b in ('Tray', 'Cover', 'Handle'): prism(f'Pin hole {i+1} {b}', sq(c_, 2.4), -20, 40, 'cut', b)
    prism(f'Pin catch {i+1}', [(c_[0]-3.8, c_[1]-2.4), (c_[0]+3.8, c_[1]-2.4), (c_[0]+3.8, c_[1]+2.4), (c_[0]-3.8, c_[1]+2.4)], -20, 7.5, 'cut', 'Handle')
    y = c_[0]
    PIN = [(12.6, y-3.6), (12.6, y+3.6), (10.05, y+3.6), (10.05, y+2.1), (-12.85, y+2.1), (-12.85, y+3.1), (-13.4, y+3.1), (-14.8, y+1.9), (-14.8, y+.8), (0, y+.8),
           (0, y-.8), (-14.8, y-.8), (-14.8, y-1.9), (-13.4, y-3.1), (-12.85, y-3.1), (-12.85, y-2.1), (10.05, y-2.1), (10.05, y-3.6)]
    prism(f'Push pin {i+1}', PIN, c_[1] - 2.1, 'pin_w', body=f'Pin {i+1}', plane='XY')
if not MOTION:
    # Optional steel strike: two M3 x 6 socket head screws
    make_hammer('Hammer steel', HEAD_SCREW)
    cyl('Striker screw hole', 0, 2.6, 0, 12, 'cut', 'Hammer steel', axis=[0, 1, 0], base=[0, round(STRIKE_Y + 3, 4), STRIKE_Z - .5])
    prism('Anvil steel', [(p[0] - 3 if p[0] == STRIKE_Y else p[0], p[1]) for p in ANVIL], *ANVIL_X, body='Anvil steel')
    cyl('Anvil screw hole', 0, 2.6, 0, 12, 'cut', 'Anvil steel', axis=[0, -1, 0], base=[0, round(STRIKE_Y - 3, 4), STRIKE_Z - .5])
for b, col in {'Tray': '#f28c28', 'Cover': '#f28c28', 'Trigger': '#2f6fb4', 'Hammer': '#c0392b', 'Spring': '#4c9a4a', 'Anvil': '#f2c230', 'Handle': '#f2a03c', 'Pin 1': '#f2c230', 'Pin 2': '#f2c230'}.items():
    cmd('appearance.assign', bodies=[b], color=col)
if MOTION:
    COMP = {'Housing': ['Tray', 'Cover', 'Anvil'], 'Trigger lever': ['Trigger'], 'Pawl lever': ['Pawl'], 'Hammer lever': ['Hammer']}
    for n_, bs in COMP.items(): cmd('component.create', name=n_, parent='root', activate=False); cmd('component.move_bodies', bodies=bs, component=n_)
    cmd('occurrence.ground', occurrence='Housing:1', grounded=True)
    for n_, x, y, c_ in (('Trigger pivot', 'Housing', 'Trigger lever', T), ('Hammer pivot', 'Housing', 'Hammer lever', H), ('Pawl pivot', 'Trigger lever', 'Pawl lever', P)):
        cmd('joint.create', type='revolute', name=n_, flip=True, a=dict(occurrence=x, point=[0, *R(c_)], z=[1, 0, 0]), b=dict(occurrence=y, point=[0, *R(c_)], z=[1, 0, 0]))
    pl, rel = pull(1.0); rs = reset(1.0)
    rows = [(d, h + (.15 if h else 0), -SEAT if d else 0) for d, h in pl if d < rel]
    rows += [(d, 0, 0) for d in np.arange(np.ceil(rel) + 1, STOP)] + [(d, 0, l + (.15 if l else 0)) for d, l in rs]
    key = lambda j, f: dict(joint=j, points=[[i, round(float(f(r)), 3)] for i, r in enumerate(rows)])
    cmd('motion.study', name='Pull and reset', steps=len(rows) - 1,
        keys=[key('Trigger pivot', lambda r: -r[0]), key('Hammer pivot', lambda r: r[1]), key('Pawl pivot', lambda r: -r[2])])
    print(len(rows), 'poses')
json.dump({'commands': S}, open(sys.argv[1], 'w'), indent=1)
print(len(S), 'steps')
