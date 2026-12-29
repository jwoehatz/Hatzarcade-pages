// Riftkeepers — headless simulation (Slice 1).
//
// Hartford front, Acts I–II. One step = one precession cycle (20 kyr).
// Plain ESM, no imports, no DOM, no wall clock. Rng is a local copy of the
// Grotto forkable sfc32 (keel R10a).

export const SAVE_VERSION = 6;

const DEFAULT_SEED = 'riftkeepers';
const ORBIT_PERIOD = 5;
const START_DEPTH = 50;
const START_SETTLEMENTS = 6;
const SETTLEMENTS_MAX = 10;
const DEPTH_MAX = 100;
const POP_MAX = 100;
const POP_DECLINE = 2;
const SLIP_MAX = 3;

export const TAXA = [
  { id: 'fish', lo: 40, hi: 100, recovery: 4, start: 60 },
  { id: 'temnospondyl', lo: 10, hi: 50, recovery: 3, start: 60 },
  { id: 'crurotarsan', lo: 20, hi: 60, recovery: 2, start: 60 },
  { id: 'dinosaur', lo: 25, hi: 70, recovery: 2, start: 60 },
  { id: 'fern', lo: 5, hi: 45, recovery: 5, start: 60 },
  { id: 'conifer', lo: 15, hi: 80, recovery: 3, start: 60 },
];

export const STATES = [
  { id: 'deep', min: 70 },
  { id: 'fluctuating', min: 40 },
  { id: 'playa', min: 15 },
  { id: 'erg', min: 0 },
  { id: 'lava', min: null },
];

// ---------------------------------------------------------------------------
// Seeded, forkable PRNG (sfc32) — copied from games/grotto/sim.js.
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
// World
// ---------------------------------------------------------------------------

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function stateFor(depth) {
  for (const s of STATES) {
    if (s.min !== null && depth >= s.min) return s.id;
  }
  return 'erg';
}

export function createWorld(seed) {
  const s = typeof seed === 'string' ? seed : String(seed);
  const phase = new Rng(s).fork('orbit').next() * ORBIT_PERIOD;
  return {
    seed: s,
    cycle: 0,
    act: 1,
    phase,
    slip: 0,
    corridors: 1,
    flood: false,
    tap: 3,
    event: null,
    eventDone: false,
    lake: { state: stateFor(START_DEPTH) },
    depth: START_DEPTH,
    settlements: START_SETTLEMENTS,
    taxa: TAXA.map((t) => ({ id: t.id, pop: t.start, lo: t.lo, hi: t.hi, recovery: t.recovery })),
    strata: [],
    gauges: { co2: 20, so2: 0, hg: 0, habitat: 100 },
    camp: true,
    pulses: [],
    sink: 0,
    sourced: true,
    rifting: true,
    arm: 'main',
    slipSum: 0,
  };
}

export function orbitTerm(cycle, phase) {
  return Math.round(10 * Math.sin((2 * Math.PI * (cycle + phase)) / ORBIT_PERIOD));
}

export function tide(sim, out = new Array(8)) {
  for (let k = 0; k < 8; k++) out[k] = orbitTerm(sim.cycle + k, sim.phase);
  return out;
}

// Habitat is recomputed from the cycle's state; weights are placeholders.
function habitatFor(corridors, state, winter, slip) {
  return clamp(100 - (corridors === 0 ? 30 : 0) - (state === 'lava' ? 25 : 0) - (winter ? 15 : 0) - 10 * Math.max(0, slip - 1), 0, 100);
}

const NEXT = { depth: 0, state: '' };
export function forecast(sim, out = {}) {
  // Slice 7b: the failed arm drains toward playa. Zero on the main arm, so the
  // main arm's depth trajectory is unchanged.
  const drain = sim.arm === 'failed' && sim.depth > FAILED.floor
    ? FAILED.drainBase + FAILED.drainPerSlip * sim.slip
    : 0;
  out.depth = clamp(sim.depth + 8 * sim.slip - 4 - orbitTerm(sim.cycle, sim.phase) - drain, 0, DEPTH_MAX);
  const e = sim.event;
  const eruptsNext = e && (e.phase === 'slow' || e.phase === 'eruption') && e.choice !== 'deflect';
  out.state = sim.flood || eruptsNext ? 'lava' : stateFor(out.depth);
  return out;
}

