// The Grotto Below — Slice 2 greybox render layer.
//
// buildScene(sim) is pure: it reads sim state and returns drawable
// descriptors. It never mutates sim and touches no DOM, so
// test/render.test.mjs can import it headlessly. draw() is the thin Canvas 2D
// step; it reads descriptors only (no sim access, no mutation).

export const LABELS = ['low', 'medium', 'high'];

export function level(v, lo, hi) {
  return v < lo ? 'low' : v < hi ? 'medium' : 'high';
}

const CRYSTAL_SHAPE = { pointed: 'pointed', blocky: 'blocky', prismatic: 'prismatic' };

function routePos(segments, path, seg, progress) {
  let before = 0;
  for (let i = 0; i < seg; i++) before += segments[path[i]].travelBeats;
  const len = segments[path[seg]].travelBeats || 1;
  const frac = Math.max(0, Math.min(1, (progress - before) / len));
  return { seg: path[seg], frac };
}

// Size before the most recent growth/etch event, and its beat. Lets the
// drawn height ease as a function of sim beat (not rendered frames).
function lastSizeChange(c) {
  for (let i = c.history.length - 1; i >= 0; i--) {
    const k = c.history[i].kind;
    if (k === 'growth' || k === 'zone') return { prevSize: c.size - 1, changedAt: c.history[i].beat };
    if (k === 'dissolution') return { prevSize: c.size + 1, changedAt: c.history[i].beat };
  }
  return { prevSize: c.size, changedAt: -Infinity };
}

export const EASE_BEATS = 20;

// Drawn crystal height at a beat: eases from the previous size to the current
// one over EASE_BEATS sim beats. Pure — identical at any refresh rate or pace.
export function easedHeight(c, beat) {
  const target = crystalHeight(c.size);
  if (c.prevSize === undefined || !(beat - c.changedAt < EASE_BEATS)) return target;
  const from = crystalHeight(c.prevSize);
  return from + (target - from) * Math.max(0, (beat - c.changedAt) / EASE_BEATS);
}

export function buildScene(sim) {
  const S = sim.surface, R = sim.route;

  const segments = [];
  for (const id in R.segments) {
    const s = R.segments[id];
    segments.push({ id, from: s.from, to: s.to, open: !!s.open, travelBeats: s.travelBeats });
  }

  const parcels = R.parcels.map((p) => {
    const pos = p.held && p.heldSeg === null
      ? { seg: null, node: p.heldNode, frac: 1 }
      : routePos(R.segments, p.path, p.seg, p.progress);
    return {
      id: p.id,
      seg: pos.seg,
      node: pos.node || null,
      frac: pos.frac,
      held: !!p.held,
      heldSeg: p.heldSeg,
      water: p.composition.water,
      mineral: p.composition.mineral,
      dir: p.dir || 'down',
      dest: p.dest || 'pocket',
    };
  });

  // WS-3: per-pocket descriptors. pockets[0] keeps the v1-compat shape under
  // scene.pocket / scene.crystals so existing draw paths and tests hold.
  // Pocket[0]'s crystal list is read through sim.crystals — the v1-compat
  // view is authoritative for the main pocket (tests and saves re-point it).
  const pockets = sim.pockets.map((pk, pi) => ({
    node: pk.node,
    role: pk.role,
    fluid: { label: level(pk.fluidBalance, 40, 150), level: pk.fluidBalance },
    mineral: { label: level(pk.availableIngredients.mineral, 2, 6), level: pk.availableIngredients.mineral },
    openSpace: { label: level(pk.openSpace, 20, 50), level: pk.openSpace },
    temperature: { label: level(pk.temperatureIndex, 40, 80), level: pk.temperatureIndex },
    alkali: { label: level(pk.alkaliIndex, 30, 60), level: pk.alkaliIndex },
    halos: Object.assign({}, pk.halos),
    heatExposure: pk.heatExposure,
    deepConnected: !!pk.deepConnected,
    crystals: (pi === 0 ? sim.crystals : pk.crystals).map((c) => ({
      id: c.id,
      ...lastSizeChange(c),
      family: c.family,
      shape: CRYSTAL_SHAPE[c.family] || 'pointed',
      habit: c.habit,
      colourVariant: c.colourVariant,
      alteration: c.alteration,
      size: c.size,
      sizeLabel: level(c.size, 8, 14),
      bands: c.zones.map((beat, i) => ({ index: i, beat })),
      outer: c.outer || null,
    })),
  }));

  const I = sim.intrusion;
  return {
    beat: sim.beat,
    seed: sim.seed,
    surface: {
      pool: { label: level(S.poolLevel, 10, 60), level: S.poolLevel },
      plant: { label: level(S.plantCover, 25, 65), level: S.plantCover },
      ash: { label: level(S.ash, 10, 40), level: S.ash },
      rock: { label: level(S.exposedRock, 20, 50), level: S.exposedRock },
      organic: { label: level(S.organicActivity, 20, 50), level: S.organicActivity },
    },
    route: { segments, parcels },
    pockets,
    // v1-compat views (same data as pockets[0]).
    pocket: pockets[0],
    crystals: pockets[0].crystals,
    intrusion: {
      heat: { label: level(I.heat, 45, 70), level: I.heat },
      stock: { label: level(I.water, 10, 60), level: I.water },
      depleted: !!(I.depleted && (I.depleted.water || I.depleted.mineral)),
    },
    history: sim.history.slice(-3).map((h) => ({ beat: h.beat, kind: h.kind, note: h.note })),
  };
}

