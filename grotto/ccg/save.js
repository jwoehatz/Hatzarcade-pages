import { save, loadWorld } from '../sim.js';
import { BY_ID } from './cards.js';

export function saveCampaign(g) { return JSON.stringify({ ...g, world: save(g.world) }); }
export function loadCampaign(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : structuredClone(json);
  if (data.version !== 1 || data.rulesVersion !== 1) throw new Error('Unsupported campaign version');
  if (!['DRAFT', 'CHOOSE', 'RESOLVE', 'FIELD_LOG', 'BETWEEN_SEASONS'].includes(data.phase)) throw new Error('Invalid campaign phase');
  if (!Array.isArray(data.collection) || data.collection.some(c => !BY_ID[c.cardId])) throw new Error('Invalid collection');
  if (new Set(data.collection.map(c => c.id)).size !== data.collection.length) throw new Error('Duplicate instance');
  for (const key of ['drawPile', 'hand', 'discard', 'compost', 'queue', 'log']) {
    if (!Array.isArray(data[key])) throw new Error(`Invalid ${key}`);
  }
  // Piles: during play every collection card sits in exactly one of draw/hand/discard/compost/anchor.
  const isInt = v => Number.isInteger(v) && v >= 0;
  if (!isInt(data.energy) || !isInt(data.round) || data.round > 8 || !isInt(data.season) || data.season < 1) throw new Error('Invalid counters');
  const ids = new Set(data.collection.map(c => c.id));
  if (!isInt(data.nextInstanceId) || data.collection.some(c => c.id >= data.nextInstanceId)) throw new Error('Invalid instance counter');
  const anchors = Object.values(data.anchors || {}).filter(Boolean);
  const placed = [...data.drawPile, ...data.hand, ...data.discard, ...data.compost, ...anchors];
  if (placed.some(c => !ids.has(c.id) || !BY_ID[c.cardId] || data.collection.find(x => x.id === c.id).cardId !== c.cardId)) throw new Error('Pile card not in collection');
  if (new Set(placed.map(c => c.id)).size !== placed.length) throw new Error('Card in two piles');
  if (data.phase !== 'DRAFT' && data.phase !== 'BETWEEN_SEASONS' && placed.length !== ids.size) throw new Error('Card missing from piles');
  const OPS = new Set(Object.values(BY_ID).map(c => c.op));
  if (data.queue.some(e => !OPS.has(e.op))) throw new Error('Invalid queued effect');
  // loadWorld intentionally recovers malformed sandbox saves; campaigns must reject them.
  const world = typeof data.world === 'string' ? JSON.parse(data.world) : data.world;
  if (world.version !== 2 || !['seed', 'beat', 'surface', 'route', 'history', 'ledger', 'stats', 'rng'].every(k => k in world)) throw new Error('Invalid campaign world');
  data.world = loadWorld(data.world);
  return data;
}
export function forkCampaign(g) { return loadCampaign(saveCampaign(g)); }
