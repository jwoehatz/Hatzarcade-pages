// Riftkeepers — Slice 2 greybox render (A plate + D ledger descriptors).
//
// buildScene(sim, out) is pure: descriptors only, no DOM, no sim writes.
// draw(ctx, scene) reads descriptors; zero per-frame allocations.
import { forecast, tide } from './sim.js';

export const VIEW_W = 640;
export const VIEW_H = 360;
export const FAULT_X = 470;
export const SECTION_MAX = 24;
export const LEDGER_MAX = 24;
export const BAND_H = 10;
export const HANDLE_R = 12;

export const STATE_FILL = {
  deep: '#3a7080',
  fluctuating: '#6a8a6e',
  playa: '#d9b48a',
  erg: '#e8d38a',
  lava: '#c45c2a',
};

// Slice 5 lithology: state -> rock type (Van Houten divisions, Talcott basalt).
export const LITHO = {
  deep: { name: 'black shale', fill: '#2f3a40', pattern: 'laminae' },
  fluctuating: { name: 'grey mudstone', fill: '#5f6e66', pattern: 'dash' },
  playa: { name: 'red mudstone', fill: '#a2563c', pattern: 'dot' },
  erg: { name: 'sandstone', fill: '#d8bf7a', pattern: 'crossbed' },
  lava: { name: 'basalt', fill: '#3b2f33', pattern: 'column' },
};
const LITHO_IDS = ['deep', 'fluctuating', 'playa', 'erg', 'lava'];
export const AGE_BUCKETS = 6;

function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const k = Math.floor(h / 60) % 6;
  const rgb = k === 0 ? [c, x, 0] : k === 1 ? [x, c, 0] : k === 2 ? [0, c, x] : k === 3 ? [0, x, c] : k === 4 ? [x, 0, c] : [c, 0, x];
  let out = '#';
  for (const v of rgb) out += Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return out;
}
// Built once at load: same hue/saturation, lightness ×(1−4%) per bucket (relative, so dark rocks keep hue), clamped at −20%.
export const LITHO_RAMP = {};
for (const id of LITHO_IDS) {
  const [h, sat, l] = hexToHsl(LITHO[id].fill);
  const row = [];
  for (let k = 0; k < AGE_BUCKETS; k++) row.push(k === 0 ? LITHO[id].fill : hslToHex(h, sat, l * (1 - Math.min(0.2, 0.04 * k))));
  LITHO_RAMP[id] = row;
}
const ASH_FILL = { winter: '#f6f3ea', vent: '#ff7a45', cap: '#6fd8ff', weather: '#b6ff3c' };
const ASH_COLORS = ['#f6f3ea', '#ff7a45', '#6fd8ff', '#b6ff3c'];

const LAKE_FILL = {
  deep: '#4f9fb2',
  fluctuating: '#6fb3c2',
  playa: '#a89068',
  erg: '#c9b48a',
  lava: '#e2552a',
};

const WAVE_AMP = {
  deep: 3,
  fluctuating: 2,
  playa: 0,
  erg: 3.5,
  lava: 2.5,
};

const SLOT = {
  fish: { zone: 'lake', x: 190, oy: 18 },
  temnospondyl: { zone: 'lake', x: 250, oy: 28 },
  crurotarsan: { zone: 'hang', x: 86, y: 128 },
  dinosaur: { zone: 'foot', x: 526, y: 58 },
  fern: { zone: 'hang', x: 114, y: 126 },
  conifer: { zone: 'foot', x: 552, y: 56 },
};

const SLIP_Y = [160, 130, 100, 70];
const LIVE_BANDS = 4;
const TAU = 6.283185307179586;

