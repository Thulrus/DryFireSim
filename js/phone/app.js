// Phone sensor client: clean 3-step Setup + edge-to-edge Shoot Screen with floating dock.
// Processes video & audio locally and sends numbers only to the PC.
import { buildLayout } from '../core/markers.js';
import { MarkerTracker } from '../core/detector.js';
import { LensCalibrator } from '../core/lens.js';
import { connectClient, normalizePeerId } from '../net/link.js';
import { TriggerDetector } from './trigger.js';
import { KeepAwake } from '../core/keep-awake.js';
import { ExposureControl, markerWhite } from './exposure.js';
import { holdButton } from '../core/hold-button.js';
import { startDebugLog } from '../core/debug-log.js';
import { CameraLog } from './camera-log.js';

const $ = id => document.getElementById(id);

const LENS_KEY_PREFIX = 'dryfiresim.lensK1.v1.';
const RES_KEY = 'dryfiresim.phoneMaxW.v1';
const EXPOSURE_KEY_PREFIX = 'dryfiresim.exposure.v1.'; // per camera: { level, bias }
const DOCK_KEY = 'dryfiresim.phoneDock.v1';
const VIEW_KEY = 'dryfiresim.phoneViewZoom.v1';

const DOCK_POSITIONS = ['bottom', 'left', 'right'];
const DOCK_LABELS = { bottom: 'Dock: Bot', left: 'Dock: L', right: 'Dock: R' };
const VIEW_MODES = [
  { id: 'fit', label: 'View: Fit', mode: 'fit', zoom: 1.0 },
  { id: 'fill', label: 'View: Fill', mode: 'cover', zoom: 1.0 },
  { id: 'z14', label: 'View: 1.4×', mode: 'cover', zoom: 1.4 },
  { id: 'z18', label: 'View: 1.8×', mode: 'cover', zoom: 1.8 },
  { id: 'z22', label: 'View: 2.2×', mode: 'cover', zoom: 2.2 },
];

const state = {
  link: null,
  stream: null,
  track: null,
  cameras: [],
  deviceId: '',
  cameraLabel: '',
  maxW: parseInt(localStorage.getItem(RES_KEY) || '800', 10) || 800,
  running: false,
  camGen: 0,
  shootMode: false,
  powerSave: false,
  showMarkers: true,
  controlsHidden: false,
  dockPos: DOCK_POSITIONS.includes(localStorage.getItem(DOCK_KEY)) ? localStorage.getItem(DOCK_KEY) : 'bottom',
  viewIdx: Math.max(0, VIEW_MODES.findIndex(v => v.id === (localStorage.getItem(VIEW_KEY) || 'fill'))),
  tracker: new MarkerTracker(),
  layout: buildLayout(1920, 1080),
  calibratingLens: false,
  calibrator: null,
  lensK1: 0,
  fps: 0,
  procMs: 0,
  frameCount: 0,
  procSum: 0,
  fpsLast: performance.now(),
  trigger: null,
  micEnabled: false,
  micWanted: false, // what the user last asked for; the mic takes a moment to start
  lastSendState: '',
  code: '',          // pairing code in use
  paired: false,
  everPaired: false, // paired with this code before, so a lost link reconnects by itself
  dialing: false,
  trainText: '',     // current training prompt
  trainPhase: '',
  trainN: 0,         // pulls recorded so far
  trainTarget: 4,
  safe: false,       // set by the Armed/Safe switch: nothing may fire
  locked: false,
  refocusing: false,
  exposure: null, // ExposureControl for the running camera
  layoutKnown: false, // until paired, the markers cannot be recognized
  pcZeroed: false,
  pcZeroing: false,
  zeroSamples: 0,
  toastTimer: null,
  debug: null,     // DebugLog, only with the local server's --debug
  cameraLog: null,
};

const video = $('video');
const overlay = $('overlay');
const viewWrap = $('viewWrap');
const mediaFit = $('mediaFit');
const octx = overlay.getContext('2d');
const work = document.createElement('canvas');
const wctx = work.getContext('2d', { willReadFrequently: true });
let grayBuf = null;

function setStatus(el, text, cls = '') {
  el.textContent = text;
  el.className = `pill ${cls}`;
}

/** Non-blocking top-edge toast — never sits in the middle of the target view. */
function showToast(text, cls = '', holdMs = 2800) {
  const el = $('shootToast');
  el.textContent = text;
  el.className = `show ${cls}`;
  if (state.toastTimer) { clearTimeout(state.toastTimer); state.toastTimer = null; }
  if (holdMs > 0) {
    state.toastTimer = setTimeout(() => { el.classList.remove('show'); }, holdMs);
  }
}

function logMsg(text) {
  $('logLine').textContent = text;
}

function updateSteps() {
  $('stepPair').classList.toggle('done', state.paired);
  $('num1').textContent = state.paired ? '✓' : '1';
  $('stepCam').classList.toggle('done', state.running && state.locked);
  $('num2').textContent = state.running && state.locked ? '✓' : '2';
  $('stepTrig').classList.toggle('done', state.micEnabled);
  $('num3').textContent = state.micEnabled ? '✓' : '3';
  $('startCamBtn').textContent = state.running ? 'Restart Camera' : 'Start Camera';
  $('lockBtn').disabled = !state.running || state.refocusing;
  updateNext();
}

