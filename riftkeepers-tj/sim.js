// Riftkeepers: The Ledger — headless rules engine (Slice 1).
//
// Turn order is fixed: Rift -> Geomancer -> Stress -> Upkeep (Ruling A).
// act() is the ONLY write path into campaign state. No DOM, no canvas, no wall clock.
// Deterministic: same seed + same ordered input log -> byte-identical JSON (S1).
//
// STEP GRANULARITY (plan vs design conflict, resolved for design.md):
// PLAN-SLICE1.md §2.1 says "one step(g) = one turn". Ruling A requires a response
// window BETWEEN the encounter reveal and its resolution, so a turn cannot be atomic.
// step(g) therefore advances exactly ONE phase; a turn is four steps. See README.

import { initStreams } from './rng.js';
import { TAXA, TERRANES, TRACES, BY_ID, CLADES, POP_MAX, PAR, livePip } from './cards.js';
import { initDeck, draw, enforceHandCap, moveFromHand, HAND_CAP, START_HAND } from './deck.js';
import { SEASON_TURNS, BOUNDARY_TURN, stageOf, pipIndex, buildEncounterOrder, computeIntent, resolveStress, forecast, applyGauge } from './encounter.js';

export const SAVE_VERSION = 1;
export const RULES_VERSION = 1;
export const TAP_START = 3;
export const TAP_GAIN = 1;
export const TAP_CAP = 6;
export const HOLD_COST = 2;
// A doomed clade still alive at the boundary is a relict: it scores once, then dies as
// canon requires (design.md §7). This is the hard-mode line — the clade must be kept
// alive through eight turns of stress, and it is the deck's favourite target.
export const RELICT_VALUE = 1;

export { PAR, POP_MAX, SEASON_TURNS, BOUNDARY_TURN, forecast, stageOf, pipIndex, HAND_CAP };

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// ---------------------------------------------------------------------------
// World creation
// ---------------------------------------------------------------------------
export function createCampaign(seed = 'riftkeepers-tj') {
  const g = {
    version: SAVE_VERSION, rulesVersion: RULES_VERSION, seed: String(seed),
    turn: 1, phase: 'RIFT', stage: 'precursor',
    potential: 0, tap: TAP_START, terranePlayed: false, regressionTurns: 0,
    gauges: { co2: 20, so2: 0, hg: 0, habitat: 100 },
    terranes: [], taxa: [], traces: [],
    enchantments: [], intent: null, response: null,
    encounterOrder: [], encounterIndex: 0, revealed: null,
    stunCount: 0, boundaryDone: false, ended: false, ending: null,
    relicts: [],
    rng: initStreams(String(seed)),
    log: [],
  };
  initDeck(g);
  g.encounterOrder = buildEncounterOrder(g);
  draw(g, START_HAND);
  return g;
}

// ---------------------------------------------------------------------------
// Derived reads (pure)
// ---------------------------------------------------------------------------
export function ledger(g) {
  let pop = 0;
  const clades = {};
  for (let i = 0; i < g.taxa.length; i++) {
    const t = g.taxa[i];
    const card = BY_ID[t.cardId];
    if (t.pop > card.threshold) {
      pop += t.pop - card.threshold;
      clades[card.clade] = true;
    }
  }
  let diversity = 0;
  for (const k in clades) diversity++;
  // Relicts: doomed clades that were still alive at the boundary. A separate axis, not a
  // dilution of the survivor arithmetic above — it cannot be farmed, because the boundary
  // kills the clade immediately after it is counted (design.md §7, hard-mode line).
  const relicts = g.relicts ? g.relicts.length : 0;
  return { pop, diversity, relicts, score: pop + 2 * diversity + RELICT_VALUE * relicts };
}

export function endingFor(score) {
  if (score > PAR) return 'beat';
  if (score === PAR) return 'match';
  return 'undershoot';
}

export function potentialSupply(g) {
  let total = 0;
  for (let i = 0; i < g.terranes.length; i++) {
    const t = g.terranes[i];
    const card = BY_ID[t.cardId];
    let p = card.potential;
    if (t.stunned) p -= 1;
    if (g.regressionTurns > 0) p -= 1;
    if (p < 0) p = 0;
    total += p;
  }
  return total;
}

