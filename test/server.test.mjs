import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createMcduServer, hostAllowed } from '../src/server.mjs';
import { eventId } from '../src/mcdu-data.mjs';

class FakeLink extends EventEmitter {
    constructor() {
        super();
        this.status = { sim: 'connected', simName: 'test', mcdu: true };
        this.screens = { L: { flags: { dspy: false, fail: false, msg: false, ofst: false }, rows: Array(14).fill('x'.repeat(24)), large: Array(14).fill('0'.repeat(24)) } };
        this.pressed = [];
    }
    press(side, keys) { keys.forEach(k => eventId(side, k)); this.pressed.push([side, ...keys]); return Promise.resolve(); }
}

const HOSTED = 'https://pages.example';
async function withServer(fn, { allowOrigins = [] } = {}) {
    const link = new FakeLink();
    const server = createMcduServer({ link, webDir: fileURLToPath(new URL('../web/', import.meta.url)), allowOrigins });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}`;
    try { await fn({ link, base }); } finally { await new Promise(r => server.close(r)); }
}

const post = (base, body, headers = {}) => fetch(base + '/api/press', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('serves the page and its files', () => withServer(async ({ base }) => {
    for (const p of ['/', ...readdirSync(new URL('../web/', import.meta.url)).map(f => `/${f}`)]) {
        const r = await fetch(base + p);
        assert.equal(r.status, 200, p);
        await r.arrayBuffer();
    }
    assert.equal((await fetch(base + '/../package.json')).status, 404);
    assert.equal((await fetch(base + '/nope')).status, 404);
}));

test('event stream starts with the status and the screens, then follows the link', () => withServer(async ({ link, base }) => {
    const ac = new AbortController();
    const r = await fetch(base + '/api/events', { signal: ac.signal });
    assert.match(r.headers.get('content-type'), /text\/event-stream/);
    const reader = r.body.getReader(), dec = new TextDecoder();
    let text = '';
    const until = async re => { while (!re.test(text)) text += dec.decode((await reader.read()).value); };
    await until(/event: screen\ndata: .*"side":"L"/);
    assert.match(text, /event: status\ndata: \{"sim":"connected"/);
    link.emit('screen', 'R', { flags: {}, rows: ['HELLO'], large: ['1'] });
    await until(/"side":"R","flags":\{\},"rows":\["HELLO"\]/);
    ac.abort();
}));

test('presses keys', () => withServer(async ({ link, base }) => {
    const r = await post(base, { side: 'R', keys: ['LSK_1L', 'A', 'SLASH'] });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true });
    assert.deepEqual(link.pressed, [['R', 'LSK_1L', 'A', 'SLASH']]);
}));

test('refuses bad and cross-site requests', () => withServer(async ({ link, base }) => {
    assert.equal((await post(base, { side: 'X', keys: ['A'] })).status, 400);
    assert.equal((await post(base, { side: 'L', keys: [] })).status, 400);
    assert.equal((await post(base, { side: 'L', keys: ['NOPE'] })).status, 400);
    assert.equal((await post(base, '{bad')).status, 400);
    assert.equal((await post(base, { side: 'L', keys: ['A'] }, { 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await fetch(base + '/api/press')).status, 405);
    assert.deepEqual(link.pressed, []);
}));

test('by default a page hosted anywhere may use the bridge through CORS', () => withServer(async ({ link, base }) => {
    for (const origin of [HOSTED, 'https://someone.example', 'http://192.168.1.5:8080']) {
        const r = await fetch(base + '/api/press', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } });
        assert.equal(r.status, 204, origin);
        assert.equal(r.headers.get('access-control-allow-origin'), origin);
        assert.equal((await post(base, { side: 'C', keys: ['PROG'] }, { Origin: origin })).status, 200, origin);
    }
    assert.equal(link.pressed.length, 3);
}));

test('with --allow-origin, only those pages may use the bridge', () => withServer(async ({ link, base }) => {
    // preflight for a key press from the hosted page (Chrome adds the private-network header for local addresses)
    let r = await fetch(base + '/api/press', { method: 'OPTIONS', headers: {
        Origin: HOSTED, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type',
        'Access-Control-Request-Private-Network': 'true' } });
    assert.equal(r.status, 204);
    assert.equal(r.headers.get('access-control-allow-origin'), HOSTED);
    assert.match(r.headers.get('access-control-allow-headers'), /Content-Type/i);
    assert.equal(r.headers.get('access-control-allow-private-network'), 'true');
    r = await post(base, { side: 'L', keys: ['MENU'] }, { Origin: HOSTED });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'), HOSTED);
    assert.deepEqual(link.pressed, [['L', 'MENU']]);
    r = await fetch(base + '/api/state', { headers: { Origin: HOSTED } });
    assert.equal(r.headers.get('access-control-allow-origin'), HOSTED);
    await r.json();
    const ac = new AbortController();
    r = await fetch(base + '/api/events', { headers: { Origin: HOSTED }, signal: ac.signal });
    assert.equal(r.headers.get('access-control-allow-origin'), HOSTED);
    ac.abort();

    // anyone else: refused, preflight included
    for (const origin of ['https://evil.example', 'http://pages.example', 'https://pages.example.evil.example']) {
        r = await fetch(base + '/api/press', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } });
        assert.equal(r.status, 403, origin);
        assert.equal(r.headers.get('access-control-allow-origin'), null);
        assert.equal((await post(base, { side: 'L', keys: ['A'] }, { Origin: origin })).status, 403, origin);
        assert.equal((await fetch(base + '/api/state', { headers: { Origin: origin } })).status, 403, origin);
    }
    // the bridge's own page, by Origin
    assert.equal((await post(base, { side: 'L', keys: ['A'] }, { Origin: base })).status, 200);
    assert.deepEqual(link.pressed, [['L', 'MENU'], ['L', 'A']]);
}, { allowOrigins: [`${HOSTED}/web-mcdu/`] }));

test('host names', () => {
    assert.ok(hostAllowed('localhost:8311'));
    assert.ok(hostAllowed('192.168.1.20:8311'));
    assert.ok(hostAllowed('[::1]:8311'));
    assert.ok(!hostAllowed('evil.example:8311'));
    assert.ok(hostAllowed('mcdu.example', ['MCDU.example']));
    assert.ok(!hostAllowed(undefined));
});