// ---------------------------------------------------------------------------
// sceneChanges(before, after) — what visibly moved between two scenes.
//
// The preview panel needs to say *where* the change is, not just that one happened.
// Compares the two scenes buildScene() already produces and returns the names of the
// parts that differ, so the UI can highlight them and the player can see the card land.
// Pure: reads two plain objects, touches nothing.
// ---------------------------------------------------------------------------
export function sceneChanges(before, after) {
  if (!before || !after) return [];
  const out = [];
  const near = (a, b) => Math.abs((a || 0) - (b || 0)) > 0.5;
  const S0 = before.surface, S1 = after.surface;
  for (const key of ['pool', 'plant', 'ash', 'rock', 'organic']) {
    if (S0 && S1 && near(S0[key] && S0[key].level, S1[key] && S1[key].level)) out.push('surface:' + key);
  }
  const segs0 = (before.route && before.route.segments) || [];
  const segs1 = (after.route && after.route.segments) || [];
  for (let i = 0; i < segs1.length; i++) {
    const a = segs0.find((x) => x.id === segs1[i].id);
    if (a && a.open !== segs1[i].open) out.push('segment:' + segs1[i].id);
  }
  const pk0 = before.pockets || [], pk1 = after.pockets || [];
  for (let i = 0; i < pk1.length; i++) {
    const a = pk0[i];
    if (!a) continue;
    for (const key of ['fluid', 'mineral', 'openSpace', 'temperature', 'alkali']) {
      if (near(a[key] && a[key].level, pk1[i][key] && pk1[i][key].level)) out.push('pocket' + i + ':' + key);
    }
  }
  if (before.intrusion && after.intrusion && near(before.intrusion.heat.level, after.intrusion.heat.level)) {
    out.push('intrusion:heat');
  }
  return out;
}

// ---------------------------------------------------------------------------
// Lens (Design Plan §7/§8): optional inspection. Pure read of sim state —
// building it must never change the simulation. target is
// { kind: 'surface' } | { kind: 'crystal', id } | { kind: 'water' }.
// ---------------------------------------------------------------------------

const SURFACE_KINDS = ['intervention', 'tremor', 'dispatch', 'dilution', 'buffered', 'no-change'];

export function buildLens(sim, target) {
  if (!target) return null;
  const S = sim.surface, R = sim.route;
  const rows = (pairs) => pairs.map(([name, v, lo, hi]) => ({ name, value: level(v, lo, hi) }));
  const hist = (list) => list.slice(-6).map((h) => ({ beat: h.beat, kind: h.kind, note: h.note }));
  if (target.kind === 'surface') {
    return {
      kind: 'surface',
      title: 'Surface',
      factors: rows([
        ['pool', S.poolLevel, 10, 60], ['plant cover', S.plantCover, 25, 65],
        ['organic activity', S.organicActivity, 20, 50], ['ash', S.ash, 10, 40],
        ['exposed rock', S.exposedRock, 20, 50], ['rock reactivity', S.rockReactivity, 30, 60],
      ]),
      history: hist(sim.history.filter((h) => SURFACE_KINDS.indexOf(h.kind) !== -1)),
    };
  }
  if (target.kind === 'crystal') {
    // WS-3: crystals live in every pocket — search them all. Pocket[0]'s
    // list is read through sim.crystals (the authoritative v1-compat view).
    let c = null, P = null;
    for (let pi = 0; pi < sim.pockets.length; pi++) {
      const list = pi === 0 ? sim.crystals : sim.pockets[pi].crystals;
      const found = list.find((x) => x.id === target.id);
      if (found) { c = found; P = sim.pockets[pi]; break; }
    }
    if (!c) return null;
    return {
      kind: 'crystal',
      title: `Crystal ${c.id} — ${c.family}`,
      pocket: P.node,
      factors: [
        { name: 'size', value: level(c.size, 8, 14) },
        { name: 'zones', value: String(c.zones.length) },
        { name: 'surface', value: c.alteration === 'none' ? 'clear' : c.alteration },
        ...rows([['pocket alkali', P.alkaliIndex, 30, 60], ['pocket buffer', P.buffer, 25, 50], ['open space', P.openSpace, 20, 50]]),
      ],
      history: hist(c.history),
    };
  }
  if (target.kind === 'overflow') {
    // WS-3: overflow ids may belong to any pocket — search them all. Pocket
    // [0]'s list is read through sim.crystals (the authoritative view).
    const list = [];
    for (const id of target.ids) {
      for (let pi = 0; pi < sim.pockets.length; pi++) {
        const pool = pi === 0 ? sim.crystals : sim.pockets[pi].crystals;
        const c = pool.find((x) => x.id === id);
        if (c) { list.push(c); break; }
      }
    }
    return {
      kind: 'overflow',
      title: `${list.length} more crystals`,
      crystals: list.map((c) => ({ id: c.id, family: c.family, size: level(c.size, 8, 14), alteration: c.alteration === 'none' ? 'clear' : c.alteration })),
      factors: list.map((c) => ({ name: `crystal ${c.id}`, value: `${c.family} · ${level(c.size, 8, 14)} · ${c.alteration === 'none' ? 'clear' : c.alteration}` })),
      history: [],
    };
  }
  if (target.kind === 'water') {
    const segs = [];
    for (const id in R.segments) segs.push({ id, open: !!R.segments[id].open });
    let connected = false;
    // Connectivity read: pool->junction, then any open junction->pocket leg.
    if (R.segments.upper && R.segments.upper.open) {
      for (const id in R.segments) if (R.segments[id].from === 'junction' && R.segments[id].open) connected = true;
    }
    // WS-3: deep connectivity — the intrusion reaching any pocket up a vein.
    let deepConnected = false;
    for (const id in R.segments) {
      if (R.segments[id].from === 'intrusion' && R.segments[id].open) deepConnected = true;
    }
    return {
      kind: 'water',
      title: 'Water paths',
      connected,
      deepConnected,
      segments: segs,
      parcels: R.parcels.map((p) => ({ id: p.id, held: !!p.held, carries: (p.tags || []).slice(), dir: p.dir || 'down', dest: p.dest || 'pocket' })),
      factors: [
        { name: 'route to pocket', value: connected ? 'connected' : 'blocked' },
        { name: 'deep vein', value: deepConnected ? 'connected' : 'blocked' },
      ],
      history: hist(sim.history.filter((h) => ['dispatch', 'arrival', 'deep-arrival', 'held', 'reroute', 'resume', 'tremor'].indexOf(h.kind) !== -1)),
    };
  }
  return null;
}

