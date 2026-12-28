// The Grotto Below — headless simulation (Slice 1).
//
// Design Plan §4: abstract state domains (Surface, Route, Pocket, Crystals,
// History), fixed beat step, update order per beat, single-owner parcel
// ledger (move-not-copy), forkable per-subsystem RNG streams (keel R10a).
//
// Dependency-free plain ESM. No rendering, no DOM. Its only import is the
// pure card-definition table in cards.js (PLAN-LITE-COS-CARDS).
import { matchCard, resolveCard } from './cards.js';

// ---------------------------------------------------------------------------
// Constants (Design Plan: "One game beat is an abstract unit"; 2 beats/s
// convention; fixed step so rendering frame rate never alters outcomes.)
// ---------------------------------------------------------------------------

export const BEAT_SECONDS = 0.5; // 2 beats/s (Design Plan convention)
export const SAVE_VERSION = 2; // R10b: additive-only, explicit version field
export const MAX_PARCELS = 16; // bounded in-transit parcel count
export const MAX_HISTORY = 500; // bounded world history
export const MAX_CRYSTAL_HISTORY = 24; // bounded per-crystal history
export const DISPATCH_THRESHOLD = 9; // pool level required to dispatch
export const PARCEL_WATER = 4; // bounded parcel: water amount
export const PARCEL_MINERAL_MAX = 2; // bounded parcel: mineral cap
export const POOL_CAP = 100;
export const POCKET_FLUID_CAP = 200;
export const DEEP_INTERVAL = 6; // beats between deep vein dispatches
export const DEEP_WARMUP = 30; // beats before the intrusion builds pressure to pump
export const DEEP_HEAT_MIN = 45; // intrusion must be at least this hot to pump
export const HALO_CAP = 40; // bounded per-pocket halo counter
export const HALO_HEAT_STEP = 150; // hot beats per andalusite halo point
export const SPECIES_KEYS = ['silica', 'carbonate', 'acidity', 'boron', 'lithium'];

// WS-3 network (G1): the v1 pool→junction→pocket graph plus a routed rising
// vein from the intrusion (G2). `pocket` keeps its node id so every v1 path
// and assertion still holds. veinSide starts sealed: pocketC is bypassed
// until a tremor opens it.
const DEFAULT_SEGMENTS = {
  upper: { from: 'pool', to: 'junction', travelBeats: 3, open: true },
  main: { from: 'junction', to: 'pocket', travelBeats: 3, open: true },
  alt: { from: 'junction', to: 'pocket', travelBeats: 5, open: true },
  veinMain: { from: 'intrusion', to: 'pocket', travelBeats: 4, open: true },
  veinSpur: { from: 'pocket', to: 'pocketB', travelBeats: 3, open: true },
  veinSide: { from: 'intrusion', to: 'pocketC', travelBeats: 6, open: false },
};

// Pocket roles (one table entry per variant, R10d): trap = deep flow
// terminates here; conduct = fed by flow conducted through another pocket;
// bypass = receives nothing while its vein is sealed.
const POCKET_ROLES = { pocket: 'trap', pocketB: 'conduct', pocketC: 'bypass' };

// Deep (magmatic/internal) reservoir — WS-3 makes it the intrusion that
// feeds a routed rising vein instead of a constant drip into the pocket.
const DEFAULT_DEEP = { water: 0.15, mineral: 0.1 };
const DEFAULT_INTRUSION = { heat: 70, water: 40, mineral: 20 };

// Deep parcel species concentrations (ruling 4: fixed-step saturation model,
// 5 species; concentrations like parcel alkali/acid, not ledger-tracked).
const DEEP_SPECIES = { silica: 3, carbonate: 0, acidity: 1, boron: 2, lithium: 1 };

// Saturation thresholds per species (temperature-dependent where the review
// says so; silica solubility rises with heat, carbonate falls).
function satThreshold(species, temp, acidity) {
  if (species === 'silica') return 4 + 0.06 * temp;
  if (species === 'carbonate') return Math.max(1, 8 - 0.05 * temp - 0.02 * acidity);
  if (species === 'boron') return 3;
  if (species === 'lithium') return 2;
  return Infinity; // acidity is a modifier, never deposits
}

// ---------------------------------------------------------------------------
// Seeded, forkable PRNG (sfc32) — house pattern from games/msp-sim/src/rng.ts.
// Each subsystem forks its own stream so adding randomness in one subsystem
// never shifts the others (R10a anti-divergence rule).
// ---------------------------------------------------------------------------

function hashStr(str) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