/** The one thing to do next: { step, hint, label, run }. No label means there is nothing to press. */
function nextStep() {
  if (!window.isSecureContext) return { hint: 'This page cannot use the camera because its address does not start with https://. Open the https:// address instead.' };
  if (state.trigger?.training) return { step: 'stepTrig', hint: state.trainText, label: holdLabel() };
  if (state.dialing) return { step: 'stepPair', hint: state.everPaired ? 'Lost the PC. Reconnecting…' : 'Connecting to the PC…' };
  if (!state.paired) return { step: 'stepPair', hint: 'Scan the QR code on the PC, or type the code shown under it.', label: 'Pair with PC', run: connect };
  if (!state.running) return { step: 'stepCam', hint: 'Paired. Next, let the phone see the PC screen.', label: 'Start Camera', run: () => startCamera($('cameraSelect').value) };
  if (!state.micEnabled) return { step: 'stepTrig', hint: 'Turn the mic on so your trigger click fires the shot. Or skip it and tap FIRE on the Shoot Screen.', label: 'Turn Mic On', run: () => setMic(true) };
  if (!state.trigger.profile) return { step: 'stepTrig', hint: 'Teach it your trigger, so other sounds do not fire. It takes four dry pulls.', label: 'Train Trigger', run: startTriggerTrain };
  if (!state.locked) return { step: 'stepCam', hint: 'Clamp the phone to the rifle and point it at the PC screen until the markers are outlined. ' + (state.exposure?.locked
    ? 'If the picture is too bright or dark, move the Brightness slider or unlock the exposure.'
    : 'If the picture is blurry, tap Refocus & Lock.') };
  return { hint: state.pcZeroed ? 'Ready to shoot.' : 'Ready. Zero from the Shoot Screen.' };
}

function updateNext() {
  const next = nextStep();
  for (const id of ['stepPair', 'stepCam', 'stepTrig']) $(id).classList.toggle('current', next.step === id);
  if ($('nextHint').textContent !== next.hint) $('nextHint').textContent = next.hint;
  $('nextBtn').hidden = !next.label;
  if (next.label) $('nextBtn').textContent = next.label;
  $('enterShootBtn').className = next.step ? '' : 'ok';
}

function updateFireLabels() {
  const training = !!state.trigger?.training;
  document.body.classList.toggle('training', training);
  const undoable = training && !hearing() && state.trainN > 0;
  $('trainUndoBtn').disabled = $('sTrainUndoBtn').disabled = !undoable;
  $('shootFireBtn').disabled = !training && state.safe;
  $('shootFireBtn').className = training ? 'primary' : 'danger';
  $('shootFireBtn').textContent = training ? holdLabel()
    : state.safe ? 'Shots off'
    : state.pcZeroing ? `Capture Zero (${state.zeroSamples}/3)`
    : 'Fire / Tap Shot';
  $('sZeroBtn').textContent = state.pcZeroing ? 'Cancel Zero' : 'Zero (3×)';
  $('sMicBtn').textContent = state.micEnabled ? 'Mic: On' : 'Mic: Off';
}

function applyDockPos() {
  const dock = $('shootControls');
  dock.className = `pos-${state.dockPos}`;
  $('sDockBtn').textContent = DOCK_LABELS[state.dockPos];
}

/** Size & scale video+overlay together so markers stay aligned while pushing edge markers out of view. */
function applyMediaFit() {
  if (!state.shootMode) {
    mediaFit.style.width = '100%';
    mediaFit.style.height = '100%';
    mediaFit.style.transform = '';
    return;
  }
  const v = VIEW_MODES[state.viewIdx] || VIEW_MODES[1];
  $('sZoomBtn').textContent = v.label;

  const sw = window.innerWidth, sh = window.innerHeight;
  const vw = video.videoWidth || 16, vh = video.videoHeight || 9;
  const vAspect = vw / vh;
  const sAspect = sw / Math.max(1, sh);

  let bw, bh;
  if (v.mode === 'cover') {
    if (sAspect > vAspect) { bw = sw; bh = sw / vAspect; }
    else { bh = sh; bw = sh * vAspect; }
  } else {
    if (sAspect > vAspect) { bh = sh; bw = sh * vAspect; }
    else { bw = sw; bh = sw / vAspect; }
  }
  mediaFit.style.width = `${bw * v.zoom}px`;
  mediaFit.style.height = `${bh * v.zoom}px`;
  mediaFit.style.transform = 'translate(-50%, -50%)';
}

function setControlsHidden(hidden) {
  state.controlsHidden = hidden;
  document.body.classList.toggle('controls-hidden', hidden);
}

function savedLensFor(label) {
  try {
    const v = localStorage.getItem(LENS_KEY_PREFIX + (label || 'default'));
    return v != null ? parseFloat(v) || 0 : 0;
  } catch { return 0; }
}

function saveLensFor(label, k1) {
  try { localStorage.setItem(LENS_KEY_PREFIX + (label || 'default'), String(k1)); } catch {}
}

const awake = new KeepAwake(status => {
  const bad = status === 'refused' || status === 'unsupported';
  $('awakePill').hidden = $('sAwakePill').hidden = !bad;
  if (bad) logMsg("The browser will not keep this screen on. Turn off battery saver, or set a longer screen timeout in the phone's settings.");
  sendHello();
});

// Android can stop the camera, microphone and link while the screen is off or another app is open.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (state.everPaired && !state.paired) dial();
  if (state.running && state.track?.readyState === 'ended') startCamera(state.deviceId);
  if (state.micEnabled) {
    if (state.trigger.stream?.getAudioTracks()[0]?.readyState === 'ended') { state.trigger.stop(); setMic(true); }
    else state.trigger.ctx?.resume().catch(() => {});
  }
});
window.addEventListener('resize', applyMediaFit);

