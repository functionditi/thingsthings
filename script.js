/* =========================
           helpers
           ========================= */
function boundsOf(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const q of pts) {
        minX = Math.min(minX, q.x); minY = Math.min(minY, q.y);
        maxX = Math.max(maxX, q.x); maxY = Math.max(maxY, q.y);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
function shuffleInPlace(a) {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

let letterDeck = [];
function resetDecks() { letterDeck = shuffleInPlace(letterColors.slice()); }
function nextFromDeck(deck, src) { if (deck.length === 0) deck.push(...shuffleInPlace(src.slice())); return deck.shift(); }
resetDecks();

// leaf angle helper (biased upward/horizontal)
function sampleLeafAngle() {
    const r = Math.random();
    if (r < 0.55) {
        return (Math.random() - 0.5) * 0.7; // upward-ish
    } else if (r < 0.9) {
        const sign = Math.random() < 0.5 ? -1 : 1;
        const jitter = (Math.random() - 0.5) * 0.35;
        return sign * (HALF_PI + jitter);
    } else {
        return PI + (Math.random() - 0.5) * 0.6; // rare downward-ish
    }
}

function makeFlowerDef(totalH) {
    const petals = 5 + Math.floor(Math.random() * 8);
    const petalLen = totalH * (0.08 + Math.random() * 0.06);
    const petalWid = petalLen * (0.30 + Math.random() * 0.15);
    const roundness = 0.4 + Math.random() * 0.4;
    const petPalette = (Math.random() < 0.8) ? letterColors : greens;
    const petalCol = color(petPalette[Math.floor(Math.random() * petPalette.length)]);
    const centers = ['#D9D4D1', '#BAB7B2', '#A0CDF6'];
    const centerCol = color(centers[Math.floor(Math.random() * centers.length)]);
    return { petals, petalLen, petalWid, roundness, petalCol, centerCol };
}

/* =========================
   motifs
   ========================= */
// single loose leaf for ',' that stays near the polygon centroid
class LooseLeaf {
    constructor(x, y, s) { this.x = x; this.y = y; this.size = s * random(0.18, 0.28); this.ang = random(-0.8, 0.8); this.col = color(random(greens)); }
    render() { drawLeafWorld(this.x, this.y + this.size * 0.35, this.size, this.ang, this.col, true); }
}
function drawLeafWorld(cx, cy, size, angle, col, vein = false) {
    push(); translate(cx, cy); rotate(angle); noStroke(); fill(col);
    beginShape();
    vertex(0, 0);
    bezierVertex(size * 0.6, -size * 0.2, size * 0.6, -size * 0.8, 0, -size);
    bezierVertex(-size * 0.6, -size * 0.8, -size * 0.6, -size * 0.2, 0, 0);
    endShape(CLOSE);
    if (vein) { stroke(0, 80); strokeWeight(Math.max(1, size * 0.03)); line(0, -size * 0.95, 0, -size * 0.1); }
    pop();
}

// Pine for '!': cache geometry & colors to avoid flicker
function triSample(A, B, C, r1, r2) { if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; } return createVector(A.x + r1 * (B.x - A.x) + r2 * (C.x - A.x), A.y + r1 * (B.y - A.y) + r2 * (C.y - A.y)); }
class PineTree {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx; this.s = s;
        this.totalH = s * PINE_HEIGHT_FACTOR;
        this.trunkRatio = PINE_TRUNK_RATIO; this.leafDensity = PINE_LEAF_DENSITY;

        const totalH = this.totalH;
        const trunkH = totalH * this.trunkRatio;
        const trunkW = totalH * 0.02;

        // trunk jitter cache
        const trunkStep = Math.max(2, totalH * 0.012);
        this.trunkLines = [];
        for (let y = -trunkH; y < 0; y += trunkStep) {
            const dx1 = (Math.random() * 2), dy = (Math.random() * 2 - 1), dx2 = (Math.random() * 2);
            this.trunkLines.push({ y, dx1, dy, dx2, trunkW });
        }

        // foliage cache with colors
        const layers = 12; this.layers = [];
        for (let i = 0; i < layers; i++) {
            const layerW = map(i, 0, layers - 1, totalH * 0.46, totalH * 0.12);
            const Aoff = - totalH * 0.03, Boff = + totalH * 0.04, Coff = + totalH * 0.04;
            const baseCount = int(map(i, 0, layers - 1, 30, 18));
            const n = Math.max(8, int(baseCount * this.leafDensity));
            const pts = [];
            for (let k = 0; k < n; k++) {
                const r1 = Math.random(), r2 = Math.random();
                const col = color(letterColors[Math.floor(Math.random() * letterColors.length)]);
                col.setAlpha(210);
                pts.push({ r1, r2, col });
            }
            this.layers.push({ layerW, Aoff, Boff, Coff, pts });
        }
    }
    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const baseX = host.centroid.x;
        const baseY = treeSineY(baseX) + this.s * 0.35;

        const totalH = this.totalH; const trunkH = totalH * this.trunkRatio;
        // trunk
        stroke(60, 40, 28, 220); strokeWeight(Math.max(1, totalH * 0.006));
        for (const L of this.trunkLines) {
            line(baseX - L.trunkW / 2 + L.dx1, baseY + L.y + L.dy, baseX + L.trunkW / 2 - L.dx2, baseY + L.y - L.dy);
        }
        // foliage layers
        noStroke();
        const foliageH = totalH - trunkH;
        for (let i = 0; i < this.layers.length; i++) {
            const layer = this.layers[i];
            const layerY = baseY - trunkH - (i / (this.layers.length - 1)) * foliageH;
            const A = createVector(baseX, layerY - totalH * 0.03);
            const B = createVector(baseX - layer.layerW / 2, layerY + layer.Boff);
            const C = createVector(baseX + layer.layerW / 2, layerY + layer.Coff);
            for (const q of layer.pts) {
                fill(q.col);
                const P = triSample(A, B, C, q.r1, q.r2);
                const depth = constrain(map(P.y, A.y, (B.y + C.y) * 0.5, 0.85, 1.25), 0.7, 1.3);
                const e = totalH * 0.008 * depth;
                ellipse(P.x, P.y, e * 2, e * 2);
            }
        }
    }
}

// Realistic tree for '?' — reseed per tree to be deterministic
const NT = { BRANCHES: 2.2, ANGLE_MIN: 12, ANGLE_MAX: 34, LEN_DECAY: 0.72, THICK_DECAY: 0.68, MIN_LEN: 12, WIND: 0.02 };
function nt_childrenCount(d) { let b = NT.BRANCHES + (d < 2 ? 0.6 : 0) - (d > 6 ? 0.5 : 0); b = constrain(b, 1.2, 2.6); return (random() < b - 1) ? 2 : 1; }
function nt_poseJitter(x, y, d) { return sin(noise(x * 0.002, y * 0.002, d * 0.15) * TAU) * degrees(NT.WIND * 6); }
const nt_bezierPoint2D = (x1, y1, x2, y2, x3, y3, x4, y4, t) => createVector(bezierPoint(x1, x2, x3, x4, t), bezierPoint(y1, y2, y3, y4, t));
const nt_bezierTangent2D = (x1, y1, x2, y2, x3, y3, x4, y4, t) => createVector(bezierTangent(x1, x2, x3, x4, t), bezierTangent(y1, y2, y3, y4, t));
function nt_barkTextureAlongBezier(x1, y1, x2, y2, x3, y3, x4, y4, th) {
    const steps = int(map(th, 1, 40, 4, 28));
    for (let i = 0; i <= steps; i++) {
        const t = i / steps, p = nt_bezierPoint2D(x1, y1, x2, y2, x3, y3, x4, y4, t), d = nt_bezierTangent2D(x1, y1, x2, y2, x3, y3, x4, y4, t);
        const n = createVector(-d.y, d.x).normalize();
        const L = map(th, 1, 40, 2, 12) * random(0.5, 1.1);
        stroke(60, 48, 40); strokeWeight(3);
        line(p.x - n.x * L * 0.2, p.y - n.y * L * 0.2, p.x + n.x * L, p.y + n.y * L);
    }
}
function nt_leafCluster(x, y, s, d) {
    if (random() < 0.3) return;
    const n = int(random(2, 5));
    for (let i = 0; i < n; i++) {
        const a = random(TAU), r = Math.sqrt(random()) * map(s, 8, 60, 6, 16);
        const px = x + Math.cos(a) * r * random(0.6, 1.2), py = y + Math.sin(a) * r * random(0.6, 1.2);
        push(); translate(px, py); rotate(random(TAU));
        const w = random(6, 12); noStroke(); fill(color(random(letterColors))); ellipse(0, 0, w, w); pop();
    }
}
function nt_drawTree(x, y, len, th, angDeg, d, isShadow) {
    if (len < NT.MIN_LEN) { if (!isShadow) nt_leafCluster(x, y, len, d); return; }
    const ang = radians(angDeg + nt_poseJitter(x, y, d));
    const sway = map(noise(x * 0.003, y * 0.003), 0, 1, -PI / 10, PI / 10);
    const k = constrain(len * 0.35, 12, 60);
    const x1 = x, y1 = y;
    const x2 = x + cos(ang + sway * 0.35) * k, y2 = y + sin(ang + sway * 0.35) * k;
    const x3 = x + cos(ang - sway * 0.25) * k * 1.4, y3 = y + sin(ang - sway * 0.25) * k * 1.4;
    const x4 = x + cos(ang) * len, y4 = y + sin(ang) * len;

    stroke(isShadow ? color(0, 0, 0, 35) : color(102, 78, 62)); strokeWeight(th); noFill();
    if (!isShadow) nt_barkTextureAlongBezier(x1, y1, x2, y2, x3, y3, x4, y4, th);

    const kids = nt_childrenCount(d);
    for (let i = 0; i < kids; i++) {
        const clen = len * NT.LEN_DECAY * random(0.92, 1.08);
        const cth = Math.max(1, th * NT.THICK_DECAY * random(0.92, 1.06));
        const spread = random(NT.ANGLE_MIN, NT.ANGLE_MAX) * (i % 2 === 0 ? 1 : -1);
        const bias = map(d, 0, 12, 0, 14);
        const cAng = angDeg + spread + random(-6, 6) - bias;
        const t = random(0.45, 0.85);
        const p = nt_bezierPoint2D(x1, y1, x2, y2, x3, y3, x4, y4, t);
        nt_drawTree(p.x, p.y, clen, cth, cAng, d + 1, isShadow);
    }
    if (len < NT.MIN_LEN * 2 && !isShadow) nt_leafCluster(x4, y4, len, d);
}


