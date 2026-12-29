// PC Range Application for DryFireSim.
import { buildLayout, drawMarkers } from '../core/markers.js';
import { aimAtBreak, makeZero, solveAim } from '../core/aim.js';
import { atmosphere, dopeAt, PRESET_LOADS, simulateShot, solveZeroAngle, YD_TO_FT } from '../core/ballistics.js';
import { ClockSync, createHost, randomRoomCode } from '../net/link.js';
import { holdButton } from '../core/hold-button.js';
import { startDebugLog } from '../core/debug-log.js';
import { qrcode } from '../../vendor/qrcode.mjs';
import { RangeScene } from './scene.js';
import { RangeAudio } from './sound.js';
import { angularBox, hitTestTarget, layOut, scoreHit, STAGES, USPSA_OUTLINE, USPSA_ZONES } from './targets.js';
import { visibleHeight } from './terrain.js';
import { Course } from './course.js';
import { KeepAwake } from '../core/keep-awake.js';

const $ = id => document.getElementById(id);
const SETTINGS_KEY = 'dryfiresim.settings.v1';
const ZERO_KEY = 'dryfiresim.zero.v1';
const BEST_KEY = 'dryfiresim.best.v1';
const ROOM_KEY = 'dryfiresim.room.v1'; // for this tab only, so a reload keeps the phone paired
const WALK_BACK_MS = 5000; // extra time to get from the PC back to the rifle

const rangeCanvas = $('rangeCanvas');
const markerCanvas = $('markerCanvas');
const mctx = markerCanvas.getContext('2d');
const overlayCanvas = $('overlayCanvas');
const octx = overlayCanvas.getContext('2d');
const spotterCtx = $('spotterCanvas').getContext('2d');
const wobbleCtx = $('wobbleCanvas').getContext('2d');

const scene = new RangeScene(rangeCanvas);
const audio = new RangeAudio();
const clock = new ClockSync();
// Shooting a rifle never touches the mouse or keyboard, so without this the monitor would go to sleep.
const awake = new KeepAwake(status => {
  $('awakeNote').textContent = status === 'refused' || status === 'unsupported'
    ? "This browser will not keep the screen on. Turn off sleep in the computer's display settings while you practice."
    : '';
});

const state = {
  mode: 'mouse', // 'mouse' | 'phone'
  safetyOk: false, // all three checks confirmed since page load; required for anything using a rifle
  wantPhone: false, // phone mode was requested and is waiting on the safety check
  keepMouse: false, // user picked Mouse Mode while a phone was connected
  dope: new Map(), // target id -> dope text
  settings: {
    stageId: STAGES[0].id,
    loadByClass: {}, // last load used for each kind of stage
    screenOk: false, // user confirmed screen size and distance
    monWidthMm: 597,
    viewDistMm: 3000,
    scopeRightMm: 0,
    scopeUpMm: 50,
    leadMs: 30,
    showMarkers: true,
    aimStyle: 'cross', // where the rifle points: one of AIM_STYLES
    aimColor: '#2bd576',
    aimSize: 1,
    markerSize: 0.09,
    tempF: 59,
    pressInHg: 29.92,
    humPct: 0,
    windMph: 8,
    windDeg: 270,
    spinDrift: true,
    loadId: PRESET_LOADS[0].id,
    bc: PRESET_LOADS[0].bc,
    dragModel: PRESET_LOADS[0].dragModel,
    mvFps: PRESET_LOADS[0].mvFps,
    weightGr: PRESET_LOADS[0].weightGr,
    sightHeightIn: PRESET_LOADS[0].sightHeightIn,
    zeroYd: PRESET_LOADS[0].zeroYd,
    twistIn: PRESET_LOADS[0].twistIn,
    bulletDiaIn: PRESET_LOADS[0].bulletDiaIn,
    bulletLengthIn: PRESET_LOADS[0].bulletLengthIn,
  },
  layout: null,
  link: null,
  phoneConnected: false,
  phoneInfo: null,
  lastPose: null,
  poses: [], // last second of poses, so zeroing can use the one from just before the click
  setupStep: -1,
  training: null, // while the phone is learning the trigger sound: { hearing, n }
  skipTrigger: false, // user chose to shoot without training the trigger sound
  zero: null,
  zeroSaved: false, // zero came from an earlier visit, so the phone may have moved since
  zeroing: false,
  zeroSamples: [],
  aimHistory: [], // [{t, x, y, cant}]
  currentAim: null,
  mousePos: { x: window.innerWidth / 2, y: window.innerHeight / 2 },
  dialElevMrad: 0,
  dialWindMrad: 0,
  stage: STAGES[0],
  targets: [],
  course: null, // rules and timer of the current stage, if it has any
  down: new Set(), // ids of knocked-over targets
  standUpAt: 0,
  stageWind: null, // {mph, deg} on stages that set their own wind
  nextWindAt: 0,
  shots: [],
  lastSpotter: null,
  viewW: window.innerWidth,
  viewH: window.innerHeight,
  lastTime: performance.now(),
  jitterMrad: null,
};

function loadSaved() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (s && typeof s === 'object') {
      if (s.showAim === false) s.aimStyle ??= 'off'; // the older on/off setting
      delete s.showAim;
      Object.assign(state.settings, s);
    }
  } catch {}
  try {
    const z = JSON.parse(localStorage.getItem(ZERO_KEY) || 'null');
    if (z && Array.isArray(z.p)) { state.zero = z; state.zeroSaved = true; state.settings.screenOk = true; }
  } catch {}
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch {}
}

function saveZero() {
  try {
    if (state.zero) localStorage.setItem(ZERO_KEY, JSON.stringify(state.zero));
    else localStorage.removeItem(ZERO_KEY);
  } catch {}
}

function currentLoad() {
  return {
    name: PRESET_LOADS.find(p => p.id === state.settings.loadId)?.name || 'Custom',
    bc: state.settings.bc,
    dragModel: state.settings.dragModel,
    mvFps: state.settings.mvFps,
    weightGr: state.settings.weightGr,
    sightHeightIn: state.settings.sightHeightIn,
    zeroYd: state.settings.zeroYd,
    twistIn: state.settings.twistIn,
    bulletDiaIn: state.settings.bulletDiaIn,
    bulletLengthIn: state.settings.bulletLengthIn,
  };
}

function currentAtmo() {
  return atmosphere({
    tempF: state.settings.tempF,
    pressInHg: state.settings.pressInHg,
    humidityPct: state.settings.humPct,
  });
}

function mmPerUnit() {
  return state.settings.monWidthMm / Math.max(1, state.viewW);
}

function unitsToMrad(px) {
  return ((px * mmPerUnit()) / Math.max(100, state.settings.viewDistMm)) * 1000;
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.viewW = w;
  state.viewH = h;

  markerCanvas.width = Math.round(w * dpr);
  markerCanvas.height = Math.round(h * dpr);
  mctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  overlayCanvas.width = Math.round(w * dpr);
  overlayCanvas.height = Math.round(h * dpr);
  octx.setTransform(dpr, 0, 0, dpr, 0, 0);

  state.layout = buildLayout(w, h, state.settings.markerSize, dpr);
  // Compute inner safe rectangle strictly inside all 8 fiducial markers (+ quiet zone).
  const pad = 10;
  const q = state.layout.cell;
  const m0 = state.layout.markers[0]; // top-left
  const m2 = state.layout.markers[2]; // top-right
  const m4 = state.layout.markers[4]; // bottom-right
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--safe-top', `${Math.ceil(m0.y + m0.s + q + pad)}px`);
  rootStyle.setProperty('--safe-left', `${Math.ceil(m0.x + m0.s + q + pad)}px`);
  rootStyle.setProperty('--safe-right', `${Math.ceil(w - (m2.x - q) + pad)}px`);
  rootStyle.setProperty('--safe-bottom', `${Math.ceil(h - (m4.y - q) + pad)}px`);

  // Main text is about 6 mrad tall (18 mm at 3 m), so it reads from the rifle on any monitor.
  const readPx = (state.settings.viewDistMm * 0.006) / mmPerUnit();
  rootStyle.setProperty('--read-px', `${Math.round(Math.max(28, Math.min(readPx || 48, w * 0.04, h * 0.08)))}px`);

  scene.setOptics(Math.round(w * dpr), Math.round(h * dpr), state.settings.monWidthMm, state.settings.viewDistMm);
  drawMarkerLayer();
  sendLayoutToPhone();
  checkTargetsFit();

  const hMm = state.settings.monWidthMm * (h / Math.max(1, w));
  const fovDeg = (2 * Math.atan((hMm / 2) / state.settings.viewDistMm) * 180) / Math.PI;
  $('opticsInfo').textContent = `Monitor ${state.settings.monWidthMm}×${Math.round(hMm)} mm · FOV ${fovDeg.toFixed(1)}° · 1 mrad = ${((state.settings.viewDistMm * 0.001) / mmPerUnit()).toFixed(2)} px`;
}

function drawMarkerLayer() {
  mctx.clearRect(0, 0, state.viewW, state.viewH);
  if (state.settings.showMarkers && state.layout) {
    drawMarkers(mctx, state.layout, '#ffffff');
  }
}

let cachedPhoneOrigin = null;

