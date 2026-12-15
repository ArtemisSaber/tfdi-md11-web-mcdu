// The MCDU screen, drawn like a CRT on dark glass, in one of two fonts of our own (chosen on the settings page):
//   raster  a dot-matrix font on a 7 × 9 grid (a 10th row is for descenders). Like an old CRT character generator,
//           every lit dot bleeds a little into the dot to its right, which makes the strokes bold. Dots are drawn
//           in whole device pixels so the raster stays crisp.
//   vector  a stroke font: SVG path data on an 8 × 12 grid (x 0..8 left to right, y 0..12 from the top of a
//           capital to the baseline), stroked with round caps and joins and a phosphor glow.
// Characters a font lacks fall back to the browser's monospace font.
//
// The characters are drawn on a 2D canvas. With the tube effect on (the default), a WebGL pass then shows them the
// way a CRT would: a gently curved raster with soft edges, scan lines that bend with it, phosphor bloom, a black
// level that isn't quite black, and a vignette. Without WebGL, or with the effect off, the screen is flat.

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
// A bright, slightly yellow green phosphor. With the tube effect, the WebGL pass recolours by brightness.
const COLOR = {
    normal: { fill: 'rgb(110, 255, 128)', glow: 'rgba(70, 255, 110, 0.65)', core: 'rgba(225, 255, 228, 0.5)' },
    dim: { fill: 'rgba(110, 255, 128, 0.5)', glow: 'rgba(70, 255, 110, 0.32)', core: 'rgba(225, 255, 228, 0.14)' },
};
export const FONTS = ['raster', 'vector'];
export const fontChars = { raster: [...RASTER_RUNS.keys()], vector: Object.keys(VECTOR) };
export const vectorPaths = VECTOR;   // for the tests

// The tube: how the raster sits on the curved glass.
const TUBE = {
    curve: [0.018, 0.011],   // bulge: the raster's sides bow out more than its top and bottom (keeps rows by their keys)
    scan: 0.42,              // scan-line depth on the dark parts; bright parts fill in, as a spreading beam does
    linesPerRow: 11,         // scan lines per text row
    black: 0.13,             // the glass's glow where nothing is drawn: lower contrast than pure black
    vignette: 0.55,
};