function enterShootMode() {
  state.shootMode = true;
  document.body.classList.add('shoot-mode');
  $('shootViewSlot').appendChild(viewWrap);
  applyDockPos();
  applyMediaFit();
  setControlsHidden(false);
  awake.want(true);
  try { document.documentElement.requestFullscreen?.()?.catch?.(() => {}); } catch {}
  if (!state.running) startCamera($('cameraSelect').value);
  const how = state.micEnabled ? '' : ' Mic is off, so tap FIRE to shoot.';
  if (!state.paired) showToast('Not paired with the PC. Go to More > Setup.', 'err', 4000);
  else if (state.pcZeroed) showToast(`Zeroed & ready.${how}`, 'ok', how ? 3500 : 2000);
  else showToast(`Tap Zero (3×) before firing.${how}`, 'warn', 3500);
  updateFireLabels();
}

function exitShootMode() {
  state.shootMode = false;
  document.body.classList.remove('shoot-mode', 'power-save', 'controls-hidden');
  state.controlsHidden = false;
  $('setupViewSlot').appendChild(viewWrap);
  applyMediaFit();
  $('sDimBtn').textContent = 'Dark';
  state.powerSave = false;
  try { if (document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {}); } catch {}
}

function togglePowerSave() {
  state.powerSave = !state.powerSave;
  document.body.classList.toggle('power-save', state.powerSave);
  $('sDimBtn').textContent = state.powerSave ? 'Cam' : 'Dark';
}

function sendHello() {
  state.link?.send({
    type: 'hello',
    info: {
      w: work.width || 0,
      h: work.height || 0,
      cameraLabel: state.cameraLabel,
      lensK1: state.lensK1,
      mic: state.micEnabled,
      trained: !!state.trigger?.profile,
      awake: awake.status === 'on',
      safe: state.safe,
    },
  });
}

function triggerFlash() {
  const el = $('clickFlash');
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 110);
}

function connect() {
  const code = normalizePeerId($('codeInput').value);
  if (!code) { logMsg('Enter the pairing code shown on the PC.'); return; }
  $('codeInput').value = code;
  // Keep the code in the address, so reloading the page pairs again.
  history.replaceState(null, '', `?peer=${encodeURIComponent(code)}`);
  state.code = code;
  state.everPaired = false;
  awake.want(true);
  dial();
}

const DIAL_TIMEOUT_MS = 12000;
const REDIAL_MS = 2500;
let dialGen = 0;
let dialTimer = null;

/** Connect to state.code, replacing any link there is. */
function dial() {
  const gen = ++dialGen, code = state.code;
  const current = fn => (...args) => { if (gen === dialGen) fn(...args); };
  clearTimeout(dialTimer);
  if (state.link) { state.link.close(); state.link = null; }
  state.paired = false;
  state.dialing = true;
  setStatus($('linkPill'), state.everPaired ? 'Reconnecting…' : 'Connecting…', 'warn');
  updateSteps();
  dialTimer = setTimeout(() => linkLost('The PC did not answer. Check that the range page is open there and that both devices are online.'), DIAL_TIMEOUT_MS);

  try {
    state.link = connectClient(code, {
      onConnect: current(() => {
        clearTimeout(dialTimer);
        state.dialing = false;
        state.paired = true;
        setStatus($('linkPill'), `Paired: ${code}`, 'ok');
        if (state.everPaired) showToast('Reconnected to the PC', 'ok', 2000);
        else logMsg('Connected to the PC.');
        state.everPaired = true;
        sendHello();
        updateSteps();
      }),
      onDisconnect: current(() => linkLost('Lost the PC.')),
      onError: current(err => {
        if (state.link?.isConnected()) return; // only the pairing service had trouble, and it is not needed now
        linkLost(err?.type === 'peer-unavailable'
          ? 'No PC is using that code. Check it against the one on the PC.'
          : `Could not connect: ${err?.message || err}`);
      }),
      onMessage: current(msg => handlePcMessage(msg)),
    });
  } catch (err) {
    linkLost(`Could not connect: ${err?.message || err}`);
  }
}

/** The link failed or dropped. Nobody wants to unclamp the phone to tap Pair, so keep trying if it worked before. */
function linkLost(why) {
  clearTimeout(dialTimer);
  state.paired = false;
  state.dialing = state.everPaired;
  if (state.everPaired) {
    setStatus($('linkPill'), 'Reconnecting…', 'warn');
    showToast('Lost the PC. Reconnecting…', 'err', 0);
    dialTimer = setTimeout(dial, REDIAL_MS);
  } else {
    setStatus($('linkPill'), 'Not paired', 'err');
    showToast(why, 'err', 5000);
    logMsg(why);
  }
  updateSteps();
}

