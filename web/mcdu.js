// The web MCDU: builds the panel, shows the screen from the server's event stream, sends key presses.
import { DEFAULT_BRIDGE, PREFIX, SCREEN_MARGIN, bridgeInit, bridgeLabel as label, bridgeURL, browserBlocks, servedByBridge, store } from './common.js';
import { createCrt } from './crt.js';

const ROWS = 14, COLS = 24;
const SIDE_NAMES = { L: 'CAPT', C: 'CTR', R: 'F/O' };

// [key, label, classes]; the key names are the server's (TFDi's) names
const FUNC = [
    [['DIR_INTC', 'DIR\nINTC'], ['NAV_RAD', 'NAV\nRAD'], ['PERF', 'PERF'], ['INIT', 'INIT'], ['TOAPPR', 'TO/\nAPPR'], 'BRT'],
    [['FPLN', 'F-PLN'], ['PROG', 'PROG'], ['FIX', 'FIX'], ['SEC_FPLN', 'SEC\nF-PLN'], ['REF', 'REF'], ['ENG_OUT', 'ENG\nOUT']],
];
const LEFT_PAD = [
    ['MENU', 'MENU', 'wide-key'], ['UP', 'Up', 'wide-key'],
    ['NEXTPAGE', 'Next page', 'wide-key stack small'], ['DOWN', 'Down', 'wide-key'],
    ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => [d, d, 'round']),
    ['SLASH', '/', 'round'], ['0', '0', 'round'], ['DOT', '•', 'round'],
];
const ALPHA = [...'ABCDEFGHIJKLMNOPQRSTUVWXY'].map(c => [c, c, 'char' + ('ENSW'.includes(c) ? ' marked' : '')])
    .concat([['Z', 'Z', 'char'], ['MINUS', '−', 'char'], ['PLUS', '+', 'char'], ['SP', 'SP', 'char small'], ['CLR', 'CLR', 'char small']]);

const $ = sel => document.querySelector(sel);
const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
};

// ---------- build the panel ----------
const mcdu = $('#mcdu');
const keyEls = new Map();      // key name -> element (for keyboard feedback)

// drawn legends: long thin arrows with solid heads
const svgIcon = (viewBox, d, cls) => {
    const NS = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', viewBox);
    s.setAttribute('class', cls);
    s.setAttribute('aria-hidden', 'true');
    p.setAttribute('d', d);
    s.append(p);
    return s;
};
const ICONS = {
    UP: () => [svgIcon('0 0 12 40', 'M5 39 V13 H1 L6 1 L11 13 H7 V39 Z', 'arrow-v')],
    DOWN: () => [svgIcon('0 0 12 40', 'M5 1 V27 H1 L6 39 L11 27 H7 V1 Z', 'arrow-v')],
    NEXTPAGE: () => [svgIcon('0 0 40 12', 'M1 5 H27 V1 L39 6 L27 11 V7 H1 Z', 'arrow-h'), el('span', '', 'PAGE')],
};

function keyButton(key, label, cls = '') {
    const b = el('button', `key ${cls}`.trim());
    b.type = 'button';
    b.dataset.key = key;
    b.setAttribute('aria-label', label.replace('\n', ' '));
    b.append(...(ICONS[key] ? ICONS[key]() : [el('span', '', label)]));
    keyEls.set(key, b);
    return b;
}

const screen = el('div', 'screen');
const raster = el('div', 'raster');     // the text's place, lined up with the line select keys
const canvas = el('canvas', 'crt');      // a little larger: the tube's curved edge goes around the text
canvas.setAttribute('role', 'img');
raster.append(canvas);
screen.append(raster);
const crt = createCrt(canvas, {
    cols: COLS, rows: ROWS, font: store.get('font'), tube: store.get('tube') === 'on', margin: SCREEN_MARGIN,
    fallbackFont: getComputedStyle(document.documentElement).getPropertyValue('--mono') || 'monospace',
});

