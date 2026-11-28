// End-to-end test in a real Chrome/Chromium. Loads Agent Safe Mode plus four dummy
// extensions (an ad blocker, a harmless one, and two "agents" with the debugger
// permission), then checks Safe Mode and the takeover guard.
// Run: npm install && npm run test:e2e
// CHROME_CHANNEL=chromium uses Playwright's Chromium instead of installed Chrome.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const exts = ['../extension', './dummy-adblock', './dummy-safe', './dummy-agent-a', './dummy-agent-b']
  .map(here).join(',');
const ctx = await chromium.launchPersistentContext(join(tmpdir(), 'asm-profile-' + Date.now()), {
  channel: process.env.CHROME_CHANNEL || 'chrome',
  executablePath: process.env.CHROME_PATH || undefined,
  headless: true,
  args: [`--disable-extensions-except=${exts}`, `--load-extension=${exts}`, '--headless=new'],
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];

const idOf = async (name) => sw.evaluate(async (n) => (await chrome.management.getAll()).find((e) => e.name === n).id, name);
const enabled = async (name) => sw.evaluate(async (n) => (await chrome.management.getAll()).find((e) => e.name === n).enabled, name);
const store = () => sw.evaluate(() => chrome.storage.local.get(null));
const badge = () => sw.evaluate(() => chrome.action.getBadgeText({}));
const notes = () => sw.evaluate(() => new Promise((r) => chrome.notifications.getAll(r)));
const A = await idOf('Dummy Agent A');
const B = await idOf('Dummy Agent B');

const page = await ctx.newPage();
await page.setViewportSize({ width: 380, height: 640 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const open = async () => {
  await page.goto(`chrome-extension://${id}/popup.html`);
  await page.waitForFunction(() => document.getElementById('toggle').textContent !== '…');
};
const isOn = () => page.waitForFunction(() => document.getElementById('toggle').classList.contains('on'));
const isOff = () => page.waitForFunction(() => !document.getElementById('toggle').classList.contains('on'));

// 1. Two agents on: popup asks which one is working.
await open();
assert.equal(await page.isVisible('#leadRow'), true, 'lead picker shown when two agents are on');
await page.selectOption('#lead', A);

// 2. Turn on: ad blocker switched off, Agent B paused, Agent A untouched.
await page.click('#toggle');
await isOn();
assert.equal(await enabled('Dummy Ad Blocker'), false);
assert.equal(await enabled('Dummy Agent A'), true);
assert.equal(await enabled('Dummy Agent B'), false);
assert.equal(await enabled('Dummy GitHub Helper'), true);
let s = await store();
assert.deepEqual(s.pausedAgents, [B]);
assert.equal(s.sessionLead, A);
assert.ok((await notes())['asm-agent-start'], 'start notification shown');
assert.match(await page.textContent('#leadNow'), /Dummy Agent A/);
await page.screenshot({ path: here('./popup.png') });
  assert.equal(await page.isVisible('#leadRow'), false, 'lead picker hidden while on');
console.log('PASS turn on: other agent paused');

// 3. Takeover attempt: Agent B is switched back on mid-session -> paused again, user told.
await sw.evaluate((b) => chrome.management.setEnabled(b, true), B);
for (let i = 0; i < 20 && await enabled('Dummy Agent B'); i++) await sleep(100);
assert.equal(await enabled('Dummy Agent B'), false, 'B paused again');
assert.ok((await notes())['asm-agent-' + B], 'takeover notification shown');
console.log('PASS takeover attempt: re-paused and notified');

// 4. "Let it run" lets B work alongside A for this session.
await open();
await page.click(`.let-run[data-id="${B}"]`);
await page.waitForFunction(() => !document.querySelector('.let-run'));
await sleep(500);
assert.equal(await enabled('Dummy Agent B'), true, 'B allowed to run');
s = await store();
assert.deepEqual(s.pausedAgents, []);
assert.equal(s.allowedAgents[B], true);
console.log('PASS let it run');

// 5. Turn off: everything back on, state cleared.
await page.click('#toggle');
await isOff();
await sleep(300);
for (const n of ['Dummy Ad Blocker', 'Dummy Agent A', 'Dummy Agent B', 'Dummy GitHub Helper']) assert.equal(await enabled(n), true, n);
s = await store();
assert.deepEqual([s.safeModeOn, s.disabledByUs, s.pausedAgents], [false, [], []]);
assert.equal(await badge(), '');
console.log('PASS turn off: all restored');

// 6. "Only warn me": nothing paused, warning in popup and red "!" badge.
await page.selectOption('#guardMode', 'warn');
await page.click('#toggle');
await isOn();
assert.equal(await enabled('Dummy Agent B'), true);
await open();
assert.match(await page.textContent('#warning'), /2 agents are on/);
assert.equal(await badge(), '!');
await page.click('#toggle');
await isOff();
await sleep(300);
assert.equal(await enabled('Dummy Ad Blocker'), true);
console.log('PASS warn-only mode');

// 7. Agent A restarted by Chrome mid-session is not paused (it is the lead).
await page.selectOption('#guardMode', 'pause');
await page.selectOption('#lead', A);
await page.click('#toggle');
await isOn();
await sw.evaluate(async (a) => { await chrome.management.setEnabled(a, false); await chrome.management.setEnabled(a, true); }, A);
await sleep(500);
assert.equal(await enabled('Dummy Agent A'), true, 'lead never paused');
await page.click('#toggle');
await isOff();
console.log('PASS lead never paused');

assert.deepEqual(errors, [], 'no popup errors');
console.log('All e2e checks passed');
await ctx.close();