function handlePcMessage(msg) {
  if (msg.type === 'layout' || msg.type === 'sound') state.debug?.event('from-pc', msg);
  if (msg.type === 'layout' && msg.layout) {
    state.layout = msg.layout;
    state.layoutKnown = true;
    state.tracker.setLayout(msg.layout);
    logMsg(`Layout synced (${msg.layout.w}×${msg.layout.h}).`);
  } else if (msg.type === 'zero-state') {
    state.pcZeroed = !!msg.zeroed;
    state.pcZeroing = !!msg.zeroing;
    state.zeroSamples = msg.samples || 0;
    updateFireLabels();
    if (msg.zeroing) {
      setStatus($('zeroPill'), `Zeroing ${state.zeroSamples}/3`, 'warn');
      setStatus($('sZeroPill'), `Zero ${state.zeroSamples}/3`, 'warn');
      showToast(`Zeroing ${state.zeroSamples}/3 — aim at dot & fire`, 'warn', 0);
    } else if (msg.zeroed) {
      const sp = typeof msg.spreadMrad === 'number' ? ` ±${msg.spreadMrad.toFixed(2)} mrad` : '';
      setStatus($('zeroPill'), `Zeroed${sp}`, 'ok');
      setStatus($('sZeroPill'), 'Zeroed', 'ok');
      if (msg.saved) showToast('Using your saved zero. Zero again if the phone moved on its mount.', 'warn', 4500);
      else showToast(`Zeroed${sp}. Ready.`, 'ok', 2500);
    } else {
      setStatus($('zeroPill'), 'Not zeroed', '');
      setStatus($('sZeroPill'), 'Not zeroed', 'warn');
      if (msg.cancelled) showToast('Zeroing cancelled', 'warn', 2000);
    }
    updateNext();
  } else if (msg.type === 'course') {
    $('sStartBtn').hidden = !msg.available;
    $('sStartBtn').textContent = msg.active ? 'Stop Stage' : 'Start Stage';
  } else if (msg.type === 'aim-style') {
    $('sAimBtn').disabled = false;
    $('sAimBtn').textContent = `Aim: ${msg.name}`;
  } else if (msg.type === 'sound') {
    // The PC is about to make a noise: do not hear it as a trigger click.
    const at = performance.now() + msg.inMs;
    state.trigger?.ignoreBetween(at - 80, at + msg.forMs + 250);
  } else if (msg.type === 'shot-result') {
    const dirX = `${msg.offMradX >= 0 ? 'R' : 'L'}${Math.abs(msg.offMradX).toFixed(2)}`;
    const dirY = `${msg.offMradY >= 0 ? 'U' : 'D'}${Math.abs(msg.offMradY).toFixed(2)}`;
    showToast(msg.text || `${msg.hit ? 'HIT' : 'MISS'} ${msg.yd}yd · ${dirX} ${dirY}`, msg.hit ? 'ok' : 'err', 2600);
  } else if (msg.type === 'notice' && msg.text) {
    showToast(msg.text, msg.level || 'warn', 3200);
  } else if (msg.type === 'cmd') {
    if (msg.cmd === 'lens-start') startLensCal();
    else if (msg.cmd === 'lens-stop') stopLensCal();
    else if (msg.cmd === 'lens-clear') clearLensCal();
    else if (msg.cmd === 'train-trigger') { if (!state.trigger.training) startTriggerTrain(); }
    else if (msg.cmd === 'train-hold') state.trigger.beginPull();
    else if (msg.cmd === 'train-release') state.trigger.endPull();
    else if (msg.cmd === 'train-cancel') cancelTrain();
  }
}

async function listCameras() {
  try {
    const devs = await navigator.mediaDevices.enumerateDevices();
    state.cameras = devs.filter(d => d.kind === 'videoinput');
    const sel = $('cameraSelect');
    sel.innerHTML = '';
    state.cameras.forEach((d, i) => {
      const opt = document.createElement('option');
      opt.value = d.deviceId;
      opt.textContent = d.label || `Camera ${i + 1}`;
      if (d.deviceId === state.deviceId) opt.selected = true;
      sel.appendChild(opt);
    });
  } catch {}
}

function scheduleNextFrame(gen) {
  if (!state.running || gen !== state.camGen) return;
  if (typeof video.requestVideoFrameCallback === 'function') {
    video.requestVideoFrameCallback((_, meta) => processFrame(gen, meta));
  } else {
    requestAnimationFrame(() => processFrame(gen));
  }
}

async function startCamera(deviceId = '') {
  if (!navigator.mediaDevices?.getUserMedia) {
    logMsg('Camera API unavailable. Phone cameras require HTTPS.');
    return;
  }
  const gen = ++state.camGen;
  stopCamera();
  const constraints = {
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
      width: { ideal: state.maxW },
      height: { ideal: Math.round((state.maxW * 9) / 16) },
      frameRate: { ideal: 60 },
    },
    audio: false,
  };
  try {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    if (gen !== state.camGen) { stream.getTracks().forEach(t => t.stop()); return; }
    state.stream = stream;
    video.srcObject = stream;
    await video.play();
    state.track = stream.getVideoTracks()[0];
    state.cameraLog?.watch(state.track);
    const settings = state.track.getSettings?.() || {};
    state.deviceId = settings.deviceId || deviceId;
    state.cameraLabel = state.track.label || 'default';
    state.lensK1 = savedLensFor(state.cameraLabel);
    state.tracker.setLayout(state.layout);
    state.tracker.setLens(state.lensK1);
    updateLensUi();
    await listCameras();
    setupCameraControls();
    await lockFocus();
    startExposure(gen);
    awake.want(true);
    state.running = true;
    applyMediaFit();
    setStatus($('camPill'), `${video.videoWidth}×${video.videoHeight}`, 'ok');
    logMsg('Camera on. If the picture is blurry, tap Refocus & Lock.');
    sendHello();
    updateSteps();
    scheduleNextFrame(gen);
  } catch (err) {
    setStatus($('camPill'), 'Camera error', 'err');
    logMsg(`Camera error: ${err?.message || err}`);
  }
}

function stopCamera() {
  state.running = false;
  state.locked = false;
  try { state.stream?.getTracks().forEach(t => t.stop()); } catch {}
  state.stream = null;
  state.track = null;
  state.exposure = null;
  updateExposureUi();
  updateSteps();
}

function setupCameraControls() {
  const caps = state.track?.getCapabilities?.() || {};
  const zoomRow = $('zoomRow');
  const zoomSlider = $('zoomSlider');
  if (caps.zoom && typeof caps.zoom.min === 'number' && typeof caps.zoom.max === 'number') {
    zoomRow.style.display = 'flex';
    zoomSlider.min = caps.zoom.min;
    zoomSlider.max = caps.zoom.max;
    zoomSlider.step = caps.zoom.step || 0.1;
    zoomSlider.value = state.track.getSettings?.().zoom || caps.zoom.min;
    $('zoomVal').textContent = `${Number(zoomSlider.value).toFixed(1)}×`;
  } else {
    zoomRow.style.display = 'none';
  }
  const focusModes = caps.focusMode || [];
  $('lockInfo').textContent = focusModes.length
    ? `Focus modes: ${focusModes.join(', ')}`
    : 'Manual focus lock not exposed by this browser.';
}

