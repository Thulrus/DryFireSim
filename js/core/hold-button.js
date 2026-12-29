/**
 * While active() is true, `button` works by holding it (finger, mouse, Space or Enter) instead of clicking.
 * A hold never also clicks, even if active() has changed by the time it ends.
 */
export function holdButton(button, active, onDown, onUp) {
  let held = false, swallow = false;
  const down = () => { if (held) return; held = true; onDown(); };
  const up = () => { if (!held) return; held = false; swallow = true; setTimeout(() => { swallow = false; }, 50); onUp(); };
  button.style.touchAction = 'manipulation';
  button.style.userSelect = button.style.webkitUserSelect = 'none';
  button.addEventListener('pointerdown', e => {
    if (!active() || button.disabled || e.button) return;
    try { button.setPointerCapture(e.pointerId); } catch {} // so a finger that slides off still counts as holding
    down();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, up);
  const isKey = e => e.key === ' ' || e.key === 'Enter';
  button.addEventListener('keydown', e => { if (isKey(e) && (held || active())) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) down(); } });
  button.addEventListener('keyup', e => { if (isKey(e) && held) { e.preventDefault(); up(); } });
  button.addEventListener('blur', up);
  button.addEventListener('contextmenu', e => { if (held || active()) e.preventDefault(); }); // Android's long press
  button.addEventListener('click', e => { if (held || swallow || active()) e.stopImmediatePropagation(); }, true);
}
