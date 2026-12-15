import test from 'node:test';
import assert from 'node:assert/strict';
import { FONTS, fontChars, vectorPaths } from '../web/crt.js';

test('both screen fonts have the same characters', () => {
    assert.deepEqual(FONTS, ['raster', 'vector']);
    assert.deepEqual([...fontChars.vector].sort(), [...fontChars.raster].sort());
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/.-+()<>[]:°±←→↑↓☐') assert.ok(fontChars.vector.includes(ch), ch);
});

test('every vector glyph is well-formed path data on its grid', () => {
    const ARGS = { M: 2, L: 2, H: 1, V: 1, Q: 4, A: 7, Z: 0 };
    for (const [ch, d] of Object.entries(vectorPaths)) {
        const parts = d.trim().match(/[A-Za-z][^A-Za-z]*/g);
        assert.ok(parts?.length && /^M/.test(parts[0]), `${ch}: starts with M`);
        for (const part of parts) {
            const cmd = part[0], nums = part.slice(1).trim().split(/[\s,]+/).filter(Boolean);
            assert.ok(cmd in ARGS, `${ch}: command ${cmd}`);
            assert.equal(nums.length, ARGS[cmd], `${ch}: ${part}`);
            for (const n of nums) assert.ok(Number.isFinite(Number(n)), `${ch}: ${n}`);
            // stays near its 8 × 12 box (descenders and underscores dip a little below)
            if (cmd !== 'A') for (const [i, n] of nums.entries()) {
                const v = Number(n), x = cmd === 'H' || (cmd !== 'V' && i % 2 === 0);
                assert.ok(x ? v >= -0.5 && v <= 8.5 : v >= -0.5 && v <= 13.5, `${ch}: ${part}`);
            }
        }
    }
});
