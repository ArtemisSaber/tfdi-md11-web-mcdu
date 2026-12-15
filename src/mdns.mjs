// A minimal mDNS responder (RFC 6762): answers "what is the address of md11-mcdu.local?" on the local network, so
// a tablet can open http://md11-mcdu.local:8311/ instead of an IP address. It answers each asker with this PC's
// address on the asker's own network (a PC can be on more than one). Only A records; nothing is announced unasked.
import dgram from 'node:dgram';
import os from 'node:os';

const GROUP = '224.0.0.251', PORT = 5353;
const TYPE_A = 1, TYPE_ANY = 255, CLASS_IN = 1;

// ---------- the DNS wire format, as much as this needs ----------

// Read a name at offset; follows compression pointers. Returns { name, end } (end: just after the name where it
// started), or null if the packet is malformed.
function readName(buf, offset) {
    const labels = [];
    let pos = offset, end = -1, jumps = 0;
    for (;;) {
        if (pos >= buf.length) return null;
        const len = buf[pos];
        if (len === 0) { pos += 1; break; }
        if ((len & 0xc0) === 0xc0) {                            // pointer to an earlier name
            if (pos + 1 >= buf.length || ++jumps > 16) return null;
            if (end < 0) end = pos + 2;
            pos = ((len & 0x3f) << 8) | buf[pos + 1];
            continue;
        }
        if (len > 63 || pos + 1 + len > buf.length) return null;
        labels.push(buf.toString('latin1', pos + 1, pos + 1 + len));
        pos += 1 + len;
    }
    return { name: labels.join('.'), end: end < 0 ? pos : end };
}

// A query packet's id and questions, or null if it isn't a well-formed standard query.
export function parseQuery(buf) {
    if (buf.length < 12) return null;
    const id = buf.readUInt16BE(0), flags = buf.readUInt16BE(2), qdcount = buf.readUInt16BE(4);
    if (flags & 0x8000 || (flags >> 11) & 0xf) return null;     // a response, or not a standard query
    const questions = [];
    let pos = 12;
    for (let i = 0; i < qdcount; i++) {
        const n = readName(buf, pos);
        if (!n || n.end + 4 > buf.length) return null;
        const type = buf.readUInt16BE(n.end), cls = buf.readUInt16BE(n.end + 2);
        questions.push({ name: n.name, type, qclass: cls & 0x7fff, unicast: !!(cls & 0x8000) });
        pos = n.end + 4;
    }
    return { id, questions };
}

function encodeName(name) {
    const parts = name.split('.').filter(Boolean).map(l => {
        const b = Buffer.from(l, 'latin1');
        return Buffer.concat([Buffer.from([b.length]), b]);
    });
    return Buffer.concat([...parts, Buffer.from([0])]);
}

// The answer: name has address. legacy: the asker isn't an mDNS responder (it asked from a port other than 5353), so
// echo its id and question and use a short TTL, as RFC 6762 section 6.7 says.
export function buildAnswer({ id = 0, name, address, legacy = false }) {
    const qname = encodeName(name);
    const header = Buffer.alloc(12);
    header.writeUInt16BE(legacy ? id : 0, 0);
    header.writeUInt16BE(0x8400, 2);                            // response, authoritative
    header.writeUInt16BE(legacy ? 1 : 0, 4);                    // questions
    header.writeUInt16BE(1, 6);                                 // answers
    const question = legacy ? Buffer.concat([qname, Buffer.from([0, TYPE_A, 0, CLASS_IN])]) : Buffer.alloc(0);
    const rr = Buffer.alloc(10);
    rr.writeUInt16BE(TYPE_A, 0);
    rr.writeUInt16BE(legacy ? CLASS_IN : CLASS_IN | 0x8000, 2); // cache flush: this is the only address
    rr.writeUInt32BE(legacy ? 10 : 120, 4);                     // TTL, seconds
    rr.writeUInt16BE(4, 8);
    const ip = Buffer.from(address.split('.').map(Number));
    return Buffer.concat([header, question, qname, rr, ip]);
}

// ---------- which of this PC's addresses to give ----------
const toInt = ip => ip.split('.').reduce((n, b) => (n << 8 | Number(b)) >>> 0, 0);

// This PC's IPv4 address on the same network as remote, or null.
export function localAddressFor(remote, interfaces = os.networkInterfaces()) {
    for (const list of Object.values(interfaces)) {
        for (const a of list || []) {
            if (a.family !== 'IPv4' && a.family !== 4) continue;
            if (a.internal) continue;
            const mask = toInt(a.netmask);
            if (((toInt(a.address) ^ toInt(remote)) & mask) === 0) return a.address;
        }
    }
    return null;
}

const lanAddresses = () => Object.values(os.networkInterfaces()).flat()
    .filter(a => a && (a.family === 'IPv4' || a.family === 4) && !a.internal).map(a => a.address);

// "MD11-MCDU" -> "md11-mcdu"; null if it can't be a host name
export function mdnsName(text) {
    const n = String(text || '').trim().toLowerCase().replace(/\.local\.?$/, '');
    return /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(n) ? n : null;
}

// Start answering for `${name}.local`. Calls onError once if the mDNS port can't be used (the bridge works without).
export function startMdns({ name, log = () => {}, onError = () => {} }) {
    const host = `${name}.local`;
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const joined = new Set(), told = new Set();
    const join = () => {
        for (const addr of lanAddresses()) {
            if (joined.has(addr)) continue;
            try { socket.addMembership(GROUP, addr); joined.add(addr); } catch { /* not multicast-capable */ }
        }
    };
    let refresh;
    socket.on('error', e => { clearInterval(refresh); try { socket.close(); } catch { /* closed */ } onError(e); });
    socket.on('listening', () => {
        try { socket.setMulticastTTL(255); socket.setMulticastLoopback(true); } catch { /* defaults will do */ }
        join();
        refresh = setInterval(join, 30_000);                    // networks come and go (Wi-Fi, VPN)
        refresh.unref?.();
    });
    socket.on('message', (buf, rinfo) => {
        const q = parseQuery(buf);
        if (!q) return;
        const asked = q.questions.find(x => x.name.toLowerCase() === host && x.qclass === CLASS_IN
            && (x.type === TYPE_A || x.type === TYPE_ANY));
        if (!asked) return;
        const address = localAddressFor(rinfo.address);
        if (!address) return;                                   // not on one of our networks
        const legacy = rinfo.port !== PORT;
        const answer = buildAnswer({ id: q.id, name: host, address, legacy });
        if (legacy || asked.unicast) {
            socket.send(answer, rinfo.port, rinfo.address);
        }
        if (!legacy) {
            try { socket.setMulticastInterface(address); } catch { /* use the default interface */ }
            socket.send(answer, PORT, GROUP);
        }
        if (!told.has(rinfo.address)) { told.add(rinfo.address); log(`mDNS: ${rinfo.address} asked for ${host}: ${address}`); }
    });
    socket.bind(PORT);
    return { host, stop: () => { clearInterval(refresh); try { socket.close(); } catch { /* closed */ } } };
}
