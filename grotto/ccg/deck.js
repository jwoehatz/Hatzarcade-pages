import { Rng } from '../sim.js';
import { CARDS, STARTERS } from './cards.js';

export function random(g, stream) {
  const rng = new Rng(g.seed).fork(`ccg/${stream}`);
  rng.setState(g.rng[stream] ?? new Rng(g.seed).fork(`ccg/${stream}`).state());
  const value = rng.next();
  g.rng[stream] = rng.state();
  return value;
}
export function instance(g, cardId) { return { id: g.nextInstanceId++, cardId }; }
export function offer(g) {
  const pool = CARDS.map(c => c.id);
  g.offer = [];
  for (let i = 0; i < 3; i++) g.offer.push(pool.splice(Math.floor(random(g, 'draft') * pool.length), 1)[0]);
}
export function initDeck(g) {
  g.rng = Object.fromEntries(['draft', 'shuffle', 'commission'].map(key => [key, new Rng(g.seed).fork(`ccg/${key}`).state()]));
  g.nextInstanceId = 1;
  g.collection = STARTERS.map(id => instance(g, id));
  g.drawPile = []; g.hand = []; g.discard = []; g.compost = [];
  offer(g);
}
export function shuffle(g, cards) {
  const result = cards.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random(g, 'shuffle') * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function draw(g) {
  while (g.hand.length < 4) {
    if (!g.drawPile.length) { g.drawPile = shuffle(g, g.discard); g.discard = []; }
    if (!g.drawPile.length) break;
    g.hand.push(g.drawPile.pop());
  }
}