function startExposure(gen) {
  const key = EXPOSURE_KEY_PREFIX + state.cameraLabel;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const save = () => { try { localStorage.setItem(key, JSON.stringify(saved)); } catch {} };
  state.exposure = new ExposureControl(state.track, {
    start: saved.level ?? null,
    bias: saved.bias ?? 0,
    onChange: () => { if (gen === state.camGen) updateExposureUi(); },
    onGood: level => { saved.level = level; save(); },
  });
  state.saveBias = bias => { saved.bias = bias; save(); };
  $('expSlider').value = state.exposure.bias;
  updateExposureUi();
}

function updateExposureUi() {
  const e = state.exposure;
  $('expSlider').disabled = !e?.applied || e.kind === 'none';
  $('expLockBtn').disabled = $('sExpBtn').disabled = !e?.canLock;
  $('expLockBtn').textContent = e?.locked ? 'Unlock Exposure' : 'Lock Exposure';
  $('sExpBtn').textContent = e?.locked ? 'Exp: Locked' : 'Exp: Auto';
  $('expInfo').textContent = !e ? 'Exposure follows the markers on the PC screen.' : `${e.locked ? 'Locked. ' : ''}${e.describe()}`;
}

function toggleExposureLock() {
  const e = state.exposure;
  if (!e?.canLock) return;
  e.setLocked(!e.locked);
  if (state.shootMode) showToast(e.locked ? 'Exposure locked' : 'Exposure follows the markers', 'ok', 1800);
}

/** Let the camera focus on what it sees now, then hold focus there. */
async function refocusAndLock() {
  const track = state.track;
  if (!track?.applyConstraints) return;
  const caps = track.getCapabilities?.() || {};
  const auto = {};
  for (const mode of ['focusMode', 'whiteBalanceMode']) {
    if (caps[mode]?.includes('continuous')) auto[mode] = 'continuous';
  }
  state.refocusing = true;
  updateSteps();
  if (Object.keys(auto).length) {
    logMsg('Focusing. Hold the phone still, pointed at the PC screen.');
    try { await track.applyConstraints({ advanced: [auto] }); } catch {}
    await new Promise(r => setTimeout(r, 1800));
  }
  const same = track === state.track; // false if the camera was restarted meanwhile
  if (same) await lockFocus();
  state.refocusing = false;
  updateSteps();
  if (!same) return;
  if (state.pcZeroed) logMsg('Focus changed, so zero the rifle again.');
}

/** Hold focus and white balance. Exposure is ExposureControl's job. */
async function lockFocus() {
  if (!state.track?.applyConstraints) return;
  const caps = state.track.getCapabilities?.() || {};
  const adv = {};
  if (caps.focusMode?.includes('manual')) {
    adv.focusMode = 'manual';
    const curDist = state.track.getSettings?.().focusDistance;
    if (typeof curDist === 'number' && caps.focusDistance) adv.focusDistance = curDist;
  } else if (caps.focusMode?.includes('single-shot')) {
    adv.focusMode = 'single-shot';
  }
  // Separate sets, because the browser silently skips a whole set if any value in it is out of range.
  const sets = [];
  if (Object.keys(adv).length) sets.push(adv);
  if (caps.whiteBalanceMode?.includes('manual')) sets.push({ whiteBalanceMode: 'manual' });
  if (sets.length) {
    try {
      await state.track.applyConstraints({ advanced: sets });
      logMsg(adv.focusMode && state.track?.getSettings?.().focusMode === 'continuous' ? 'The camera kept its own autofocus.' : 'Focus locked.');
    } catch (e) {
      logMsg(`Partial lock (${e?.message || 'unsupported'})`);
    }
  } else {
    logMsg('No manual focus lock available in this browser.');
  }
}

function updateLensUi() {
  $('lensVal').textContent = `k1 = ${state.lensK1.toFixed(4)}`;
}

function startLensCal() {
  if (!work.width) { logMsg('Start camera first.'); return; }
  state.calibratingLens = true;
  state.calibrator = new LensCalibrator(work.width, work.height);
  $('lensBtn').textContent = 'Finish Lens Cal';
  logMsg('Slowly sweep so the screen visits corners & edges.');
}

function stopLensCal() {
  if (!state.calibratingLens || !state.calibrator) return;
  state.calibratingLens = false;
  $('lensBtn').textContent = 'Calibrate Lens';
  const res = state.calibrator.solve();
  if (res) {
    state.lensK1 = res.k1;
    state.tracker.setLens(res.k1);
    saveLensFor(state.cameraLabel, res.k1);
    updateLensUi();
    logMsg(`Lens saved: k1=${res.k1.toFixed(4)} (${res.before.toFixed(2)}→${res.after.toFixed(2)} px)`);
    state.link?.send({ type: 'lens', done: true, k1: res.k1, before: res.before, after: res.after, views: state.calibrator.frames.length });
  } else {
    logMsg(`Need more varied views (${state.calibrator.frames.length}/8).`);
  }
  state.calibrator = null;
}

function clearLensCal() {
  state.lensK1 = 0;
  state.tracker.setLens(0);
  saveLensFor(state.cameraLabel, 0);
  updateLensUi();
  logMsg('Lens correction cleared (k1 = 0).');
}

function micMsg(text) {
  $('micMsg').textContent = text;
}

