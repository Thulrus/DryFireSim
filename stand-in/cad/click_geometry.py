"""Click module side-view geometry (y forward, z up, mm) and its 2D mechanism check.

Origin is the centre of the trigger face at rest. Every profile that click_module.py extrudes is
defined here. Run directly (needs numpy, shapely) to check release, reset, clearances and estimated
pull:  python click_geometry.py
"""
import numpy as np
from shapely.geometry import Polygon, Point, LineString, box
from shapely.affinity import rotate
from shapely.ops import unary_union as U

T = (-6.0, 21.0)            # trigger pivot
D = 26.1                    # trigger pivot to hammer pivot
H = (T[0] - D, 21.0)        # hammer pivot
P = (-12.4, 14.6)           # pawl pivot, on the trigger
A, a = 17.0, 10.0           # pawl tip radius about T, hammer dog radius about H (overlap A+a-D = 0.9)
TIP = (T[0] - np.sqrt(A * A - 1), T[1] - 1.0)
R_HUB, R_CHEEK, R_PAWL, R_HAM = 5.0, 4.2, 3.5, 4.8
STOP = 26.0                 # trigger angle at the overtravel pad

STRIKE_Y, STRIKE_Z = H[0] + 3.0, 33.6      # striker face plane, striker axis height
ANVIL = (STRIKE_Y + 1.5, STRIKE_Z)         # 3 mm dowel across the housing
HAM_BACK = H[0] - 7.0
SPRING_Z, SPRING_REAR = 29.6, -48.9        # hammer spring axis and rear seat
RET_Y, RET_TOP = -14.4, 31.2               # return spring axis and top seat
SEAT_Z = 19.2                              # return spring seat on the pawl
POCKET = 1.5                               # hammer spring pocket depth in the hammer

circ = lambda c, r: Point(c).buffer(r, quad_segs=32)
def polar(c, r, d): return (c[0] + r * np.cos(np.radians(d)), c[1] + r * np.sin(np.radians(d)))

# --- pawl (boss is a separate cylinder)
pu0, pu1 = np.array([TIP[0] + .5, TIP[1] - 2.6]), np.array([P[0] - 1.5, P[1] - 2.2])   # underside
PAWL = [(TIP[0], TIP[1] - .5), tuple(pu0), tuple(pu1), (P[0] + .5, P[1]), (-12.0, SEAT_Z), (-17.2, SEAT_Z),
        (TIP[0] + 1.6, TIP[1] + .25), (TIP[0] + .3, TIP[1])]
# --- trigger (hub and cheek boss are cylinders)
n = np.array([pu1[1] - pu0[1], -(pu1[0] - pu0[0])]); n = n / np.hypot(*n); n = n if n[1] < 0 else -n
s0, s1 = pu0 + .05 * n, pu1 + .05 * n
s0, s1 = s0 + (s1 - s0) * .17, s0 + (s1 - s0) * .74    # clear of the hammer dog and the pawl boss
BOT = 10.6
SHELF = [tuple(s0), tuple(s1), (-16.2, BOT), (-17.2, BOT), (-19.4, 13.4)]
BLADE = [(-7, 20.5), (-1.2, 20), (-1.2, 10), (-.5, 6), (0, 1.5), (0, -1.5), (.6, -6), (1.6, -11), (-3, -12.5),
         (-5.5, -6), (-6.5, 0), (-7, 8), (-7.6, 11), (-7.6, 16)]
CHEEK = [(-9.5, 24.4), (-3, 17), (-7.4, BOT), (-17.2, BOT), (-19.4, 13.4), tuple(s0), (-14.5, 18.2)]
# --- hammer (boss is a cylinder)
_e = np.array([TIP[0], TIP[1] + .25]) - H
c = polar(H, a, np.degrees(np.arctan2(_e[1], _e[0])))
DOG = [(H[0] - 1, H[1]), (H[0] + 1, H[1] - 4.3), (c[0] - 3.5, c[1] - .35), (c[0] - .4, c[1]), (c[0], c[1] + .4),
       (c[0] - .6, c[1] + 1.6), (c[0] - 4.2, c[1] + 4.6), (H[0] + 2, H[1] + 4.8)]
HEAD = [(STRIKE_Y - 3, STRIKE_Z - 4), (STRIKE_Y - 3, STRIKE_Z + 3.6), (HAM_BACK, STRIKE_Z + 3.6), (HAM_BACK, 25.6),
        (H[0] - 4.6, H[1]), (H[0] + 4, H[1] + 2), (H[0] + 3, H[1] + 4.5)]
# --- housing
OUTER = [(-51.6, 9.6), (-48.6, 6.6), (-15.7, 6.6), (-14.7, 7.6), (-14.7, 9.6), (-.4, 10), (2.6, 10), (2.6, 39.4), (-.4, 42.4), (-48.6, 42.4), (-51.6, 39.4)]
FLOOR_EDGE = -14.7
CAVITY = [(FLOOR_EDGE, 9.6), (FLOOR_EDGE, 5), (-.4, 5), (-.4, 27.5), (-9.5, 29.5), (ANVIL[0], 29.5), (ANVIL[0], 39.4), (-47.4, 39.4),
          (-47.4, 22), (-39, 15.6), (-24.2, 15.6), (-23.4, 9.6)]
RET_SLOT = [(RET_Y - 2.9, 28), (RET_Y + 2.9, 28), (RET_Y + 2.9, RET_TOP), (RET_Y - 2.9, RET_TOP)]
HAM_SLOT = [(SPRING_REAR, SPRING_Z - 2.9), (-47, SPRING_Z - 2.9), (-47, SPRING_Z + 2.9), (SPRING_REAR, SPRING_Z + 2.9)]
MOUNT = [(-5.0, 36.0), (-44.5, 12.0)]
COVER_SCREW = [(-21.0, 36.0), (-30.5, 11.1)]

