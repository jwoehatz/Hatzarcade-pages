// Idle+CoS overlay helpers. Pure — no sim mutation, no DOM.
// Recommended option first; the rest keep their declared order.

export function orderedOptions(card) {
  if (!card || !card.options) return [];
  const rec = [];
  const rest = [];
  for (let i = 0; i < card.options.length; i++) {
    const o = card.options[i];
    if (o.recommended) rec.push(o);
    else rest.push(o);
  }
  for (let i = 0; i < rest.length; i++) rec.push(rest[i]);
  return rec;
}

// ---------------------------------------------------------------------------
// Advice cards (PLAN-LITE-COS-CARDS). Definitions only: functions here read
// the sim and never mutate it. sim.js resolves a definition into a plain,
// saveable card {id, beat, cue, prompt, note?, options:[...]}.
// Option kinds: 'act' (real applyAction name), 'dismiss' (Let it be).
// Deep heat and halos are field-guide moments, not advice cards: they only
// offered 'look', which the guide's stamp already does (review 2026-12-16). Cue: {kind, beat, parcelId?, pocketId?, segmentId?}.

const LET_BE = { id: 'let-be', kind: 'dismiss', label: 'Let it be', recommended: false };
const upperOrMain = s => (s.route.segments.upper ? 'upper' : 'main');
const segOpen = (s, id) => !!(s.route.segments[id] && s.route.segments[id].open);
const roomOptions = [
  { id: 'tremor', kind: 'act', label: s => 'Shake the ' + upperOrMain(s) + ' crack', act: 'tremor', arg: upperOrMain, recommended: true },
  { id: 'rain', kind: 'act', label: 'Add rain to the pool', act: 'rain', arg: 8, recommended: false },
  LET_BE,
];

export const COS_CARDS = Object.freeze([
  { id: 'held-up', cue: 'held', priority: 100,
    when: (s, q) => !!s.route.segments[q.segmentId] && !segOpen(s, q.segmentId),
    prompt: () => 'Water is waiting at a closed crack.',
    options: [
      { id: 'open', kind: 'act', label: 'Open this crack', act: 'openSegment', arg: (_, q) => q.segmentId, recommended: true },
      LET_BE] },
  { id: 'rerouted', cue: 'reroute', priority: 80,
    when: (s, q) => segOpen(s, q.segmentId),
    prompt: () => 'Water found another way down.',
    options: [
      { id: 'close', kind: 'act', label: 'Close the new path', act: 'closeSegment', arg: (_, q) => q.segmentId, recommended: true },
      LET_BE] },
  { id: 'ash-in', cue: 'ash', priority: 70,
    when: () => true,
    prompt: () => 'Water carrying ash entered the cracks.',
    note: "Changes affect later water. They don't call this water back.",
    options: [
      { id: 'plant', kind: 'act', label: 'Add plants above', act: 'addVegetation', arg: undefined, recommended: true },
      { id: 'rain', kind: 'act', label: 'Add rain to the pool', act: 'rain', arg: 8, recommended: false },
      LET_BE] },
  { id: 'no-room', cue: 'no-room', priority: 90,
    when: () => true,
    prompt: () => 'Storm water reached a full pocket. What should happen next?',
    options: roomOptions },
  { id: 'space-tight', cue: 'space-tight', priority: 0,
    when: () => true,
    prompt: () => 'The pocket is crowding. What should happen next?',
    options: roomOptions },
  { id: 'requested', cue: 'requested', priority: 0,
    when: () => true,
    prompt: s => 'You asked for advice. The pocket has ' + Math.round(s.pocket.openSpace) + ' open space. What should happen next?',
    options: roomOptions },
]);

const val = (v, s, q) => (typeof v === 'function' ? v(s, q) : v);