function initTrigger() {
  state.trigger = new TriggerDetector({
    onClick: ev => {
      if (!state.micEnabled) return;
      if (state.safe) {
        micMsg('Click heard, but the switch is on Safe.');
        if (state.shootMode) showToast('Safe: click ignored', 'ok', 1200);
        return;
      }
      if (!state.link?.isConnected()) {
        micMsg('Click heard, but the PC is not paired.');
      } else {
        state.link.send({ type: 'click', t: ev.t, peak: ev.peak, match: ev.match, source: ev.source });
        micMsg(state.trigger.profile ? `Click sent (${(ev.match * 100).toFixed(0)}% match).` : 'Click sent.');
      }
      triggerFlash();
    },
    onReject: info => {
      if (info.reason === 'reset') {
        micMsg('Ignored a trigger reset or other sound from training.');
      } else if (info.reason === 'mismatch') {
        const got = (info.match * 100).toFixed(0), need = (info.minMatch * 100).toFixed(0);
        micMsg(`Ignored a different sound (${got}% match, needs ${need}%).`);
        // Otherwise a missed trigger pull looks like nothing happened at all.
        setStatus($('sMicPill'), `Ignored: ${got}% of ${need}%`, 'warn');
        clearTimeout(state.micPillTimer);
        state.micPillTimer = setTimeout(setMicUi, 2500);
      }
    },
    onLevel: (peak, thresh) => {
      if (state.shootMode) return;
      $('micBar').style.width = `${Math.min(100, peak * 250)}%`;
      $('micThresh').style.left = `${Math.min(98, thresh * 250)}%`;
      $('micBar').style.background = peak >= thresh ? '#ff5a5f' : '#2bd576';
    },
    onTrainProgress: ({ phase, n, target }) => {
      const text = {
        ready: `Hold the button, pull the trigger, then let go of the button before you reset. ${n} of ${target} done.`,
        wait: 'Keep holding…',
        listen: 'Listening. Pull the trigger, then let go of the button.',
        got: `Got pull ${n} of ${target}. Reset the trigger, then hold the button for the next pull.`,
        unheard: 'No click heard while you held the button. Move the phone closer to the trigger and try again.',
        short: 'That was too quick. Keep holding the button until after the trigger clicks.',
        again: 'Those pulls did not all sound alike. Hold the button and pull once more.',
        done: 'Trained. Only sounds like your trigger will fire.',
        failed: 'Training failed: the pulls sounded too different. Move the phone closer or to a quieter place and try again.',
      }[phase];
      micMsg(text);
      Object.assign(state, { trainText: text, trainPhase: phase, trainN: n, trainTarget: target });
      state.link?.send({ type: 'train', phase, text, n });
      if (phase === 'got' || phase === 'again' || phase === 'done') triggerFlash();
      updateFireLabels();
      updateNext();
      if (state.shootMode) showToast(text, phase === 'done' || phase === 'got' || phase === 'listen' ? 'ok' : phase === 'failed' ? 'err' : 'warn', phase === 'done' || phase === 'failed' ? 3500 : 0);
      if (phase === 'done') {
        $('trainBtn').textContent = 'Retrain Trigger';
        setMicUi();
        sendHello();
      }
    },
  });
  $('sensSlider').value = state.trigger.sensitivity;
  $('sensVal').textContent = `${state.trigger.sensitivity.toFixed(1)}×`;
  $('matchSlider').value = state.trigger.minMatch;
  $('matchVal').textContent = `${Math.round(state.trigger.minMatch * 100)}%`;
  if (state.trigger.profile) $('trainBtn').textContent = 'Retrain Trigger';
}

function setMicUi(error = false) {
  const on = state.micEnabled;
  const label = error ? 'Mic error' : !on ? (state.micWanted ? 'Mic starting' : 'Mic off') : state.trigger.profile ? 'Mic (trained)' : 'Mic on';
  const cls = error ? 'err' : on ? 'ok' : '';
  setStatus($('micPill'), label, cls);
  setStatus($('sMicPill'), label, cls);
  $('micBtn').textContent = state.micWanted ? 'Turn Mic Off' : 'Turn Mic On';
  if (!on) $('micBar').style.width = '0%';
  updateFireLabels();
  updateSteps();
}

async function setMic(want) {
  state.micWanted = want;
  if (!want) {
    cancelTrain();
    state.trigger.stop();
    state.micEnabled = false;
    setMicUi();
    micMsg('Mic is off. Use the FIRE button, or turn it on again.');
    sendHello();
    return;
  }
  setMicUi();
  try {
    await state.trigger.start();
    if (!state.micWanted) return; // turned off while starting
    state.micEnabled = true;
    setMicUi();
    if (!state.trigger.training) micMsg(state.trigger.profile
      ? 'Listening for your trigger.'
      : 'Listening for any sharp click, which can include the trigger reset. Train it to ignore other sounds.');
    sendHello();
  } catch (err) {
    if (!state.micWanted) return;
    state.trigger.stop();
    state.micWanted = false;
    state.micEnabled = false;
    setMicUi(true);
    micMsg(`Mic error: ${err?.message || err}`);
  }
}

const toggleMic = () => setMic(!state.micWanted);

async function startTriggerTrain() {
  if (!state.micEnabled) await setMic(true);
  if (!state.micEnabled) {
    state.link?.send({ type: 'train', phase: 'failed', text: 'The phone could not turn its microphone on. Look at the phone for the reason.' });
    return;
  }
  state.trigger.startTraining();
}

/** The button is held and a pull is being recorded. */
const hearing = () => state.trainPhase === 'wait' || state.trainPhase === 'listen';
const holdLabel = () => (hearing() ? 'Let Go After the Click' : `Hold for Pull ${state.trainN + 1}`);
const undoPull = () => state.trigger.undoPull();

/** Stop shots at the source. The PC is told too, so its own Fire button and Space key obey the switch. */
function setSafe(safe) {
  state.safe = safe;
  const btn = $('sSafeBtn');
  btn.className = safe ? 'safe' : 'armed';
  btn.setAttribute('aria-pressed', String(safe));
  btn.querySelector('strong').textContent = safe ? 'Safe' : 'Armed';
  btn.querySelector('span').textContent = safe ? 'tap to arm' : 'tap for safe';
  $('safePill').hidden = $('sSafePill').hidden = !safe;
  showToast(safe ? 'Safe: nothing will fire' : 'Armed: shots are on', safe ? 'ok' : 'warn', 1800);
  updateFireLabels();
  sendHello();
}

