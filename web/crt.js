// The MCDU screen, drawn like a CRT on dark glass, in one of two fonts of our own (chosen on the settings page):
//   raster  a dot-matrix font on a 7 × 9 grid (a 10th row is for descenders). Like an old CRT character generator,
//           every lit dot bleeds a little into the dot to its right, which makes the strokes bold. Dots are drawn
//           in whole device pixels so the raster stays crisp.
//   vector  a stroke font: SVG path data on an 8 × 12 grid (x 0..8 left to right, y 0..12 from the top of a
//           capital to the baseline), stroked with round caps and joins and a phosphor glow.
// Characters a font lacks fall back to the browser's monospace font.

// ---------- raster font ----------

const W = 7, H = 9;
const _ = '.......';
const blank = n => Array(n).fill(_).join(' ');
const BOX = '####### #.....# #.....# #.....# #.....# #.....# #.....# #.....# #######';
const TRIANGLE = `${_} ...#... ...#... ..#.#.. ..#.#.. .#...#. .#...#. #.....# #######`;

const RASTER = {
    A: '...#... ..#.#.. .#...#. .#...#. #.....# ####### #.....# #.....# #.....#',
    B: '######. #.....# #.....# #.....# ######. #.....# #.....# #.....# ######.',
    C: '.#####. #.....# #...... #...... #...... #...... #...... #.....# .#####.',
    D: '#####.. #....#. #.....# #.....# #.....# #.....# #.....# #....#. #####..',
    E: '####### #...... #...... #...... #####.. #...... #...... #...... #######',
    F: '####### #...... #...... #...... #####.. #...... #...... #...... #......',
    G: '.#####. #.....# #...... #...... #..#### #.....# #.....# #.....# .#####.',
    H: '#.....# #.....# #.....# #.....# ####### #.....# #.....# #.....# #.....#',
    I: '.#####. ...#... ...#... ...#... ...#... ...#... ...#... ...#... .#####.',
    J: '......# ......# ......# ......# ......# ......# #.....# #.....# .#####.',
    K: '#.....# #....#. #...#.. #..#... ###.... #..#... #...#.. #....#. #.....#',
    L: '#...... #...... #...... #...... #...... #...... #...... #...... #######',
    M: '#.....# ##...## #.#.#.# #..#..# #..#..# #.....# #.....# #.....# #.....#',
    N: '#.....# ##....# ##....# #.#...# #..#..# #...#.# #....## #....## #.....#',
    O: '.#####. #.....# #.....# #.....# #.....# #.....# #.....# #.....# .#####.',
    P: '######. #.....# #.....# #.....# ######. #...... #...... #...... #......',
    Q: '.#####. #.....# #.....# #.....# #.....# #.....# #...#.# #....#. .####.#',
    R: '######. #.....# #.....# #.....# ######. #..#... #...#.. #....#. #.....#',
    S: '.#####. #.....# #...... #...... .#####. ......# ......# #.....# .#####.',
    T: '####### ...#... ...#... ...#... ...#... ...#... ...#... ...#... ...#...',
    U: '#.....# #.....# #.....# #.....# #.....# #.....# #.....# #.....# .#####.',
    V: '#.....# #.....# #.....# .#...#. .#...#. .#...#. ..#.#.. ..#.#.. ...#...',
    W: '#.....# #.....# #.....# #.....# #..#..# #..#..# #.#.#.# ##...## #.....#',
    X: '#.....# #.....# .#...#. ..#.#.. ...#... ..#.#.. .#...#. #.....# #.....#',
    Y: '#.....# #.....# .#...#. ..#.#.. ...#... ...#... ...#... ...#... ...#...',
    Z: '####### ......# .....#. ....#.. ...#... ..#.... .#..... #...... #######',

    0: '..###.. .#...#. .#...#. .#..##. .#.#.#. .##..#. .#...#. .#...#. ..###..',
    1: '...#... ..##... .#.#... ...#... ...#... ...#... ...#... ...#... .#####.',
    2: '.#####. #.....# ......# ......# ....##. ..##... .#..... #...... #######',
    3: '.#####. #.....# ......# ......# ..####. ......# ......# #.....# .#####.',
    4: '....##. ...#.#. ..#..#. .#...#. #....#. ####### .....#. .....#. .....#.',
    5: '####### #...... #...... ######. ......# ......# ......# #.....# .#####.',
    6: '..####. .#..... #...... #...... ######. #.....# #.....# #.....# .#####.',
    7: '####### ......# .....#. ....#.. ...#... ...#... ..#.... ..#.... ..#....',
    8: '.#####. #.....# #.....# #.....# .#####. #.....# #.....# #.....# .#####.',
    9: '.#####. #.....# #.....# #.....# .###### ......# ......# .....#. .####..',

    '.': `${blank(7)} ...#... ...#...`,
    ',': `${blank(7)} ...#... ...#... ..#....`,
    ':': `${blank(2)} ...#... ...#... ${blank(3)} ...#... ...#...`,
    ';': `${blank(2)} ...#... ...#... ${blank(3)} ...#... ...#... ..#....`,
    '/': '......# ......# .....#. ....#.. ...#... ..#.... .#..... #...... #......',
    '\\': '#...... #...... .#..... ..#.... ...#... ....#.. .....#. ......# ......#',
    '|': Array(H).fill('...#...').join(' '),
    '-': `${blank(4)} .#####. ${blank(4)}`,
    '+': `${blank(2)} ...#... ...#... .#####. ...#... ...#... ${blank(2)}`,
    '=': `${blank(3)} .#####. ${_} .#####. ${blank(3)}`,
    '*': `${blank(2)} ...#... .#.#.#. ..###.. .#.#.#. ...#... ${blank(2)}`,
    '(': '....#.. ...#... ..#.... ..#.... ..#.... ..#.... ..#.... ...#... ....#..',
    ')': '..#.... ...#... ....#.. ....#.. ....#.. ....#.. ....#.. ...#... ..#....',
    '[': '..###.. ..#.... ..#.... ..#.... ..#.... ..#.... ..#.... ..#.... ..###..',
    ']': '..###.. ....#.. ....#.. ....#.. ....#.. ....#.. ....#.. ....#.. ..###..',
    '<': '.....#. ....#.. ...#... ..#.... .#..... ..#.... ...#... ....#.. .....#.',
    '>': '.#..... ..#.... ...#... ....#.. .....#. ....#.. ...#... ..#.... .#.....',
    '^': `...#... ..#.#.. .#...#. ${blank(6)}`,
    '#': '..#.#.. ..#.#.. ####### ..#.#.. ..#.#.. ..#.#.. ####### ..#.#.. ..#.#..',
    '%': '##..... ##....# .....#. ....#.. ...#... ..#.... .#..... #....## .....##',
    '&': '.##.... #..#... #..#... .##.... .##...# #..#.#. #...#.. #...##. .###..#',
    "'": `...#... ...#... ...#... ${blank(6)}`,
    '"': `..#.#.. ..#.#.. ..#.#.. ${blank(6)}`,
    '?': '.#####. #.....# ......# .....#. ...##.. ...#... ...#... ....... ...#...',
    '!': '...#... ...#... ...#... ...#... ...#... ...#... ....... ....... ...#...',
    '_': `${blank(9)} #######`,
    '°': `..##... .#..#.. .#..#.. ..##... ${blank(5)}`,
    '±': `${_} ...#... ...#... .#####. ...#... ...#... ${_} .#####. ${_}`,
    '•': `${blank(3)} ..###.. ..###.. ..###.. ${blank(3)}`,
    '·': `${blank(4)} ...#... ${blank(4)}`,
    '→': `${blank(2)} ....#.. .....#. ####### .....#. ....#.. ${blank(2)}`,
    '←': `${blank(2)} ..#.... .#..... ####### .#..... ..#.... ${blank(2)}`,
    '↑': '...#... ..###.. .#.#.#. #..#..# ...#... ...#... ...#... ...#... ...#...',
    '↓': '...#... ...#... ...#... ...#... ...#... #..#..# .#.#.#. ..###.. ...#...',
    '△': TRIANGLE,
    'Δ': TRIANGLE,
    '□': BOX,
    '☐': BOX,
    '▯': BOX,
};

