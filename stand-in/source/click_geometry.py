"""Click module: side-view geometry (y forward, z up, mm) and 2D mechanism check.

Origin is 5.5 mm ahead of the trigger face at rest: the face was there until it was moved back for a shorter reach. Needs numpy, shapely:  python click_geometry.py
The pawl is one piece with the trigger, joined by a thin strip that bends about P. It is printed
SEAT degrees above the shelf; the load of a pull closes that gap.
"""
import numpy as np
from shapely.geometry import Polygon, Point, LineString, box
from shapely.affinity import rotate, translate
from shapely.ops import unary_union as U, nearest_points

T, D = (-6.0, 21.0), 26.1
H = (T[0] - D, 21.0)
P = (-12.6, 14.4)
A, a, DZ = 17.0, 10.0, 1.6
TIP = np.array([T[0] - np.sqrt(A*A - DZ*DZ), T[1] - DZ])     # pawl corner when seated on the shelf
SEAT = 3.0
R_HUB, R_HAM, POST, CLR_PIVOT = 6.2, 6.2, 6.0, 0.3
STOP = 24.5
# Widths. The trigger and hammer run between raised rings round the posts, one on the tray and one on the cover, so
# they rub only close to the pivot. The rings are on the housing because everything prints on its side.
W, SPRING_W = 10.8, 11.6     # trigger and hammer; spring
END_PLAY = 0.4               # trigger and hammer to a ring, each side
RING_H, RING_D = 1.0, 9.6    # the rings: height above the wall, outside diameter
BORE_EASE = 0.5              # chamfer at the ends of the pivot holes
E_MOD = 2000.0               # printed PETG, MPa
circ = lambda c, r: Point(c).buffer(r, quad_segs=32)
def turn(p, deg, o): r = np.radians(deg); x, y = p[0]-o[0], p[1]-o[1]; return (o[0]+x*np.cos(r)-y*np.sin(r), o[1]+x*np.sin(r)+y*np.cos(r))

# --- pawl, seated pose, then turned up to the pose it is printed in
u = (TIP - np.array(P)); u = u/np.hypot(*u); nrm = np.array([u[1], -u[0]]); nrm = nrm if nrm[1] < 0 else -nrm   # downward normal
at = lambda s, d: np.array(P) + s*u + d*nrm          # s along the pawl, d below its centre line
FLEX_T, FLEX_L = 0.8, 9.5
Ltip = np.hypot(*(TIP - np.array(P)))
PAWL_S = [tuple(TIP + np.array([0, -.5])), tuple(at(Ltip - 3.6, 2.6)), tuple(at(FLEX_L/2 + .6, 1.5)), tuple(at(FLEX_L/2, .4)), tuple(at(FLEX_L/2, -.4)),
          tuple(at(FLEX_L/2 + 1, -1.6)), tuple(TIP + np.array([2.0, .3])), tuple(TIP + np.array([.3, 0]))]
