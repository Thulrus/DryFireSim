#!/usr/bin/env node
// Local HTTPS static server for testing DryFireSim with a real phone on the same Wi-Fi.
// Phone cameras and microphones require HTTPS (self-signed cert generated once via openssl).
// With --debug, both pages record what they see and hear into debug-logs/. Read it with tools/debug-report.mjs.
import https from 'node:https';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = parseInt(process.env.PORT || '8443', 10);
const USE_HTTP = process.argv.includes('--http');
const DEBUG = process.argv.includes('--debug');
const DEBUG_DIR = path.join(ROOT, 'debug-logs');
const CERT_DIR = path.join(ROOT, '.cert');
const KEY_PATH = path.join(CERT_DIR, 'key.pem');
const CERT_PATH = path.join(CERT_DIR, 'cert.pem');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function ensureCert() {
  if (fs.existsSync(KEY_PATH) && fs.existsSync(CERT_PATH)) return;
  fs.mkdirSync(CERT_DIR, { recursive: true });
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-sha256', '-days', '365', '-nodes',
    '-keyout', KEY_PATH, '-out', CERT_PATH, '-subj', '/CN=dryfiresim.local',
  ], { stdio: 'inherit' });
}

function lanIps() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal) out.push(info.address);
    }
  }
  return out;
}

/** Sample data at its own place in the file, so sample numbers in the log are positions in the recording. */
function writeAudio(file, sr, from, pcm) {
  const fd = fs.openSync(file, fs.existsSync(file) ? 'r+' : 'w+');
  try {
    fs.writeSync(fd, pcm, 0, pcm.length, 44 + from * 2);
    const size = fs.fstatSync(fd).size - 44, head = Buffer.alloc(44);
    head.write('RIFF', 0); head.writeUInt32LE(36 + size, 4); head.write('WAVEfmt ', 8);
    head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
    head.writeUInt32LE(sr, 24); head.writeUInt32LE(sr * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
    head.write('data', 36); head.writeUInt32LE(size, 40);
    fs.writeSync(fd, head, 0, 44, 0);
  } finally { fs.closeSync(fd); }
}

const MAX_BODY = 8e6, MAX_SAMPLES = 48000 * 3600 * 3;

/** POST /__debug/start?role=phone, then /__debug/<session>/log, /audio and /frame. */
function saveDebug(req, res) {
  const url = new URL(req.url, 'http://x'), q = url.searchParams, [, , session, what] = url.pathname.split('/');
  const reply = (code, body = '') => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(body); };
  if (!DEBUG || req.method !== 'POST') return reply(404);
  if (session === 'start') {
    const role = q.get('role') === 'pc' ? 'pc' : 'phone';
    const name = `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${role}`;
    fs.mkdirSync(path.join(DEBUG_DIR, name), { recursive: true });
    console.log(`Recording ${role} to debug-logs/${name}`);
    return reply(200, JSON.stringify({ session: name }));
  }
  const dir = path.join(DEBUG_DIR, session || '');
  if (!/^[\d-]+-(pc|phone)$/.test(session) || !fs.existsSync(dir)) return reply(404);
  const chunks = [];
  let size = 0;
  req.on('data', c => { size += c.length; if (size > MAX_BODY) req.destroy(); else chunks.push(c); });
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    try {
      if (what === 'log') fs.appendFileSync(path.join(dir, 'log.ndjson'), body);
      else if (what === 'frame' && /^\d+-\w+\.pgm$/.test(q.get('name'))) fs.writeFileSync(path.join(dir, q.get('name')), body);
      else if (what === 'audio') {
        const mic = Number(q.get('mic')), sr = Number(q.get('sr')), from = Number(q.get('from'));
        if (![mic, sr, from].every(Number.isInteger) || from < 0 || from > MAX_SAMPLES || sr < 8000 || sr > 192000) return reply(400);
        writeAudio(path.join(dir, `mic-${mic}.wav`), sr, from, body);
      } else return reply(400);
      reply(200);
    } catch (err) { console.error(`Debug log: ${err.message}`); reply(500); }
  });
}

function handler(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath.startsWith('/__debug/')) return saveDebug(req, res);
  if (urlPath === '/__lan') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ips: lanIps(), port: PORT, debug: DEBUG, proto: USE_HTTP ? 'http' : 'https' }));
    return;
  }
  let rel = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath).replace(/^\/+/, '');
  const full = path.resolve(ROOT, rel);
  // These stay private: .cert holds this server's key, and debug-logs holds recordings.
  const hidden = path.relative(ROOT, full).split(path.sep).some(part => part.startsWith('.') || part === 'debug-logs');
  if (hidden) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}

const sayMode = () => console.log(DEBUG
  ? '\n*** RECORDING camera and microphone to debug-logs/ while the phone page is open. Ctrl+C stops it. ***'
  : 'Not recording. To record a session for fault finding, stop this and run: node tools/serve.mjs --debug');

if (USE_HTTP) {
  http.createServer(handler).listen(PORT, '0.0.0.0', () => {
    console.log(`DryFireSim HTTP server: http://localhost:${PORT}/`);
    for (const ip of lanIps()) console.log(`  LAN: http://${ip}:${PORT}/`);
    sayMode();
  });
} else {
  ensureCert();
  const opts = { key: fs.readFileSync(KEY_PATH), cert: fs.readFileSync(CERT_PATH) };
  https.createServer(opts, handler).listen(PORT, '0.0.0.0', () => {
    console.log(`DryFireSim HTTPS server: https://localhost:${PORT}/`);
    for (const ip of lanIps()) console.log(`  Phone: https://${ip}:${PORT}/phone.html`);
    console.log('(Accept the self-signed certificate warning on the phone the first time.)');
    sayMode();
  });
}