// quarter-turn fasteners holding the unit in the pedestal; the slot angles are just how they happened to stop
const fastener = (cls, angle) => {
    const f = el('div', `dzus ${cls}`);
    f.style.setProperty('--a', `${angle}deg`);
    f.setAttribute('aria-hidden', 'true');
    return f;
};

const lsks = col => {
    const box = el('div', `lsks ${col === 'L' ? 'left' : 'right'}`);
    for (let n = 1; n <= 6; n++) {
        const b = keyButton(`LSK_${n}${col}`, `${n}${col}`, 'lsk');
        b.textContent = '';
        b.style.gridRow = String(1 + 2 * n);
        box.append(b);
    }
    return box;
};

// one tall annunciator window per side (DSPY over FAIL, MSG over OFST), on a small plate screwed to the face
const lamps = names => {
    const box = el('div', `lamps ${names[0] === 'DSPY' ? 'left' : 'right'}`);
    const plate = el('div', 'plate'), win = el('div', 'window');
    for (const n of names) {
        const lamp = el('div', `lamp ${n.toLowerCase()}`, n);
        lamp.dataset.lamp = n.toLowerCase();
        win.append(lamp);
    }
    plate.append(el('i', 'screw top'), win, el('i', 'screw bottom'));
    box.append(plate, fastener('mid', names[0] === 'DSPY' ? 74 : -28));
    return box;
};

// The function keys and the MENU / arrow / PAGE keys share one engraved L-shaped block, notched at the top
// right for the BRT knob. Drawn in --u units (the SVG's user units), from the key grid's sizes in mcdu.css.
function blockFrame() {
    const fw = 70 / 6, fg = 1.6, kh = 7.2, rg = 1.8, m = 0.95, r = 1.3;
    const colRight = c => c * (fw + fg) + fw;           // right edge of function key column c, from 0
    const navRight = 2 * fw + fg;                       // right edge of the MENU / arrow block
    const funcBottom = 2 * kh + rg, navBottom = funcBottom + rg + 2 * kh + rg;
    const pts = [
        [-m, -m], [colRight(4) + m, -m], [colRight(4) + m, kh + rg / 2], [colRight(5) + m, kh + rg / 2],
        [colRight(5) + m, funcBottom + m], [navRight + m, funcBottom + m], [navRight + m, navBottom + m], [-m, navBottom + m],
    ];
    const toward = (a, b, dist) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.min(dist, Math.hypot(dx, dy) / 2) / Math.hypot(dx, dy);
        return [a[0] + dx * k, a[1] + dy * k];
    };
    const f = n => n.toFixed(2);
    const d = pts.map((p, i) => {
        const a = toward(p, pts[(i + pts.length - 1) % pts.length], r), b = toward(p, pts[(i + 1) % pts.length], r);
        return `${i ? 'L' : 'M'}${f(a[0])},${f(a[1])} Q${f(p[0])},${f(p[1])} ${f(b[0])},${f(b[1])}`;
    }).join(' ') + ' Z';
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'block-frame');
    svg.setAttribute('viewBox', '-2 -2 82 74.2');
    svg.setAttribute('aria-hidden', 'true');
    for (const cls of ['lip', 'edge']) {
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('class', cls);
        path.setAttribute('d', d);
        svg.append(path);
    }
    return svg;
}

const keys = el('div', 'keys');
const func = el('div', 'func');
for (const row of FUNC) for (const k of row) {
    if (k === 'BRT') {
        const cell = el('div', 'knob-cell');
        const knob = el('button', 'knob');
        knob.type = 'button';
        knob.title = 'Screen brightness (this page only)';
        knob.setAttribute('aria-label', knob.title);
        cell.append(knob);
        func.append(cell);
    } else func.append(keyButton(k[0], k[1]));
}
const lower = el('div', 'lower');
const leftpad = el('div', 'leftpad');
for (const [k, label, cls] of LEFT_PAD) leftpad.append(keyButton(k, label, cls));
const alpha = el('div', 'alpha');
for (const [k, label, cls] of ALPHA) alpha.append(keyButton(k, label, cls));
lower.append(leftpad, alpha);
keys.append(blockFrame(), func, lower);