PAWL = [turn(p, -SEAT, P) for p in PAWL_S]
FLEX = [turn(at(s, d), -SEAT, P) for s, d in ((FLEX_L/2 + .3, .4), (FLEX_L/2 + .3, -.4), (-FLEX_L/2 - .8, -.4), (-FLEX_L/2 - .8, .4))]
# --- trigger
SHELF = [tuple(at(Ltip - 4.4, 2.65)), tuple(at(FLEX_L/2 + .7, 1.6)), tuple(at(-FLEX_L/2 + .6, 1.5)), (-8.8, 12), (-8, 7.2), (-14.5, 7.4), (-17.4, 11.4)]
# Its rear lands on the housing's lip just past STOP, which ends the pull, and stays clear of the grip behind it
BLADE = [(-9.5, 19), (-1.6, 19), (-1.6, 9.5), (-3, 7), (-5.2, 3.2), (-5.5, 0), (-5.4, -3), (-4.7, -7.5), (-3.8, -11.5), (-6.8, -12.5), (-8.3, -6), (-9.4, 0), (-9.8, 6), (-9.5, 9), (-9.5, 13)]
BLADE_FRONT = range(3, 8)    # edges that the finger touches
HORN = [(-6, 27.2), (-12.6, 27.2), (-15.2, 25.8), (-15.2, 24.6), (-11.5, 21), (-6, 21)]
HORN_TIP = (-14.0, 25.9); HORN_R = 1.3
TONGUE = [(-1.8, 21), (-.1, 20.4), (-.1, 11), (.65, 10.4), (.65, 9.6), (-.5, 9.2), (-.9, 9.6), (-.9, 18.2), (-1.8, 18.2)]
# --- hammer: dog forward, head below the pivot, striking backwards
_r = np.array(turn(TIP, -SEAT, P)) + np.array([0, .3]) - H
c = np.array(H) + a*_r/np.hypot(*_r)
DOG = [(H[0]-1, H[1]), (H[0]+1, H[1]-5.4), (c[0]-3.5, c[1]-.35), (c[0]-.4, c[1]), (c[0], c[1]+.4), (c[0]-.6, c[1]+1.6), (-25.5, 25.4), (H[0]+3, 26.2)]
STRIKE_Y, STRIKE_Z = H[0] - 3.0, 11.0
BUMP, BUMP_R = (-26.0, 25.0), 1.5
def head(back): return [(back, 7.6), (-27.6, 7.6), (-27.6, 13.5), (H[0]+4.6, 18), (H[0]-4.6, 18), (back, 14.4)]
HEAD_PLAIN, HEAD_SCREW = head(STRIKE_Y), head(STRIKE_Y + 3)
# --- spring: one piece, two leaves from a root at the rear. Lower one drives the hammer, upper one returns the trigger
MAIN_Z = BUMP[1] + BUMP_R; ROOT_Y = -51.0
MAIN_T, MAIN_TIP, RET_T, RET_TIP = 3.6, 1.6, 4.2, 2.0
MAIN_END, RET_END = -24.6, -12.6
PRE_MAIN, PRE_RET = 0.7, 2.0          # how far each leaf is held bent at rest
RET_Z = MAIN_Z + 10.4 - RET_T  # the top stays put, so any thickness fits the same tray;                # underside of the upper leaf
LEG_Z = HORN_TIP[1] + HORN_R
def leaf(z, t0, t1, y1, pre, y_c, n=8):
    """Parabolic thickness for even stress; flat underside, drawn unbent (lower by its preload)."""
    L = y1 - ROOT_Y; top = []
    for i in range(n + 1):
        s = i/n; top.append((ROOT_Y + s*L, max(t1, t0*np.sqrt(1 - s))))
    droop = lambda y: -pre*((y - ROOT_Y)/(y_c - ROOT_Y))
    return [(y, z + droop(y)) for y, _ in (top[0], top[-1])] + [(y, z + droop(y) + t) for y, t in reversed(top)]
MAIN = leaf(MAIN_Z, MAIN_T, MAIN_TIP, MAIN_END, PRE_MAIN, BUMP[0])
RET = leaf(RET_Z, RET_T, RET_TIP, RET_END, PRE_RET, HORN_TIP[0])
# Foot of the upper leaf. The trigger's nose slides 2.8 mm forward under it during a pull, so the flat must reach well
# past the nose at full travel; the ramp ahead of it lets the nose slide back under if it is ever pushed too far.
FOOT, RAMP = -11.6, 0.8
LEG = [(-15.4, LEG_Z - PRE_RET), (FOOT, LEG_Z - PRE_RET), (FOOT + RAMP, LEG_Z - PRE_RET + RAMP), (FOOT + RAMP, LEG_Z - PRE_RET + 1.9),
       (-12.6, RET_Z - .4), (-12.6, RET_Z + .4), (-15.4, RET_Z + .4)]