class NormalTree {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx; this.s = s;
        this.trunkLen = s * random(0.74, 0.94);
        this.trunkThick = Math.max(2, s * 0.10);
        this.angle = -90 + random(-2, 2);
        this.xJitter = random(-this.s * 0.05, this.s * 0.05);
        this.seed = (SEED ^ (polyIdx * 2654435761)) >>> 0; // per-tree stable seed
    }
    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        randomSeed(this.seed); noiseSeed(this.seed); // lock randomness
        const baseX = host.centroid.x + this.xJitter;
        const baseY = treeSineY(host.centroid.x) + this.s * 0.35;
        nt_drawTree(baseX, baseY, this.trunkLen, this.trunkThick, this.angle, 0, false);
    }
}

// ===== Willow constants (uses same NT branching but swaps the tip render) =====
const WIL = {
    TIP_MIN: NT.MIN_LEN,           // when to switch to wisps (same threshold as NT)
    SIDE_DROOP_CHANCE: 0.18,       // occasional side wisps mid-branch
    STRANDS_MIN: 9,                // per tip
    STRANDS_MAX: 18,
    WAVY_MIN: 0.045,               // *s multiplier for lateral wiggle
    WAVY_MAX: 0.10,
    LEN_MINF: 0.55,                // tip length ~ s * [LEN_MINF, LEN_MAXF]
    LEN_MAXF: 1.15,
    SEGMENTS: 7,                   // polyline resolution per strand
};

// draw a bundle of drooping strands starting at (ax, ay)
function wt_wisps(ax, ay, s) {
    const n = int(random(WIL.STRANDS_MIN, WIL.STRANDS_MAX + 1));
    for (let i = 0; i < n; i++) {
        const len = s * random(WIL.LEN_MINF, WIL.LEN_MAXF);
        const wav = s * random(WIL.WAVY_MIN, WIL.WAVY_MAX);
        const off = (random() - 0.5) * s * 0.08;       // small lateral offset
        const phase = random(TAU);
        const th0 = max(1, s * random(0.018, 0.028));  // start thickness
        const th1 = max(0.6, th0 * 0.42);              // tip thickness
        const greens = ['#6FA05A', '#86B77A', '#B6D68A'];
        const baseCol = color(random(greens));
        baseCol.setAlpha(160 + random(60));

        let px = ax + off, py = ay;
        for (let j = 1; j <= WIL.SEGMENTS; j++) {
            const t = j / WIL.SEGMENTS;
            const ny = ay + t * len;
            const damp = 1 - t * 0.85;
            const nx = ax + off + sin(t * PI + phase) * wav * damp;
            stroke(baseCol); strokeWeight(lerp(th0, th1, t)); line(px, py, nx, ny);
            px = nx; py = ny;
        }

        // tiny leaf tip
        noStroke(); const tipCol = color(red(baseCol), green(baseCol), blue(baseCol), 170);
        ellipse(px, py + s * 0.01, s * 0.04, s * 0.02);
    }
}

// same structure as nt_drawTree, but tips call wt_wisps(...)
function wt_drawTree(x, y, len, th, angDeg, d, s) {
    const ang = radians(angDeg + nt_poseJitter(x, y, d));
    const sway = map(noise(x * 0.003, y * 0.003), 0, 1, -PI / 10, PI / 10);
    const k = constrain(len * 0.35, 12, 60);

    const x1 = x, y1 = y;
    const x2 = x + cos(ang + sway * 0.35) * k, y2 = y + sin(ang + sway * 0.35) * k;
    const x3 = x + cos(ang - sway * 0.25) * k * 1.4, y3 = y + sin(ang - sway * 0.25) * k * 1.4;
    const x4 = x + cos(ang) * len, y4 = y + sin(ang) * len;

    // draw branch with light bark texture
    stroke(102, 78, 62); strokeWeight(th); noFill();
    nt_barkTextureAlongBezier(x1, y1, x2, y2, x3, y3, x4, y4, th);

    if (len < WIL.TIP_MIN) { wt_wisps(x4, y4, s); return; }

    // occasional side droops mid-branch
    if (random() < WIL.SIDE_DROOP_CHANCE) {
        const t = random(0.35, 0.75);
        const p = nt_bezierPoint2D(x1, y1, x2, y2, x3, y3, x4, y4, t);
        wt_wisps(p.x, p.y, s * random(0.6, 0.9));
    }

    // recurse children
    const kids = nt_childrenCount(d);
    for (let i = 0; i < kids; i++) {
        const clen = len * NT.LEN_DECAY * random(0.92, 1.08);
        const cth = max(1, th * NT.THICK_DECAY * random(0.92, 1.06));
        const spread = random(NT.ANGLE_MIN, NT.ANGLE_MAX) * (i % 2 === 0 ? 1 : -1);
        const bias = map(d, 0, 12, 0, 14);
        const cAng = degrees(ang) + spread + random(-6, 6) - bias;
        const t = random(0.45, 0.85);
        const p = nt_bezierPoint2D(x1, y1, x2, y2, x3, y3, x4, y4, t);
        wt_drawTree(p.x, p.y, clen, cth, cAng, d + 1, s);
    }
}

// ===== Class: WillowTree (same API & seeding pattern as NormalTree) =====
class WillowTree {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx; this.s = s;
        this.trunkLen = s * random(1.05, 1.55);
        this.trunkThick = max(2, s * 0.10);
        this.angle = -90 + random(-4, 4);
        this.xJitter = random(-this.s * 0.05, this.s * 0.05);
        this.seed = (SEED ^ (polyIdx * 2654435761)) >>> 0; // stable per tree
    }
    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        randomSeed(this.seed); noiseSeed(this.seed);   // lock style
        const baseX = host.centroid.x + this.xJitter;
        const baseY = treeSineY(host.centroid.x) + this.s * 0.35;

        // trunk shadow (soft)
        noStroke(); fill(0, 0, 0, 28);
        ellipse(baseX, baseY - 1, this.s * 0.5, max(4, this.trunkThick * 1.4));

        // draw the recursive willow
        wt_drawTree(baseX, baseY, this.trunkLen, this.trunkThick, this.angle, 0, this.s);
    }
}



// Plant for '.' — rides TREE sine, generative, optional branching, always has tip flowers
class PlantCluster {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx;
        this.s = s;

        // height + shape
        this.scale = PLANT_HEIGHT_JITTER_MIN + Math.random() * (PLANT_HEIGHT_JITTER_MAX - PLANT_HEIGHT_JITTER_MIN);
        this.totalH = s * PLANT_HEIGHT_FACTOR * this.scale;
        this.bendiness = Math.random();
        this.stemH = this.totalH * (0.8 + Math.random() * 0.2);
        this.stemW = this.totalH * (0.02 + this.bendiness * 0.18);
        this.c1xMul = 0.5 + Math.random();
        this.c2xMul = 0.5 + Math.random();

        // split at top 1/3, 1/2, or 2/3, maybe no branches (~30%)
        this.splitT = [2 / 3, 1 / 2, 1 / 3][Math.floor(Math.random() * 3)];
        this.hasBranches = Math.random() > NO_BRANCH_PROB;

        // leaves (lime), with absolute angle biased upward/horizontal
        this.leaves = Array.from({ length: Math.random() < 0.5 ? 1 : 2 }, () => ({
            t: 0.35 + Math.random() * 0.45,
            size: this.totalH * (0.18 + Math.random() * 0.12),
            absAngle: sampleLeafAngle()
        }));

        // branches (if any), each with guaranteed tip bloom + 1–3 more blooms
        const makeBranch = (side) => {
            const blooms = 1 + Math.floor(Math.random() * 3); // extra blooms
            const branch = {
                side,
                hFrac: 0.35 + Math.random() * 0.45,
                endDxMul: 1.4 + Math.random() * 2.2,
                dx1Mul: 0.8 + Math.random() * 1.6,
                dx2Mul: 1.2 + Math.random() * 2.2,
                cp1Yf: 0.15 + Math.random() * 0.25,
                cp2Yf: 0.45 + Math.random() * 0.35,
                flowers: []
            };
            // tip bloom at the branch tip
            branch.flowers.push({ ...makeFlowerDef(this.totalH), alongN: 0, alongT: 0 });
            // extra jitters
            for (let i = 0; i < blooms; i++) {
                const f = makeFlowerDef(this.totalH);
                const alongN = (Math.random() - 0.5) * this.totalH * 0.12;    // sideways
                const alongT = - (0.02 + Math.random() * 0.18) * this.totalH; // back along tangent
                branch.flowers.push({ ...f, alongN, alongT });
            }
            return branch;
        };
        this.branches = this.hasBranches ? [makeBranch(-1), makeBranch(1)] : [];