export class Rng {
  constructor(seed) {
    this.seed = seed;
    const s = hashStr(seed);
    this.a = s[0]; this.b = s[1]; this.c = s[2]; this.d = s[3];
    for (let i = 0; i < 12; i++) this.next();
  }
  next() {
    this.a >>>= 0; this.b >>>= 0; this.c >>>= 0; this.d >>>= 0;
    let t = (this.a + this.b) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.d = (this.d + 1) | 0;
    t = (t + this.d) | 0;
    this.c = (this.c + t) | 0;
    return (t >>> 0) / 4294967296;
  }
  fork(name) { return new Rng(`${this.seed}/${name}`); }
  chance(p) { return this.next() < p; }
  int(min, max) { return min + Math.floor(this.next() * (max - min + 1)); }
  pick(xs) {
    if (xs.length === 0) throw new Error('pick from empty array');
    return xs[Math.floor(this.next() * xs.length)];
  }
  state() { return [this.a, this.b, this.c, this.d]; }
  setState(s) { this.a = s[0]; this.b = s[1]; this.c = s[2]; this.d = s[3]; }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// Shortest open path from -> to over open segments (tiny graph, DFS, no
// closures). Returns array of segment ids or null.
function findPath(segments, from, to) {
  let best = null;
  const visit = (node, acc, beats) => {
    if (acc.length > 4) return; // graph is tiny; guard anyway
    for (const id in segments) {
      const seg = segments[id];
      if (seg.from !== node || !seg.open) continue;
      if (acc.indexOf(id) !== -1) continue;
      if (seg.to === to) {
        if (best === null || beats + seg.travelBeats < best.beats) {
          best = { path: acc.concat(id), beats: beats + seg.travelBeats };
        }
        continue;
      }
      visit(seg.to, acc.concat(id), beats + seg.travelBeats);
    }
  };
  visit(from, [], 0);
  return best === null ? null : best.path;
}

function pathTravel(segments, path) {
  let t = 0;
  for (let i = 0; i < path.length; i++) t += segments[path[i]].travelBeats;
  return t;
}

// ---------------------------------------------------------------------------
// World creation
// ---------------------------------------------------------------------------

export function createWorld(seed, opts) {
  opts = opts || {};
  const deep = Object.assign({ water: DEFAULT_DEEP.water, mineral: DEFAULT_DEEP.mineral }, opts.deep || {});
  const segments = {};
  for (const id in DEFAULT_SEGMENTS) {
    const d = DEFAULT_SEGMENTS[id];
    const o = (opts.segments && opts.segments[id]) || {};
    segments[id] = {
      from: d.from, to: d.to,
      travelBeats: o.travelBeats !== undefined ? o.travelBeats : d.travelBeats,
      open: o.open !== undefined ? !!o.open : d.open,
    };
  }

  const root = new Rng(String(seed));
  const rng = {
    surface: root.fork('surface'),
    route: root.fork('route'),
    pocket: root.fork('pocket'),
    crystals: root.fork('crystals'),
    // WS-3: new fork so existing streams are untouched (R10a). Seeds the
    // inherited assemblages of pockets B/C and per-pocket quirks.
    assemblage: root.fork('assemblage'),
    cards: root.fork('cards'),
  };
  // Slice 3: per-site variation from a NEW fork, so existing streams are
  // untouched (R10a). Rock reactivity shapes storm runoff; pocket buffer
  // decides whether ash-bearing fluid can visibly alter a face (§10 nuance).
  const site = root.fork('site');
  const rockReactivity = site.int(10, 90);
  const buffer = site.int(5, 70);

  // WS-3 (G1): multiple inherited pockets. Pocket 0 keeps the v1 state shape
  // and the v1 crystals; pockets B/C are smaller inherited pockets with
  // seeded assemblages. Roles come from POCKET_ROLES (one entry per variant).
  const crystals = [];
  const families = ['pointed', 'blocky', 'prismatic'];
  for (let i = 0; i < families.length; i++) {
    crystals.push({
      id: i + 1,
      family: families[i],
      size: rng.crystals.int(5, 15),
      habit: families[i] === 'prismatic' ? 'cluster' : 'single',
      colourVariant: 'clear',
      zones: [],
      alteration: 'none',
      history: [],
    });
  }

  const pockets = [];
  const pocketDefs = [
    { node: 'pocket', spots: 3, assemblage: crystals },
    { node: 'pocketB', spots: 2, assemblage: null }, // seeded below
    { node: 'pocketC', spots: 2, assemblage: null }, // seeded below
  ];
  for (let pi = 0; pi < pocketDefs.length; pi++) {
    const def = pocketDefs[pi];
    const list = def.assemblage || [];
    const pocket = {
      node: def.node,
      role: POCKET_ROLES[def.node],
      spots: def.spots,
      temperatureIndex: 55, pressureIndex: 50, fluidBalance: 10,
      availableIngredients: { mineral: 2 },
      alkaliIndex: 20, acidIndex: 30, openSpace: 60, buffer,
      // Ruling 1: garnet is the inherited signpost — present in every
      // inherited pocket regardless of later activity; never grown in play.
      inheritedGarnet: true,
      genesis: 'inherited',
      // Earned alteration halos (ruling 4): visible only where heat/fluid
      // from the network actually reached. Heat exposure is a counter.
      halos: { andalusite: 0, sillimanite: 0, tourmaline: 0, holmquistite: 0 },
      heatExposure: 0,
      deepConnected: false, // set true on the first deep arrival (history gate)
      species: { silica: 0, carbonate: 0, acidity: 0, boron: 0, lithium: 0 },
      crystals: list,
    };
    if (pi > 0) {
      // Seeded assemblage: 2 crystals sized to the 2-spot table so side
      // pockets never overflow (density pass contract).
      const n = def.spots;
      for (let i = 0; i < n; i++) {
        list.push({
          id: rng.assemblage.int(100, 899),
          family: rng.assemblage.pick(families),
          size: rng.assemblage.int(3, 9),
          habit: 'single',
          colourVariant: 'clear',
          zones: [],
          alteration: 'none',
          history: [],
        });
      }
      pocket.buffer = rng.assemblage.int(5, 70);
    }
    pockets.push(pocket);
  }

  const sim = {
    seed: String(seed),
    beat: 0,
    deep,
    // WS-3 (G2): the intrusion is the deep source. It cools slowly and
    // recharges its own water/mineral stock; the vein pumps from the stock.
    intrusion: {
      heat: DEFAULT_INTRUSION.heat,
      water: DEFAULT_INTRUSION.water,
      mineral: DEFAULT_INTRUSION.mineral,
      depleted: { mineral: false, water: false },
    },
    surface: {
      poolLevel: 0, plantCover: 40, organicActivity: 30,
      ash: 0, exposedRock: 20, dissolvedMaterial: 3,
      rockReactivity, runoff: 0,
    },
    route: { segments, parcels: [] },
    pockets,
    // v1 compatibility view of pockets[0] (same object; tests and render
    // keep reading sim.pocket until the WS-3 render lands).
    pocket: pockets[0],
    crystals,
    history: [],
    ledger: {
      // WS-3: three pockets start with fluidBalance 10 / mineral 2 each.
      initialWater: 30, // sum of pocket fluidBalance at creation (pool empty)
      initialMineral: 9, // dissolvedMaterial 3 + 2 mineral per pocket
      sources: { rain: 0, deepWater: 0, deepMineral: 0, weathering: 0, dissolution: 0 },
      sinks: { outflowWater: 0, outflowMineral: 0, evaporation: 0, growthWater: 0, growthMineral: 0, depletedWater: 0 },
    },
    stats: {
      dispatches: 0, surfaceArrivals: 0, held: 0, reroutes: 0,
      resumed: 0, corrections: 0, growthEvents: 0, dissolutionEvents: 0,
      deepDispatches: 0, deepArrivals: 0, tolls: 0,
    },
    pendingActions: [],
    scheduled: [],
    cardLog: [],
    nextCardBeat: 0,
    nextRequestBeat: 0,
    pendingCard: null,
    _cardCue: null,
    nextParcelId: 1,
    deepDispatchCount: 0,
    _rng: rng,
  };
  return sim;
}

// ---------------------------------------------------------------------------
// Interventions (Design Plan §4 step 1: applied at the start of a beat)
// ---------------------------------------------------------------------------

export function act(sim, name, arg) {
  sim.pendingActions.push({ name, arg: arg === undefined ? null : arg });
}

export function schedule(sim, beat, name, arg) {
  sim.scheduled.push({ beat, name, arg: arg === undefined ? null : arg });
}

function applyAction(sim, name, arg) {
  const S = sim.surface;
  if (INTERVENTION_NOTES[name]) logEvent(sim, 'intervention', INTERVENTION_NOTES[name]);
  switch (name) {
    case 'addVegetation':
      S.plantCover = clamp(S.plantCover + 10, 0, 100);
      S.organicActivity = clamp(S.organicActivity + 4, 0, 100);
      break;
    case 'rain': {
      const amt = typeof arg === 'number' ? arg : 8;
      S.poolLevel += amt;
      sim.ledger.sources.rain += amt;
      if (S.poolLevel > POOL_CAP) {
        sim.ledger.sinks.outflowWater += S.poolLevel - POOL_CAP; // named sink: outflow
        S.poolLevel = POOL_CAP;
      }
      break;
    }
    case 'storm': {
      // Heavy storm: runoff can expose fresh rock and move material
      // (Design Plan §5). Excess pool water leaves via the outflow sink.
      const amt = 24;
      S.poolLevel += amt;
      sim.ledger.sources.rain += amt;
      if (S.poolLevel > POOL_CAP) {
        sim.ledger.sinks.outflowWater += S.poolLevel - POOL_CAP;
        S.poolLevel = POOL_CAP;
      }
      // Material moved depends on how reactive the exposed rock is (site).
      const rock = 8, mat = 1 + Math.round(S.rockReactivity / 15);
      S.exposedRock = clamp(S.exposedRock + rock, 0, 100);
      S.runoff = 12; // parcels dispatched in the next 12 beats carry runoff
      S.dissolvedMaterial += mat;
      sim.ledger.sources.weathering += mat; // rock -> dissolved material
      break;
    }
    case 'fire': {
      // Wildfire: ash can temporarily make water more alkaline (§5).
      S.plantCover = clamp(S.plantCover - 40, 0, 100);
      S.organicActivity = clamp(S.organicActivity - 20, 0, 100);
      S.ash = clamp(S.ash + 30, 0, 100);
      break;
    }
    case 'injectWater': { // test/diagnostic: put water in the surface pool
      const amt = typeof arg === 'number' ? arg : 10;
      S.poolLevel += amt;
      sim.ledger.sources.rain += amt;
      if (S.poolLevel > POOL_CAP) {
        sim.ledger.sinks.outflowWater += S.poolLevel - POOL_CAP;
        S.poolLevel = POOL_CAP;
      }
      break;
    }
    case 'tremor': {
      // Opens or closes ONE modeled segment (route stream) and nudges
      // pressure. Connectivity is recomputed by the normal gate (§5).
      const ids = Object.keys(sim.route.segments);
      const id = arg && sim.route.segments[arg] ? arg : sim._rng.route.pick(ids);
      const seg = sim.route.segments[id];
      seg.open = !seg.open;
      sim.pocket.pressureIndex = clamp(sim.pocket.pressureIndex + (seg.open ? -3 : 3), 0, 100);
      sim.stats.tremors = (sim.stats.tremors || 0) + 1;
      logEvent(sim, 'tremor', `tremor ${seg.open ? 'opened' : 'closed'} segment ${id}; network recomputed`);
      // Door A (F4 balance, 2026-12-27): any tremor also cracks the sealed
      // side vein open, so the side chamber is reachable without the Feed
      // Side card. Once open it stays open (Rest Side can close it again).
      const side = sim.route.segments.veinSide;
      if (side && !side.open && id !== 'veinSide') {
        side.open = true;
        logEvent(sim, 'tremor', 'tremor shook the side vein open');
      }
      break;
    }
    case 'closeSegment':
      if (sim.route.segments[arg]) sim.route.segments[arg].open = false;
      break;
    case 'openSegment':
      if (sim.route.segments[arg]) sim.route.segments[arg].open = true;
      break;
    case 'depleteIngredient': {
      // "Remove a required ingredient from all modeled sources" (§10
      // Material limits): strip it from the intrusion stock, the surface
      // stock and every pocket stock. Tracked quantities never go negative.
      // Parcels in transit are stripped too (single-owner: removed, not moved).
      if (arg === 'mineral') {
        sim.deep.mineral = 0;
        sim.intrusion.mineral = 0;
        sim.intrusion.depleted.mineral = true; // vein stops pumping mineral
        sim.ledger.sinks.outflowMineral += sim.surface.dissolvedMaterial; // named loss
        sim.surface.dissolvedMaterial = 0;
        for (const pk of sim.pockets) {
          sim.ledger.sinks.outflowMineral += pk.availableIngredients.mineral;
          pk.availableIngredients.mineral = 0;
        }
        const transit = sim.route.parcels;
        for (let i = 0; i < transit.length; i++) {
          sim.ledger.sinks.outflowMineral += transit[i].composition.mineral; // named loss: in-transit
          transit[i].composition.mineral = 0;
        }
      } else if (arg === 'water') {
        sim.deep.water = 0;
        sim.intrusion.water = 0;
        sim.intrusion.depleted.water = true; // vein stops pumping water
        sim.ledger.sinks.evaporation += sim.surface.poolLevel;
        sim.surface.poolLevel = 0;
        for (const pk of sim.pockets) {
          sim.ledger.sinks.evaporation += pk.fluidBalance;
          pk.fluidBalance = 0;
        }
        const transit = sim.route.parcels;
        for (let i = 0; i < transit.length; i++) {
          sim.ledger.sinks.depletedWater += transit[i].composition.water; // named loss: in-transit
          transit[i].composition.water = 0;
        }
      }
      break;
    }
    case 'requestCard':
      requestCardNow(sim);
      break;
    default:
      break; // unknown actions are ignored (no-op), never throw mid-beat
  }
}

const INTERVENTION_NOTES = {
  addVegetation: 'vegetation added on the surface',
  storm: 'heavy storm over the grotto',
  fire: 'wildfire burned the surface',
  tremor: 'tremor shook the fracture network',
};

// ---------------------------------------------------------------------------
// History (Design Plan §4: "written only when state changes", bounded)
// ---------------------------------------------------------------------------

function logEvent(sim, kind, note) {
  sim.history.push({ beat: sim.beat, kind, note });
  if (sim.history.length > MAX_HISTORY) sim.history.shift();
}

function logCrystal(sim, crystal, kind, note) {
  crystal.history.push({ beat: sim.beat, kind, note });
  if (crystal.history.length > MAX_CRYSTAL_HISTORY) crystal.history.shift();
  logEvent(sim, kind, note);
}

// Side-pocket variant: the crystal's own biography is always complete, but
// per-crystal chatter from pockets B/C stays out of the bounded world
// history — with three pockets growing, per-crystal events would crowd out
// world-level causality (interventions, arrivals, halos) from the window.
// The main pocket keeps dual logging (its crystals are the player's home
// view); side-pocket biographies are read through the Lens.
function logSideCrystal(sim, crystal, kind, note) {
  crystal.history.push({ beat: sim.beat, kind, note });
  if (crystal.history.length > MAX_CRYSTAL_HISTORY) crystal.history.shift();
}

// ---------------------------------------------------------------------------
// Beat step — update order is the Design Plan §4 list, verbatim in intent:
// (1) interventions/scheduled events, (2) surface conditions, (3) route gate +
//     parcel dispatch, (4) move parcels (hold/reroute, never duplicate, never
//     cross a sealed segment), (5) arrivals + internal pocket processes,
// (6) crystal growth/dissolution/alteration + causal records,
// (7) refresh cues (no-op headless).
// ---------------------------------------------------------------------------

export function step(sim) {
  sim.beat++;

  // (1) Apply selected interventions and scheduled events.
  for (let i = 0; i < sim.pendingActions.length; i++) {
    applyAction(sim, sim.pendingActions[i].name, sim.pendingActions[i].arg);
  }
  sim.pendingActions.length = 0;
  if (sim.scheduled.length > 0) {
    for (let i = 0; i < sim.scheduled.length; i++) {
      if (sim.scheduled[i].beat <= sim.beat) {
        applyAction(sim, sim.scheduled[i].name, sim.scheduled[i].arg);
        sim.scheduled.splice(i, 1);
        i--;
      }
    }
  }

  // (2) Update surface conditions: rainfall/runoff, cover, ash, weathering,
  // material that can plausibly dissolve or move.
  const S = sim.surface;
  if (S.exposedRock > 0) {
    const w = 0.02 * (S.exposedRock / 100) + 0.005;
    S.dissolvedMaterial += w;
    sim.ledger.sources.weathering += w; // named source: weathering
  }
  if (S.poolLevel > 0) {
    const ev = Math.min(S.poolLevel, 0.05);
    S.poolLevel -= ev;
    sim.ledger.sinks.evaporation += ev; // named sink: evaporation
  }
  if (S.organicActivity > 0 && S.plantCover < 100 && sim._rng.surface.chance(0.01)) {
    S.plantCover = clamp(S.plantCover + 1, 0, 100);
  }
  if (S.ash > 0) S.ash = clamp(S.ash - 0.01, 0, 100);
  if (S.runoff > 0) S.runoff--;

  // (3a) Surface recharge (G3: recharge descends). Queue a bounded parcel
  // with composition, direction and arrival node.
  const R = sim.route;
  if (S.poolLevel >= DISPATCH_THRESHOLD + PARCEL_WATER && R.parcels.length < MAX_PARCELS) {
    const path = findPath(R.segments, 'pool', 'pocket');
    if (path !== null) {
      const water = PARCEL_WATER;
      const mineral = Math.min(S.dissolvedMaterial, PARCEL_MINERAL_MAX);
      // Provenance tags: what surface conditions this water carried. Used
      // for honest causal notes, never as a guaranteed outcome.
      const tags = [];
      if (S.runoff > 0) tags.push('storm');
      if (S.ash >= 10) tags.push('ash');
      S.poolLevel -= water; // explicit transfer: surface -> transit
      S.dissolvedMaterial -= mineral;
      const parcel = {
        id: sim.nextParcelId++,
        dir: 'down', // G3: surface recharge descends
        dest: 'pocket',
        composition: {
          water, mineral,
          // concentrations influenced by surface state, not conserved amounts
          alkali: S.ash / 10,
          acid: S.organicActivity / 25,
          // Ruling 6: recharge carries the substrate's signature. Species
          // are concentrations (not ledger-tracked), like alkali/acid.
          species: {
            silica: Math.min(4, S.dissolvedMaterial / 2),
            carbonate: Math.min(4, S.exposedRock / 25),
            acidity: S.organicActivity / 25,
            boron: 0,
            lithium: 0,
          },
        },
        tags,
        path,
        seg: 0,
        progress: 0,
        dispatchBeat: sim.beat,
        held: false, heldNode: null, heldSeg: null,
      };
      R.parcels.push(parcel);
      sim.stats.dispatches++;
      logEvent(sim, 'dispatch', `parcel ${parcel.id} dispatched, ${pathTravel(R.segments, path)} beats to pocket`);
      if (tags.indexOf('ash') !== -1) cue(sim, { kind: 'ash', parcelId: parcel.id });
    } else if (S.poolLevel > POOL_CAP) {
      sim.ledger.sinks.outflowWater += S.poolLevel - POOL_CAP;
      S.poolLevel = POOL_CAP;
    }
  }

  // (3b) Deep vein dispatch (G2/G3: deep-origin rising flow is primary).
  // The intrusion cools slowly and recharges its own stock; every
  // DEEP_INTERVAL beats it pumps one parcel up an open vein toward the next
  // pocket in rotation. Deterministic cadence — no RNG in dispatch. The
  // DEEP_WARMUP gate models pressure build-up: a fresh intrusion takes time
  // before its first pump, so early-game beats stay surface-only.
  const I = sim.intrusion;
  I.heat = Math.max(40, I.heat - 0.001);
  if (!I.depleted.water) I.water = Math.min(80, I.water + 0.8);
  if (!I.depleted.mineral) I.mineral = Math.min(50, I.mineral + 0.4);
  if (sim.beat >= DEEP_WARMUP && sim.beat % DEEP_INTERVAL === 0 && I.heat >= DEEP_HEAT_MIN
    && I.water >= PARCEL_WATER && I.mineral >= 1
    && R.parcels.length < MAX_PARCELS) {
    // Rotation over pockets with an open path from the intrusion, ordered by
    // pocket index. Deterministic; skips pockets whose vein is sealed.
    const reachable = [];
    for (let pi = 0; pi < sim.pockets.length; pi++) {
      const path = findPath(R.segments, 'intrusion', sim.pockets[pi].node);
      if (path !== null) reachable.push({ pi, path });
    }
    if (reachable.length > 0) {
      const pick = reachable[sim.deepDispatchCount % reachable.length];
      const target = sim.pockets[pick.pi];
      const mineral = Math.min(I.mineral, PARCEL_MINERAL_MAX);
      I.water -= PARCEL_WATER; // explicit transfer: intrusion -> transit
      I.mineral -= mineral;
      // Named sources: the vein's load leaves the intrusion stock and enters
      // the tracked ledger at emission, so the audit balances end to end.
      sim.ledger.sources.deepWater += PARCEL_WATER;
      sim.ledger.sources.deepMineral += mineral;
      const parcel = {
        id: sim.nextParcelId++,
        dir: 'up', // G3: deep supply rises
        dest: target.node,
        composition: {
          water: PARCEL_WATER, mineral,
          alkali: 0, acid: DEEP_SPECIES.acidity,
          species: {
            silica: DEEP_SPECIES.silica, carbonate: DEEP_SPECIES.carbonate,
            acidity: DEEP_SPECIES.acidity, boron: DEEP_SPECIES.boron,
            lithium: DEEP_SPECIES.lithium,
          },
        },
        tags: ['deep'],
        path: pick.path,
        seg: 0,
        progress: 0,
        dispatchBeat: sim.beat,
        held: false, heldNode: null, heldSeg: null,
      };
      R.parcels.push(parcel);
      const firstPump = sim.deepDispatchCount === 0;
      sim.deepDispatchCount++;
      sim.stats.deepDispatches++;
      // Routine cadence is tracked in stats, not history: per-parcel deep
      // telemetry would flood the bounded history and evict meaningful
      // events. Only the first pump is a state change worth recording.
      if (firstPump) logEvent(sim, 'dispatch', `the intrusion's vein began pumping toward ${target.node}`);
    }
  }

  // (4) Move parcels along the route. If a segment closes, hold or reroute
  // per the rule; never duplicate material, never cross a sealed segment.
  const arrivals = [];
  const parcels = R.parcels;
  for (let i = parcels.length - 1; i >= 0; i--) {
    const p = parcels[i];
    if (p.held) {
      // Held in place inside a sealed segment: resume only when it reopens.
      if (p.heldSeg !== null) {
        if (R.segments[p.heldSeg].open) {
          p.held = false; p.heldSeg = null;
          sim.stats.resumed++;
          logEvent(sim, 'resume', `parcel ${p.id} resumes in ${'segment reopened'}`);
        }
        continue;
      }
      // Held at a node: resume when an open path onward exists.
      const heldAt = p.heldNode;
      const onward = findPath(R.segments, heldAt, p.dest);
      if (onward !== null) {
        p.path = p.path.slice(0, p.seg + 1).concat(onward);
        p.held = false; p.heldNode = null;
        sim.stats.resumed++;
        logEvent(sim, 'resume', `parcel ${p.id} resumes from ${heldAt} via ${onward.join('+')}`);
      }
      continue;
    }
    if (sim.beat === p.dispatchBeat) continue; // queued this beat; moves next beat
    const curSeg = R.segments[p.path[p.seg]];
    if (!curSeg.open) {
      // Sealed while inside: hold in place. Strict reading of "never allow
      // passage through a sealed segment" — continuing would be passage.
      p.held = true; p.heldSeg = p.path[p.seg]; p.heldNode = null;
      sim.stats.held++;
      logEvent(sim, 'held', `parcel ${p.id} held inside sealed segment ${p.heldSeg}`);
      cue(sim, { kind: 'held', parcelId: p.id, segmentId: p.heldSeg });
      continue;
    }
    p.progress++;
    // Walk boundaries: when progress crosses into the next segment, check
    // openness; hold or reroute at the node; arrive at the pocket.
    let moved = true;
    while (moved) {
      moved = false;
      const segId = p.path[p.seg];
      const segDef = R.segments[segId];
      const cum = pathTravel(R.segments, p.path.slice(0, p.seg + 1));
      if (p.progress >= cum) {
        if (segDef.to === p.dest) {
          arrivals.push(p);
          parcels.splice(i, 1); // single-owner: parcel leaves transit once
          break;
        }
        // At an intermediate node; try to enter the next path segment.
        if (p.seg + 1 >= p.path.length) { p.held = true; p.heldNode = segDef.to; continue; }
        const nextId = p.path[p.seg + 1];
        if (R.segments[nextId].open) {
          p.seg++;
          moved = true;
        } else {
          // Reroute policy: prefer a valid alternate open path from this
          // node; otherwise hold. Move-not-copy: the parcel's remaining
          // path is REPLACED, the parcel itself is never duplicated.
          const alt = findPath(R.segments, segDef.to, p.dest);
          if (alt !== null) {
            p.path = p.path.slice(0, p.seg + 1).concat(alt);
            p.seg++;
            sim.stats.reroutes++;
            logEvent(sim, 'reroute', `parcel ${p.id} rerouted from ${segDef.to} via ${alt.join('+')} (segment ${nextId} sealed)`);
            cue(sim, { kind: 'reroute', parcelId: p.id, segmentId: alt[0] });
            moved = true;
          } else {
            p.held = true; p.heldNode = segDef.to;
            sim.stats.held++;
            logEvent(sim, 'held', `parcel ${p.id} held at ${segDef.to} (segment ${nextId} sealed, no alternate)`);
            cue(sim, { kind: 'held', parcelId: p.id, segmentId: nextId });
          }
        }
      }
    }
  }

  // (5) Apply arrivals to their destination pocket (G3: dest is a parcel
  // property), mixing with existing fluid; then internal processes per pocket.
  const P0 = sim.pockets[0];
  for (let i = 0; i < arrivals.length; i++) {
    const p = arrivals[i];
    const pk = sim.pockets.find((x) => x.node === p.dest) || P0;
    // Conduct role (G1): flow reaching a conduct pocket passed through the
    // upstream pocket; that pocket keeps a toll of the parcel's load.
    if (pk.role === 'conduct' && p.path.length > 0) {
      const viaNode = R.segments[p.path[p.path.length - 1]].from;
      const via = sim.pockets.find((x) => x.node === viaNode);
      if (via && via !== pk) {
        const tollWater = Math.min(1, p.composition.water);
        const tollMineral = Math.min(1, p.composition.mineral);
        p.composition.water -= tollWater;
        p.composition.mineral -= tollMineral;
        via.fluidBalance += tollWater;
        via.availableIngredients.mineral += tollMineral;
        sim.stats.tolls++; // cadence telemetry lives in stats, not history
      }
    }
    pk.fluidBalance += p.composition.water; // explicit transfer: transit -> pocket
    pk.availableIngredients.mineral += p.composition.mineral;
    pk.alkaliIndex = clamp(pk.alkaliIndex + p.composition.alkali - p.composition.acid * 0.5, 0, 100);
    pk.acidIndex = clamp(pk.acidIndex + p.composition.acid - p.composition.alkali * 0.5, 0, 100);
    // Surface recharge is cool; deep rising fluid is hot (G2).
    pk.temperatureIndex = clamp(pk.temperatureIndex + (p.dir === 'up' ? 0.5 : -0.5), 0, 100);
    // Species ride as concentrations (ruling 4); they feed the saturation model.
    for (const k of SPECIES_KEYS) pk.species[k] += (p.composition.species && p.composition.species[k]) || 0;
    if (p.dir === 'up') {
      sim.stats.deepArrivals++;
      // Distinct kind: the closed-route assertion counts surface arrivals
      // only, and deep-origin flow is a different direction (G3). Routine
      // cadence stays in stats; the first arrival at a pocket is recorded.
      if (!pk.deepConnected) {
        pk.deepConnected = true;
        logEvent(sim, 'deep-arrival', `deep fluid first reached ${pk.node} up the vein`);
      }
    } else {
      sim.stats.surfaceArrivals++;
      logEvent(sim, 'arrival', `parcel ${p.id} reached the pocket (${p.composition.water} water, ${p.composition.mineral} mineral)`);
    }
    if (p.tags && p.tags.length && pk === P0) arrivalEffect(sim, p);
  }
  // Internal pocket processes per pocket (G2: the deep drip is gone; supply
  // arrives as routed parcels up the vein). Outflow and cap per pocket.
  for (let pi = 0; pi < sim.pockets.length; pi++) {
    const pk = sim.pockets[pi];
    pk.temperatureIndex = clamp(pk.temperatureIndex + 0.01, 0, 100);
    if (pk.fluidBalance > 0) {
      const out = Math.min(pk.fluidBalance, 0.03);
      pk.fluidBalance -= out;
      sim.ledger.sinks.outflowWater += out;
    }
    if (pk.fluidBalance > POCKET_FLUID_CAP) {
      sim.ledger.sinks.outflowWater += pk.fluidBalance - POCKET_FLUID_CAP;
      pk.fluidBalance = POCKET_FLUID_CAP;
    }
    // Saturation model (ruling 4): fixed-step, 5 species, no solver.
    // Oversaturated species deposit into earned halos; undersaturated ones
    // weather them. Heat exposure is a counter, not a species.
    for (const k of SPECIES_KEYS) {
      if (k === 'acidity') { pk.species[k] = Math.max(0, pk.species[k] - 0.01); continue; }
      const thr = satThreshold(k, pk.temperatureIndex, pk.acidity);
      if (pk.species[k] > thr) {
        pk.species[k] -= 1;
        if (k === 'boron') addHalo(sim, pk, 'tourmaline', 'boron-bearing fluid');
        else if (k === 'lithium') addHalo(sim, pk, 'holmquistite', 'lithium-bearing fluid');
        // silica/carbonate deposits are quartz/carbonate growth — WS-5 names them.
      } else if (pk.species[k] < thr * 0.4 && pk.species[k] >= 0) {
        pk.species[k] = Math.max(0, pk.species[k] - 0.01);
        if (k === 'boron') weatherHalo(pk, 'tourmaline');
        else if (k === 'lithium') weatherHalo(pk, 'holmquistite');
      }
    }
    // Earned, not seeded: ambient warming alone never makes a halo — only a
    // pocket the deep network has actually reached accrues heat exposure.
    if (pk.deepConnected && pk.temperatureIndex >= 70) {
      pk.heatExposure += 1;
      if (pk.heatExposure % HALO_HEAT_STEP === 0) {
        addHalo(sim, pk, 'andalusite', 'heat from the intrusion');
        if (pk.temperatureIndex >= 90) addHalo(sim, pk, 'sillimanite', 'peak heat nearest the intrusion');
      }
    }
  }

  // (6) Update crystal growth, dissolution, alteration and visible zones;
  // append a concise causal record when a meaningful change occurs.
  // Per pocket: each pocket's crystals grow from that pocket's own stock.
  for (let pi = 0; pi < sim.pockets.length; pi++) {
    const P = sim.pockets[pi];
    const logC = pi === 0 ? logCrystal : logSideCrystal;
    for (let ci = 0; ci < P.crystals.length; ci++) {
      const c = P.crystals[ci];
      const canGrow = P.fluidBalance >= 1 && P.availableIngredients.mineral >= 1 && P.openSpace >= 1;
      if (canGrow && sim._rng.crystals.chance(0.02)) {
        // Explicit transfer: ingredients leave the pocket, enter the crystal.
        P.fluidBalance -= 1;
        P.availableIngredients.mineral -= 1;
        P.openSpace -= 1;
        sim.ledger.sinks.growthWater += 1;
        sim.ledger.sinks.growthMineral += 1;
        c.size += 1;
        if (c.zones.length < 6 && sim._rng.crystals.chance(0.3)) c.zones.push(sim.beat);
        sim.stats.growthEvents++;
        logC(sim, c, 'growth', `crystal ${c.id} (${c.family}) grew to size ${c.size}`);
      } else if (P.temperatureIndex >= 80 && c.size > 0 && sim._rng.crystals.chance(0.02)) {
        // Undersaturated (hot) pocket fluid etches crystal faces. Deep vein
        // fluid heats the pocket, so this stays reachable in a no-action run.
        // Dissolution returns material to the fluid (named source).
        c.size -= 1;
        P.openSpace += 1;
        P.availableIngredients.mineral += 1;
        sim.ledger.sources.dissolution += 1;
        sim.stats.dissolutionEvents++;
        logC(sim, c, 'dissolution', `crystal ${c.id} (${c.family}) etched down to size ${c.size}`);
      }
      if (P.alkaliIndex > 50 && c.alteration === 'none') {
        c.alteration = 'etched';
        logC(sim, c, 'alteration', `crystal ${c.id} (${c.family}) surface altered by alkaline fluid`);
      }
    }
  }

  // (7) Refresh visual cues — no-op in the headless model (render hook later).
  refreshCues(sim);
  maybeOfferCard(sim);
}

// Slice 3 causal gates, applied when a TAGGED parcel arrives. Each outcome
// is conditional on what the parcel carried AND pocket conditions (§5); a
// "no visible change" result is recorded honestly. Notes name contributing
// factors rather than claiming a single cause (§7).
function arrivalEffect(sim, p) {
  const P = sim.pocket;
  const from = p.tags.join(' + ');
  if (p.tags.indexOf('storm') !== -1) {
    // Chain A: storm runoff -> mineral-bearing parcel -> outer zone grows.
    const c = sim.crystals[sim._rng.crystals.int(0, sim.crystals.length - 1)];
    const reactive = sim.surface.rockReactivity >= 30;
    if (reactive && p.composition.mineral >= 1 && P.availableIngredients.mineral >= 1 && P.fluidBalance >= 1 && P.openSpace >= 1) {
      P.fluidBalance -= 1; P.availableIngredients.mineral -= 1; P.openSpace -= 1;
      sim.ledger.sinks.growthWater += 1; sim.ledger.sinks.growthMineral += 1;
      c.size += 1;
      if (c.zones.length < 6) c.zones.push(sim.beat);
      c.outer = 'storm band';
      sim.stats.growthEvents++;
      logCrystal(sim, c, 'zone', `later fluid arrived (${from}); crystal ${c.id} (${c.family}) added an outer zone — contributing: mineral delivered, open space available`);
    } else if (!reactive || p.composition.mineral < 1) {
      P.acidIndex = clamp(P.acidIndex - 2, 0, 100);
      logEvent(sim, 'dilution', `parcel ${p.id} (${from}) was mostly fresh runoff over unreactive rock; pocket fluid diluted, no visible change`);
    } else {
      logEvent(sim, 'no-change', `parcel ${p.id} (${from}) arrived but the pocket lacked room or fluid; no visible change`);
      if (P.openSpace < 1) cue(sim, { kind: 'no-room', parcelId: p.id });
    }
  }
  if (p.tags.indexOf('ash') !== -1) {
    // Chain B: fire -> ash -> alkaline parcel -> existing face altered,
    // unless the pocket's buffer and acidity absorb it.
    const c = sim.crystals[sim._rng.crystals.int(0, sim.crystals.length - 1)];
    if (p.composition.alkali * 5 > P.buffer * 0.5 + P.acidIndex * 0.2) {
      if (c.alteration === 'none') {
        c.alteration = 'ash-dulled';
        logCrystal(sim, c, 'alteration', `later fluid arrived (${from}); crystal ${c.id} (${c.family}) outer face dulled — contributing: alkali ${P.alkaliIndex >= 60 ? 'high' : 'medium'}, buffer low`);
      }
    } else {
      logEvent(sim, 'buffered', `parcel ${p.id} (${from}) arrived; pocket acidity and buffer absorbed it, no visible change`);
    }
  }
}

function refreshCues() { /* headless: cues are a render-layer concern */ }

export const CARD_COOLDOWN = 150;
export const CARD_FALLBACK_BEAT = 300;
export const REQUEST_COOLDOWN = 100;

// Slice 2: player-requested card. Applied at a beat boundary via act(), so it
// is part of the replayed action stream. Own cooldown; never stacks a card.
function requestCardNow(sim) {
  if (sim.pendingCard) { logEvent(sim, 'card', 'card request ignored: a card is already open'); return; }
  if (sim.beat < sim.nextRequestBeat) { logEvent(sim, 'card', 'card request ignored: cooling down until beat ' + sim.nextRequestBeat); return; }
  sim.pendingCard = buildCard(sim, 'requested');
  sim.nextRequestBeat = sim.beat + REQUEST_COOLDOWN;
  sim.cardLog.push({ beat: sim.beat, cardId: 'requested', optionId: 'request' });
  if (sim.cardLog.length > 200) sim.cardLog.shift();
  logEvent(sim, 'card', 'requested a card');
}

// Cues (PLAN-LITE-COS-CARDS): real moments in the beat arm a candidate card.
// Highest priority wins within a beat; ties keep the first cue (stable order).
// _cardCue is per-beat and unsaved; an offered card copies its cue.
function cue(sim, q) {
  q.beat = sim.beat;
  const def = matchCard(sim, q);
  if (!def) return;
  const cur = sim._cardCue && matchCard(sim, sim._cardCue);
  if (!cur || def.priority > cur.priority) sim._cardCue = q;
}

function buildCard(sim, kind, q) {
  const c = q || { kind, beat: sim.beat };
  const def = matchCard(sim, c);
  return def ? resolveCard(sim, def, c) : null;
}

function maybeOfferCard(sim) {
  const q = sim._cardCue;
  sim._cardCue = null;
  if (sim.pendingCard) return;
  if (sim.beat < sim.nextCardBeat) return;
  let card = null;
  if (q) card = buildCard(sim, q.kind, q);
  else if (sim.cardLog.length === 0 && sim.beat >= CARD_FALLBACK_BEAT && sim.pocket.openSpace < 2) card = buildCard(sim, 'space-tight');
  if (card) sim.pendingCard = card;
}

// Pick an option. 'act' queues a real action; 'dismiss' changes no
// world state (only card bookkeeping: cardLog, pendingCard, cooldown).
// A stale act target (e.g. crack already open) is logged and treated as let-be.
export function pickCard(sim, optionId) {
  const card = sim.pendingCard;
  if (!card) return false;
  let opt = null;
  for (let i = 0; i < card.options.length; i++) {
    if (card.options[i].id === optionId) { opt = card.options[i]; break; }
  }
  if (!opt) return false;
  const kind = opt.kind || 'act';
  let note = 'chose ' + opt.id + ' on ' + card.id;
  if (kind === 'act') {
    if (card.cue && (card.cue.segmentId !== undefined) && !matchCard(sim, card.cue)) note = 'things changed; let ' + card.id + ' be';
    else act(sim, opt.act, opt.arg);
  }
  sim.cardLog.push({ beat: sim.beat, cardId: card.id, optionId: opt.id });
  if (sim.cardLog.length > 200) sim.cardLog.shift();
  sim.pendingCard = null;
  sim.nextCardBeat = sim.beat + CARD_COOLDOWN;
  logEvent(sim, 'card', note);
  return true;
}

// Earned halos (ruling 1/4): a halo grows only where the network actually
// delivered heat or fluid. The first point in a pocket logs one honest event
// naming the contributing fluid; later points stay silent (bounded history).
function addHalo(sim, pk, name, cause) {
  const before = pk.halos[name];
  if (before >= HALO_CAP) return;
  pk.halos[name] = before + 1;
  if (before === 0) logEvent(sim, 'halo', `${name} halo began in ${pk.node} — contributing: ${cause}`);
}

function weatherHalo(pk, name) {
  if (pk.halos[name] > 0) pk.halos[name] -= 1;
}

export function advance(sim, beats) {
  for (let i = 0; i < beats; i++) step(sim);
}

// ---------------------------------------------------------------------------
// Ledger audit — tracked quantities (water, dissolved mineral) must never
// disappear or duplicate (Design Plan §4 material rules, keel R10).
// ---------------------------------------------------------------------------

export function audit(sim) {
  const L = sim.ledger;
  let transitWater = 0, transitMineral = 0;
  const parcels = sim.route.parcels;
  for (let i = 0; i < parcels.length; i++) {
    transitWater += parcels[i].composition.water;
    transitMineral += parcels[i].composition.mineral;
  }
  // WS-3: pockets are an array; every pocket's stock is part of the ledger.
  let pocketWater = 0, pocketMineral = 0;
  for (let i = 0; i < sim.pockets.length; i++) {
    pocketWater += sim.pockets[i].fluidBalance;
    pocketMineral += sim.pockets[i].availableIngredients.mineral;
  }
  const waterIn = L.initialWater + L.sources.rain + L.sources.deepWater;
  const waterOut = L.sinks.outflowWater + L.sinks.evaporation + L.sinks.growthWater + L.sinks.depletedWater;
  const waterHeld = sim.surface.poolLevel + transitWater + pocketWater;
  const mineralIn = L.initialMineral + L.sources.weathering + L.sources.deepMineral + L.sources.dissolution;
  const mineralOut = L.sinks.outflowMineral + L.sinks.growthMineral;
  const mineralHeld = sim.surface.dissolvedMaterial + transitMineral + pocketMineral;
  const eps = 1e-6;
  return {
    ok: Math.abs(waterIn - waterOut - waterHeld) < eps && Math.abs(mineralIn - mineralOut - mineralHeld) < eps,
    water: { in: waterIn, out: waterOut, held: waterHeld, diff: waterIn - waterOut - waterHeld },
    mineral: { in: mineralIn, out: mineralOut, held: mineralHeld, diff: mineralIn - mineralOut - mineralHeld },
  };
}

// ---------------------------------------------------------------------------
// Save / load — versioned JSON snapshot, additive-only (keel R10b).
// v2 stores the pocket array, the intrusion and the assemblage stream.
// A v1 snapshot loads without migration: its fields overlay pockets[0] and
// the legacy segments; veins, side pockets and species take seeded defaults.
// Malformed input never throws — it yields a fresh world plus a notice.
// ---------------------------------------------------------------------------

export function snapshot(sim) {
  // Deep copy: the returned object must never alias live sim state.
  return JSON.parse(JSON.stringify({
    version: SAVE_VERSION,
    seed: sim.seed,
    beat: sim.beat,
    deep: { water: sim.deep.water, mineral: sim.deep.mineral },
    intrusion: sim.intrusion,
    surface: sim.surface,
    route: {
      segments: sim.route.segments,
      parcels: sim.route.parcels,
    },
    pockets: sim.pockets,
    pocket: sim.pocket, // v1-compat view of pockets[0] (same data)
    crystals: sim.crystals,
    history: sim.history,
    ledger: sim.ledger,
    stats: sim.stats,
    pendingActions: sim.pendingActions,
    scheduled: sim.scheduled,
    nextParcelId: sim.nextParcelId,
    deepDispatchCount: sim.deepDispatchCount,
    cardLog: sim.cardLog,
    nextCardBeat: sim.nextCardBeat,
    nextRequestBeat: sim.nextRequestBeat,
    pendingCard: sim.pendingCard,
    rng: {
      surface: sim._rng.surface.state(),
      route: sim._rng.route.state(),
      pocket: sim._rng.pocket.state(),
      crystals: sim._rng.crystals.state(),
      assemblage: sim._rng.assemblage.state(),
      cards: sim._rng.cards.state(),
    },
  }));
}

export function save(sim) {
  return JSON.stringify(snapshot(sim));
}

// Required top-level keys for a well-formed snapshot of any version.
const SAVE_KEYS = ['seed', 'beat', 'surface', 'route', 'history', 'ledger', 'stats', 'rng'];

export function loadWorld(json) {
  let data;
  try {
    data = typeof json === 'string' ? JSON.parse(json) : JSON.parse(JSON.stringify(json));
  } catch {
    return freshWorldWithNotice('save was unreadable');
  }
  if (!data || typeof data !== 'object') return freshWorldWithNotice('save was unreadable');
  // A snapshot with no version field is not a save we can interpret at all:
  // reject it (null) rather than guess. Only versioned-but-damaged snapshots
  // fall through to the fresh-world recovery path.
  if (data.version === undefined) return null;
  if (data.version !== SAVE_VERSION && data.version !== 1) return null; // future/unknown
  for (const k of SAVE_KEYS) if (!(k in data)) return freshWorldWithNotice('save was incomplete');
  if (!data.rng || typeof data.rng !== 'object') return freshWorldWithNotice('save was incomplete');
  if (data.version === SAVE_VERSION) return loadV2(data);
  return loadV1(data);
}

// Fresh world + a notice history entry (never throws, R10b).
function freshWorldWithNotice(note) {
  const sim = createWorld('recovered');
  logEvent(sim, 'notice', `the previous save ${note}; a fresh world began`);
  return sim;
}

function loadV2(data) {
  const sim = createWorld(data.seed);
  sim.beat = data.beat;
  if (data.deep) { sim.deep.water = data.deep.water; sim.deep.mineral = data.deep.mineral; }
  if (data.intrusion) sim.intrusion = data.intrusion;
  for (const k in data.surface) sim.surface[k] = data.surface[k];
  for (const id in data.route.segments) {
    if (sim.route.segments[id]) Object.assign(sim.route.segments[id], data.route.segments[id]);
  }
  sim.route.parcels = data.route.parcels;
  if (Array.isArray(data.pockets)) {
    sim.pockets = data.pockets;
    for (const pk of sim.pockets) {
      pk.species = pk.species || { silica: 0, carbonate: 0, acidity: 0, boron: 0, lithium: 0 };
      pk.halos = pk.halos || { andalusite: 0, sillimanite: 0, tourmaline: 0, holmquistite: 0 };
      pk.heatExposure = pk.heatExposure || 0;
      pk.deepConnected = pk.deepConnected || false; // additive key (older saves)
    }
    // The pocket array is canonical: pockets[0], its crystals and the v1
    // compat views must stay the SAME objects, or growth would mutate one
    // copy while render/tests read another.
    sim.pocket = sim.pockets[0];
    sim.crystals = sim.pockets[0].crystals;
  } else {
    if (data.pocket) for (const k in data.pocket) sim.pocket[k] = data.pocket[k];
    if (data.crystals) { sim.crystals = data.crystals; sim.pockets[0].crystals = data.crystals; }
  }
  sim.history = data.history;
  sim.ledger = data.ledger;
  sim.ledger.sinks.depletedWater = sim.ledger.sinks.depletedWater || 0; // additive key (older saves)
  sim.stats = data.stats;
  sim.stats.tolls = sim.stats.tolls || 0; // additive key (older saves)
  sim.pendingActions = data.pendingActions || [];
  sim.scheduled = data.scheduled || [];
  sim.nextParcelId = data.nextParcelId;
  sim.deepDispatchCount = data.deepDispatchCount || 0;
  sim._rng.surface.setState(data.rng.surface);
  sim._rng.route.setState(data.rng.route);
  sim._rng.pocket.setState(data.rng.pocket);
  sim._rng.crystals.setState(data.rng.crystals);
  if (data.rng.assemblage) sim._rng.assemblage.setState(data.rng.assemblage);
  if (data.rng.cards) sim._rng.cards.setState(data.rng.cards);
  sim.cardLog = Array.isArray(data.cardLog) ? data.cardLog : [];
  sim.nextCardBeat = typeof data.nextCardBeat === 'number' ? data.nextCardBeat : 0;
  sim.nextRequestBeat = typeof data.nextRequestBeat === 'number' ? data.nextRequestBeat : 0;
  sim.pendingCard = data.pendingCard || null;
  return sim;
}

// v1 loader: no migration of the old shape — the v1 fields overlay the
// seeded v2 world (additive-only evolution). Veins, pockets B/C, the
// intrusion and species keep their seeded defaults; v1 parcels in transit
// gain derived direction/destination in memory so they keep moving.
function loadV1(data) {
  const sim = createWorld(data.seed);
  sim.beat = data.beat;
  if (data.deep) { sim.deep.water = data.deep.water; sim.deep.mineral = data.deep.mineral; }
  for (const k in data.surface) sim.surface[k] = data.surface[k];
  for (const id in data.route.segments) {
    if (sim.route.segments[id]) Object.assign(sim.route.segments[id], data.route.segments[id]);
  }
  sim.route.parcels = data.route.parcels;
  for (const p of sim.route.parcels) {
    if (p.dir === undefined) p.dir = 'down';
    if (p.dest === undefined) p.dest = 'pocket';
  }
  const P0 = sim.pockets[0];
  for (const k in data.pocket) P0[k] = data.pocket[k];
  P0.availableIngredients = data.pocket.availableIngredients;
  P0.crystals = data.crystals;
  sim.crystals = data.crystals;
  sim.history = data.history;
  sim.ledger = data.ledger;
  sim.ledger.sinks.depletedWater = sim.ledger.sinks.depletedWater || 0;
  // Side pockets did not exist in v1: their seeded stock enters the ledger
  // as inherited initial stock, so the audit balances from load onward.
  for (let i = 1; i < sim.pockets.length; i++) {
    sim.ledger.initialWater += sim.pockets[i].fluidBalance;
    sim.ledger.initialMineral += sim.pockets[i].availableIngredients.mineral;
  }
  sim.stats = data.stats;
  sim.stats.tolls = sim.stats.tolls || 0; // additive key (older saves)
  sim.pendingActions = data.pendingActions || [];
  sim.scheduled = data.scheduled || [];
  sim.nextParcelId = data.nextParcelId;
  sim._rng.surface.setState(data.rng.surface);
  sim._rng.route.setState(data.rng.route);
  sim._rng.pocket.setState(data.rng.pocket);
  sim._rng.crystals.setState(data.rng.crystals);
  // assemblage stream keeps its seeded state: v1 never drew from it.
  return sim;
}
