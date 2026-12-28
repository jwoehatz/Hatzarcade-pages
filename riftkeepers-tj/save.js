// Riftkeepers: The Ledger — versioned save (R10b / S8, S9).
//
// version 1 + rulesVersion 1. Additive-only: a v1 save with a field deleted still loads
// (the field is re-defaulted). A future version is REJECTED with a notice. Malformed JSON
// returns a fresh campaign + {ok:false, notice} and NEVER throws.
// No DOM, no clock.

import { createCampaign, SAVE_VERSION, RULES_VERSION, TAP_START, TAP_CAP, SEASON_TURNS } from './sim.js';
import { BY_ID } from './cards.js';
import { pileInvariant } from './deck.js';
import { STREAMS } from './rng.js';

// Additive defaults: any field a v1 save is missing gets its creation value back.
function withDefaults(g) {
  const base = createCampaign(g.seed || 'riftkeepers-tj');
  for (const k in base) if (!(k in g)) g[k] = base[k];
  if (!g.gauges || typeof g.gauges !== 'object') g.gauges = base.gauges;
  for (const k in base.gauges) if (!(k in g.gauges)) g.gauges[k] = base.gauges[k];
  if (!g.rng || typeof g.rng !== 'object') g.rng = base.rng;
  for (let i = 0; i < STREAMS.length; i++) {
    const s = STREAMS[i];
    if (!Array.isArray(g.rng[s])) g.rng[s] = base.rng[s];
  }
  return g;
}

export function saveCampaign(g) {
  // Serialize in the campaign's own key order so save -> load -> save is byte-identical
  // (S8). Any field the campaign carries is written; nothing is hand-listed.
  return JSON.stringify(g);
}

function fail(notice) {
  return { ok: false, sim: createCampaign('riftkeepers-tj'), notice };
}

export function loadCampaign(input) {
  let data;
  try {
    data = typeof input === 'string' ? JSON.parse(input) : JSON.parse(JSON.stringify(input));
  } catch (e) {
    return fail('Malformed save: not valid JSON');
  }
  if (!data || typeof data !== 'object') return fail('Malformed save: not an object');

  // Version checked BEFORE accept.
  if (data.version !== SAVE_VERSION) return fail('Unsupported save version: ' + data.version);
  if (data.rulesVersion !== RULES_VERSION) return fail('Unsupported rules version: ' + data.rulesVersion);

  const g = withDefaults(data);

  // Structural validation.
  if (!Number.isInteger(g.turn) || g.turn < 1 || g.turn > SEASON_TURNS) return fail('Invalid turn');
  if (!Number.isInteger(g.tap) || g.tap < 0 || g.tap > TAP_CAP) return fail('Invalid TAP');
  if (!Number.isInteger(g.potential) || g.potential < 0) return fail('Invalid potential');
  if (!Array.isArray(g.terranes) || !Array.isArray(g.taxa) || !Array.isArray(g.hand)) return fail('Invalid board');
  if (!Array.isArray(g.encounterOrder) || g.encounterOrder.length !== SEASON_TURNS) return fail('Invalid encounter order');
  for (let i = 0; i < g.terranes.length; i++) if (!BY_ID[g.terranes[i].cardId]) return fail('Unknown terrane');
  for (let i = 0; i < g.taxa.length; i++) {
    const t = g.taxa[i];
    if (!BY_ID[t.cardId]) return fail('Unknown taxon');
    if (!Number.isInteger(t.pop) || t.pop < 0 || t.pop > 8) return fail('Taxon POP out of bounds');
  }
  for (const k in g.gauges) {
    if (!Number.isInteger(g.gauges[k]) || g.gauges[k] < 0 || g.gauges[k] > 100) return fail('Gauge out of bounds');
  }
  if (!Array.isArray(g.collection) || !Array.isArray(g.drawPile) || !Array.isArray(g.discard) || !Array.isArray(g.inPlay)) {
    return fail('Invalid piles');
  }
  const inv = pileInvariant(g);
  if (!inv.ok) return fail('Pile invariant: ' + inv.why);

  return { ok: true, sim: g };
}

// Fork a campaign for lookahead without touching the original.
export function forkCampaign(g) {
  const r = loadCampaign(saveCampaign(g));
  if (!r.ok) throw new Error('fork failed: ' + r.notice);
  return r.sim;
}