ROOT = [(-55.4, 17.15), (ROOT_Y, 17.15), (ROOT_Y, RET_Z + RET_T), (-55.4, RET_Z + RET_T)]
# --- housing
LIP = -18.0                  # front end of the housing's bottom, where the trigger stops
# The notch in the bottom, under the hammer, is room for the tip of a bought pistol grip's screw
OUTER = [(-58.5, 6), (-55.7, 3.2), (-37.4, 3.2), (-36.4, 5.2), (-27, 5.2), (-26, 3.2), (-19.6, 3.2), (LIP, 4.8), (LIP, 6.4), (.7, 9), (3.6, 9), (3.6, 38.8), (.6, 41.8), (-55.5, 41.8), (-58.5, 38.8)]
CAVITY = [(LIP, 6.4), (LIP, 0), (.7, 0), (.7, 28.6), (-6.6, 28.6), (-8.2, 31), (-8.2, 38.8), (-50.8, 38.8), (-50.8, RET_Z + RET_T + .15), (-55.65, RET_Z + RET_T + .15), (-55.65, 16.85),
          (-50.8, 16.85), (-50.8, 24.8), (-41.0, 24.8), (-41, 17.6), (-38.4, 16.2), (-36.6, 14.3), (STRIKE_Y - .5, 14.3), (STRIKE_Y - .5, 6.4)]
# replaceable anvil, slid in sideways; the hook at its rear keeps it from coming forward
ANVIL = [(STRIKE_Y, 6.65), (-42.05, 6.65), (-42.05, 14.05), (-39.75, 14.05), (-39.75, 12.45), (STRIKE_Y, 12.45)]
ANVIL_SLOT = [(STRIKE_Y + .1, 6.4), (-42.2, 6.4), (-42.2, 14.3), (-39.5, 14.3), (-39.5, 12.7), (STRIKE_Y + .1, 12.7)]
PINS = [(-48.5, 10.0), (-2.0, 35.0)]      # square pins through cover, tray and handle

trig_rigid = U([circ(T, R_HUB), Polygon(BLADE), Polygon(SHELF), Polygon(HORN), circ(HORN_TIP, HORN_R)])
tongue = Polygon(TONGUE); pawl = Polygon(PAWL); flex = Polygon(FLEX)
dog = U([Polygon(DOG), circ(H, R_HAM), circ(BUMP, BUMP_R)])
hammer = U([dog, Polygon(HEAD_PLAIN)])
solid = Polygon(OUTER).difference(Polygon(CAVITY))
RT = lambda g, d: rotate(g, -d, origin=T)
RH = lambda g, d: rotate(g, d, origin=H)
def pawl_at(d, lift): return RT(rotate(pawl, -lift, origin=P), d)     # lift from the printed pose; -SEAT = seated
hits = lambda x, y: x.intersection(y).area > 1e-5

def pull(step=.25, dD=0.0):
    dg = lambda h: translate(RH(dog, h), -dD, 0)
    out, h = [], 0.0
    for d in np.arange(0, 35, step):
        p = pawl_at(d, -SEAT); h0 = h
        while hits(dg(h), p):
            h += .02
            if h - h0 > 6: return out, d
        t = h
        while t > 0 and not hits(dg(t - .1), p): t -= .1
        if t <= .05 and h > 3: return out, d
        out.append((float(d), float(h)))
    return out, None
def reset(step=.5, dD=0.0):
    ham = translate(hammer, -dD, 0); out = []
    for d in np.arange(STOP, -.01, -step):
        l = 0.0
        while l < 40 and hits(pawl_at(d, l), ham): l += .1
        out.append((float(d), l if l < 40 else None))
    return out

def beam(t0, t1, L, delta, y=None):
    """Tip-loaded leaf with parabolic thickness: force and worst strain for a tip deflection."""
    s = np.linspace(0, 1, 2001)[:-1]; x = s*L; t = np.maximum(t1, t0*np.sqrt(1 - s)); I = SPRING_W*t**3/12
    comp = np.sum((L - x)**2/(E_MOD*I))*(x[1]-x[0]); F = delta/comp
    return F, float(np.max(F*(L - x)*t/2/(E_MOD*I)))

