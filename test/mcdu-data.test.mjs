import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCK_SIZE, COLS, EVENT_IDS, KEYS, decodeBlock, eventId } from '../src/mcdu-data.mjs';

test('block size', () => assert.equal(BLOCK_SIZE, 1012));

test('decodeBlock reads flags, characters and the large-font flag', () => {
    const buf = Buffer.alloc(BLOCK_SIZE);
    buf[0] = 1; buf[2] = 1;                                   // DSPY, MSG
    const put = (r, c, ch, large) => { const o = 4 + (r * COLS + c) * 3; buf.writeUInt16LE(ch.codePointAt(0), o); buf[o + 2] = large ? 1 : 0; };
    [...'ACT F-PLN'].forEach((ch, i) => put(0, 6 + i, ch, true));
    put(0, 22, '1', false); put(0, 23, '→', false);
    put(3, 6, '°', false); put(13, 0, '\u0007', true);       // control characters show as blanks
    const s = decodeBlock(buf);
    assert.deepEqual(s.flags, { dspy: true, fail: false, msg: true, ofst: false });
    assert.equal(s.rows.length, 14);
    assert.equal(s.rows[0], '      ACT F-PLN       1→');
    assert.equal(s.large[0], '000000111111111000000000');
    assert.equal(s.rows[3][6], '°');
    assert.equal(s.rows[13][0], ' ');
    assert.throws(() => decodeBlock(Buffer.alloc(100)));
});

// Values read from the MD-11's cockpit files (flightdeck/*.xml), and the left one documented by TFDi.
test('event IDs', () => {
    assert.equal(KEYS.length, 69);
    for (const side of ['L', 'C', 'R']) assert.equal(Object.keys(EVENT_IDS[side]).length, 69);
    const spot = {
        L: { LSK_1L: 81925, LSK_6R: 81947, DIR_INTC: 81951, NEXTPAGE: 81977, '1': 81981, SLASH: 81999, '0': 82001, DOT: 82003, A: 82005, CLR: 82063 },
        R: { LSK_1L: 82067, CLR: 82205 },
        C: { A: 69905, CLR: 69963, '1': 69965, DOT: 69983, SLASH: 69987, DIR_INTC: 69989, DOWN: 70017, LSK_1L: 70019, LSK_1R: 70021, LSK_6R: 70041 },
    };
    for (const [side, keys] of Object.entries(spot)) for (const [k, id] of Object.entries(keys)) assert.equal(eventId(side, k), id, `${side} ${k}`);
    for (const k of KEYS) assert.equal(EVENT_IDS.R[k] - EVENT_IDS.L[k], 142);
    assert.equal(new Set(Object.values(EVENT_IDS.C)).size, 69);
    assert.throws(() => eventId('X', 'A'));
    assert.throws(() => eventId('L', 'BRT'));
});