// CAMP pulse train (Slice 5). All magnitudes are placeholders.
export const FEEDBACK = { co2Hot: 60, bandShrink: 10, so2Cold: 50 };
// Slice 6 sourced scales (gauge-source-check-20261215); active when sim.sourced.
export const SOURCED = { co2Hot: 45, winterLen: 2, hgEruption: 100, hgPulsePer: 30, hgPulseBase: 5,
  hgDecaySlow: 5, hgDecayFast: 20, habFloor: 25, habLagCap: 60, habLagHg: 10 };
// Slice 7a — the arm choice. `worked` is the slipSum at which holding the arm
// gets cheaper; `slipCap` is the failed arm's ceiling for the rest of the act.
// Slice 7b — the failed arm's hydrology. `drainBase + drainPerSlip·slip` must
// out-pace the accommodation term `8·slip − 4` at every slip, so no slip is a
// fixed point: net is `2·slip − 8` = −8, −6, −4, −2. `floor` is the playa lower
// bound, below which the basin is already dry and the drain stops. `settleCap`
// is the failed arm's settlement ceiling (SETTLEMENTS_MAX − 2).
export const FAILED = { slipCap: 1, worked: 24, holdLow: 3, holdHigh: 5,
  drainBase: 4, drainPerSlip: 6, floor: 15, settleCap: 8 };
const PULSE_COST = { vent: 0, cap: 2, weather: 3 };
const PULSE_PHASES = ['pending', 'warning', 'done'];
const PULSE_CHOICES = ['vent', 'cap', 'weather'];

function schedulePulses(sim, doneCycle) {
  const r = new Rng(sim.seed).fork('camp');
  const p1 = doneCycle + 12 + r.int(0, 1);
  const p2 = p1 + 17 + r.int(0, 1);
  sim.pulses.push({ at: p1, size: 2, phase: 'pending', warning: 0, choice: null });
  sim.pulses.push({ at: p2, size: 2, phase: 'pending', warning: 0, choice: null });
  if (r.chance(0.5)) sim.pulses.push({ at: p2 + 4 + r.int(0, 2), size: 1, phase: 'pending', warning: 0, choice: null });
}

function livePulse(sim) {
  if (!sim.camp) return -1;
  for (let i = 0; i < sim.pulses.length; i++) if (sim.pulses[i].phase === 'warning') return i;
  return -1;
}

export function eruptionsAhead(sim) {
  if (!sim.eventDone) return true;
  if (!sim.camp) return false;
  if (sim.pulses.length === 0) return true;
  for (let i = 0; i < sim.pulses.length; i++) if (sim.pulses[i].phase !== 'done') return true;
  return false;
}

function finishEvent(sim) {
  sim.event.phase = 'done';
  sim.eventDone = true;
  if (sim.camp && sim.pulses.length === 0) schedulePulses(sim, sim.cycle);
}

export function scrubBack(sim) {
  const e = sim.event;
  if (!e || (e.phase !== 'slow' && e.phase !== 'eruption') || !e.log.length) return sim;
  const prev = e.log.pop();
  e.phase = 'slow';
  e.beat = prev.beat; e.tipY = prev.tipY;
  e.choice = prev.choice; sim.tap = prev.tap;
  return sim;
}

