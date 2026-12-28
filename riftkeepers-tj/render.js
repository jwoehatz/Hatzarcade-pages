// Riftkeepers: The Ledger — board render (Slice 1).
//
// buildScene(g, out) is PURE: it writes descriptors into a caller-owned object and never
// mutates g (S11). draw(ctx, scene) reads descriptors only. R10c: no filter, no closures,
// no new Array inside the draw loop; module-scope scratch buffers.
// Canvas 2D for the board; the HUD is DOM/CSS in index.html.

import { BY_ID, CLADES, POP_MAX, PAR, livePip } from './cards.js';
import { ledger, potentialSupply, forecast, pipIndex, stageOf } from './sim.js';

export const VIEW_W = 960;
export const VIEW_H = 560;
export const CARD_W = 104;
export const CARD_H = 132;
export const BOARD_X = 16;
export const TERRANE_Y = 48;
export const TAXA_Y = 120;
export const LEDGER_Y = 412;

export const PIP_COLORS = ['#c8b06a', '#c07a4a', '#6aa0c8'];
export const STAGE_FILL = { precursor: '#2a3a44', spike: '#4a2a2a', aftermath: '#2a4436' };

// A scene is a fixed-shape object so a redraw allocates nothing.
export function makeScene() {
  return {
    turn: 0, stage: 'precursor', pip: 0, phase: 'RIFT',
    potential: 0, supply: 0, tap: 0, tapCap: 6,
    gauges: { co2: 0, so2: 0, hg: 0, habitat: 0 },
    forecast: '', intent: null, revealed: null,
    terraneCount: 0, terranes: [],
    taxonCount: 0, taxa: [],
    traceCount: 0, traces: [],
    ledger: { pop: 0, diversity: 0, score: 0, par: PAR },
    ending: null, ended: false,
  };
}

// Reusable per-card descriptor slots (module scope, R10c).
const TERRANE_SLOTS = [];
const TAXON_SLOTS = [];
for (let i = 0; i < 4; i++) TERRANE_SLOTS.push({ id: '', name: '', potential: 0, capacity: 0, stunned: false, x: 0, y: 0 });
for (let i = 0; i < 12; i++) TAXON_SLOTS.push({ id: '', name: '', clade: '', color: '#000', pop: 0, threshold: 0, power: 0, pip: 0, fossil: false, established: false, x: 0, y: 0 });

export function buildScene(g, out) {
  const s = out || makeScene();
  s.turn = g.turn; s.stage = g.stage; s.pip = pipIndex(g.turn); s.phase = g.phase;
  s.potential = g.potential; s.supply = potentialSupply(g); s.tap = g.tap; s.tapCap = 6;
  s.gauges.co2 = g.gauges.co2; s.gauges.so2 = g.gauges.so2;
  s.gauges.hg = g.gauges.hg; s.gauges.habitat = g.gauges.habitat;
  s.forecast = forecast(g).text;
  s.intent = g.intent; s.revealed = g.revealed;
  s.ended = g.ended; s.ending = g.ending;

  // Terranes
  s.terraneCount = g.terranes.length;
  for (let i = 0; i < g.terranes.length && i < TERRANE_SLOTS.length; i++) {
    const t = g.terranes[i], card = BY_ID[t.cardId], slot = TERRANE_SLOTS[i];
    slot.id = t.id; slot.name = card.name; slot.potential = card.potential;
    slot.capacity = card.capacity; slot.stunned = t.stunned;
    slot.x = BOARD_X + i * (CARD_W + 8); slot.y = TERRANE_Y;
    s.terranes[i] = slot;
  }

  // Taxa
  s.taxonCount = g.taxa.length;
  for (let i = 0; i < g.taxa.length && i < TAXON_SLOTS.length; i++) {
    const t = g.taxa[i], card = BY_ID[t.cardId], slot = TAXON_SLOTS[i];
    slot.id = t.id; slot.name = card.name; slot.clade = card.clade;
    slot.color = CLADES[card.clade] || '#666';
    slot.pop = t.pop; slot.threshold = card.threshold;
    slot.power = livePip(card, s.pip); slot.pip = s.pip;
    slot.fossil = t.fossil || t.pop === 0; slot.established = t.established;
    slot.x = BOARD_X + (i % 6) * (CARD_W + 8);
    slot.y = TAXA_Y + Math.floor(i / 6) * (CARD_H + 8);
    s.taxa[i] = slot;
  }

  // Traces
  s.traceCount = g.traces.length;
  for (let i = 0; i < g.traces.length && i < 8; i++) {
    const tr = g.traces[i], card = BY_ID[tr.cardId];
    s.traces[i] = { name: card.name, fed: tr.fed };
  }

  // The hand is rendered as DOM (#hand) for sharper text; the canvas does not draw it.

  const l = ledger(g);
  s.ledger.pop = l.pop; s.ledger.diversity = l.diversity; s.ledger.score = l.score; s.ledger.par = PAR;
  return s;
}

