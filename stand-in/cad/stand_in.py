"""Parts and sizes shared by the handgun and rifle stand-ins. Change a fit here, then rebuild both.

Millimetres: X right, Y forward, Z up, origin at the trigger face. dy moves the phone holder forward from the handgun's.
"""
import json, math, sys
S = []
PREFIX = ['']
def cmd(c, **k):
    # feature names get a prefix, because the click module's design already uses some of them
    if c.startswith(('solid.', 'sketch.')):
        for f in ('name', 'sketch'):
            if f in k: k[f] = PREFIX[0] + k[f]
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

def prism_y(name, pts, y0, length, op='new', body=None):
    """XZ outline extruded towards +Y (this sketch plane's second axis is -Z)."""
    cmd('sketch.create', plane='XZ', offset=str(y0), name='sk ' + name)
    cmd('sketch.line', points=[R((x, -z)) for x, z in pts], closed=True)
    cmd('sketch.constraint.fix', entities=[f'l{i+1}' for i in range(len(pts))], fixed=True); cmd('sketch.finish')
    k = dict(distance=str(length), operation=op, name=name, sketch='sk ' + name)
    k.update(dict(body_name=body) if op == 'new' else dict(targets=[body])); cmd('solid.extrude', **k)
def write(): json.dump({'commands': S}, open(sys.argv[1], 'w'), indent=1); print(len(S), 'steps')

# --- sizes
M3, NUT = 3.6, 6.0              # holes for M3 screws; slots for M3 nuts (5.5 across flats)
SEAT = 49.5                     # where the bridge sits on the frame
HEAD_Z, NUT_Z = 53.1, 46.1      # bridge screws, M3 x 10: under the head, and the top of the nut. The tip ends at 43.1, module top is 41.8
YC = 78.0                       # middle of the phone, front to back, on the handgun
GD, GO, GF = 4.2, 8.5, 3.2      # phone groove: depth, half width at the mouth, half width at the floor
LIP = 1.6
COL = (53.0, 67.0); COLW = 15.0 # column that the lower jaw slides on
PADS = (46.0, 62.0)             # the four places that touch the phone, left and right of centre
JAW = (3.0, 23.0)               # clamp screws, above the lower groove's floor
PINS = [(-48.5, 10.0), (-2.0, 35.0)]        # same holes and catches as the test handle, for the same push pins
k = math.tan(math.radians(18)); g = lambda y, z: (y + z*k, z)
GRIP = [(-22, 2.9), (-22, 0), g(-22, -98), g(-70, -98), (-70, 0), (-71, 4), (-67, 13), (-65, 22), (-58.8, 22), (-58.8, 5.9), (-55.8, 2.9)]

def phone_params(up):
    """up: floor of the upper groove; the phone's top edge can never be higher."""
    for n, v, d in (('phone_l', 165, 'phone length'), ('phone_w', 78, 'phone width'), ('phone_t', 9.5, 'phone thickness with case'),
                    ('lens_in', 18, 'lens to both nearest edges, assumed')): cmd('parameters.add', name=n, expression=f'{v} mm', comment=d)
    cmd('parameters.add', name='seat_d', expression=f'({GO} mm - phone_t/2)*{GD/(GO-GF):.6f}', comment='how deep the phone sits in a groove')
    cmd('parameters.add', name='jaw_z', expression=f'{up - 2*GD} mm + 2*seat_d - phone_w', comment='height of the lower groove floor')
def frame_core(body):
    """Grip, guard and a closed loop round the click module. Prints on its left side."""
    prism('Grip', GRIP, -15, 30, body=body)
    prism('Side plate', [(-58.8, 2.9), (-19.8, 2.9), (-18, 8.7), (6.5, 8.7), (6.5, SEAT), (-58.8, SEAT)], -15, 'back_w', 'join', body)
    prism('Rear wall', [(-65, 14), (-65, SEAT), (-58.8, SEAT), (-58.8, 14)], -15, 26, 'join', body)
    prism('Bridge seat', [(-65, 42.1), (13, 42.1), (13, SEAT), (-65, SEAT)], -15, 26, 'join', body)
    prism('Front post', [(3.9, 8.7), (3.9, SEAT), (13, SEAT), (13, 30), (20, 23), (20, 8.7)], -15, 20, 'join', body)
    prism('Guard bow', [(20, 8.7), (20, -21), (13, -28), (-31, -28), (-31, -23), (11, -23), (15, -19), (15, 8.7)], -15, 20, 'join', body)
    prism('Grip window', [g(-35, -14), g(-35, -50), g(-57, -50), g(-57, -14)], -30, 60, 'cut', body)
    soften('Grip edges', body, [(x, *R(((p[0]+q[0])/2, (p[1]+q[1])/2))) for p, q in zip(GRIP[1:4], GRIP[2:5]) for x in (-15, 15)], 5)
    soften('Guard edges', body, [(x, y, z) for y, z in ((13, -21), (20, -6), (16.5, -24.5)) for x in (-15, 5)], 1)
