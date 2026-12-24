// Opens every entry of the built Storybook in headless Chrome: each story must render and its interaction check (`play`) must pass, and each docs page
// must finish rendering. A page that throws, never finishes or freezes its tab fails the run.
//
//   npm run build-storybook && npm run test-storybook
//   npm run test-storybook -- some-folder       # another build folder (default: storybook-static)
//
// It uses the Chrome installed on the machine (GitHub's Ubuntu runners have one), so no browser is downloaded. Requests to other hosts are blocked:
// the result never depends on the network.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const TIMEOUT = 30_000;
const WORKERS = Math.min(6, Math.max(2, os.availableParallelism()));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.resolve(root, process.argv[2] ?? 'storybook-static');
if (!existsSync(path.join(dir, 'index.json'))) {
  console.error(`No built Storybook at ${dir}. Run \`npm run build-storybook\` first.`);
  process.exit(1);
}

const server = createServer(async (req, res) => {
  try {
    const file = path.join(dir, decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(dir + path.sep)) throw new Error('outside the build');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=3600' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

/** Runs in the page before Storybook: records the outcome Storybook itself reports on its channel. */
function recordOutcome() {
  let channel;
  const fail = (e) => {
    window.__failure ??= String(e?.message ?? e?.title ?? e?.description ?? e);
  };
  Object.defineProperty(window, '__STORYBOOK_ADDONS_CHANNEL__', {
    configurable: true,
    get: () => channel,
    set: (value) => {
      channel = value;
      for (const event of ['playFunctionThrewException', 'storyThrewException', 'storyErrored']) channel.on(event, fail);
      channel.on('unhandledErrorsWhilePlaying', (errors) => fail(errors?.[0] ?? 'unhandled error while playing'));
      channel.on('storyMissing', () => fail('the story is missing'));
      channel.on('storyFinished', ({ status }) => {
        if (status === 'error') fail('the story finished with an error');
        window.__finished = true;
      });
      channel.on('docsRendered', () => {
        window.__finished = true;
      });
    },
  });
}

async function check(context, entry) {
  const page = await context.newPage();
  await page.goto(`${base}/iframe.html?id=${entry.id}&viewMode=${entry.type}`, { timeout: TIMEOUT });
  await page.waitForFunction(() => window.__failure || window.__finished, null, { timeout: TIMEOUT });
  // A page can freeze just after it reports that it is ready: it must still answer a moment later.
  await page.waitForTimeout(250);
  const failure = await page.evaluate(() => window.__failure);
  await page.close();
  return failure;
}

// Other hosts are blocked by name resolution, not by request interception, which would switch the browser cache off and reload Storybook for every entry.
const browser = await chromium.launch({ channel: 'chrome', args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
const newContext = async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(recordOutcome);
  return context;
};

const entries = Object.values(JSON.parse(readFileSync(path.join(dir, 'index.json'), 'utf8')).entries);
const queue = [...entries];
const failures = [];
const started = Date.now();

async function worker() {
  let context = await newContext();
  for (let entry = queue.shift(); entry; entry = queue.shift()) {
    // A frozen tab answers nothing, not even a request to close, so the time limit is kept out here and the tab is left behind.
    let timer;
    const limit = new Promise((resolve) => {
      timer = setTimeout(() => resolve('the page froze'), TIMEOUT + 5_000);
    });
    const failure = await Promise.race([check(context, entry).catch((e) => e.message), limit]);
    clearTimeout(timer);
    if (failure) {
      failures.push(entry.id);
      console.error(`FAIL ${entry.title} / ${entry.name} (${entry.id})\n     ${failure.trim().split('\n').slice(0, 6).join('\n     ')}`);
      context = await newContext();
    }
  }
}
await Promise.all(Array.from({ length: WORKERS }, worker));

const docs = entries.filter((e) => e.type === 'docs').length;
console.log(`${entries.length - failures.length} of ${entries.length} passed (${entries.length - docs} stories, ${docs} docs pages) in ${Math.round((Date.now() - started) / 1000)}s`);
// Exit without waiting for the browser to close: a frozen tab would hold it open.
process.exit(entries.length === 0 || failures.length ? 1 : 0);
