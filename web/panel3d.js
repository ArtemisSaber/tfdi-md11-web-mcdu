// The 3D panel (Settings > Panel > 3D). WebGL draws the unit's hardware under the page's own elements: the painted
// face and the screen's opening, the keys, the BRT knob, the fasteners, the annunciator plates and their screws, lit
// from above with soft shadows and reflections. The page's elements stay on top: they are still what you touch, and
// they keep the printed legends, the screen and the lamps. Each 3D part is built from the position and size of the
// element it sits under. The view is a pilot's, a little from below the unit's top edge: raised parts shift up by
// their height times VIEW (an oblique projection), so you see the front of each key, while the face itself stays
// exactly where the page has it and touch lines up. The printed legends shift up with the key tops (--lift in
// mcdu.css). Our own drawing, like the flat panel.
import {
    BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Group, LatheGeometry, Mesh,
    Matrix4, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, OrthographicCamera, Path, PlaneGeometry, PMREMGenerator,
    RepeatWrapping, Scene, Shape, ShapeGeometry, SpotLight, SRGBColorSpace, Vector2, VSMShadowMap, WebGLRenderer,
} from './three.min.js';

// sizes in --u (mcdu.css)
const KEY = { height: 1.1, bevel: 0.3, travel: 0.32, gap: 0.22 };   // gap: the dark slot round each key in the face
const DISH = { char: { r: 2.7, depth: 0.34 }, round: { r: 2.6, depth: 0.34 } };
const FACE_EDGE = 0.7;                                                 // the face's rounded outer edge
const OPENING = { gasket: 0.7, chamfer: 1.25, depth: 0.8 };            // round the screen
const PLATE = { height: 0.45, bevel: 0.22 };
const KNOB_TURN = 12 * Math.PI / 180;                                  // as the flat knob's :active
const VIEW = 0.4;                                                      // how far up a raised part shifts, per its height

// ---------- shapes ----------

// How finely to draw a rounded rectangle's outline (half sizes hw, hh, corner radius r; px): points per corner arc,
// and points along the horizontal and the vertical sides. The same for every offset of one shape, so its outlines
// can be joined ring to ring.
function detail(hw, hh, r) {
    const step = Math.max(2, Math.min(hw, hh) / 6);
    return {
        k: Math.max(3, Math.min(16, Math.ceil(r / 2))),
        h: Math.max(0, Math.round(2 * (hw - r) / step) - 1),
        v: Math.max(0, Math.round(2 * (hh - r) / step) - 1),
    };
}

// The outline of that rectangle grown by off (shrunk when negative), counter-clockwise from the right side, each point
// with its outward direction (dx, dy).
function outline(hw, hh, r, off, d) {
    const cr = Math.max(r + off, 0), cx = Math.max(hw + off - cr, 0), cy = Math.max(hh + off - cr, 0);
    const pts = [];
    const SIDES = [[0, 1, 'h'], [-1, 0, 'v'], [0, -1, 'h'], [1, 0, 'v']];   // after each corner: top, left, bottom, right
    for (let c = 0; c < 4; c++) {
        const sx = c === 0 || c === 3 ? 1 : -1, sy = c < 2 ? 1 : -1;
        for (let j = 0; j <= d.k; j++) {
            const a = (c + j / d.k) * Math.PI / 2, dx = Math.cos(a), dy = Math.sin(a);
            pts.push({ x: sx * cx + cr * dx, y: sy * cy + cr * dy, dx, dy });
        }
        const [dx, dy, kind] = SIDES[c], n = d[kind];
        const a = pts[pts.length - 1];
        const nc = (c + 1) % 4, nsx = nc === 0 || nc === 3 ? 1 : -1, nsy = nc < 2 ? 1 : -1;
        const na = nc * Math.PI / 2, b = { x: nsx * cx + cr * Math.cos(na), y: nsy * cy + cr * Math.sin(na) };
        for (let i = 1; i <= n; i++) {
            const t = i / (n + 1);
            pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx, dy });
        }
    }
    return pts;
}

// One ring of a surface: the outline at offset off and height z, its normal tilted up from outward by angle a
// (0: facing out, 90°: facing up, over 90°: facing in).
const ring = (hw, hh, r, d, off, z, a) => outline(hw, hh, r, off, d).map(p => ({
    x: p.x, y: p.y, z, nx: p.dx * Math.cos(a), ny: p.dy * Math.cos(a), nz: Math.sin(a),
}));