export function makeScene() {
  const bands = new Array(SECTION_MAX);
  const rows = new Array(LEDGER_MAX);
  const taxa = new Array(6);
  const pips = new Array(10);
  for (let i = 0; i < SECTION_MAX; i++) {
    bands[i] = { cycle: 0, state: '', fill: '', y: 0, h: BAND_H, barren: false, rock: '', litho: '', pattern: '', age: 0, ash: 0, ashFill: '' };
  }
  for (let i = 0; i < LEDGER_MAX; i++) {
    rows[i] = { cycle: 0, state: '', fill: '', rock: '', barren: false, litho: '' };
  }
  for (let i = 0; i < 6; i++) {
    taxa[i] = { id: '', pop: 0, scale: 0, zone: '', x: 0, y: 0 };
  }
  for (let i = 0; i < 10; i++) {
    pips[i] = { x: 0, y: 0 };
  }
  return {
    cycle: 0,
    act: 1,
    dike: { active: false, phase: '', tipY: 340, label: '' },
    tap: { value: 3, max: 6, dim: false },
    forecast: { depth: 0, state: '', y: 0, show: true },
    lake: { state: 'fluctuating', depth: 0, fill: '', y: 0, h: 0, waveAmp: 2, label: '' },
    fault: {
      x: FAULT_X,
      cap: 3,
      handle: {
        y: SLIP_Y[0],
        slip: 0,
        hitRect: { x: FAULT_X - 8, y: SLIP_Y[0] - 8, w: 16, h: 16 },
        ticks: [0, 1, 2, 3],
      },
    },
    bandCount: 0,
    bands,
    ledger: { count: 0, older: 0, rows },
    taxonCount: 0,
    taxa,
    settlements: { n: 0, dim: false, stressed: false, pipCount: 0, pips },
    corridors: { open: true },
    labels: { head: '', fault: 'border fault' },
    gauges: { co2: 20, so2: 0, hg: 0, habitat: 100, haze: 0, veil: 0, sheen: 0, breaks: 0 },
    tide: { k: new Array(8).fill(0), min: 0, max: 0, show: true },
  };
}

const SCENE = makeScene();

let cacheCanvas = null;
let cacheCtx = null;
let cacheCount = -1;
let cacheOldest = -1;
let cacheHead = -1;
let cacheBarren = -1;
let cacheFaultX = -1;
let cacheAsh = -1;
export const cacheStats = { rebuilds: 0 };

function lakeTop(depth) {
  return 136 - (depth * 28) / 100;
}