pawl = U([Polygon(PAWL), circ(P, R_PAWL)])
trig_full = U([circ(T, R_HUB), Polygon(BLADE), Polygon(SHELF)])
cheek = U([circ(T, R_HUB), circ(P, R_CHEEK), Polygon(CHEEK), Polygon(BLADE)])
screw = box(STRIKE_Y - 3, STRIKE_Z - 2.75, STRIKE_Y, STRIKE_Z + 2.75)
dog = U([Polygon(DOG), circ(H, R_HAM)])
hammer = U([dog, Polygon(HEAD), screw])
solid = Polygon(OUTER).difference(Polygon(CAVITY))      # housing at the moving parts' depth
RT = lambda g, d: rotate(g, -d, origin=T)
RH = lambda g, d: rotate(g, d, origin=H)
def pawl_at(d, lift): return RT(rotate(pawl, -lift, origin=P), d)
hits = lambda x, y: x.intersection(y).area > 1e-5

def pull(step=.25, dD=0.0):
    """[(trigger deg, hammer deg)] up to release, and the release angle. dD: error in pivot spacing."""
    from shapely.affinity import translate
    dg = lambda h: translate(RH(dog, h), -dD, 0)
    out, h = [], 0.0
    for d in np.arange(0, 35, step):
        p = pawl_at(d, 0); h0 = h
        while hits(dg(h), p):
            h += .02
            if h - h0 > 6: return out, d
        t = h
        while t > 0 and not hits(dg(t - .1), p): t -= .1
        if t <= .05 and h > 3: return out, d
        out.append((float(d), float(h)))
    return out, None

def reset(step=.5, dD=0.0):
    """[(trigger deg, pawl lift deg)] on the way back, hammer at rest. Lift None if blocked."""
    from shapely.affinity import translate
    ham = translate(hammer, -dD, 0)
    out = []
    for d in np.arange(STOP, -.01, -step):
        l = 0.0
        while l < 40 and hits(pawl_at(d, l), ham): l += .1
        out.append((float(d), l if l < 40 else None))
    return out

if __name__ == '__main__':
    for dD in (-.3, 0, .3):
        p, r = pull(dD=dD); q = reset(dD=dD)
        crossings = sum(1 for x, y in zip(q, q[1:]) if (x[1] or 0) > 0 and y[1] == 0)
        print(f'pivot spacing {D+dD:.1f}: release at {r} deg = {2*T[1]*np.sin(np.radians(r/2)):.2f} mm, hammer {p[-1][1]:.1f} deg; '
              f'reset blocked={any(l is None for _, l in q)}, max pawl lift {max(l for _, l in q):.1f}, passes {crossings}')
    p, r = pull(); q = reset()
    print('full travel to stop pad: %.2f mm' % (2 * T[1] * np.sin(np.radians(STOP / 2))))
    def gap(name, vals): m = min(vals); print(f'  {name}: {m[0]:.2f} at {m[1:]}')
    gap('trigger-housing', [(U([RT(trig_full, d), RT(cheek, d)]).distance(solid), d) for d in np.arange(0, STOP + .1, 1)])
    gap('pawl-housing', [(pawl_at(d, l).distance(solid), d, l) for d, l in q])
    gap('hammer-housing', [(RH(hammer.difference(screw), h).distance(solid), h) for h in np.arange(0, p[-1][1] + 2, 1)])
    gap('hammer-trigger, rest', [(hammer.distance(RT(trig_full, d)), d) for d in np.arange(0, STOP + .1, 1)])
    gap('hammer-trigger, pull', [(RH(hammer, h).distance(RT(trig_full, d)), d, h) for d, h in p])
    gap('pawl-trigger hub/blade', [(rotate(pawl, -l, origin=P).distance(U([circ(T, R_HUB), Polygon(BLADE)])), l) for _, l in q])
    print('  pawl into shelf: %.4f mm2' % max(rotate(pawl, -l, origin=P).intersection(Polygon(SHELF)).area for _, l in q))
    ds, hs = np.array(p).T
    for name, k, free in (('light 0.5x5x15, 1.35 N/mm', 1.35, 15), ('firm 0.6x5x14, 3.0 N/mm', 3.0, 14), ('heavy 0.6x5x16, 3.0 N/mm', 3.0, 16)):
        L0 = (HAM_BACK + POCKET) - SPRING_REAR
        v = np.array([HAM_BACK + POCKET - H[0], SPRING_Z - H[1]]); th = np.radians(hs)
        x = v[0] - (v[0] * np.cos(th) - v[1] * np.sin(th))
        E = .5 * k * ((free - L0 + x) ** 2 - (free - L0) ** 2)
        dT = np.radians(ds); y = (T[0] - RET_Y) * dT; Lr = RET_TOP - SEAT_Z
        Er = .5 * 1.35 * ((15 - Lr + y) ** 2 - (15 - Lr) ** 2)
        F = np.gradient(E + Er, dT) / T[1]
        I = 2.4e-3 * .0105 ** 2 + .9e-3 * .013 ** 2; w = np.sqrt(2e-3 * E[-1] / I)
        print(f'{name}: spring {L0:.1f} -> {L0 - x[-1]:.1f} mm, {E[-1]:.0f} mJ, peak pull {F[2:-2].max():.1f} N without friction, '
              f'strike {w*.0126:.1f} m/s, release to strike under {th[-1]/(w/2)*1e3:.1f} ms')
    print(f'return spring {RET_TOP-SEAT_Z:.1f} -> {RET_TOP-SEAT_Z-(T[0]-RET_Y)*np.radians(STOP):.1f} mm')
