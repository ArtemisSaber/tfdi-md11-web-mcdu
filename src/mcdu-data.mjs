// The TFDi MD-11 MCDU as seen over SimConnect.
//  - Screen: client data area "MD11MCDU" holds one 1012-byte block per MCDU, in the order L (captain),
//    C (centre), R (first officer): 4 bools (DSPY, FAIL, MSG, OFST lamps), then 14 x 24 cells of
//    { uint16 UTF-16 character, uint8 large font }, packed. There is no colour: the screen is all green.
//  - Keys: write the key's event ID to L:CEVENT, *_BUTTON_DOWN first, then *_BUTTON_UP = DOWN + 1. The IDs are
//    the ones the cockpit's own buttons write (modelbehaviordefs/tfdi_design/md11/flightdeck/*.xml).

export const ROWS = 14, COLS = 24, CELL_BYTES = 3, FLAG_BYTES = 4;
export const BLOCK_SIZE = FLAG_BYTES + ROWS * COLS * CELL_BYTES;   // 1012
export const SIDES = ['L', 'C', 'R'];

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const DIGITS = [...'123456789'];
const FUNCTION_KEYS = ['DIR_INTC', 'NAV_RAD', 'PERF', 'INIT', 'TOAPPR', 'FPLN', 'PROG', 'FIX', 'SEC_FPLN', 'REF',
    'ENG_OUT', 'MENU', 'UP', 'NEXTPAGE', 'DOWN'];
const lsk = (n, col) => `LSK_${n}${col}`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));

// Each list holds consecutive DOWN IDs (step 2) from its first ID.
const L_LAYOUT = [
    [81925, [...range(6, n => lsk(n, 'L')), ...range(6, n => lsk(n, 'R'))]],
    // 81949/81950 are the BRT knob (wheel down/up), not a key
    [81951, [...FUNCTION_KEYS, ...DIGITS, 'SLASH', '0', 'DOT', ...LETTERS, 'MINUS', 'PLUS', 'SP', 'CLR']],
];
const C_LAYOUT = [
    [69905, [...LETTERS, 'MINUS', 'PLUS', 'SP', 'CLR', ...DIGITS, 'DOT', '0', 'SLASH', ...FUNCTION_KEYS,
        ...range(6, n => [lsk(n, 'L'), lsk(n, 'R')]).flat()]],
];
const RIGHT_OFFSET = 142;   // the first officer's IDs are the captain's + 142

function table(layout, offset = 0) {
    const t = {};
    for (const [first, keys] of layout) keys.forEach((k, i) => { t[k] = first + 2 * i + offset; });
    return Object.freeze(t);
}

// side -> key name -> BUTTON_DOWN event ID
export const EVENT_IDS = Object.freeze({ L: table(L_LAYOUT), C: table(C_LAYOUT), R: table(L_LAYOUT, RIGHT_OFFSET) });
export const KEYS = Object.freeze(Object.keys(EVENT_IDS.L));

export function eventId(side, key) {
    const t = EVENT_IDS[side];
    if (!t) throw new Error(`unknown MCDU "${side}" (L, C or R)`);
    const id = t[key];
    if (id === undefined) throw new Error(`unknown MCDU key "${key}"`);
    return id;
}

// One MCDU block -> { flags: {dspy, fail, msg, ofst}, rows: [14 x 24-char strings], large: [14 x '0'/'1' strings] }
export function decodeBlock(buf) {
    if (buf.length < BLOCK_SIZE) throw new Error(`MCDU block is ${buf.length} bytes, expected ${BLOCK_SIZE}`);
    const flags = { dspy: !!buf[0], fail: !!buf[1], msg: !!buf[2], ofst: !!buf[3] };
    const rows = [], large = [];
    for (let r = 0; r < ROWS; r++) {
        let s = '', l = '';
        for (let c = 0; c < COLS; c++) {
            const o = FLAG_BYTES + (r * COLS + c) * CELL_BYTES;
            const code = buf.readUInt16LE(o);
            s += code < 32 ? ' ' : String.fromCharCode(code);
            l += buf[o + 2] ? '1' : '0';
        }
        rows.push(s); large.push(l);
    }
    return { flags, rows, large };
}
