import { createCampaign, draft, play, compost, mulligan, endRound, forecast, preview, betweenSeasons, swap } from '../ccg/season.js';
import { saveCampaign, loadCampaign } from '../ccg/save.js';
import { BY_ID, effectSummary, SEGMENT_LABEL } from '../ccg/cards.js';
import { commissionStatus, COMMISSION_BY_ID } from '../ccg/campaign.js';
import { PATTERNS } from '../cards.js';
import { buildScene, drawCutaway, sceneChanges } from '../render.js';
import { loadWorld } from '../sim.js';
const $ = id => document.getElementById(id), key = 'grotto-full-campaign-v1';
let g;
try { const stored = localStorage.getItem(key); g = stored ? loadCampaign(stored) : createCampaign('seasons-below'); }
catch { g = createCampaign('seasons-below'); $('error').textContent = 'The saved campaign could not be read. A fresh notebook is open; the old save is not overwritten until you act.'; }
function button(parent, text, fn, disabled = false) {
  const b = document.createElement('button'); b.textContent = text; b.disabled = disabled;
  b.onclick = () => { fn(); try { localStorage.setItem(key, saveCampaign(g)); } catch { $('error').textContent = 'Storage unavailable: this campaign will not survive a reload.'; } render(); };
  parent.append(b); return b;
}
function cardNode(cardId) {
  const c = BY_ID[cardId], node = document.createElement('article'); node.className = 'card';
  const title = document.createElement('h3'); title.textContent = c.title;
  const p = document.createElement('p'); p.textContent = `${c.cost} energy · ${c.zone}${c.anchor ? ' · anchor, repeats every round' : ''}. ${c.effect}`;
  node.append(title, p); $('hand').append(node); return node;
}
// Turn a sceneChanges() key into words a player reads.
function prettyChange(key) {
  const [where, what] = key.split(':');
  const names = { pool: 'the surface pool', plant: 'plant cover', ash: 'ash', rock: 'exposed rock', organic: 'soil life' };
  if (where === 'surface') return names[what] || what;
  if (where === 'segment') return SEGMENT_LABEL[what] || `the ${what} crack`;
  if (where === 'intrusion') return 'the deep heat';
  if (where.startsWith('pocket')) return `chamber ${where.slice(6)} ${what}`;
  return key;
}