// Each glyph as horizontal runs of lit dots: [row, first column, length].
function runsOf(rowsText) {
    const runs = [];
    rowsText.split(' ').forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
            if (row[x] !== '#') continue;
            let n = 1;
            while (row[x + n] === '#') n++;
            runs.push([y, x, n]);
            x += n;
        }
    });
    return runs;
}
const RASTER_RUNS = new Map(Object.entries(RASTER).map(([ch, rows]) => [ch, runsOf(rows)]));

// ---------- vector font ----------
const RING = (cx, cy, r) => `M${cx},${cy - r} A${r},${r} 0 1 0 ${cx},${cy + r} A${r},${r} 0 1 0 ${cx},${cy - r} Z`;
const V_O = 'M4,0 Q8,0 8,4 V8 Q8,12 4,12 Q0,12 0,8 V4 Q0,0 4,0 Z';
const V_P = 'M0,12 V0 H5 Q8,0 8,3.3 Q8,6.6 5,6.6 H0';
const V_DOT = y => `M3.5,${y - 0.3} H4.5`;
const V_BOX = 'M0.2,0.4 H7.8 V12 H0.2 Z';
const V_TRIANGLE = 'M4,1 L7.8,11.6 H0.2 Z';

const VECTOR = {
    A: 'M0,12 L4,0 L8,12 M1.33,8 H6.67',
    B: 'M0,12 V0 H4.6 Q7.6,0 7.6,3 Q7.6,6 4.6,6 H0 M4.6,6 H5 Q8,6 8,9 Q8,12 5,12 H0',
    C: 'M8,2.8 Q7.6,0 4,0 Q0,0 0,4 V8 Q0,12 4,12 Q7.6,12 8,9.2',
    D: 'M0,0 V12 H3.6 Q8,12 8,7.6 V4.4 Q8,0 3.6,0 Z',
    E: 'M8,0 H0 V12 H8 M0,6 H5.8',
    F: 'M8,0 H0 V12 M0,6 H5.8',
    G: 'M8,2.8 Q7.6,0 4,0 Q0,0 0,4 V8 Q0,12 4,12 Q8,12 8,8 V6.6 H4.6',
    H: 'M0,0 V12 M8,0 V12 M0,6 H8',
    I: 'M1.8,0 H6.2 M4,0 V12 M1.8,12 H6.2',
    J: 'M8,0 V8.4 Q8,12 4,12 Q0,12 0,8.6',
    K: 'M0,0 V12 M8,0 L0,8 M3,5 L8,12',
    L: 'M0,0 V12 H8',
    M: 'M0,12 V0 L4,7 L8,0 V12',
    N: 'M0,12 V0 L8,12 V0',
    O: V_O,
    P: V_P,
    Q: `${V_O} M4.8,8.6 L8.2,12.4`,
    R: `${V_P} M4.6,6.6 L8,12`,
    S: 'M7.8,2.4 Q7.2,0 4,0 Q0.2,0 0.2,3 Q0.2,5.6 4,6 Q8,6.4 8,9 Q8,12 4,12 Q0.6,12 0,9.4',
    T: 'M0,0 H8 M4,0 V12',
    U: 'M0,0 V8 Q0,12 4,12 Q8,12 8,8 V0',
    V: 'M0,0 L4,12 L8,0',
    W: 'M0,0 L1.7,12 L4,4 L6.3,12 L8,0',
    X: 'M0,0 L8,12 M8,0 L0,12',
    Y: 'M0,0 L4,6 L8,0 M4,6 V12',
    Z: 'M0,0 H8 L0,12 H8',

    0: 'M4,0 Q7.4,0 7.4,4 V8 Q7.4,12 4,12 Q0.6,12 0.6,8 V4 Q0.6,0 4,0 Z M6.2,2.2 L1.8,9.8',
    1: 'M1.6,2.6 L4.6,0 V12 M1.6,12 H7.4',
    2: 'M0.4,3 Q0.8,0 4,0 Q7.6,0 7.6,3.4 Q7.6,5.6 4.8,7.4 L0.2,12 H7.8',
    3: 'M0.4,1.8 Q1.4,0 4,0 Q7.4,0 7.4,3 Q7.4,5.7 3.6,5.7 Q7.8,5.7 7.8,8.9 Q7.8,12 4,12 Q1,12 0.2,10',
    4: 'M5.8,12 V0 L0,8.4 H8',
    5: 'M7.4,0 H1.2 L0.6,5.2 Q2,4.5 4,4.5 Q7.8,4.5 7.8,8.2 Q7.8,12 4,12 Q1,12 0.2,10',
    6: 'M7,1.2 Q6,0 4,0 Q0.2,0 0.2,5 V8 Q0.2,12 4,12 Q7.8,12 7.8,8.2 Q7.8,4.6 4,4.6 Q0.8,4.6 0.2,7',
    7: 'M0.2,0 H7.8 L3,12',
    8: 'M4,5.8 Q0.6,5.8 0.6,2.9 Q0.6,0 4,0 Q7.4,0 7.4,2.9 Q7.4,5.8 4,5.8 Q0.2,5.8 0.2,8.9 Q0.2,12 4,12 Q7.8,12 7.8,8.9 Q7.8,5.8 4,5.8 Z',
    9: 'M1,10.8 Q2,12 4,12 Q7.8,12 7.8,7 V4 Q7.8,0 4,0 Q0.2,0 0.2,3.7 Q0.2,7.4 4,7.4 Q7.2,7.4 7.8,5',

    '.': V_DOT(12),
    ',': 'M4.4,10.8 L3,13.4',
    ':': `${V_DOT(4.6)} ${V_DOT(12)}`,
    ';': `${V_DOT(4.6)} M4.4,10.8 L3,13.4`,
    '/': 'M7,0 L1,12',
    '\\': 'M1,0 L7,12',
    '|': 'M4,0 V12',
    '-': 'M1.4,6 H6.6',
    '+': 'M0.8,6 H7.2 M4,2.8 V9.2',
    '=': 'M0.8,4.4 H7.2 M0.8,7.6 H7.2',
    '*': 'M4,2 V10 M0.6,4 L7.4,8 M7.4,4 L0.6,8',
    '(': 'M5.6,0 Q2.4,2.4 2.4,6 Q2.4,9.6 5.6,12',
    ')': 'M2.4,0 Q5.6,2.4 5.6,6 Q5.6,9.6 2.4,12',
    '[': 'M5.6,0 H2.6 V12 H5.6',
    ']': 'M2.4,0 H5.4 V12 H2.4',
    '<': 'M7,0.8 L1,6 L7,11.2',
    '>': 'M1,0.8 L7,6 L1,11.2',
    '^': 'M1,4 L4,0 L7,4',
    '#': 'M2.8,1 L2.1,11 M6,1 L5.3,11 M0.6,4.2 H7.8 M0.2,7.8 H7.4',
    '%': `M7.6,0 L0.4,12 ${RING(2, 2, 1.6)} ${RING(6, 10, 1.6)}`,
    '&': 'M8,12 L1.6,4 Q0.8,3 0.8,2.2 Q0.8,0 3.2,0 Q5.6,0 5.6,2.2 Q5.6,4 3,5.6 L1.6,6.6 Q0,7.8 0,9.4 Q0,12 3.2,12 Q5.6,12 7.8,7.4',
    "'": 'M4,0 V3',
    '"': 'M2.6,0 V3 M5.4,0 V3',
    '?': `M0.4,3 Q0.4,0 4,0 Q7.6,0 7.6,3 Q7.6,5.4 4,6.6 V8.4 ${V_DOT(12)}`,
    '!': `M4,0 V8.4 ${V_DOT(12)}`,
    '_': 'M0,12.6 H8',
    '°': RING(4, 1.8, 1.8),
    '±': 'M0.8,5 H7.2 M4,1.8 V8.2 M0.8,11 H7.2',
    '•': RING(4, 6, 1),
    '·': RING(4, 6, 0.6),
    '→': 'M0,6 H8 M4.8,2.8 L8,6 L4.8,9.2',
    '←': 'M8,6 H0 M3.2,2.8 L0,6 L3.2,9.2',
    '↑': 'M4,12 V0 M0.8,3.2 L4,0 L7.2,3.2',
    '↓': 'M4,0 V12 M0.8,8.8 L4,12 L7.2,8.8',
    '△': V_TRIANGLE,
    'Δ': V_TRIANGLE,
    '□': V_BOX,
    '☐': V_BOX,
    '▯': V_BOX,
};