        // main stem tip flowers (always). 1–2 if branched, else 1–3
        const nTip = this.hasBranches ? (1 + Math.floor(Math.random() * 2)) : (1 + Math.floor(Math.random() * 3));
        this.stemTipFlowers = Array.from({ length: nTip }, () => {
            const f = makeFlowerDef(this.totalH);
            return { ...f, dx: (Math.random() - 0.5) * this.totalH * 0.08, dy: (Math.random() - 0.5) * this.totalH * 0.06 };
        });
    }

    render() {
        const host = polys[this.polyIdx]; if (!host) return;

        // anchor at tree sine
        const x1 = host.centroid.x;
        const y1 = treeSineY(x1) + this.s * 0.35;
        const x4 = x1, y4 = y1 - this.stemH;
        const x2 = x1 + this.stemW * this.c1xMul, y2 = y1 - this.stemH * 0.30;
        const x3 = x1 - this.stemW * this.c2xMul, y3 = y1 - this.stemH * 0.70;

        // lime stem with halo
        const halo = color(STEM_LIME); halo.setAlpha(64);
        stroke(halo); strokeWeight(Math.max(2, this.totalH * 0.015)); noFill();
        bezier(x1, y1, x2, y2, x3, y3, x4, y4);
        const core = color(STEM_LIME); core.setAlpha(255);
        stroke(core); strokeWeight(Math.max(1.5, this.totalH * 0.008));
        bezier(x1, y1, x2, y2, x3, y3, x4, y4);

        // leaves with absolute (cached) orientation
        for (const Lf of this.leaves) {
            const lpx = bezierPoint(x1, x2, x3, x4, Lf.t);
            const lpy = bezierPoint(y1, y2, y3, y4, Lf.t);
            push(); translate(lpx, lpy); rotate(Lf.absAngle);
            noStroke(); fill(STEM_LIME);
            beginShape();
            vertex(0, 0);
            bezierVertex(Lf.size * 0.35, -Lf.size * 0.08, Lf.size * 0.35, -Lf.size * 0.9, 0, -Lf.size * 1.5);
            bezierVertex(-Lf.size * 0.35, -Lf.size * 0.9, -Lf.size * 0.35, -Lf.size * 0.08, 0, 0);
            endShape(CLOSE);
            stroke(0, 80); strokeWeight(Math.max(1, Lf.size * 0.02));
            line(0, -Lf.size * 1.45, 0, -Lf.size * 0.1);
            pop();
        }

        // main stem tip flowers (always)
        const tipX = x4, tipY = y4 - this.totalH * 0.02;
        for (const f of this.stemTipFlowers) {
            const fx = tipX + f.dx, fy = tipY + f.dy;
            noStroke(); fill(f.petalCol);
            for (let i = 0; i < f.petals; i++) {
                const a = TWO_PI * i / f.petals;
                const px = fx + Math.cos(a) * f.petalLen * 0.45;
                const py = fy + Math.sin(a) * f.petalLen * 0.45;
                push(); translate(px, py); rotate(a);
                beginShape();
                const w = f.petalWid, h = f.petalLen, r = f.roundness;
                vertex(0, -h * 0.5);
                bezierVertex(w * r, -h * 0.5, w * 0.5, -h * r, w * 0.5, 0);
                bezierVertex(w * 0.5, h * r, w * r, h * 0.5, 0, h * 0.5);
                bezierVertex(-w * r, h * 0.5, -w * 0.5, h * r, -w * 0.5, 0);
                bezierVertex(-w * 0.5, -h * r, -w * r, -h * 0.5, 0, -h * 0.5);
                endShape(CLOSE);
                pop();
            }
            fill(f.centerCol); circle(fx, fy, Math.max(2, f.petalWid * 0.9));
        }

        // optional branches
        if (this.branches.length) {
            const sx = bezierPoint(x1, x2, x3, x4, this.splitT);
            const sy = bezierPoint(y1, y2, y3, y4, this.splitT);
            for (const br of this.branches) {
                const side = br.side;
                const bx1 = sx, by1 = sy;
                const bx4 = sx + side * this.stemW * br.endDxMul;
                const by4 = sy - this.stemH * br.hFrac;
                const bx2 = sx + side * this.stemW * br.dx1Mul;
                const by2 = sy - this.stemH * br.cp1Yf;
                const bx3 = sx + side * this.stemW * br.dx2Mul;
                const by3 = sy - this.stemH * br.cp2Yf;

                const haloB = color(STEM_LIME); haloB.setAlpha(64);
                stroke(haloB); strokeWeight(Math.max(2, this.totalH * 0.015)); noFill();
                bezier(bx1, by1, bx2, by2, bx3, by3, bx4, by4);
                const coreB = color(STEM_LIME); coreB.setAlpha(255);
                stroke(coreB); strokeWeight(Math.max(1.5, this.totalH * 0.008));
                bezier(bx1, by1, bx2, by2, bx3, by3, bx4, by4);

                // orientation at tip for offsets
                const tx = bezierTangent(bx1, bx2, bx3, bx4, 1), ty = bezierTangent(by1, by2, by3, by4, 1);
                const Lm = Math.max(1e-6, Math.hypot(tx, ty));
                const tUx = tx / Lm, tUy = ty / Lm, nUx = -tUy, nUy = tUx;

                const headBaseX = bx4, headBaseY = by4 - this.totalH * 0.02;
                for (const f of br.flowers) {
                    const fx = headBaseX + nUx * f.alongN + tUx * f.alongT;
                    const fy = headBaseY + nUy * f.alongN + tUy * f.alongT;
                    noStroke(); fill(f.petalCol);
                    for (let i = 0; i < f.petals; i++) {
                        const a = TWO_PI * i / f.petals;
                        const px = fx + Math.cos(a) * f.petalLen * 0.45;
                        const py = fy + Math.sin(a) * f.petalLen * 0.45;
                        push(); translate(px, py); rotate(a);
                        beginShape();
                        const w = f.petalWid, h = f.petalLen, r = f.roundness;
                        vertex(0, -h * 0.5);
                        bezierVertex(w * r, -h * 0.5, w * 0.5, -h * r, w * 0.5, 0);
                        bezierVertex(w * 0.5, h * r, w * r, h * 0.5, 0, h * 0.5);
                        bezierVertex(-w * r, h * 0.5, -w * 0.5, h * r, -w * 0.5, 0);
                        bezierVertex(-w * 0.5, -h * r, -w * r, -h * 0.5, 0, -h * 0.5);
                        endShape(CLOSE);
                        pop();
                    }
                    fill(f.centerCol); circle(fx, fy, Math.max(2, f.petalWid * 0.9));
                }
            }
        }
    }
}

// =========================
// Large Lake '@' and Sandpit '#'
// =========================
class Lake {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx; this.s = s;
        // wide, soft blob
        this.rx = s * (1.8 + Math.random() * 0.9);   // horizontal radius
        this.ry = s * (0.65 + Math.random() * 0.25); // vertical radius
        const N = 48;
        this.pts = [];
        for (let i = 0; i < N; i++) {
            const a = i * TWO_PI / N;
            const jig = 0.85 + Math.random() * 0.3; // 0.85–1.15
            this.pts.push({ x: Math.cos(a) * this.rx * jig, y: Math.sin(a) * this.ry * jig });
        }
        // ripples (cached)
        const k = 2 + Math.floor(Math.random() * 3); // 2–4
        this.ripples = Array.from({ length: k }, (_, i) => ({
            sx: 0.5 + i * 0.17 + Math.random() * 0.08,
            sy: 0.5 + i * 0.17 + Math.random() * 0.08,
            rot: (Math.random() - 0.5) * 0.4,
            w: 1 + Math.random() * 1.2
        }));
    }
    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const cx = host.centroid.x;
        const cy = sineY(cx) + this.s * 0.6; // sit under the polygon wave

        const ctx = drawingContext;
        // clip to organic lake shape
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx + this.pts[0].x, cy + this.pts[0].y);
        for (let i = 1; i < this.pts.length; i++) ctx.lineTo(cx + this.pts[i].x, cy + this.pts[i].y);
        ctx.closePath();
        ctx.clip();
        // water gradient
        const g = ctx.createRadialGradient(cx - this.rx * 0.2, cy - this.ry * 0.3, Math.min(this.rx, this.ry) * 0.2, cx, cy, Math.max(this.rx, this.ry));
        g.addColorStop(0, 'rgba(160,205,246,0.95)'); // #A0CDF6
        g.addColorStop(1, 'rgba(86,120,254,0.95)');  // #5678FE
        ctx.fillStyle = g;
        ctx.fillRect(cx - this.rx - 4, cy - this.ry - 4, this.rx * 2 + 8, this.ry * 2 + 8);
        // ripples
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        for (const r of this.ripples) {
            ctx.lineWidth = r.w;
            ctx.beginPath();
            ctx.ellipse(cx, cy, this.rx * r.sx, this.ry * r.sy, r.rot, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
        // subtle shoreline
        noFill(); stroke(255, 60); strokeWeight(1);
        beginShape();
        for (const p of this.pts) vertex(cx + p.x, cy + p.y);
        endShape(CLOSE);
    }
}

class Sandpit {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx; this.s = s;
        this.rx = s * (1.4 + Math.random() * 0.7);
        this.ry = s * (0.5 + Math.random() * 0.25);
        const N = 42;
        this.pts = [];
        for (let i = 0; i < N; i++) {
            const a = i * TWO_PI / N;
            const jig = 0.9 + Math.random() * 0.35; // a bit rougher edge
            this.pts.push({ x: Math.cos(a) * this.rx * jig, y: Math.sin(a) * this.ry * jig });
        }
        // sand speckles (cached positions inside ellipse)
        const dots = 60 + Math.floor(Math.random() * 80);
        this.specks = [];
        for (let i = 0; i < dots; i++) {
            const a = Math.random() * TWO_PI;
            const r = Math.sqrt(Math.random());
            const x = (this.rx * 0.9) * r * Math.cos(a);
            const y = (this.ry * 0.9) * r * Math.sin(a);
            const rad = 0.6 + Math.random() * 1.2;
            const alpha = 0.12 + Math.random() * 0.18;
            this.specks.push({ x, y, rad, alpha });
        }
    }
    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const cx = host.centroid.x;
        const cy = sineY(cx) + this.s * 0.58; // slightly under the row
        const ctx = drawingContext;
        // clip to pit
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx + this.pts[0].x, cy + this.pts[0].y);
        for (let i = 1; i < this.pts.length; i++) ctx.lineTo(cx + this.pts[i].x, cy + this.pts[i].y);
        ctx.closePath(); ctx.clip();
        // sand gradient
        const g = ctx.createRadialGradient(cx, cy - this.ry * 0.2, Math.min(this.rx, this.ry) * 0.2, cx, cy, Math.max(this.rx, this.ry));
        g.addColorStop(0, 'rgba(243,234,210,0.95)'); // light
        g.addColorStop(1, 'rgba(217,212,209,0.95)'); // #D9D4D1
        ctx.fillStyle = g;
        ctx.fillRect(cx - this.rx - 4, cy - this.ry - 4, this.rx * 2 + 8, this.ry * 2 + 8);
        // speckles
        for (const d of this.specks) {
            ctx.fillStyle = `rgba(0,0,0,${d.alpha})`;
            ctx.beginPath(); ctx.arc(cx + d.x, cy + d.y, d.rad, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
        // rim
        noFill(); stroke(0, 40); strokeWeight(1);
        beginShape(); for (const p of this.pts) vertex(cx + p.x, cy + p.y); endShape(CLOSE);
    }
}


// Vertical River '%' — centerline meanders around the host polygon's X,
// and is calibrated so at y = sineY(host.centroid.x) the centerline passes
// exactly through (host.centroid.x, that y).

class River {
    constructor(polyIdx, tilt = 'auto') {
        this.polyIdx = polyIdx;
        this.layer = 0; // background layer if you render in layers

        // cached randomness (stable)
        this.widthBase = 80 + Math.random() * 70;
        this.widthVar = 40 + Math.random() * 40;
        this.ampX = 80 + Math.random() * 120;                // horizontal meander
        this.freq1 = 0.0025 + Math.random() * 0.0025;         // centerline noise freq
        this.freq2 = this.freq1 * (1.2 + Math.random() * 0.4);  // width noise freq
        this.off2 = Math.random() * 10000;                   // width phase
        this.ripples = 12 + Math.floor(Math.random() * 10);
        this.samples = 90;
        this.margin = 200;

        // tilt selection
        const sign = (tilt === 'left') ? -1 :
            (tilt === 'right') ? 1 :
                (tilt === 'straight') ? 0 :
                    ([-1, 0, 1])[Math.floor(Math.random() * 3)];   // 'auto'
        const mag = 0.05 + Math.random() * 0.12;                 // px shift per px of vertical (≈ 45–110px over full height)
        this.tiltSlope = sign * mag;                               // linear x shift vs. y

        // solved so noise(anchorY*freq1 + off1) ≈ 0.5 → xC ≈ baseX at anchorY
        this.off1 = null;
        this.baseX = null;
        this._anchorY = null;
    }