export function buildScene(sim, out = SCENE) {
  const state = sim.lake.state;
  const depth = sim.depth;
  const slip = sim.slip;
  const hy = SLIP_Y[slip] !== undefined ? SLIP_Y[slip] : SLIP_Y[0];

  out.cycle = sim.cycle;
  out.act = sim.act;
  const event = sim.event;
  out.dike.active = event !== null && event.phase !== 'done';
  out.dike.phase = event ? event.phase : '';
  // Nine logical dike cells span the fault-to-lake distance.
  out.dike.tipY = event ? 340 - (340 - event.tipY) * 24 : 340;
  out.dike.label = event && event.phase === 'eruption' && event.choice !== 'deflect' ? 'Talcott' : '';
  out.tap.value = sim.tap;
  out.tap.dim = sim.tap === 0;
  forecast(sim, out.forecast);
  out.forecast.y = lakeTop(out.forecast.depth);
  // Step advances a beat, not a cycle, during slow-time: hide the cycle forecast until the eruption resolves.
  out.forecast.show = !(event && (event.phase === 'slow' || event.phase === 'eruption'));
  const g = sim.gauges, og = out.gauges;
  og.co2 = g.co2; og.so2 = g.so2; og.hg = g.hg; og.habitat = g.habitat;
  og.haze = (g.co2 / 100) * 0.35;
  og.veil = (g.so2 / 100) * 0.4;
  og.sheen = (g.hg / 100) * 0.5;
  og.breaks = Math.round((100 - g.habitat) / 20);
  const tk = tide(sim, out.tide.k);
  let mn = tk[0], mx = tk[0];
  for (let i = 1; i < 8; i++) { if (tk[i] < mn) mn = tk[i]; if (tk[i] > mx) mx = tk[i]; }
  out.tide.min = mn; out.tide.max = mx;
  out.tide.show = out.forecast.show;
  out.lake.state = state;
  out.lake.depth = depth;
  out.lake.fill = LAKE_FILL[state] || LAKE_FILL.erg;
  out.lake.y = lakeTop(depth);
  out.lake.h = state === 'erg' ? 4 : 8 + (depth * 18) / 100;
  out.lake.waveAmp = WAVE_AMP[state] !== undefined ? WAVE_AMP[state] : 0;
  out.lake.label = state === 'lava' ? 'lava' : state;

  out.fault.x = FAULT_X;
  // Slice 7a: a failed arm caps the lever at 1 for the rest of the act.
  out.fault.cap = sim.arm === 'failed' ? 1 : 3;
  out.fault.handle.slip = slip;
  out.fault.handle.y = hy;
  out.fault.handle.hitRect.x = FAULT_X - 8;
  out.fault.handle.hitRect.y = hy - 8;
  out.fault.handle.hitRect.w = 16;
  out.fault.handle.hitRect.h = 16;

  out.corridors.open = sim.corridors === 1;
  out.settlements.n = sim.settlements;
  out.settlements.dim = slip >= 2;
  out.settlements.stressed = slip >= 2;
  out.labels.head = 'HARTFORD · ACT ' + sim.act + ' · CYCLE ' + sim.cycle + ' · ' + state.toUpperCase() +
    (sim.arm === 'failed' ? ' · FAILED ARM' : '');

  const taxa = sim.taxa;
  let anyAlive = false;
  for (let i = 0; i < taxa.length; i++) {
    if (taxa[i].pop > 0) { anyAlive = true; break; }
  }
  const barren = !anyAlive;

  const strata = sim.strata;
  const n = strata.length;
  const bandN = n < SECTION_MAX ? n : SECTION_MAX;
  out.bandCount = bandN;
  const bands = out.bands;
  let y = 150;
  for (let i = 0; i < bandN; i++) {
    const src = strata[n - 1 - i];
    const b = bands[i];
    b.cycle = src.cycle;
    b.state = src.state;
    const lid = LITHO[src.state] ? src.state : 'erg';
    const age = strata[n - 1].cycle - src.cycle;
    b.age = age > 0 ? age : 0;
    const bucket = Math.min(AGE_BUCKETS - 1, b.age >> 2);
    b.fill = STATE_FILL[src.state] || STATE_FILL.erg;
    b.rock = LITHO_RAMP[lid][bucket];
    b.litho = LITHO[lid].name;
    b.pattern = LITHO[lid].pattern;
    if (src.winter) { b.ash = 1; b.ashFill = ASH_FILL.winter; }
    else if (src.pulse) {
      const p = sim.pulses && sim.pulses[src.pulse - 1];
      b.ash = 2; b.ashFill = ASH_FILL[p && p.choice ? p.choice : 'vent'];
    } else { b.ash = 0; b.ashFill = ''; }
    b.y = y;
    b.h = BAND_H;
    b.barren = barren;
    y += BAND_H;
  }

  const ledN = n < LEDGER_MAX ? n : LEDGER_MAX;
  out.ledger.count = ledN;
  out.ledger.older = n - ledN;
  const rows = out.ledger.rows;
  for (let i = 0; i < ledN; i++) {
    const src = strata[n - 1 - i];
    const r = rows[i];
    r.cycle = src.cycle;
    r.state = src.state;
    const rl = LITHO[src.state] ? src.state : 'erg';
    r.fill = STATE_FILL[src.state] || STATE_FILL.erg;
    r.rock = LITHO_RAMP[rl][0];
    r.litho = LITHO[rl].name;
    r.barren = barren;
  }

  let tc = 0;
  const outTaxa = out.taxa;
  for (let i = 0; i < taxa.length; i++) {
    const t = taxa[i];
    if (t.pop <= 0) continue;
    const slot = SLOT[t.id];
    if (!slot) continue;
    const d = outTaxa[tc];
    d.id = t.id;
    d.pop = t.pop;
    d.scale = t.pop / 100;
    d.zone = slot.zone;
    d.x = slot.x;
    d.y = slot.zone === 'lake' ? out.lake.y + slot.oy : slot.y;
    tc++;
  }
  out.taxonCount = tc;

  const pips = sim.settlements < 10 ? sim.settlements : 10;
  out.settlements.pipCount = pips;
  const outPips = out.settlements.pips;
  for (let i = 0; i < pips; i++) {
    outPips[i].x = 40 + i * 12;
    outPips[i].y = 142;
  }
  return out;
}

export function hitSlip(x, y, scene) {
  if (Math.abs(x - scene.fault.x) > 16) return null;
  let best = 0;
  let bestD = 1e9;
  for (let s = 0; s < 4; s++) {
    const d = Math.abs(y - SLIP_Y[s]);
    if (d < bestD) { bestD = d; best = s; }
  }
  return bestD <= 22 ? best : null;
}

