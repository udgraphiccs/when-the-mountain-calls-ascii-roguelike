// shots.mjs — captures the entry screenshots with headless Chromium.
// Serves game/ locally, opens each shots.json entry at 1280x720, waits for
// the game's own shot setup, and saves a JPEG render of the real page.
// Usage: node tools/shots.mjs   (needs playwright-core on NODE_PATH)

import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '..', 'game');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const server = createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const rel = normalize(urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, ''));
  const file = join(root, rel);
  if (!file.startsWith(root) || !existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, resolve));
const port = server.address().port;

const shots = JSON.parse(readFileSync(join(here, '..', 'shots.json'), 'utf8'));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const shot of shots) {
  await page.goto(`http://localhost:${port}/${shot.query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.body.dataset.shotReady === '1', null, { timeout: 30000 });
  await page.waitForTimeout(150);
  const out = join(here, '..', 'screenshots', shot.name);
  await page.screenshot({ path: out, type: 'jpeg', quality: 82 });
  console.log('shot', shot.name);
}
await browser.close();
server.close();