// Highest-priority definition whose cue kind matches and whose `when` holds.
// Ties break on definition order (stable). Never consumes RNG.
export function matchCard(sim, cue) {
  if (!cue) return null;
  let best = null;
  for (let i = 0; i < COS_CARDS.length; i++) {
    const d = COS_CARDS[i];
    if (d.cue !== cue.kind || !d.when(sim, cue)) continue;
    if (!best || d.priority > best.priority) best = d;
  }
  return best;
}

// Definition + cue → plain JSON card (safe to save).
export function resolveCard(sim, def, cue) {
  const card = { id: def.id, beat: sim.beat, cue: Object.assign({}, cue), prompt: def.prompt(sim, cue), options: [] };
  if (def.note) card.note = def.note;
  for (let i = 0; i < def.options.length; i++) {
    const o = def.options[i];
    const r = { id: o.id, kind: o.kind, label: val(o.label, sim, cue), recommended: !!o.recommended };
    if (o.kind === 'act') { r.act = o.act; const a = val(o.arg, sim, cue); if (a !== undefined) r.arg = a; }
    card.options.push(r);
  }
  return card;
}

// ---------------------------------------------------------------------------
// Field guide (Route 3). Pure, read-only predicates over current sim fields.
// Stamps live in UI state (localStorage), never in the sim save.

const allCrystals = s => { const out = []; for (const p of s.pockets) for (const c of p.crystals) out.push(c); return out; };
const sawEvent = (s, k) => s.history.some(h => h.kind === k);
const haloSum = p => Object.values(p.halos).reduce((a, n) => a + n, 0);

export const PATTERNS = Object.freeze([
  { id: 'core-rim', text: 'Two layers in one crystal', test: s => allCrystals(s).some(c => c.zones.length >= 2) },
  { id: 'outer-zone', text: 'Storm water left a new layer', test: s => allCrystals(s).some(c => c.outer === 'storm band') },
  { id: 'dulled-face', text: 'Ash changed a crystal face', test: s => allCrystals(s).some(c => c.alteration === 'ash-dulled') },
  { id: 'buffered-ash', text: 'The pocket absorbed the ash', test: s => sawEvent(s, 'buffered') },
  { id: 'held-water', text: 'Water waited at a crack', test: s => sawEvent(s, 'held') || s.route.parcels.some(p => p.held) },
  { id: 'new-path', text: 'Water found another path', test: s => sawEvent(s, 'reroute') },
  { id: 'deep-heat', text: 'Hot water arrived from below', test: s => s.pockets.some(p => p.deepConnected) },
  { id: 'first-halo', text: 'A halo appeared in the rock', test: s => s.pockets.some(p => haloSum(p) > 0) },
  { id: 'quiet-garnet', text: 'Old garnet, with no halo today', test: s => s.beat >= 2000 && s.pockets.some(p => p.inheritedGarnet && haloSum(p) === 0) },
]);

export function matchPatterns(sim) {
  const out = [];
  for (let i = 0; i < PATTERNS.length; i++) if (PATTERNS[i].test(sim)) out.push(PATTERNS[i].id);
  return out;
}

// Where the Lens should look for a pattern, given the current world (or null).
export function patternTarget(sim, id) {
  if (id === 'deep-heat') { const p = sim.pockets.find(p => p.deepConnected); return p ? { kind: 'pocket', node: p.node } : null; }
  if (id === 'first-halo') { const p = sim.pockets.find(p => haloSum(p) > 0); return p ? { kind: 'pocket', node: p.node } : null; }
  if (id === 'quiet-garnet') { const p = sim.pockets.find(p => p.inheritedGarnet && haloSum(p) === 0); return p ? { kind: 'pocket', node: p.node } : null; }
  const pick = { 'core-rim': c => c.zones.length >= 2, 'outer-zone': c => c.outer === 'storm band', 'dulled-face': c => c.alteration === 'ash-dulled' }[id];
  if (pick) { const c = allCrystals(sim).find(pick); return c ? { kind: 'crystal', id: c.id } : null; }
  return null;
}