def module_mounts(body, screws):
    """Push-pin holes for the click module, and bridge screws with nuts under the seat."""
    for i, (y, z) in enumerate(PINS):
        prism(f'Pin hole {i+1}', [(y-2.4, z-2.4), (y+2.4, z-2.4), (y+2.4, z+2.4), (y-2.4, z+2.4)], -20, 12, 'cut', body)
        prism(f'Pin catch {i+1}', [(y-3.8, z-2.4), (y+3.8, z-2.4), (y+3.8, z+2.4), (y-3.8, z+2.4)], -20, 7.5, 'cut', body)
    for i, y in enumerate(screws):
        cyl(f'Bridge screw {i+1}', [0, y, 40], M3, 12, 'Z', body); hexcut(f'Bridge nut {i+1}', (0, y), NUT, 42, NUT_Z - 42, body)
def groove(z, s, dy=0):
    """Phone groove outline; s=1 opens downward from floor z, s=-1 opens upward."""
    y = YC + dy
    return [(y-GO-LIP, z-s*GD), (y-GO, z-s*GD), (y-GF, z), (y+GF, z), (y+GO, z-s*GD), (y+GO+LIP, z-s*GD)]
def upper_pads(up, top, dy=0, body='Bridge'):
    for nm, x in (('left', -PADS[1]), ('right', PADS[0])):
        prism(f'Upper pad {nm}', groove(up, 1, dy) + [(YC+dy+GO+LIP, top), (YC+dy-GO-LIP, top)], x, PADS[1]-PADS[0], 'join', body)
def clamp_slot(z0, z1, dy=0, body='Bridge', names=('Clamp slot', 'Nut channel', 'Screw tip relief')):
    """T-slot for the clamp nuts, with a narrower slot behind it for the screw tips. Made for M3 x 14, room for x 16; leaves a 2 mm back wall."""
    for nm, w, y0, y1 in zip(names, (M3, NUT, M3), (50, 56.5, 60), (57, 60.5, 65)): box(nm, (-w/2, w/2), (y0+dy, y1+dy), (z0, z1), 'cut', body)
def lower_jaw(dy=0):
    """Drawn with its groove floor at Z 0, then moved to suit the phone."""
    box('Clamp tab', (-20, 20), ((COL[0]+dy)-5.3, (COL[0]+dy)-.3), (-7, 28), 'new', 'Lower jaw')
    for nm, x in (('left', (-20, -COLW-.3)), ('right', (COLW+.3, 20))): box(f'Cheek {nm}', x, ((COL[0]+dy)-5.3, (COL[1]+dy)), (-7, 28), body='Lower jaw')
    for nm, x in (('left', (-20, -COLW-.3)), ('right', (COLW+.3, 20))): box(f'Cheek foot {nm}', x, ((COL[0]+dy)-5.3, 72+dy), (-8, -1), body='Lower jaw')
    box('Jaw bar', (-PADS[1], PADS[1]), ((YC+dy)-GO-LIP, 84+dy), (-8, -1), body='Lower jaw')
    box('Tab foot', (-20, 20), ((COL[0]+dy)-5.3, (COL[0]+dy)-.3), (-8, -6), body='Lower jaw')
    for nm, x in (('left', -PADS[1]), ('right', PADS[0])):
        prism(f'Lower pad {nm}', groove(0, -1, dy) + [((YC+dy)+GO+LIP, -8), ((YC+dy)-GO-LIP, -8)], x, PADS[1]-PADS[0], 'join', 'Lower jaw')
    for i, z in enumerate(JAW): cyl(f'Clamp screw hole {i+1}', [0, 40+dy, z], M3, 20, 'Y', 'Lower jaw')
    cmd('solid.move', bodies=['Lower jaw'], translate=[0, 0, 'jaw_z'], name='Set jaw to phone')
def references(up, dy=0):
    """Phone, and the 45 and 60 degree camera cones, for the checks."""
    TOP = f'{up - GD} mm + seat_d'
    cmd('solid.box', corner=['-phone_l/2', f'{(YC+dy)} mm - phone_t/2', f'{TOP} - phone_w'], length='phone_l', width='phone_t', height='phone_w', operation='new', name='Phone', body_name='Phone')
    for a, t in ((45, 1.0), (60, math.sqrt(3))):
        cmd('solid.cone', diameter=6, top_radius=3 + 60*t, height=60, axis='Y', base=['phone_l/2 - lens_in', f'{(YC+dy)} mm + phone_t/2', f'{TOP} - lens_in'], operation='new', name=f'Camera view {a}', body_name=f'View {a}')
def colours(rows):
    for b, c, o in rows + [('Phone', '#4a4f57', .55), ('View 45', '#7fc4e8', .15), ('View 60', '#7fc4e8', .08)]:
        cmd('appearance.assign', bodies=[b], color=c, opacity=o)