    _calibrate(anchorY) {
        const base = anchorY * this.freq1;
        let bestT = 0;
        let bestErr = Math.abs(noise(base) - 0.5);
        let step = 1.0;
        for (let pass = 0; pass < 3; pass++) {
            const range = 200;
            for (let t = -range; t <= range; t += step) {
                const err = Math.abs(noise(base + t) - 0.5);
                if (err < bestErr) { bestErr = err; bestT = t; }
                if (bestErr < 1e-3) break;
            }
            step *= 0.2; // refine
        }
        this.off1 = bestT;
        this._anchorY = anchorY;
    }

    render() {
        const host = polys[this.polyIdx]; if (!host) return;

        const anchorX = host.centroid.x;
        const anchorY = sineY(anchorX);

        if (this.baseX === null || this.baseX !== anchorX) this.baseX = anchorX;
        if (this.off1 === null || this._anchorY !== anchorY) this._calibrate(anchorY);

        const N = this.samples, M = this.margin;
        const left = [], right = [];

        for (let i = 0; i <= N; i++) {
            const ty = i / N;
            const y0 = ty * (height + 2 * M) - M;

            const offset = (noise(y0 * this.freq1 + this.off1) - 0.5) * 2 * this.ampX;
            const w = this.widthBase + (noise(y0 * this.freq2 + this.off2) - 0.5) * 2 * this.widthVar;

            // tilt pushes the river left/right linearly with height, pivoting around anchorY
            const xC = this.baseX + this.tiltSlope * (y0 - anchorY) + offset;

            left.push({ x: xC - w * 0.5, y: y0 });
            right.push({ x: xC + w * 0.5, y: y0 });
        }

        const ctx = drawingContext;
        ctx.save();

        // clip to river polygon
        ctx.beginPath();
        ctx.moveTo(left[0].x, left[0].y);
        for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
        for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
        ctx.closePath();
        ctx.clip();

        // vertical water gradient
        const g = ctx.createLinearGradient(0, -M, 0, height + M);
        g.addColorStop(0, 'rgba(160,205,246,0.95)'); // #A0CDF6
        g.addColorStop(1, 'rgba(86,120,254,0.95)');  // #5678FE
        ctx.fillStyle = g;
        ctx.fillRect(-400, -M - 40, Math.max(800, width + 800), height + 2 * M + 80);

        // flow lines
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        for (let i = 0; i < this.ripples; i++) {
            const t = (i + 1) / (this.ripples + 1);
            ctx.beginPath();
            for (let s = 0; s < left.length; s++) {
                const y = left[s].y;
                const x = left[s].x * (1 - t) + right[s].x * t;
                if (s === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.stroke();
        }

        ctx.restore();

        // shores outline
        noFill(); stroke(255, 80); strokeWeight(1);
        beginShape();
        for (const p of left) vertex(p.x, p.y);
        for (let i = right.length - 1; i >= 0; i--) vertex(right[i].x, right[i].y);
        endShape(CLOSE);
    }
}

// ^  MOUNTAIN — sits on the tree sine at this slot's x
class Mountain {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx; this.s = s; this.layer = 1;

        // cached shape params (no flicker)
        this.w = s * (2.6 + random(0.9));     // base width
        this.h = s * (1.6 + random(1.0));     // height
        this.peakOffset = random(-this.w * 0.12, this.w * 0.12);

        // jagged slopes (relative points)
        const NL = 7 + floor(random(6));
        const NR = 7 + floor(random(6));
        this.leftPts = [];
        for (let i = 0; i < NL; i++) {
            const t = i / (NL - 1);
            const x = -this.w / 2 + t * (this.w / 2 + this.peakOffset);
            const y = 0 - t * this.h - random(0, this.s * 0.06) * (1 - t);
            this.leftPts.push({ x, y });
        }
        this.rightPts = [];
        for (let i = 0; i < NR; i++) {
            const t = i / (NR - 1);
            const x = this.peakOffset + t * (this.w / 2 - this.peakOffset);
            const y = -this.h + t * this.h - random(0, this.s * 0.06) * t;
            this.rightPts.push({ x, y });
        }

        // snow cap (relative line with wavy lower edge)
        const capW = this.w * random(0.28, 0.44);
        const capH = this.h * random(0.18, 0.32);
        this.capPts = [];
        const capN = 6;
        for (let i = 0; i < capN; i++) {
            const t = i / (capN - 1);
            const xb = -capW / 2 + t * capW;
            const yb = -this.h + capH * 0.2 + (noise(i * 0.35) - 0.5) * capH * 0.2;
            this.capPts.push({ x: this.peakOffset + xb, y: yb });
        }

        // faint strata stripes
        this.stripes = Array.from({ length: 5 + floor(random(6)) }, () => ({
            ty: random(0.15, 0.85),
            jitter: random(-this.s * 0.04, this.s * 0.04)
        }));
    }

    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const cx = host.centroid.x;
        const baseY = treeSineY(cx) + this.s * 0.35; // same baseline as trees/plants

        // world-space outline
        const outline = [];
        for (const p of this.leftPts) outline.push({ x: cx + p.x, y: baseY + p.y });
        for (let i = this.rightPts.length - 1; i >= 0; i--) {
            const p = this.rightPts[i]; outline.push({ x: cx + p.x, y: baseY + p.y });
        }

        // clip + vertical rock gradient
        const ctx = drawingContext;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(outline[0].x, outline[0].y);
        for (let i = 1; i < outline.length; i++) ctx.lineTo(outline[i].x, outline[i].y);
        ctx.closePath();
        ctx.clip();

        const top = baseY - this.h, bot = baseY;
        const g = ctx.createLinearGradient(0, top, 0, bot);
        g.addColorStop(0, 'rgba(216,220,225,1)');
        g.addColorStop(1, 'rgba(142,122,104,1)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - this.w / 2 - 12, top - 12, this.w + 24, this.h + 24);

        // subtle strata
        ctx.strokeStyle = 'rgba(0,0,0,0.08)';
        ctx.lineWidth = 2;
        for (const s of this.stripes) {
            const y = top + s.ty * (bot - top) + s.jitter;
            ctx.beginPath(); ctx.moveTo(cx - this.w / 2, y); ctx.lineTo(cx + this.w / 2, y); ctx.stroke();
        }
        ctx.restore();

        // snow cap
        noStroke(); fill('#D9D4D1');
        beginShape();
        vertex(cx + this.peakOffset, baseY - this.h);
        for (const p of this.capPts) vertex(cx + p.x, baseY + p.y);
        endShape(CLOSE);

        // rim
        noFill(); stroke(0, 60); strokeWeight(1);
        beginShape();
        for (const p of this.leftPts) vertex(cx + p.x, baseY + p.y);
        for (let i = this.rightPts.length - 1; i >= 0; i--) { const p = this.rightPts[i]; vertex(cx + p.x, baseY + p.y); }
        endShape(CLOSE);
    }
}



// &  PARK BENCH — sits on the same tree sine baseline
class ParkBench {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx; this.s = s; this.layer = 1;

        this.width = s * (1.8 + random(0.8));
        this.depth = s * (0.55 + random(0.15));   // back height
        this.seatH = s * (0.5 + random(0.2));    // seat above ground
        this.legW = max(2, s * 0.08);
        this.slatCountSeat = 3 + floor(random(3)); // 3–5
        this.slatCountBack = 2 + floor(random(3)); // 2–4
        this.tilt = radians(random(-6, 6));

        const woods = ['#BE5D30', '#BAB7B2', '#FE6C45'];
        this.woodFill = color(random(woods));
        this.metal = color(60, 60, 60);
    }

    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const cx = host.centroid.x;
        const groundY = treeSineY(cx) + this.s * 0.35;

        push();
        translate(cx, groundY);
        rotate(this.tilt);

        const w = this.width;
        const seatY = -this.seatH;
        const backH = this.depth;

        // legs
        stroke(this.metal); strokeWeight(this.legW);
        line(-w * 0.36, 0, -w * 0.36, seatY);
        line(w * 0.36, 0, w * 0.36, seatY);

        // seat slats
        noStroke(); fill(this.woodFill);
        const seatTh = this.s * 0.08;
        rectMode(CENTER);
        for (let i = 0; i < this.slatCountSeat; i++) {
            const y = seatY - seatTh * 1.2 * i;
            rect(0, y, w * 0.8, seatTh, seatTh * 0.5);
        }

        // back posts
        stroke(this.metal); strokeWeight(this.legW * 0.9);
        line(-w * 0.38, seatY, -w * 0.38, seatY - backH);
        line(w * 0.38, seatY, w * 0.38, seatY - backH);

        // back slats
        noStroke(); fill(this.woodFill);
        const backTh = this.s * 0.07;
        for (let i = 0; i < this.slatCountBack; i++) {
            const y = seatY - backH + (i + 1) * (backH / (this.slatCountBack + 1));
            rect(0, y, w * 0.85, backTh, backTh * 0.5);
        }

        // small arm rests
        stroke(this.metal); strokeWeight(this.legW * 0.8);
        line(-w * 0.38, seatY - backH * 0.3, -w * 0.36, seatY - backH * 0.05);
        line(w * 0.38, seatY - backH * 0.3, w * 0.36, seatY - backH * 0.05);

        pop();
    }
}


// *  DRAGONFLY CLUSTER — 2–3 dragonflies anchored to the tree sine at this slot
class DragonflyCluster {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx;
        this.s = s;
        this.layer = 2; // draw above terrain/polys

        const count = 2 + Math.floor(Math.random() * 2); // 2–3
        const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

