// Riftkeepers: The Ledger — card data tables (R10d: one entry per variant).
//
// Pure data + pure lookups. No DOM, no clock, no imports.
// Power is a 3-pip time-indexed curve: [now, boundary, Jurassic]. null = the pip is dead ("—").
// Fate lines obey Ruling H: only Clevosaurus, Morganucodon, Lissodus and Hirmeriella carry a bare
// "Survives"; every other card carries a lineage qualifier or no fate line.

export const POP_MAX = 8;
export const PAR = 24;

// ---------------------------------------------------------------------------
// Terranes (4). Arrive in printed order, one per turn, turns 1-4. Never destroyed (Ruling I).
// ---------------------------------------------------------------------------
export const TERRANES = [
  { id: 'camp', name: 'CAMP Volcanic Province', type: 'terrane', potential: 2, capacity: 2, order: 0,
    sig: 'McCoy Brook Fm — life right after the first flows' },
  { id: 'hartford', name: 'Hartford Half-Graben', type: 'terrane', potential: 1, capacity: 3, order: 1,
    sig: 'Trace-rich, body-fossil-poor — the time of footprints' },
  { id: 'uk', name: 'UK Suture Seam', type: 'terrane', potential: 1, capacity: 3, order: 2,
    sig: 'Bristol fissures — the entire survivor tier' },
  { id: 'coastal', name: 'Coastal Plain', type: 'terrane', potential: 1, capacity: 3, order: 3,
    sig: 'Lissodus teeth and Hirmeriella stands' },
];

// ---------------------------------------------------------------------------
// Taxa (12 of the designed 20). POP is health, cap 8. Threshold = pips above it score.
// ---------------------------------------------------------------------------
export const TAXA = [
  { id: 'redondasaurus', name: 'Redondasaurus', clade: 'Phytosauria', type: 'taxon', cost: 4,
    power: [5, 2, null], growth: 0, threshold: 3, fate: 'Extinct at boundary' },
  { id: 'postosuchus', name: 'Postosuchus', clade: 'Rauisuchidae', type: 'taxon', cost: 4,
    power: [5, 1, null], growth: 0, threshold: 3, fate: 'Extinct at boundary' },
  { id: 'aetosaurus', name: 'Aetosaurus', clade: 'Aetosauria', type: 'taxon', cost: 3,
    power: [2, 1, null], growth: 0, threshold: 3, fate: 'Extinct at boundary' },
  { id: 'revueltosaurus', name: 'Revueltosaurus', clade: 'Suchia', type: 'taxon', cost: 2,
    power: [3, 1, null], growth: 0, threshold: 2, fate: 'Lineage survives' },
  { id: 'hypsognathus', name: 'Hypsognathus', clade: 'Procolophonidae', type: 'taxon', cost: 1,
    power: [1, null, null], growth: 0, threshold: 2, fate: 'Extinct at boundary' },
  { id: 'eudimorphodon', name: 'Eudimorphodon', clade: 'Pterosauria', type: 'taxon', cost: 2,
    power: [2, null, null], growth: 0, threshold: 2, fate: 'Lineage survives' },
  { id: 'clevosaurus', name: 'Clevosaurus', clade: 'Rhynchocephalia', type: 'taxon', cost: 2,
    power: [1, 2, 3], growth: 1, threshold: 2, fate: 'Survives' },
  { id: 'morganucodon', name: 'Morganucodon', clade: 'Mammaliaformes', type: 'taxon', cost: 2,
    power: [1, 2, 3], growth: 1, threshold: 2, fate: 'Survives' },
  { id: 'lissodus', name: 'Lissodus', clade: 'Hybodontiformes', type: 'taxon', cost: 1,
    power: [1, 1, 2], growth: 1, threshold: 2, fate: 'Survives' },
  { id: 'hirmeriella', name: 'Hirmeriella', clade: 'Cheirolepidiaceae', type: 'taxon', cost: 2,
    power: [1, 2, 3], growth: 1, threshold: 2, fate: 'Survives' },
  { id: 'coelophysis', name: 'Coelophysis', clade: 'Theropoda', type: 'taxon', cost: 2,
    power: [1, 2, 4], growth: 1, threshold: 2, fate: 'Lineage survives' },
  { id: 'dracoraptor', name: 'Dracoraptor', clade: 'Neotheropoda', type: 'taxon', cost: 3,
    power: [null, 1, 4], growth: 1, threshold: 2, fate: 'Lineage survives' },
];

