"""Rebuilds the stand-ins, runs the CAD checks and exports the print files.

    python build.py OUTDIR [--install] [--only click-module|clamp|rail-mount|mlok-mount]
OUTDIR gets every file, in the same folders as here, and shows which print files changed. --install also copies them into the
design folders, but only if all checks pass. --only builds just that one.
Needs solidcraft-cli, and numpy and shapely for the click module, handgun and rifle. Takes one to two minutes, or half a minute for one part.
"""
import json, math, os, re, shutil, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
SRC = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(SRC)
OUT = os.path.abspath(sys.argv[1]); os.makedirs(OUT, exist_ok=True)
at = lambda *p: os.path.join(OUT, *p)
MODULE = ['Trigger', 'Hammer', 'Spring', 'Anvil', 'Tray', 'Cover', 'Pin 1', 'Pin 2']
GUN = MODULE + ['Frame', 'Bridge', 'Lower jaw', 'Weight cover']
GUN_AR = MODULE + ['AR frame', 'Bridge', 'Lower jaw']
RIFLE = MODULE + ['Receiver', 'Bridge', 'Lower jaw', 'Stock', 'Forend', 'Fore grip', 'Butt', 'Cheek rest', 'Rear sight', 'Sight jaw', 'Front sight', 'Sight jaw 2']
RIFLE_AR = ['AR receiver' if p == 'Receiver' else p for p in RIFLE]
CLAMP = ['Body', 'Jaw', 'Screw', 'Nut', 'Lower jaw']
MOUNTS = {'rail-mount': ['Body', 'Jaw', 'Lower jaw'], 'mlok-mount': ['Body', 'Lower jaw']}
THREAD = [['Screw', 'Nut', 'checked by clamp_thread']]
PRELOAD = [['Spring', 'Hammer', 'preload'], ['Spring', 'Trigger', 'preload']]     # the spring is drawn unbent
fails = []

def cmd(c, **p): return {'command': c, 'params': p}
def hits(a, b): return cmd('inspect.interference', bodies=a, against=b, exclude_pairs=THREAD if 'Screw' in a + b else PRELOAD if 'Spring' in a + b else [])
def setp(**k): return [cmd('parameters.change', name=n, expression=f'{v} mm') for n, v in k.items()]
def cli(name, script, base=None, save=None):
    if not isinstance(script, str): json.dump({'commands': script}, open(at(name + '.json'), 'w')); script = at(name + '.json')
    a = ['solidcraft-cli', 'run', script, '--results', '--json-out', at(name + '.out.json')]
    if base: a += ['--in', base]
    if save: a += ['--save', save]
    r = subprocess.run(a, cwd=OUT, capture_output=True, text=True)
    if r.returncode: raise SystemExit(f'{name} failed: {r.stderr[-600:]}')
    return json.load(open(at(name + '.out.json')))
def build(name, *args, save=None, base=None):
    s = at(save + '.script.json'); subprocess.run([sys.executable, '-B', os.path.join(SRC, name), s, *args], check=True, stdout=subprocess.DEVNULL)
    for step, r in zip(json.load(open(s))['commands'], cli(save, s, base, at(save + '.sc'))):
        if isinstance(r, dict) and r.get('warning'): report(f"{save}: {step['params'].get('name')}: {r['warning']}", False)
def report(what, ok): print(('ok    ' if ok else 'FAIL  ') + what, flush=True); ok or fails.append(what)