// A surface through rings of the same length, outer first, optionally closed by a point at the middle (height zc).
function ringGeometry(rings, zc) {
    const n = rings[0].length, pos = [], nrm = [], uv = [], idx = [];
    for (const rg of rings) for (const p of rg) { pos.push(p.x, p.y, p.z); nrm.push(p.nx, p.ny, p.nz); uv.push(p.x, p.y); }
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n, a = k * n + i, b = k * n + i1, c = (k + 1) * n + i1, e = (k + 1) * n + i;
        idx.push(a, b, c, a, c, e);
    }
    if (zc !== undefined) {
        const centre = pos.length / 3, last = (rings.length - 1) * n;
        pos.push(0, 0, zc); nrm.push(0, 0, 1); uv.push(0, 0);
        for (let i = 0; i < n; i++) idx.push(last + i, last + (i + 1) % n, centre);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
}

// A key cap, plate or anything with straight sides, a rounded top edge and a flat top, optionally with a round dish
// in the middle (radius and depth in px).
function capGeometry(hw, hh, r, { height, bevel, dish }) {
    const d = detail(hw, hh, r);
    const rings = [ring(hw, hh, r, d, 0, -1, 0), ring(hw, hh, r, d, 0, height - bevel, 0)];
    for (let j = 1; j <= 4; j++) {
        const a = j / 4 * Math.PI / 2;
        rings.push(ring(hw, hh, r, d, -bevel * (1 - Math.cos(a)), height - bevel + bevel * Math.sin(a), a));
    }
    if (!dish) return ringGeometry(rings, height);
    // flat from the edge to the dish's rim, then down into the dish (a shallow bowl), along each point's direction
    const top = rings[rings.length - 1];
    const dir = p => { const l = Math.hypot(p.x, p.y) || 1; return [p.x / l, p.y / l]; };
    rings.push(top.map(p => {
        const [ux, uy] = dir(p);
        return { x: (p.x + ux * dish.r) / 2, y: (p.y + uy * dish.r) / 2, z: height, nx: 0, ny: 0, nz: 1 };
    }));
    rings.push(top.map(p => { const [ux, uy] = dir(p); return { x: ux * dish.r, y: uy * dish.r, z: height, nx: 0, ny: 0, nz: 1 }; }));
    const STEPS = 7;
    for (let j = 0; j < STEPS; j++) {
        const s = 1 - j / STEPS, slope = 2 * dish.depth * s / dish.r, n = Math.hypot(slope, 1);
        rings.push(top.map(p => {
            const [ux, uy] = dir(p);
            return { x: ux * dish.r * s, y: uy * dish.r * s, z: height - dish.depth * (1 - s * s), nx: -slope * ux / n, ny: -slope * uy / n, nz: 1 / n };
        }));
    }
    return ringGeometry(rings, height - dish.depth);
}

// A flat ring round a shape, from offset a to offset b, at height z: the slot round a key, the well of a fastener.
function bandGeometry(hw, hh, r, a, b, z) {
    const d = detail(hw, hh, r);
    return ringGeometry([ring(hw, hh, r, d, b, z, Math.PI / 2), ring(hw, hh, r, d, a, z, Math.PI / 2)]);
}

// a lathe profile [[radius, height], ...] turned round the z axis; uv: across the top, for a slot or cross texture
function turned(profile, segments, R) {
    const g = new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), segments);
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * R) + 0.5, p.getY(i) / (2 * R) + 0.5);
    return g;
}

// ---------- materials ----------

function canvasTexture(size, draw) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
}

// the matte paint of the face: its colour with a fine speckle (mcdu.css --face and --paint)
function paintTexture() {
    const t = canvasTexture(128, (g, n) => {
        const img = g.createImageData(n, n), base = [0x3d, 0x44, 0x4c];
        for (let i = 0; i < n * n; i++) {
            const k = 1 + (Math.random() - 0.5) * 0.1;
            for (let c = 0; c < 3; c++) img.data[i * 4 + c] = Math.min(255, base[c] * k);
            img.data[i * 4 + 3] = 255;
        }
        g.putImageData(img, 0, 0);
    });
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(1 / 128, 1 / 128);     // uv are in px: one speckle per px
    return t;
}

