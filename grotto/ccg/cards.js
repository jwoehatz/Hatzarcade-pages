// Full-only pool. All world effects go through the shared sim's action queue.
//
// Every card carries `effect`: one plain sentence a player can read, saying what the
// card will do to the cave. The raw `op`/`arg` pair is the sim's vocabulary and is
// never shown to the player — it is an implementation detail, not a rule.
const action = (id, title, cost, zone, op, arg, effect) => ({ id, title, cost, zone, op, arg, effect });

// Segment names as a player sees them. The sim's ids (upper/main/alt, veinMain/veinSide/
// veinSpur) are internal; these are the words on the card.
export const SEGMENT_LABEL = {
  upper: 'the upper crack',
  main: 'the main crack',
  alt: 'the alternate crack',
  veinMain: 'the home vein',
  veinSide: 'the side vein',
  veinSpur: 'the spur between chambers',
};

export const CARDS = [
  action('seedlings', 'Seedlings', 1, 'surface', 'addVegetation', undefined,
    'Plants take hold on the surface. More cover, more life in the soil.'),
  action('shower', 'Shower', 1, 'surface', 'rain', 8,
    'A short rain. The surface pool rises a little and starts to seep down.'),
  action('downpour', 'Downpour', 2, 'surface', 'rain', 16,
    'A long rain. The surface pool rises a lot — more water reaches the cave.'),
  action('storm', 'Storm', 2, 'surface', 'storm', undefined,
    'A heavy storm. Water floods the surface and strips some soil away.'),
  action('fire', 'Fire', 2, 'surface', 'fire', undefined,
    'Fire sweeps the surface. Plants and soil life die back; ash settles.'),
  { ...action('rain-garden', 'Rain Garden', 2, 'surface', 'addVegetation', undefined,
    'Plants take hold on the surface. More cover, more life in the soil.'), anchor: true },
  ...[['upper', 'Upper'], ['main', 'Main'], ['alt', 'Alternate']].flatMap(([segment, title]) => [
    action(`open-${segment}`, `Open ${title}`, 1, 'fracture', 'openSegment', segment,
      `Water can travel through ${SEGMENT_LABEL[segment]} again.`),
    action(`seal-${segment}`, `Seal ${title}`, 1, 'fracture', 'closeSegment', segment,
      `Water stops travelling through ${SEGMENT_LABEL[segment]}.`),
  ]),
  action('tremor', 'Tremor', 1, 'fracture', 'tremor', undefined,
    'The ground shakes. One crack flips open or shut, and the side vein cracks open.'),
  { ...action('crack-keeper', 'Crack Keeper', 2, 'fracture', 'openSegment', undefined,
    'Hold one crack open every round without spending a card on it.'), anchor: true, target: true },
  action('feed-home', 'Feed Home', 1, 'pocket', 'openSegment', 'veinMain',
    'Water reaches the home chamber. Its fluid rises.'),
  action('rest-home', 'Rest Home', 1, 'pocket', 'closeSegment', 'veinMain',
    'Water stops reaching the home chamber. It begins to settle.'),
  action('feed-side', 'Feed Side', 1, 'pocket', 'openSegment', 'veinSide',
    'Water reaches the side chamber. Its fluid rises.'),
  action('rest-side', 'Rest Side', 1, 'pocket', 'closeSegment', 'veinSide',
    'Water stops reaching the side chamber. It begins to settle.'),
  action('connect-chambers', 'Connect Chambers', 1, 'pocket', 'openSegment', 'veinSpur',
    'Open the spur so the two chambers share water and heat.'),
  { ...action('chamber-keeper', 'Chamber Keeper', 2, 'pocket', 'openSegment', 'veinSpur',
    'Hold the spur open every round without spending a card on it.'), anchor: true },
];
export const BY_ID = Object.fromEntries(CARDS.map(card => [card.id, Object.freeze(card)]));
export const STARTERS = ['seedlings', 'shower', 'tremor'];

// What a queued effect will change, in the player's words. Used by the queue list and
// the preview panel so both say the same thing. Returns a short phrase, never an op name.
export function effectSummary(op, arg) {
  if (op === 'rain') return `surface pool +${arg}`;
  if (op === 'storm') return 'surface pool up, soil stripped';
  if (op === 'fire') return 'plant cover down, ash up';
  if (op === 'addVegetation') return 'plant cover up';
  if (op === 'openSegment') return `${SEGMENT_LABEL[arg] || arg} opens`;
  if (op === 'closeSegment') return `${SEGMENT_LABEL[arg] || arg} closes`;
  if (op === 'tremor') return 'one crack flips, side vein opens';
  return 'the cave changes';
}