export function step(sim) {
  const e = sim.event;
  if (e && e.phase === 'slow') {
    e.log.push({ beat: e.beat, tipY: e.tipY, choice: e.choice, tap: sim.tap });
    e.beat++;
    e.tipY--;
    if (e.beat === 6) e.phase = 'eruption';
    return sim;
  }
  if (e && e.phase === 'eruption') {
    if (e.choice === null) e.choice = 'accept';
    if (e.choice === 'deflect') { finishEvent(sim); sim.gauges.co2 = Math.min(100, sim.gauges.co2 + 5); }
    else { e.phase = 'winter'; sim.flood = true; }
    return sim;
  }
  const c = sim.cycle;
  // Reuse the forecast formula without allocating a result in the tick path.
  const pi = livePulse(sim);
  const resolving = pi >= 0 && sim.pulses[pi].at === c;
  if (resolving) sim.flood = true;
  const prediction = forecast(sim, NEXT);
  sim.depth = prediction.depth;

  const state = sim.flood ? 'lava' : stateFor(sim.depth);
  sim.flood = false;
  sim.lake.state = state;

  const bleed = sim.corridors === 0 ? 1 : 0;
  const shrink = sim.camp && sim.gauges.co2 >= (sim.sourced ? SOURCED.co2Hot : FEEDBACK.co2Hot) ? FEEDBACK.bandShrink : 0;
  for (const t of sim.taxa) {
    const inBand = sim.depth >= t.lo && sim.depth <= t.hi - shrink;
    t.pop = clamp(t.pop + (inBand ? t.recovery : -POP_DECLINE) - bleed, 0, POP_MAX);
  }

  const winter = e && e.phase === 'winter';
  if (winter) {
    const loss = e.choice === 'dam' ? 3 : 6;
    for (const t of sim.taxa) t.pop = Math.max(0, t.pop - loss);
  }

  if (sim.slip >= 2) {
    sim.settlements = Math.max(0, sim.settlements - 2);
  } else if (sim.arm === 'failed') {
    // Slice 7b: the failed arm replaces the fluctuating +1 with a playa +1,
    // capped below the main arm's ceiling. A quiet basin keeps its people.
    if (state === 'playa') sim.settlements = Math.min(FAILED.settleCap, sim.settlements + 1);
  } else if (state === 'fluctuating') {
    sim.settlements = Math.min(SETTLEMENTS_MAX, sim.settlements + 1);
  }

  const band = { cycle: c, state, depth: sim.depth };
  if (winter) band.winter = true;
  if (resolving) band.pulse = pi + 1;
  sim.strata.push(band);
  const g = sim.gauges;
  const pulse = winter && e.winter === 0 && e.choice !== 'deflect';
  if (g.co2 > 20) g.co2 -= sim.eventDone && e && e.choice === 'accept' ? 2 : 1;
  const src = sim.sourced;
  if (pulse) { g.co2 = Math.min(100, g.co2 * 2); g.hg = src ? SOURCED.hgEruption : Math.min(100, g.hg + 30); }
  else g.hg = Math.max(0, g.hg - (src && !eruptionsAhead(sim) ? SOURCED.hgDecayFast : SOURCED.hgDecaySlow));
  g.so2 = winter ? (e.choice === 'dam' ? 30 : 60) : src ? 0 : Math.max(0, g.so2 - 20);
  if (sim.camp) pulseCycle(sim, pi, resolving);
  const h = habitatFor(sim.corridors, state, winter, sim.slip);
  g.habitat = src ? clamp(h, SOURCED.habFloor, g.hg > SOURCED.habLagHg ? SOURCED.habLagCap : 100) : h;
  sim.cycle = c + 1;
  sim.tap = Math.min(6, sim.tap + 1);
  // Slice 7a: record how hard the fault was worked, for the Hold price.
  // Absent `rifting` (v<=5 saves) means off, so legacy runs never gain the key.
  if (sim.rifting === true && sim.arm !== 'failed') sim.slipSum += sim.slip;
  if (winter) {
    e.winter++;
    if (e.winter === (sim.sourced ? SOURCED.winterLen : 3)) {
      if (e.choice === 'accept') {
        sim.taxa[4].pop = Math.min(100, sim.taxa[4].pop + 15);
        sim.taxa[5].pop = Math.min(100, sim.taxa[5].pop + 5);
      }
      finishEvent(sim);
    }
  } else if (e && e.phase === 'warning') {
    e.warning++; e.tipY--;
    if (e.warning === 3) e.phase = 'slow';
  }
  if (sim.cycle >= 8 && sim.event === null && !sim.eventDone) {
    sim.event = { phase: 'warning', warning: 0, beat: 0, tipY: 340, choice: null, winter: 0, log: [] };
  }
  return sim;
}