function drawBandRange(targetCtx, scene, fromIdx, toIdx) {
  const fx = scene.fault.x;
  let hasBarren = false;
  for (let i = fromIdx; i >= toIdx; i--) {
    const b = scene.bands[i];
    targetCtx.fillStyle = b.rock;
    targetCtx.beginPath();
    targetCtx.moveTo(0, b.y);
    targetCtx.lineTo(fx, b.y - 12);
    targetCtx.lineTo(fx, b.y - 12 + b.h);
    targetCtx.lineTo(0, b.y + b.h);
    targetCtx.closePath();
    targetCtx.fill();
    if (b.barren) {
      hasBarren = true;
      targetCtx.fillStyle = 'rgba(22,17,15,0.42)';
      targetCtx.fill();
    }
  }
  // Lithology patterns: one batched path per type; never the barren diagonal.
  targetCtx.lineWidth = 1;
  for (let k = 0; k < 5; k++) {
    const pat = LITHO[LITHO_IDS[k]].pattern;
    let any = false;
    for (let i = fromIdx; i >= toIdx; i--) {
      const b = scene.bands[i];
      if (b.pattern !== pat) continue;
      if (!any) { any = true; targetCtx.strokeStyle = 'rgba(240,230,210,0.28)'; targetCtx.beginPath(); }
      for (let x = 10; x < fx - 10; x += pat === 'laminae' ? 60 : 22) {
        const yTop = b.y - (x * 12) / fx;
        if (pat === 'laminae') {
          for (let ly = 3; ly < b.h - 1; ly += 2) { targetCtx.moveTo(x, yTop + ly); targetCtx.lineTo(x + 54, yTop + ly - 1.4); }
        } else if (pat === 'dash') { targetCtx.moveTo(x, yTop + 5); targetCtx.lineTo(x + 5, yTop + 5); }
        else if (pat === 'dot') { targetCtx.moveTo(x, yTop + 5); targetCtx.lineTo(x + 1.5, yTop + 5); }
        else if (pat === 'crossbed') { targetCtx.moveTo(x, yTop + b.h - 2); targetCtx.lineTo(x + 6, yTop + 2); }
        else { targetCtx.moveTo(x, yTop + 2); targetCtx.lineTo(x, yTop + b.h - 2); }
      }
    }
    if (any) targetCtx.stroke();
  }
  for (let k = 0; k < ASH_COLORS.length; k++) {
    const col = ASH_COLORS[k];
    let any = false;
    for (let i = fromIdx; i >= toIdx; i--) {
      const b = scene.bands[i];
      if (!b.ash || b.ashFill !== col) continue;
      if (!any) { any = true; targetCtx.fillStyle = col; targetCtx.beginPath(); }
      targetCtx.moveTo(0, b.y); targetCtx.lineTo(fx, b.y - 12); targetCtx.lineTo(fx, b.y - 8); targetCtx.lineTo(0, b.y + 4); targetCtx.closePath();
    }
    if (any) targetCtx.fill();
  }
  let anyAsh = false;
  for (let i = fromIdx; i >= toIdx; i--) {
    const b = scene.bands[i];
    if (!b.ash) continue;
    if (!anyAsh) { anyAsh = true; targetCtx.strokeStyle = '#1e1714'; targetCtx.lineWidth = 1; targetCtx.beginPath(); }
    targetCtx.moveTo(0, b.y - 0.5); targetCtx.lineTo(fx, b.y - 12.5);
    targetCtx.moveTo(0, b.y + 4.5); targetCtx.lineTo(fx, b.y - 7.5);
  }
  if (anyAsh) targetCtx.stroke();
  if (hasBarren) {
    targetCtx.strokeStyle = 'rgba(42,31,24,0.65)';
    targetCtx.lineWidth = 1;
    targetCtx.beginPath();
    for (let i = fromIdx; i >= toIdx; i--) {
      const b = scene.bands[i];
      if (!b.barren) continue;
      for (let x = 16; x < fx - 12; x += 28) {
        const yTop = b.y - (x * 12) / fx;
        targetCtx.moveTo(x, yTop + 1);
        targetCtx.lineTo(x + 8, yTop + b.h - 1);
      }
    }
    targetCtx.stroke();
  }
}

function traceLakeTop(ctx, x0, x1, y0, y1, state, amp) {
  const span = x1 - x0;
  const rise = y1 - y0;
  if (state === 'deep' || state === 'fluctuating') {
    const waves = state === 'deep' ? 4 : 6;
    const steps = 24;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const x = x0 + span * t;
      const base = y0 + rise * t;
      const dy = Math.sin(t * TAU * waves) * amp;
      ctx.lineTo(x, base + dy);
    }
  } else if (state === 'erg') {
    const dunes = 5;
    for (let k = 0; k < dunes; k++) {
      const tCrest = (k + 0.76) / dunes;
      const tToe = (k + 1) / dunes;
      ctx.lineTo(x0 + span * tCrest, y0 + rise * tCrest - amp);
      ctx.lineTo(x0 + span * tToe, y0 + rise * tToe);
    }
  } else if (state === 'lava') {
    const segs = 16;
    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const jag = s === segs ? 0 : (s & 1 ? -amp : amp * 0.45);
      ctx.lineTo(x0 + span * t, y0 + rise * t + jag);
    }
  } else {
    ctx.lineTo(x1, y1);
  }
}