mcdu.append(lsks('L'), screen, lsks('R'), lamps(['DSPY', 'FAIL']), keys, lamps(['MSG', 'OFST']),
    fastener('tl', 35), fastener('tr', -62), fastener('bl', 8), fastener('br', 51));

// ---------- state ----------
const params = new URLSearchParams(location.search);
let side = (params.get('side') || store.get('side')).toUpperCase();
if (!SIDE_NAMES[side]) side = 'L';
const screens = {};
let simStatus = null, streamUp = false;

// ---------- screen ----------
function render() {
    const scr = screens[side];
    const have = !!scr && simStatus?.mcdu;
    for (const l of document.querySelectorAll('.lamp')) l.classList.toggle('on', !!(have && scr.flags[l.dataset.lamp]));
    if (have) {
        crt.draw(scr.rows, scr.large);
        canvas.setAttribute('aria-label', `${SIDE_NAMES[side]} MCDU: ${scr.rows.map(r => r.trim()).filter(Boolean).join(' / ')}`);
        return;
    }
    // no screen to show: say why, on the screen itself, dimmed
    const why = !bridge ? 'CONNECTING'
        : blocked ? 'BROWSER BLOCKS BRIDGE'
        : !streamUp ? 'NO CONNECTION TO BRIDGE'
        : !simStatus || simStatus.sim !== 'connected' ? 'WAITING FOR SIM'
        : 'WAITING FOR MD-11';
    const centre = t => t.padStart(Math.floor((COLS + t.length) / 2)).padEnd(COLS);
    const lines = Array(ROWS).fill(' '.repeat(COLS)), large = Array(ROWS).fill('0'.repeat(COLS));
    lines[6] = centre(why); large[6] = '1'.repeat(COLS);
    lines[8] = centre(`${SIDE_NAMES[side]} MCDU`);
    if (blocked) { lines[10] = centre('TAP THE STATUS ABOVE'); lines[11] = centre('TO OPEN THE BRIDGE PAGE'); }
    crt.draw(lines, large, { dim: true });
    canvas.setAttribute('aria-label', `${SIDE_NAMES[side]} MCDU: ${why.toLowerCase()}`);
}
new ResizeObserver(() => render()).observe(canvas);

function setSide(s) {
    side = s;
    store.set('side', s);
    for (const b of document.querySelectorAll('#sides button')) b.setAttribute('aria-pressed', String(b.dataset.side === s));
    document.title = `MD-11 MCDU · ${SIDE_NAMES[s]}`;
    queue.length = 0;
    render();
}

// ---------- status ----------
function showStatus() {
    const st = $('#status'), text = $('#status-text');
    st.className = '';
    if (!bridge) { text.textContent = 'Connecting…'; }
    else if (blocked) { st.classList.add('bad'); text.textContent = `This browser blocks this page from the bridge at ${bridgeLabel()} (tap for the fix)`; }
    else if (!streamUp) { st.classList.add('bad'); text.textContent = `Bridge ${bridgeLabel()} not reachable, retrying… (tap to change)`; }
    else if (!simStatus || simStatus.sim !== 'connected') { st.classList.add('warn'); text.textContent = 'Sim not running, waiting…'; }
    else if (!simStatus.mcdu) { st.classList.add('warn'); text.textContent = 'Sim connected · waiting for the MD-11'; }
    else { st.classList.add('ok'); text.textContent = 'Connected'; }
    st.title = `Bridge: ${bridge ? bridgeLabel() : '…'}${simStatus?.simName ? ` · SimConnect: ${simStatus.simName}` : ''}`;
    showConnectState();
}

let toastTimer;
function toast(msg, ms = 3500) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