// a fastener's slot or a screw's cross, dark on bright metal
const slotTexture = cross => canvasTexture(128, (g, n) => {
    g.fillStyle = '#a3a8ae';
    g.fillRect(0, 0, n, n);
    g.fillStyle = '#16181b';
    const bar = (w, h) => { g.beginPath(); g.roundRect((n - w) / 2, (n - h) / 2, w, h, h / 2.5); g.fill(); };
    if (cross) { bar(n * 0.7, n * 0.16); bar(n * 0.16, n * 0.7); } else bar(n * 0.72, n * 0.15);
});

// The cockpit round the unit, as seen in its glossy parts: a dark room, a broad flood light above and toward you,
// and a dim one low in front.
function environment(renderer) {
    const room = new Scene();
    const geos = [], mats = [];
    const add = (geo, mat, setup) => { geos.push(geo); mats.push(mat); const m = new Mesh(geo, mat); setup?.(m); room.add(m); };
    add(new BoxGeometry(12, 12, 12), new MeshBasicMaterial({ color: 0x17191c, side: BackSide }));
    const panel = (w, h, pos, color) => add(new PlaneGeometry(w, h), new MeshBasicMaterial({ color }), m => {
        m.position.set(...pos);
        m.lookAt(0, 0, 0);
    });
    panel(9, 3.5, [-1, 5, 3], new Color(1, 0.97, 0.92).multiplyScalar(4));
    panel(7, 2, [0, -1.5, 5.5], new Color(0x3a3e44));
    const pmrem = new PMREMGenerator(renderer);
    const env = pmrem.fromScene(room, 0.035).texture;
    pmrem.dispose();
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    return env;
}

// ---------- the panel ----------