// Hit test in canvas pixels for the cutaway crystals (pure).
// Returns the 1-based slot index; slot positions come from crystalSlots.
export function crystalAt(px, py, count) {
  const x = px / SX, y = py / SY;
  const n = count === undefined ? CAVITIES.pocket.spots.length : Math.min(count, CAVITIES.pocket.spots.length);
  for (let i = 0; i < n; i++) {
    if (Math.abs(x - CAVITIES.pocket.spots[i]) < 42 && y < CAVITY.floor + 20 && y > CAVITY.floor - 170) return i + 1;
  }
  return null;
}

// Which part of the cutaway a click lands on (pure). With the crystal list,
// slots resolve to real ids and the overflow stub to the hidden crystals.
// WS-3: pass the sim (or a pocket list) to hit-test every pocket's cavity;
// the main pocket's list is read through sim.crystals (authoritative view).
export function regionAt(px, py, crystals) {
  const x = px / SX, y = py / SY;
  const pocketList = crystals && crystals.pockets
    ? crystals.pockets.map((pk, i) => (i === 0 ? crystals.crystals : pk.crystals))
    : crystals ? [crystals] : null;
  if (pocketList) {
    for (let pi = 0; pi < pocketList.length; pi++) {
      const box = CAVITIES[crystals.pockets ? crystals.pockets[pi].node : 'pocket'] || CAVITIES.pocket;
      const slots = crystalSlots(pocketList[pi], box.spots);
      const n = slots.drawn.length + (slots.overflow.length ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const sx = box.spots[i];
        if (Math.abs(x - sx) < 42 && y < box.floor + 20 && y > box.floor - 170) {
          if (i < slots.drawn.length) return { kind: 'crystal', id: slots.drawn[i].id };
          return { kind: 'overflow', ids: slots.overflow.map((c) => c.id) };
        }
      }
    }
  } else {
    const id = crystalAt(px, py);
    if (id) return { kind: 'crystal', id };
  }
  return y < CANOPY_BASE ? { kind: 'surface' } : { kind: 'water' };
}

// ---------------------------------------------------------------------------
// History view (Slice 4). Pure filter over the real sim history: it selects
// what is shown and never mutates sim or history. Kind groups are a view
// taxonomy, not new sim events.
// ---------------------------------------------------------------------------

export const HISTORY_WINDOW = 30;

export const HISTORY_FILTERS = {
  all: null,
  interventions: ['intervention'],
  arrivals: ['arrival', 'dispatch', 'buffered', 'dilution', 'no-change'],
  growth: ['growth', 'zone', 'dissolution'],
  alteration: ['alteration'],
  route: ['held', 'reroute', 'resume', 'tremor'],
};

export function filterHistory(history, kindFilter, search) {
  const kinds = HISTORY_FILTERS[kindFilter || 'all'];
  const needle = (search || '').trim().toLowerCase();
  const out = [];
  for (let i = history.length - 1; i >= 0 && out.length < HISTORY_WINDOW; i--) {
    const h = history[i];
    if (kinds && kinds.indexOf(h.kind) === -1) continue;
    if (needle && (h.note + ' ' + h.kind).toLowerCase().indexOf(needle) === -1) continue;
    out.push({ beat: h.beat, kind: h.kind, note: h.note });
  }
  return out.reverse();
}

// ---------------------------------------------------------------------------
// Field-guide cutaway geometry (pure). One vertical section in a 1000×1080
// world, scaled to the 560×605 canvas. Shared by draw() and the tests.
// ---------------------------------------------------------------------------

export const CUT_W = 560, CUT_H = 605;
const SX = CUT_W / 1000, SY = CUT_H / 1080;
const CANOPY_BASE = 400;
// WS-3: one cavity per pocket. Each pocket has its own position, size and
// crystal spot table (main 3 spots, side pockets 2 each — matching the
// assemblage sizing so side pockets never overflow).
const CAVITIES = {
  pocket: { x0: 290, x1: 590, top: 500, floor: 690, spots: [350, 440, 525] },
  pocketB: { x0: 560, x1: 720, top: 545, floor: 640, spots: [600, 680] },
  pocketC: { x0: 170, x1: 330, top: 545, floor: 640, spots: [210, 290] },
};
const CAVITY = { x0: CAVITIES.pocket.x0, x1: CAVITIES.pocket.x1, top: CAVITIES.pocket.top, floor: CAVITIES.pocket.floor };
// Count-based LOD per pocket: the first spots draw a cluster each; any
// further crystals aggregate into one visible "+k" marker, so no sim crystal
// is silently dropped. Contract: drawn.length + overflow.length === n.
export function crystalSlots(crystals, spots) {
  const table = spots || CAVITIES.pocket.spots;
  const n = table.length;
  const over = crystals.length > n ? crystals.length - (n - 1) : 0;
  const drawn = over ? crystals.slice(0, n - 1) : crystals.slice();
  return {
    drawn,
    spots: table.slice(0, drawn.length),
    overflow: over ? crystals.slice(n - 1) : [],
    overflowSpot: over ? table[n - 1] : null,
    prismCap: over ? OVERFLOW_PRISMS : 0,
  };
}
const OVERFLOW_PRISMS = 3;
const CRYSTAL_SCALE = 1.9; // prism units → world px; 85% ceiling × scale stays inside the cavity