// ---------- bridge ----------
// The bridge (md11-web-mcdu, on the sim PC) talks to MSFS. Served by a bridge, the page uses that one. Hosted
// elsewhere (GitHub Pages), it uses the address given in ?bridge= or in the connect panel, kept in localStorage.
let bridge = null;                 // { base: '' (this page's own bridge) or 'http://host:port/', own: bool }
let blocked = false;               // the browser won't let this page reach that bridge (see browserBlocks)
const bridgeLabel = () => bridge.own ? location.host : label(bridge.base);
const api = p => `${bridge.base}api/${p}`;
const requestInit = init => bridgeInit(bridge.base, init);

async function findBridge() {
    const asked = bridgeURL(params.get('bridge'));
    if (asked) { store.set('bridge', asked); return { base: asked, own: false }; }
    if (await servedByBridge()) return { base: '', own: true };
    return { base: store.get('bridge') || DEFAULT_BRIDGE, own: false };
}

// The event stream, read with fetch (unlike EventSource, fetch can say where the request goes; see requestInit).
let streamAbort = null, retryTimer = null, lastError = '';
function openStream() {
    streamAbort?.abort();
    clearTimeout(retryTimer);
    const ctl = new AbortController();
    streamAbort = ctl;
    const lost = e => {
        if (ctl.signal.aborted) return;
        lastError = e?.message || String(e);
        if (streamUp) { streamUp = false; showStatus(); render(); }
        retryTimer = setTimeout(openStream, 2000);
    };
    (async () => {
        const r = await fetch(api('events'), requestInit({ cache: 'no-store', signal: ctl.signal, headers: { Accept: 'text/event-stream' } }));
        if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
        streamUp = true;
        lastError = '';
        showStatus(); render();
        const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = '';
        for (;;) {
            const { value, done } = await reader.read();
            if (done) throw new Error('the bridge closed the connection');
            buf += value.replace(/\r\n?/g, '\n');
            for (let i; (i = buf.indexOf('\n\n')) >= 0;) {
                const block = buf.slice(0, i);
                buf = buf.slice(i + 2);
                let event = 'message';
                const data = [];
                for (const line of block.split('\n')) {
                    if (line.startsWith('event:')) event = line.slice(6).trim();
                    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
                }
                if (data.length) onEvent(event, data.join('\n'));
            }
        }
    })().catch(lost);
}

function onEvent(event, data) {
    if (event === 'status') {
        simStatus = JSON.parse(data);
        if (!simStatus.mcdu) for (const k of Object.keys(screens)) delete screens[k];
        showStatus(); render();
    } else if (event === 'screen') {
        const s = JSON.parse(data);
        screens[s.side] = s;
        if (s.side === side) render();
    }
}

function useBridge(b) {
    bridge = b;
    streamUp = false;
    simStatus = null;
    for (const k of Object.keys(screens)) delete screens[k];
    queue.length = 0;
    blocked = !b.own && browserBlocks(b.base);
    showStatus(); render();
    if (!blocked) openStream();
    else { streamAbort?.abort(); clearTimeout(retryTimer); }   // it would only fail, every 2 seconds
}