# where each part sits on the print bed: a point on that face. The lower jaw's depends on the phone it is set for.
BEDS = {
    'click-module': {'Tray': (-10, -54, 12), 'Cover': (10, -54, 12), 'Trigger': (-5.4, -7, 5), 'Hammer': (-5.4, -31, 11), 'Spring': (-5.8, -53, 25), 'Anvil': (-6.5, -40.5, 10),
                'Handle': (-15, -28, -5), 'Pin 1': (5, -47, 7.8), 'Hammer steel': (-5.4, -30, 11), 'Anvil steel': (-6.5, -41, 10)},
    'handgun': {'Frame': (-15, -30, 25), 'Bridge': (8, -30, 63), 'Lower jaw': (0, 50, -35.4566), 'Weight cover': (12, -70, -75), 'Fit test': (10, 60, -65)},
    'rifle': {'Receiver': (-15, -30, 25), 'Bridge': (9, 100, 88), 'Stock': (12, -240, 28), 'Forend': (9, 64, 4), 'Fore grip': (9, 100, 4), 'Rail test': (0, 305, 88), 'Rear sight': (0, -34.23, 95), 'Sight jaw': (14, -34.23, 98), 'Front sight': (0, 115.92, 95), 'Butt': (-12, -334, -40), 'Cheek rest': (-12, -162, 20)},
    'handgun-ar': {'AR frame': (-15, -30, 25), 'AR grip test': (10, -40, -197.1)}, 'rifle-ar': {'AR receiver': (-15, -30, 25)},
    'clamp': {'Body': (0, 53, 0), 'Jaw': (6.8, 56.3, 90), 'Screw': (115.8, 75, 98), 'Nut': (61.3, 85, 98)},
    'rail-mount': {'Body': (0, 53, 20.5), 'Jaw': (14, 53, 65)}, 'mlok-mount': {'Body': (0, 53, 20.5)}}
# where the files go: each design has a folder with its .sc and .step files, and the parts in print/
FOLDER = {'handgun-ar': 'handgun', 'rifle-ar': 'rifle', 'rail-mount': 'mounts/rail', 'mlok-mount': 'mounts/mlok'}
SPECIAL = {'Hammer steel': 'click-module/print/steel-strike', 'Anvil steel': 'click-module/print/steel-strike', 'Handle': 'click-module/print/test-handle',
           'AR receiver': 'rifle/print/ar-grip', 'AR frame': 'handgun/print/ar-grip', 'AR grip test': 'shared', 'Lower jaw': 'shared'}      # variants, and the part several designs use
folder = lambda d: FOLDER.get(d, d)
where = lambda d, b: os.path.join(SPECIAL.get(b, folder(d) + '/print'), fname(b))
ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None      # the handgun and rifle are built on the click module, so not alone
if ONLY not in (None, 'click-module', 'clamp', *MOUNTS): raise SystemExit('--only takes click-module, clamp, rail-mount or mlok-mount')
if ONLY: BEDS = {ONLY: BEDS[ONLY]}
fname = lambda b: 'pins-x2.3mf' if b == 'Pin 1' else b.lower().replace(' ', '-') + '.3mf'
def export(d):
    for b in BEDS[d]: os.makedirs(os.path.dirname(at(where(d, b))), exist_ok=True)
    s = [cmd('body.print_face', body=b, point=list(p)) for b, p in BEDS[d].items()]
    s += [cmd('file.export', path=at(where(d, b)), bodies=[b], lay_on_print_faces=True, quality='fine') for b in BEDS[d]]
    step = {'click-module': MODULE + ['Handle'], 'handgun': GUN + ['Phone'], 'handgun-ar': GUN_AR + ['Phone'], 'rifle': RIFLE + ['Phone'], 'rifle-ar': RIFLE_AR + ['Phone'], 'clamp': CLAMP + ['Phone'], **{m: p + ['Phone'] for m, p in MOUNTS.items()}}[d]
    cli(d + '-export', s + [cmd('file.export', path=at(d + '.step'), bodies=step)], at(d + '.sc'))
def corners(f):
    z = zipfile.ZipFile(f); t = ''.join(z.read(n).decode() for n in z.namelist() if n.endswith('.model'))
    return sorted(tuple(round(float(x), 3) for x in re.findall(r'\b[xyz]="([^"]+)"', v)) for v in re.findall(r'<vertex [^>]*>', t))