function pulseCycle(sim, pi, resolving) {
  const g = sim.gauges;
  if (sim.sink > 0) {
    g.co2 = Math.max(20, g.co2 - 3);
    sim.settlements = Math.max(0, sim.settlements - 1);
    sim.sink--;
  }
  if (resolving) {
    const p = sim.pulses[pi];
    if (p.choice === null) p.choice = 'vent';
    const cap = p.choice === 'cap';
    g.co2 = Math.min(100, g.co2 + (cap ? 15 : 10) * p.size);
    g.so2 = cap ? 30 : 60;
    g.hg = sim.sourced ? Math.max(g.hg, SOURCED.hgPulsePer * p.size + SOURCED.hgPulseBase) : Math.min(100, g.hg + 15 * p.size);
    const loss = cap ? 2 : 4;
    for (const t of sim.taxa) t.pop = Math.max(0, t.pop - loss);
    if (cap && pi + 1 < sim.pulses.length) sim.pulses[pi + 1].size = Math.min(3, sim.pulses[pi + 1].size + 1);
    if (p.choice === 'weather') sim.sink = 4;
    p.phase = 'done';
  } else if (pi >= 0) {
    sim.pulses[pi].warning++;
  }
  const next = sim.cycle + 1;
  for (const p of sim.pulses) {
    if (p.phase === 'pending' && next === p.at - 2) p.phase = 'warning';
  }
}

export function advance(sim, n) {
  const target = sim.cycle + n;
  while (sim.cycle < target) step(sim);
  return sim;
}

export function act(sim, name, arg) {
  if (name === 'slip') {
    if (Number.isInteger(arg) && arg >= 0 && arg <= SLIP_MAX) {
      sim.slip = sim.arm === 'failed' ? Math.min(arg, FAILED.slipCap) : arg;
    }
  } else if (name === 'sever') {
    sim.corridors = 0;
  } else if (name === 'connect') {
    sim.corridors = 1;
  } else if (name === 'flood') {
    sim.flood = true;
  } else if (name === 'deflect' || name === 'dam' || name === 'accept') {
    const e = sim.event;
    const cost = name === 'deflect' ? 3 : name === 'dam' ? 2 : 0;
    if (e && (e.phase === 'warning' || e.phase === 'slow') && e.choice === null && sim.tap >= cost) {
      sim.tap -= cost;
      e.choice = name;
    }
  } else if (name === 'vent' || name === 'cap' || name === 'weather') {
    const i = livePulse(sim);
    const cost = PULSE_COST[name];
    if (i >= 0 && sim.pulses[i].choice === null && sim.tap >= cost) {
      sim.tap -= cost;
      sim.pulses[i].choice = name;
    }
  }
  return sim;
}

// Slice 7a — the single source of truth for the Hold price. Both the card and
// carryForward read this, so the shown cost and the charged cost cannot drift.
export function holdCost(sim) {
  return sim.slipSum >= FAILED.worked ? FAILED.holdLow : FAILED.holdHigh;
}

export function carryForward(sim, choice) {
  // The arm is permanent for the act: a second carry is a no-op, not a re-roll.
  if (sim.act === 2) return sim;
  const next = createWorld(`${sim.seed}/act2`);
  next.act = 2;
  next.phase = sim.phase;
  next.cycle = sim.cycle;
  next.slip = sim.slip;
  next.corridors = sim.corridors;
  next.tap = sim.tap;
  next.event = sim.event === null ? null : snapshot(sim.event);
  next.eventDone = sim.eventDone;
  next.lake.state = sim.lake.state;
  next.depth = sim.depth;
  next.settlements = sim.settlements;
  for (const t of next.taxa) {
    const prev = sim.taxa.find((p) => p.id === t.id);
    t.pop = prev ? prev.pop : 0;
  }
  next.strata = snapshot(sim.strata);
  next.gauges = { co2: sim.gauges.co2, so2: sim.gauges.so2, hg: sim.gauges.hg, habitat: sim.gauges.habitat };
  next.camp = sim.camp;
  next.pulses = snapshot(sim.pulses);
  next.sink = sim.sink;
  next.sourced = sim.sourced;
  if (sim.rifting === true) {
    // Absent choice means hold: the safe default, and byte-identical to Slice 6
    // carry apart from the TAP charge. Too little TAP falls back to fail, the
    // same "insufficient TAP is a no-op" rule as act().
    const cost = holdCost(sim);
    const hold = (choice === undefined || choice === 'hold') && sim.tap >= cost;
    next.rifting = true;
    next.slipSum = sim.slipSum;
    next.arm = hold ? 'main' : 'failed';
    next.tap = sim.tap - (hold ? cost : 0);
    if (!hold) next.slip = Math.min(sim.slip, FAILED.slipCap);
  } else {
    // Legacy parent: createWorld put the keys in, so carry must take them out.
    delete next.rifting; delete next.arm; delete next.slipSum;
  }
  return next;
}