// ---------------------------------------------------------------------------
// Traces (2 of 5). Attach to a terrane, feed +1 POP to a clade-matched taxon.
// Never targeted, never a Ledger entry, never a clade (Ruling D).
// ---------------------------------------------------------------------------
export const TRACES = [
  { id: 'eubrontes', name: 'Eubrontes', clade: 'Theropoda', type: 'trace', cost: 1,
    matches: ['Theropoda', 'Neotheropoda'], sig: 'Thousands of tracks; ~zero theropod body fossils' },
  { id: 'grallator', name: 'Grallator', clade: 'Theropoda', type: 'trace', cost: 1,
    matches: ['Theropoda', 'Neotheropoda'], sig: 'Slender tridactyl tracks of the Hartford basin' },
];

// ---------------------------------------------------------------------------
// Player subevents (10 of the designed 23). Corrected numbers per Ruling G.
// ---------------------------------------------------------------------------
export const PLAYER_SUBEVENTS = [
  { id: 'orbital-metronome', name: 'Orbital Metronome', type: 'subevent', kind: 'persistent', cost: 1,
    op: 'metronome', turns: 99, text: '+1 potential at each Upkeep while in play' },
  { id: 'marshi-precursor', name: 'Marshi Precursor', type: 'subevent', kind: 'sorcery', cost: 1,
    op: 'draw', text: 'Draw 1; forecast shows the next stage boundary' },
  { id: 'great-regression', name: 'The Great Regression', type: 'subevent', kind: 'enchantment', cost: 3,
    op: 'regression', turns: 2, text: 'All terranes -1 potential for 2 turns' },
  { id: 'sills', name: 'Sills Before the Flood', type: 'subevent', kind: 'enchantment', cost: 3,
    op: 'sills', turns: 3, text: 'Ticks 3 Upkeeps, then +2 potential once' },
  { id: 'volcanic-winter', name: 'Volcanic Winter, Pulse T1', type: 'subevent', kind: 'instant', cost: 5,
    op: 'winter', text: 'SO2 +40; every taxon -2 POP' },
  { id: 'mercury-veil', name: 'Mercury Veil', type: 'subevent', kind: 'persistent', cost: 6,
    op: 'mercury', turns: 2, text: 'Blocks recovery effects while active' },
  { id: 'fern-spike', name: 'Fern Spike', type: 'subevent', kind: 'sorcery', cost: 6,
    op: 'fern', recovery: true, text: 'Every taxon -3 POP, then survivors +1' },
  { id: 'tilmanni', name: 'Tilmanni Main Excursion', type: 'subevent', kind: 'sorcery', cost: 3,
    op: 'tilmanni', text: 'CO2 +20; habitat -10' },
  { id: 'acid-ocean', name: 'Acid Ocean', type: 'subevent', kind: 'persistent', cost: 6,
    op: 'acid', turns: 99, text: 'Habitat -5 per Upkeep' },
  { id: 'impact-rumor', name: 'Impact Rumor', type: 'subevent', kind: 'cantrip', cost: 1,
    op: 'rumor', text: 'Ir 285/141 ppt — framed as the debate (Ruling F)' },
];

// 28 player cards, one table.
export const PLAYER_CARDS = [...TERRANES, ...TAXA, ...TRACES, ...PLAYER_SUBEVENTS];

