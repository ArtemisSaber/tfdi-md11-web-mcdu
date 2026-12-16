// Screenshots for the flightsim.to post and the slide deck: serves the web MCDU with a fake link showing a sample
// F-PLN INIT page, then screenshots it with Playwright.
//   NODE_PATH=$(npm root -g) node promo/screenshots.mjs "$PWD" "$PWD/promo/screenshots"
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const repo = process.argv[2], out = process.argv[3];
const { createMcduServer } = await import(`${repo}/src/server.mjs`);

const pad = s => s.padEnd(24).slice(0, 24);
// [text, large?] per row
const page = [
  ['      F-PLN INIT    1/1', 1],
  [' CO ROUTE        FROM/TO', 0],
  ['KLAXRJAA01     KLAX/RJAA', 1],
  [' ALTN/CO ROUTE', 0],
  ['RJTT/-----------', 1],
  [' FLT NO          ', 0],
  ['TFD011', 1],
  [' LAT        ', 0],
  ["N33°56.5'", 1],
  [' COST INDEX', 0],
  ['35', 1],
  [' CRZ/FL         TROPO', 0],
  ['FL350          36090', 1],
  ['', 1],
];
const rows = page.map(([t]) => pad(t)), large = page.map(([, l]) => (l ? '1' : '0').repeat(24));
// make the LAT row look like the real two-sided row
rows[7] = pad(' LAT                LONG'); rows[8] = pad("N33°56.5'     W118°24.5'");
class FakeLink extends EventEmitter {
  status = { sim: 'connected', simName: 'Microsoft Flight Simulator 2024', mcdu: true };
  screens = Object.fromEntries(['L', 'C', 'R'].map(s => [s, { flags: { dspy: false, fail: false, msg: s === 'L', ofst: false }, rows, large }]));
  press() { return Promise.resolve(); }
}
const server = createMcduServer({ link: new FakeLink(), webDir: `${repo}/web/` });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function shot(name, url, viewport, settings = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem('md11mcdu.' + k, v); }, settings);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.error(name, e.message));
  await p.goto(base + url);
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `${out}/${name}.png` });
  await ctx.close();
  console.log('wrote', name);
}
await shot('mcdu-3d', '', { width: 560, height: 900 }, { layout: 'tall' });
await shot('mcdu-wide', '', { width: 1280, height: 720 }, { layout: 'wide' });
await shot('mcdu-flat-vector', '', { width: 560, height: 900 }, { layout: 'tall', panel: 'flat', font: 'vector', tube: 'off' });
await shot('screen-only', '', { width: 900, height: 600 }, { layout: 'screen' });
await shot('settings', 'settings.html', { width: 1100, height: 900 });
await browser.close(); server.close();