async function resolvePhoneUrl(peerId) {
  let origin = location.origin;
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    if (cachedPhoneOrigin === null) {
      try {
        const res = await fetch('./__lan', { cache: 'no-store' });
        if (res.ok) {
          const info = await res.json();
          const ip = info.ips?.find(a => !a.startsWith('100.')) || info.ips?.[0];
          cachedPhoneOrigin = ip ? `${info.proto}://${ip}:${info.port}` : '';
        } else {
          cachedPhoneOrigin = '';
        }
      } catch {
        cachedPhoneOrigin = '';
      }
    }
    if (cachedPhoneOrigin) origin = cachedPhoneOrigin;
  }
  const phoneUrl = new URL('./phone.html', `${origin}${location.pathname}`);
  phoneUrl.searchParams.set('peer', peerId);
  return phoneUrl.toString();
}

function renderQr(url) {
  const box = $('qrBox');
  const urlEl = $('qrUrl');
  if (urlEl) urlEl.textContent = url;
  try {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const count = qr.getModuleCount();
    const quiet = 2;
    const total = count + quiet * 2;
    const scale = Math.max(4, Math.floor(192 / total));
    const size = total * scale;

    let canvas = $('qrCanvas');
    if (!canvas) {
      box.innerHTML = '';
      canvas = document.createElement('canvas');
      canvas.id = 'qrCanvas';
      box.appendChild(canvas);
    }
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#000000';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
  } catch (err) {
    box.textContent = `QR error: ${err?.message || err}`;
  }
}

function switchTab(name) {
  document.querySelectorAll('.tab, .tab-body').forEach(el => el.classList.toggle('active', el.dataset.tab === name));
}

/** Tick off finished steps, and open the next one whenever progress is made. */
function updateSetupChecklist() {
  const hasLock = !!(state.lastPose && performance.now() - state.lastPose.t < 1500);
  const s = state.settings;
  const mic = state.phoneConnected && state.phoneInfo?.mic, trained = mic && state.phoneInfo.trained;
  const steps = [
    ['stepScreen', s.screenOk, 'chkScreenVal', `${(s.viewDistMm / 304.8).toFixed(1)} ft`],
    ['stepPair', state.phoneConnected, 'chkPairVal', 'connected'],
    ['stepLock', hasLock, 'chkLockVal', `${state.lastPose?.n}/8 markers`],
    ['stepTrigger', trained || state.skipTrigger, 'chkTriggerVal', trained ? 'trained' : mic ? 'mic on, not trained' : 'tap FIRE'],
    ['stepZero', !!state.zero, 'chkZeroVal', !state.zero ? '' : state.zeroSaved ? 'from last time' : `±${unitsToMrad(state.zero.spreadUnits).toFixed(2)} mrad`],
  ];
  let current = steps.findIndex(([, done]) => !done);
  if (current < 0) current = steps.length;
  steps.forEach(([id, done, valId, text], i) => {
    const el = $(id);
    el.classList.toggle('done', !!done);
    el.classList.toggle('current', i === current);
    el.querySelector('.dot').textContent = done ? '✓' : String(i + 1);
    $(valId).textContent = done ? text : '';
  });
  // Only move forward by itself: a brief loss of tracking should not fold up what the user is reading.
  if (current > state.setupStep) {
    steps.forEach(([id], i) => { $(id).open = i === current; });
    state.setupStep = current;
  }
  const tr = state.training;
  $('trainStepBtn').disabled = !state.phoneConnected;
  $('trainStepBtn').textContent = !tr ? 'Train Trigger (4×)' : tr.hearing ? 'Let Go After the Click' : `Hold for Pull ${tr.n + 1}`;
  $('skipTriggerBtn').textContent = tr ? 'Cancel' : 'Skip';
  $('zeroStartBtn').textContent = state.zeroing ? 'Cancel Zero' : state.zero ? 'Zero Again (3×)' : 'Start Zero (3×)';
  $('widthWarn').textContent = window.outerWidth < screen.width * 0.95
    ? 'This window is narrower than the screen, so targets will be the wrong size. Go fullscreen.' : '';
  const ready = current === steps.length;
  $('shootModeBtn').disabled = !ready;
  $('shootModeBtn').textContent = ready ? 'Hide Panel & Shoot' : 'Finish setup to shoot';
}

function sendZeroState(extra = {}) {
  updateSetupChecklist();
  if (!state.link?.isConnected()) return;
  state.link.send({
    type: 'zero-state',
    zeroed: !!state.zero,
    zeroing: state.zeroing,
    samples: state.zeroSamples.length,
    spreadMrad: state.zero ? unitsToMrad(state.zero.spreadUnits) : null,
    saved: !!state.zero && state.zeroSaved,
    ...extra,
  });
}

let bannerTimer = null;

const sendPull = cmd => state.link?.send({ type: 'cmd', cmd });

function sendNotice(text, level = 'warn') {
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { if (!state.zeroing) hideBanner(); }, 7000);
  $('zeroBanner').style.display = 'block';
  $('zeroBanner').textContent = text;
  if (state.link?.isConnected()) state.link.send({ type: 'notice', text, level });
}

function hideBanner() {
  $('zeroBanner').style.display = 'none';
}

function sendLayoutToPhone() {
  if (!state.link?.isConnected() || !state.layout) return;
  state.link.send({
    type: 'layout',
    layout: state.layout,
    monitorMm: state.settings.monWidthMm,
    distanceMm: state.settings.viewDistMm,
  });
  sendZeroState();
  sendCourseState();
  sendAimStyle();
}

const AIM_STYLES = { cross: 'Cross', dot: 'Dot', circle: 'Circle', 'circle-dot': 'Both', off: 'Off' };

function sendAimStyle() {
  state.link?.send({ type: 'aim-style', name: AIM_STYLES[state.settings.aimStyle] });
}

function setAimStyle(style) {
  state.settings.aimStyle = AIM_STYLES[style] ? style : 'cross';
  $('aimStyle').value = state.settings.aimStyle;
  saveSettings();
  sendAimStyle();
}

/** The phone's Armed/Safe switch is on Safe. It only concerns the rifle, so Mouse Mode is not affected. */
const isSafe = () => state.mode === 'phone' && !!state.phoneInfo?.safe;
const SAFE_NOTICE = 'The phone is on Safe, so nothing fires. Tap Safe on the phone to arm it.';

function updateQrForRoom(roomId) {
  $('roomCode').textContent = roomId;
  const fallbackUrl = new URL('./phone.html', location.href);
  fallbackUrl.searchParams.set('peer', roomId);
  renderQr(fallbackUrl.toString());
  resolvePhoneUrl(roomId).then(url => {
    if ($('roomCode').textContent === roomId) renderQr(url);
  });
}

const savedRoom = () => { try { return sessionStorage.getItem(ROOM_KEY); } catch { return null; } };

function startHost(requestedId = null, retried = false) {
  if (state.link) { state.link.close(); state.link = null; }
  state.phoneConnected = false;
  const roomId = requestedId || randomRoomCode();
  if (!roomId.startsWith('local-')) { try { sessionStorage.setItem(ROOM_KEY, roomId); } catch {} }
  // Always render the room code & QR code immediately, even if PeerJS fails to initialize.
  updateQrForRoom(roomId);
  try {
    state.link = createHost({
      onState: s => {
        if (s === 'connected') {
          state.phoneConnected = true;
          $('linkPill').textContent = `Phone: ${state.link.id}`;
          $('linkPill').className = 'pill ok';
          sendLayoutToPhone();
          if (!state.keepMouse) setMode('phone');
        } else if (s === 'waiting' || s === 'opening') {
          state.phoneConnected = false;
          $('linkPill').textContent = `Waiting (${state.link?.id || '…'})`;
          $('linkPill').className = 'pill';
        } else {
          state.phoneConnected = false;
          $('linkPill').textContent = s;
          $('linkPill').className = 'pill warn';
        }
        updateSetupChecklist();
      },
      onConnect: () => sendLayoutToPhone(),
      onDisconnect: () => {
        state.phoneConnected = false;
        state.phoneInfo = null;
        state.training = null;
        state.lastPose = null;
        state.setupStep = -1;
        $('phoneInfo').textContent = 'Phone disconnected. It reconnects by itself while its page is open. Otherwise, scan again.';
        updateSetupChecklist();
      },
      onError: err => {
        if (err?.type === 'unavailable-id' && !state.link?.isConnected()) {
          // Just after a reload the pairing service can still hold the old code. Otherwise another tab has it.
          const taken = state.link;
          setTimeout(() => { if (state.link === taken) startHost(retried ? null : roomId, true); }, retried ? 0 : 2500);
          return;
        }
        $('phoneInfo').textContent = `Link error: ${err?.message || err}`;
      },
      onMessage: msg => handlePhoneMessage(msg),
    }, roomId);
  } catch (err) {
    $('phoneInfo').textContent = `PeerJS unavailable: ${err?.message || err}`;
  }
}

let debug = null; // DebugLog, only with the local server's --debug
const poseLog = { n: 0, ageMax: 0, gapMax: 0, last: 0 };

startDebugLog('pc').then(log => {
  debug = log;
  if (!log) return;
  setInterval(() => {
    log.event('pc', { poses: poseLog.n, ageMax: Math.round(poseLog.ageMax), gapMax: Math.round(poseLog.gapMax), rtt: clock.rttMs, offset: clock.offsetMs, connected: state.phoneConnected, zeroed: !!state.zero });
    Object.assign(poseLog, { n: 0, ageMax: 0, gapMax: 0 });
  }, 1000);
});

