import { createWorld, act, step, save } from '../sim.js';
import { BY_ID, effectSummary } from './cards.js';
import { initDeck, offer, instance, shuffle, draw } from './deck.js';
import { forkCampaign, saveCampaign } from './save.js';
import { evidence, drawCommissions, closeSeason } from './campaign.js';

export const ROUNDS = 8, ROUND_BEATS = 60;
export function createCampaign(seed = 'seasons-below') {
  const g = { version: 1, rulesVersion: 1, seed: String(seed), world: createWorld(String(seed)),
    phase: 'DRAFT', season: 1, round: 0, beatInRound: 0, energy: 0, mulliganUsed: false,
    anchors: { surface: null, fracture: null, pocket: null }, queue: [], nextEffectSeq: 1,
    log: [], seasonStarts: [], commissions: [], seasonStartEvidence: {}, stamps: {} };
  initDeck(g);
  drawCommissions(g); // goals are shown before the draft, so you can draft toward them
  return g;
}
function record(g, name, arg) { g.log.push({ name, arg: arg ?? null }); }
export function draft(g, index) {
  if (g.phase !== 'DRAFT' || !Number.isInteger(index) || !g.offer[index]) return false;
  record(g, 'draft', index);
  g.collection.push(instance(g, g.offer[index]));
  if (g.collection.length === 12) startSeason(g);
  else offer(g);
  return true;
}
function startRound(g) {
  g.round++; g.energy = 3; g.beatInRound = 0; draw(g); g.phase = 'CHOOSE';
  // Round anchors enqueue once, in fixed zone order. Their actions apply only at End round.
  for (const zone of ['surface', 'fracture', 'pocket']) {
    const anchor = g.anchors[zone];
    if (anchor) enqueue(g, BY_ID[anchor.cardId], anchor.target);
  }
}
function startSeason(g) {
  g.round = 0; g.mulliganUsed = false; g.compost = []; g.discard = []; g.hand = [];
  g.anchors = { surface: null, fracture: null, pocket: null };
  g.drawPile = shuffle(g, g.collection);
  g.seasonStarts.push(save(g.world));
  g.seasonStartEvidence = evidence(g.world);
  g.offer = [];
  startRound(g);
}
export const isTargeted = card => !!(card.target || card.id === 'tremor');
// Only targeted cards take the player's segment; every other card keeps its own argument.
function enqueue(g, card, target) {
  g.queue.push({ seq: g.nextEffectSeq++, cardId: card.id, op: card.op, arg: isTargeted(card) ? target : (card.arg ?? null) });
}
export function play(g, id, target) {
  if (g.phase !== 'CHOOSE') return false;
  const index = g.hand.findIndex(c => c.id === id);
  if (index < 0) return false;
  const item = g.hand[index], card = BY_ID[item.cardId];
  if (g.energy < card.cost) return false;
  if (!isTargeted(card)) target = undefined;
  else if (!['upper', 'main', 'alt'].includes(target)) return false;
  record(g, 'play', { id, target: target ?? null });
  g.hand.splice(index, 1); g.energy -= card.cost;
  if (card.anchor) {
    if (g.anchors[card.zone]) g.discard.push(g.anchors[card.zone]);
    g.anchors[card.zone] = { ...item, target: isTargeted(card) ? target : null };
  } else g.discard.push(item);
  enqueue(g, card, target);
  return true;
}
export function compost(g, id) {
  if (g.phase !== 'CHOOSE') return false;
  const index = g.hand.findIndex(c => c.id === id);
  if (index < 0) return false;
  record(g, 'compost', id); g.compost.push(...g.hand.splice(index, 1)); g.energy++;
  return true;
}
export function mulligan(g) {
  if (g.phase !== 'CHOOSE' || g.mulliganUsed) return false;
  record(g, 'mulligan'); g.mulliganUsed = true;
  g.discard.push(...g.hand); g.hand = []; draw(g);
  return true;
}
export function beginResolve(g) {
  if (g.phase !== 'CHOOSE') return false;
  record(g, 'endRound'); g.phase = 'RESOLVE'; return true;
}
export function resolveBeat(g) {
  if (g.phase !== 'RESOLVE') return false;
  for (const effect of g.queue) act(g.world, effect.op, effect.arg);
  g.queue = []; step(g.world); g.beatInRound++;
  if (g.beatInRound === ROUND_BEATS) {
    g.discard.push(...g.hand); g.hand = [];
    if (g.round === ROUNDS) { g.phase = 'FIELD_LOG'; closeSeason(g); }
    else startRound(g);
  }
  return true;
}
export function endRound(g) {
  if (!beginResolve(g)) return false;
  while (g.phase === 'RESOLVE') resolveBeat(g);
  return true;
}
export function betweenSeasons(g) {
  if (g.phase !== 'FIELD_LOG') return false;
  record(g, 'betweenSeasons'); g.phase = 'BETWEEN_SEASONS'; drawCommissions(g); offer(g); return true;
}
export function swap(g, offerIndex, removeId) {
  if (g.phase !== 'BETWEEN_SEASONS' || !Number.isInteger(offerIndex) || !g.offer[offerIndex]) return false;
  const index = g.collection.findIndex(c => c.id === removeId);
  if (index < 0) return false;
  record(g, 'swap', { offerIndex, removeId });
  g.collection[index] = instance(g, g.offer[offerIndex]); g.season++; startSeason(g); return true;
}
// What the cave looks like one beat after the queued effects land. Pure: forks the
// campaign, applies the queue, steps once, and returns the scene plus a plain-language
// list of what changed. Costs ~0.16 ms, so the UI can call it on every render.
//
// This is the answer to "playing a card should have an in-the-moment graphic
// representation": the cutaway is redrawn from this scene, so the picture moves the
// moment you play, not sixty beats later.
export function preview(g) {
  if (g.phase !== 'CHOOSE') return null;
  const copy = forkCampaign(g);
  for (const effect of copy.queue) act(copy.world, effect.op, effect.arg);
  copy.queue = [];
  step(copy.world);
  return {
    world: save(copy.world),
    changes: g.queue.map(e => effectSummary(e.op, e.arg)),
    beat: copy.world.beat,
  };
}