// ---------- connect panel ----------
const connect = $('#connect'), statusButton = $('#status'), bridgeInput = $('#bridge-input');
function showConnect(open) {
    connect.hidden = !open;
    statusButton.setAttribute('aria-expanded', String(open));
    if (open) {
        if (!help.hidden) { help.hidden = true; helpButton.setAttribute('aria-expanded', 'false'); }
        bridgeInput.value = bridge && !bridge.own ? bridgeLabel() : '';
        showConnectState();
    }
}
function showConnectState() {
    if (connect.hidden || !bridge) return;
    $('#connect-hosted').hidden = bridge.own;
    const st = $('#connect-state');
    st.className = streamUp ? 'ok' : 'bad';
    const direct = $('#connect-blocked');
    direct.hidden = !blocked;
    if (blocked) {
        st.textContent = `This browser doesn't let a secure (https) page like this one reach the bridge at ${bridgeLabel()}, `
            + 'which uses plain http. Chrome and Edge allow it; Firefox and Safari don\'t. Open the MCDU from the bridge '
            + 'itself instead: it\'s the same MCDU (its settings are kept separately).';
        $('#open-direct').href = `${bridge.base}?side=${side}`;
        $('#open-direct').textContent = `Open the MCDU at ${bridgeLabel()}`;
        $('#connect-tip').hidden = true;
        return;
    }
    st.textContent = bridge.own
        ? `This page comes from the bridge at ${location.host}${streamUp ? ': connected.' : ', which isn\'t answering.'}`
        : streamUp ? `Connected to the bridge at ${bridgeLabel()}.`
        : `Can't reach a bridge at ${bridgeLabel()}${lastError ? ` (${lastError})` : ''}. Is it running on the sim PC?`;
    const tip = $('#connect-tip');
    tip.hidden = bridge.own || streamUp;
    $('#direct-link').href = bridge.own ? '#' : bridge.base;
}
statusButton.addEventListener('click', () => { showConnect(connect.hidden); statusButton.blur(); });
$('#connect-form').addEventListener('submit', e => {
    e.preventDefault();
    const base = bridgeURL(bridgeInput.value);
    if (!base) { bridgeInput.focus(); bridgeInput.select(); return; }
    store.set('bridge', base);
    useBridge({ base, own: false });
    bridgeInput.blur();
    showConnectState();
});

// Keys go out in order: one request at a time, carrying every key pressed meanwhile.
const queue = [];
let sending = false;
async function pump() {
    if (sending || !queue.length) return;
    sending = true;
    const s = queue[0].side, batch = [];
    while (queue.length && queue[0].side === s && batch.length < 32) batch.push(queue.shift().key);
    try {
        const r = await fetch(api('press'), requestInit({
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ side: s, keys: batch }),
        }));
        if (!r.ok) {
            const j = await r.json().catch(() => ({}));
            toast(`Key not sent: ${j.error || 'HTTP ' + r.status}`);
            queue.length = 0;
        }
    } catch {
        toast('Key not sent: the bridge is not reachable');
        queue.length = 0;
    }
    sending = false;
    pump();
}

function press(key) {
    if (blocked) { toast('Key not sent: this browser blocks this page from the bridge'); showConnect(true); return; }
    queue.push({ side, key });
    pump();
}

function flash(key) {
    const b = keyEls.get(key);
    if (!b) return;
    b.classList.add('down');
    setTimeout(() => b.classList.remove('down'), 110);
}

// Pointer: the key goes out on touch/press, not on release, like the real thing.
mcdu.addEventListener('pointerdown', e => {
    const b = e.target.closest('.key');
    if (!b) return;
    e.preventDefault();
    b.classList.add('down');
    press(b.dataset.key);
});
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    mcdu.addEventListener(type, e => e.target.closest?.('.key')?.classList.remove('down'), true);
}
// keyboard activation of a focused button (Tab + Enter/Space) still works through click; pointer clicks are already sent
mcdu.addEventListener('click', e => {
    const b = e.target.closest('.key');
    if (b && e.detail === 0) { press(b.dataset.key); flash(b.dataset.key); }
});
mcdu.addEventListener('contextmenu', e => e.preventDefault());

// ---------- keyboard ----------
const KEYMAP = { '/': 'SLASH', '.': 'DOT', '-': 'MINUS', '+': 'PLUS', ' ': 'SP', Backspace: 'CLR', Delete: 'CLR',
    ArrowUp: 'UP', ArrowDown: 'DOWN', PageDown: 'NEXTPAGE', PageUp: 'UP', Home: 'MENU' };
document.addEventListener('keydown', e => {
    if (e.target.closest?.('select, input, textarea')) return;
    let key = null;
    const f = /^F(\d{1,2})$/.exec(e.key);
    if (f && +f[1] >= 1 && +f[1] <= 12) key = +f[1] <= 6 ? `LSK_${f[1]}L` : `LSK_${f[1] - 6}R`;
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (/^[a-z0-9]$/i.test(e.key)) key = e.key.toUpperCase();
    else key = KEYMAP[e.key] || null;
    if (!key) return;
    e.preventDefault();
    if (e.target.closest?.('.key') && (e.key === ' ' || e.key === 'Enter')) return;
    press(key);
    flash(key);
});

