#!/usr/bin/env node
// Summarizes a recording made with `node tools/serve.mjs --debug`.
// node tools/debug-report.mjs [folder in debug-logs] [seconds per row]    default: the latest phone and PC recordings
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MarkerTracker } from '../js/core/detector.js';
import { markerWhite } from '../js/phone/exposure.js';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../debug-logs');
const all = fs.existsSync(DIR) ? fs.readdirSync(DIR).sort() : [];
const picked = process.argv[2] ? [path.basename(process.argv[2])] : ['phone', 'pc'].map(r => all.findLast(d => d.endsWith(r))).filter(Boolean);
const ROW = Number(process.argv[3]) || 15;
if (!picked.length) { console.log('No recordings in debug-logs/.'); process.exit(1); }

const sum = (l, f) => l.reduce((a, x) => a + (f(x) || 0), 0);
const mean = (l, f) => (l.length ? sum(l, f) / l.length : 0);
const top = (l, f) => l.reduce((a, x) => Math.max(a, f(x) || 0), 0);
const short = v => JSON.stringify(v, (k, x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x));

for (const name of picked) {
  const dir = path.join(DIR, name);
  const lines = fs.readFileSync(path.join(dir, 'log.ndjson'), 'utf8').split('\n').filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
  const t0 = lines[0]?.t ?? 0, sec = l => ((l.t - t0) / 1000).toFixed(1);
  const of = n => lines.filter(l => l.name === n);
  const rows = list => Object.values(Object.groupBy(list, l => Math.floor((l.t - t0) / 1000 / ROW)));
  console.log(`\n===== ${name}: ${((lines.at(-1).t - t0) / 1000).toFixed(0)} s =====\n${short(lines[0])}`);

  if (of('cam').length) {
    console.log('\nCamera. lock% of frames; gap, late in ms (worst); speed = ms for a fixed sum, higher means the phone slowed down');
    console.table(rows(of('cam')).map(r => ({
      from: sec(r[0]), fps: +mean(r, l => l.frames).toFixed(1), camFps: +mean(r, l => l.presented).toFixed(1),
      'lock%': Math.round(100 * sum(r, l => l.locked) / Math.max(1, sum(r, l => l.frames))), rms: +mean(r.filter(l => l.locked), l => l.rms).toFixed(2),
      gap: Math.round(top(r, l => l.gapMax)), late: Math.round(top(r, l => l.timerLate)), speed: +mean(r, l => l.speed).toFixed(2),
      ms: Object.entries(r.at(-1).ms).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' '), white: r.at(-1).white,
      shutter: r.at(-1).shutter, iso: r.at(-1).iso, focus: `${r.at(-1).focusMode} ${r.at(-1).focus}`, heap: r.at(-1).heapMb, unsent: top(r, l => l.linkWaiting), track: `${r.at(-1).track}, ${r.at(-1).video}`,
    })));
  }
  if (of('pc').length) {
    console.log('\nPoses arriving at the PC (ms, worst per row)');
    console.table(rows(of('pc')).map(r => ({ from: sec(r[0]), poses: +mean(r, l => l.poses).toFixed(1), age: top(r, l => l.ageMax), gap: top(r, l => l.gapMax), rtt: Math.round(r.at(-1).rtt), connected: r.at(-1).connected })));
  }

  const quiet = new Set(['cam', 'pc', 'start', 'frame', 'audio-clock', 'sound']);
  console.log('\nEvents');
  for (const l of lines) if (!quiet.has(l.name) && !(l.name === 'from-pc' && l.type === 'layout')) { const { t, name: n, ...rest } = l; console.log(`${sec(l).padStart(7)}  ${n}  ${short(rest).slice(0, 400)}`); }

  if (of('sound').length) {
    console.log('\nSounds that were loud enough to judge (place = seconds into the mic file)');
    const sr = of('mic').at(-1)?.sampleRate || 48000;
    console.table(of('sound').map(l => ({ at: sec(l), place: +(l.sample / sr).toFixed(3), verdict: l.verdict, peak: +l.peak.toFixed(3), before: +(l.before / l.peak).toFixed(2), after: +(l.after / l.peak).toFixed(2), match: l.match?.toFixed(2), threshold: +l.threshold.toFixed(3), room: +l.ambient.toFixed(4), training: l.training })));
  }

  const images = fs.readdirSync(dir).filter(f => f.endsWith('.pgm')).sort();
  const layout = lines.findLast(l => l.name === 'from-pc' && l.type === 'layout')?.layout;
  if (images.length && layout) {
    console.log('\nSaved images, tracked again from scratch');
    console.table(images.map(f => {
      const b = fs.readFileSync(path.join(dir, f)), [, w, h] = b.toString('latin1', 0, 30).match(/^P5\n(\d+) (\d+)\n255\n/).map(Number);
      const g = new Uint8Array(b.subarray(b.length - w * h)), tr = new MarkerTracker();
      tr.setLayout(layout);
      const r = tr.process(g, w, h), s = Uint8Array.from(g).sort();
      return { file: f, size: `${w}x${h}`, markers: r?.n ?? 0, rms: r ? +r.rms.toFixed(2) : '', white: r ? markerWhite(g, w, h, r.corners) : '', dark: s[Math.floor(s.length * 0.05)], bright: s[Math.floor(s.length * 0.98)] };
    }));
  }
}
