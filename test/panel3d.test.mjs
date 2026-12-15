import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { threeImports } from '../scripts/vendor-three.mjs';

const web = name => readFileSync(new URL(`../web/${name}`, import.meta.url), 'utf8');

test('web/three.min.js has everything panel3d.js imports from it (else run npm run vendor)', () => {
    const names = threeImports(web('panel3d.js'));
    assert.ok(names.length > 10);
    const exported = /export\s*\{([^}]*)\}\s*;?\s*$/.exec(web('three.min.js').trim());
    assert.ok(exported, 'three.min.js ends with its exports');
    const have = new Set(exported[1].split(',').map(s => s.trim().split(/\s+as\s+/).pop()));
    for (const n of names) assert.ok(have.has(n), `three.min.js lacks ${n}`);
});

test('three.min.js carries three.js\'s license', () => {
    const head = web('three.min.js').slice(0, 1500);
    assert.match(head, /The MIT License/);
    assert.match(head, /three\.js authors/);
});
