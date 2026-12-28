// Full-only pool. All world effects go through the shared sim's action queue.
const action = (id, title, cost, zone, op, arg) => ({ id, title, cost, zone, op, arg });
export const CARDS = [
  action('seedlings', 'Seedlings', 1, 'surface', 'addVegetation'),
  action('shower', 'Shower', 1, 'surface', 'rain', 8),
  action('downpour', 'Downpour', 2, 'surface', 'rain', 16),
  action('storm', 'Storm', 2, 'surface', 'storm'),
  action('fire', 'Fire', 2, 'surface', 'fire'),
  { ...action('rain-garden', 'Rain Garden', 2, 'surface', 'addVegetation'), anchor: true },
  ...[['upper', 'Upper'], ['main', 'Main'], ['alt', 'Alternate']].flatMap(([segment, title]) => [
    action(`open-${segment}`, `Open ${title}`, 1, 'fracture', 'openSegment', segment),
    action(`seal-${segment}`, `Seal ${title}`, 1, 'fracture', 'closeSegment', segment),
  ]),
  action('tremor', 'Tremor', 1, 'fracture', 'tremor'),
  { ...action('crack-keeper', 'Crack Keeper', 2, 'fracture', 'openSegment'), anchor: true, target: true },
  action('feed-home', 'Feed Home', 1, 'pocket', 'openSegment', 'veinMain'),
  action('rest-home', 'Rest Home', 1, 'pocket', 'closeSegment', 'veinMain'),
  action('feed-side', 'Feed Side', 1, 'pocket', 'openSegment', 'veinSide'),
  action('rest-side', 'Rest Side', 1, 'pocket', 'closeSegment', 'veinSide'),
  action('connect-chambers', 'Connect Chambers', 1, 'pocket', 'openSegment', 'veinSpur'),
  { ...action('chamber-keeper', 'Chamber Keeper', 2, 'pocket', 'openSegment', 'veinSpur'), anchor: true },
];
export const BY_ID = Object.fromEntries(CARDS.map(card => [card.id, Object.freeze(card)]));
export const STARTERS = ['seedlings', 'shower', 'tremor'];