        this.flies = [];
        for (let i = 0; i < count; i++) {
            const scale = 0.65 + Math.random() * 0.55;       // size variation
            const bodyL = s * (0.8 * scale);                 // body length
            const bodyT = Math.max(1.5, s * 0.04 * scale);   // body thickness
            const dx = (Math.random() - 0.5) * s * 1.4;      // x offset from anchor
            const dy = -s * (0.6 + Math.random() * 0.8);     // above anchor
            const ang = (Math.random() - 0.5) * 0.9;         // orientation

            // colors (cached)
            const bodyCol = color(pick(letterColors));
            const eyeCol = color('#D9D4D1');
            const wingCol = color('#A0CDF6'); wingCol.setAlpha(120); // translucent blue

            // wing geometry
            const foreLen = bodyL * (0.55 + Math.random() * 0.15);
            const hindLen = bodyL * (0.44 + Math.random() * 0.12);
            const foreWid = foreLen * (0.38 + Math.random() * 0.12);
            const hindWid = hindLen * (0.42 + Math.random() * 0.14);
            const spread = 0.9 + Math.random() * 0.5;       // wing open angle factor

            this.flies.push({
                dx, dy, ang, bodyL, bodyT, bodyCol, eyeCol, wingCol,
                foreLen, hindLen, foreWid, hindWid, spread
            });
        }
    }

    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const ax = host.centroid.x;
        const ay = treeSineY(ax); // same curve as trees/plants

        for (const f of this.flies) {
            push();
            translate(ax + f.dx, ay + f.dy);
            rotate(f.ang);

            // wings (two pairs)
            noStroke(); fill(f.wingCol);
            // left fore
            push(); rotate(-f.spread * 0.55);
            ellipse(-f.foreLen * 0.5, -f.bodyT * 0.2, f.foreLen, f.foreWid);
            pop();
            // right fore
            push(); rotate(f.spread * 0.55);
            ellipse(f.foreLen * 0.5, -f.bodyT * 0.2, f.foreLen, f.foreWid);
            pop();
            // left hind
            push(); rotate(-f.spread * 0.95);
            ellipse(-f.hindLen * 0.55, f.bodyT * 0.1, f.hindLen, f.hindWid);
            pop();
            // right hind
            push(); rotate(f.spread * 0.95);
            ellipse(f.hindLen * 0.55, f.bodyT * 0.1, f.hindLen, f.hindWid);
            pop();

            // body (thorax + abdomen segments)
            noFill(); stroke(f.bodyCol); strokeWeight(f.bodyT);
            line(0, 0, 0, f.bodyL * 0.55);                    // abdomen line
            noStroke(); fill(f.bodyCol);
            ellipse(0, 0, f.bodyT * 1.6, f.bodyT * 1.6);      // thorax
            // tiny tail tip
            noStroke(); fill(f.bodyCol);
            ellipse(0, f.bodyL * 0.58, f.bodyT * 0.9, f.bodyT * 0.9);

            // head + eyes
            fill(f.bodyCol);
            ellipse(0, -f.bodyT * 0.9, f.bodyT * 1.2, f.bodyT * 1.2);
            fill(f.eyeCol);
            ellipse(-f.bodyT * 0.35, -f.bodyT * 1.0, f.bodyT * 0.35, f.bodyT * 0.35);
            ellipse(f.bodyT * 0.35, -f.bodyT * 1.0, f.bodyT * 0.35, f.bodyT * 0.35);

            pop();
        }
    }
}


// Curved walkway on the tree/flower sine between two x's.
// Start with "(", it grows while open; close with ")".
// Drawn as a soft tan band with subtle edges.
class Pathway {
    constructor(startPolyIdx) {
        this.tag = 'pathway';
        this.layer = 1;                 // draw with other foreground motifs
        this.startIdx = startPolyIdx;   // polygon index where "(" was typed
        this.endIdx = null;           // set when ")" is typed
        this.open = true;

        // visual params (stable / no flicker)
        this.width = Math.max(14, L.slot * 0.22);         // band width in px
        this.fillRGBA = 'rgba(201,179,141,0.95)';         // warm path color
        this.edgeRGBA = 'rgba(0,0,0,0.14)';               // faint rim
    }

    // world X helpers
    _xFor(idx) { return polys[idx] ? polys[idx].centroid.x : null; }

    // current start/end world x
    _startX() { return this._xFor(this.startIdx) ?? 0; }
    _endX() {
        if (!this.open) return this._xFor(this.endIdx) ?? this._startX();
        // while open, extend to the most recent glyph position (cursor-1), or cursor fallback
        const i = Math.max(0, cursor - 1);
        return this._xFor(i) ?? this._xFor(cursor) ?? this._startX();
    }

    // close the path at a polygon index (on ")")
    close(endPolyIdx) {
        this.endIdx = endPolyIdx;
        this.open = false;
    }

    render() {
        const x0raw = this._startX();
        const x1raw = this._endX();
        if (x0raw == null || x1raw == null || x0raw === x1raw) return;

        const x0 = Math.min(x0raw, x1raw);
        const x1 = Math.max(x0raw, x1raw);
        const step = 10; // px along x

        // analytic derivative for the tree sine
        const basePoly = height * ROW_BASELINE_F;
        const baseTree = basePoly - height * TREE_SINE.offsetF;
        const A = height * TREE_SINE.ampF;
        const k = TWO_PI / Math.max(1, TREE_SINE.wavelengthPx);
        const ph = TREE_SINE.phase;
        const yAt = (x) => baseTree + A * Math.sin(k * x + ph);
        const dydx = (x) => A * k * Math.cos(k * x + ph);

        const left = [], right = [];
        const N = Math.max(2, Math.floor((x1 - x0) / step));
        for (let i = 0; i <= N; i++) {
            const x = lerp(x0, x1, i / N);
            const y = yAt(x);
            const s = dydx(x);
            const invLen = 1 / Math.sqrt(1 + s * s);
            const tUx = invLen, tUy = s * invLen;     // tangent unit
            const nUx = -tUy, nUy = tUx;            // normal unit

            left.push({ x: x - nUx * (this.width / 2), y: y - nUy * (this.width / 2) });
            right.push({ x: x + nUx * (this.width / 2), y: y + nUy * (this.width / 2) });
        }

        // fill band
        const ctx = drawingContext;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(left[0].x, left[0].y);
        for (let i = 1; i < left.length; i++) ctx.lineTo(left[i].x, left[i].y);
        for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
        ctx.closePath();
        ctx.fillStyle = this.fillRGBA;
        ctx.fill();
        ctx.restore();

        // soft edges
        noFill(); stroke(this.edgeRGBA); strokeWeight(1.5);
        beginShape(); for (const p of left) vertex(p.x, p.y); endShape();
        beginShape(); for (const p of right) vertex(p.x, p.y); endShape();

        // tiny center dashes (handmade, not lineDash)
        stroke('rgba(255,255,255,0.20)'); strokeWeight(2);
        for (let i = 0; i < left.length - 1; i += 3) {
            const xA = (left[i].x + right[i].x) * 0.5;
            const yA = (left[i].y + right[i].y) * 0.5;
            const xB = (left[i + 1].x + right[i + 1].x) * 0.5;
            const yB = (left[i + 1].y + right[i + 1].y) * 0.5;
            line(xA, yA, xB, yB);
        }
    }
}

// Classical column (Doric-ish), anchored on the tree/flower sine.
class Column {
    constructor(polyIdx, s, isPendingPair = false) {
        this.tag = 'column';
        this.layer = 2;
        this.polyIdx = polyIdx;
        this.s = s;
        this.isPendingPair = isPendingPair; // true when created by '{' awaiting a matching '}'
        this.hidden = false;                // set to true if paired into an Arch

        // proportions (cached)
        this.shaftW = s * (0.34 + Math.random() * 0.10);
        this.height = s * (2.2 + Math.random() * 0.6);
        this.baseH = s * 0.22;
        this.capH = s * 0.26;
        this.flutes = 7 + Math.floor(Math.random() * 4); // 7–10
        this.fluteW = Math.max(1, this.shaftW * 0.07);
        this.stoneLT = color('#D9D4D1');
        this.stoneDK = color('#BAB7B2');
        this.edgeCol = color(0, 0, 0, 60);
    }

    render() {
        if (this.hidden) return;
        const host = polys[this.polyIdx]; if (!host) return;
        const x = host.centroid.x;
        const ground = treeSineY(x) + this.s * 0.35;

        const w = this.shaftW;
        const h = this.height;
        const baseH = this.baseH, capH = this.capH;
        const shaftH = h - baseH - capH;

        // base (two plinths)
        noStroke(); fill(this.stoneDK);
        rectMode(CENTER);
        rect(x, ground - baseH * 0.5, w * 1.25, baseH * 0.6, baseH * 0.2);
        fill(this.stoneLT);
        rect(x, ground - baseH * 0.95, w * 1.05, baseH * 0.6, baseH * 0.2);

        // shaft
        fill(this.stoneLT);
        rect(x, ground - baseH - shaftH * 0.5, w, shaftH);

        // flutes (simple alternating light/dark lines)
        stroke(this.edgeCol); strokeWeight(1);
        const leftX = x - w * 0.5, rightX = x + w * 0.5, topY = ground - baseH - shaftH;
        for (let i = 1; i <= this.flutes; i++) {
            const t = i / (this.flutes + 1);
            const fx = lerp(leftX, rightX, t);
            stroke(0, 0, 0, i % 2 ? 28 : 60);
            line(fx, ground - baseH, fx, topY);
        }

        // capital: abacus + echinus
        noStroke(); fill(this.stoneLT);
        rect(x, topY - capH * 0.35, w * 1.18, capH * 0.35, capH * 0.12); // abacus
        fill(this.stoneDK);
        beginShape();                                             // echinus (gentle bulge)
        vertex(x - w * 0.58, topY - capH * 0.35);
        bezierVertex(x - w * 0.58, topY - capH * 0.05, x - w * 0.34, topY, x, topY);
        bezierVertex(x + w * 0.34, topY, x + w * 0.58, topY - capH * 0.05, x + w * 0.58, topY - capH * 0.35);
        endShape(CLOSE);

        // outline
        noFill(); stroke(this.edgeCol); strokeWeight(1);
        rect(x, ground - baseH - shaftH * 0.5, w, shaftH);
    }
}


// Arch spanning two slots: draws BOTH columns (aligned to a common top) + a round arch.


// Decorative Arch spanning two slots.
// Draws aligned columns + imposts, dentilled band, wedge stones (voussoirs),
// keystone, and small rosettes along the intrados.
class Arch {
    constructor(leftIdx, rightIdx) {
        this.tag = 'arch';
        this.layer = 2;
        this.leftIdx = leftIdx;
        this.rightIdx = rightIdx;

        // palette
        this.stoneLT = color('#D9D4D1');
        this.stoneDK = color('#BAB7B2');
        this.edgeCol = color(0, 0, 0, 60);
        this.rimCol = color(255, 255, 255, 45);

        // ring details
        this.minStones = 13;                // voussoir count range
        this.maxStones = 17;
        this.archLift = 0.25;              // slight lift of ring center vs. entablature
        this.rosettes = 7;                 // intrados rosettes
    }

