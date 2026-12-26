#!/usr/bin/env node
// Local HTTPS static server for testing DryFireSim with a real phone on the same Wi-Fi.
// Phone cameras and microphones require HTTPS (self-signed cert generated once via openssl).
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

function handler(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/__lan') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ips: lanIps(), port: PORT, proto: USE_HTTP ? 'http' : 'https' }));
    return;
  }
  let rel = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath).replace(/^\/+/, '');
  const full = path.resolve(ROOT, rel);
  // Hidden folders stay private: .cert holds this server's key.
  const hidden = path.relative(ROOT, full).split(path.sep).some(part => part.startsWith('.'));
  if (hidden) { res.writeHead(403); res.end('Forbidden'); return; }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}

if (USE_HTTP) {
  http.createServer(handler).listen(PORT, '0.0.0.0', () => {
    console.log(`DryFireSim HTTP server: http://localhost:${PORT}/`);
    for (const ip of lanIps()) console.log(`  LAN: http://${ip}:${PORT}/`);
  });
} else {
  ensureCert();
  const opts = { key: fs.readFileSync(KEY_PATH), cert: fs.readFileSync(CERT_PATH) };
  https.createServer(opts, handler).listen(PORT, '0.0.0.0', () => {
    console.log(`DryFireSim HTTPS server: https://localhost:${PORT}/`);
    for (const ip of lanIps()) console.log(`  Phone: https://${ip}:${PORT}/phone.html`);
    console.log('(Accept the self-signed certificate warning on the phone the first time.)');
  });
}