// ---------- brightness (this page only) ----------
let brt = Number(store.get('brt')) || 1;
const applyBrt = () => document.documentElement.style.setProperty('--brt', String(brt));
applyBrt();
const knob = $('.knob');
knob.addEventListener('click', () => {
    brt = brt <= 0.4 ? 1 : Math.round((brt - 0.2) * 10) / 10;
    store.set('brt', String(brt)); applyBrt();
});
knob.addEventListener('wheel', e => {
    e.preventDefault();
    brt = Math.min(1, Math.max(0.3, brt + (e.deltaY < 0 ? 0.05 : -0.05)));
    store.set('brt', String(brt)); applyBrt();
}, { passive: false });

// ---------- layout and size ----------
const layoutSelect = $('#layout');
layoutSelect.value = store.get('layout');
const stage = $('#stage');
const LAYOUT_CLASS = { tall: '', wide: 'wide', screen: 'screen-only' };
const designSize = {};
function setUnit(u) {
    const root = document.documentElement.style;
    root.setProperty('--u', `${u}px`);
    root.setProperty('--cell', `${Math.floor(u * 3.06)}px`);
    root.setProperty('--row', `${Math.round(u * 3.9)}px`);
}

function measure(layout) {
    if (designSize[layout]) return designSize[layout];
    mcdu.className = `mcdu ${LAYOUT_CLASS[layout]}`.trim();
    setUnit(10);
    const r = mcdu.getBoundingClientRect();
    return (designSize[layout] = { w: r.width / 10, h: r.height / 10 });
}

function fit() {
    const availW = stage.clientWidth - 8, availH = stage.clientHeight - 8;
    const scale = l => { const d = measure(l); return Math.min(availW / d.w, availH / d.h); };
    let layout = layoutSelect.value;
    if (layout === 'auto') layout = scale('wide') > scale('tall') * 1.15 ? 'wide' : 'tall';
    const u = Math.max(1, Math.floor(scale(layout) * 100) / 100);
    mcdu.className = `mcdu ${LAYOUT_CLASS[layout]}`.trim();
    setUnit(u);
}
layoutSelect.addEventListener('change', () => { store.set('layout', layoutSelect.value); fit(); layoutSelect.blur(); });
new ResizeObserver(fit).observe(stage);

// ---------- top bar ----------
for (const b of document.querySelectorAll('#sides button')) b.addEventListener('click', () => { setSide(b.dataset.side); b.blur(); });
const help = $('#help'), helpButton = $('#help-button');
helpButton.addEventListener('click', () => {
    if (!connect.hidden) showConnect(false);
    help.hidden = !help.hidden;
    helpButton.setAttribute('aria-expanded', String(!help.hidden));
});
document.addEventListener('pointerdown', e => {
    if (!help.hidden && !e.target.closest('#help, #help-button')) { help.hidden = true; helpButton.setAttribute('aria-expanded', 'false'); }
    if (!connect.hidden && !e.target.closest('#connect, #status')) showConnect(false);
});
// ---------- full screen ----------
// The Fullscreen API, or Safari's older prefixed one (iPad). Safari on iPhone has neither for pages: there the button
// explains Add to Home Screen, which opens the MCDU without the browser's bars.
const fsButton = $('#fullscreen'), bar = $('#bar'), barTab = $('#bar-tab');
const fsElement = () => document.fullscreenElement ?? document.webkitFullscreenElement ?? null;
const fsAvailable = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
function toggleFullscreen() {
    const root = document.documentElement;
    if (fsElement()) (document.exitFullscreen ?? document.webkitExitFullscreen).call(document)?.catch?.(() => {});
    else if (root.requestFullscreen) root.requestFullscreen({ navigationUI: 'hide' }).catch(() => toast('The browser refused full screen.'));
    else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
    else toast('This browser can\'t show pages full screen. In Safari, tap Share → Add to Home Screen, then open the MCDU '
        + 'from its icon: it opens without the browser\'s bars.', 9000);
}
fsButton.hidden = installed && !fsAvailable;     // opened from the home screen on iPhone: already as full as it gets
fsButton.addEventListener('click', () => { toggleFullscreen(); fsButton.blur(); });