    render() {
        const Lp = polys[this.leftIdx], Rp = polys[this.rightIdx];
        if (!Lp || !Rp) return;

        const xL = Lp.centroid.x, xR = Rp.centroid.x;
        if (xR <= xL) return;

        const sL = Math.min(Lp.bbox.w, Lp.bbox.h);
        const sR = Math.min(Rp.bbox.w, Rp.bbox.h);
        const s = Math.min(sL, sR);

        // ground along tree sine
        const gL = treeSineY(xL) + s * 0.35;
        const gR = treeSineY(xR) + s * 0.35;

        // shared column geometry
        const shaftW = s * 0.40;
        const baseH = s * 0.22;
        const capH = s * 0.26;

        // choose entablature top and ring parameters
        const gap = xR - xL;
        const topY = Math.min(gL, gR) - s * (2.2 + 0.3);   // capital alignment
        const cx = (xL + xR) * 0.5;
        const R = gap * 0.5;
        const archTh = Math.max(6, s * 0.22);
        const extrR = R;
        const intrR = R - archTh;
        const cy = topY - archTh * this.archLift;       // slight lift

        // helper: draw one column up to topY
        const drawColumnTo = (x, groundY) => {
            const shaftH = (groundY - baseH) - (topY - capH);

            // bases
            noStroke(); fill(this.stoneDK);
            rectMode(CENTER);
            rect(x, groundY - baseH * 0.5, shaftW * 1.25, baseH * 0.6, baseH * 0.2);
            fill(this.stoneLT);
            rect(x, groundY - baseH * 0.95, shaftW * 1.05, baseH * 0.6, baseH * 0.2);

            // shaft
            fill(this.stoneLT);
            rect(x, groundY - baseH - shaftH * 0.5, shaftW, shaftH);

            // simple flutes
            stroke(this.edgeCol); strokeWeight(1);
            const leftX = x - shaftW * 0.5, rightX = x + shaftW * 0.5;
            for (let i = 1; i <= 9; i++) {
                const t = i / 10, fx = lerp(leftX, rightX, t);
                stroke(0, 0, 0, i % 2 ? 28 : 60);
                line(fx, groundY - baseH, fx, topY - capH);
            }

            // capital (abacus + echinus)
            noStroke(); fill(this.stoneLT);
            rect(x, topY - capH * 0.35, shaftW * 1.18, capH * 0.35, capH * 0.12);
            fill(this.stoneDK);
            beginShape();
            vertex(x - shaftW * 0.58, topY - capH * 0.35);
            bezierVertex(x - shaftW * 0.58, topY - capH * 0.05, x - shaftW * 0.34, topY, x, topY);
            bezierVertex(x + shaftW * 0.34, topY, x + shaftW * 0.58, topY - capH * 0.05, x + shaftW * 0.58, topY - capH * 0.35);
            endShape(CLOSE);

            // impost block (springer)
            noStroke(); fill(this.stoneDK);
            const impH = archTh * 0.7;
            rect(x, topY + impH * 0.5, shaftW * 1.05, impH, 3);

            // outlines
            noFill(); stroke(this.edgeCol); strokeWeight(1);
            rect(x, groundY - baseH - shaftH * 0.5, shaftW, shaftH);
        };

        // columns
        drawColumnTo(xL, gL);
        drawColumnTo(xR, gR);

        // ENTABLATURE BAND + DENTILS (above imposts)
        const bandY = topY + archTh * 0.9;
        const bandH = archTh * 0.3;
        noStroke(); fill(this.stoneLT);
        rectMode(CORNERS);
        rect(xL + shaftW * 0.2, bandY, xR - shaftW * 0.2, bandY + bandH);
        // dentils
        const dentW = Math.max(4, archTh * 0.35), dentG = dentW * 0.6;
        const startX = xL + shaftW * 0.25 + dentG * 0.5;
        const endX = xR - shaftW * 0.25 - dentG * 0.5;
        fill(this.stoneDK);
        for (let x = startX; x < endX; x += dentW + dentG) {
            rect(x, bandY - dentW * 0.2, x + dentW, bandY + bandH + dentW * 0.2, 2);
        }

        // VOUSSOIRS (wedge stones) along the ring
        const stones = floor(random(this.minStones, this.maxStones + 1)); // inclusive
        const a0 = Math.PI;  // left spring
        const a1 = 0;        // right spring
        const dA = (a1 - a0) / stones;

        noStroke();
        for (let i = 0; i < stones; i++) {
            const t0 = a0 + i * dA;
            const t1 = t0 + dA;

            // wedge polygon (extrados -> intrados)
            beginShape();
            fill(i === floor(stones / 2) ? this.stoneDK : (i % 2 ? this.stoneLT : this.stoneDK));
            vertex(cx + extrR * Math.cos(t0), cy + extrR * Math.sin(t0));
            vertex(cx + extrR * Math.cos(t1), cy + extrR * Math.sin(t1));
            vertex(cx + intrR * Math.cos(t1), cy + intrR * Math.sin(t1));
            vertex(cx + intrR * Math.cos(t0), cy + intrR * Math.sin(t0));
            endShape(CLOSE);

            // joint line
            stroke(this.edgeCol); strokeWeight(1); noFill();
            line(cx + intrR * Math.cos(t1), cy + intrR * Math.sin(t1),
                cx + extrR * Math.cos(t1), cy + extrR * Math.sin(t1));
            noStroke();
        }

        // extrados highlight + intrados rim
        noFill();
        stroke(255, 255, 255, 50); strokeWeight(1.5);
        arc(cx, cy, extrR * 2, extrR * 2, Math.PI, 0, OPEN);
        stroke(0, 0, 0, 40); strokeWeight(1);
        arc(cx, cy, intrR * 2, intrR * 2, Math.PI, 0, OPEN);

        // KEYSTONE (faceted block at apex)
        const midA = Math.PI * 0.5;
        const kW = Math.max(8, archTh * 0.8), kH = Math.max(10, archTh * 1.2);
        const kx = cx + (intrR + archTh * 0.5) * Math.cos(midA);
        const ky = cy + (intrR + archTh * 0.5) * Math.sin(midA);
        noStroke(); fill(this.stoneDK);
        beginShape();
        vertex(kx - kW * 0.6, ky - kH * 0.3);
        vertex(kx + kW * 0.6, ky - kH * 0.3);
        vertex(kx + kW * 0.45, ky + kH * 0.55);
        vertex(kx - kW * 0.45, ky + kH * 0.55);
        endShape(CLOSE);
        stroke(this.edgeCol); noFill(); strokeWeight(1);
        beginShape();
        vertex(kx - kW * 0.6, ky - kH * 0.3);
        vertex(kx + kW * 0.6, ky - kH * 0.3);
        vertex(kx + kW * 0.45, ky + kH * 0.55);
        vertex(kx - kW * 0.45, ky + kH * 0.55);
        endShape(CLOSE);

        // INTRADOS ROSETTES
        const rMid = (extrR + intrR) * 0.5;
        noStroke(); fill(this.rimCol);
        for (let i = 1; i < this.rosettes + 1; i++) {
            const t = i / (this.rosettes + 1);
            const ang = Math.PI * (1 - t); // from π to 0
            const rx = cx + rMid * Math.cos(ang);
            const ry = cy + rMid * Math.sin(ang);
            circle(rx, ry, Math.max(3, archTh * 0.25));
        }
    }
}


// +  GREENHOUSE — sits on the tree/flower sine at this slot's x
class Greenhouse {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx;
        this.s = s;
        this.layer = 2;

        // cached proportions (no flicker)
        this.w = s * (2.2 + Math.random() * 0.9);    // overall width
        this.h = s * (1.4 + Math.random() * 0.7);    // wall+roof height (above ground)
        this.baseH = Math.max(6, s * 0.16);          // small foundation
        this.roofH = this.h * (0.38 + Math.random() * 0.08);
        this.frameT = Math.max(2, s * 0.06);         // frame thickness
        this.cols = 4 + Math.floor(Math.random() * 3); // 4–6 vertical panes
        this.rows = 2 + Math.floor(Math.random() * 2); // 2–3 rows
        this.doorW = s * (0.42 + Math.random() * 0.1);
        this.doorH = this.h * (0.45 + Math.random() * 0.08);

        // colors (cached)
        this.frameCol = color('#D9D4D1');
        this.frameEdge = color(0, 0, 0, 60);
        this.glassTop = 'rgba(160,205,246,0.28)';   // #A0CDF6
        this.glassBot = 'rgba(255,255,255,0.18)';

        // simple interior plants (silhouettes), positions in local coords
        const potN = 2 + Math.floor(Math.random() * 2); // 2–3 clumps
        this.plants = [];
        for (let i = 0; i < potN; i++) {
            const px = (Math.random() * 0.7 - 0.35) * this.w;
            const ph = this.h * (0.18 + Math.random() * 0.15);
            const pw = this.w * (0.08 + Math.random() * 0.05);
            const col = color('#628C4D'); col.setAlpha(180);
            this.plants.push({ px, pw, ph, col });
        }

