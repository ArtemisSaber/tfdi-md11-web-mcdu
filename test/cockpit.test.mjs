// Compares every key ID with the installed MD-11's cockpit files, when they're on this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { EVENT_IDS } from '../src/mcdu-data.mjs';
import { simDataDirs } from '../src/sim-address.mjs';

function flightdeckDirs() {
    const out = [];
    const tail = ['modelbehaviordefs', 'tfdi_design', 'md11', 'flightdeck'];
    for (const data of simDataDirs()) {
        for (const parent of [['Packages', 'Official2024', 'Steam'], ['Packages', 'Official2024', 'OneStore'], ['Packages', 'Community'], ['Packages', 'StreamedPackages']]) {
            let names = [];
            try { names = readdirSync(path.join(data, ...parent)); } catch { continue; }
            for (const n of names) if (/md11/i.test(n)) out.push(path.join(data, ...parent, n, ...tail));
        }
    }
    return out.filter(d => { try { return readdirSync(d).some(f => f.endsWith('.xml')); } catch { return false; } });
}

const dirs = flightdeckDirs();
test('key IDs match the cockpit buttons', { skip: dirs.length ? false : 'MD-11 package not found' }, () => {
    const xml = readdirSync(dirs[0]).filter(f => f.endsWith('.xml')).map(f => readFileSync(path.join(dirs[0], f), 'utf8')).join('\n');
    const found = { L: {}, C: {}, R: {} };
    for (const m of xml.matchAll(/<UseTemplate Name="TFDi_Design_MD11_Button_Template">([\s\S]*?)<\/UseTemplate>/g)) {
        const n = m[1].match(/<NODE_ID>MD11_([LCR])MCDU_(\w+?)_BT<\/NODE_ID>/);
        if (!n) continue;
        const down = Number(m[1].match(/<LEFT_BUTTON_DOWN>(\d+)</)[1]), up = Number(m[1].match(/<LEFT_BUTTON_UP>(\d+)</)[1]);
        assert.equal(up, down + 1, n[0]);
        found[n[1]][n[2]] = down;
    }
    for (const side of ['L', 'C', 'R']) assert.deepEqual({ ...EVENT_IDS[side] }, found[side], `${side} MCDU (${dirs[0]})`);
});