/** How late the phone's poses arrive, for the debug log. */
function logMessage(msg) {
  if (msg.type !== 'pose') { if (msg.type !== 'pong') debug.event('from-phone', msg); return; }
  const now = performance.now();
  poseLog.n++;
  poseLog.ageMax = Math.max(poseLog.ageMax, now - clock.toLocal(msg.t));
  if (poseLog.last) poseLog.gapMax = Math.max(poseLog.gapMax, now - poseLog.last);
  poseLog.last = now;
}

function handlePhoneMessage(msg) {
  if (debug) logMessage(msg);
  if (msg.type === 'pong') {
    clock.record(msg.t0, msg.tRemote);
    $('rttStat').textContent = `${clock.rttMs.toFixed(0)} ms`;
    return;
  }
  if (msg.type === 'hello') {
    state.phoneInfo = msg.info;
    $('phoneInfo').textContent = `${msg.info.cameraLabel || 'Camera not started'} · mic ${msg.info.mic ? 'on' : 'off'}${msg.info.trained ? ', trained' : ''}${msg.info.awake === false ? ' · phone screen may sleep' : ''}`;
    if (state.zeroing) showZeroPrompt();
    updateSetupChecklist();
    return;
  }
  if (msg.type === 'train') {
    const over = ['done', 'failed', 'cancelled'].includes(msg.phase);
    state.training = over ? null : { hearing: msg.phase === 'wait' || msg.phase === 'listen', n: msg.n };
    updateSetupChecklist();
    if (state.zeroing) return;
    clearTimeout(bannerTimer);
    if (msg.phase === 'cancelled') { hideBanner(); return; }
    $('zeroBanner').style.display = 'block';
    $('zeroBanner').textContent = msg.text;
    if (msg.phase === 'done' || msg.phase === 'failed') bannerTimer = setTimeout(() => { if (!state.zeroing) hideBanner(); }, 7000);
    return;
  }
  if (msg.type === 'lens') {
    if (msg.done) $('phoneInfo').textContent = `Lens calibrated: error ${msg.before.toFixed(2)} → ${msg.after.toFixed(2)} px`;
    else $('phoneInfo').textContent = `Lens sweep: ${msg.views} views (${Math.round(msg.progress * 100)}%)`;
    return;
  }
  if (msg.type === 'lost') {
    state.lastPose = null;
    $('trackPill').textContent = 'Lost';
    $('trackPill').className = 'pill warn';
    return;
  }
  if (msg.type === 'cmd' && msg.cmd === 'zero-start') {
    startZero();
    return;
  }
  if (msg.type === 'cmd' && msg.cmd === 'aim-next') {
    const all = Object.keys(AIM_STYLES);
    setAimStyle(all[(all.indexOf(state.settings.aimStyle) + 1) % all.length]);
    return;
  }
  if (msg.type === 'cmd' && msg.cmd === 'zero-cancel') {
    cancelZero();
    return;
  }
  if (msg.type === 'cmd' && msg.cmd === 'stage-toggle') {
    if (state.course?.active) stopCourse();
    else startCourse(true);
    return;
  }
  if (msg.type === 'pose' && Array.isArray(msg.H)) {
    const tLocal = clock.toLocal(msg.t);
    state.lastPose = { t: tLocal, H: msg.H, n: msg.n, rms: msg.rms, w: msg.w || 0, h: msg.h || 0 };
    state.poses.push(state.lastPose);
    while (state.poses[0].t < tLocal - 1000) state.poses.shift();
    $('trackPill').textContent = `Lock ${msg.n}/8 · ${msg.rms.toFixed(2)}px`;
    $('trackPill').className = 'pill ok';
    $('trackRms').textContent = `${msg.rms.toFixed(2)} px`;
    if (typeof msg.fps === 'number' && msg.fps > 0) $('phoneFpsStat').textContent = `${msg.fps} fps`;
    if (typeof msg.ms === 'number' && msg.ms > 0) $('phoneMsStat').textContent = `${msg.ms} ms`;
    updateSetupChecklist();

    if (state.zero) {
      if (state.zero.camW && msg.w && (state.zero.camW !== msg.w || state.zero.camH !== msg.h)) {
        sendNotice(`Phone resolution changed (${state.zero.camW}×${state.zero.camH} → ${msg.w}×${msg.h}). Re-zero required.`, 'warn');
        return;
      }
      const aim = solveAim(msg.H, state.zero);
      if (aim) {
        state.currentAim = { ...aim, t: tLocal };
        state.aimHistory.push({ t: tLocal, x: aim.x, y: aim.y, cant: aim.cant });
        const cutoff = tLocal - 2500;
        while (state.aimHistory.length && state.aimHistory[0].t < cutoff) state.aimHistory.shift();
        updateJitterReadout();
      }
    }
    return;
  }
  if (msg.type === 'click') {
    const tLocal = clock.toLocal(msg.t);
    // A rifle click must never fire at the mouse cursor.
    if (!state.safetyOk) sendNotice('Confirm the safety check on the PC first.');
    else if (state.mode !== 'phone') sendNotice('Trigger click ignored: the PC is in Mouse Mode.');
    else if (state.zeroing) captureZeroSample(tLocal);
    else fireShot(tLocal, msg.source || 'mic');
  }
}

function updateJitterReadout() {
  const now = performance.now();
  const recent = state.aimHistory.filter(p => p.t >= now - 1000);
  if (recent.length < 4) return;
  const mx = recent.reduce((s, p) => s + p.x, 0) / recent.length;
  const my = recent.reduce((s, p) => s + p.y, 0) / recent.length;
  const rmsPx = Math.sqrt(recent.reduce((s, p) => s + (p.x - mx) ** 2 + (p.y - my) ** 2, 0) / recent.length);
  const mrad = unitsToMrad(rmsPx);
  state.jitterMrad = mrad;
  $('jitterPill').textContent = `Jitter ${mrad.toFixed(2)} mrad`;
  $('jitterStat').textContent = `${mrad.toFixed(2)} mrad`;
  const last = recent[recent.length - 1];
  const cantDeg = (last.cant * 180) / Math.PI;
  $('cantPill').textContent = `Cant ${cantDeg.toFixed(1)}°`;
  $('cantPill').className = Math.abs(cantDeg) > 2.5 ? 'pill warn' : 'pill';
}

const NOT_ZEROED = 'Not zeroed: press Zero on the phone, or Start Zero in the Setup tab.';

function showSafetyCheck() {
  $('safetyModal').classList.remove('hidden');
  if (state.link?.isConnected()) state.link.send({ type: 'notice', text: 'Confirm the safety check on the PC', level: 'warn' });
}

/** Phone Mode means a real rifle, so it always needs the safety check first. */
function setMode(mode) {
  if (mode === 'phone' && !state.safetyOk) {
    state.wantPhone = true;
    showSafetyCheck();
    return;
  }
  state.wantPhone = false;
  state.mode = mode;
  awake.want(mode === 'phone');
  document.body.classList.toggle('phone-mode', mode === 'phone');
  $('modePill').textContent = mode === 'phone' ? 'Phone Mode' : 'Mouse Mode';
  if (state.course?.active) stopCourse();
  updateCourseUi();
  $('modeToggleBtn').textContent = mode === 'phone' ? 'Switch to Mouse Mode' : 'Switch to Phone Mode';
  if (mode === 'phone' && !state.zero && !state.zeroing) {
    if (state.lastPose) sendNotice(NOT_ZEROED); // before that, the setup steps say what to do
  } else if (mode === 'mouse') {
    if (state.zeroing) { state.zeroing = false; sendZeroState(); }
    hideBanner();
  }
}

function showZeroPrompt() {
  const how = state.phoneInfo?.mic ? 'dry fire' : 'tap FIRE on the phone (its mic is off)';
  $('zeroBanner').style.display = 'block';
  $('zeroBanner').textContent = `Zeroing: aim at the center dot and ${how}. ${state.zeroSamples.length} of 3 done.`;
}

/** Stop zeroing and keep whatever zero there was before. */
function cancelZero() {
  if (!state.zeroing) return;
  state.zeroing = false;
  state.zeroSamples = [];
  hideBanner();
  sendZeroState({ cancelled: true });
}

function startZero() {
  if (!state.lastPose) {
    $('phoneInfo').textContent = 'Need active marker lock from phone to zero.';
    sendNotice('Start phone camera and lock onto screen markers before zeroing.', 'warn');
    return;
  }
  setMode('phone');
  if (state.mode !== 'phone') return; // waiting on the safety check
  if (isSafe()) { sendNotice(SAFE_NOTICE); return; }
  clearTimeout(bannerTimer);
  state.zeroing = true;
  setCall(null);
  state.zeroSamples = [];
  document.body.classList.remove('drawer-open'); // the panel covers three of the eight markers
  showZeroPrompt();
  sendZeroState();
}

function captureZeroSample(tShot = performance.now()) {
  if (!state.zeroing || !state.lastPose || isSafe()) return;
  // Like a shot, use the aim from just before the click rather than after its jolt.
  const before = state.poses.filter(p => p.t <= tShot - state.settings.leadMs).pop();
  state.zeroSamples.push((before || state.lastPose).H);
  audio.playShotAck();
  const n = state.zeroSamples.length;
  if (n < 3) {
    showZeroPrompt();
    sendZeroState();
    return;
  }
  const dot = [state.viewW / 2, state.viewH / 2];
  state.zero = makeZero(state.zeroSamples, dot, {
    distanceMm: state.settings.viewDistMm,
    mmPerUnit: mmPerUnit(),
    scopeRightMm: state.settings.scopeRightMm,
    scopeUpMm: state.settings.scopeUpMm,
  });
  state.zero.camW = state.lastPose.w || 0;
  state.zero.camH = state.lastPose.h || 0;
  saveZero();
  state.zeroSaved = false;
  state.zeroing = false;
  hideBanner();
  const spreadMrad = unitsToMrad(state.zero.spreadUnits);
  $('zeroSpread').textContent = `${spreadMrad.toFixed(2)} mrad`;
  setMode('phone');
  setCall('hit', 'ZEROED', `within ${spreadMrad.toFixed(2)} mrad, ready to shoot`);
  sendZeroState();
}