// In full screen the bar hides; the tab at the top edge shows it for a while.
let barTimer;
function showBar(open) {
    document.body.classList.toggle('bar-open', open);
    barTab.setAttribute('aria-expanded', String(open));
    clearTimeout(barTimer);
    if (open) barTimer = setTimeout(hideBarIfIdle, 4000);
}
// it stays while a panel is open, the layout list is open, or a mouse is over it (not :hover: that sticks after a tap)
let barMouse = false;
bar.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') barMouse = true; });
bar.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') barMouse = false; });
function hideBarIfIdle() {
    if (!help.hidden || !connect.hidden || document.activeElement === layoutSelect || barMouse) {
        barTimer = setTimeout(hideBarIfIdle, 2000);
    } else showBar(false);
}
function onFullscreen() {
    const full = !!fsElement() || installed;
    document.body.classList.toggle('full', full);
    fsButton.title = fsElement() ? 'Leave full screen' : 'Full screen';
    fsButton.setAttribute('aria-label', fsButton.title);
    fsButton.setAttribute('aria-pressed', String(!!fsElement()));
    showBar(false);
}
document.addEventListener('fullscreenchange', onFullscreen);
document.addEventListener('webkitfullscreenchange', onFullscreen);
barTab.addEventListener('click', () => showBar(true));
bar.addEventListener('pointerdown', () => { if (document.body.classList.contains('bar-open')) showBar(true); });
document.addEventListener('pointerdown', e => {
    if (document.body.classList.contains('bar-open') && !e.target.closest('#bar, #bar-tab, #help, #connect')) showBar(false);
});
onFullscreen();

// ---------- the 3D panel ----------
// panel3d.js and three.js load only when the 3D panel is on; until then, and without WebGL, the flat panel shows.
let panel3d = null, panelLoad = null;
function setPanel(mode) {
    if (mode !== '3d') { panel3d?.stop(); panel3d = null; return; }
    if (panel3d || panelLoad) return;
    panelLoad = import('./panel3d.js')
        .then(m => { if (store.get('panel') === '3d' && !panel3d) panel3d = m.createPanel3d(mcdu); })
        .catch(e => console.warn('3D panel:', e))
        .finally(() => { panelLoad = null; });
}

// Settings changed on the settings page (settings.html): in another tab, or in this one before coming back to a
// page the browser kept in its back/forward cache. Apply what changed.
function applySettings() {
    if (crt.font !== store.get('font')) { crt.setFont(store.get('font')); render(); }
    crt.setTube(store.get('tube') === 'on');
    if (layoutSelect.value !== store.get('layout')) { layoutSelect.value = store.get('layout'); fit(); }
    setPanel(store.get('panel'));
    const b = Number(store.get('brt')) || 1;
    if (b !== brt) { brt = b; applyBrt(); }
    const base = store.get('bridge') || DEFAULT_BRIDGE;
    if (bridge && !bridge.own && base !== bridge.base) useBridge({ base, own: false });
}
addEventListener('storage', e => { if (e.key === null || e.key.startsWith(PREFIX)) applySettings(); });
addEventListener('pageshow', e => { if (e.persisted) applySettings(); });

setSide(side);
showStatus();
fit();
setPanel(store.get('panel'));
findBridge().then(b => {
    useBridge(b);
    // a hosted page that can't reach its bridge after a moment: show how to connect
    if (!b.own) setTimeout(() => { if (!streamUp && connect.hidden) showConnect(true); }, 2500);
});