// Hand instances are keyed by instance id, the board by cardId. The collection holds one
// instance per cardId, so cardId -> instance is unambiguous.
function handInstance(g, cardId) {
  for (let i = 0; i < g.hand.length; i++) if (g.hand[i].cardId === cardId) return g.hand[i].id;
  return -1;
}

// The single legality predicate. playReason() returns '' when the card can be played from
// hand right now, or a short human reason why not. The sim's play functions and the UI both
// call it, so the button state and the rules can never drift apart.
export function playReason(g, cardId) {
  const card = BY_ID[cardId];
  if (!card) return 'Unknown card';
  if (g.ended) return 'Season over';
  if (g.phase !== 'GEOMANCER') return 'Only in the Geomancer phase';
  if (handInstance(g, cardId) < 0) return 'Not in hand';
  if ((card.cost || 0) > g.potential) return 'Needs ' + card.cost + ' potential (have ' + g.potential + ')';
  if (card.type === 'taxon') {
    if (findTaxon(g, cardId)) return 'Already on the table';
    if (cardId === 'eudimorphodon' && g.turn >= BOUNDARY_TURN) return 'Unplayable past the boundary';
    if (cardId === 'dracoraptor' && g.turn < BOUNDARY_TURN) return 'Unplayable before the boundary';
    if (g.turn >= BOUNDARY_TURN && card.power[2] === null) return 'Extinct from the boundary';
    return '';
  }
  if (card.type === 'subevent')
    return card.recovery && hasEnchantment(g, 'mercury') ? 'Blocked: Mercury Veil' : '';
  if (card.type === 'trace')
    return g.taxa.some(t => t.pop > 0 && card.matches.indexOf(BY_ID[t.cardId].clade) >= 0)
      ? '' : 'No living ' + card.matches.join('/') + ' taxon to feed';
  return 'Cannot be played from hand';
}

function findTaxon(g, id) {
  for (let i = 0; i < g.taxa.length; i++) if (g.taxa[i].id === id) return g.taxa[i];
  return null;
}
function findTerrane(g, id) {
  for (let i = 0; i < g.terranes.length; i++) if (g.terranes[i].id === id) return g.terranes[i];
  return null;
}
function hasEnchantment(g, op) {
  for (let i = 0; i < g.enchantments.length; i++) if (g.enchantments[i].op === op) return true;
  return false;
}

// ---------------------------------------------------------------------------
// act() — the only write path. Returns true if the action was legal and applied.
// ---------------------------------------------------------------------------
export function act(g, name, arg) {
  if (g.ended) return false;
  if (name === 'playTerrane') return playTerrane(g, arg);
  if (name === 'deploy') return deploy(g, arg);
  if (name === 'cast') return cast(g, arg);
  if (name === 'attachTrace') return attachTrace(g, arg);
  if (name === 'hold') return hold(g, arg);
  if (name === 'window') return windowSpell(g, arg);
  if (name === 'letFail') return letFail(g);
  return false;
}

function playTerrane(g, id) {
  if (g.phase !== 'GEOMANCER' || g.terranePlayed) return false;
  const card = BY_ID[id];
  if (!card || card.type !== 'terrane') return false;
  if (findTerrane(g, id)) return false;
  if (card.order !== g.terranes.length) return false; // printed sequence only
  g.terranes.push({ id, cardId: id, stunned: false });
  // A terrane's output is available the turn it arrives (season supply 2+3+4+5+14x5 = 84).
  g.potential += card.potential;
  g.terranePlayed = true;
  g.log.push({ name: 'playTerrane', arg: id });
  return true;
}

function deploy(g, id) {
  const card = BY_ID[id];
  if (!card || card.type !== 'taxon' || playReason(g, id) !== '') return false;
  g.potential -= card.cost;
  g.taxa.push({ id, cardId: id, pop: 1, established: true, fossil: false });
  moveFromHand(g, handInstance(g, id), 'inPlay');
  g.log.push({ name: 'deploy', arg: id });
  return true;
}

function cast(g, id) {
  const card = BY_ID[id];
  if (!card || card.type !== 'subevent' || playReason(g, id) !== '') return false;
  g.potential -= card.cost;
  moveFromHand(g, handInstance(g, id), card.kind === 'persistent' ? 'inPlay' : 'discard');
  g.log.push({ name: 'cast', arg: id });
  applySubevent(g, card);
  return true;
}