function cancelTrain() {
  if (!state.trigger.training) return;
  state.trigger.cancelTraining();
  $('shootToast').classList.remove('show');
  updateFireLabels();
  state.link?.send({ type: 'train', phase: 'cancelled' });
  micMsg('Training cancelled.');
  updateNext();
}

function sendTapShot() {
  if (state.safe) return;
  if (!state.link?.isConnected()) {
    logMsg('Pair with the PC first.');
    showToast('Pair with PC first', 'err', 2200);
    return;
  }
  state.link.send({ type: 'click', t: performance.now(), peak: 1, match: 1, source: 'tap' });
  triggerFlash();
  logMsg(state.pcZeroing ? 'Zero sample sent.' : 'Tap shot sent.');
}

function drawOverlay(r, w, h) {
  if (state.powerSave || !state.showMarkers) return;
  if (overlay.width !== w || overlay.height !== h) { overlay.width = w; overlay.height = h; }
  octx.clearRect(0, 0, w, h);
  if (!r) return;
  octx.lineWidth = Math.max(1.2, w / 520);
  octx.strokeStyle = 'rgba(43,213,118,0.65)';
  for (const item of r.corners) {
    octx.beginPath();
    item.q.forEach(([x, y], i) => (i ? octx.lineTo(x, y) : octx.moveTo(x, y)));
    octx.closePath();
    octx.stroke();
  }
}

function processFrame(gen, meta) {
  if (!state.running || gen !== state.camGen) return;
  if (video.readyState >= 2 && video.videoWidth > 0) {
    const t0 = performance.now();
    const scale = Math.min(1, state.maxW / video.videoWidth);
    const w = Math.max(160, Math.round(video.videoWidth * scale));
    const h = Math.max(90, Math.round(video.videoHeight * scale));
    if (work.width !== w || work.height !== h) {
      work.width = w;
      work.height = h;
      grayBuf = new Uint8Array(w * h);
    }
    const marks = [], mark = stage => { if (state.cameraLog) marks.push([stage, performance.now()]); };
    wctx.drawImage(video, 0, 0, w, h);
    mark('draw');
    const img = wctx.getImageData(0, 0, w, h).data;
    mark('read');
    for (let i = 0, j = 0; i < grayBuf.length; i++, j += 4) {
      grayBuf[i] = (img[j] * 77 + img[j + 1] * 150 + img[j + 2] * 29) >> 8;
    }

    mark('gray');
    const r = state.tracker.process(grayBuf, w, h);
    mark('track');
    const white = r ? markerWhite(grayBuf, w, h, r.corners) : null;
    if (state.layoutKnown) state.exposure?.update(white, t0);
    const t1 = performance.now();
    state.procSum += t1 - t0;

    if (r) {
      state.locked = true;
      state.link?.send({
        type: 'pose', t: t0, H: r.H, n: r.n, rms: r.rms, w, h,
        fps: Math.round(state.fps), ms: Math.round(state.procMs),
      });
      const txt = `Lock ${r.n}/8`;
      setStatus($('trackPill'), `${txt} · ${r.rms.toFixed(2)}px`, 'ok');
      setStatus($('sTrackPill'), txt, 'ok');
      state.lastSendState = 'lock';

      if (state.calibratingLens && state.calibrator) {
        state.calibrator.add(r.src, r.dst);
        const pct = Math.round(state.calibrator.progress * 100);
        logMsg(`Lens sweep: ${state.calibrator.frames.length} views (${pct}%)`);
        state.link?.send({ type: 'lens', done: false, progress: state.calibrator.progress, views: state.calibrator.frames.length });
      }
    } else {
      state.locked = false;
      if (state.lastSendState !== 'lost') {
        state.link?.send({ type: 'lost', t: t0 });
        state.lastSendState = 'lost';
      }
      setStatus($('trackPill'), 'Searching…', 'warn');
      setStatus($('sTrackPill'), 'Searching', 'warn');
    }

    drawOverlay(r, w, h);
    mark('ui');
    if (state.layoutKnown) state.cameraLog?.frame({ t0, marks, meta, result: r, gray: grayBuf, w, h, white });

    state.frameCount++;
    if (t1 - state.fpsLast >= 500) {
      state.fps = (state.frameCount * 1000) / (t1 - state.fpsLast);
      state.procMs = state.procSum / Math.max(1, state.frameCount);
      state.frameCount = 0;
      state.procSum = 0;
      state.fpsLast = t1;
      $('fpsText').textContent = `${state.fps.toFixed(0)} fps · ${state.procMs.toFixed(0)}ms`;
      $('sFpsPill').textContent = `${state.fps.toFixed(0)} fps`;
      updateExposureUi();
      updateSteps();
    }
  }
  scheduleNextFrame(gen);
}