export function draw(ctx, scene) {
  const w = VIEW_W;
  const h = VIEW_H;
  ctx.fillStyle = '#3a2a3c';
  ctx.fillRect(0, 0, w, 120);
  const G = scene.gauges;
  if (G.haze > 0) { ctx.globalAlpha = G.haze; ctx.fillStyle = '#e0602a'; ctx.fillRect(0, 0, w, 120); }
  if (G.veil > 0) { ctx.globalAlpha = G.veil; ctx.fillStyle = '#e8e4d8'; ctx.fillRect(0, 0, w, 120); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#c97a4c';
  ctx.fillRect(0, 120, w, 40);
  ctx.fillStyle = '#5b3d2c';
  ctx.fillRect(0, 140, w, h - 140);

  const fx = scene.fault.x;
  const n = scene.bandCount;
  if (n > LIVE_BANDS) {
    if (!cacheCanvas && typeof OffscreenCanvas === 'function') {
      cacheCanvas = new OffscreenCanvas(w, h);
      cacheCtx = cacheCanvas.getContext('2d');
    }
    if (cacheCtx && typeof ctx.drawImage === 'function') {
      const oldest = scene.bands[n - 1].cycle;
      const head = scene.bands[LIVE_BANDS].cycle;
      const barrenBit = scene.bands[LIVE_BANDS].barren ? 1 : 0;
      const ashBit = scene.bands[LIVE_BANDS].ash;
      if (
        cacheCount !== n ||
        cacheOldest !== oldest ||
        cacheHead !== head ||
        cacheBarren !== barrenBit ||
        cacheFaultX !== fx ||
        cacheAsh !== ashBit
      ) {
        cacheStats.rebuilds++;
        cacheCtx.clearRect(0, 0, w, h);
        drawBandRange(cacheCtx, scene, n - 1, LIVE_BANDS);
        cacheCount = n;
        cacheOldest = oldest;
        cacheHead = head;
        cacheBarren = barrenBit;
        cacheFaultX = fx;
        cacheAsh = ashBit;
      }
      ctx.drawImage(cacheCanvas, 0, 0);
    } else {
      drawBandRange(ctx, scene, n - 1, LIVE_BANDS);
    }
    drawBandRange(ctx, scene, LIVE_BANDS - 1, 0);
  } else if (n > 0) {
    drawBandRange(ctx, scene, n - 1, 0);
  }

  ctx.fillStyle = '#6a4a3a';
  ctx.fillRect(fx, 60, w - fx, h - 60);
  ctx.fillStyle = '#8a6a50';
  ctx.fillRect(fx, 52, w - fx, 18);

  const L = scene.lake;
  const x0 = 40;
  const x1 = fx - 6;
  const y0 = L.y;
  const y1 = L.y - 4;
  ctx.fillStyle = L.fill;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  traceLakeTop(ctx, x0, x1, y0, y1, L.state, L.waveAmp);
  ctx.lineTo(x1, L.y + L.h);
  ctx.lineTo(x0, L.y + L.h + 4);
  ctx.closePath();
  ctx.fill();

  if (L.state !== 'erg' && L.state !== 'lava') {
    ctx.strokeStyle = '#cdeef2';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    traceLakeTop(ctx, x0, x1, y0, y1, L.state, L.waveAmp);
    ctx.stroke();
  }
  if (L.state === 'playa') {
    ctx.strokeStyle = '#6e573b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = x0 + 18; x < x1 - 10; x += 26) {
      const ty = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      ctx.moveTo(x, ty);
      ctx.lineTo(x - 2, ty + 4);
    }
    ctx.stroke();
  } else if (L.state === 'lava') {
    ctx.strokeStyle = '#5a1e12';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    traceLakeTop(ctx, x0, x1, y0, y1, L.state, L.waveAmp);
    ctx.stroke();
  }

  if (G.sheen > 0) {
    ctx.globalAlpha = G.sheen; ctx.strokeStyle = '#1a1820'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x0, y0 + 3); ctx.lineTo(x1, y1 + 3); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = '#ffcf6b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(fx, 60);
  ctx.lineTo(fx, h);
  ctx.stroke();

  const ticks = scene.fault.handle.ticks;
  const cap = scene.fault.cap;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < ticks.length; i++) {
    if (ticks[i] > cap) continue;
    const ty = SLIP_Y[ticks[i]];
    ctx.moveTo(fx - 7, ty);
    ctx.lineTo(fx + 7, ty);
  }
  ctx.stroke();
  // Ticks above the cap are unreachable on a failed arm: drawn, but dimmed.
  if (cap < 3) {
    ctx.strokeStyle = 'rgba(255,207,107,0.28)';
    ctx.beginPath();
    for (let i = 0; i < ticks.length; i++) {
      if (ticks[i] <= cap) continue;
      const ty = SLIP_Y[ticks[i]];
      ctx.moveTo(fx - 7, ty);
      ctx.lineTo(fx + 7, ty);
    }
    ctx.stroke();
    ctx.strokeStyle = '#ffcf6b';
  }

  const hy = scene.fault.handle.y;
  const hr = scene.fault.handle.hitRect;
  ctx.fillStyle = '#2a221c';
  ctx.fillRect(hr.x, hr.y, hr.w, hr.h);
  ctx.strokeStyle = '#ffcf6b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(fx, hy, HANDLE_R, 0, TAU);
  ctx.stroke();

  if (!scene.corridors.open) {
    ctx.strokeStyle = '#2a1f18';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(20, 148);
    ctx.lineTo(70, 148);
    ctx.stroke();
  }
  if (G.breaks > 0) {
    // Corridor line along the hanging wall; each break is a gap.
    ctx.strokeStyle = '#2a1f18'; ctx.lineWidth = 2; ctx.beginPath();
    const seg = (fx - 100) / 5;
    for (let i = 0; i < 5; i++) {
      const sx = 90 + i * seg;
      ctx.moveTo(sx, 156);
      ctx.lineTo(sx + (i < G.breaks ? seg * 0.35 : seg), 156);
    }
    ctx.stroke();
  }

  ctx.fillStyle = scene.settlements.dim ? '#5a4636' : '#f6e7cf';
  const pc = scene.settlements.pipCount;
  for (let i = 0; i < pc; i++) {
    const p = scene.settlements.pips[i];
    ctx.fillRect(p.x, p.y, 6, 6);
  }
  if (scene.settlements.stressed && pc > 0) {
    ctx.strokeStyle = '#ffcf6b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < pc; i++) {
      const p = scene.settlements.pips[i];
      ctx.moveTo(p.x, p.y - 3);
      ctx.lineTo(p.x + 3, p.y - 7);
      ctx.lineTo(p.x + 6, p.y - 3);
    }
    ctx.stroke();
  }

  const tc = scene.taxonCount;
  for (let i = 0; i < tc; i++) {
    const t = scene.taxa[i];
    const s = 4 + t.scale * 10;
    if (t.zone === 'lake') {
      ctx.fillStyle = '#f3c56a';
      ctx.beginPath();
      ctx.ellipse(t.x, t.y, s * 1.6, s * 0.6, 0, 0, TAU);
      ctx.fill();
    } else if (t.id === 'fern' || t.id === 'conifer') {
      ctx.fillStyle = '#8fbf6a';
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.x + s, t.y - s * 3);
      ctx.lineTo(t.x + s * 2, t.y);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#4a3a2a';
      ctx.fillRect(t.x, t.y - s, s * 2, s);
    }
  }

  ctx.fillStyle = '#f6e7cf';
  ctx.font = '12px Georgia, serif';
  ctx.fillText(scene.labels.head, 12, 20);
  ctx.fillText(scene.labels.fault, 480, 345);
  if (scene.dike.active) {
    ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(fx - 18, 340); ctx.lineTo(fx - 18, scene.dike.tipY); ctx.stroke();
    ctx.strokeStyle = '#ff7a2a'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#ffe08a'; ctx.fillText(scene.dike.label, fx - 95, scene.dike.tipY - 8);
  }
  if (!scene.forecast.show) return;
  const fy = scene.forecast.y;
  ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(420, L.y); ctx.lineTo(420, fy);
  const direction = fy < L.y ? 1 : -1;
  ctx.moveTo(415, fy + 5 * direction); ctx.lineTo(420, fy); ctx.lineTo(425, fy + 5 * direction); ctx.stroke();
}