def bent(polys, z0, y_c, delta):
    """A leaf bent up by delta at y_c: constant curvature up to there, straight beyond. z0 is its underside."""
    L = y_c - ROOT_Y
    def f(y, z):
        s = max(0.0, y - ROOT_Y); w, sl = (delta*(s/L)**2, 2*delta*s/L**2) if s <= L else (delta*(2*s/L - 1), 2*delta/L)
        return (y - (z - z0)*sl, z + w)
    return U([Polygon([f(*p) for p in Polygon(q).segmentize(.4).exterior.coords]).buffer(0) for q in polys])
def ride(polys, z0, y_c, body, hi=9.0):
    """Bend at which the leaf rests on body."""
    lo = 0.0
    for _ in range(14):
        m = (lo + hi)/2
        if bent(polys, z0, y_c, m).intersection(body).area > 1e-4: lo = m
        else: hi = m
    return hi
def reset_margin(dD, mu, stiff):
    """Slow release: spring torque left after friction at the pivot and foot, over what folding the pawl needs. Must stay above 1."""
    ham = translate(hammer, -dD, 0); T0 = np.array(T); cr = lambda a, b: a[0]*b[1] - a[1]*b[0]; worst = 99.0
    ks = E_MOD*W*FLEX_T**3/12/FLEX_L*stiff; k1 = beam(RET_T, RET_TIP, HORN_TIP[0] - ROOT_Y, 1.0)[0]
    for d, l in reset(dD=dD):
        if not l: continue
        a, b = (np.array(p.coords[0]) for p in nearest_points(pawl_at(d, l + .4), ham)); n = (a - b)/np.hypot(*(a - b)); t = np.array([-n[1], n[0]])
        rp, rt = b - np.array(turn(P, -d, T)), b - T0
        fold, back = np.array([rp[1], -rp[0]]), np.array([-rt[1], rt[0]])
        f = n - mu*np.sign((back - (back @ n)/(fold @ n)*fold) @ t)*t; m = -cr(rp, f)
        need = np.inf if m <= 0 else -cr(rt, f)*ks*np.radians(l)/m
        y, z = np.array(turn(HORN_TIP, -d, T)) - T0
        worst = min(worst, k1*(PRE_RET + z - (HORN_TIP[1] - T[1]))*(-y - mu*(z + HORN_R) - mu*POST/2)/need)
    return float(worst)
def lean_check():
    """Trigger and hammer tipped as far as the play on the posts allows: gap left between their outer edges and the side walls."""
    slope = 2*CLR_PIVOT/(W - 2*BORE_EASE); inside = Polygon(OUTER); out = {}
    for name, o, shapes in (('trigger', T, [RT(U([trig_rigid, tongue, pawl_at(0, 0)]), d) for d in np.arange(0, STOP + 1, 2)]), ('hammer', H, [RH(hammer, h) for h in range(0, 27, 2)])):
        r = max(np.hypot(p[0] - o[0], p[1] - o[1]) for s in shapes for g in getattr(s.intersection(inside), 'geoms', [s.intersection(inside)]) for p in g.exterior.coords)
        out[name] = round(float(RING_H - (r - RING_D/2)*slope), 2)
    return out
GRIP_FRONT = Polygon([(-22, 2.9), (-22, 0), (-34.7, -39), (-60, -39), (-60, 2.9)])     # printed grip, stand_in.GRIP
AR_POST = Polygon([(-28, 2.9), (-28, -28), (-23.5, -28), (-23.5, 2.9)])                # the post in front of a bought one, stand_in.ar_base
def stop_check():
    """Where the blade lands on the housing, with play in the pivot, and the gap left behind it there."""
    b = Polygon(BLADE); at_ = lambda dx, dz: next(float(d) for d in np.arange(0, 45, .1) if RT(translate(b, dx, dz), d).intersects(solid))
    s = at_(0, 0); p = [at_(x, z) for x in (-.3, .3) for z in (-.3, .3)]
    return [round(v, 2) for v in (s, min(p), max(p), RT(b, s).distance(GRIP_FRONT), RT(b, s).distance(AR_POST))]