// Wire UI
for (const id of ['nextBtn', 'shootFireBtn']) {
  holdButton($(id), () => !!state.trigger?.training, () => state.trigger.beginPull(), () => state.trigger.endPull());
}
$('resSelect').value = String(state.maxW);
$('pairBtn').addEventListener('click', connect);
$('startCamBtn').addEventListener('click', () => startCamera($('cameraSelect').value));
$('cameraSelect').addEventListener('change', e => startCamera(e.target.value));
$('resSelect').addEventListener('change', e => {
  state.maxW = parseInt(e.target.value, 10) || 800;
  try { localStorage.setItem(RES_KEY, String(state.maxW)); } catch {}
  if (state.running) startCamera(state.deviceId);
});
$('lockBtn').addEventListener('click', refocusAndLock);
$('expLockBtn').addEventListener('click', toggleExposureLock);
$('sExpBtn').addEventListener('click', toggleExposureLock);
$('expSlider').addEventListener('input', e => {
  const bias = parseFloat(e.target.value);
  state.exposure?.setBias(bias);
  state.saveBias?.(bias);
});
$('nextBtn').addEventListener('click', () => nextStep().run?.());
$('zoomSlider').addEventListener('input', async e => {
  const z = parseFloat(e.target.value);
  $('zoomVal').textContent = `${z.toFixed(1)}×`;
  if (state.track?.applyConstraints) {
    try { await state.track.applyConstraints({ advanced: [{ zoom: z }] }); } catch {}
  }
});
$('lensBtn').addEventListener('click', () => (state.calibratingLens ? stopLensCal() : startLensCal()));
$('clearLensBtn').addEventListener('click', clearLensCal);
$('micBtn').addEventListener('click', toggleMic);
$('sMicBtn').addEventListener('click', toggleMic);
$('trainBtn').addEventListener('click', startTriggerTrain);
$('clearTrigBtn').addEventListener('click', () => {
  state.trigger.clearProfile();
  $('trainBtn').textContent = 'Train Trigger (4×)';
  setMicUi();
  micMsg('Trained click forgotten. Any sharp click will fire.');
  sendHello();
});
$('sensSlider').addEventListener('input', e => {
  state.trigger.sensitivity = parseFloat(e.target.value);
  state.trigger.saveSettings();
  $('sensVal').textContent = `${state.trigger.sensitivity.toFixed(1)}×`;
});
$('matchSlider').addEventListener('input', e => {
  state.trigger.minMatch = parseFloat(e.target.value);
  state.trigger.saveSettings();
  $('matchVal').textContent = `${Math.round(state.trigger.minMatch * 100)}%`;
});

// Shoot screen controls
$('enterShootBtn').addEventListener('click', enterShootMode);
$('exitShootBtn').addEventListener('click', exitShootMode);
$('sDimBtn').addEventListener('click', togglePowerSave);
$('shootFireBtn').addEventListener('click', sendTapShot);
$('sSafeBtn').addEventListener('click', () => setSafe(!state.safe));
for (const id of ['trainUndoBtn', 'sTrainUndoBtn']) $(id).addEventListener('click', undoPull);
for (const id of ['trainCancelBtn', 'sTrainCancelBtn']) $(id).addEventListener('click', cancelTrain);
$('sAimBtn').addEventListener('click', () => state.link?.send({ type: 'cmd', cmd: 'aim-next' }));
$('sZeroBtn').addEventListener('click', () => {
  if (!state.link?.isConnected()) { showToast('Pair with PC first', 'err', 2200); return; }
  if (state.safe && !state.pcZeroing) { showToast('Zeroing needs shots. Tap Safe to arm first.', 'warn', 3000); return; }
  state.link.send({ type: 'cmd', cmd: state.pcZeroing ? 'zero-cancel' : 'zero-start' });
});
$('sStartBtn').addEventListener('click', () => state.link?.send({ type: 'cmd', cmd: 'stage-toggle' }));
$('sDockBtn').addEventListener('click', () => {
  const next = (DOCK_POSITIONS.indexOf(state.dockPos) + 1) % DOCK_POSITIONS.length;
  state.dockPos = DOCK_POSITIONS[next];
  try { localStorage.setItem(DOCK_KEY, state.dockPos); } catch {}
  applyDockPos();
});
$('sZoomBtn').addEventListener('click', () => {
  state.viewIdx = (state.viewIdx + 1) % VIEW_MODES.length;
  try { localStorage.setItem(VIEW_KEY, VIEW_MODES[state.viewIdx].id); } catch {}
  applyMediaFit();
});
$('sMarkersBtn').addEventListener('click', () => {
  state.showMarkers = !state.showMarkers;
  document.body.classList.toggle('hide-markers', !state.showMarkers);
  $('sMarkersBtn').textContent = state.showMarkers ? 'Boxes: On' : 'Boxes: Off';
});
$('sMoreBtn').addEventListener('click', () => {
  const row = $('sMoreRow');
  row.hidden = !row.hidden;
  $('sMoreBtn').textContent = row.hidden ? 'More' : 'Less';
  $('sMoreBtn').setAttribute('aria-expanded', String(!row.hidden));
});
$('sHideBtn').addEventListener('click', e => {
  e.stopPropagation();
  setControlsHidden(true);
});
// Tapping anywhere on the camera background brings hidden controls back
$('shootViewSlot').addEventListener('click', () => {
  if (state.controlsHidden) setControlsHidden(false);
});

initTrigger();

const showRecording = on => { $('debugPill').hidden = $('sDebugPill').hidden = !on; };
startDebugLog('phone', showRecording).then(log => {
  if (!log) return;
  state.debug = state.trigger.debug = log;
  state.cameraLog = new CameraLog(log, () => ({
    track: state.track, video, exposure: state.exposure, link: state.link,
    extra: { paired: state.paired, shoot: state.shootMode, dark: state.powerSave, k1: state.lensK1 },
  }));
  if (state.track) state.cameraLog.watch(state.track);
  log.event('trigger-settings', { sensitivity: state.trigger.sensitivity, minMatch: state.trigger.minMatch, profile: state.trigger.profile });
  showRecording(true);
});

// Auto-connect if launched via QR code
const params = new URLSearchParams(location.search);
const peerParam = params.get('peer');
if (peerParam) {
  $('codeInput').value = normalizePeerId(peerParam);
  connect();
}

updateLensUi();
updateSteps();
updateFireLabels();
applyDockPos();