/** Large result line. kind: 'hit' | 'miss' | 'info', or null to clear it. */
function setCall(kind, result = '', detail = '') {
  $('callLine').className = kind ? `show ${kind}` : '';
  $('callResult').textContent = result;
  $('callDetail').textContent = detail;
}

const mradText = (x, y, right, left, up, down) =>
  `${y >= 0 ? up : down} ${Math.abs(y).toFixed(1)}, ${x >= 0 ? right : left} ${Math.abs(x).toFixed(1)}`;

function nearestTarget(x, y) {
  let best = null, bestDist = Infinity;
  for (const t of state.targets) {
    const pos = scene.getTargetPos(t.id);
    if (!pos || state.down.has(t.id)) continue;
    if (state.course?.active && !state.course.needs(t.id)) continue;
    const p = scene.worldToScreen(pos.xFt, pos.yFt, pos.zFt, state.viewW, state.viewH);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) { bestDist = d; best = t; }
  }
  return best;
}

/** Current target and its dope, or whatever is stopping the shooter. */
function updateTargetLine(now) {
  let text = '', problem = false;
  let aim = state.mousePos;
  if (state.mode === 'phone') {
    const fresh = state.lastPose && now - state.lastPose.t < 1500;
    aim = state.currentAim;
    problem = true;
    if (!state.phoneConnected) text = 'Phone not connected: check its screen';
    else if (!fresh) text = 'Tracking lost: point the phone at the screen';
    else if (isSafe()) text = 'SAFE: shots are off';
    else if (state.zeroing) text = `Zeroing: ${state.zeroSamples.length} of 3`;
    else if (state.training) text = 'Learning your trigger';
    else if (!state.zero) text = 'Not zeroed: press Zero on the phone';
    else problem = false;
  }
  if (!problem) {
    const c = state.course, parts = [];
    const t = currentTarget() || (aim && nearestTarget(aim.x, aim.y));
    if (t) parts.push(t.label);
    if (t && state.dope.get(t.id)) parts.push(state.dope.get(t.id));
    if (c?.active && c.spec.reps) parts.push(`round ${c.rounds.length + 1} of ${c.spec.reps}`);
    else if (c?.active && c.spec.shots) parts.push(`shot ${Math.min(c.roundShots + 1, c.spec.shots)} of ${c.spec.shots}`);
    text = parts.join(' · ');
  }
  if ($('targetText').textContent !== text) $('targetText').textContent = text;
  $('targetLine').classList.toggle('problem', problem);
  $('targetLine').style.visibility = text || state.course?.active ? 'visible' : 'hidden';
}

const targetById = id => state.targets.find(t => t.id === id);
const currentTarget = () => targetById(state.course?.targetId);
const isPistol = () => state.stage.loadClass === 'pistol';
/** Wind in effect now: the stage's own if it has one, otherwise the Ballistics tab's. */
const wind = () => state.stageWind || { mph: state.settings.windMph, deg: state.settings.windDeg };
const between = ([a, b]) => a + (b - a) * Math.random();

const LOAD_FIELDS = ['loadId', 'bc', 'dragModel', 'mvFps', 'weightGr', 'sightHeightIn', 'zeroYd', 'twistIn', 'bulletDiaIn', 'bulletLengthIn'];

function applyPreset(p) {
  for (const k of LOAD_FIELDS) state.settings[k] = k === 'loadId' ? p.id : p[k];
}

/** Switch to the last load used for this kind of stage, keeping the current one for later. */
function useLoadClass(cls) {
  const s = state.settings;
  const current = PRESET_LOADS.find(p => p.id === s.loadId)?.cls;
  if (current === cls) return;
  s.loadByClass = { ...s.loadByClass, [current]: Object.fromEntries(LOAD_FIELDS.map(k => [k, s[k]])) };
  if (s.loadByClass[cls]) Object.assign(s, s.loadByClass[cls]);
  else applyPreset(PRESET_LOADS.find(p => p.cls === cls));
  syncInputsFromSettings();
}

/** Fresh targets for a stage. Unknown-distance stages move them, keeping each at the same place on screen. */
function placeTargets() {
  const st = state.stage;
  state.targets = layOut(st);
  state.down.clear();
  state.standUpAt = 0;
  scene.loadTargets(state.targets);
  updateDopeTable();
}

function selectStage(stageId) {
  const st = STAGES.find(s => s.id === stageId) || STAGES[0];
  state.course?.stop();
  state.stage = st;
  state.course = st.course ? new Course(st) : null;
  state.stageWind = null;
  state.nextWindAt = 0;
  state.settings.stageId = st.id;
  useLoadClass(st.loadClass);
  saveSettings();
  scene.setView(st.eyeFt, st.terrain);
  clearMarks();
  updateWind(performance.now());
  placeTargets();
  $('stageSelect').value = st.id;
  $('stageDesc').textContent = st.desc;
  $('stageStatus').textContent = `Load: ${currentLoad().name}`;
  updateCourseUi();
  checkTargetsFit();
}

/** Warn when targets fall under the markers or off the screen, which depends on screen size and distance. */
function checkTargetsFit() {
  if (!state.layout || !state.stage) return;
  const m = state.layout.markers[0], inset = m.y + m.s + state.layout.cell;
  const perMrad = (state.settings.viewDistMm * 0.001) / mmPerUnit();
  const maxX = (state.viewW / 2 - inset) / perMrad, maxY = (state.viewH / 2 - inset) / perMrad;
  const out = state.targets.filter(t => {
    const b = angularBox(t, state.stage.eyeFt);
    return b.left < -maxX || b.right > maxX || b.bottom < -maxY || b.top > maxY;
  }).length;
  $('stageWarn').textContent = out ? `${out} of ${state.targets.length} targets do not fit on this screen. Move closer to it to see more.` : '';
}

/** On shifting-wind stages, pick a new crosswind when it is time. */
function updateWind(now) {
  const w = state.stage?.windShift;
  if (!w || now < state.nextWindAt) return;
  state.stageWind = { mph: Math.round(between(w.mph)), deg: Math.random() < 0.5 ? 90 : 270 };
  state.nextWindAt = now + between(w.everySec) * 1000;
}

/** Clear hits from the range, spotter and group size. The log and score keep every shot. */
function clearMarks() {
  scene.clearMarks();
  for (const s of state.shots) s.cleared = true;
  state.lastSpotter = null;
  document.body.classList.remove('has-shot');
  setCall(null);
  renderSpotter();
  updateLogUi();
}

const bests = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch { return {}; } };
const bestKey = () => `${state.stage.id}.${state.mode}`; // mouse scores are kept apart from rifle scores

function resultText(sum) {
  const parts = [];
  if (sum.rounds > 1) parts.push(`${sum.good} of ${sum.rounds} rounds`);
  else parts.push(`${sum.hits} hits, ${sum.shots} shots`);
  if (state.stage.course.best === 'points') parts.push(`${sum.points} points`);
  if (state.stage.course.best === 'time' || state.stage.course.par) parts.push(`${sum.sec.toFixed(2)} s${sum.rounds > 1 ? ' average' : ''}`);
  return parts.join(' · ');
}

function sendCourseState() {
  state.link?.send({ type: 'course', available: !!state.course, active: !!state.course?.active });
}

function updateCourseUi() {
  const c = state.course, active = !!c?.active;
  $('stageStartBtn').style.display = c ? '' : 'none';
  $('stageStartBtn').textContent = active ? 'Stop' : 'Start';
  const best = c && bests()[bestKey()];
  $('stageBest').textContent = best ? `Your best: ${resultText(best)}` : '';
  if (!active) {
    $('timerPill').style.display = 'none';
    $('bigTimer').textContent = '';
  }
  sendCourseState();
}

function startCourse(fromPhone = false) {
  if (!state.course) return;
  if (fromPhone && state.mode !== 'phone') setMode('phone');
  if (fromPhone && state.mode !== 'phone') return; // waiting on the safety check
  if (state.zeroing) return;
  if (isSafe()) { sendNotice(SAFE_NOTICE); return; }
  if (state.mode === 'phone' && !state.zero) { sendNotice(NOT_ZEROED); return; }
  clearMarks();
  placeTargets();
  state.course.start(performance.now(), state.mode === 'phone' && !fromPhone ? WALK_BACK_MS : 0);
  $('timerPill').style.display = 'inline-block';
  $('stageStatus').textContent = 'Wait for the beep.';
  setCall('info', 'GET READY', 'wait for the beep');
  document.body.classList.remove('drawer-open');
  updateCourseUi();
}

function stopCourse() {
  state.course?.stop();
  setCall(null);
  $('stageStatus').textContent = 'Stopped.';
  updateCourseUi();
}