const NODES = {
  pool: { x: 430, y: 300 },
  junction: { x: 455, y: 440 },
  pocket: { x: 450, y: 515 },
  // WS-3: side pockets and the deep intrusion join the section.
  pocketB: { x: 640, y: 560 },
  pocketC: { x: 250, y: 560 },
  intrusion: { x: 471, y: 855 },
};

const SEG_PTS = {
  upper: [NODES.pool, { x: 405, y: 360 }, { x: 470, y: 395 }, NODES.junction],
  main: [NODES.junction, { x: 560, y: 455 }, { x: 600, y: 490 }, { x: 520, y: 505 }, NODES.pocket],
  alt: [NODES.junction, { x: 360, y: 455 }, { x: 320, y: 490 }, { x: 380, y: 505 }, NODES.pocket],
  // WS-3 veins: rising deep flow. veinMain climbs from the intrusion to the
  // main pocket; veinSpur branches on to pocketB; veinSide runs to pocketC.
  veinMain: [NODES.intrusion, { x: 470, y: 760 }, { x: 452, y: 660 }, NODES.pocket],
  veinSpur: [NODES.pocket, { x: 540, y: 545 }, NODES.pocketB],
  veinSide: [NODES.intrusion, { x: 360, y: 800 }, { x: 280, y: 700 }, NODES.pocketC],
};

export function routePoint(segId, frac) {
  const pts = SEG_PTS[segId];
  if (!pts) return null;
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let target = Math.max(0, Math.min(1, frac)) * total;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (target <= d || i === pts.length - 1) {
      const t = d === 0 ? 0 : Math.min(1, target / d);
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
    }
    target -= d;
  }
  return null;
}

export function parcelPoint(p) {
  if (p.seg) {
    const pt = routePoint(p.seg, p.frac);
    if (!pt) return { x: NODES.pocket.x, y: NODES.pocket.y, held: true, at: p.seg };
    return { x: pt.x, y: pt.y, held: p.held, at: p.seg };
  }
  const n = NODES[p.node] || NODES.pocket;
  return { x: n.x, y: n.y, held: true, at: p.node };
}

function hashSeed(str, id) {
  let h = 2166136261 >>> 0;
  const s = String(str === undefined ? '' : str) + '#' + id;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}

function clusterRng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// Seeded irregular cavity outline for a pocket id, in world px (pure).
export function cavityShape(id) {
  const rnd = clusterRng(id + 101);
  const box = typeof id === 'object' ? id : CAVITIES[id] || CAVITIES.pocket;
  const cx = (box.x0 + box.x1) / 2, cy = (box.top + box.floor) / 2 + 8;
  const rx = (box.x1 - box.x0) / 2, ry = (box.floor - box.top) / 2 + 8;
  const out = [];
  const N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const k = 0.86 + rnd() * 0.14;
    const y = cy + Math.sin(a) * ry * k;
    out.push({ x: cx + Math.cos(a) * rx * k, y: Math.min(box.floor + 18, y) });
  }
  return out;
}

// Crystal growth reads as an S-curve: size ≤ 5 stays under 25% of the
// cluster ceiling; only the largest crystals approach it.
export function crystalHeight(size) {
  const maxH = POCKET_CEILING * 0.85;
  const s = Math.max(0, size);
  return maxH * (s * s) / (s * s + 100);
}

const POCKET_CEILING = 90;