        // roof ribs positions (local x from center)
        const ribN = 3 + Math.floor(Math.random() * 3); // 3–5
        this.ribs = Array.from({ length: ribN }, () =>
            (Math.random() * 0.9 - 0.45) * (this.w * 0.9)
        );
    }

    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const cx = host.centroid.x;
        const ground = treeSineY(cx) + this.s * 0.35;

        push(); // <— contain all style/state changes below

        const wallH = this.h - this.roofH;
        const leftX = cx - this.w / 2, rightX = cx + this.w / 2;
        const wallTopY = ground - this.baseH - wallH;
        const ridgeY = ground - this.baseH - this.h;

        // foundation
        rectMode(CORNERS);
        noStroke(); fill(this.frameCol);
        rect(leftX, ground - this.baseH, rightX, ground - this.baseH + this.baseH * 0.5, this.baseH * 0.2);

        // walls (glass clip + gradient)
        const ctx = drawingContext;
        ctx.save();
        ctx.beginPath();
        ctx.rect(leftX, wallTopY, this.w, wallH);
        ctx.clip();
        const gWall = ctx.createLinearGradient(0, wallTopY, 0, wallTopY + wallH);
        gWall.addColorStop(0, this.glassTop);
        gWall.addColorStop(1, this.glassBot);
        ctx.fillStyle = gWall;
        ctx.fillRect(leftX - 2, wallTopY - 2, this.w + 4, wallH + 4);

        // interior plants (unchanged)
        for (const p of this.plants) {
            noStroke(); fill(p.col);
            const baseY = ground - this.baseH - Math.min(this.baseH * 0.9, this.frameT * 2);
            const topY = baseY - p.ph;
            const bx = cx + p.px;
            beginShape();
            vertex(bx - p.pw * 0.5, baseY);
            bezierVertex(bx - p.pw * 0.6, (baseY + topY) / 2, bx - p.pw * 0.25, topY, bx, topY - p.ph * 0.15);
            bezierVertex(bx + p.pw * 0.25, topY, bx + p.pw * 0.6, (baseY + topY) / 2, bx + p.pw * 0.5, baseY);
            endShape(CLOSE);
        }
        ctx.restore();

        // wall frame & muntins
        stroke(this.frameCol); strokeWeight(this.frameT); noFill();
        rectMode(CORNERS);
        rect(leftX, wallTopY, rightX, wallTopY + wallH);
        for (let i = 1; i <= this.cols - 1; i++) {
            const x = lerp(leftX, rightX, i / this.cols);
            line(x, wallTopY, x, wallTopY + wallH);
        }
        for (let r = 1; r <= this.rows; r++) {
            const y = wallTopY + r * (wallH / (this.rows + 1));
            line(leftX, y, rightX, y);
        }

        // door
        const doorX0 = cx - this.doorW / 2, doorX1 = cx + this.doorW / 2;
        const doorY1 = ground - this.baseH, doorY0 = doorY1 - this.doorH;
        stroke(this.frameCol); strokeWeight(this.frameT * 0.9);
        rect(doorX0, doorY0, doorX1, doorY1);
        const midX = (doorX0 + doorX1) / 2, midY = (doorY0 + doorY1) / 2;
        line(midX, doorY0, midX, doorY1);
        line(doorX0, midY, doorX1, midY);

        // roof (clip + gradient)
        const eaveY = wallTopY;
        const roofLeft = { x: leftX, y: eaveY };
        const roofRight = { x: rightX, y: eaveY };
        const ridge = { x: cx, y: ridgeY };

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(roofLeft.x, roofLeft.y);
        ctx.lineTo(ridge.x, ridge.y);
        ctx.lineTo(roofRight.x, roofRight.y);
        ctx.closePath();
        ctx.clip();
        const gRoof = ctx.createLinearGradient(0, ridge.y, 0, eaveY);
        gRoof.addColorStop(0, this.glassTop);
        gRoof.addColorStop(1, this.glassBot);
        ctx.fillStyle = gRoof;
        ctx.fillRect(leftX - 3, ridgeY - 3, this.w + 6, this.roofH + 6);
        ctx.restore();

        // roof frame & ribs
        stroke(this.frameCol); strokeWeight(this.frameT);
        line(roofLeft.x, roofLeft.y, ridge.x, ridge.y);
        line(roofRight.x, roofRight.y, ridge.x, ridge.y);
        line(roofLeft.x, roofLeft.y, roofRight.x, roofRight.y);
        stroke(this.frameCol); strokeWeight(this.frameT * 0.7);
        for (const rx of this.ribs) {
            const px = cx + rx;
            const t = constrain((px - leftX) / Math.max(1, this.w), 0, 1);
            const py = lerp(eaveY, ridge.y, 1 - Math.abs(0.5 - t) * 2);
            line(px, eaveY, lerp(px, ridge.x, 0.35), lerp(eaveY, ridge.y, 0.35));
        }

        // subtle outlines
        stroke(this.frameEdge); strokeWeight(1);
        rectMode(CORNERS);
        rect(leftX, wallTopY, rightX, wallTopY + wallH);

        pop(); // <— restore global style so the cursor box behaves
    }


}


// -  STONE SLAB — low, grounded rock sitting on the tree/flower sine
class StoneSlab {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx;
        this.s = s;
        this.layer = 1;

        // proportions (cached)
        this.w = s * (1.8 + Math.random() * 1.2);   // wide
        this.h = s * (0.22 + Math.random() * 0.20); // low
        this.round = 0.92 + Math.random() * 0.10;   // edge softness
        this.bottomFlat = 0.72 + Math.random() * 0.18; // how flat the base is

        // shape points in local coords (centered)
        const N = 28;
        this.pts = [];
        for (let i = 0; i < N; i++) {
            const a = (i / N) * TWO_PI;
            // base ellipse
            let x = Math.cos(a) * (this.w * 0.5);
            let y = Math.sin(a) * (this.h * 0.5);
            // jitter for organic edge
            const j = 1 - (Math.random() * 0.14);
            x *= j; y *= (j * this.round);
            // make the bottom flatter & slightly concave
            if (y > 0) {
                const t = y / (this.h * 0.5);
                y = lerp(y, this.h * 0.5, this.bottomFlat * t);
                x *= 1 - t * 0.05;
            }
            this.pts.push({ x, y });
        }

        // tiny surface specks (local)
        const speckN = 30 + Math.floor(Math.random() * 40);
        this.specks = [];
        for (let i = 0; i < speckN; i++) {
            const rx = (Math.random() * 2 - 1) * this.w * 0.42;
            const ry = (Math.random() * 2 - 1) * this.h * 0.38;
            if ((rx * rx) / (this.w * this.w * 0.25) + (ry * ry) / (this.h * this.h * 0.25) <= 1) {
                this.specks.push({ x: rx, y: ry, r: 0.6 + Math.random() * 1.2, a: 0.10 + Math.random() * 0.15 });
            }
        }

        // hairline cracks (0–2)
        const crackCount = Math.floor(Math.random() * 3);
        this.cracks = [];
        for (let c = 0; c < crackCount; c++) {
            const segs = 5 + Math.floor(Math.random() * 4);
            const path = [];
            let px = (Math.random() * 2 - 1) * this.w * 0.25;
            let py = -this.h * (0.15 + Math.random() * 0.25);
            for (let k = 0; k < segs; k++) {
                px += (Math.random() * 2 - 1) * (this.w * 0.10);
                py += (Math.random() * 2) * (this.h * 0.08);
                // clamp inside slab
                px = Math.max(-this.w * 0.45, Math.min(this.w * 0.45, px));
                py = Math.max(-this.h * 0.45, Math.min(this.h * 0.45, py));
                path.push({ x: px, y: py });
            }
            this.cracks.push(path);
        }
    }

    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const cx = host.centroid.x;
        const ground = treeSineY(cx) + this.s * 0.35;

        push();  // contain styles

        // contact shadow (on ground)
        noStroke();
        fill(0, 0, 0, 30);
        ellipse(cx, ground - 1, this.w * 0.9, Math.max(4, this.h * 0.35));

        // slab body (clip + gradient)
        const ctx = drawingContext;
        const cy = ground - this.h * 0.55; // keep it sitting low, close to ground
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx + this.pts[0].x, cy + this.pts[0].y);
        for (let i = 1; i < this.pts.length; i++) {
            const p = this.pts[i];
            ctx.lineTo(cx + p.x, cy + p.y);
        }
        ctx.closePath();
        ctx.clip();

        // stone gradient (top light to bottom darker)
        const g = ctx.createLinearGradient(cx, cy - this.h * 0.6, cx, cy + this.h * 0.6);
        g.addColorStop(0, 'rgba(232,229,224,1)'); // light stone
        g.addColorStop(1, 'rgba(186,183,178,1)'); // darker stone
        ctx.fillStyle = g;
        ctx.fillRect(cx - this.w, cy - this.h, this.w * 2, this.h * 2);

        // specks
        for (const d of this.specks) {
            ctx.fillStyle = `rgba(0,0,0,${d.a})`;
            ctx.beginPath();
            ctx.arc(cx + d.x, cy + d.y, d.r, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();

        // cracks (hairline)
        stroke(0, 0, 0, 60); strokeWeight(1); noFill();
        for (const path of this.cracks) {
            beginShape();
            for (const p of path) vertex(cx + p.x, cy + p.y);
            endShape();
        }

        // outer rim
        noFill(); stroke(0, 0, 0, 60); strokeWeight(1);
        beginShape();
        for (const p of this.pts) vertex(cx + p.x, cy + p.y);
        endShape(CLOSE);

        pop();   // restore styles
    }
}


// ;  LAMPPOST — sits on the tree/flower sine at this slot's x
class Lamppost {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx;
        this.s = s;
        this.layer = 2; // draw above terrain

        // proportions (cached, flicker-free)
        this.postH = s * (1.8 + Math.random() * 1.2);   // pole height
        this.postT = Math.max(2, s * 0.07);             // pole thickness
        this.baseH = Math.max(6, s * 0.22);             // pedestal height
        this.baseW = s * (0.55 + Math.random() * 0.25); // pedestal width

        // arm/lantern
        this.armSide = Math.random() < 0.5 ? -1 : 1;    // left / right
        this.armLen = s * (0.8 + Math.random() * 0.7);
        this.armRise = s * (0.12 + Math.random() * 0.18);
        this.topCurl = 0.35 + Math.random() * 0.35;     // curve factor
        this.doubleArm = Math.random() < 0.22;            // sometimes two arms

        this.headStyle = (['lantern', 'globe', 'cap'][Math.floor(Math.random() * 3)]);
        this.headW = s * (0.34 + Math.random() * 0.12);
        this.headH = s * (0.34 + Math.random() * 0.18);
        this.finialH = s * (0.08 + Math.random() * 0.06);

        // colors
        this.metal = color(60, 60, 62);
        this.metalEdge = color(0, 0, 0, 80);
        this.brass = color('#BE5D30'); // warm accents
        this.glassOnA = 0.92;             // intensity of glass fill
        this.glowR = s * (0.9 + Math.random() * 1.2); // glow radius