/** React to the course clock or a shot: null, 'go', 'next' (another round follows) or 'done'. */
function onCourseEvent(ev, timedOut = false) {
  if (!ev) return;
  const c = state.course;
  if (ev === 'go') {
    audio.playBeep(1100, 0.22);
    setCall('info', 'GO!');
    $('stageStatus').textContent = 'Running.';
    return;
  }
  if (ev === 'next') {
    if (timedOut) { setCall('miss', 'TOO SLOW', 'get ready again'); audio.playBeep(600, 0.3); }
    else $('callDetail').textContent += ` · ${c.rounds.at(-1).sec.toFixed(2)} s`;
    return;
  }
  const sum = c.summary();
  if (state.down.size) state.standUpAt = performance.now() + 4000;
  const kind = state.stage.course.best;
  const all = bests(), isBest = Course.beats(kind, sum, all[bestKey()]);
  if (isBest) {
    all[bestKey()] = sum;
    try { localStorage.setItem(BEST_KEY, JSON.stringify(all)); } catch {}
  }
  setCall(sum.cleared ? 'hit' : 'info', isBest ? 'NEW BEST' : sum.cleared ? 'CLEAR' : timedOut ? 'TIME' : 'DONE', resultText(sum));
  $('stageStatus').textContent = `Last run: ${resultText(sum)}`;
  audio.playBeep(sum.cleared ? 1600 : 600, 0.35);
  updateCourseUi();
}

function updateDopeTable() {
  const body = $('dopeBody');
  const load = currentLoad();
  const atmo = currentAtmo();
  $('atmoInfo').textContent = `Density ratio: ${atmo.densityRatio.toFixed(4)} · Mach: ${atmo.machFps.toFixed(1)} fps`;
  body.innerHTML = '';
  state.dope.clear();
  $('dopeTitle').textContent = isPistol() ? 'Sight Holds (inches)' : 'DOPE Card (mrad)';
  const w = wind();
  for (const t of state.targets) {
    if (t.hidden) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${t.label}</td><td>?</td><td>?</td><td>?</td>`;
      body.appendChild(tr);
      continue;
    }
    const d = dopeAt(load, atmo, t.yd, w.mph, w.deg, state.settings.spinDrift);
    if (!d) continue;
    if (isPistol()) {
      const cell = (v, pos, neg) => `<td class="mono">${Math.abs(v) < 0.05 ? '0' : `${v > 0 ? pos : neg}${Math.abs(v).toFixed(1)}`}</td>`;
      const tr = document.createElement('tr');
      tr.innerHTML = `<td>${t.label}</td>${cell(-d.dropIn, 'U', 'D')}${cell(-d.windIn, 'R', 'L')}<td class="mono">${d.tof.toFixed(2)}s</td>`;
      body.appendChild(tr);
      continue;
    }
    const windHidden = !!state.stage.windShift;
    const up = `${d.dropMrad >= 0 ? 'U' : 'D'} ${Math.abs(d.dropMrad).toFixed(1)}`;
    state.dope.set(t.id, windHidden ? `dial ${up}, read the wind` : `dial ${mradText(d.windMrad, d.dropMrad, 'R', 'L', 'U', 'D')}`);
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${t.label}</td><td class="mono">${d.dropMrad >= 0 ? '+' : ''}${d.dropMrad.toFixed(1)}</td><td class="mono">${windHidden ? '?' : `${d.windMrad >= 0 ? 'R' : 'L'}${Math.abs(d.windMrad).toFixed(1)}`}</td><td class="mono">${d.tof.toFixed(2)}s</td>`;
    body.appendChild(tr);
  }
}

/** Pick the active target nearest in angle to the aim ray, and solve impact. */
function fireShot(tShot = performance.now(), source = 'mouse') {
  if (isSafe()) { sendNotice(SAFE_NOTICE); return; }
  if (state.course?.active && tShot < state.course.goAt) {
    // Between rounds this is usually the shooter resetting the gun, so say nothing.
    if (!state.course.rounds.length) setCall('info', 'TOO EARLY', 'wait for the beep');
    return;
  }
  audio.playShotAck();

  let aimX, aimY, cantRad = 0, velMrad = 0;
  if (state.mode === 'phone') {
    if (!state.zero) {
      sendNotice(NOT_ZEROED);
      return;
    }
    const brk = aimAtBreak(state.aimHistory, tShot, { leadMs: state.settings.leadMs, windowMs: 200 });
    if (brk) {
      aimX = brk.x;
      aimY = brk.y;
      cantRad = brk.cant;
      velMrad = unitsToMrad(Math.hypot(brk.vx, brk.vy));
    } else if (state.currentAim && performance.now() - state.currentAim.t < 600) {
      aimX = state.currentAim.x;
      aimY = state.currentAim.y;
      cantRad = state.currentAim.cant;
    } else {
      sendNotice('No recent phone aim lock — point camera at monitor markers.', 'warn');
      return;
    }
    hideBanner();
  } else {
    aimX = state.mousePos.x;
    aimY = state.mousePos.y;
    cantRad = 0;
  }

  // Convert screen aim point + dialed turret offset into bore launch angles.
  const ang = scene.screenToAngles(aimX, aimY, state.viewW, state.viewH);
  // Mouse mode applies virtual turret dial; phone mode uses the shooter's real scope turrets!
  const dialElevRad = state.mode === 'mouse' ? state.dialElevMrad * 0.001 : 0;
  const dialWindRad = state.mode === 'mouse' ? state.dialWindMrad * 0.001 : 0;

  const aimElevRad = ang.pitchRad + dialElevRad;
  const aimWindRad = ang.yawRad + dialWindRad;

  // The target the course wants, or else the one nearest the point of aim.
  const chosen = currentTarget() || nearestTarget(aimX, aimY);
  const w = wind();

  const load = currentLoad();
  const atmo = currentAtmo();
  const maxYd = Math.max(chosen ? chosen.yd : 1000, ...state.targets.map(t => t.yd));
  const sim = simulateShot(load, atmo, {
    maxYd,
    aimElevRad,
    aimWindRad,
    cantRad,
    windSpeedMph: w.mph,
    windFromDeg: w.deg,
    includeSpinDrift: state.settings.spinDrift,
    zeroAngleRad: solveZeroAngle(load, atmo),
  });

  // Check every target (front-to-back) in case the shot clipped a different target than the nearest aim point.
  let hitResult = null;
  const sorted = state.targets.slice().sort((a, b) => a.yd - b.yd);
  for (const t of sorted) {
    const pos = scene.getTargetPos(t.id);
    if (!pos || state.down.has(t.id)) continue;
    const st = sim.atRangeYd(t.yd);
    if (!st) continue;
    const dxIn = (st.zFt - pos.xFt) * 12;
    const dyIn = (scene.eyeFt + st.yFt - pos.yFt) * 12;
    if (hitTestTarget(t, dxIn, dyIn)) {
      hitResult = { target: t, pos, st, dxIn, dyIn, hit: true };
      break;
    }
  }

  if (!hitResult && chosen) {
    const pos = scene.getTargetPos(chosen.id);
    const st = sim.atRangeYd(chosen.yd) || { t: sim.samples[sim.samples.length - 1].t, xFt: chosen.yd * YD_TO_FT, yFt: 0, zFt: 0, vFps: 0 };
    const dxIn = (st.zFt - pos.xFt) * 12;
    const dyIn = (scene.eyeFt + st.yFt - pos.yFt) * 12;
    hitResult = { target: chosen, pos, st, dxIn, dyIn, hit: false };
  }

  if (!hitResult) return;

  const { target, pos, st, dxIn, dyIn, hit } = hitResult;
  scene.addTrace(sim.samples, target.yd * YD_TO_FT + 10);

  const tofSec = st.t;
  const delaySec = tofSec + sim.soundDelaySec(target.yd);
  const worldX = pos.xFt + dxIn / 12;
  const worldY = pos.yFt + dyIn / 12;

  if (hit) {
    scene.registerHit(target.id, dxIn, dyIn);
    scene.addDustPuff(worldX, worldY, pos.zFt + 0.2, true);
    if (target.kind === 'steel') audio.playSteelRing(delaySec, Math.max(target.widthIn, target.heightIn), target.yd);
  } else {
    scene.addDustPuff(worldX, worldY, pos.zFt - 4, false);
    audio.playMissThump(delaySec);
  }

  const distIn = target.yd * 36;
  const offMradX = (dxIn / distIn) * 1000;
  const offMradY = (dyIn / distIn) * 1000;
  const { score, zone } = hit ? scoreHit(target, dxIn, dyIn) : { score: 0, zone: '' };

  if (hit && target.hidden) {
    target.hidden = false;
    target.label += `, ${target.yd} yd`;
    updateDopeTable();
  }
  if (hit && target.falls) {
    state.down.add(target.id);
    scene.setDown(target.id, true);
    // In open practice, stand everything up again once the last one falls.
    if (!state.course?.active && state.targets.every(t => !t.falls || state.down.has(t.id))) state.standUpAt = performance.now() + 2000;
  }

  // Pistol shooters correct in inches on the target; rifle shooters in mrad on the scope.
  const inches = isPistol();
  const ox = inches ? dxIn : offMradX, oy = inches ? dyIn : offMradY, unit = inches ? 'in' : 'mrad';
  const course = state.course?.active ? state.course.shot(tShot, { targetId: target.id, hit, points: score }, performance.now()) : null;
  if (course?.kind === 'late') setCall('info', 'TOO LATE');
  else if (course?.kind === 'wrong') setCall('info', 'WRONG TARGET', target.label);
  else if (course?.kind === 'repeat') setCall('info', 'ALREADY HIT', target.label);
  else if (hit) setCall('hit', `HIT ${zone}`.trim(), `impact ${mradText(ox, oy, 'R', 'L', 'U', 'D')} ${unit}`);
  else setCall('miss', 'MISS', `correct ${mradText(-ox, -oy, 'right', 'left', 'up', 'down')} ${unit}`);
  if (state.stage.windShift) $('callDetail').textContent += ` · wind ${w.mph} mph from ${w.deg === 90 ? 'right' : 'left'}`;
  const shotText = `${$('callResult').textContent} ${$('callDetail').textContent}`;
  onCourseEvent(course?.ended, course?.kind === 'late');

  const record = {
    n: state.shots.length + 1,
    time: new Date().toISOString(),
    stage: state.stage.name,
    target: target.label,
    targetId: target.id,
    yd: target.yd,
    hit,
    dxIn,
    dyIn,
    offMradX,
    offMradY,
    cantDeg: (cantRad * 180) / Math.PI,
    velMrad,
    tof: tofSec,
    fps: st.vFps,
    mach: st.vFps / atmo.machFps,
    windMph: w.mph,
    windDeg: w.deg,
    tempF: state.settings.tempF,
    pressInHg: state.settings.pressInHg,
    source,
    score,
    zone,
    ydHidden: !!target.hidden,
  };
  state.shots.push(record);
  state.lastSpotter = { target, dxIn, dyIn, hit, tof: tofSec, fps: st.vFps, offMradX, offMradY };
  state.link?.send({
    type: 'shot-result',
    text: shotText,
    hit,
    yd: target.yd,
    offMradX,
    offMradY,
    tof: tofSec,
    fps: st.vFps,
  });
  document.body.classList.add('has-shot');
  renderSpotter();
  renderWobble(tShot);
  updateLogUi();
}