def interference(name, design, before, pairs):
    for (what, _), r in zip(pairs, [r for r in cli(name, before + [hits(a, b) for _, (a, b) in pairs], at(design + '.sc')) if isinstance(r, dict) and 'interferences' in r]):
        n = [(i.get('a'), i.get('b'), round(i.get('volume', i.get('volume_mm3', 0)), 2)) for i in r['interferences']]
        if what == 'camera 60': print(f'info  {name}: 60 degree camera view (preferred, not required): {n or "clear"}'); continue
        report(f'{name}: {what} {n or "clear"}', not n and not r['pairs_not_checked'])
def motion(i, moving, against):
    r = cli(f'motion{i}', [cmd('motion.interference', study='Pull and reset', occurrences=moving, against=against, budget_s=170)], at('module-motion.sc'))[0]
    report(f"motion: {moving[0]} against {', '.join(against)}, {r['samples']} positions", r['clear'] and not r['truncated'])
def phone(name, design, parts, l, w, t, **more):
    interference(f'{name} {l}x{w}x{t} {more or ""}', design, setp(phone_l=l, phone_w=w, phone_t=t, **more),
                 [('parts and phone', (parts + ['Phone'],)*2), ('camera 45', (['View 45'], parts)), ('camera 60', (['View 60'], parts))])

def click_module():
    g = subprocess.run([sys.executable, '-B', os.path.join(SRC, 'click_geometry.py')], capture_output=True, text=True, check=True).stdout
    open(at('geometry.txt'), 'w').write(g); rel = re.findall(r'release at ([\d.]+|None) deg.*blocked=(\w+).*passes (\d)', g)
    report('2D: one release and one reset at three pivot spacings: ' + str(rel), len(rel) == 3 and all(a != 'None' and float(a) < 24 and b == 'False' and c == '1' for a, b, c in rel))
    m = [float(x) for x in re.findall(r'[\d.]+', ' '.join(re.findall(r'\[([^\]]*)\]', g[g.index('slow reset margin'):])))]
    report(f'slow reset margin, worst {min(m)}', min(m) > 1)
    f = [(float(a), float(b)) for a, b in re.findall(r"'foot': (?:np\.float64\()?(-?[\d.]+)\)?, 'arm_housing': ([\d.]+)", g)]
    report(f'spring foot stays over the nose and off the housing, worst {min(a for a, _ in f)} and {min(b for _, b in f)} mm', len(f) == 5 and min(a for a, _ in f) > .8 and min(b for _, b in f) > .3)
    lean = [float(x) for x in re.findall(r"'(?:trigger|hammer)': (-?[\d.]+)", g[g.index('side gap when leaning'):].split('\n')[0])]
    report(f'trigger and hammer stay off the side walls when leaning, gaps {lean} mm', len(lean) == 2 and min(lean) > .15)
    n = [float(x) for x in re.findall(r'-?[\d.]+', g[g.index('AR post:') + 8:].split('\n')[0])]
    report(f'trigger stops on the housing at {n[0]} degrees, {n[1]} to {n[2]} with play; {n[3]} mm to the printed grip, {n[4]} to the AR post', n[1] > 24.5 and n[2] < 29 and min(n[3:]) > 1.5)
    with ThreadPoolExecutor(2) as ex: list(ex.map(lambda a: a(), [lambda: build('click_module.py', save='click-module'), lambda: build('click_module.py', '--motion', save='module-motion')]))
    mod = MODULE + ['Handle']; rest = [('parts', (mod, mod))]
    return [lambda: motion(1, ['Trigger lever:1'], ['Housing:1']), lambda: motion(2, ['Hammer lever:1'], ['Housing:1']), lambda: motion(3, ['Pawl lever:1'], ['Housing:1']),
            lambda: motion(4, ['Pawl lever:1'], ['Trigger lever:1', 'Hammer lever:1']), lambda: motion(5, ['Hammer lever:1'], ['Trigger lever:1']),
            lambda: interference('module', 'click-module', [], rest), lambda: interference('module loose', 'click-module', setp(clr_move=.5, clr_pivot=.4), rest),
            lambda: interference('module tight', 'click-module', setp(clr_move=.3, clr_pivot=.2, grip_w=34), rest),
            lambda: walls()]