def spring_check(d, h, lift, play=(0, 0), slack=0.0):
    """Both leaves resting on the moving parts: foot left ahead of the nose, and gaps to everything they must not touch."""
    mv = lambda g: translate(g, *play)
    n = np.array(turn(HORN_TIP, -d, T)) + play; tr = mv(RT(trig_rigid, d)); pw = mv(pawl_at(d, lift)); hm = RH(hammer, h)
    b = ride([RET, LEG], RET_Z, n[0], tr); ret = translate(bent([RET, LEG], RET_Z, n[0], b), -slack, 0)
    y_h = turn(BUMP, h, H)[0]; main = bent([MAIN], MAIN_Z, y_h, ride([MAIN], MAIN_Z, y_h, hm))
    L = n[0] - ROOT_Y; s = FOOT - ROOT_Y; zf = LEG_Z - PRE_RET
    corner = FOOT - slack - (zf - RET_Z)*2*b*min(s, L)/L**2
    root = box(ROOT_Y - 9, 0, ROOT_Y + 3, 60)
    return dict(foot=corner - (n[0] - HORN_R*2*b/L), arm_housing=ret.difference(root).distance(solid), arm_pawl=ret.distance(pw), arm_hammer=ret.distance(hm),
                arms=ret.difference(root).distance(main.difference(root)), main_housing=main.difference(root).distance(solid), main_trigger=main.distance(U([tr, pw])))

