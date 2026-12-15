// Shared by the MCDU page (mcdu.js) and the settings page (settings.js): the saved settings and the bridge address.

// Settings live in this browser's localStorage, per site, as md11mcdu.<name>. A change made on the settings page
// reaches an MCDU page open in another tab through the storage event.
export const PREFIX = 'md11mcdu.';
export const DEFAULTS = { font: 'raster', tube: 'on', panel: '3d', layout: 'auto', brt: '1', side: 'L', bridge: '' };
// blank space around the text on the screen, in cells and rows, for the tube's curved edge (see crt.js)
export const SCREEN_MARGIN = { x: 0.5, y: 0.4 };
export const store = {
    get: (k, d = DEFAULTS[k]) => { try { return localStorage.getItem(PREFIX + k) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(PREFIX + k, v); } catch { /* private mode */ } },
    clear: () => { try { for (const k of Object.keys(DEFAULTS)) localStorage.removeItem(PREFIX + k); } catch { /* private mode */ } },
};

export const DEFAULT_PORT = 8311;
export const DEFAULT_BRIDGE = `http://localhost:${DEFAULT_PORT}/`;

// "192.168.1.20", "simpc:8311", "http://simpc:8311/" -> "http://simpc:8311/"; null if it isn't an address
export function bridgeURL(text) {
    let t = String(text || '').trim();
    if (!t) return null;
    if (!/^https?:\/\//i.test(t)) t = `http://${t}`;
    let u;
    try { u = new URL(t); } catch { return null; }
    if (!/^https?:\/\/(\[[^\]]+\]|[^/:]+):\d+/i.test(t)) u.port = String(DEFAULT_PORT);
    return `${u.origin}/`;
}
export const bridgeLabel = base => base.replace(/^http:\/\//, '').replace(/\/$/, '');

// fetch() options for the bridge at base ('' = the bridge this page came from). Chrome lets a secure page reach a
// plain-http bridge elsewhere on the local network once the user allows local network access; targetAddressSpace
// says that's where the request goes (other browsers ignore it).
export function bridgeInit(base, init = {}) {
    if (base && location.protocol === 'https:') {
        const u = new URL(base);
        if (u.protocol === 'http:' && !isLoopback(u.hostname)) init.targetAddressSpace = 'local';
    }
    return init;
}
const isLoopback = host => host === 'localhost' || host === '[::1]' || host.startsWith('127.');

// Will this browser refuse to let this page reach the bridge at base? Firefox and Safari block a secure (https) page
// from plain-http addresses on the local network ("mixed content"). Chromium browsers (they have
// navigator.userAgentData) allow it once the user allows local network access. localhost is fine everywhere.
export function browserBlocks(base) {
    if (!base || location.protocol !== 'https:') return false;
    const u = new URL(base);
    return u.protocol === 'http:' && !isLoopback(u.hostname) && !navigator.userAgentData;
}

// Did a bridge serve this page? (It answers api/state with JSON; GitHub Pages doesn't.)
export async function servedByBridge() {
    if (!location.protocol.startsWith('http')) return false;
    try {
        const r = await fetch('api/state', { cache: 'no-store' });
        return r.ok && (r.headers.get('content-type') || '').startsWith('application/json');
    } catch { return false; }
}
