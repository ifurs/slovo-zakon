// The game served locally and a headless Chromium, for the browser tests.
// Needs playwright-core and a cached Chromium (here, or in ~/claude/arcade); skipped when they're missing (CI).
// The game answers at two addresses, as it does for players: the root, and a folder (/slovo-zakon/).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
function findPlaywright() {
  for (const base of [root, join(homedir(), 'claude/arcade/')]) {
    try { return createRequire(join(base, 'package.json'))('playwright-core'); } catch { /* try the next one */ }
  }
  return null;
}
const pw = findPlaywright();
export const skip = pw ? false : 'playwright-core not installed';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
let server, browser;

export async function startGame() {
  if (skip) return {};
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '').replace(/^\/slovo-zakon\//, '/');
    const file = path.endsWith('/') ? path + 'index.html' : path;
    try {
      const body = await readFile(join(root, file));
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  browser = await pw.chromium.launch();
  const url = `http://127.0.0.1:${server.address().port}/`;
  return { browser, url, folderUrl: `${url}slovo-zakon/` };
}

export async function stopGame() {
  await browser?.close();
  await new Promise((r) => (server ? server.close(r) : r()));
}

/**
 * Opens an address and waits until the game runs. When the computer's network changes (a container starts, Wi-Fi
 * switches), Chromium drops requests even to this local server; only then the page is loaded again.
 */
export async function load(page, address) {
  for (let left = 5; ; left--) {
    let onFail;
    const dropped = new Promise((r) => {
      onFail = (q) => { if (/ERR_NETWORK_CHANGED/.test(q.failure()?.errorText)) r('dropped'); };
      page.on('requestfailed', onFail);
    });
    const started = page.goto(address).then(() => page.waitForFunction(() => window.__game?.())).then(() => 'started', (e) => {
      if (/ERR_NETWORK_CHANGED/.test(e.message)) return 'dropped';
      throw e;
    });
    started.catch(() => {}); // of a page already given up on
    const result = await Promise.race([started, dropped]);
    page.off('requestfailed', onFail);
    if (result === 'started') return;
    if (!left) throw new Error('the network keeps changing');
    await page.goto('about:blank').catch(() => {}); // or an address with '#' would not load again
    if (page.problems) page.problems.length = 0;
  }
}