export function clusterPrisms(c, spot, seed, cap) {
  const rnd = clusterRng(seed === undefined ? c.id : hashSeed(seed, c.id));
  const full = 3 + Math.floor(rnd() * 5);
  const count = cap ? Math.min(full, cap) : full;
  const H = crystalHeight(c.size);
  const out = [];
  for (let i = 0; i < count; i++) {
    const lean = (rnd() * 2 - 1) * 25 * Math.PI / 180;
    const len = 0.5 + rnd() * 0.5;
    const w = 0.09 + 0.05 * Math.sqrt(c.size / 15) * (0.8 + rnd() * 0.4);
    const dx = (rnd() * 2 - 1) * 0.3;
    const dy = (rnd() * 2 - 1) * 0.3;
    out.push({ x: spot[0] + dx, y: spot[1] + dy, h: H * (i === 0 ? 1 : len), w, lean: i === 0 ? lean * 0.3 : lean });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Canvas drawing. Reads descriptors only. View-only caches (static rock
// layer, eased crystal heights) live here and never reach the sim.
// ---------------------------------------------------------------------------

const EDGE = '#0b1418';
const BAND = '#e0b04a';
const CYAN = '#8ad2d7';

function mix(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  let out = '#';
  for (let i = 1; i < 7; i += 2) {
    const ca = parseInt(a.substr(i, 2), 16), cb = parseInt(b.substr(i, 2), 16);
    out += Math.round(ca + (cb - ca) * k).toString(16).padStart(2, '0');
  }
  return out;
}

function path(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}

function text(ctx, s, x, y, align, color, size) {
  ctx.font = `${size || 17}px system-ui, sans-serif`;
  ctx.textAlign = align || 'left';
  ctx.lineWidth = 4;
  ctx.strokeStyle = EDGE;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color || '#d2dfd9';
  ctx.fillText(s, x, y);
}

const ROCK = [{ x: 130, y: 265 }, { x: 362, y: 136 }, { x: 854, y: 270 }, { x: 800, y: 865 }, { x: 510, y: 1010 }, { x: 192, y: 860 }];
const CANOPY = [{ x: 130, y: 265 }, { x: 362, y: 136 }, { x: 854, y: 270 }, { x: 595, y: 416 }];
const SHADE = [{ x: 595, y: 416 }, { x: 854, y: 270 }, { x: 800, y: 865 }, { x: 510, y: 1010 }];
const STRATA = [[151, 384, 550, 521], [161, 459, 538, 597], [175, 650, 522, 772], [181, 743, 512, 872], [590, 472, 837, 338], [570, 620, 825, 488], [550, 778, 810, 646]];
const TREES = [[218, 250, 60], [293, 198, 70], [529, 218, 55], [698, 252, 62], [618, 240, 50], [370, 215, 48], [760, 300, 44], [180, 280, 40], [470, 200, 42], [650, 300, 46]];
const GARNETS = [[220, 690, 1.1], [255, 735, 0.8], [690, 560, 0.9], [640, 780, 0.7]];

let staticLayer = null;

function drawStatic(ctx) {
  const rockG = ctx.createLinearGradient(130, 136, 530, 1010);
  rockG.addColorStop(0, '#455451'); rockG.addColorStop(0.45, '#28373a'); rockG.addColorStop(1, '#453337');
  ctx.fillStyle = '#111f25';
  ctx.fillRect(0, 0, 1000, 1080);
  ctx.fillStyle = '#080f15';
  ctx.beginPath(); ctx.ellipse(500, 940, 355, 75, 0, 0, Math.PI * 2); ctx.fill();
  path(ctx, ROCK); ctx.closePath();
  ctx.fillStyle = rockG; ctx.fill();
  ctx.strokeStyle = '#5c6965'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  path(ctx, ROCK); ctx.closePath(); ctx.clip();
  path(ctx, SHADE); ctx.closePath();
  ctx.globalAlpha = 0.6; ctx.fillStyle = '#101e27'; ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(160,163,144,0.2)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (const s of STRATA) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(208,195,167,0.12)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let y = 420; y < 1000; y += 37) {
    for (let x = 80 + (y % 2) * 20; x < 860; x += 44) {
      ctx.moveTo(x + 3, y + 12); ctx.lineTo(x + 11, y + 9);
      ctx.moveTo(x + 28, y + 26); ctx.lineTo(x + 37, y + 28);
    }
  }
  ctx.stroke();
  ctx.restore();
  // Garnet in host rock.
  ctx.fillStyle = GARNET_HOST.fill; ctx.strokeStyle = GARNET_HOST.edge; ctx.lineWidth = 2;
  for (const g of GARNETS) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      ctx.lineTo(g[0] + Math.cos(a) * 14 * g[2], g[1] + Math.sin(a) * 14 * g[2]);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // Leader lines for zone labels.
  ctx.strokeStyle = '#8fa59e'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(741, 180); ctx.lineTo(845, 180); ctx.lineTo(845, 226);
  ctx.moveTo(730, 450); ctx.lineTo(875, 450);
  ctx.moveTo(600, 628); ctx.lineTo(875, 628);
  ctx.moveTo(590, 876); ctx.lineTo(875, 876);
  ctx.moveTo(205, 700); ctx.lineTo(60, 700);
  ctx.stroke();
}

function staticCanvas(ctx) {
  if (staticLayer) return staticLayer;
  const doc = typeof document !== 'undefined' ? document : null;
  if (!doc) return null;
  const c = doc.createElement('canvas');
  c.width = CUT_W; c.height = CUT_H;
  const g = c.getContext('2d');
  g.scale(SX, SY);
  drawStatic(g);
  staticLayer = c;
  return c;
}

function drawCanopy(ctx, s, t) {
  const ground = mix('#526d5c', '#4f7a45', s.organic.level / 100);
  path(ctx, CANOPY); ctx.closePath();
  ctx.fillStyle = ground; ctx.fill();
  // Bowl and pool: pool surface rises with the pool level.
  ctx.beginPath();
  ctx.moveTo(260, 252); ctx.quadraticCurveTo(303, 147, 434, 205); ctx.lineTo(622, 271);
  ctx.quadraticCurveTo(642, 296, 584, 333); ctx.lineTo(481, 363); ctx.closePath();
  ctx.fillStyle = '#172f33'; ctx.fill();
  ctx.strokeStyle = '#739b89'; ctx.lineWidth = 8; ctx.stroke();
  const k = Math.max(0.15, Math.min(1, s.pool.level / 80));
  ctx.beginPath();
  ctx.ellipse(440, 300, 150 * k + 20, 32 * k + 6, 0.28, 0, Math.PI * 2);
  ctx.fillStyle = mix('#3d6f78', '#57999e', k); ctx.fill();
  ctx.strokeStyle = `rgba(175,217,205,${(0.25 + 0.15 * Math.sin(t / 20)).toFixed(2)})`;
  ctx.lineWidth = 2;
  const r = 10 + (t % 30);
  ctx.beginPath(); ctx.ellipse(440, 300, Math.min(150 * k + 10, r * 2), Math.min(32 * k, r * 0.4), 0.28, 0, Math.PI * 2); ctx.stroke();
  if (s.ash.label !== 'low') {
    ctx.fillStyle = s.ash.label === 'high' ? 'rgba(138,138,132,0.7)' : 'rgba(138,138,132,0.4)';
    ctx.beginPath(); ctx.ellipse(250, 245, 70, 18, -0.4, 0, Math.PI * 2); ctx.ellipse(700, 270, 80, 20, 0.5, 0, Math.PI * 2); ctx.fill();
  }
  const n = Math.round((s.plant.level / 100) * TREES.length);
  for (let i = 0; i < n; i++) {
    const [x, y, h] = TREES[i];
    ctx.strokeStyle = '#40584a'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h * 0.9); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - h * 0.55, y - h * 0.55); ctx.lineTo(x, y - h * 1.75); ctx.lineTo(x + h * 0.55, y - h * 0.5);
    ctx.closePath();
    ctx.fillStyle = s.ash.label === 'high' ? '#4a5a4c' : '#2b6357'; ctx.fill();
    ctx.strokeStyle = '#477e66'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.lineCap = 'butt';
  const rk = s.rock.label === 'high' ? 3 : s.rock.label === 'medium' ? 2 : 1;
  ctx.fillStyle = '#8c867d'; ctx.strokeStyle = '#5a554f'; ctx.lineWidth = 2;
  for (let i = 0; i < rk; i++) {
    const x = 760 - i * 40, y = 300 + i * 14;
    ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x - 8, y - 18); ctx.lineTo(x + 12, y - 14); ctx.lineTo(x + 16, y); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
}

function drawIntrusion(ctx, p) {
  // Glow is sim-driven (heat) only: no pulse, no implied rising flow.
  const glow = 0.12 + 0.25 * Math.min(1, p.heat.level / 100);
  const halo = ctx.createRadialGradient(471, 855, 20, 471, 855, 220);
  halo.addColorStop(0, `rgba(247,169,87,${glow.toFixed(3)})`);
  halo.addColorStop(1, 'rgba(247,169,87,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.ellipse(471, 855, 219, 170, 0, 0, Math.PI * 2); ctx.fill();
  const melt = ctx.createLinearGradient(350, 800, 350, 960);
  melt.addColorStop(0, '#ffe7a0'); melt.addColorStop(0.4, '#f6a65f'); melt.addColorStop(1, '#ad4a43');
  ctx.beginPath();
  ctx.moveTo(349, 874); ctx.quadraticCurveTo(354, 803, 440, 810);
  ctx.quadraticCurveTo(494, 775, 551, 823); ctx.quadraticCurveTo(603, 827, 594, 885);
  ctx.lineTo(519, 920); ctx.lineTo(415, 908); ctx.closePath();
  ctx.fillStyle = melt; ctx.fill();
  ctx.strokeStyle = '#f6c580'; ctx.lineWidth = 3; ctx.stroke();
  // WS-3: the routed rising network is real now — the vein segments are
  // drawn by drawFractures from SEG_PTS, so the old static feeder stub is
  // gone. The intrusion node itself sits at NODES.intrusion.
}

function drawFractures(ctx, scene) {
  const route = scene.route;
  for (const s of route.segments) {
    const pts = SEG_PTS[s.id];
    if (!pts) continue;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    path(ctx, pts);
    ctx.strokeStyle = '#101c24'; ctx.lineWidth = s.id === 'upper' ? 16 : 12; ctx.stroke();
    path(ctx, pts);
    if (s.open) {
      ctx.setLineDash([10, 10]);
      ctx.lineDashOffset = 0;
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 3;
    } else {
      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = 0;
      ctx.strokeStyle = '#6b7280';
      ctx.lineWidth = 2;
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const end = pts[pts.length - 1], prev = pts[pts.length - 2];
    if (s.open) arrowhead(ctx, end.x, end.y, Math.atan2(end.y - prev.y, end.x - prev.x), CYAN);
    else {
      const m = routePoint(s.id, 0.5);
      ctx.strokeStyle = '#e05a4f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(m.x - 8, m.y - 8); ctx.lineTo(m.x + 8, m.y + 8); ctx.moveTo(m.x + 8, m.y - 8); ctx.lineTo(m.x - 8, m.y + 8); ctx.stroke();
    }
  }
  for (const p of route.parcels) {
    const pt = parcelPoint(p);
    if (pt.held) {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 13 + (scene.beat % 2) * 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#e05a4f'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#e05a4f'; ctx.fillRect(pt.x - 6, pt.y - 6, 12, 12);
      text(ctx, `held #${p.id}`, pt.x + 18, pt.y + 5, 'left', '#f0a49c', 15);
    } else {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = p.mineral > p.water ? '#d8c9a0' : CYAN; ctx.fill();
      ctx.strokeStyle = EDGE; ctx.lineWidth = 2; ctx.stroke();
    }
    if (scene.lensWater) text(ctx, `#${p.id}`, pt.x + 10, pt.y - 10, 'left', CYAN, 14);
  }
}

function arrowhead(ctx, x, y, ang, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath(); ctx.moveTo(-12, -8); ctx.lineTo(0, 0); ctx.lineTo(-12, 8);
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();
}

// Pocket-crystal colours per concept.html §minerals: pointed = quartz (clear),
// prismatic = tourmaline (green), blocky = mineral-neutral pale feldspar-grey.
// Garnet belongs to the host rock only and never colours a pocket crystal.
export const CRYSTAL_COLOURS = {
  pointed: { fill: '#8fc0cb', edge: '#d6eeef', facet: 'rgba(241,245,229,0.7)' },
  prismatic: { fill: '#5f9a6e', edge: '#a9d3a4', facet: 'rgba(230,245,230,0.6)' },
  blocky: { fill: '#b7b2a2', edge: '#e0dccd', facet: 'rgba(255,250,235,0.55)' },
  'ash-dulled': { fill: '#9e9b93', edge: '#c9c6bd', facet: 'rgba(60,58,54,0.6)' },
  altered: { fill: '#c09268', edge: '#e2c3a0', facet: 'rgba(255,236,210,0.6)' },
};
export const GARNET_HOST = { fill: '#a86273', edge: '#db9d9a' };

export function crystalColours(c) {
  if (c.alteration === 'ash-dulled') return CRYSTAL_COLOURS['ash-dulled'];
  if (c.alteration && c.alteration !== 'none') return CRYSTAL_COLOURS.altered;
  return CRYSTAL_COLOURS[c.family] || CRYSTAL_COLOURS.pointed;
}

// View-only caches, cleared whenever the scene seed changes or the beat runs
// backwards (new seed / snapshot load).
const prismCache = new Map();
const cavityCache = new Map();
let viewSeed = null, viewBeat = -1;

export function resetViewCaches() {
  prismCache.clear();
  cavityCache.clear();
  viewSeed = null; viewBeat = -1;
}

export function viewCacheSize() { return prismCache.size + cavityCache.size; }

export function syncViewCaches(scene) {
  if (scene.seed !== viewSeed || scene.beat < viewBeat) {
    prismCache.clear(); cavityCache.clear();
    viewSeed = scene.seed;
  }
  viewBeat = scene.beat;
}

function prismsFor(c, seed, cap) {
  let e = prismCache.get(c.id);
  if (!e || e.size !== c.size || e.cap !== cap) {
    e = { size: c.size, cap, prisms: clusterPrisms(c, [0, 0], seed, cap) };
    prismCache.set(c.id, e);
  }
  return e.prisms;
}

function drawCrystalCut(ctx, c, ox, oy, beat, seed, cap) {
  const target = crystalHeight(c.size);
  const k = target > 0 ? easedHeight(c, beat) / target : 0;
  const col = crystalColours(c);
  const n = c.bands.length;
  for (const p of prismsFor(c, seed, cap)) {
    const h = p.h * k * CRYSTAL_SCALE;
    const w = p.w * 70;
    if (h < 1) continue;
    ctx.save();
    ctx.translate(ox + p.x * 60, oy);
    ctx.rotate(p.lean);
    ctx.beginPath();
    if (c.shape === 'blocky') {
      ctx.rect(-w, -h, w * 2, h);
    } else {
      const tip = c.shape === 'prismatic' ? Math.min(h * 0.15, w) : Math.min(h * 0.3, w * 2);
      ctx.moveTo(-w, 0); ctx.lineTo(-w, -h + tip); ctx.lineTo(0, -h); ctx.lineTo(w, -h + tip); ctx.lineTo(w, 0);
      ctx.closePath();
    }
    ctx.fillStyle = col.fill; ctx.fill();
    ctx.strokeStyle = col.edge; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h);
    ctx.strokeStyle = col.facet; ctx.lineWidth = 1; ctx.stroke();
    if (n) {
      ctx.strokeStyle = BAND; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < n; i++) { const y = -h * (i + 1) / (n + 1); ctx.moveTo(-w, y); ctx.lineTo(w, y); }
      ctx.stroke();
    }
    if (c.alteration === 'ash-dulled') {
      ctx.strokeStyle = 'rgba(40,40,40,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = -h + 4; y < 0; y += 6) { ctx.moveTo(-w, y + 3); ctx.lineTo(w, y - 3); }
      ctx.stroke();
    }
    ctx.restore();
  }
  if (c.outer) {
    ctx.strokeStyle = BAND; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ox - 34, oy + 4); ctx.lineTo(ox + 34, oy + 4); ctx.stroke();
  }
}