export function snapshot(sim) {
  return JSON.parse(JSON.stringify(sim));
}

export function save(sim) {
  const out = snapshot(sim);
  // A legacy world (no arm keys) saved at v6 must still load. v6 saves always
  // carry the keys, and absent means off, so write them off explicitly rather
  // than emitting a v6 save that restore would reject.
  if (!('rifting' in out)) { out.rifting = false; out.arm = 'main'; out.slipSum = 0; }
  return JSON.stringify({ v: SAVE_VERSION, sim: out });
}

function need(cond, msg) {
  if (!cond) throw new Error(msg);
}

function restore(s, version) {
  need(s && typeof s === 'object', 'sim missing');
  need(typeof s.seed === 'string', 'seed');
  need(Number.isInteger(s.cycle) && s.cycle >= 0, 'cycle');
  need(s.act === 1 || s.act === 2, 'act');
  need(typeof s.phase === 'number' && Number.isFinite(s.phase), 'phase');
  need(Number.isInteger(s.slip) && s.slip >= 0 && s.slip <= SLIP_MAX, 'slip');
  need(s.corridors === 0 || s.corridors === 1, 'corridors');
  need(typeof s.flood === 'boolean', 'flood');
  need(s.lake && STATES.some((st) => st.id === s.lake.state), 'lake');
  need(Number.isInteger(s.depth) && s.depth >= 0 && s.depth <= DEPTH_MAX, 'depth');
  need(Number.isInteger(s.settlements) && s.settlements >= 0 && s.settlements <= SETTLEMENTS_MAX, 'settlements');
  need(Array.isArray(s.taxa) && s.taxa.length === TAXA.length, 'taxa');
  need(Array.isArray(s.strata), 'strata');
  const tap = version === 1 ? 3 : s.tap;
  const event = version === 1 ? null : s.event;
  const eventDone = version === 1 ? false : s.eventDone;
  need(Number.isInteger(tap) && tap >= 0 && tap <= 6, 'tap');
  need(typeof eventDone === 'boolean', 'eventDone');
  if (event !== null) {
    need(event && ['warning', 'slow', 'eruption', 'winter', 'done'].includes(event.phase), 'event phase');
    need(Number.isInteger(event.warning) && event.warning >= 0 && event.warning <= 3, 'warning');
    need(Number.isInteger(event.beat) && event.beat >= 0 && event.beat <= 6, 'beat');
    need(Number.isInteger(event.tipY) && event.tipY >= 331 && event.tipY <= 340, 'tip');
    need(event.choice === null || ['deflect', 'dam', 'accept'].includes(event.choice), 'choice');
    need(Number.isInteger(event.winter) && event.winter >= 0 && event.winter <= 3, 'winter');
    need(Array.isArray(event.log) && event.log.length <= 6, 'event log');
    for (const entry of event.log) {
      need(entry && Number.isInteger(entry.beat) && entry.beat >= 0 && entry.beat < 6 &&
        Number.isInteger(entry.tipY) && entry.tipY >= 332 && entry.tipY <= 337 &&
        Number.isInteger(entry.tap) && entry.tap >= 0 && entry.tap <= 6 &&
        (entry.choice === null || ['deflect', 'dam', 'accept'].includes(entry.choice)), 'log entry');
    }
  }
  let gauges;
  if (version < 3) {
    const winter = !!(event && event.phase === 'winter');
    gauges = { co2: 20, so2: 0, hg: 0, habitat: habitatFor(s.corridors, s.lake.state, winter, s.slip) };
  } else {
    const g = s.gauges;
    need(g && typeof g === 'object', 'gauges');
    for (const k of ['co2', 'so2', 'hg', 'habitat']) need(Number.isInteger(g[k]) && g[k] >= 0 && g[k] <= 100, 'gauge ' + k);
    gauges = { co2: g.co2, so2: g.so2, hg: g.hg, habitat: g.habitat };
  }
  let camp = false, pulses = [], sink = 0;
  if (version >= 4) {
    need(typeof s.camp === 'boolean', 'camp');
    need(Array.isArray(s.pulses) && s.pulses.length <= 3, 'pulses');
    pulses = s.pulses.map((p) => {
      need(p && Number.isInteger(p.at) && p.at >= 0 && Number.isInteger(p.size) && p.size >= 1 && p.size <= 3 &&
        PULSE_PHASES.includes(p.phase) && Number.isInteger(p.warning) && p.warning >= 0 && p.warning <= 2 &&
        (p.choice === null || PULSE_CHOICES.includes(p.choice)), 'pulse');
      return { at: p.at, size: p.size, phase: p.phase, warning: p.warning, choice: p.choice };
    });
    need(Number.isInteger(s.sink) && s.sink >= 0 && s.sink <= 4, 'sink');
    camp = s.camp; sink = s.sink;
  }
  let sourced = false;
  if (version >= 5) {
    need(typeof s.sourced === 'boolean', 'sourced');
    sourced = s.sourced;
    need(!sourced || event === null || event.winter <= SOURCED.winterLen, 'winter cluster');
  }
  // Slice 7a: v6 adds the arm keys. v<=5 emits none of them, so absent means off.
  let rifting = false, arm = 'main', slipSum = 0;
  if (version >= 6) {
    need(typeof s.rifting === 'boolean', 'rifting');
    need(s.arm === 'main' || s.arm === 'failed', 'arm');
    need(Number.isInteger(s.slipSum) && s.slipSum >= 0 && s.slipSum <= SLIP_MAX * s.cycle, 'slipSum');
    need(s.act !== 1 || s.arm === 'main', 'act 1 arm');
    need(s.arm !== 'failed' || s.slip <= FAILED.slipCap, 'failed slip');
    rifting = s.rifting; arm = s.arm; slipSum = s.slipSum;
  }
  const out = {
    seed: s.seed,
    cycle: s.cycle,
    act: s.act,
    phase: s.phase,
    slip: s.slip,
    corridors: s.corridors,
    flood: s.flood,
    tap,
    event: event === null ? null : snapshot(event),
    eventDone,
    lake: { state: s.lake.state },
    depth: s.depth,
    settlements: s.settlements,
    taxa: TAXA.map((t, i) => {
      const p = s.taxa[i];
      need(p && p.id === t.id && Number.isInteger(p.pop) && p.pop >= 0 && p.pop <= POP_MAX, 'taxon ' + t.id);
      return { id: t.id, pop: p.pop, lo: t.lo, hi: t.hi, recovery: t.recovery };
    }),
    strata: s.strata.map((b) => {
      need(b && Number.isInteger(b.cycle) && typeof b.depth === 'number' && STATES.some((st) => st.id === b.state), 'strata band');
      need(b.winter === undefined || typeof b.winter === 'boolean', 'winter band');
      const band = { cycle: b.cycle, state: b.state, depth: b.depth };
      if (b.winter !== undefined) band.winter = b.winter;
      need(b.pulse === undefined || (version >= 4 && Number.isInteger(b.pulse) && b.pulse >= 1 && b.pulse <= 3), 'pulse band');
      if (b.pulse !== undefined) band.pulse = b.pulse;
      return band;
    }),
    gauges,
    camp,
    pulses,
    sink,
    sourced,
  };
  if (version >= 6) { out.rifting = rifting; out.arm = arm; out.slipSum = slipSum; }
  return out;
}

export function loadWorld(input) {
  try {
    const obj = typeof input === 'string' ? JSON.parse(input) : input;
    need(obj && typeof obj === 'object', 'not an object');
    need(obj.v === 1 || obj.v === 2 || obj.v === 3 || obj.v === 4 || obj.v === 5 || obj.v === SAVE_VERSION, 'unsupported version');
    return { ok: true, sim: restore(obj.sim, obj.v) };
  } catch (err) {
    return {
      ok: false,
      sim: createWorld(DEFAULT_SEED),
      notice: `Save unreadable (${err && err.message ? err.message : 'unknown'}); started a fresh world.`,
    };
  }
}
