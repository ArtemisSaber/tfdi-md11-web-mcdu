// The bridge's web server: the page, the MCDU screens as Server-Sent Events, key presses as JSON POSTs.
//   GET  /                 the web MCDU (files in web/, read on every request so edits show on reload)
//   GET  /api/events       event stream: "status" {sim, simName, mcdu}, "screen" {side, flags, rows, large}
//   GET  /api/state        the same as one JSON object
//   POST /api/press        {"side": "L"|"C"|"R", "keys": ["LSK_1L", "A", ...]}  ->  {"ok": true} | {"error": "..."}
// The API answers the page it serves itself and, through CORS, a copy of the page hosted anywhere (GitHub Pages, your
// own site). Given allowOrigins, only pages from those origins (and its own page) are answered.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { hostname } from 'node:os';
import path from 'node:path';
import { SIDES } from './mcdu-data.mjs';

const FILES = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/index.html': ['index.html', 'text/html; charset=utf-8'],
    '/mcdu.css': ['mcdu.css', 'text/css; charset=utf-8'],
    '/mcdu.js': ['mcdu.js', 'text/javascript; charset=utf-8'],
    '/crt.js': ['crt.js', 'text/javascript; charset=utf-8'],
    '/panel3d.js': ['panel3d.js', 'text/javascript; charset=utf-8'],
    '/three.min.js': ['three.min.js', 'text/javascript; charset=utf-8'],
    '/common.js': ['common.js', 'text/javascript; charset=utf-8'],
    '/settings.html': ['settings.html', 'text/html; charset=utf-8'],
    '/settings.js': ['settings.js', 'text/javascript; charset=utf-8'],
    '/page.css': ['page.css', 'text/css; charset=utf-8'],
    '/setup.html': ['setup.html', 'text/html; charset=utf-8'],
    '/icon.svg': ['icon.svg', 'image/svg+xml'],
    '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
};
const MAX_BODY = 4096, MAX_KEYS = 32;

// Only answer to names that can't be a stranger's domain: IP addresses, localhost, this machine's name. A web
// page elsewhere can point its own domain at this machine (DNS rebinding); its requests then carry that domain.
export function hostAllowed(hostHeader, extra = []) {
    if (!hostHeader) return false;
    let name;
    try { name = new URL(`http://${hostHeader}`).hostname.toLowerCase(); } catch { return false; }
    name = name.replace(/^\[|\]$/g, '');
    if (isIP(name)) return true;
    const me = hostname().toLowerCase();
    return ['localhost', me, `${me}.local`, `${me}.lan`, ...extra.map(s => s.toLowerCase())].includes(name)
        || name.endsWith('.localhost');
}

// "https://Example.org/path/" -> "https://example.org"; null if it isn't a URL
export function originOf(text) {
    try { const o = new URL(text).origin; return o === 'null' ? null : o; } catch { return null; }
}

export function createMcduServer({ link, webDir, readWebFile, allowHosts = [], allowOrigins = [], log = () => {} }) {
    readWebFile ??= name => readFile(path.join(webDir, name));
    const trustedOrigins = new Set(allowOrigins.map(originOf).filter(Boolean));
    const clients = new Set();
    const send = (res, event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    const onStatus = s => clients.forEach(c => send(c, 'status', s));
    const onScreen = (side, scr) => clients.forEach(c => send(c, 'screen', { side, ...scr }));
    link.on('status', onStatus);
    link.on('screen', onScreen);
    const keepAlive = setInterval(() => clients.forEach(c => c.write(': ping\n\n')), 15000);

    const json = (res, code, obj, headers = {}) => {
        res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
        res.end(JSON.stringify(obj));
    };

    async function handle(req, res) {
        if (!hostAllowed(req.headers.host, allowHosts)) return json(res, 403, { error: 'unknown host name; see --allow-host' });
        const url = new URL(req.url, 'http://localhost');

        // Who is asking: our own page (no Origin, or the same host) or a page elsewhere, trusted unless allowOrigins
        // names others.
        const origin = req.headers.origin && req.headers.origin !== 'null' ? req.headers.origin : null;
        const foreign = !!origin && originOf(origin)?.replace(/^https?:\/\//, '') !== req.headers.host;
        const trusted = !foreign || !trustedOrigins.size || trustedOrigins.has(originOf(origin));
        const cors = foreign && trusted ? { 'Access-Control-Allow-Origin': originOf(origin), Vary: 'Origin' } : {};
        if (url.pathname.startsWith('/api/') && !trusted) return json(res, 403, { error: 'cross-site request refused' });

        if (req.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {        // CORS preflight
            res.writeHead(204, {
                ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type',
                'Access-Control-Max-Age': '600',
                ...(req.headers['access-control-request-private-network'] ? { 'Access-Control-Allow-Private-Network': 'true' } : {}),
            });
            return res.end();
        }
        if (req.method === 'GET' && FILES[url.pathname]) {
            const [file, type] = FILES[url.pathname];
            const body = await readWebFile(file);
            res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
            return res.end(body);
        }
        if (req.method === 'GET' && url.pathname === '/api/events') {
            res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', ...cors });
            res.write('retry: 2000\n\n');
            send(res, 'status', link.status);
            for (const side of SIDES) if (link.screens[side]) send(res, 'screen', { side, ...link.screens[side] });
            clients.add(res);
            req.on('close', () => clients.delete(res));
            return;
        }
        if (req.method === 'GET' && url.pathname === '/api/state') {
            return json(res, 200, { status: link.status, screens: link.screens }, cors);
        }
        if (url.pathname === '/api/press') {
            if (req.method !== 'POST') return json(res, 405, { error: 'POST only' }, cors);
            // A JSON content type can't be sent cross-site without a CORS preflight, which only trusted pages pass.
            if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'send JSON' }, cors);
            let body = '';
            for await (const chunk of req) {
                body += chunk;
                if (body.length > MAX_BODY) return json(res, 413, { error: 'too large' }, cors);
            }
            let msg;
            try { msg = JSON.parse(body); } catch { return json(res, 400, { error: 'bad JSON' }, cors); }
            const { side, keys } = msg || {};
            if (!SIDES.includes(side) || !Array.isArray(keys) || !keys.length || keys.length > MAX_KEYS || !keys.every(k => typeof k === 'string'))
                return json(res, 400, { error: 'expected {"side": "L"|"C"|"R", "keys": [...]}' }, cors);
            let pressing;
            try { pressing = link.press(side, keys); } catch (e) { return json(res, 400, { error: e.message }, cors); }
            try { await pressing; } catch (e) { return json(res, 503, { error: e.message }, cors); }
            return json(res, 200, { ok: true }, cors);
        }
        json(res, 404, { error: 'not found' }, cors);
    }

    const server = http.createServer((req, res) => {
        handle(req, res).catch(e => {
            log(`HTTP ${req.method} ${req.url}: ${e.message}`);
            if (!res.headersSent) json(res, 500, { error: 'server error' }); else res.end();
        });
    });
    server.on('close', () => {
        clearInterval(keepAlive);
        link.off('status', onStatus);
        link.off('screen', onScreen);
    });
    // close() waits for open connections: end the event streams first
    const close = server.close.bind(server);
    server.close = cb => { clients.forEach(c => c.end()); clients.clear(); server.closeIdleConnections?.(); return close(cb); };
    return server;
}