def walls():
    """Moved sideways by nearly all their end play, trigger and hammer must stay clear; 0.1 mm further they must land on the rings and nothing else."""
    for b in ('Trigger', 'Hammer'):
        for x in (.38, -.38, .5, -.5):
            r = [r for r in cli(f'walls-{b}{x}', [cmd('solid.move', bodies=[b], translate=[x, 0, 0], name='Shift'), hits([b], ['Tray', 'Cover'])], at('click-module.sc')) if isinstance(r, dict) and 'interferences' in r][0]
            v = sum(i.get('volume', i.get('volume_mm3', 0)) for i in r['interferences']); ring = math.pi/4*(9.6**2 - 6.6**2)*.1
            report(f'{b} moved {x} mm sideways: touches {v:.2f} mm3', v == 0 if abs(x) < .4 else 0 < v <= ring + .01)
def pulled(design, body):
    """Trigger turned to its stop: still clear of the frame and the grip behind it."""
    turn = cmd('solid.move', bodies=['Trigger'], axis=[1, 0, 0], origin=[0, -6, 21], angle=-26.7, name='Pull')
    interference(design + ' trigger at its stop', design, [turn], [('frame', (['Trigger'], [body] + (['AR grip'] if 'AR' in body else [])))])
def guns():
    with ThreadPoolExecutor(4) as ex: list(ex.map(lambda n: build(n[0] + '.py', *n[1:], save='-'.join(n), base=at('click-module.sc')), (('handgun',), ('handgun', 'ar'), ('rifle',), ('rifle', 'ar'))))
    jobs = []
    for s in ((165, 78, 9.5), (140, 65, 7), (170, 82, 14), (170, 82, 7), (140, 65, 14)): jobs += [lambda s=s: phone('handgun', 'handgun', GUN, *s), lambda s=s: phone('handgun-ar', 'handgun-ar', GUN_AR, *s)]
    for s, lop, up in (((165, 78, 9.5), 340, 16), ((140, 65, 7), 320, 0), ((170, 82, 14), 360, 32), ((170, 82, 7), 320, 32), ((140, 65, 14), 360, 0)):
        jobs.append(lambda s=s, lop=lop, up=up: phone('rifle', 'rifle', RIFLE, *s, lop=lop, cheek_up=up))
    jobs.append(lambda: interference('handgun-ar', 'handgun-ar', [], [('parts, phone and grip', (GUN_AR + ['Phone', 'AR grip'],)*2), ('1 inch grip screw and click module', (['AR screw'], MODULE))]))
    for d, body in (('handgun', 'Frame'), ('handgun-ar', 'AR frame'), ('rifle', 'Receiver'), ('rifle-ar', 'AR receiver')): jobs.append(lambda d=d, body=body: pulled(d, body))
    jobs.append(lambda: interference('rifle-ar', 'rifle-ar', [], [('parts, phone and grip', (RIFLE_AR + ['Phone', 'AR grip'],)*2), ('hand on the fore grip', (['Hand'], RIFLE_AR + ['AR grip'])), ('1 inch grip screw and click module', (['AR screw'], MODULE))]))
    solid = [p for p in RIFLE if 'ight' not in p]       # everything but the clip-on sights
    jobs.append(lambda: interference('rifle', 'rifle', [], [('hand on the fore grip', (['Hand'], RIFLE + ['Phone'])), ('room for sight mounts', (['Mount room left', 'Mount room right'], solid + ['Phone']))]))
    return jobs
def clamp_fits(gaps):
    """The jaws over their travel."""
    for g in gaps: interference(f'clamp open {g}', 'clamp', setp(gap=g), [('parts', (CLAMP, CLAMP))])
