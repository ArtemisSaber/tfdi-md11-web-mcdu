import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAnswer, localAddressFor, mdnsName, parseQuery } from '../src/mdns.mjs';

const label = s => Buffer.concat([Buffer.from([s.length]), Buffer.from(s)]);
const name = n => Buffer.concat([...n.split('.').map(label), Buffer.from([0])]);
function query({ id = 0, questions }) {
    const h = Buffer.alloc(12);
    h.writeUInt16BE(id, 0);
    h.writeUInt16BE(questions.length, 4);
    return Buffer.concat([h, ...questions]);
}
const q = (n, type = 1, cls = 1) => Buffer.concat([typeof n === 'string' ? name(n) : n, Buffer.from([type >> 8, type & 255, cls >> 8, cls & 255])]);

test('reads the questions of an mDNS query, compressed names and the unicast bit included', () => {
    const first = q('md11-mcdu.local');                                   // at offset 12
    const second = q(Buffer.from([0xc0, 12]), 28, 0x8001);                 // the same name by pointer, AAAA, QU
    const p = parseQuery(query({ id: 7, questions: [first, second] }));
    assert.equal(p.id, 7);
    assert.deepEqual(p.questions, [
        { name: 'md11-mcdu.local', type: 1, qclass: 1, unicast: false },
        { name: 'md11-mcdu.local', type: 28, qclass: 1, unicast: true },
    ]);
});

test('ignores responses and malformed packets', () => {
    assert.equal(parseQuery(Buffer.alloc(5)), null);
    assert.equal(parseQuery(buildAnswer({ name: 'md11-mcdu.local', address: '192.168.1.20' })), null);   // a response
    const truncated = query({ questions: [q('md11-mcdu.local')] }).subarray(0, 20);
    assert.equal(parseQuery(truncated), null);
    const loop = query({ questions: [Buffer.from([0xc0, 12, 0, 1, 0, 1])] });  // a pointer to itself
    assert.equal(parseQuery(loop), null);
});

test('answers with an A record: multicast style, and legacy unicast style', () => {
    const m = buildAnswer({ id: 99, name: 'md11-mcdu.local', address: '192.168.6.199' });
    assert.equal(m.readUInt16BE(0), 0);                    // multicast answers carry id 0
    assert.equal(m.readUInt16BE(2), 0x8400);               // response, authoritative
    assert.deepEqual([m.readUInt16BE(4), m.readUInt16BE(6)], [0, 1]);
    const n = name('md11-mcdu.local');
    assert.deepEqual(m.subarray(12, 12 + n.length), n);
    const rr = 12 + n.length;
    assert.deepEqual([m.readUInt16BE(rr), m.readUInt16BE(rr + 2), m.readUInt32BE(rr + 4), m.readUInt16BE(rr + 8)], [1, 0x8001, 120, 4]);
    assert.deepEqual([...m.subarray(rr + 10)], [192, 168, 6, 199]);

    const l = buildAnswer({ id: 99, name: 'md11-mcdu.local', address: '10.0.0.5', legacy: true });
    assert.equal(l.readUInt16BE(0), 99);                   // echoes the asker's id
    assert.deepEqual([l.readUInt16BE(4), l.readUInt16BE(6)], [1, 1]);
    const lrr = 12 + n.length + 4 + n.length;
    assert.deepEqual([l.readUInt16BE(lrr + 2), l.readUInt32BE(lrr + 4)], [1, 10]);
    assert.deepEqual([...l.subarray(lrr + 10)], [10, 0, 0, 5]);
});

test('gives each asker this PC\'s address on its own network', () => {
    const ifs = {
        lo: [{ family: 'IPv4', address: '127.0.0.1', netmask: '255.0.0.0', internal: true }],
        eth0: [{ family: 'IPv4', address: '192.168.25.21', netmask: '255.255.255.0', internal: false },
            { family: 'IPv6', address: 'fe80::1', netmask: 'ffff:ffff:ffff:ffff::', internal: false }],
        wlan0: [{ family: 'IPv4', address: '192.168.6.199', netmask: '255.255.255.0', internal: false }],
    };
    assert.equal(localAddressFor('192.168.6.204', ifs), '192.168.6.199');
    assert.equal(localAddressFor('192.168.25.10', ifs), '192.168.25.21');
    assert.equal(localAddressFor('10.1.2.3', ifs), null);
    assert.equal(localAddressFor('127.0.0.1', ifs), null);
});

test('network names', () => {
    assert.equal(mdnsName('MD11-MCDU'), 'md11-mcdu');
    assert.equal(mdnsName('sim-pc.local'), 'sim-pc');
    for (const bad of ['', '-x', 'x-', 'a b', 'a.b', 'ä']) assert.equal(mdnsName(bad), null, bad);
});