// ---------- drawing ----------
// Character size in its cell, as a share of the cell's width and height (line: stroke width, vector font).
const SIZE = {
    raster: { large: { w: 0.72, h: 0.68 }, small: { w: 0.66, h: 0.5 } },
    vector: { large: { w: 0.74, h: 0.66, line: 0.072 }, small: { w: 0.66, h: 0.5, line: 0.066 } },
};
const COLOR = {
    normal: { fill: 'rgb(72, 244, 96)', glow: 'rgba(40, 255, 80, 0.6)', core: 'rgba(215, 255, 220, 0.45)' },
    dim: { fill: 'rgba(72, 244, 96, 0.5)', glow: 'rgba(40, 255, 80, 0.3)', core: 'rgba(215, 255, 220, 0.12)' },
};
export const FONTS = ['raster', 'vector'];
export const fontChars = { raster: [...RASTER_RUNS.keys()], vector: Object.keys(VECTOR) };
export const vectorPaths = VECTOR;   // for the tests

export function createCrt(canvas, { cols = 24, rows = 14, fallbackFont = 'monospace', font = 'raster' } = {}) {
    const ctx = canvas.getContext('2d');
    const paths = new Map();
    let current = FONTS.includes(font) ? font : 'raster';
    const vectorPath = ch => {
        if (!paths.has(ch)) {
            const d = VECTOR[ch] ?? VECTOR[ch.toUpperCase()];
            paths.set(ch, d === undefined ? null : new Path2D(d));
        }
        return paths.get(ch);
    };

    // Each cell's character, size and glyph box; calls cell(ch, font, box) for the non-blank ones.
    function eachCell(lines, large, cw, rh, cell) {
        for (let r = 0; r < rows; r++) {
            const text = lines[r] || '', big = large[r] || '';
            for (let c = 0; c < cols; c++) {
                const ch = text[c];
                if (ch && ch !== ' ') cell(ch, big[c] === '1' ? 'large' : 'small', c, r);
            }
        }
    }

    function drawRaster(lines, large, cw, rh, col, other) {
        const W = 7, H = 9, metrics = {};
        for (const [size, s] of Object.entries(SIZE.raster)) {   // dot pitch in whole device pixels
            const px = Math.max(1, Math.round(s.w * cw / W)), py = Math.max(1, Math.round(s.h * rh / H));
            metrics[size] = { px, py, bleed: Math.max(1, Math.round(px * 0.6)) };
        }
        const dots = new Path2D();
        eachCell(lines, large, cw, rh, (ch, size, c, r) => {
            const m = metrics[size];
            const x0 = Math.round(c * cw + (cw - W * m.px) / 2), y0 = Math.round(r * rh + (rh - H * m.py) / 2);
            const runs = RASTER_RUNS.get(ch) ?? RASTER_RUNS.get(ch.toUpperCase());
            if (!runs) { other.push({ ch, x: x0 + W * m.px / 2, y: y0 + H * m.py, w: W * m.px, h: H * m.py }); return; }
            for (const [y, x, n] of runs) dots.rect(x0 + x * m.px, y0 + y * m.py, n * m.px + m.bleed, m.py);
        });
        ctx.fillStyle = col.fill;
        ctx.shadowColor = col.glow;
        ctx.shadowBlur = Math.max(2, rh * 0.16);
        ctx.fill(dots);
    }

    function drawVector(lines, large, cw, rh, col, other) {
        const strokes = { large: new Path2D(), small: new Path2D() };
        eachCell(lines, large, cw, rh, (ch, size, c, r) => {
            const s = SIZE.vector[size];
            const gw = s.w * cw, gh = s.h * rh, x = c * cw + (cw - gw) / 2, y = r * rh + (rh - gh) / 2;
            const g = vectorPath(ch);
            if (g) strokes[size].addPath(g, new DOMMatrix([gw / 8, 0, 0, gh / 12, x, y]));
            else other.push({ ch, x: x + gw / 2, y: y + gh, w: gw, h: gh });
        });
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const size of ['large', 'small']) {
            const lw = Math.max(1, SIZE.vector[size].line * rh);
            ctx.shadowColor = col.glow;
            ctx.shadowBlur = Math.max(2, rh * 0.2);
            ctx.lineWidth = lw;
            ctx.strokeStyle = col.fill;
            ctx.stroke(strokes[size]);
            ctx.shadowBlur = 0;                                 // the hot centre of each stroke
            ctx.lineWidth = lw * 0.4;
            ctx.strokeStyle = col.core;
            ctx.stroke(strokes[size]);
        }
    }

    // lines: `rows` strings of `cols` characters; large: the same with '1' for the large font. dim: a message.
    function draw(lines, large, { dim = false } = {}) {
        const dpr = window.devicePixelRatio || 1;
        const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
        if (!w || !h) return;
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const cw = w / cols, rh = h / rows, col = dim ? COLOR.dim : COLOR.normal, other = [];
        (current === 'vector' ? drawVector : drawRaster)(lines, large, cw, rh, col, other);
        if (other.length) {
            ctx.fillStyle = col.fill;
            ctx.shadowColor = col.glow;
            ctx.shadowBlur = Math.max(2, rh * 0.16);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'alphabetic';
            for (const o of other) {
                ctx.font = `${current === 'raster' ? 'bold ' : ''}${Math.round(o.h * 1.3)}px ${fallbackFont}`;
                ctx.fillText(o.ch, o.x, o.y, o.w * 1.1);
            }
        }
        ctx.shadowBlur = 0;
    }

    return {
        draw,
        get font() { return current; },
        setFont(f) { if (FONTS.includes(f)) current = f; },
    };
}
