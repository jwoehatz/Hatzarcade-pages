// Riftkeepers: The Ledger — encounter deck, doom clock, intent-once, stress (R10d / S3).
//
// The stage sequence is FIXED (Precursor 1-7, Spike 8-13, Aftermath 14-18); only the
// order WITHIN a stage is shuffled, on the encounterShuffle stream. Intent is computed
// exactly once at reveal and stored in g.intent; it is never re-rolled and the engine
// never peeks the deck top. Encounter harm to a terrane is stun-only (Ruling I).
// No DOM, no clock.

import { random } from './rng.js';
import { ENCOUNTER_CARDS, BY_ID, livePip } from './cards.js';

export const SEASON_TURNS = 18;
export const BOUNDARY_TURN = 8;

export function stageOf(turn) {
  if (turn <= 7) return 'precursor';
  if (turn <= 13) return 'spike';
  return 'aftermath';
}

export function stageName(turn) {
  const s = stageOf(turn);
  return s === 'precursor' ? 'Precursor' : s === 'spike' ? 'Extinction spike' : 'Aftermath';
}

// Which of the three power pips is live: 0 now, 1 boundary, 2 Jurassic.
export function pipIndex(turn) {
  if (turn <= 7) return 0;
  if (turn <= 13) return 1;
  return 2;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function applyGauge(g, name, mag) {
  if (name === 'habitat') g.gauges.habitat = clamp(g.gauges.habitat - mag, 0, 100);
  else g.gauges[name] = clamp(g.gauges[name] + mag, 0, 100);
}

// Build the 18-card order: fixed stage sequence, shuffled within each stage.
export function buildEncounterOrder(g) {
  const stages = ['precursor', 'spike', 'aftermath'];
  const order = [];
  for (let s = 0; s < stages.length; s++) {
    const pool = [];
    for (let i = 0; i < ENCOUNTER_CARDS.length; i++) {
      if (ENCOUNTER_CARDS[i].stage === stages[s]) pool.push(ENCOUNTER_CARDS[i].id);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random(g, 'encounterShuffle') * (i + 1));
      const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    for (let i = 0; i < pool.length; i++) order.push(pool[i]);
  }
  return order;
}

function findTaxon(g, id) {
  for (let i = 0; i < g.taxa.length; i++) if (g.taxa[i].id === id) return g.taxa[i];
  return null;
}
function findTerrane(g, id) {
  for (let i = 0; i < g.terranes.length; i++) if (g.terranes[i].id === id) return g.terranes[i];
  return null;
}

// Intent is computed ONCE here, at reveal. Target on encounterDraw, magnitude pulse on
// eventPulse. Stored in g.intent and never re-rolled (S3).
export function computeIntent(g, card) {
  let target = null;
  if (card.type === 'pop') {
    const live = [];
    for (let i = 0; i < g.taxa.length; i++) if (g.taxa[i].pop > 0) live.push(g.taxa[i].id);
    if (live.length) target = live[Math.floor(random(g, 'encounterDraw') * live.length)];
  } else if (card.type === 'stun') {
    if (g.terranes.length) target = g.terranes[Math.floor(random(g, 'encounterDraw') * g.terranes.length)].id;
  }
  const pulse = random(g, 'eventPulse') < 0.35 ? 1 : 0;
  const mag = card.mag + pulse > 5 ? 5 : card.mag + pulse;
  return { cardId: card.id, target, mag, pulse };
}

// Resolve the revealed encounter against the player's single answer (Ruling A).
export function resolveStress(g) {
  const intent = g.intent;
  if (!intent) return;
  const card = BY_ID[intent.cardId];
  if (!card) return;
  let mag = intent.mag;
  const resp = g.response;
  if (resp && resp.kind === 'hold') {
    const t = findTaxon(g, resp.id);
    if (t && t.pop > 0) mag -= livePip(BY_ID[t.cardId], pipIndex(g.turn));
  } else if (resp && resp.kind === 'window') {
    const c = BY_ID[resp.cardId];
    if (c) mag -= c.cost;
  }
  if (mag < 0) mag = 0;
  if (card.type === 'pop') {
    const t = findTaxon(g, intent.target);
    if (t) t.pop = t.pop - mag < 0 ? 0 : t.pop - mag;
  } else if (card.type === 'stun') {
    if (mag > 0) {
      const t = findTerrane(g, intent.target);
      if (t) { t.stunned = true; g.stunCount++; }
    }
  } else if (card.type === 'gauge') {
    applyGauge(g, card.gauge, mag);
  }
  g.response = null;
}

// The visible forecast is the geologic clock's next-beat line, never a deck-top peek.
export function forecast(g) {
  const t = g.turn;
  if (t <= 7) return { text: 'Spike in ' + (8 - t) + ' doom', stage: 'spike' };
  if (t <= 13) return { text: 'Aftermath in ' + (14 - t) + ' doom', stage: 'aftermath' };
  return { text: 'Jurassic in ' + (19 - t) + ' doom', stage: 'jurassic' };
}
