// One SimConnect connection that mirrors the three MD-11 MCDU screens and presses their keys.
// Reconnects by itself: start it before the sim, keep it running across flights.
//   events: 'status' (status object), 'screen' (side, screen)
import { EventEmitter } from 'node:events';
import {
    open, Protocol, SimConnectConstants, SimConnectDataType, SimConnectPeriod,
    ClientDataPeriod, ClientDataRequestFlag, RawBuffer,
} from 'node-simconnect';
import { BLOCK_SIZE, SIDES, decodeBlock, eventId } from './mcdu-data.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const CD_ID = 0x4D443131, CD_DEF = 0x4D443150;
const REQ_WATCH = 0x4D10, REQ_POLL = 0x4D11, DEF_CEVENT = 0x4D20, REQ_CEVENT = 0x4D21;
const POLL_MS = 10000;        // read the screens once this often: tells whether an MD-11 is there at all
const GONE_MS = 25000;        // no screen data for this long: no MD-11 (another aircraft, main menu)
const MAX_QUEUE = 64;

export class McduLink extends EventEmitter {
    /** address: { host, port } or null (node-simconnect finds the local sim) */
    constructor({ address = null, appName = 'MD-11 web MCDU', retryMs = 5000, log = console.log } = {}) {
        super();
        this.address = address; this.appName = appName; this.retryMs = retryMs; this.log = log;
        this.status = { sim: 'connecting', simName: null, mcdu: false };
        this.screens = {}; this.raw = {}; this.dataAt = 0;
        this.handle = null; this.queue = []; this.pumping = false; this.ceventWaiters = [];
    }

    start() {
        if (!this.running) { this.running = true; this._run(); }
        return this;
    }

    stop() {
        this.running = false;
        try { this.handle?.close(); } catch { /* closed */ }
    }

    _setStatus(patch) {
        const next = { ...this.status, ...patch };
        if (JSON.stringify(next) === JSON.stringify(this.status)) return;
        this.status = next;
        this.emit('status', next);
    }

    async _run() {
        let lastError = '';
        while (this.running) {
            try {
                const { handle, recvOpen } = await this._open();
                lastError = '';
                await this._session(handle, recvOpen);
            } catch (e) {
                const msg = e.message || String(e);
                if (msg !== lastError) this.log(`SimConnect: ${msg}; trying again every ${this.retryMs / 1000} s`);
                lastError = msg;
            }
            this._setStatus({ sim: 'offline', simName: null, mcdu: false });
            if (this.running) await sleep(this.retryMs);
        }
    }

    async _open() {
        const where = this.address ? `${this.address.host}:${this.address.port}` : 'the local sim';
        let timedOut = false;
        const opening = open(this.appName, Protocol.SunRise, this.address ? { remote: this.address } : undefined);
        opening.then(c => { if (timedOut) try { c.handle.close(); } catch { /* closed */ } }, () => {});
        try {
            return await Promise.race([opening, sleep(8000).then(() => { timedOut = true; throw new Error('timed out'); })]);
        } catch (e) {
            // a refused localhost connection comes back as an AggregateError (IPv4 and IPv6 both failed)
            const why = e.errors?.[0]?.code || e.code || e.message || String(e);
            throw new Error(`can't reach ${where} (${why})`);
        }
    }