const VERTEX = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() { v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_tex;
uniform vec2 u_size;      // device pixels
uniform vec2 u_curve;
uniform float u_scan, u_pitch, u_bloom, u_black, u_vignette, u_radius;
varying vec2 v_uv;

float light(vec2 uv) { return texture2D(u_tex, uv).g; }

void main() {
    // where on the flat image this point of the curved glass shows: the middle bulges toward the viewer
    vec2 p = v_uv * 2.0 - 1.0;
    p *= 1.0 + u_curve * p.yx * p.yx;
    vec2 uv = p * 0.5 + 0.5;

    // the raster's edge: a rounded rectangle with a soft rim
    vec2 d = abs(uv - 0.5) * u_size - (0.5 * u_size - u_radius);
    float edge = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - u_radius;
    float inside = 1.0 - smoothstep(-2.5, 0.5, edge);
    if (inside <= 0.0) { gl_FragColor = vec4(0.0); return; }

    float i = light(uv);
    float glow = 0.0;
    for (int k = 0; k < 8; k++) {
        float a = float(k) * 0.7853982 + 0.3926991;
        vec2 o = vec2(cos(a), sin(a)) / u_size * u_bloom;
        glow += light(uv + o) * 0.55 + light(uv + o * 2.6) * 0.45;
    }
    glow /= 8.0;

    vec3 green = vec3(0.34, 1.0, 0.46);
    vec3 col = u_black * vec3(0.5, 1.0, 0.68)
             + green * (i * 0.86 + glow * 0.85)
             + vec3(0.62, 0.55, 0.5) * pow(i, 3.0) * 0.32;          // hot cores run toward white

    float beam = 0.5 + 0.5 * cos(6.2831853 * uv.y * u_size.y / u_pitch);
    col *= 1.0 - u_scan * (1.0 - beam) * (1.0 - 0.75 * clamp(i + glow, 0.0, 1.0));

    vec2 v = uv * (1.0 - uv);
    col *= mix(1.0, pow(clamp(16.0 * v.x * v.y, 0.0, 1.0), 0.22), u_vignette);
    gl_FragColor = vec4(min(col, 1.0) * inside, inside);             // premultiplied: the glass shows around it
}`;

function createTube() {
    const canvas = document.createElement('canvas');
    let gl, prog, tex, loc;
    function init() {
        gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
        if (!gl) return false;
        const shader = (type, src) => {
            const sh = gl.createShader(type);
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
            return sh;
        };
        prog = gl.createProgram();
        gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERTEX));
        gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAGMENT));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle covers it all
        const pos = gl.getAttribLocation(prog, 'a_pos');
        gl.enableVertexAttribArray(pos);
        gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
        tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
            [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        loc = Object.fromEntries(['u_size', 'u_curve', 'u_scan', 'u_pitch', 'u_bloom', 'u_black', 'u_vignette', 'u_radius']
            .map(n => [n, gl.getUniformLocation(prog, n)]));
        return true;
    }
    try { if (!init()) return null; } catch (e) { console.warn('CRT tube effect unavailable:', e.message || e); return null; }
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => { try { init(); } catch { /* stays flat */ } });

    return {
        canvas,
        get ready() { return !gl.isContextLost(); },
        // source: the 2D canvas with the characters; rh: a text row's height in device pixels
        render(source, rh) {
            const w = source.width, h = source.height;
            if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
            gl.viewport(0, 0, w, h);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
            gl.uniform2f(loc.u_size, w, h);
            gl.uniform2f(loc.u_curve, TUBE.curve[0], TUBE.curve[1]);
            gl.uniform1f(loc.u_scan, TUBE.scan);
            gl.uniform1f(loc.u_pitch, Math.max(3, Math.round(rh / TUBE.linesPerRow)));
            gl.uniform1f(loc.u_bloom, Math.max(1.5, rh * 0.09));
            gl.uniform1f(loc.u_black, TUBE.black);
            gl.uniform1f(loc.u_vignette, TUBE.vignette);
            gl.uniform1f(loc.u_radius, Math.min(w, h) * 0.035);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
    };
}

// canvas: where the screen goes. margin: blank space around the text, in cells (x) and rows (y), for the tube's
// curved edge. tube: the CRT effect, if WebGL is there for it.
export function createCrt(canvas, { cols = 24, rows = 14, fallbackFont = 'monospace', font = 'raster', tube = true,
    margin = { x: 0, y: 0 } } = {}) {
    const out = canvas.getContext('2d');
    const text = document.createElement('canvas');
    const ctx = text.getContext('2d');
    const paths = new Map();
    let current = FONTS.includes(font) ? font : 'raster', useTube = tube, gpu, last = null;
    const tubeFor = () => {
        if (gpu === undefined) gpu = createTube();
        return gpu?.ready ? gpu : null;
    };
    const vectorPath = ch => {
        if (!paths.has(ch)) {
            const d = VECTOR[ch] ?? VECTOR[ch.toUpperCase()];
            paths.set(ch, d === undefined ? null : new Path2D(d));
        }
        return paths.get(ch);
    };

    // calls cell(ch, size, x, y, cw, rh) for each non-blank character; x, y: its cell's top left corner
    function eachCell(lines, large, ox, oy, cw, rh, cell) {
        for (let r = 0; r < rows; r++) {
            const t = lines[r] || '', big = large[r] || '';
            for (let c = 0; c < cols; c++) {
                const ch = t[c];
                if (ch && ch !== ' ') cell(ch, big[c] === '1' ? 'large' : 'small', ox + c * cw, oy + r * rh);
            }
        }
    }

    function drawRaster(lines, large, ox, oy, cw, rh, col, other) {
        const W = 7, H = 9, metrics = {};
        for (const [size, s] of Object.entries(SIZE.raster)) {   // dot pitch in whole device pixels
            const px = Math.max(1, Math.round(s.w * cw / W)), py = Math.max(1, Math.round(s.h * rh / H));
            metrics[size] = { px, py, bleed: Math.max(1, Math.round(px * 0.6)) };
        }
        const dots = new Path2D();
        eachCell(lines, large, ox, oy, cw, rh, (ch, size, cx, cy) => {
            const m = metrics[size];
            const x0 = Math.round(cx + (cw - W * m.px) / 2), y0 = Math.round(cy + (rh - H * m.py) / 2);
            const runs = RASTER_RUNS.get(ch) ?? RASTER_RUNS.get(ch.toUpperCase());
            if (!runs) { other.push({ ch, x: x0 + W * m.px / 2, y: y0 + H * m.py, w: W * m.px, h: H * m.py }); return; }
            for (const [y, x, n] of runs) dots.rect(x0 + x * m.px, y0 + y * m.py, n * m.px + m.bleed, m.py);
        });
        ctx.fillStyle = col.fill;
        ctx.shadowColor = col.glow;
        ctx.shadowBlur = Math.max(2, rh * 0.16);
        ctx.fill(dots);
    }

    function drawVector(lines, large, ox, oy, cw, rh, col, other) {
        const strokes = { large: new Path2D(), small: new Path2D() };
        eachCell(lines, large, ox, oy, cw, rh, (ch, size, cx, cy) => {
            const s = SIZE.vector[size];
            const gw = s.w * cw, gh = s.h * rh, x = cx + (cw - gw) / 2, y = cy + (rh - gh) / 2;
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
        last = [lines, large, { dim }];
        const dpr = window.devicePixelRatio || 1;
        const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
        if (!w || !h) return;
        for (const c of [canvas, text]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const cw = w / (cols + 2 * margin.x), rh = h / (rows + 2 * margin.y);
        const ox = margin.x * cw, oy = margin.y * rh;
        const col = dim ? COLOR.dim : COLOR.normal, other = [];
        (current === 'vector' ? drawVector : drawRaster)(lines, large, ox, oy, cw, rh, col, other);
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

        out.setTransform(1, 0, 0, 1, 0, 0);
        out.clearRect(0, 0, w, h);
        const t = useTube ? tubeFor() : null;
        if (t) { t.render(text, rh); out.drawImage(t.canvas, 0, 0); }
        else out.drawImage(text, 0, 0);
    }
    const redraw = () => { if (last) draw(...last); };

    return {
        draw,
        get font() { return current; },
        setFont(f) { if (FONTS.includes(f) && f !== current) { current = f; redraw(); } },
        get tube() { return useTube; },
        setTube(on) { if (!!on !== useTube) { useTube = !!on; redraw(); } },
        get tubeAvailable() { return !!tubeFor(); },
    };
}