function renderSpotter() {
  const g = spotterCtx;
  g.clearRect(0, 0, 180, 150);
  if (!state.lastSpotter) return;
  const { target, dxIn, dyIn, hit, tof, fps, offMradX, offMradY } = state.lastSpotter;
  $('spotterRange').textContent = target.hidden ? '? yd' : `${target.yd} yd`;
  $('spotterMeta').textContent = `${hit ? 'HIT' : 'MISS'} · ${offMradX >= 0 ? 'R' : 'L'}${Math.abs(offMradX).toFixed(2)} ${offMradY >= 0 ? 'U' : 'D'}${Math.abs(offMradY).toFixed(2)} mrad · ${tof.toFixed(2)}s · ${Math.round(fps)} fps`;

  const span = Math.max(target.widthIn, target.heightIn) * 1.9;
  const scale = 115 / span;
  const cx = 90, cy = 75;

  // Grid cross
  g.strokeStyle = 'rgba(255,255,255,0.1)';
  g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, cy); g.lineTo(180, cy); g.moveTo(cx, 0); g.lineTo(cx, 150); g.stroke();

  // Silhouette
  g.fillStyle = target.kind === 'paper' ? '#eae5d8' : '#b7bec6';
  g.strokeStyle = '#3c4550';
  g.lineWidth = 1.5;
  const w = target.widthIn * scale, h = target.heightIn * scale;
  if (target.shape === 'circle') {
    g.beginPath(); g.arc(cx, cy, w / 2, 0, Math.PI * 2); g.fill(); g.stroke();
  } else if (target.shape === 'uspsa' || target.shape === 'ipsc') {
    if (target.shape === 'uspsa') g.fillStyle = '#c8a26c';
    const outline = target.shape === 'uspsa' ? USPSA_OUTLINE : [[-0.5, 0.5], [0.16, 0.5], [0.28, 0.22], [0.5, 0.22]];
    const right = outline.map(([y, hw]) => [cx + hw * w, cy - y * h]);
    const left = [...right].reverse().map(([x, y]) => [2 * cx - x, y]);
    g.beginPath(); [...right, ...left].forEach(p => g.lineTo(...p)); g.closePath(); g.fill(); g.stroke();
    if (target.shape === 'uspsa') {
      g.lineWidth = 0.8;
      for (const [l, r, b, t] of [...USPSA_ZONES.C, ...USPSA_ZONES.A]) g.strokeRect(cx + l * w, cy - t * h, (r - l) * w, (t - b) * h);
    }
  } else {
    g.fillRect(cx - w / 2, cy - h / 2, w, h);
    g.strokeRect(cx - w / 2, cy - h / 2, w, h);
    for (const r of target.rings || []) {
      g.beginPath(); g.arc(cx, cy, (r.diaIn / 2) * scale, 0, Math.PI * 2);
      if (r.score === 9) { g.fillStyle = '#26282b'; g.fill(); }
      g.strokeStyle = '#77715f'; g.lineWidth = 0.8; g.stroke();
    }
  }

  // Impact marks on this target
  for (const s of state.shots) {
    if (s.cleared || s.targetId !== target.id) continue;
    const mx = Math.max(8, Math.min(172, cx + s.dxIn * scale));
    const my = Math.max(8, Math.min(142, cy - s.dyIn * scale));
    g.fillStyle = s.hit ? '#2bd576' : '#ff5a5f';
    g.beginPath(); g.arc(mx, my, 3.2, 0, Math.PI * 2); g.fill();
  }

  // Latest shot highlighted
  const lx = Math.max(8, Math.min(172, cx + dxIn * scale));
  const ly = Math.max(8, Math.min(142, cy - dyIn * scale));
  g.strokeStyle = hit ? '#2bd576' : '#ff5a5f';
  g.lineWidth = 2;
  g.beginPath(); g.arc(lx, ly, 6.5, 0, Math.PI * 2); g.stroke();
}

function renderWobble(tEnd = performance.now()) {
  const g = wobbleCtx;
  g.clearRect(0, 0, 160, 90);
  const pts = state.aimHistory.filter(p => p.t >= tEnd - 1500 && p.t <= tEnd + 5);
  const cx = 80, cy = 45;
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.beginPath(); g.moveTo(0, cy); g.lineTo(160, cy); g.moveTo(cx, 0); g.lineTo(cx, 90); g.stroke();
  if (pts.length < 2) return;

  const ref = pts[pts.length - 1];
  const scale = 1.6;
  g.lineWidth = 1.5;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const age = (tEnd - b.t) / 1500;
    g.strokeStyle = age < 0.15 ? '#ff5a5f' : age < 0.45 ? '#f4b740' : '#2bd576';
    g.beginPath();
    g.moveTo(cx + (a.x - ref.x) * scale, cy + (a.y - ref.y) * scale);
    g.lineTo(cx + (b.x - ref.x) * scale, cy + (b.y - ref.y) * scale);
    g.stroke();
  }
  g.fillStyle = '#ff5a5f';
  g.beginPath(); g.arc(cx, cy, 3, 0, Math.PI * 2); g.fill();
}

function updateLogUi() {
  const shots = state.shots;
  const hits = shots.filter(s => s.hit).length;
  const totalScore = shots.reduce((s, x) => s + x.score, 0);
  $('statShots').textContent = String(shots.length);
  $('statHits').textContent = `${hits} (${shots.length ? Math.round((hits / shots.length) * 100) : 0}%)`;
  $('statScore').textContent = String(totalScore);

  // Group size (extreme spread in inches & MOA) on latest target if >= 2 shots
  $('statGroup').textContent = '—';
  if (state.lastSpotter) {
    const grp = shots.filter(s => !s.cleared && s.targetId === state.lastSpotter.target.id);
    if (grp.length >= 2) {
      let maxEs = 0;
      for (let i = 0; i < grp.length; i++) for (let j = i + 1; j < grp.length; j++) {
        maxEs = Math.max(maxEs, Math.hypot(grp[i].dxIn - grp[j].dxIn, grp[i].dyIn - grp[j].dyIn));
      }
      const moa = maxEs / (grp[0].yd / 95.5);
      $('statGroup').textContent = `${maxEs.toFixed(2)}" (${moa.toFixed(2)})`;
    }
  }

  const body = $('logBody');
  body.innerHTML = '';
  for (let i = shots.length - 1; i >= Math.max(0, shots.length - 60); i--) {
    const s = shots[i];
    const tr = document.createElement('tr');
    tr.className = s.hit ? 'hit' : 'miss';
    tr.innerHTML = `<td>${s.n}</td><td>${s.hit ? `HIT ${s.zone || ''}` : 'MISS'}</td><td>${s.ydHidden ? '?' : s.yd}yd</td><td class="mono">${s.offMradX >= 0 ? 'R' : 'L'}${Math.abs(s.offMradX).toFixed(1)} ${s.offMradY >= 0 ? 'U' : 'D'}${Math.abs(s.offMradY).toFixed(1)}</td><td class="mono">${s.tof.toFixed(2)}s</td>`;
    body.appendChild(tr);
  }
}

