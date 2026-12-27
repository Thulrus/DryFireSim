"""Writes the SolidCraft script for the handgun stand-in, built around the click module.

    python handgun.py out.json        with the printed grip
    python handgun.py out.json ar     with a frame for a bought AR-15 style grip instead
    solidcraft-cli run out.json --in click-module.sc --save handgun.sc
Shared parts and fits are in stand_in.py. No numpy or shapely needed.
"""
from stand_in import *
PREFIX[0] = 'Gun '
SIGHT = 63.0                    # sight line height
UP = SIGHT - 10
SCREWS = (-50.0, -28.0, -6.0)   # bridge to frame
phone_params(UP)
cmd('solid.remove', bodies=['Handle', 'Hammer steel', 'Anvil steel'], name='Leave out test handle and steel parts')

# --- frame, with a pocket for weight low in the grip
AR_GRIP = 'ar' in sys.argv[2:]
frame_core('Frame', AR_GRIP)
if not AR_GRIP:
    prism('Weight pocket', [g(-33.5, -60.8), g(-33.5, -85.2), g(-58, -85.2), g(-58, -60.8)], -9, 40, 'cut', 'Frame')
    prism('Cover recess', [g(-30, -54), g(-30, -92), g(-61.5, -92), g(-61.5, -54)], 12, 10, 'cut', 'Frame')
    prism('Weight cover', [g(-30.3, -54.3), g(-30.3, -91.7), g(-61.2, -91.7), g(-61.2, -54.3)], 12, 3, body='Weight cover')
    for i, c in enumerate((g(-45.75, -57.3), g(-45.75, -88.4))):
        cyl(f'Cover screw pilot {i+1}', [2, *R(c)], 2.6, 20, 'X', 'Frame'); cyl(f'Cover screw hole {i+1}', [0, *R(c)], M3, 30, 'X', 'Weight cover')
module_mounts('Frame', SCREWS)

# --- bridge: sights and upper phone jaw in one piece. Prints upside down on its flat top
prism('Spine', [(-80, 55), (-66, SEAT), (16, SEAT), (COL[0], 30), (COL[1], 30), (COL[1], 54), (80, 54), (80, SIGHT), (-80, SIGHT)], -11, 22, body='Bridge')
box('Column', (-COLW, COLW), COL, (-39, 54), body='Bridge')
box('Crossbar', (-PADS[1], PADS[1]), (60, 80), (54, SIGHT), body='Bridge')
upper_pads(UP, SIGHT)
# sighting trough with a gabled floor, so it prints without support (this plane's second axis is -Z)
cmd('sketch.create', plane='XZ', name='sk Trough')
cmd('sketch.line', points=[[-5, -70], [-5, -60], [-1.6, -56.6], [1.6, -56.6], [5, -60], [5, -70]], closed=True)
cmd('sketch.constraint.fix', entities=[f'l{i+1}' for i in range(6)], fixed=True); cmd('sketch.finish')
cmd('solid.extrude', distance='300', direction='symmetric', operation='cut', name='Trough', sketch='sk Trough', targets=['Bridge'])
box('Rear sight', (-6, 6), (-80, -75), (56, SIGHT), body='Bridge'); box('Notch', (-1.8, 1.8), (-90, -70), (58, 70), 'cut', 'Bridge')
box('Front post sight', (-1.5, 1.5), (70, 74), (56, SIGHT), body='Bridge')
for i, y in enumerate(SCREWS):
    cyl(f'Bridge bolt hole {i+1}', [0, y, 45], M3, 20, 'Z', 'Bridge'); cyl(f'Bolt head {i+1}', [0, y, HEAD_Z], 6.4, 20, 'Z', 'Bridge')
clamp_slot(-50, 15)
# short copy of the column, to try the jaw, screws and nuts on before printing the bridge
box('Fit test', (-COLW, COLW), COL, (-100, -65), 'new', 'Fit test')
clamp_slot(-101, -64, 0, 'Fit test', ('Test slot', 'Test channel', 'Test relief'))
lower_jaw()
references(UP)
if AR_GRIP: ar_reference(); ar_test(); cmd('body.rename', body='Frame', name='AR frame')
colours(([('AR frame', '#f2a03c', 1)] + AR_COLOURS if AR_GRIP else [('Frame', '#f2a03c', 1), ('Weight cover', '#f28c28', 1)]) + [('Bridge', '#f2c230', 1), ('Lower jaw', '#2f6fb4', 1)])
write()