function drawPocketCavity(ctx, scene) {
  // WS-3: one cavity per pocket, each with its own spot table and LOD.
  // Pocket[0]'s crystals are read through scene.crystals — the v1-compat
  // view is authoritative for the main pocket (tests re-point it directly).
  for (let pi = 0; pi < scene.pockets.length; pi++) {
    const pk = scene.pockets[pi];
    const pkCrystals = pi === 0 ? scene.crystals : pk.crystals;
    const box = CAVITIES[pk.node] || CAVITIES.pocket;
    const cacheKey = pk.node;
    let shape = cavityCache.get(cacheKey);
    if (!shape) { shape = cavityShape(box); cavityCache.set(cacheKey, shape); }
    path(ctx, shape); ctx.closePath();
    ctx.fillStyle = mix('#101d27', '#1c2a33', 1 - pk.openSpace.level / 100); ctx.fill();
    ctx.strokeStyle = '#b5a38c'; ctx.lineWidth = 12; ctx.stroke();
    ctx.save();
    path(ctx, shape); ctx.closePath(); ctx.clip();
    // Hatched section rim inside the wall.
    ctx.strokeStyle = 'rgba(181,163,140,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = box.x0 - 200; x < box.x1; x += 14) { ctx.moveTo(x, box.top - 20); ctx.lineTo(x + 40, box.top + 10); }
    ctx.stroke();
    const depth = Math.min(1, pk.fluid.level / 200);
    const fy = box.floor + 20 - depth * 150;
    ctx.fillStyle = 'rgba(61,111,154,0.55)';
    ctx.fillRect(box.x0 - 20, fy, box.x1 - box.x0 + 40, box.floor - fy + 40);
    ctx.strokeStyle = 'rgba(138,210,215,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(box.x0 - 20, fy); ctx.lineTo(box.x1 + 20, fy); ctx.stroke();
    const slots = crystalSlots(pkCrystals, box.spots);
    for (let i = 0; i < slots.drawn.length; i++) drawCrystalCut(ctx, slots.drawn[i], slots.spots[i], box.floor, scene.beat, scene.seed, slots.prismCap);
    if (slots.overflow.length) {
      // Aggregate marker: one stub cluster stands for every crystal beyond the slots.
      const x = slots.overflowSpot, y = box.floor;
      ctx.fillStyle = '#8fa59e'; ctx.strokeStyle = '#d6eeef'; ctx.lineWidth = 1.5;
      for (let j = -1; j <= 1; j++) {
        ctx.beginPath(); ctx.moveTo(x + j * 14 - 6, y); ctx.lineTo(x + j * 14, y - 26 + Math.abs(j) * 8); ctx.lineTo(x + j * 14 + 6, y); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    }
    // Earned halos (ruling 4): fixed position marks, one per halo kind with
    // a nonzero count. No per-frame allocation — fixed offsets per pocket.
    const haloKinds = ['andalusite', 'sillimanite', 'tourmaline', 'holmquistite'];
    const HALO_MARKS = { andalusite: '#e8a06a', sillimanite: '#f2c9a0', tourmaline: '#7fbf8e', holmquistite: '#b9a6d8' };
    for (let hi = 0; hi < haloKinds.length; hi++) {
      const count = pk.halos[haloKinds[hi]] || 0;
      if (!count) continue;
      ctx.fillStyle = HALO_MARKS[haloKinds[hi]];
      const hx = box.x0 + 14 + hi * 16, hy = box.top + 10;
      ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = EDGE; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
    if (slots.overflow.length) text(ctx, `+${slots.overflow.length} more`, slots.overflowSpot, box.floor - 40, 'center', '#d6eeef', 16);
  }
}

function drawLabels(ctx, scene) {
  const s = scene.surface;
  text(ctx, 'GROTTO RECHARGE', 741, 167);
  text(ctx, `pool ${s.pool.label} · plants ${s.plant.label}`, 741, 92, 'left', '#91aaa7', 15);
  text(ctx, `ash ${s.ash.label} · rock ${s.rock.label} · organic ${s.organic.label}`, 741, 116, 'left', '#91aaa7', 15);
  text(ctx, 'MICROFRACTURES', 728, 440);
  let open = 0;
  for (const g of scene.route.segments) if (g.open) open++;
  text(ctx, `${open} of ${scene.route.segments.length} open · ${scene.route.parcels.length} in transit`, 728, 475, 'left', '#91aaa7', 15);
  // WS-3: one label block per pocket, positioned beside its cavity.
  const LABEL_POS = { pocket: [728, 615], pocketB: [770, 560], pocketC: [40, 560] };
  const NAMES = { pocket: 'INHERITED POCKET', pocketB: 'POCKET B · conduct', pocketC: 'POCKET C · bypassed' };
  for (const pk of scene.pockets) {
    const [lx, ly] = LABEL_POS[pk.node] || LABEL_POS.pocket;
    const halos = (pk.halos.andalusite ? 'a' : '') + (pk.halos.sillimanite ? 's' : '') + (pk.halos.tourmaline ? 't' : '') + (pk.halos.holmquistite ? 'h' : '');
    text(ctx, NAMES[pk.node] || pk.node, lx, ly);
    text(ctx, `fluid ${pk.fluid.label} · space ${pk.openSpace.label}`, lx, ly + 37, 'left', '#91aaa7', 15);
    text(ctx, `mineral ${pk.mineral.label} · alkali ${pk.alkali.label}${halos ? ` · halos ${halos}` : ''}`, lx, ly + 61, 'left', '#91aaa7', 15);
  }
  const I = scene.intrusion;
  text(ctx, 'DEEP INTRUSION', 688, 861);
  text(ctx, `temperature ${I.heat.label} · stock ${I.stock.label}${I.depleted ? ' · depleted' : ''}`, 688, 900, 'left', '#91aaa7', 15);
  text(ctx, 'GARNET IN HOST', 40, 730, 'left', '#d2dfd9', 15);
  // Crystal labels under each pocket's cavity.
  for (const pk of scene.pockets) {
    const box = CAVITIES[pk.node] || CAVITIES.pocket;
    const slots = crystalSlots(pk.crystals, box.spots);
    for (let i = 0; i < slots.drawn.length; i++) {
      const c = slots.drawn[i];
      text(ctx, `${c.id} · ${c.family} · ${c.sizeLabel}${c.alteration === 'ash-dulled' ? ' · dulled' : ''}`, slots.spots[i], box.floor + 46 + (i % 2) * 22, 'center', '#d6eeef', 14);
    }
  }
  if (scene.lensWater) text(ctx, 'Lens: water paths', 40, 60, 'left', CYAN, 17);
  text(ctx, `CUTAWAY · BEAT ${scene.beat}`, 40, 1040, 'left', '#91aaa7', 15);
}

export function drawCutaway(ctx, scene, w, h, t) {
  syncViewCaches(scene);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const layer = staticCanvas(ctx);
  if (layer) ctx.drawImage(layer, 0, 0, w, h);
  ctx.save();
  ctx.scale(w / 1000, h / 1080);
  if (!layer) drawStatic(ctx);
  drawCanopy(ctx, scene.surface, t);
  drawIntrusion(ctx, scene.intrusion);
  drawFractures(ctx, scene);
  drawPocketCavity(ctx, scene);
  drawLabels(ctx, scene);
  ctx.restore();
}

let frameNo = 0;

// Thin draw entry point: one field-guide cutaway.
export function draw(ctx, scene, w, h) {
  frameNo++;
  drawCutaway(ctx, scene, w || CUT_W, h || CUT_H, frameNo);
}