function exportCsv() {
  if (!state.shots.length) return;
  const cols = ['n', 'time', 'stage', 'target', 'yd', 'hit', 'dxIn', 'dyIn', 'offMradX', 'offMradY', 'cantDeg', 'velMrad', 'tof', 'fps', 'mach', 'windMph', 'windDeg', 'tempF', 'pressInHg', 'source', 'score', 'zone'];
  const lines = [cols.join(',')];
  for (const s of state.shots) {
    lines.push(cols.map(k => {
      const v = s[k];
      if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(4);
      const str = String(v ?? '');
      return str.includes(',') ? `"${str.replace(/"/g, '""')}"` : str;
    }).join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `dryfiresim-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function drawReticleOverlay() {
  octx.clearRect(0, 0, state.viewW, state.viewH);

  // Zeroing dot
  if (state.zeroing) {
    const cx = state.viewW / 2, cy = state.viewH / 2;
    octx.strokeStyle = '#f4b740';
    octx.lineWidth = 2;
    octx.beginPath(); octx.arc(cx, cy, 18, 0, Math.PI * 2); octx.stroke();
    octx.fillStyle = '#ff5a5f';
    octx.beginPath(); octx.arc(cx, cy, 5, 0, Math.PI * 2); octx.fill();
    return;
  }

  // Small arrow above the target a course wants next
  const next = state.course?.phase === 'running' && state.targets.length > 1 ? currentTarget() : null;
  const at = next && scene.getTargetPos(next.id);
  if (at) {
    const p = scene.worldToScreen(at.xFt, at.yFt + next.heightIn / 24, at.zFt, state.viewW, state.viewH);
    octx.fillStyle = '#f4b740';
    octx.beginPath(); octx.moveTo(p.x, p.y - 12); octx.lineTo(p.x - 7, p.y - 24); octx.lineTo(p.x + 7, p.y - 24); octx.closePath(); octx.fill();
  }

  // Aim point / crosshair
  let x = state.mousePos.x, y = state.mousePos.y, cant = 0, style = 'cross', size = 1, color = '#ff5a5f';
  if (state.mode === 'phone') {
    ({ aimStyle: style, aimSize: size, aimColor: color } = state.settings);
    if (!state.currentAim || style === 'off') return;
    x = state.currentAim.x;
    y = state.currentAim.y;
    cant = state.currentAim.cant;
  }

  const pxPerMrad = (state.settings.viewDistMm * 0.001) / mmPerUnit();
  octx.save();
  octx.translate(x, y);
  octx.rotate(cant);
  octx.strokeStyle = state.mode === 'phone' ? color : 'rgba(20,24,28,0.85)';
  octx.lineWidth = 1.6;
  if (state.mode === 'mouse') { octx.shadowColor = 'rgba(255,255,255,0.95)'; octx.shadowBlur = 3; } // stays visible on dark dirt
  const arm = Math.max(46, pxPerMrad * 4) * size;
  if (style !== 'cross') {
    octx.fillStyle = color;
    octx.lineWidth = 2;
    if (style !== 'dot') { octx.beginPath(); octx.arc(0, 0, 18 * size, 0, Math.PI * 2); octx.stroke(); }
    if (style !== 'circle') { octx.beginPath(); octx.arc(0, 0, (style === 'dot' ? 5 : 2.5) * size, 0, Math.PI * 2); octx.fill(); }
    octx.restore();
    return;
  }
  octx.beginPath();
  octx.moveTo(-arm, 0); octx.lineTo(-5, 0);
  octx.moveTo(5, 0); octx.lineTo(arm, 0);
  octx.moveTo(0, -arm); octx.lineTo(0, -5);
  octx.moveTo(0, 5); octx.lineTo(0, arm);
  octx.stroke();

  // MIL hash marks
  for (let m = 1; m <= 3; m++) {
    const d = m * pxPerMrad;
    if (d < 8 || d > arm) continue;
    octx.beginPath();
    octx.moveTo(d, -4); octx.lineTo(d, 4);
    octx.moveTo(-d, -4); octx.lineTo(-d, 4);
    octx.moveTo(-4, d); octx.lineTo(4, d);
    octx.moveTo(-4, -d); octx.lineTo(4, -d);
    octx.stroke();
  }

  // Center dot
  octx.fillStyle = color;
  octx.beginPath(); octx.arc(0, 0, 2.5, 0, Math.PI * 2); octx.fill();
  octx.restore();
}

function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
  state.lastTime = now;

  const c = state.course;
  if (c?.active) {
    const ev = c.tick(now);
    onCourseEvent(ev, ev === 'next' || ev === 'done');
    if (c.active) {
      const sec = c.elapsedSec(now);
      const text = c.phase === 'standby' ? 'ready…' : `${(c.spec.par ? Math.max(0, c.spec.par - sec) : sec).toFixed(1)} s`;
      $('timerPill').textContent = text;
      $('bigTimer').textContent = text;
    }
  }
  if (state.standUpAt && now >= state.standUpAt) {
    state.standUpAt = 0;
    for (const id of state.down) scene.setDown(id, false);
    state.down.clear();
  }

  updateWind(now);
  scene.setWind(wind().mph, wind().deg);
  scene.update(dt);
  drawReticleOverlay();
  updateTargetLine(now);
  if (state.mode === 'phone' && state.aimHistory.length) renderWobble(now);
  requestAnimationFrame(loop);
}

const diagPerWidth = () => Math.hypot(1, (screen.height || 9) / (screen.width || 16));

function syncScreenInputs() {
  $('monWidthMm').value = state.settings.monWidthMm;
  $('monDiagIn').value = ((state.settings.monWidthMm * diagPerWidth()) / 25.4).toFixed(1);
  $('viewDistMm').value = state.settings.viewDistMm;
  $('viewDistFt').value = (state.settings.viewDistMm / 304.8).toFixed(1);
}

function syncInputsFromSettings() {
  syncScreenInputs();
  $('scopeRightMm').value = state.settings.scopeRightMm;
  $('scopeUpMm').value = state.settings.scopeUpMm;
  $('leadMs').value = state.settings.leadMs;
  $('showMarkers').checked = state.settings.showMarkers;
  $('aimStyle').value = state.settings.aimStyle;
  $('aimColor').value = state.settings.aimColor;
  $('aimSize').value = state.settings.aimSize;
  $('markerSize').value = state.settings.markerSize;

  $('loadPreset').value = state.settings.loadId;
  $('dragModel').value = state.settings.dragModel;
  $('bcInput').value = state.settings.bc;
  $('mvInput').value = state.settings.mvFps;
  $('wtInput').value = state.settings.weightGr;
  $('shInput').value = state.settings.sightHeightIn;
  $('zeroYdInput').value = state.settings.zeroYd;
  $('spinDriftChk').checked = state.settings.spinDrift;
  $('tempF').value = state.settings.tempF;
  $('pressInHg').value = state.settings.pressInHg;
  $('humPct').value = state.settings.humPct;
  $('windMph').value = state.settings.windMph;
  $('windDeg').value = state.settings.windDeg;
  if (state.zero) $('zeroSpread').textContent = `${unitsToMrad(state.zero.spreadUnits).toFixed(2)} mrad`;
}

function wireEvents() {
  // Tabs
  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('toggleOverlaysBtn').addEventListener('click', () => document.body.classList.toggle('hide-overlays'));
  $('toggleDrawerBtn').addEventListener('click', () => document.body.classList.toggle('drawer-open'));
  $('closeDrawerBtn').addEventListener('click', () => document.body.classList.remove('drawer-open'));
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
    else document.exitFullscreen?.();
  };
  $('fullscreenBtn').addEventListener('click', toggleFullscreen);
  $('setupFullscreenBtn').addEventListener('click', toggleFullscreen);
  $('screenOkBtn').addEventListener('click', () => {
    state.settings.screenOk = true;
    saveSettings();
    updateSetupChecklist();
  });
  audio.onPlay = (delaySec, durSec) => state.link?.send({ type: 'sound', inMs: delaySec * 1000, forMs: durSec * 1000 });

  // Safety gate
  const checks = [...document.querySelectorAll('.safety-chk')];
  const updateSafety = () => { $('safetyOkBtn').disabled = !checks.every(c => c.checked); };
  checks.forEach(c => c.addEventListener('change', updateSafety));
  $('safetyOkBtn').addEventListener('click', () => {
    state.safetyOk = true;
    $('safetyModal').classList.add('hidden');
    if (state.wantPhone || state.phoneConnected) setMode('phone');
    else switchTab('setup');
    audio.ensure();
  });
  $('safetyMouseBtn').addEventListener('click', () => {
    $('safetyModal').classList.add('hidden');
    state.keepMouse = state.phoneConnected;
    setMode('mouse');
    audio.ensure();
  });

  // Stage controls
  const addGrouped = (select, items, groupOf) => {
    for (const name of new Set(items.map(groupOf))) {
      const g = document.createElement('optgroup');
      g.label = name;
      for (const it of items.filter(i => groupOf(i) === name)) g.appendChild(new Option(it.name, it.id));
      select.appendChild(g);
    }
  };
  addGrouped($('stageSelect'), STAGES, st => st.group);
  $('stageSelect').addEventListener('change', e => { selectStage(e.target.value); e.target.blur(); });
  $('stageStartBtn').addEventListener('click', () => (state.course?.active ? stopCourse() : startCourse()));
  $('clearMarksBtn').addEventListener('click', clearMarks);
  $('modeToggleBtn').addEventListener('click', () => {
    const next = state.mode === 'phone' ? 'mouse' : 'phone';
    state.keepMouse = next === 'mouse' && state.phoneConnected;
    setMode(next);
  });
  $('audioBtn').addEventListener('click', () => {
    audio.enabled = !audio.enabled;
    $('audioBtn').textContent = `Sound: ${audio.enabled ? 'On' : 'Off'}`;
  });
  $('fireBtn').addEventListener('click', () => (state.zeroing ? captureZeroSample() : fireShot(performance.now(), 'button')));
  $('resetDialBtn').addEventListener('click', () => {
    state.dialElevMrad = 0; state.dialWindMrad = 0;
    $('dialPill').textContent = 'Dial 0.0 / 0.0 mrad';
  });

  // Custom target
  $('addTargetBtn').addEventListener('click', () => {
    const shape = $('ctShape').value;
    const yd = parseFloat($('ctYd').value) || 400, { maxYd } = state.stage;
    if (maxYd && yd > maxYd) { sendNotice(`This range ends at ${maxYd} yards. Pick a closer distance or another stage.`); return; }
    const widthIn = parseFloat($('ctW').value) || 10;
    const heightIn = parseFloat($('ctH').value) || 12;
    const xFt = parseFloat($('ctX').value) || 0;
    const mover = parseFloat($('ctMover').value) || 0;
    const t = {
      id: `custom-${Date.now()}`,
      label: `${yd}yd ${widthIn}" ${shape}`,
      kind: shape === 'paper' ? 'paper' : 'steel',
      shape, yd, xFt,
      yFt: visibleHeight(state.stage.terrain, xFt, yd, heightIn, isPistol() ? state.stage.eyeFt : Math.max(1.5, yd * 0.005), state.stage.eyeFt),
      widthIn, heightIn,
      ...(mover > 0 ? { mover: { spanFt: Math.max(8, yd * 0.03), speedMph: mover } } : {}),
    };
    if (state.course?.active) stopCourse();
    state.targets.push(t);
    state.down.clear();
    clearMarks();
    scene.loadTargets(state.targets);
    updateDopeTable();
    checkTargetsFit();
  });

  // Setup inputs
  const bindNum = (id, key, onChange) => {
    $(id).addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (!Number.isFinite(v)) { e.target.value = state.settings[key]; return; }
      state.settings[key] = v;
      saveSettings();
      onChange?.();
    });
  };
  const onScreenChange = () => { syncScreenInputs(); resize(); updateSetupChecklist(); };
  bindNum('monWidthMm', 'monWidthMm', onScreenChange);
  bindNum('viewDistMm', 'viewDistMm', onScreenChange);
  const bindAlt = (id, key, toMm) => $(id).addEventListener('change', e => {
    const v = parseFloat(e.target.value);
    if (v > 0) { state.settings[key] = Math.round(toMm(v)); saveSettings(); }
    onScreenChange();
  });
  bindAlt('monDiagIn', 'monWidthMm', v => v * 25.4 / diagPerWidth());
  bindAlt('viewDistFt', 'viewDistMm', v => v * 304.8);
  bindNum('scopeRightMm', 'scopeRightMm');
  bindNum('scopeUpMm', 'scopeUpMm');
  bindNum('leadMs', 'leadMs');
  bindNum('markerSize', 'markerSize', resize);
  $('showMarkers').addEventListener('change', e => {
    state.settings.showMarkers = e.target.checked;
    saveSettings();
    drawMarkerLayer();
  });

  $('aimStyle').addEventListener('change', e => { setAimStyle(e.target.value); e.target.blur(); });
  $('aimColor').addEventListener('change', e => { state.settings.aimColor = e.target.value; saveSettings(); e.target.blur(); });
  $('aimSize').addEventListener('input', e => { state.settings.aimSize = parseFloat(e.target.value); saveSettings(); });

  $('newCodeBtn').addEventListener('click', () => startHost());
  holdButton($('trainStepBtn'), () => !!state.training, () => sendPull('train-hold'), () => sendPull('train-release'));
  $('trainStepBtn').addEventListener('click', () => {
    state.skipTrigger = false;
    state.link?.send({ type: 'cmd', cmd: 'train-trigger' });
  });
  $('skipTriggerBtn').addEventListener('click', () => {
    if (state.training) { state.link?.send({ type: 'cmd', cmd: 'train-cancel' }); return; }
    state.skipTrigger = true;
    updateSetupChecklist();
  });
  $('shootModeBtn')?.addEventListener('click', () => {
    document.body.classList.remove('drawer-open');
    if (state.phoneConnected) setMode('phone');
  });
  $('openPhoneBtn').addEventListener('click', () => {
    const localId = 'local-demo';
    startHost(localId);
    window.open(`./phone.html?peer=${localId}`, '_blank');
  });
  $('zeroStartBtn').addEventListener('click', () => (state.zeroing ? cancelZero() : startZero()));
  $('zeroClearBtn').addEventListener('click', () => {
    state.zero = null;
    state.zeroing = false;
    state.currentAim = null;
    state.aimHistory = [];
    saveZero();
    $('zeroSpread').textContent = '—';
    sendZeroState();
    if (state.mode === 'phone') sendNotice(NOT_ZEROED);
  });
  $('remoteLensBtn').addEventListener('click', () => state.link?.send({ type: 'cmd', cmd: 'lens-start' }));

  // Ballistics
  const LOAD_GROUPS = { rifle: 'Rifle', magnum: 'Magnum', rimfire: 'Rimfire', pistol: 'Pistol' };
  addGrouped($('loadPreset'), PRESET_LOADS, p => LOAD_GROUPS[p.cls]);
  $('loadPreset').addEventListener('change', e => {
    const p = PRESET_LOADS.find(x => x.id === e.target.value);
    if (!p) return;
    applyPreset(p);
    saveSettings();
    syncInputsFromSettings();
    updateDopeTable();
  });
  $('dragModel').addEventListener('change', e => { state.settings.dragModel = e.target.value; saveSettings(); updateDopeTable(); });
  bindNum('bcInput', 'bc', updateDopeTable);
  bindNum('mvInput', 'mvFps', updateDopeTable);
  bindNum('wtInput', 'weightGr', updateDopeTable);
  bindNum('shInput', 'sightHeightIn', updateDopeTable);
  bindNum('zeroYdInput', 'zeroYd', updateDopeTable);
  $('spinDriftChk').addEventListener('change', e => { state.settings.spinDrift = e.target.checked; saveSettings(); updateDopeTable(); });
  bindNum('tempF', 'tempF', updateDopeTable);
  bindNum('pressInHg', 'pressInHg', updateDopeTable);
  bindNum('humPct', 'humPct', updateDopeTable);
  bindNum('windMph', 'windMph', updateDopeTable);
  bindNum('windDeg', 'windDeg', updateDopeTable);

  // Log
  $('exportCsvBtn').addEventListener('click', exportCsv);
  $('clearLogBtn').addEventListener('click', () => { state.shots = []; clearMarks(); });

  // Pointer & keyboard shooting in Mouse Mode
  rangeCanvas.addEventListener('mousemove', e => { state.mousePos = { x: e.clientX, y: e.clientY }; });
  rangeCanvas.addEventListener('click', e => {
    if (!$('safetyModal').classList.contains('hidden')) return;
    if (state.mode === 'mouse') {
      state.mousePos = { x: e.clientX, y: e.clientY };
      fireShot(performance.now(), 'mouse');
    }
  });
  rangeCanvas.addEventListener('wheel', e => {
    if (state.mode !== 'mouse') return;
    e.preventDefault();
    state.dialElevMrad = Math.round((state.dialElevMrad + (e.deltaY < 0 ? 0.1 : -0.1)) * 10) / 10;
    $('dialPill').textContent = `Dial ${state.dialElevMrad >= 0 ? '+' : ''}${state.dialElevMrad.toFixed(1)} / ${state.dialWindMrad >= 0 ? 'R' : 'L'}${Math.abs(state.dialWindMrad).toFixed(1)} mrad`;
  }, { passive: false });

  let spaceHeld = false;
  const letGo = () => { if (spaceHeld) { spaceHeld = false; sendPull('train-release'); } };
  window.addEventListener('keyup', e => { if (e.code === 'Space') letGo(); });
  window.addEventListener('blur', letGo);
  window.addEventListener('keydown', e => {
    if (!$('safetyModal').classList.contains('hidden')) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return; // holding Space through a training pull must not turn into shots
      if (state.training) { spaceHeld = true; sendPull('train-hold'); }
      else if (state.zeroing) captureZeroSample();
      else fireShot(performance.now(), 'key');
    } else if (e.code === 'Escape') {
      cancelZero();
    } else if (e.code === 'Tab') {
      e.preventDefault();
      document.body.classList.toggle('drawer-open');
    } else if (e.code === 'KeyH') {
      document.body.classList.toggle('hide-overlays');
    } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      state.dialElevMrad = Math.round((state.dialElevMrad + (e.code === 'ArrowUp' ? 0.1 : -0.1)) * 10) / 10;
      $('dialPill').textContent = `Dial ${state.dialElevMrad >= 0 ? '+' : ''}${state.dialElevMrad.toFixed(1)} / ${state.dialWindMrad >= 0 ? 'R' : 'L'}${Math.abs(state.dialWindMrad).toFixed(1)} mrad`;
    } else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      state.dialWindMrad = Math.round((state.dialWindMrad + (e.code === 'ArrowRight' ? 0.1 : -0.1)) * 10) / 10;
      $('dialPill').textContent = `Dial ${state.dialElevMrad >= 0 ? '+' : ''}${state.dialElevMrad.toFixed(1)} / ${state.dialWindMrad >= 0 ? 'R' : 'L'}${Math.abs(state.dialWindMrad).toFixed(1)} mrad`;
    }
  });

  window.addEventListener('resize', resize);
}

// Init
loadSaved();
wireEvents();
syncInputsFromSettings();
resize();
selectStage(state.settings.stageId);
startHost(savedRoom());
updateSetupChecklist();
setInterval(updateSetupChecklist, 1000);
requestAnimationFrame(loop);