    // Runs until the connection ends.
    _session(handle, recvOpen) {
        return new Promise(resolve => {
            let ended = false;
            const end = why => {
                if (ended) return;
                ended = true;
                clearInterval(timer);
                this.handle = null; this.screens = {}; this.raw = {}; this.dataAt = 0;
                this._failQueue(new Error('lost the connection to the sim'));
                try { handle.close(); } catch { /* closed */ }
                this.log(`SimConnect: ${why}`);
                resolve();
            };
            handle.on('quit', () => end('the sim quit'));
            handle.on('close', () => end('connection closed'));
            handle.on('error', e => end(`connection error: ${e?.message || e}`));
            handle.on('exception', ex => {
                if (process.env.MCDU_DEBUG) this.log('SimConnect exception', ex.exceptionName ?? ex.exception);
            });
            handle.on('clientData', d => {
                if (d.requestID === REQ_WATCH || d.requestID === REQ_POLL) this._onScreens(d.data.readBytes(BLOCK_SIZE * SIDES.length));
            });
            handle.on('simObjectData', d => {
                if (d.requestID !== REQ_CEVENT) return;
                const v = d.data.readFloat64();
                this.ceventWaiters.splice(0).forEach(w => w(v));
            });

            handle.mapClientDataNameToID('MD11MCDU', CD_ID);
            handle.addToClientDataDefinition(CD_DEF, 0, BLOCK_SIZE * SIDES.length);
            handle.addToDataDefinition(DEF_CEVENT, 'L:CEVENT', 'number', SimConnectDataType.FLOAT64);
            // Every change, at most once per frame (ON_SET never delivers). Asked again whenever the MD-11
            // (re)appears, since a reloaded aircraft creates its data area anew.
            const watch = () => handle.requestClientData(CD_ID, REQ_WATCH, CD_DEF, ClientDataPeriod.VISUAL_FRAME,
                ClientDataRequestFlag.CLIENT_DATA_REQUEST_FLAG_CHANGED);
            const poll = () => handle.requestClientData(CD_ID, REQ_POLL, CD_DEF, ClientDataPeriod.ONCE, 0);
            this.handle = handle;
            this._watch = watch;
            this._setStatus({ sim: 'connected', simName: recvOpen?.applicationName || null, mcdu: false });
            this.log(`SimConnect: connected to ${recvOpen?.applicationName || 'the sim'}`);
            watch(); poll();
            const timer = setInterval(() => {
                if (this.status.mcdu && Date.now() - this.dataAt > GONE_MS) {
                    this.screens = {}; this.raw = {};
                    this._setStatus({ mcdu: false });
                    this.log('MCDU: no data from the MD-11 any more');
                }
                poll();
            }, POLL_MS);
        });
    }

    _onScreens(buf) {
        this.dataAt = Date.now();
        if (!this.status.mcdu) {
            this.log('MCDU: receiving the MD-11 screens');
            this._setStatus({ mcdu: true });
            this._watch?.();
        }
        SIDES.forEach((side, i) => {
            const block = buf.subarray(i * BLOCK_SIZE, (i + 1) * BLOCK_SIZE);
            if (this.raw[side]?.equals(block)) return;
            this.raw[side] = Buffer.from(block);
            this.screens[side] = decodeBlock(block);
            this.emit('screen', side, this.screens[side]);
        });
    }

    /** Press keys (TFDi names, e.g. LSK_1L, FPLN, A, SLASH) on one MCDU, in order. Resolves when they're sent. */
    press(side, keys) {
        const ids = keys.map(k => eventId(side, k));          // throws on a bad side or key
        if (!this.handle) return Promise.reject(new Error('not connected to the sim'));
        if (!this.status.mcdu) return Promise.reject(new Error('no MD-11 MCDU in the sim'));
        if (this.queue.length + ids.length > MAX_QUEUE) return Promise.reject(new Error('too many keys waiting'));
        return new Promise((resolve, reject) => {
            ids.forEach((id, i) => this.queue.push({ id, done: i === ids.length - 1 ? resolve : null, reject }));
            this._pump();
        });
    }

    async _pump() {
        if (this.pumping) return;
        this.pumping = true;
        while (this.queue.length && this.handle) {
            const job = this.queue.shift();
            try {
                await this._sendEvent(job.id);         // BUTTON_DOWN
                await this._sendEvent(job.id + 1);     // BUTTON_UP
                await sleep(40);
                job.done?.();
            } catch (e) {
                job.reject(e);
            }
        }
        this.pumping = false;
    }

    _failQueue(err) {
        const rejected = new Set();
        for (const job of this.queue.splice(0)) if (!rejected.has(job.reject)) { rejected.add(job.reject); job.reject(err); }
    }

    // Write an event ID to L:CEVENT, then wait until the aircraft has taken it (CEVENT no longer holds it),
    // at most 400 ms: the aircraft uses CEVENT itself, so the next write must not overwrite an unread one.
    async _sendEvent(id) {
        const h = this.handle;
        if (!h) throw new Error('lost the connection to the sim');
        const b = new RawBuffer(8);
        b.writeFloat64(id);
        h.setDataOnSimObject(DEF_CEVENT, SimConnectConstants.OBJECT_ID_USER, { buffer: b, arrayCount: 0, tagged: false });
        const t0 = Date.now();
        while (Date.now() - t0 < 400) {
            await sleep(30);
            const v = await this._readCevent(300);
            if (v === null || v !== id) return;
        }
    }

    _readCevent(timeoutMs) {
        if (!this.handle) return Promise.resolve(null);
        const p = new Promise(r => this.ceventWaiters.push(r));
        this.handle.requestDataOnSimObject(REQ_CEVENT, DEF_CEVENT, SimConnectConstants.OBJECT_ID_USER, SimConnectPeriod.ONCE, 0, 0, 0, 0);
        return Promise.race([p, sleep(timeoutMs).then(() => null)]);
    }
}