function applySubevent(g, card) {
  if (card.op === 'metronome') { g.enchantments.push({ op: 'metronome', turns: 99 }); return; }
  if (card.op === 'draw') { draw(g, 1); return; }
  if (card.op === 'regression') { g.enchantments.push({ op: 'regression', turns: 2 }); g.regressionTurns = 2; return; }
  if (card.op === 'sills') { g.enchantments.push({ op: 'sills', turns: 3 }); return; }
  if (card.op === 'winter') {
    applyGauge(g, 'so2', 40);
    for (let i = 0; i < g.taxa.length; i++) g.taxa[i].pop = clamp(g.taxa[i].pop - 2, 0, POP_MAX);
    return;
  }
  if (card.op === 'mercury') { g.enchantments.push({ op: 'mercury', turns: 2 }); return; }
  if (card.op === 'fern') {
    for (let i = 0; i < g.taxa.length; i++) g.taxa[i].pop = clamp(g.taxa[i].pop - 3, 0, POP_MAX);
    for (let i = 0; i < g.taxa.length; i++) if (g.taxa[i].pop > 0) g.taxa[i].pop = clamp(g.taxa[i].pop + 1, 0, POP_MAX);
    return;
  }
  if (card.op === 'tilmanni') { applyGauge(g, 'co2', 20); applyGauge(g, 'habitat', 10); return; }
  if (card.op === 'acid') { g.enchantments.push({ op: 'acid', turns: 99 }); return; }
  if (card.op === 'rumor') { return; } // cantrip: flavour only, no board effect
}

function attachTrace(g, id) {
  const card = BY_ID[id];
  if (!card || card.type !== 'trace' || playReason(g, id) !== '') return false;
  // Feed +1 POP to the first clade-matched taxon on the table.
  let fed = null;
  for (let i = 0; i < g.taxa.length; i++) {
    const t = g.taxa[i];
    const tc = BY_ID[t.cardId];
    if (card.matches.indexOf(tc.clade) >= 0 && t.pop > 0) { fed = t; break; }
  }
  if (!fed) return false;
  g.potential -= card.cost;
  fed.pop = clamp(fed.pop + 1, 0, POP_MAX);
  g.traces.push({ id: g.traces.length + 1, cardId: id, fed: fed.id });
  moveFromHand(g, handInstance(g, id), 'inPlay');
  g.log.push({ name: 'attachTrace', arg: id });
  return true;
}

function hold(g, id) {
  if (g.phase !== 'STRESS') return false;
  if (g.response) return false;
  if (g.tap < HOLD_COST) return false;
  const t = findTaxon(g, id);
  if (!t || t.pop <= 0) return false;
  if (t.established) return false; // S14: cannot be a Hold target the turn it arrives
  g.tap -= HOLD_COST;
  g.response = { kind: 'hold', id };
  g.log.push({ name: 'hold', arg: id });
  return true;
}

function windowSpell(g, id) {
  if (g.phase !== 'STRESS') return false;
  if (g.response) return false;
  const card = BY_ID[id];
  if (!card || card.type !== 'subevent') return false;
  if (handInstance(g, id) < 0) return false; // must be in hand to play as a window
  if (card.cost > g.potential) return false;
  if (card.recovery && hasEnchantment(g, 'mercury')) return false;
  g.potential -= card.cost;
  moveFromHand(g, handInstance(g, id), card.kind === 'persistent' ? 'inPlay' : 'discard');
  g.response = { kind: 'window', cardId: id };
  g.log.push({ name: 'window', arg: id });
  return true;
}

function letFail(g) {
  if (g.phase !== 'STRESS') return false;
  if (g.response) return false;
  g.response = { kind: 'fail' };
  g.log.push({ name: 'letFail', arg: null });
  return true;
}

// ---------------------------------------------------------------------------
// step() — advance exactly one phase. A turn is RIFT -> GEOMANCER -> STRESS -> UPKEEP.
// ---------------------------------------------------------------------------
export function step(g) {
  if (g.ended) return g;
  // Phase advances are part of the ordered input log: replay must reconstruct the exact
  // phase sequence, and the response window means the player acts between two steps.
  g.log.push({ name: 'step', arg: null });
  if (g.phase === 'RIFT') {
    // Draw step: one card at the start of the turn, before the encounter flips. Drawing
    // at Upkeep instead is undone by enforceHandCap, which discards the newest card, so
    // the hand would freeze at the cap and never cycle.
    draw(g, 1);
    const cardId = g.encounterOrder[g.encounterIndex];
    g.encounterIndex++;
    g.revealed = cardId;
    g.intent = computeIntent(g, BY_ID[cardId]); // computed ONCE, never re-rolled (S3)
    g.phase = 'GEOMANCER';
    return g;
  }
  if (g.phase === 'GEOMANCER') { g.phase = 'STRESS'; return g; }
  if (g.phase === 'STRESS') { resolveStress(g); g.phase = 'UPKEEP'; return g; }
  if (g.phase === 'UPKEEP') { upkeep(g); return g; }
  return g;
}