export function forecast(g) {
  const copy = forkCampaign(g), before = copy.world.beat;
  if (copy.phase !== 'CHOOSE') return null;
  endRound(copy);
  return { world: save(copy.world), event: copy.world.history.find(e => e.beat > before && ['arrival', 'held', 'reroute', 'halo'].includes(e.kind)) ?? null };
}
export function replay(seed, log) {
  const g = createCampaign(seed);
  for (const { name, arg } of log) {
    const ok = name === 'draft' ? draft(g, arg) : name === 'play' ? play(g, arg.id, arg.target)
      : name === 'compost' ? compost(g, arg) : name === 'mulligan' ? mulligan(g)
      : name === 'endRound' ? endRound(g) : name === 'betweenSeasons' ? betweenSeasons(g)
      : name === 'swap' ? swap(g, arg.offerIndex, arg.removeId) : false;
    if (!ok) throw new Error(`Invalid replay input: ${name}`);
  }
  return g;
}

export const devloopHooks = {
  create(seed) { const g = createCampaign(`devloop-full-${seed}`); while (g.phase === 'DRAFT') draft(g, 0); return g; },
  fork: forkCampaign,
  hash: saveCampaign,
  actions: g => [...g.hand.filter(c => BY_ID[c.cardId].cost <= g.energy).map(c => `play:${c.id}`), 'endRound'],
  act(g, name) {
    if (name.startsWith('play:')) {
      const id = Number(name.slice(5)), item = g.hand.find(c => c.id === id);
      return !!item && play(g, id, isTargeted(BY_ID[item.cardId]) ? 'upper' : undefined);
    }
    if (name !== 'endRound') return false;
    if (g.phase === 'FIELD_LOG') { betweenSeasons(g); swap(g, 0, g.collection[0].id); }
    return endRound(g);
  },
  step() {}, // Wall-clock time must never advance the world outside End round.
  feedback: g => ({ n: g.world.beat, k: g.world.beat, s: `S${g.season} R${g.round} · beat ${g.world.beat}` }),
};
