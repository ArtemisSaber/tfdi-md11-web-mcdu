// The settings page: each control writes its setting to localStorage at once (see common.js). An MCDU page open in
// another tab applies the change through the storage event; one in this tab reads the settings when it loads.
import { DEFAULT_BRIDGE, PREFIX, SCREEN_MARGIN, bridgeInit, bridgeLabel, bridgeURL, browserBlocks, servedByBridge, store } from './common.js';
import { createCrt } from './crt.js';

const $ = s => document.querySelector(s);
const radios = name => [...document.querySelectorAll(`input[name="${name}"]`)];

let savedTimer;
function saved(what) {
    const el = $('#saved');
    el.textContent = `Saved: ${what}.`;
    el.style.opacity = '1';
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { el.style.opacity = '0'; }, 1800);
}

// ---------- font previews: the real screen renderer, on a sample page ----------
const SAMPLE = [
    ['     TAKEOFF      1/2', '1'],
    [' V1   FLAPS/SLAT  OAT', '0'],
    ['142   15/EXT    +15°C', '1'],
    [' VR   STAB       CG %', '0'],
    ['☐☐☐   2.4 NU     24.5', '1'],
    ['<RETURN      ENG OUT>', '1'],
].map(([text, big]) => [text.padEnd(24).slice(0, 24), big.repeat(24)]);
const previews = [...document.querySelectorAll('canvas[data-font]')].map(canvas => {
    const crt = createCrt(canvas, { cols: 24, rows: SAMPLE.length, font: canvas.dataset.font, margin: SCREEN_MARGIN,
        tube: store.get('tube') === 'on' });
    const draw = () => crt.draw(SAMPLE.map(s => s[0]), SAMPLE.map(s => s[1]));
    new ResizeObserver(draw).observe(canvas);
    return { canvas, crt, draw };
});
const redraw = () => previews.forEach(p => p.draw());
if (document.fonts) document.fonts.ready.then(redraw);   // the fallback font, for characters a font lacks

// ---------- choices ----------
const NAMES = {
    font: { raster: 'raster font', vector: 'vector font' },
    tube: { on: 'CRT effect', off: 'flat screen' },
    panel: { '3d': '3D panel', flat: 'flat panel' },
    layout: { auto: 'automatic layout', tall: 'MCDU layout', wide: 'side-by-side layout', screen: 'screen-only layout' },
    side: { L: 'CAPT MCDU', C: 'CTR MCDU', R: 'F/O MCDU' },
};
for (const name of Object.keys(NAMES)) {
    for (const r of radios(name)) {
        r.addEventListener('change', () => {
            if (!r.checked) return;
            store.set(name, r.value);
            saved(NAMES[name][r.value]);
            if (name === 'tube') showTube();
        });
    }
}

// the previews show the screen effect too
function showTube() {
    for (const p of previews) p.crt.setTube(store.get('tube') === 'on');
}
if (previews.length && !previews[0].crt.tubeAvailable) $('#tube-note').hidden = false;
// the 3D panel needs WebGL too
try {
    const c = document.createElement('canvas');
    if (!(c.getContext('webgl2') || c.getContext('webgl'))) $('#panel-note').hidden = false;
} catch { $('#panel-note').hidden = false; }

// ---------- brightness ----------
const brt = $('#brt');
const showBrt = () => {
    $('#brt-value').textContent = `${Math.round(Number(brt.value) * 100)}%`;
    for (const p of previews) p.canvas.style.opacity = brt.value;
};
brt.addEventListener('input', () => { store.set('brt', brt.value); showBrt(); });
brt.addEventListener('change', () => saved(`brightness ${$('#brt-value').textContent}`));

// ---------- bridge ----------
const bridgeInput = $('#bridge'), bridgeState = $('#bridge-state');
let own = false;

function state(cls, text, link) {
    bridgeState.className = cls;
    bridgeState.textContent = text;
    if (link) {
        const a = document.createElement('a');
        a.href = link.href;
        a.textContent = link.text;
        bridgeState.append(' ', a);
    }
}
async function test(base) {
    if (browserBlocks(base)) {
        state('bad', `This browser doesn't let a secure (https) page like this one reach the bridge at ${bridgeLabel(base)}, `
            + 'which uses plain http. Chrome and Edge allow it; Firefox and Safari don\'t. Use the MCDU from the bridge itself:',
        { href: base, text: `open ${bridgeLabel(base)}` });
        return;
    }
    state('', `Testing ${base ? bridgeLabel(base) : location.host}…`);
    try {
        const r = await fetch(`${base}api/state`, bridgeInit(base, { cache: 'no-store' }));
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const { status } = await r.json();
        const where = base ? bridgeLabel(base) : location.host;
        if (status?.sim !== 'connected') state('ok', `The bridge at ${where} answers. The sim isn't running yet; the bridge waits for it.`);
        else if (!status.mcdu) state('ok', `The bridge at ${where} answers and is connected to the sim. Load the MD-11 to see its MCDUs.`);
        else state('ok', `The bridge at ${where} answers, and the MD-11's MCDUs are live.`);
    } catch (e) {
        state('bad', `No answer from a bridge at ${base ? bridgeLabel(base) : location.host} (${e.message || e}). `
            + 'Is it running on the sim PC, and is the address right? From a tablet, also check the sim PC\'s firewall.');
    }
}
$('#bridge-form').addEventListener('submit', e => {
    e.preventDefault();
    const base = bridgeURL(bridgeInput.value || DEFAULT_BRIDGE);
    if (!base) { state('bad', 'That isn\'t an address. Type a host name or IP address, with :port if it isn\'t 8311.'); bridgeInput.focus(); return; }
    store.set('bridge', base);
    bridgeInput.value = bridgeLabel(base);
    saved(`bridge ${bridgeLabel(base)}`);
    test(base);
});

// ---------- reset ----------
$('#reset').addEventListener('click', () => {
    store.clear();
    load();
    saved('defaults restored');
});

// ---------- show the current settings ----------
function load() {
    for (const name of Object.keys(NAMES)) {
        const v = store.get(name);
        for (const r of radios(name)) r.checked = r.value === v;
    }
    showTube();
    brt.value = String(Math.min(1, Math.max(0.3, Number(store.get('brt')) || 1)));
    showBrt();
    bridgeInput.value = bridgeLabel(store.get('bridge') || DEFAULT_BRIDGE);
}
load();
// changed meanwhile in another tab (the BRT knob, the CAPT / CTR / F/O buttons, the connect panel)
addEventListener('storage', e => { if (e.key === null || e.key.startsWith(PREFIX)) load(); });

// A page served by a bridge always uses that bridge; the address is for copies hosted elsewhere.
servedByBridge().then(yes => {
    own = yes;
    $('#bridge-hosted').hidden = own;
    const ownNote = $('#bridge-own');
    ownNote.hidden = !own;
    if (own) ownNote.textContent = `This page comes from the bridge at ${location.host}, so the MCDU always uses that bridge.`;
    test(own ? '' : store.get('bridge') || DEFAULT_BRIDGE);
});