// ---------------------------------------------------------------------------
// draw(ctx, scene) — Canvas 2D. Reads descriptors only.
// ---------------------------------------------------------------------------
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function draw(ctx, s) {
  ctx.fillStyle = '#12181c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Stage band
  ctx.fillStyle = STAGE_FILL[s.stage] || '#222';
  ctx.fillRect(0, 0, VIEW_W, 40);
  ctx.fillStyle = '#e8e2d0';
  ctx.font = 'bold 15px ui-monospace, monospace';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('TURN ' + s.turn + '/18  ·  ' + s.stage.toUpperCase() + '  ·  ' + s.forecast, 16, 20);

  // Terranes
  for (let i = 0; i < s.terraneCount; i++) {
    const t = s.terranes[i];
    ctx.fillStyle = t.stunned ? '#3a3230' : '#2a3a30';
    roundRect(ctx, t.x, t.y, CARD_W, 60, 6); ctx.fill();
    ctx.strokeStyle = t.stunned ? '#8a5a3a' : '#4a7a5a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#d8e0d0'; ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.fillText(t.name.slice(0, 16), t.x + 6, t.y + 14);
    ctx.fillStyle = '#9ab0a0'; ctx.font = '10px ui-monospace, monospace';
    ctx.fillText('pot ' + t.potential + (t.stunned ? ' STUN' : ''), t.x + 6, t.y + 34);
    ctx.fillText('cap ' + t.capacity, t.x + 6, t.y + 48);
  }

  // Taxa
  for (let i = 0; i < s.taxonCount; i++) {
    const t = s.taxa[i];
    ctx.globalAlpha = t.fossil ? 0.42 : 1;
    ctx.fillStyle = '#1c2428';
    roundRect(ctx, t.x, t.y, CARD_W, CARD_H, 6); ctx.fill();
    // Clade band
    ctx.fillStyle = t.color;
    ctx.fillRect(t.x, t.y, CARD_W, 6);
    ctx.strokeStyle = t.established ? '#c8b06a' : '#3a4a50'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e0e6e0'; ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.fillText(t.name.slice(0, 15), t.x + 6, t.y + 20);
    ctx.fillStyle = '#8a9aa0'; ctx.font = '9px ui-monospace, monospace';
    ctx.fillText(t.clade.slice(0, 16), t.x + 6, t.y + 34);
    // POP pips
    for (let p = 0; p < POP_MAX; p++) {
      ctx.fillStyle = p < t.pop ? '#7ac87a' : '#2a3438';
      ctx.fillRect(t.x + 6 + p * 11, t.y + 44, 8, 8);
    }
    // Threshold marker
    ctx.fillStyle = '#c8b06a';
    ctx.fillRect(t.x + 6 + t.threshold * 11 - 2, t.y + 42, 2, 12);
    // Power pip
    ctx.fillStyle = PIP_COLORS[t.pip] || '#888';
    ctx.beginPath(); ctx.arc(t.x + CARD_W - 18, t.y + 100, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#12181c'; ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(t.power), t.x + CARD_W - 18, t.y + 100);
    ctx.textAlign = 'left';
    if (t.fossil) {
      ctx.fillStyle = '#c87a5a'; ctx.font = 'bold 9px ui-monospace, monospace';
      ctx.fillText('FOSSIL', t.x + 6, t.y + 120);
    }
    ctx.globalAlpha = 1;
  }

  // The hand is rendered as DOM (#hand) for sharper text; the canvas does not draw it.

  // Ledger strip
  ctx.fillStyle = '#0c1014';
  ctx.fillRect(0, LEDGER_Y, VIEW_W, VIEW_H - LEDGER_Y);
  ctx.fillStyle = '#c8b06a'; ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.fillText('FOSSIL LEDGER', 16, LEDGER_Y + 18);
  ctx.fillStyle = '#e0e6e0'; ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.fillText(String(s.ledger.score), 16, LEDGER_Y + 48);
  ctx.fillStyle = '#8a9aa0'; ctx.font = '10px ui-monospace, monospace';
  ctx.fillText('par ' + s.ledger.par + '  ·  pop ' + s.ledger.pop + '  ·  clades ' + s.ledger.diversity, 16, LEDGER_Y + 68);
  // Par line
  const parX = 16 + Math.min(s.ledger.score, 60) * 0;
  ctx.fillStyle = '#c8b06a';
  ctx.fillRect(200, LEDGER_Y + 40, 2, 24);
  ctx.fillStyle = '#8a9aa0'; ctx.font = '9px ui-monospace, monospace';
  ctx.fillText('par', 196, LEDGER_Y + 76);
  // Score bar
  const barW = Math.min(1, s.ledger.score / 60) * 400;
  ctx.fillStyle = s.ledger.score >= s.ledger.par ? '#7ac87a' : '#c87a5a';
  ctx.fillRect(200, LEDGER_Y + 44, barW, 16);
  ctx.strokeStyle = '#3a4a50'; ctx.lineWidth = 1;
  ctx.strokeRect(200, LEDGER_Y + 44, 400, 16);
  // Par tick on the bar
  ctx.fillStyle = '#c8b06a';
  ctx.fillRect(200 + (s.ledger.par / 60) * 400, LEDGER_Y + 40, 2, 24);

  // Gauges
  const gx = 640;
  ctx.fillStyle = '#8a9aa0'; ctx.font = '10px ui-monospace, monospace';
  ctx.fillText('CO2 ' + s.gauges.co2, gx, LEDGER_Y + 18);
  ctx.fillText('SO2 ' + s.gauges.so2, gx, LEDGER_Y + 34);
  ctx.fillText('Hg ' + s.gauges.hg, gx, LEDGER_Y + 50);
  ctx.fillText('HAB ' + s.gauges.habitat, gx, LEDGER_Y + 66);

  // Intent strip
  if (s.intent) {
    const card = BY_ID[s.intent.cardId];
    ctx.fillStyle = '#3a2020';
    ctx.fillRect(VIEW_W - 300, 48, 284, 40);
    ctx.strokeStyle = '#8a4a3a'; ctx.lineWidth = 1; ctx.strokeRect(VIEW_W - 300, 48, 284, 40);
    ctx.fillStyle = '#e8c0a0'; ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.fillText('INTENT: ' + (card ? card.name.slice(0, 22) : '?'), VIEW_W - 292, 64);
    ctx.fillStyle = '#c8a090'; ctx.font = '10px ui-monospace, monospace';
    ctx.fillText((card ? card.type : '') + ' ' + s.intent.mag + (s.intent.target ? ' → ' + s.intent.target : ''), VIEW_W - 292, 80);
  }

  // Ending banner
  if (s.ended) {
    ctx.fillStyle = 'rgba(8,12,16,0.86)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#e8e2d0'; ctx.font = 'bold 30px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('JURASSIC', VIEW_W / 2, VIEW_H / 2 - 40);
    ctx.fillStyle = '#c8b06a'; ctx.font = 'bold 20px ui-monospace, monospace';
    ctx.fillText('Ledger ' + s.ledger.score + ' vs par ' + s.ledger.par, VIEW_W / 2, VIEW_H / 2);
    ctx.fillStyle = '#9ab0a0'; ctx.font = '16px ui-monospace, monospace';
    ctx.fillText(s.ending === 'beat' ? 'You beat par' : s.ending === 'match' ? 'You matched par' : 'You undershot par', VIEW_W / 2, VIEW_H / 2 + 34);
    ctx.textAlign = 'left';
  }
}