function render() {
  // Drafted = collection minus the three starters. The old line used collection.length - 2,
  // which read "Draft 1 of 9" before a single card had been picked.
  const drafted = g.collection.length - 3;
  $('status').textContent = `Season ${g.season} · ${g.phase === 'DRAFT' ? `Draft ${drafted} of 9` : `Round ${g.round} of 8 · ${g.energy} energy`} · World beat ${g.world.beat}`;
  $('controls').replaceChildren(); $('hand').replaceChildren(); $('forecast').textContent = '';
  if (g.phase === 'DRAFT') g.offer.forEach((id, i) => button(cardNode(id), 'Add to deck', () => draft(g, i)));
  if (g.phase === 'CHOOSE') {
    button($('controls'), 'End round → 60 beats', () => endRound(g));
    button($('controls'), 'Free redraw', () => mulligan(g), g.mulliganUsed);
    const prediction = forecast(g);
    $('forecast').textContent = `If you leave things as they are… ${prediction.event?.note ?? 'No arrival expected this round.'}`;
    for (const item of g.hand) {
      const c = BY_ID[item.cardId], node = cardNode(item.cardId);
      let target;
      if (c.target || c.id === 'tremor') {
        target = document.createElement('select'); target.setAttribute('aria-label', `${c.title} target`);
        for (const id of ['upper', 'main', 'alt']) { const o = document.createElement('option'); o.value = id; o.textContent = id; target.append(o); } node.append(target);
      }
      button(node, 'Play', () => play(g, item.id, target?.value), g.energy < c.cost);
      button(node, 'Compost (+1)', () => compost(g, item.id));
    }
  }
  if (g.phase === 'FIELD_LOG') {
    $('forecast').textContent = 'A season recorded in stone. Look back through the field log; the world will wait.';
    button($('controls'), 'Next season: choose a swap', () => betweenSeasons(g));
  }
  if (g.phase === 'BETWEEN_SEASONS') {
    $('forecast').textContent = 'Pick a new card and choose which old card it replaces. Your grotto carries over unchanged.';
    g.offer.forEach((id, i) => {
      const node = cardNode(id), select = document.createElement('select'); select.setAttribute('aria-label', `Replace a card with ${BY_ID[id].title}`);
      for (const item of g.collection) { const o = document.createElement('option'); o.value = item.id; o.textContent = BY_ID[item.cardId].title; select.append(o); }
      node.append(select); button(node, 'Swap & begin', () => swap(g, i, Number(select.value)));
    });
  }
  $('commissions').replaceChildren();
  const live = g.phase === 'CHOOSE' || g.phase === 'RESOLVE' || g.phase === 'FIELD_LOG';
  for (const c of (live ? commissionStatus(g) : g.commissions.map(id => ({ id, text: COMMISSION_BY_ID[id].text, met: false })))) {
    const li = document.createElement('li'); li.textContent = `${c.met ? '✓' : '○'} ${c.text}${c.met ? ' — seen this season' : ''}`; $('commissions').append(li);
  }
  const stampIds = Object.keys(g.stamps);
  $('stamps').textContent = stampIds.length ? `Field guide stamps: ${stampIds.map(id => PATTERNS.find(p => p.id === id)?.text ?? id).join(' · ')}` : 'Commissions are invitations. Missing one never ends a season.';
  // Share stamps with the Lite field guide.
  try { const k = 'grotto-guide', had = new Set(JSON.parse(localStorage.getItem(k) || '[]')); for (const id of stampIds) had.add(id); localStorage.setItem(k, JSON.stringify([...had])); } catch {}
  $('queue').replaceChildren();
  if (!g.queue.length) { const li = document.createElement('li'); li.className = 'muted'; li.textContent = 'Nothing queued. End round lets the cave run on its own.'; $('queue').append(li); }
  for (const e of g.queue) {
    const li = document.createElement('li'), c = BY_ID[e.cardId];
    li.textContent = `${c ? c.title : e.op} — ${effectSummary(e.op, e.arg)} · happens at End round`;
    $('queue').append(li);
  }
  $('anchors').textContent = Object.entries(g.anchors).map(([zone, c]) => `${zone}: ${c ? BY_ID[c.cardId].title : 'empty'}`).join(' · ');
  $('piles').textContent = `Deck ${g.collection.length} · Draw ${g.drawPile.length} · Discard ${g.discard.length} · Composted ${g.compost.length}`;
  $('history').replaceChildren();
  for (const e of g.world.history.slice(-25).reverse()) { const p = document.createElement('p'); p.textContent = `${e.beat} · ${e.note}`; $('history').append(p); }

  // Preview: the cutaway shows the cave one beat AFTER the queued effects land, so
  // playing a card moves the picture immediately instead of sixty beats later. With an
  // empty queue this is just the current world, so the panel stays quiet.
  const now = buildScene(g.world);
  const pv = preview(g);
  const panel = $('preview');
  panel.replaceChildren();
  if (pv && pv.changes.length) {
    const after = buildScene(loadWorld(pv.world));
    const moved = sceneChanges(now, after);
    const h = document.createElement('h2'); h.textContent = 'If you end the round now';
    const ul = document.createElement('ul');
    for (const line of pv.changes) { const li = document.createElement('li'); li.textContent = line; ul.append(li); }
    const where = document.createElement('p'); where.className = 'muted';
    where.textContent = moved.length
      ? `The picture above shows this: ${moved.map(prettyChange).join(', ')}.`
      : 'The picture above shows the cave after these land.';
    panel.append(h, ul, where);
    drawCutaway($('cutaway').getContext('2d'), after, 560, 605, 0);
  } else {
    const p = document.createElement('p'); p.className = 'muted';
    p.textContent = 'Nothing queued yet. Play a card and the cave above will show what it does.';
    panel.append(p);
    drawCutaway($('cutaway').getContext('2d'), now, 560, 605, 0);
  }
}
$('new').onclick = () => { if (confirm('Replace this campaign with a new notebook?')) { g = createCampaign(`seasons-${Date.now()}`); localStorage.setItem(key, saveCampaign(g)); render(); } };
render();