// Run phases until the turn number changes or the season ends. Used by the UI and tests.
export function runTurn(g) {
  const start = g.turn;
  let guard = 0;
  while (!g.ended && g.turn === start && guard++ < 8) step(g);
  return g;
}

function upkeep(g) {
  // 1. Refill the per-turn potential pool (never banked).
  g.potential = potentialSupply(g);

  // 2. Enchantments tick.
  for (let i = g.enchantments.length - 1; i >= 0; i--) {
    const e = g.enchantments[i];
    if (e.op === 'metronome') g.potential += 1;
    else if (e.op === 'acid') applyGauge(g, 'habitat', 5);
    else if (e.op === 'sills') {
      e.turns--;
      if (e.turns <= 0) { g.potential += 2; g.enchantments.splice(i, 1); }
    } else if (e.op === 'mercury' || e.op === 'regression') {
      e.turns--;
      if (e.turns <= 0) g.enchantments.splice(i, 1);
    }
  }
  if (g.regressionTurns > 0) g.regressionTurns--;

  // 3. POP growth on established taxa (not the turn they arrive).
  for (let i = 0; i < g.taxa.length; i++) {
    const t = g.taxa[i];
    const card = BY_ID[t.cardId];
    if (t.established) { t.established = false; continue; }
    if (t.pop > 0 && card.growth > 0) t.pop = clamp(t.pop + card.growth, 0, POP_MAX);
  }

  // 4. Boundary turn: doomed clades still alive are counted as relicts FIRST, then every
  // taxon with a dead Jurassic pip drops to POP 0 and greys as a fossil (design.md §7:
  // spent-not-dead). The relict is scored at the boundary, not kept past it — the clade
  // still dies on the clock, so this is a survival bonus, not a resurrection.
  if (g.turn === BOUNDARY_TURN && !g.boundaryDone) {
    g.boundaryDone = true;
    for (let i = 0; i < g.taxa.length; i++) {
      const t = g.taxa[i];
      const card = BY_ID[t.cardId];
      if (card.power[2] === null) {
        if (t.pop > 0) g.relicts.push({ id: t.id, cardId: t.cardId, pop: t.pop });
        t.pop = 0; t.fossil = true;
      }
    }
  }

  // 5. TAP gain, hand cap, un-stun, per-turn flags.
  g.tap = clamp(g.tap + TAP_GAIN, 0, TAP_CAP);
  enforceHandCap(g);
  for (let i = 0; i < g.terranes.length; i++) g.terranes[i].stunned = false;
  g.terranePlayed = false;
  g.response = null;
  g.intent = null;
  g.revealed = null;

  // 6. Advance the clock.
  if (g.turn >= SEASON_TURNS) {
    g.ended = true;
    g.ending = endingFor(ledger(g).score);
    g.phase = 'ENDED';
    return;
  }
  g.turn++;
  g.stage = stageOf(g.turn);
  g.phase = 'RIFT';
}

// ---------------------------------------------------------------------------
// Replay: seed + ordered input log -> campaign. Throws on any invalid input (S6).
// ---------------------------------------------------------------------------
export function replay(seed, log) {
  const g = createCampaign(seed);
  for (let i = 0; i < log.length; i++) {
    const entry = log[i];
    if (entry.name === 'step') { step(g); continue; }
    if (entry.name === 'runTurn') { runTurn(g); continue; }
    const ok = act(g, entry.name, entry.arg);
    if (!ok) throw new Error('Invalid replay input: ' + entry.name + ' ' + JSON.stringify(entry.arg));
  }
  return g;
}

// ---------------------------------------------------------------------------
// Snapshot: plain JSON, deep copy, no Rng objects.
// ---------------------------------------------------------------------------
export function snapshot(g) { return JSON.parse(JSON.stringify(g)); }
