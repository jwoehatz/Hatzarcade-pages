// F4: commissions. Each recognizes NEW evidence this season (counter rose since
// seasonStartEvidence), never what the grotto already had. Meeting one earns the
// matching Lite field-guide stamp (same ids as cards.js PATTERNS). Pure reads only.
import { random } from './deck.js';

const crystals = w => w.pockets.flatMap(p => p.crystals);
export function evidence(w) {
  return {
    held: w.stats.held,
    reroutes: w.stats.reroutes,
    // Side chamber (pocketC) is cut off by default (veinSide sealed): heat or halos there need a player.
    sideHeat: w.pockets.filter(p => p.node === 'pocketC' && p.deepConnected).length,
    sideHalos: w.pockets.filter(p => p.node === 'pocketC').reduce((a, p) => a + Object.values(p.halos).reduce((x, n) => x + n, 0), 0),
    stormBands: crystals(w).filter(c => c.outer === 'storm band').length,
    ashDulled: crystals(w).filter(c => c.alteration === 'ash-dulled').length,
    layered: crystals(w).filter(c => c.zones.length >= 2).length,
    halos: w.pockets.reduce((a, p) => a + Object.values(p.halos).reduce((x, n) => x + n, 0), 0),
  };
}

export const COMMISSIONS = Object.freeze([
  { id: 'held-water', key: 'held', text: 'Make water wait at a crack' },
  // 'new-path' (reroutes) is omitted: card effects land at round start when no parcel
  // is mid-route, so the 1,000-season audit never saw one (0%). 'core-rim' is omitted:
  // the cave earns it with no input (watcher 61.6%).
  { id: 'deep-heat', key: 'sideHeat', text: 'Bring hot water to the side chamber' },
  { id: 'outer-zone', key: 'stormBands', text: 'Leave a storm band on a crystal' },
  { id: 'dulled-face', key: 'ashDulled', text: 'Let ash dull a crystal face' },
  { id: 'first-halo', key: 'sideHalos', text: 'Bake a halo into the side chamber' },
].map(Object.freeze));
export const COMMISSION_BY_ID = Object.fromEntries(COMMISSIONS.map(c => [c.id, c]));

export function drawCommissions(g) {
  const pool = COMMISSIONS.map(c => c.id);
  g.commissions = [];
  for (let i = 0; i < 3; i++) g.commissions.push(pool.splice(Math.floor(random(g, 'commission') * pool.length), 1)[0]);
}

// Live status for the UI and the field log: met = evidence rose this season.
export function commissionStatus(g) {
  const now = evidence(g.world), start = g.seasonStartEvidence;
  return g.commissions.map(id => {
    const c = COMMISSION_BY_ID[id];
    return { id, text: c.text, met: !!start && now[c.key] > (start[c.key] ?? 0) };
  });
}

// Called once when a season closes. Stamps are a record, never a score.
export function closeSeason(g) {
  for (const s of commissionStatus(g)) if (s.met && !(s.id in g.stamps)) g.stamps[s.id] = g.season;
}