// Start drawing the panel in 3D under mcdu's elements. Returns { stop }, or null if this browser can't (no WebGL).
export function createPanel3d(mcdu) {
    const canvas = document.createElement('canvas');
    canvas.className = 'panel3d';
    canvas.setAttribute('aria-hidden', 'true');
    let renderer;
    try {
        renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
        return null;
    }
    mcdu.prepend(canvas);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = VSMShadowMap;
    renderer.toneMapping = NeutralToneMapping;
    renderer.setClearColor(0x000000, 0);

    const scene = new Scene();
    scene.environment = environment(renderer);
    scene.environmentIntensity = 0.55;
    const camera = new OrthographicCamera();
    const light = new SpotLight(0xfffaf2, 4.1, 0, Math.PI / 4, 0.7, 0);
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.radius = 4;
    light.shadow.blurSamples = 16;
    light.shadow.bias = -0.0004;
    scene.add(light, light.target);
    const parts = new Group();
    scene.add(parts);

    const paint = paintTexture(), slot = slotTexture(false), cross = slotTexture(true);
    const mat = {
        face: new MeshStandardMaterial({ map: paint, roughness: 0.82 }),
        bezel: new MeshStandardMaterial({ color: 0x2a2f35, roughness: 0.7 }),
        gasket: new MeshStandardMaterial({ color: 0x060708, roughness: 0.95 }),
        slot: new MeshStandardMaterial({ color: 0x0b0c0e, roughness: 1 }),
        key: new MeshStandardMaterial({ color: 0x161719, roughness: 0.5 }),
        knobCap: new MeshStandardMaterial({ color: 0xebe4d5, roughness: 0.5 }),
        knobSkirt: new MeshStandardMaterial({ color: 0xb9b1a1, roughness: 0.6 }),
        fastener: new MeshStandardMaterial({ map: slot, metalness: 0.75, roughness: 0.38 }),
        screw: new MeshStandardMaterial({ map: cross, metalness: 0.75, roughness: 0.4 }),
        well: new MeshStandardMaterial({ color: 0x1d2024, roughness: 0.8 }),
    };

    let geometries = [];
    const keys = new Map();          // key element -> its cap
    let knob = null, u = 5;

    // where an element is: its centre in the scene (y up, from the middle of the unit) and its size, in px
    function place(el, box) {
        const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        const w = parseFloat(cs.width), h = parseFloat(cs.height);
        if (!r.width || !(w > 0) || !(h > 0)) return null;
        const radius = cs.borderTopLeftRadius.endsWith('%') ? Math.min(w, h) * parseFloat(cs.borderTopLeftRadius) / 100
            : parseFloat(cs.borderTopLeftRadius) || 0;
        return {
            x: r.left + r.width / 2 - box.left - box.width / 2, y: box.top + box.height / 2 - (r.top + r.height / 2),
            hw: w / 2, hh: h / 2, r: Math.min(radius, w / 2, h / 2),
        };
    }

    function build() {
        for (const g of geometries) g.dispose();
        geometries = [];
        parts.clear();
        keys.clear();
        knob = null;
        const box = mcdu.getBoundingClientRect();
        const W = box.width, H = box.height;
        if (!W || !H) return false;
        u = parseFloat(getComputedStyle(mcdu).getPropertyValue('--u')) || 5;
        const cache = new Map();
        const geo = (key, make) => {
            if (!cache.has(key)) { const g = make(); geometries.push(g); cache.set(key, g); }
            return cache.get(key);
        };
        const add = (g, material, p, { z = 0, cast = true, receive = true, turn = 0 } = {}) => {
            const m = new Mesh(g, material);
            m.position.set(p.x, p.y, z);
            m.rotation.z = turn;
            m.castShadow = cast;
            m.receiveShadow = receive;
            parts.add(m);
            return m;
        };
        const id = (p, ...rest) => [p.hw.toFixed(1), p.hh.toFixed(1), p.r.toFixed(1), ...rest].join(':');

        // the face: flat, its outer edge rounded down, with the screen's opening
        const fr = parseFloat(getComputedStyle(mcdu).borderTopLeftRadius) || 0, edge = FACE_EDGE * u;
        const fd = detail(W / 2, H / 2, fr);
        const edgeRings = [];
        for (let j = 0; j <= 5; j++) {
            const a = j / 5 * Math.PI / 2;
            edgeRings.push(ring(W / 2, H / 2, fr, fd, -edge + edge * Math.cos(a), -edge + edge * Math.sin(a), a));
        }
        const faceEdge = ringGeometry(edgeRings);
        geometries.push(faceEdge);
        add(faceEdge, mat.face, { x: 0, y: 0 }, { cast: false });
        const shape = new Shape();
        outline(W / 2, H / 2, fr, -edge, fd).forEach((p, i) => (i ? shape.lineTo(p.x, p.y) : shape.moveTo(p.x, p.y)));
        const screen = mcdu.querySelector('.screen');
        const s = screen && place(screen, box);
        if (s) {
            const sd = detail(s.hw, s.hh, s.r), outer = (OPENING.gasket + OPENING.chamfer) * u, gasket = OPENING.gasket * u;
            const depth = OPENING.depth * u, tilt = Math.PI / 2 + Math.atan2(depth, outer - gasket);
            const hole = new Path();
            outline(s.hw, s.hh, s.r, outer, sd).forEach((p, i) => (i ? hole.lineTo(p.x + s.x, p.y + s.y) : hole.moveTo(p.x + s.x, p.y + s.y)));
            shape.holes.push(hole);
            const chamfer = ringGeometry([ring(s.hw, s.hh, s.r, sd, outer, 0, tilt), ring(s.hw, s.hh, s.r, sd, gasket, -depth, tilt)]);
            const seal = ringGeometry([ring(s.hw, s.hh, s.r, sd, gasket, -depth, Math.PI / 2), ring(s.hw, s.hh, s.r, sd, -2 * u, -depth, Math.PI / 2)]);
            geometries.push(chamfer, seal);
            add(chamfer, mat.bezel, s, { cast: false });
            add(seal, mat.gasket, s, { cast: false });
        }
        const faceTop = new ShapeGeometry(shape);
        geometries.push(faceTop);
        add(faceTop, mat.face, { x: 0, y: 0 }, { cast: false });

        // the keys, each in its slot
        for (const el of mcdu.querySelectorAll('.key')) {
            const p = place(el, box);
            if (!p) continue;
            const kind = el.classList.contains('round') ? 'round' : el.classList.contains('char') ? 'char' : 'flat';
            const dish = DISH[kind] && { r: DISH[kind].r * u, depth: DISH[kind].depth * u };
            const cap = geo(id(p, kind), () => capGeometry(p.hw, p.hh, p.r, { height: KEY.height * u, bevel: KEY.bevel * u, dish }));
            const mesh = add(cap, mat.key, p, { z: el.classList.contains('down') ? -KEY.travel * u : 0 });
            add(geo(id(p, 'slot'), () => bandGeometry(p.hw, p.hh, p.r, 0, KEY.gap * u, 0.03 * u)), mat.slot, p, { cast: false });
            keys.set(el, mesh);
        }

        // the BRT knob: an ivory cap on a knurled skirt
        const k = mcdu.querySelector('.knob'), kp = k && place(k, box);
        if (kp) {
            const R = kp.hw, h = 1.4 * u, cr = R * 0.86;
            const skirt = new LatheGeometry([new Vector2(R, -0.05 * u), new Vector2(R * 0.93, h), new Vector2(cr * 0.9, h)], 144);
            const pos = skirt.attributes.position;
            for (let i = 0; i <= 144; i++) for (let j = 0; j < 2; j++) {     // 36 ridges round the side
                const v = i * 3 + j, f = ((i / 4) % 1), tri = 1 - 4 * Math.abs(f - 0.5);
                pos.setX(v, pos.getX(v) * (1 + 0.03 * tri));
                pos.setZ(v, pos.getZ(v) * (1 + 0.03 * tri));
            }
            skirt.rotateX(Math.PI / 2);
            const skirtGeo = skirt.toNonIndexed();
            skirtGeo.computeVertexNormals();
            skirt.dispose();
            const cap = turned([[cr, h - 0.2 * u], [cr, h + 0.5 * u], [cr * 0.94, h + 0.85 * u], [cr * 0.65, h + 1.05 * u], [0, h + 1.12 * u]], 72, R);
            geometries.push(skirtGeo, cap);
            knob = new Group();
            knob.position.set(kp.x, kp.y, 0);
            for (const [g, m] of [[skirtGeo, mat.knobSkirt], [cap, mat.knobCap]]) {
                const mesh = new Mesh(g, m);
                mesh.castShadow = mesh.receiveShadow = true;
                knob.add(mesh);
            }
            parts.add(knob);
            add(geo(id(kp, 'well'), () => bandGeometry(kp.hw, kp.hh, kp.r, 0, 0.35 * u, 0.03 * u)), mat.slot, kp, { cast: false });
        }

        // the annunciator plates, with a screw above and below the window
        for (const el of mcdu.querySelectorAll('.plate')) {
            const p = place(el, box);
            if (!p) continue;
            add(geo(id(p, 'plate'), () => capGeometry(p.hw, p.hh, p.r, { height: PLATE.height * u, bevel: PLATE.bevel * u })), mat.face, p);
            for (const sc of el.querySelectorAll('.screw')) {
                const q = place(sc, box);
                if (!q) continue;
                const R = q.hw;
                add(geo(`screw:${R.toFixed(1)}`, () => turned([[R, -0.05 * u], [R, 0.12 * u], [R * 0.8, 0.3 * u], [0, 0.36 * u]], 32, R)),
                    mat.screw, q, { z: PLATE.height * u, turn: -Math.PI / 4 });
            }
        }

        // the quarter-turn fasteners, slots at the angles the flat panel has
        for (const el of mcdu.querySelectorAll('.dzus')) {
            const p = place(el, box);
            if (!p) continue;
            const R = p.hw, a = parseFloat(el.style.getPropertyValue('--a')) || 30;
            add(geo(`dzus:${R.toFixed(1)}`, () => turned([[R, -0.05 * u], [R, 0.22 * u], [R * 0.86, 0.52 * u], [R * 0.5, 0.7 * u], [0, 0.74 * u]], 48, R)),
                mat.fastener, p, { turn: -a * Math.PI / 180 });
            add(geo(`well:${R.toFixed(1)}`, () => bandGeometry(R, R, R, 0, 0.32 * u, 0.02 * u)), mat.well, p, { cast: false });
        }

        // The canvas reaches a little past the unit (mcdu.css), for its lower edge and shadow. An orthographic camera
        // straight at the face, sheared so that height shows as a shift up: the face (height 0) maps onto the page
        // exactly.
        const c = canvas.getBoundingClientRect(), cx = box.left + W / 2, cy = box.top + H / 2;
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        renderer.setSize(c.width, c.height, false);
        Object.assign(camera, { left: c.left - cx, right: c.right - cx, top: cy - c.top, bottom: cy - c.bottom, near: 1, far: 40 * u });
        camera.position.set(0, 0, 20 * u);
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        camera.updateProjectionMatrix();
        const shear = new Matrix4().set(1, 0, 0, 0, 0, 1, VIEW, 0, 0, 0, 1, 0, 0, 0, 0, 1);
        camera.projectionMatrix.multiply(camera.matrixWorldInverse).multiply(shear).multiply(camera.matrixWorld);
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
        // the legends printed on the keys and the lamp windows move with what they're on
        const lift = (name, z) => mcdu.style.setProperty(name, `${(z * VIEW).toFixed(2)}px`);
        lift('--lift', KEY.height * u);
        lift('--lift-down', (KEY.height - KEY.travel) * u);
        lift('--lift-dish', (KEY.height - DISH.char.depth) * u);
        lift('--lift-dish-down', (KEY.height - DISH.char.depth - KEY.travel) * u);
        lift('--lift-plate', PLATE.height * u);
        // the flood light: above the top edge, a little left, toward you; from the same direction in every layout
        const far = 1.6 * Math.hypot(W, H);
        light.position.set(-0.07 * far, 0.67 * far, 0.74 * far);
        light.target.position.set(0, 0, 0);
        light.target.updateMatrixWorld();
        const reach = Math.hypot(W, H) * 0.75, lightDist = light.position.distanceTo(light.target.position);
        light.angle = Math.min(Math.PI / 2.2, Math.atan(reach / lightDist) * 1.25);
        light.shadow.camera.near = lightDist * 0.6;
        light.shadow.camera.far = lightDist * 1.4;
        light.shadow.camera.updateProjectionMatrix();
        return true;
    }

    let frame = 0, rebuild = true, stopped = false, shown = false;
    function draw() {
        frame = 0;
        if (stopped) return;
        if (rebuild) {
            rebuild = false;
            if (!build()) return;
        }
        renderer.render(scene, camera);
        if (!shown) { shown = true; document.body.classList.add('p3d'); }
    }
    const later = (again = false) => { rebuild ||= again; if (!frame) frame = requestAnimationFrame(draw); };

    // a key goes down while it's pressed (mcdu.js marks it .down); the layout changes the unit's class
    const pressed = new MutationObserver(records => {
        for (const r of records) {
            if (r.target === mcdu) { later(true); continue; }
            const cap = keys.get(r.target);
            if (cap) { cap.position.z = r.target.classList.contains('down') ? -KEY.travel * u : 0; later(); }
        }
    });
    pressed.observe(mcdu, { attributes: true, attributeFilter: ['class'], subtree: true });
    const resized = new ResizeObserver(() => later(true));
    resized.observe(mcdu);
    const knobEl = mcdu.querySelector('.knob');
    const turnKnob = on => () => { if (knob) { knob.rotation.z = on ? KNOB_TURN : 0; later(); } };
    const knobEvents = [['pointerdown', turnKnob(true)], ['pointerup', turnKnob(false)], ['pointercancel', turnKnob(false)], ['pointerleave', turnKnob(false)]];
    for (const [type, f] of knobEvents) knobEl?.addEventListener(type, f);

    // the graphics driver can take the canvas away (GPU reset, too many pages): show the flat panel until it's back
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); shown = false; document.body.classList.remove('p3d'); });
    canvas.addEventListener('webglcontextrestored', () => later(true));

    later(true);
    return {
        stop() {
            stopped = true;
            cancelAnimationFrame(frame);
            pressed.disconnect();
            resized.disconnect();
            for (const [type, f] of knobEvents) knobEl?.removeEventListener(type, f);
            document.body.classList.remove('p3d');
            for (const v of ['--lift', '--lift-down', '--lift-dish', '--lift-dish-down', '--lift-plate']) mcdu.style.removeProperty(v);
            for (const g of geometries) g.dispose();
            for (const m of Object.values(mat)) m.dispose();
            for (const t of [paint, slot, cross, scene.environment]) t.dispose();
            renderer.dispose();
            canvas.remove();
        },
    };
}