if __name__ == '__main__':
    for dD in (-.3, 0, .3):
        p, r = pull(dD=dD); q = reset(dD=dD); ls = [l for _, l in q]
        passes = sum(1 for x, y in zip(ls, ls[1:]) if (x or 0) > 0 and y == 0)
        print(f'pivot spacing {D+dD:.1f}: release at {r} deg = {2*T[1]*np.sin(np.radians((r or 0)/2)):.2f} mm, hammer {p[-1][1]:.1f} deg; blocked={None in ls}, max lift {max(99 if l is None else l for l in ls):.1f}, passes {passes}')
    p, r = pull(); q = reset()
    print('side gap when leaning:', lean_check())
    print('trigger stop, degrees: drawn, earliest, latest; then gaps to the printed grip and AR post:', stop_check())
    print('full travel %.2f mm' % (2*T[1]*np.sin(np.radians(STOP/2))))
    def gap(name, vals): m = min(vals, key=lambda v: v[0]); print(f'  {name}: {m[0]:.2f} at {[round(float(v),1) for v in m[1:]]}')
    ts = np.arange(0, STOP + .1, 1)
    gap('trigger-housing', [(RT(trig_rigid, d).distance(solid), d) for d in ts]); gap('tongue-wall at rest', [(tongue.distance(solid), 0)])
    gap('tongue-housing moving', [(RT(tongue, d).distance(solid), d) for d in ts[1:]])
    gap('pawl-housing', [(pawl_at(d, l).distance(solid), d, l) for d, l in q])
    gap('hammer dog-housing', [(RH(dog, h).distance(solid), h) for h in range(0, 26)])
    gap('hammer-housing moving', [(RH(hammer, h).distance(solid), h) for h in range(3, 26)])
    gap('hammer-trigger rest', [(hammer.distance(RT(trig_rigid, d)), d) for d in ts])
    gap('hammer-trigger pull', [(RH(hammer, h).distance(RT(trig_rigid, d)), d, h) for d, h in p])
    gap('pawl-hub/horn', [(rotate(pawl, -l, origin=P).distance(U([circ(T, R_HUB), Polygon(HORN), circ(HORN_TIP, HORN_R)])), l) for _, l in q])
    gap('pawl-shelf printed', [(U([pawl, flex.difference(Polygon(BLADE).buffer(.5))]).distance(Polygon(SHELF)), 0)])
    ds, hs = np.array(p).T
    zmax = lambda ctr, o, sgn, ang: turn(ctr, sgn*ang, o)[1]
    dm = np.array([zmax(BUMP, H, 1, h) for h in hs]) - BUMP[1]; dr = np.array([zmax(HORN_TIP, T, -1, d) for d in ds]) - HORN_TIP[1]
    dr_stop = zmax(HORN_TIP, T, -1, STOP) - HORN_TIP[1]
    Lm, Lr = BUMP[0] - ROOT_Y, HORN_TIP[0] - ROOT_Y
    Fm, em = beam(MAIN_T, MAIN_TIP, Lm, PRE_MAIN + dm[-1]); Fr, er = beam(RET_T, RET_TIP, Lr, PRE_RET + dr_stop)
    km, kr = Fm/(PRE_MAIN + dm[-1]), Fr/(PRE_RET + dr_stop)
    Em = .5*km*((PRE_MAIN + dm)**2 - PRE_MAIN**2); Er = .5*kr*((PRE_RET + dr)**2 - PRE_RET**2); dT = np.radians(ds)
    F = np.gradient(Em + Er, dT)/T[1]; Fret = np.gradient(Er, dT)/T[1]
    lift = np.radians(max(l for _, l in q)); ef = FLEX_T*lift/(2*FLEX_L); Mf = E_MOD*W*FLEX_T**3/12*lift/FLEX_L
    ham_area = hammer.area - np.pi*3.3**2; mass = ham_area*W*1.27e-3
    cen = hammer.centroid; I = mass*1e-3*(((cen.x-H[0])**2 + (cen.y-H[1])**2 + 45)*1e-6); w = np.sqrt(2e-3*Em[-1]/I)
    print(f'main leaf: {Lm:.0f} mm long, bends {PRE_MAIN+dm[-1]:.1f} mm, {Fm:.1f} N, strain {em*100:.2f} % (rest {em*100*PRE_MAIN/(PRE_MAIN+dm[-1]):.2f} %)')
    print(f'return leaf: bends {PRE_RET+dr_stop:.1f} mm, {Fr:.1f} N, strain {er*100:.2f} % (rest {er*100*PRE_RET/(PRE_RET+dr_stop):.2f} %)')
    print(f'pawl strip: strain {ef*100:.2f} %, needs {Mf/Ltip*A:.0f} N mm of return torque; return leaf gives', [(float(d), round(float(f*T[1]))) for d, f in zip(ds[::16], Fret[::16])])
    print(f'hammer {mass:.1f} g, {Em[-1]:.0f} mJ, {w*.0105:.1f} m/s, under {np.radians(hs[-1])/(w/2)*1e3:.1f} ms; pull peak {F[2:-2].max():.1f} N before friction', F[2:-2:10].round(1))
    # leaves against everything while moving
    main, ret = Polygon(MAIN), U([Polygon(RET), Polygon(LEG)])
    print('main-return gap at full bend %.2f' % (RET_Z - PRE_RET*((BUMP[0]-ROOT_Y)/(HORN_TIP[0]-ROOT_Y)) - (MAIN_Z + dm[-1] + MAIN_TIP + .2)), ' ceiling gap %.2f' % (38.8 - (RET_Z + RET_TIP + dr_stop + .3)))
    # the spring's shape through a whole pull and reset, with play in the pivot and the spring's seat both ways
    cyc = [(d, h, -SEAT) for d, h in p[::6] + p[-1:]] + [(d, 0, l) for d, l in q[::4] + q[-1:]]
    for play, slack, over in (((0, 0), 0, 0), ((.3, 0), .25, 0), ((-.3, 0), -.2, 0), ((.21, -.21), .25, 2), ((.3, 0), -.2, 2)):
        rows = [spring_check(d + (over if d == STOP else 0), h, l, play, slack) for d, h, l in cyc]
        print(f'spring, pivot play {play}, seat play {slack}, {over} deg past the stop:', {k: round(min(r[k] for r in rows), 2) for k in rows[0]})
    print('slow reset margin, friction .3/.4/.5:', {f'strip x{k}, pivot play {dD}': [round(reset_margin(dD, mu, k), 1) for mu in (.3, .4, .5)] for k in (1, 2) for dD in (0, -.3)})