        // tiny bolts on the base
        this.bolts = Array.from({ length: 4 }, () => ({
            t: Math.random() * TWO_PI,
            r: this.baseW * (0.32 + Math.random() * 0.1)
        }));
    }

    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const x = host.centroid.x;
        const ground = treeSineY(x) + this.s * 0.35;

        push(); // isolate all style mutations

        // contact shadow
        noStroke(); fill(0, 0, 0, 30);
        ellipse(x, ground - 1, this.baseW * 1.2, Math.max(4, this.baseW * 0.28));

        // base / pedestal
        rectMode(CENTER);
        noStroke(); fill(186, 183, 178);
        rect(x, ground - this.baseH * 0.35, this.baseW * 1.15, this.baseH * 0.6, this.baseH * 0.15);
        fill(217, 212, 209);
        rect(x, ground - this.baseH * 0.9, this.baseW * 0.95, this.baseH * 0.55, this.baseH * 0.15);

        // anchor bolts
        stroke(this.metalEdge); strokeWeight(1.2);
        for (const b of this.bolts) {
            const bx = x + Math.cos(b.t) * b.r;
            const by = ground - this.baseH * 0.9 + Math.sin(b.t) * (this.baseH * 0.18);
            point(bx, by);
        }

        // pole
        stroke(this.metal); strokeWeight(this.postT); line(x, ground - this.baseH, x, ground - this.baseH - this.postH);

        // decorative collars
        stroke(this.brass); strokeWeight(this.postT * 0.9);
        const collarY1 = ground - this.baseH - this.postH * 0.25;
        const collarY2 = ground - this.baseH - this.postH * 0.55;
        line(x - this.postT * 0.8, collarY1, x + this.postT * 0.8, collarY1);
        line(x - this.postT * 0.8, collarY2, x + this.postT * 0.8, collarY2);

        // arms (one or two)
        const topY = ground - this.baseH - this.postH;
        const arm = (side) => {
            const ax = x, ay = topY + this.postT * 0.2;
            const ex = x + side * this.armLen;
            const ey = topY + this.armRise;
            noFill(); stroke(this.metal); strokeWeight(this.postT * 0.8);
            // gentle S-curve bracket
            bezier(ax, ay, ax + side * this.armLen * 0.35, ay - this.armRise * this.topCurl,
                ax + side * this.armLen * 0.65, ay + this.armRise * this.topCurl,
                ex, ey);

            // small dropper for lantern mount
            const mx = ex, my = ey + this.headH * 0.15;
            line(mx, my, mx, my + this.headH * 0.25);

            // head + glow at (mx, my + headH*0.5)
            this._drawHead(mx, my + this.headH * 0.5);
            this._glow(mx, my + this.headH * 0.5, this.glowR);
        };
        arm(this.armSide);
        if (this.doubleArm) arm(-this.armSide);

        // finial at pole top
        noStroke(); fill(this.brass);
        ellipse(x, topY - this.finialH * 0.4, this.finialH * 0.5, this.finialH * 0.5);
        rectMode(CENTER);
        rect(x, topY + this.finialH * 0.15, this.postT * 0.9, this.finialH * 0.9, 2);

        pop(); // restore
    }

    _drawHead(cx, cy) {
        // metal ring
        stroke(this.metal); strokeWeight(this.postT * 0.7); noFill();
        if (this.headStyle === 'globe') {
            circle(cx, cy, this.headW);
        } else if (this.headStyle === 'cap') {
            // dome cap with short skirt
            arc(cx, cy - this.headH * 0.15, this.headW, this.headH, PI, 0, OPEN);
            line(cx - this.headW * 0.5, cy, cx + this.headW * 0.5, cy);
        } else { // 'lantern' — trapezoid body
            const w0 = this.headW * 0.55, w1 = this.headW;
            const h = this.headH;
            // frame
            noFill(); stroke(this.metal); strokeWeight(this.postT * 0.7);
            beginShape();
            vertex(cx - w0 * 0.5, cy - h * 0.35);
            vertex(cx + w0 * 0.5, cy - h * 0.35);
            vertex(cx + w1 * 0.5, cy + h * 0.35);
            vertex(cx - w1 * 0.5, cy + h * 0.35);
            endShape(CLOSE);
            // top cap
            line(cx - w0 * 0.5, cy - h * 0.35, cx, cy - h * 0.55);
            line(cx + w0 * 0.5, cy - h * 0.35, cx, cy - h * 0.55);
        }

        // warm glass fill (under the frame so it looks inset)
        const ctx = drawingContext;
        ctx.save();
        ctx.beginPath();
        if (this.headStyle === 'globe') {
            ctx.arc(cx, cy, this.headW * 0.48, 0, Math.PI * 2);
        } else if (this.headStyle === 'cap') {
            // rounded capsule
            const r = this.headW * 0.45, h = this.headH * 0.6;
            ctx.moveTo(cx - r, cy - h * 0.3);
            ctx.lineTo(cx - r, cy + h * 0.3);
            ctx.arc(cx, cy + h * 0.3, r, Math.PI, 0);
            ctx.lineTo(cx + r, cy - h * 0.3);
            ctx.arc(cx, cy - h * 0.3, r, 0, Math.PI);
        } else {
            // lantern trapezoid
            const w0 = this.headW * 0.55, w1 = this.headW, h = this.headH;
            ctx.moveTo(cx - w0 * 0.5, cy - h * 0.35);
            ctx.lineTo(cx + w0 * 0.5, cy - h * 0.35);
            ctx.lineTo(cx + w1 * 0.5, cy + h * 0.35);
            ctx.lineTo(cx - w1 * 0.5, cy + h * 0.35);
            ctx.closePath();
        }
        ctx.clip();

        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, this.headW);
        g.addColorStop(0, `rgba(255,241,180,${this.glassOnA})`);
        g.addColorStop(0.5, `rgba(255,233,150,${this.glassOnA * 0.7})`);
        g.addColorStop(1, `rgba(255,233,150,0)`);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.fillRect(cx - this.headW, cy - this.headH, this.headW * 2, this.headH * 2);
        ctx.restore();

        // small pull ring under the lantern
        noFill(); stroke(this.brass); strokeWeight(1.5);
        circle(cx, cy + this.headH * 0.55, this.headW * 0.18);
    }

    _glow(cx, cy, R) {
        const ctx = drawingContext;
        ctx.save();
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
        g.addColorStop(0, 'rgba(255,240,170,0.35)');
        g.addColorStop(0.35, 'rgba(255,240,170,0.18)');
        g.addColorStop(1, 'rgba(255,240,170,0)');
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = g;
        ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
        ctx.restore();
    }
}

// :  BERRY BUSH (simple/flat style)
class BerryBush {
    constructor(polyIdx, s) {
        this.polyIdx = polyIdx;
        this.s = s;
        this.layer = 2;

        // proportions (kept small & friendly)
        this.w = s * (1.6 + Math.random() * 0.9);
        this.h = s * (0.85 + Math.random() * 0.45);

        // soft green palette (flat)
        this.pal = ['#6FA05A', '#86B77A', '#B6D68A', '#628C4D', '#D0DF48'];

        // build 5–9 rounded lobes (simple ellipses)
        const n = 5 + Math.floor(Math.random() * 5);
        this.lobes = [];
        for (let i = 0; i < n; i++) {
            const rx = (Math.random() * 2 - 1) * this.w * 0.42;
            const ry = (Math.random() * 2 - 1) * this.h * 0.28;
            const rw = this.w * (0.35 + Math.random() * 0.25);
            const rh = this.h * (0.30 + Math.random() * 0.25);
            const col = this.pal[Math.floor(Math.random() * this.pal.length)];
            this.lobes.push({ rx, ry, rw, rh, col });
        }

        // 2–3 berry types; 6–10 berries total (very simple shapes)
        const kinds = ['blueberry', 'strawberry', 'blackberry'];
        this.types = kinds.sort(() => Math.random() - 0.5).slice(0, 2 + Math.floor(Math.random() * 2));
        const count = 6 + Math.floor(Math.random() * 5);
        this.berries = [];
        for (let i = 0; i < count; i++) {
            const kind = this.types[Math.floor(Math.random() * this.types.length)];
            const dx = (Math.random() * 2 - 1) * this.w * 0.35;
            const dy = -this.h * (0.05 + Math.random() * 0.45);
            const sc = 0.75 + Math.random() * 0.6;
            this.berries.push({ kind, dx, dy, sc });
        }

        // a few simple accent blades at the base
        this.blades = Array.from({ length: 4 + Math.floor(Math.random() * 4) }, () => ({
            x: (Math.random() * 2 - 1) * this.w * 0.45,
            h: this.h * (0.18 + Math.random() * 0.18),
            w: this.w * (0.06 + Math.random() * 0.04),
            a: (Math.random() - 0.5) * 0.6,
            col: this.pal[Math.floor(Math.random() * this.pal.length)]
        }));
    }

    render() {
        const host = polys[this.polyIdx]; if (!host) return;
        const cx = host.centroid.x;
        const ground = treeSineY(cx) + this.s * 0.35;
        const cy = ground - this.h * 0.55;

        push();

        // contact shadow (very soft)
        noStroke(); fill(0, 0, 0, 24);
        ellipse(cx, ground - 1, this.w * 0.9, Math.max(4, this.h * 0.28));

        // base blades (simple leaf triangles)
        noStroke();
        for (const b of this.blades) {
            push(); translate(cx + b.x, ground - 2); rotate(b.a);
            fill(b.col);
            triangle(0, 0, -b.w * 0.6, -b.h, b.w * 0.6, -b.h);
            pop();
        }

        // foliage lobes (flat ellipses)
        for (const L of this.lobes) {
            noStroke(); fill(L.col);
            ellipse(cx + L.rx, cy + L.ry, L.rw, L.rh);
        }

        // berries (tiny, flat icons)
        for (const b of this.berries) {
            push(); translate(cx + b.dx, cy + b.dy); scale(b.sc);
            if (b.kind === 'blueberry') {
                noStroke(); fill('#3D56B2'); circle(0, 0, this.s * 0.16);
                fill('#283A7A'); circle(0, 0, this.s * 0.07);
            } else if (b.kind === 'strawberry') {
                noStroke(); fill('#FE6C45');
                const w = this.s * 0.18, h = this.s * 0.22;
                beginShape(); vertex(0, h * 0.5);
                bezierVertex(w * 0.5, h * 0.1, w * 0.4, -h * 0.2, 0, -h * 0.15);
                bezierVertex(-w * 0.4, -h * 0.2, -w * 0.5, h * 0.1, 0, h * 0.5);
                endShape(CLOSE);
                // tiny flat sepals
                fill('#628C4D'); triangle(0, -h * 0.2, -w * 0.25, -h * 0.05, w * 0.25, -h * 0.05);
            } else { // blackberry (simple cluster)
                noStroke(); fill('#1E1324');
                const r = this.s * 0.06;
                for (let i = 0; i < 6; i++) {
                    const a = i * TWO_PI / 6;
                    circle(Math.cos(a) * r, Math.sin(a) * r, r * 0.9);
                }
                circle(0, 0, r * 1.0);
            }
            pop();
        }

        // soft outline around whole bush (optional; very light)
        noFill(); stroke(0, 0, 0, 40); strokeWeight(1);
        beginShape();
        for (let a = 0; a <= 40; a++) {
            const t = a / 40 * TWO_PI;
            vertex(cx + Math.cos(t) * this.w * 0.45, cy + Math.sin(t) * this.h * 0.38);
        }
        endShape(CLOSE);

        pop();
    }
}