def clamp_round(d):
    """A bar in the jaws: held by the V, or by the edges of the V above 41 mm."""
    r = d/2; g = 2*math.sqrt(r*r - 10.4**2) if r > 20.8 else 2*r/math.cos(math.radians(30)) - 12
    bar = cmd('solid.cylinder', diameter=str(d - .02), height='300', base=[-25 + g/2, -100, 98], axis='Y', operation='new', name='Bar', body_name='Bar')
    interference(f'clamp on {d} mm bar', 'clamp', setp(gap=round(g, 3)) + [bar], [('bar', (['Bar'], CLAMP + ['Phone']))])
def clamp_thread():
    """The jaw is moved without turning the screw, so somewhere within one 3 mm pitch the threads must be clear of each other."""
    def half(i):
        s = [c for j in range(8) for c in setp(gap=21.5 + .2*(8*i + j)) + [cmd('inspect.interference', bodies=['Screw'], against=['Nut'])]]
        return [not r['interferences'] for r in cli(f'clamp-thread{i}', s, at('clamp.sc')) if isinstance(r, dict) and 'interferences' in r]
    with ThreadPoolExecutor(2) as ex: clear = sum(ex.map(half, range(2)), [])
    play = .2*(sum(clear) - 1); report(f'clamp thread: at least {play:.1f} mm free play', .2 <= play <= .8 and len(clear) == 16)
def clamp():
    build('clamp.py', save='clamp')
    jobs = [clamp_thread, lambda: clamp_fits((2, 32, 62))] + [lambda d=d: clamp_round(d) for d in (14, 25, 41, 56)]
    return jobs + [lambda s=s: phone('clamp', 'clamp', CLAMP, *s) for s in ((165, 78, 9.5), (140, 65, 7), (170, 82, 14), (170, 82, 7), (140, 65, 14))]
def mount(m):
    build('mount.py', m.split('-')[0], save=m)
    keys = ['Key 1', 'Key 2']; ob = ['Object'] + (['T-nut 1', 'T-nut 2'] if m == 'mlok-mount' else [])
    on = ['Body'] if m == 'mlok-mount' else MOUNTS[m] + ['Phone']     # the M-LOK screws go in before the lower jaw is fitted
    return [lambda: interference(m, m, [], [('object', (MOUNTS[m] + ob + ['Phone'],)*2), ('room for the key', (keys, on + ['Object']))])] + \
        [lambda s=s: phone(m, m, MOUNTS[m], *s) for s in ((165, 78, 9.5), (140, 65, 7), (170, 82, 14), (170, 82, 7), (140, 65, 14))]
jobs = []
if ONLY in (None, 'clamp'): jobs += clamp()
for m in MOUNTS:
    if ONLY in (None, m): jobs += mount(m)
if ONLY in (None, 'click-module'): jobs += click_module()
if not ONLY: jobs += guns()
jobs += [lambda d=d: export(d) for d in BEDS]
with ThreadPoolExecutor(6) as ex: list(ex.map(lambda j: j(), jobs))
for d in BEDS:
    old = lambda b: os.path.join(ROOT, where(d, b))
    ch = [where(d, b) for b in BEDS[d] if not os.path.exists(old(b)) or corners(old(b)) != corners(at(where(d, b)))]
    print(f'{d}: ' + ('changed: ' + ', '.join(ch) if ch else 'no print file changed'))
if '--install' in sys.argv and not fails:
    for d in BEDS:
        for b in BEDS[d]: os.makedirs(os.path.dirname(os.path.join(ROOT, where(d, b))), exist_ok=True); shutil.copy(at(where(d, b)), os.path.join(ROOT, where(d, b)))
        for e in ('.sc', '.step'): shutil.copy(at(d + e), os.path.join(ROOT, folder(d)))
    print('installed')
print(f'{len(fails)} failed' if fails else 'all checks passed'); sys.exit(bool(fails))