// ---------------------------------------------------------------------------
// Encounter deck (18): 7 Precursor, 6 Spike, 5 Aftermath. One entry per variant.
// Stress types: pop (taxon loses N POP), stun (terrane potential -1), gauge (a gauge moves by N).
// ---------------------------------------------------------------------------
export const ENCOUNTER_CARDS = [
  { id: 'e-metronome', name: 'Orbital Metronome', stage: 'precursor', type: 'gauge', gauge: 'co2', mag: 2 },
  { id: 'e-megamonsoon', name: 'Megamonsoon', stage: 'precursor', type: 'gauge', gauge: 'habitat', mag: 3 },
  { id: 'e-regression', name: 'The Great Regression', stage: 'precursor', type: 'stun', mag: 1 },
  { id: 'e-marshi', name: 'Marshi Precursor', stage: 'precursor', type: 'gauge', gauge: 'co2', mag: 3 },
  { id: 'e-swarm', name: 'The Radiating Swarm', stage: 'precursor', type: 'stun', mag: 1 },
  { id: 'e-sills', name: 'Sills Before the Flood', stage: 'precursor', type: 'gauge', gauge: 'so2', mag: 3 },
  { id: 'e-messejana', name: 'Messejana-Plasencia Dike', stage: 'precursor', type: 'pop', mag: 2 },
  { id: 'e-fivepulse', name: 'Five Pulse Cataclysm', stage: 'spike', type: 'pop', mag: 5 },
  { id: 'e-vw-t1-a', name: 'Volcanic Winter Pulse T1', stage: 'spike', type: 'gauge', gauge: 'so2', mag: 5 },
  { id: 'e-vw-t1-b', name: 'Volcanic Winter Pulse T1', stage: 'spike', type: 'pop', mag: 3 },
  { id: 'e-spelae', name: 'Spelae Carbon Bomb', stage: 'spike', type: 'gauge', gauge: 'co2', mag: 5 },
  { id: 'e-mercury', name: 'Mercury Veil', stage: 'spike', type: 'gauge', gauge: 'hg', mag: 5 },
  { id: 'e-fern', name: 'Fern Spike', stage: 'spike', type: 'pop', mag: 4 },
  { id: 'e-tilmanni', name: 'Tilmanni Main Excursion', stage: 'aftermath', type: 'gauge', gauge: 'co2', mag: 4 },
  { id: 'e-acid', name: 'Acid Ocean', stage: 'aftermath', type: 'gauge', gauge: 'habitat', mag: 5 },
  { id: 'e-poisoned', name: 'Poisoned Light', stage: 'aftermath', type: 'gauge', gauge: 'habitat', mag: 4 },
  { id: 'e-fire', name: 'Fire Season', stage: 'aftermath', type: 'pop', mag: 4 },
  { id: 'e-greenhouse', name: 'Greenhouse Doubling', stage: 'aftermath', type: 'gauge', gauge: 'co2', mag: 4 },
];

// ---------------------------------------------------------------------------
// Clade bands (colour per clade, used by the board and the ledger strip).
// ---------------------------------------------------------------------------
export const CLADES = {
  Phytosauria: '#8a4a3a', Rauisuchidae: '#9a5a2a', Aetosauria: '#7a7a3a',
  Suchia: '#5a7a4a', Procolophonidae: '#4a6a7a', Rhynchocephalia: '#2a7a7a',
  Mammaliaformes: '#6a4a8a', Hybodontiformes: '#3a5a9a', Cheirolepidiaceae: '#2a8a4a',
  Theropoda: '#9a3a4a', Neotheropoda: '#b04a5a', Pterosauria: '#7a3a9a',
};

export const BY_ID = Object.fromEntries(
  [...PLAYER_CARDS, ...ENCOUNTER_CARDS].map(c => [c.id, Object.freeze(c)]),
);

// Live power pip for a taxon at a given pip index (0 now, 1 boundary, 2 Jurassic).
// A dead pip ("—") yields 0, never negative.
export function livePip(card, pip) {
  const v = card.power[pip];
  return v === null || v === undefined ? 0 : v;
}
