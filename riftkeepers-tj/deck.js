// Riftkeepers: The Ledger — deck, piles, hand cap (R10d / S2).
//
// Every player card instance sits in exactly one of draw / hand / inPlay / discard.
// The pile invariant is checked by save.js on load and by S2 after every action.
// No DOM, no clock.

import { random } from './rng.js';
import { PLAYER_CARDS, BY_ID } from './cards.js';

export const HAND_CAP = 7;
export const START_HAND = 5;

// One instance per physical card. Terranes are NOT in the draw pile: they arrive on
// the printed schedule (design.md §2.1), so they are dealt by the sim, not drawn.
export function buildCollection() {
  const out = [];
  let n = 1;
  for (let i = 0; i < PLAYER_CARDS.length; i++) {
    const card = PLAYER_CARDS[i];
    if (card.type === 'terrane') continue;
    out.push({ id: n++, cardId: card.id });
  }
  return out;
}

export function instance(g, cardId) { return { id: g.nextInstanceId++, cardId }; }

// Fisher-Yates over a copy, consuming the playerShuffle stream.
export function shuffle(g, cards) {
  const result = cards.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random(g, 'playerShuffle') * (i + 1));
    const t = result[i]; result[i] = result[j]; result[j] = t;
  }
  return result;
}

export function initDeck(g) {
  g.nextInstanceId = 1;
  g.collection = buildCollection();
  g.drawPile = shuffle(g, g.collection);
  g.hand = [];
  g.inPlay = [];
  g.discard = [];
}

// Draw up to n, reshuffling the discard when the draw pile empties.
export function draw(g, n) {
  for (let k = 0; k < n; k++) {
    if (g.drawPile.length === 0) {
      if (g.discard.length === 0) return;
      g.drawPile = shuffle(g, g.discard);
      g.discard = [];
    }
    g.hand.push(g.drawPile.pop());
  }
}

// Discard down to the hand cap. Called at Upkeep (Ruling C: fixed cap 7).
export function enforceHandCap(g) {
  while (g.hand.length > HAND_CAP) g.discard.push(g.hand.pop());
}

export function findInHand(g, id) {
  for (let i = 0; i < g.hand.length; i++) if (g.hand[i].id === id) return i;
  return -1;
}

// Move a hand instance to a destination pile. Returns the instance or null.
export function moveFromHand(g, id, to) {
  const i = findInHand(g, id);
  if (i < 0) return null;
  const item = g.hand.splice(i, 1)[0];
  g[to].push(item);
  return item;
}

// S2 invariant: every collection instance is in exactly one pile, no duplicates, none lost.
export function pileInvariant(g) {
  const seen = new Set();
  const piles = [g.drawPile, g.hand, g.inPlay, g.discard];
  for (let p = 0; p < piles.length; p++) {
    const pile = piles[p];
    for (let i = 0; i < pile.length; i++) {
      const item = pile[i];
      if (seen.has(item.id)) return { ok: false, why: 'card in two piles: ' + item.id };
      if (!BY_ID[item.cardId]) return { ok: false, why: 'unknown cardId: ' + item.cardId };
      seen.add(item.id);
    }
  }
  if (seen.size !== g.collection.length) return { ok: false, why: 'card missing from piles' };
  for (let i = 0; i < g.collection.length; i++) {
    if (!seen.has(g.collection[i].id)) return { ok: false, why: 'collection card unplaced: ' + g.collection[i].id };
  }
  return { ok: true };
}
