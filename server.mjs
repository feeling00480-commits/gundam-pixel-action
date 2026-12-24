import { createHash } from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE_PORT = Number(process.env.PORT || 5173);
const MAX_PORT = BASE_PORT + 15;
const HOST = '127.0.0.1';
const SHOULD_OPEN = process.argv.includes('--open') || process.env.AUTO_OPEN === '1';
let activePort = BASE_PORT;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
};

function openBrowser(targetUrl) {
  const cmd =
    process.platform === 'win32' ? `cmd /c start "" "${targetUrl}"` :
    process.platform === 'darwin' ? `open "${targetUrl}"` :
    `xdg-open "${targetUrl}"`;
  exec(cmd, (err) => {
    if (err) console.log(`Please open your browser manually: ${targetUrl}`);
  });
}

function checkExistingGameServer(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: HOST, port, path: '/__mecha_health', timeout: 800 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve(res.statusCode === 200 && body.trim() === 'mecha-ruins-demo'));
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/__mecha_health') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end('mecha-ruins-demo');
    return;
  }
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const abs = path.resolve(__dirname, rel);
  if (!abs.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.readFile(abs, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(abs).toLowerCase();
    if (ext === '.glb') {
      const etag = '"' + createHash('sha256').update(data).digest('hex') + '"';
      res.setHeader('ETag', etag);
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304);
        res.end();
        return;
      }
    }
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.glb' ? 'no-cache' : 'no-store',
    });
    res.end(data);
  });
});

server.on('error', async (err) => {
  if (err && err.code === 'EADDRINUSE') {
    const isOurs = await checkExistingGameServer(activePort);
    const url = `http://${HOST}:${activePort}/`;
    if (isOurs) {
      console.log(`Game server is already running at ${url}`);
      if (SHOULD_OPEN) {
        console.log('Opening browser window...');
        openBrowser(url);
        setTimeout(() => process.exit(0), 2200);
        return;
      }
      process.exit(0);
    }
    // Port is occupied by another unrelated program — try next port automatically!
    if (activePort < MAX_PORT) {
      console.log(`Port ${activePort} is in use by another app, trying ${activePort + 1}...`);
      activePort++;
      server.listen(activePort, HOST);
      return;
    }
  }
  console.error('Server failed to start:', err);
  process.exit(1);
});

server.listen(activePort, HOST, () => {
  const url = `http://${HOST}:${activePort}/`;
  console.log(`Mecha Ruins Demo running at ${url}`);
  if (SHOULD_OPEN) {
    console.log('Browser opened! Keep this window open while playing (close to stop server).');
    openBrowser(url);
  }
});
