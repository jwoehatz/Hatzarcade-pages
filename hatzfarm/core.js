// ---- flora.js ----
/* Hatzfarm flora. Dependency-free; safe to inline inside the game's script.
 *
 * PIVOT 2026-11-19 roster: 10 ability flowers (PROMPT, GROUNDING, RETRIEVAL,
 * TOOLCALL, CHAIN, TEMPERATURE, GREP, ROUTING, SUBAGENT, REFUTE) + 5 structural
 * flora (FERN, MOSS, ROCK, TREE, VINE) as lazily-cached sprites; 5 fauna species
 * (bird, squirrel, chipmunk, deer, rabbit) always live-drawn via drawFauna.
 *
 * Legacy content-type keys are ALIASES: ANSWER->PROMPT, DOC->RETRIEVAL,
 * AUTOMATION->TOOLCALL, POLICY->REFUTE. Alias resolution happens in normalize()
 * BEFORE any geometry dispatch, so old callers keep rendering unchanged.
 *
 * Evolve variants (RETRIEVAL -> Knowledge Base book-plinth; GREP -> sed doubled
 * beam-fan with scissor tips) are overlay deltas drawn by the live layer when
 * options.evo is truthy. They add NO cache entries.
 *
 * VINE coordinate contract: options.climbTarget = {x,y} is the canopy anchor of
 * the tree being climbed, in the SAME world space as options.x/options.y (the
 * caller's canvas coordinates, NOT offsets, NOT sprite-local). drawPlant draws a
 * live bezier strand from the vine root (x,y) to climbTarget and stamps cached
 * leaf-pair sprites along it; a growth pulse climbs root->canopy every 5-9 s
 * (per-seed period). Without climbTarget the vine draws a short vertical
 * self-standing strand. VINE never sways (rotation would detach the strand from
 * its world-space anchor).
 *
 * API: Flora.TYPES/STAGES/STAGE_NAMES/LINEAGES/ALIAS, plantParams(seed),
 * drawPlant(ctx, {type, stage, seed, lineage, tier, x, y, t, scale, glow,
 * jobPeriod, harvestT, evo, climbTarget, routeAngle}), drawFauna(ctx, {species,
 * x, y, t, facing, state, seed}), harvestFlare, drawThread, burst/spawnSpark,
 * drawBurst, warm, cacheStats. All draws are pure: no state mutation, timers,
 * or particle ownership; animation comes solely from the shared t clock.
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2, W = 144, H = 160, DPR = 2;
  const ALIAS = Object.freeze({ ANSWER: 'PROMPT', DOC: 'RETRIEVAL', AUTOMATION: 'TOOLCALL', POLICY: 'REFUTE' });
  const TYPES = Object.freeze({ PROMPT: 'PROMPT', GROUNDING: 'GROUNDING', RETRIEVAL: 'RETRIEVAL', TOOLCALL: 'TOOLCALL', CHAIN: 'CHAIN', TEMPERATURE: 'TEMPERATURE', GREP: 'GREP', ROUTING: 'ROUTING', SUBAGENT: 'SUBAGENT', REFUTE: 'REFUTE', FERN: 'FERN', MOSS: 'MOSS', ROCK: 'ROCK', TREE: 'TREE', VINE: 'VINE', ANSWER: 'ANSWER', DOC: 'DOC', AUTOMATION: 'AUTOMATION', POLICY: 'POLICY' });
  const STAGES = Object.freeze({ SEED: 0, SPROUT: 1, GROWING: 2, MATURE: 3, HARVEST: 4 });
  const STAGE_NAMES = ['seed', 'sprout', 'growing', 'mature', 'harvest'];
  const LINEAGES = Object.freeze(['Anthropic', 'OpenAI', 'Open-weight', 'Google']);
  const FLOWERS = ['PROMPT', 'GROUNDING', 'RETRIEVAL', 'TOOLCALL', 'CHAIN', 'TEMPERATURE', 'GREP', 'ROUTING', 'SUBAGENT', 'REFUTE'];
  const STRUCTURAL = ['FERN', 'MOSS', 'ROCK', 'TREE', 'VINE'];
  const COLORS = { PROMPT: ['#4fb3e8', '#a8e4ff'], GROUNDING: ['#5a7a4e', '#b9e4a8'], RETRIEVAL: ['#6a60ff', '#b9b0ff'], TOOLCALL: ['#d9a23a', '#ffe9a8'], CHAIN: ['#8a85d8', '#c9c4ff'], TEMPERATURE: ['#e06a3a', '#ffc9a3'], GREP: ['#4fb3e8', '#a8e4ff'], ROUTING: ['#d65ad6', '#f0b0f0'], SUBAGENT: ['#3f9b5c', '#a8e4c9'], REFUTE: ['#e0875a', '#ffc9a3'], FERN: ['#5a7a4e', '#b9e4a8'], MOSS: ['#4a6a3f', '#9ac97f'], ROCK: ['#6a6578', '#8ac9a8'], TREE: ['#5a7a4e', '#b9e4a8'], VINE: ['#6a9a4f', '#a8d68a'], ANSWER: ['#4fb3e8', '#a8e4ff'], DOC: ['#6a60ff', '#b9b0ff'], AUTOMATION: ['#d9a23a', '#ffe9a8'], POLICY: ['#e0875a', '#ffc9a3'] };
  const rims = ['#e0875a', '#4fb3e8', '#3f9b5c', '#d65ad6'];
  const caches = new Map(), pending = new Set();
  function hash(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function rng(seed) { let a = hash(seed); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  /** @param {number|string} seed Stable birth seed. No mutable RNG state is retained. */
  function plantParams(seed) { const r = rng(seed); return { phase: r() * TAU, speed: .85 + r() * .3, scale: .9 + r() * .2, variant: Math.floor(r() * 3), direction: r() < .5 ? -1 : 1, cycle: 8 + r() * 6, shimmer: 5 + r() * 4, gearPeriod: 6 + r() * 4, clausePeriod: 45 + r() * 45, climbPeriod: 5 + r() * 4, unrollPeriod: 6 + r() * 4, breathePeriod: 7 + r() * 3 }; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; }
  function round(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }
  function line(c, x, y, xx, yy, color, width) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x,y); c.lineTo(xx,yy); c.stroke(); }
  function halo(c, x, y, radius, color, alpha) { const g = c.createRadialGradient(x,y,0,x,y,radius); g.addColorStop(0,rgba(color,alpha)); g.addColorStop(.35,rgba(color,alpha*.35)); g.addColorStop(1,rgba(color,0)); c.fillStyle=g; c.fillRect(x-radius,y-radius,radius*2,radius*2); }
  function leaf(c, x, y, side, color) { c.fillStyle=color; c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(x+side*20,y-20,x+side*24,y-11); c.quadraticCurveTo(x+side*14,y+2,x,y); c.fill(); line(c,x,y,x+side*20,y-12,'#a1bf8338',.6); }
  function geometry(type, stage, variant, lineage) {
    const r = rng(`${type}:${variant}:${lineage}`), growth = [0, .28, .65, 1, 1][stage];
    const wild = lineage === 2 ? 1.15 : 1;
    const g = { growth, cy: -15 - growth * 45, size: .35 + growth * .65, wild };
    if (type === 'RETRIEVAL') {
      g.shards = [{ x: 0, y: 0, w: 13, h: 43, phase: r() * TAU }];
      for (let i = 0; i < 2 + variant % 2; i++) g.shards.push({ x: (i % 2 ? 1 : -1) * (13 + r() * 7) * wild, y: 8 + r() * 9, w: 6 + r() * 3, h: 20 + r() * 10, phase: r() * TAU });
    } else if (type === 'PROMPT') { g.petals = 5 + variant; }
    else if (type === 'GROUNDING') { g.petals = 6 + variant; g.orbit = .12 + r() * .1; }
    else if (type === 'TOOLCALL') { g.teeth = 8 + variant * 2; }
    else if (type === 'CHAIN') { g.beads = 3 + variant; g.bend = 14 + r() * 10; }
    else if (type === 'TEMPERATURE') { g.petals = 5 + variant; }
    else if (type === 'GREP') { g.beams = 2 + variant % 2; g.sweep = 10 + r() * 5; }
    else if (type === 'ROUTING') { g.petals = 4 + variant % 3; }
    else if (type === 'SUBAGENT') { g.sats = 2 + variant % 2; g.satR = 26 + r() * 8; }
    else if (type === 'REFUTE') { g.beads = 4 + variant; g.rings = 2 + variant % 2; }
    else if (type === 'FERN') { g.fronds = 3 + variant % 3 + (variant === 2 ? 1 : 0); g.fronds = clamp(g.fronds, 3, 6); }
    else if (type === 'MOSS') { g.blob = 16 + variant * 4; g.stipples = 40 + variant * 12; }
    else if (type === 'ROCK') { g.boulders = 1 + variant % 2; g.lichen = 5 + variant * 2; }
    else if (type === 'TREE') { g.blobs = 2 + variant % 2; g.canopy = 20 + variant * 5; }
    else if (type === 'VINE') { g.leafPairs = 4 + variant * 2; }
    return g;
  }
  function prismPath(c, s) { c.beginPath(); c.moveTo(0, -s.h); c.lineTo(s.w, -s.h * .76); c.lineTo(s.w, -s.h * .15); c.lineTo(0, 0); c.lineTo(-s.w, -s.h * .18); c.lineTo(-s.w, -s.h * .74); c.closePath(); }
  function prism(c, s, p, highlight) {
    prismPath(c, s); const g = c.createLinearGradient(-s.w, 0, s.w, 0); g.addColorStop(0, p.base); g.addColorStop(.48, '#282047'); g.addColorStop(.51, p.base); g.addColorStop(1, p.rim); c.fillStyle = g; c.fill(); c.strokeStyle = rgba(p.glow, .65); c.lineWidth = .8; c.stroke();
    line(c, 0, -s.h, 0, 0, rgba(highlight || '#e8e4ff', .65), .8); line(c, -s.w, -s.h * .74, 0, -s.h * .55, rgba(p.glow, .4), .7); line(c, 0, -s.h * .55, s.w, -s.h * .76, rgba(p.glow, .5), .7);
  }
  function palette(type, li) { let base = COLORS[type][0], glow = COLORS[type][1]; if (li === 2) { // ~8 degree hue rotation, baked into all geometry and overlay colors.
    const n = parseInt(base.slice(1), 16), a = 8 * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), R = n >> 16, G = n >> 8 & 255, B = n & 255;
    const v = [(.213 + .787 * co - .213 * si) * R + (.715 - .715 * co - .715 * si) * G + (.072 - .072 * co + .928 * si) * B, (.213 - .213 * co + .143 * si) * R + (.715 + .285 * co + .14 * si) * G + (.072 - .072 * co - .283 * si) * B, (.213 - .213 * co - .787 * si) * R + (.715 - .715 * co + .715 * si) * G + (.072 + .928 * co + .072 * si) * B]; base = '#' + v.map(x => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
    } return { base, glow, rim: rims[li] }; }
  function build(type, stage, variant, li) {
    const canvas = document.createElement('canvas'); canvas.width = W * DPR; canvas.height = H * DPR * 2;
    const c = canvas.getContext('2d'), g = geometry(type, stage, variant, li), p = palette(type, li);
    // Atlas top = glow only; bottom = body. Logical origin is (72, 137).
    c.scale(DPR, DPR); c.translate(W / 2, 137); halo(c, 0, g.cy, stage === 0 ? 16 : 46 * g.size, p.glow, stage === 0 ? .25 : .24);
    halo(c, 0, -1, 29, p.rim, .13); c.translate(0, H); c.lineCap = 'round'; c.lineJoin = 'round';
    c.fillStyle = '#09090dcc'; c.beginPath(); c.ellipse(0, 1, 20, 5, 0, 0, TAU); c.fill();
    line(c, -13, 3, 13, 3, '#52432d', 1); line(c, -8, 5, 7, 5, '#2d2931', 1);
    if (stage === 0) { c.save(); c.rotate(-.35); c.fillStyle = p.base; c.beginPath(); c.ellipse(0, -4, 5, 7, 0, 0, TAU); c.fill(); line(c, 0, -9, 0, 0, p.glow, 1); c.restore(); }
    else if (STRUCTURAL.indexOf(type) >= 0) { buildStructural(c, type, g, p, stage); }
    else {
      c.strokeStyle = type === 'REFUTE' ? '#5a7a4e' : type === 'TOOLCALL' ? '#8a8578' : type === 'GROUNDING' ? '#4a5a42' : '#3d5a4e'; c.lineWidth = type === 'REFUTE' ? 6 : 3;
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-4, -15, 4, g.cy + 16, 0, g.cy); c.stroke();
      leaf(c, 0, -12, -1, type === 'REFUTE' ? '#5a7a4e' : type === 'TOOLCALL' ? '#6d6952' : '#3d5a4e'); if (stage > 1) leaf(c, 1, -25, 1, type === 'TOOLCALL' ? '#6d6952' : '#426c56');
      c.save(); c.translate(0, g.cy); c.scale(g.size, g.size);
      if (type === 'PROMPT') {
        round(c, -21, -10, 42, 24, 8); const q = c.createLinearGradient(-20, -12, 20, 16); q.addColorStop(0, '#183a4b'); q.addColorStop(1, p.base); c.fillStyle = q; c.fill(); c.strokeStyle = p.glow; c.lineWidth = .8; c.stroke();
        c.beginPath(); c.moveTo(-10, 12); c.lineTo(-14, 20); c.lineTo(-2, 13); c.fill();
        for (let i = 0; i < g.petals; i++) { c.save(); c.rotate((i - (g.petals - 1) / 2) * .24); line(c, 0, -5, 0, -31 - (i % 3) * 4, rgba(p.base, .2), 4); c.restore(); }
        for (let i = 0; i < 3; i++) line(c, -12, -2 + i * 5, 9 - i * 4, -2 + i * 5, '#c1ebff66', 1.3);
      } else if (type === 'GROUNDING') {
        // Source-slab center; the orbiting citation petals live in the overlay layer.
        round(c, -13, -13, 26, 26, 5); const q = c.createLinearGradient(-13, -13, 13, 13); q.addColorStop(0, '#2a3a26'); q.addColorStop(1, p.base); c.fillStyle = q; c.fill(); c.strokeStyle = rgba(p.glow, .8); c.lineWidth = 1; c.stroke();
        for (let i = 0; i < 3; i++) line(c, -8, -6 + i * 6, 8 - i * 3, -6 + i * 6, rgba(p.glow, .5), 1.2);
        c.fillStyle = rgba(p.glow, .9); c.beginPath(); c.arc(0, 0, 2.4, 0, TAU); c.fill();
      } else if (type === 'RETRIEVAL') {
        // Fine root socket joins every animated prism to the stalk.
        c.fillStyle = '#36304c'; c.beginPath(); c.ellipse(0, 4, 23, 6, 0, 0, TAU); c.fill();
        for (const s of g.shards) line(c, 0, 5, s.x, s.y, p.base, 1.4);
      } else if (type === 'TOOLCALL') {
        c.fillStyle = '#494538'; c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.fill(); line(c, 0, 0, 0, 11, p.glow, 2);
      } else if (type === 'CHAIN') {
        // Arcing stalk with bead sockets; beads + traveling pulse are overlay-drawn.
        c.strokeStyle = '#4a4670'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, 8); c.quadraticCurveTo(g.bend, -14, 0, -34); c.stroke();
        for (let i = 0; i < g.beads; i++) { const u = i / (g.beads - 1), bx = (1 - u) * (1 - u) * 0 + 2 * (1 - u) * u * g.bend + u * u * 0, by = (1 - u) * (1 - u) * 8 + 2 * (1 - u) * u * -14 + u * u * -34; c.fillStyle = '#2c2a44'; c.beginPath(); c.arc(bx, by, 4.6, 0, TAU); c.fill(); c.strokeStyle = rgba(p.glow, .35); c.lineWidth = .8; c.stroke(); }
      }
      else if (type === 'TEMPERATURE') {
        // Ember anemone: dark maw center; flickering flame petals are overlay-drawn.
        c.fillStyle = '#3a2418'; c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill(); c.strokeStyle = rgba(p.glow, .7); c.lineWidth = 1; c.stroke();
        for (let i = 0; i < g.petals; i++) { c.save(); c.rotate(i / g.petals * TAU); line(c, 0, -8, 0, -26, rgba(p.base, .25), 3); c.restore(); }
      } else if (type === 'GREP') {
        // Searchlight bloom: narrow beam-fan of 2-3 petals; sweep + scissor tips overlay.
        c.fillStyle = '#2a3a4b'; c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill(); c.strokeStyle = '#8a8578'; c.lineWidth = 1.2; c.stroke();
        for (let i = 0; i < g.beams; i++) { c.save(); c.rotate((i - (g.beams - 1) / 2) * .3); line(c, 0, -7, 0, -30, rgba(p.base, .3), 5); c.restore(); }
      } else if (type === 'ROUTING') {
        // Compass-rose: needle-center + petals at compass points; needle is overlay.
        for (let i = 0; i < g.petals; i++) { c.save(); c.rotate(i / g.petals * TAU); c.fillStyle = rgba(p.base, .35); c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(5, -18, 0, -30); c.quadraticCurveTo(-5, -18, 0, -8); c.fill(); c.strokeStyle = rgba(p.glow, .5); c.lineWidth = .7; c.stroke(); c.restore(); }
        c.fillStyle = '#3a2a3f'; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill(); c.strokeStyle = p.glow; c.lineWidth = 1; c.stroke();
      } else if (type === 'SUBAGENT') {
        // Parent bloom; satellite minis orbit in the overlay layer.
        c.fillStyle = '#2c4a38'; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill(); c.strokeStyle = rgba(p.glow, .8); c.lineWidth = 1; c.stroke();
        for (let i = 0; i < 8; i++) { c.save(); c.rotate(i / 8 * TAU); line(c, 0, -11, 0, -15, rgba(p.base, .5), 2); c.restore(); }
      } else { // REFUTE — fusion bloom: tome-slab body (legacy POLICY look) + self-checking ring overlay.
        const q = c.createLinearGradient(-22, -16, 22, 10); q.addColorStop(0, p.base); q.addColorStop(1, '#663e38'); c.fillStyle = q; round(c, -23, -17, 46, 31, 4); c.fill();
        c.fillStyle = '#dac8ad'; round(c, -18, -12, 36, 22, 2); c.fill(); line(c, 0, -12, 0, 10, '#73564a', 2);
        for (let i = 0; i < 4; i++) { line(c, -14, -7 + i * 4, -4, -8 + i * 4, '#8c7364', .8); line(c, 4, -8 + i * 4, 14, -7 + i * 4, '#8c7364', .8); }
        line(c, -24, 15, 23, 15, p.base, 3); line(c, -23, -17, -23, 12, p.glow, 1);
      }
      // Family edge treatment is composited onto existing body pixels only.
      c.restore();
    }
    c.save(); c.globalCompositeOperation = 'source-atop'; const tint = c.createLinearGradient(-40, 8, 35, -100); tint.addColorStop(0, rgba(p.rim, li === 0 ? .08 : .18)); tint.addColorStop(.65, rgba(p.rim, 0)); tint.addColorStop(1, rgba(p.rim, li === 3 ? .4 : .16)); c.fillStyle = tint; c.fillRect(-60, -130, 120, 150); c.restore();
    if (li === 0 && stage > 0) { c.strokeStyle = '#e0875a44'; c.setLineDash([2, 5]); c.beginPath(); c.ellipse(0, g.cy, 26 * g.size, 12 * g.size, -.4, 0, Math.PI); c.stroke(); c.setLineDash([]); }
    return { canvas, g, p };
  }
  function buildStructural(c, type, g, p, stage) {
    c.save(); c.translate(0, g.cy); c.scale(g.size, g.size);
    if (type === 'FERN') {
      // Shared root crown; fiddleheads unroll in the overlay layer.
      c.fillStyle = '#3a4a34'; c.beginPath(); c.ellipse(0, 6, 12, 4, 0, 0, TAU); c.fill();
      for (let i = 0; i < g.fronds; i++) { const a = (i - (g.fronds - 1) / 2) * .5; c.save(); c.rotate(a); line(c, 0, 4, 0, -30, '#4a5a42', 2); c.restore(); }
    } else if (type === 'MOSS') {
      // Organic blob boundary; dense stipple + breathing rim are overlay-drawn.
      c.fillStyle = rgba(p.base, .5); c.beginPath(); c.ellipse(0, 2, g.blob, g.blob * .45, 0, 0, TAU); c.fill();
    } else if (type === 'ROCK') {
      for (let b = 0; b < g.boulders; b++) { const bx = b === 0 ? 0 : 14, by = b === 0 ? 0 : 4, rr = b === 0 ? 16 : 10;
        c.fillStyle = p.base; c.beginPath(); c.ellipse(bx, by, rr, rr * .78, b * .4, 0, TAU); c.fill(); c.strokeStyle = '#4a4552'; c.lineWidth = 1; c.stroke();
        c.fillStyle = rgba(p.glow, .25); c.beginPath(); c.ellipse(bx - rr * .3, by - rr * .35, rr * .4, rr * .25, -.5, 0, TAU); c.fill(); }
      // Lichen crust patches; slow brightening is overlay-drawn.
      const r = rng(`lichen:${g.lichen}`); for (let i = 0; i < g.lichen; i++) { const a = r() * TAU, d = 6 + r() * 10, lx = Math.cos(a) * d, ly = Math.sin(a) * d * .6; c.fillStyle = rgba(i % 2 ? '#d6b0d6' : '#8ac9a8', .5); c.beginPath(); c.ellipse(lx, ly, 2.5 + r() * 2, 2 + r() * 1.5, r() * TAU, 0, TAU); c.fill(); }
    } else if (type === 'TREE') {
      c.strokeStyle = '#7a6a5a'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 8); c.quadraticCurveTo(-3, -10, 0, -22); c.stroke();
      for (let i = 0; i < g.blobs; i++) { const bx = (i - (g.blobs - 1) / 2) * 14, by = -26 - (i % 2) * 8; c.fillStyle = p.base; c.beginPath(); c.arc(bx, by, g.canopy * .55, 0, TAU); c.fill(); c.strokeStyle = rgba(p.glow, .4); c.lineWidth = .8; c.stroke(); }
    } else { // VINE — cached base is the leaf-pair strand geometry (self-standing short strand).
      c.strokeStyle = p.base; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, 8); c.quadraticCurveTo(8, -8, 0, -26); c.stroke();
      for (let i = 0; i < g.leafPairs; i++) { const u = i / g.leafPairs, vx = 2 * (1 - u) * u * 8, vy = (1 - u) * (1 - u) * 8 + 2 * (1 - u) * u * -8 + u * u * -26; c.fillStyle = p.base; c.beginPath(); c.ellipse(vx - 4, vy, 3.4, 1.7, -.6, 0, TAU); c.fill(); c.beginPath(); c.ellipse(vx + 4, vy, 3.4, 1.7, .6, 0, TAU); c.fill(); }
    }
    c.restore();
  }
  function key(type, stage, v, li) { return `${type}/${stage}/${v}/${li}`; }
  function getCache(type, stage, v, li) { const k = key(type, stage, v, li); if (!caches.has(k)) caches.set(k, build(type, stage, v, li)); return caches.get(k); }
  /** Queue optional prewarming without blocking a game tick. Same fields as drawPlant. */
  function warm(params) { const o = normalize(params), k = key(o.type, o.stage, o.j.variant, o.li); if (caches.has(k) || pending.has(k)) return; pending.add(k); const run = () => { pending.delete(k); getCache(o.type, o.stage, o.j.variant, o.li); }; if (global.requestIdleCallback) global.requestIdleCallback(run, { timeout: 1000 }); else global.setTimeout(run, 0); }
  function normalize(o) { let type = String(o.type || 'PROMPT').toUpperCase(); if (ALIAS[type]) type = ALIAS[type]; if (!COLORS[type]) throw new Error(`Unknown flora type: ${o.type}`); const stage = typeof o.stage === 'string' ? STAGE_NAMES.indexOf(o.stage.toLowerCase()) : o.stage; let li = typeof o.lineage === 'number' ? o.lineage : LINEAGES.findIndex(s => s.toLowerCase() === String(o.lineage || 'Anthropic').toLowerCase()); li = clamp(li < 0 ? 0 : li | 0, 0, 3); return { type, stage: clamp(stage | 0, 0, 4), li, j: plantParams(o.seed === undefined ? 1 : o.seed) }; }
  function overlays(c, o, g, p, j, time) {
    const phase = time * j.speed + j.phase, intensity = [.8, 1, 1.3][clamp((o.tier || 1) - 1, 0, 2)];
    c.translate(0, g.cy); c.scale(g.size, g.size); c.lineCap = 'round'; c.lineJoin = 'round';
    if (o.type === 'PROMPT') {
      const cycle = ((phase / j.cycle) % 1 + 1) % 1;
      for (let i = 0; i < g.petals; i++) { const n = clamp((cycle * .95 - i / g.petals * .68) * 7, 0, 1); c.save(); c.rotate((i - (g.petals - 1) / 2) * .24); const len = (24 + i % 3 * 4) * n; line(c, 0, -9, 0, -9 - len, p.base, 4); line(c, -.8, -9, -.8, -9 - len, rgba(p.glow, .8), 1); c.restore(); }
      if (cycle > .79) { c.save(); c.globalAlpha = Math.sin((cycle - .79) / .21 * Math.PI); c.strokeStyle = p.glow; c.lineWidth = 2; c.beginPath(); c.moveTo(13, -23); c.lineTo(17, -19); c.lineTo(24, -29); c.stroke(); c.restore(); }
    } else if (o.type === 'GROUNDING') {
      // Citation petals orbit the source-slab; one at a time dips and re-anchors.
      const dipIdx = Math.floor(phase / 4) % g.petals, dip = Math.max(0, Math.sin((phase / 4 % 1) * Math.PI)) * 6;
      for (let i = 0; i < g.petals; i++) { const a = phase * g.orbit + i / g.petals * TAU, rr = 24 + (i === dipIdx ? -dip : 0); c.save(); c.translate(Math.cos(a) * rr, Math.sin(a) * rr * .8); c.rotate(a + Math.PI / 2); c.fillStyle = i === dipIdx ? p.glow : rgba(p.base, .8); c.beginPath(); c.ellipse(0, 0, 6.5, 2.6, 0, 0, TAU); c.fill(); c.strokeStyle = rgba(p.glow, .5); c.lineWidth = .6; c.stroke(); c.restore(); }
    } else if (o.type === 'RETRIEVAL') {
      for (const s of g.shards) {
        c.save(); c.translate(s.x, s.y); c.rotate(Math.sin(phase / 12 * TAU + s.phase) * Math.PI / 45);
        prism(c, s, p); c.save(); prismPath(c, s); c.clip(); c.globalCompositeOperation = 'lighter';
        const u = ((time * j.speed / j.shimmer + (j.phase + s.phase) / TAU) % 1 + 1) % 1, y = -s.h - 15 + u * (s.h + 35);
        const band = c.createLinearGradient(-s.w, y - 8, s.w, y + 8); band.addColorStop(0, '#e8e4ff00'); band.addColorStop(.5, rgba('#e8e4ff', .65 * intensity)); band.addColorStop(1, '#e8e4ff00'); c.fillStyle = band; c.fillRect(-s.w, -s.h, s.w * 2, s.h); c.restore(); c.restore();
      }
      if (o.evo) { // Knowledge Base: book-plinth delta at the base, overlay-drawn.
        c.save(); c.translate(0, 14); c.fillStyle = '#3a3450'; round(c, -14, -4, 28, 8, 2); c.fill(); c.strokeStyle = rgba(p.glow, .7); c.lineWidth = .8; c.stroke();
        c.fillStyle = '#d8d4c8'; round(c, -10, -8, 20, 5, 1); c.fill(); line(c, 0, -8, 0, -3, '#8a8578', 1);
        c.fillStyle = rgba(p.glow, .5); c.fillRect(-8, -7, 6, 1); c.fillRect(2, -7, 6, 1); c.restore();
      }
    } else if (o.type === 'TOOLCALL') {
      c.save(); c.rotate(phase / j.gearPeriod * TAU * j.direction); c.beginPath();
      for (let i = 0; i < g.teeth * 4; i++) { const a = i / (g.teeth * 4) * TAU, r = i % 4 < 2 ? 19 : 15; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); } c.closePath(); c.fillStyle = '#8a8578'; c.fill(); c.strokeStyle = p.glow; c.lineWidth = .7; c.stroke(); c.restore();
      const period = o.jobPeriod > 3.4 ? o.jobPeriod : 7, age = ((time * j.speed + j.phase / TAU * period) % period + period) % period;
      const open = age < 1.2 ? age / 1.2 : age < 3.2 ? 1 : age < 3.4 ? 1 - (age - 3.2) / .2 : 0;
      for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * TAU / 4 + .25); c.translate(0, -5); const reach = 9 + open * 17, w = 7 - open * 2; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(-w - 4, -reach, 0, -reach - 3); c.quadraticCurveTo(w + 4, -reach, w, 0); c.closePath(); const q = c.createLinearGradient(-w, 0, w, -reach); q.addColorStop(0, '#5d4b29'); q.addColorStop(.6, p.base); q.addColorStop(1, p.rim); c.fillStyle = q; c.fill(); c.strokeStyle = rgba(p.glow, .7); c.lineWidth = .7; c.stroke(); line(c, 0, -3, 0, -reach, p.glow, .7); c.restore(); }
      c.fillStyle = p.glow; c.beginPath(); c.arc(0, 0, 3, 0, TAU); c.fill();
      if (age >= 3.4 && age < 4.15) drawBurst(c, { particles: burst({ x: 0, y: 0, seed: o.seed, count: 4, color: p.glow, speed: 28, life: .75 }), t: age - 3.4 });
    }
    else if (o.type === 'CHAIN') {
      // Light pulse travels bead-to-bead, premise to conclusion.
      const u = ((phase / (j.cycle * .7)) % 1 + 1) % 1;
      for (let i = 0; i < g.beads; i++) { const bu = i / (g.beads - 1), bx = 2 * (1 - bu) * bu * g.bend, by = (1 - bu) * (1 - bu) * 8 + 2 * (1 - bu) * bu * -14 + bu * bu * -34;
        const lit = clamp(1 - Math.abs(u - bu) * (g.beads - 1) * 1.4, 0, 1);
        c.fillStyle = rgba(p.base, .5 + lit * .5); c.beginPath(); c.arc(bx, by, 4.2 + lit * 1.4, 0, TAU); c.fill();
        c.strokeStyle = rgba(p.glow, .3 + lit * .7); c.lineWidth = .8; c.stroke();
        if (lit > .4) halo(c, bx, by, 8, p.glow, lit * .35); }
    } else if (o.type === 'TEMPERATURE') {
      // Flame-tipped anemone petals flicker with per-instance randomness.
      for (let i = 0; i < g.petals; i++) { const fr = rng(`${o.seed}:${i}`), fl = Math.sin(phase * (2 + fr() * 3) + fr() * TAU) * .5 + .5, len = 18 + fl * 10;
        c.save(); c.rotate(i / g.petals * TAU + Math.sin(phase + i) * .06);
        const q = c.createLinearGradient(0, -8, 0, -8 - len); q.addColorStop(0, p.base); q.addColorStop(1, rgba(p.glow, .85)); c.strokeStyle = q; c.lineWidth = 3.2; c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(Math.sin(phase * 3 + i * 2) * 4, -8 - len * .6, 0, -8 - len); c.stroke(); c.restore(); }
      const ember = ((phase / 3.5) % 1 + 1) % 1; if (ember < .5) { const er = rng(`ember:${o.seed}`), ex = (er() - .5) * 20, ey = -14 - ember * 26; c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = rgba(p.glow, (1 - ember * 2) * .8); c.beginPath(); c.arc(ex, ey, 1.4, 0, TAU); c.fill(); c.restore(); }
    } else if (o.type === 'GREP') {
      // Beam-fan sweeps a slow arc; sed evolve doubles the fan and adds scissor tips.
      const sweep = Math.sin(phase / j.cycle * TAU) * (g.sweep * Math.PI / 180), beams = o.evo ? g.beams * 2 : g.beams;
      for (let i = 0; i < beams; i++) { c.save(); c.rotate(sweep + (i - (beams - 1) / 2) * (o.evo ? .22 : .3));
        const q = c.createLinearGradient(0, -7, 0, -30); q.addColorStop(0, rgba(p.base, .9)); q.addColorStop(1, rgba(p.glow, .25)); c.strokeStyle = q; c.lineWidth = o.evo ? 3 : 5; c.beginPath(); c.moveTo(0, -7); c.lineTo(0, -30); c.stroke();
        if (o.evo) { c.strokeStyle = '#c9ccd4'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-3, -30); c.lineTo(0, -34); c.lineTo(3, -30); c.stroke(); }
        c.restore(); }
      c.fillStyle = p.glow; c.beginPath(); c.arc(0, 0, 2.2, 0, TAU); c.fill();
    } else if (o.type === 'ROUTING') {
      // Needle tracks the neediest plant (caller supplies routeAngle) and the petal it points to brightens.
      const target = o.routeAngle === undefined ? phase / 20 : o.routeAngle;
      c.save(); c.rotate(target); line(c, 0, 3, 0, -22, p.glow, 2); c.fillStyle = p.glow; c.beginPath(); c.arc(0, -22, 1.6, 0, TAU); c.fill(); c.restore();
      const idx = clamp(Math.round(((target % TAU) + TAU) % TAU / TAU * g.petals) % g.petals, 0, g.petals - 1);
      c.save(); c.rotate(idx / g.petals * TAU); c.fillStyle = rgba(p.glow, .8); c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(5, -18, 0, -30); c.quadraticCurveTo(-5, -18, 0, -8); c.fill(); c.restore();
    } else if (o.type === 'SUBAGENT') {
      // Satellites orbit the parent at staggered phases; each fires a tiny spark.
      for (let i = 0; i < g.sats; i++) { const a = phase / j.cycle * TAU * j.direction + i / g.sats * TAU, sx = Math.cos(a) * g.satR, sy = Math.sin(a) * g.satR * .55;
        line(c, 0, 0, sx, sy, rgba(p.base, .35), .8);
        c.fillStyle = p.base; c.beginPath(); c.arc(sx, sy, 4, 0, TAU); c.fill(); c.strokeStyle = rgba(p.glow, .8); c.lineWidth = .8; c.stroke();
        const fire = ((phase / j.cycle + i / g.sats) % 1 + 1) % 1; if (fire < .18) { c.save(); c.globalCompositeOperation = 'lighter'; halo(c, sx, sy, 9, p.glow, (1 - fire / .18) * .5); c.restore(); } }
      c.fillStyle = rgba(p.glow, .9); c.beginPath(); c.arc(0, 0, 3, 0, TAU); c.fill();
    } else if (o.type === 'REFUTE') {
      // Self-checking ring: CoT beads loop back on themselves; pulse runs forward then rebounds.
      const cyc = ((phase / j.clausePeriod) % 1 + 1) % 1, fwd = cyc < .5 ? cyc * 2 : 1 - (cyc - .5) * 2, u = cyc < .5 ? fwd : 1 - fwd;
      for (let i = 0; i < g.beads; i++) { const a = i / g.beads * TAU - Math.PI / 2, bx = Math.cos(a) * 20, by = Math.sin(a) * 20 * .8 - 2;
        const lit = clamp(1 - Math.abs(u - i / g.beads) * g.beads * 1.2, 0, 1);
        c.fillStyle = rgba(p.base, .5 + lit * .5); c.beginPath(); c.arc(bx, by, 3.4 + lit, 0, TAU); c.fill(); c.strokeStyle = rgba(p.glow, .3 + lit * .7); c.lineWidth = .8; c.stroke(); }
      c.strokeStyle = rgba(p.base, .4); c.lineWidth = 1; c.beginPath(); c.ellipse(0, -2, 20, 16, 0, 0, TAU); c.stroke();
    }
    else if (o.type === 'FERN') {
      // One fiddlehead unrolls over the cycle, holds, then furls; unroll = heal pulse.
      const cyc = ((phase / j.unrollPeriod) % 1 + 1) % 1, unroll = cyc < .6 ? cyc / .6 : cyc < .75 ? 1 : 1 - (cyc - .75) / .25;
      const idx = Math.floor(phase / j.unrollPeriod) % g.fronds;
      for (let i = 0; i < g.fronds; i++) { const a = (i - (g.fronds - 1) / 2) * .5, mine = i === idx ? unroll : .35;
        c.save(); c.rotate(a); const L = 30 * mine; c.strokeStyle = i === idx && unroll > .9 ? p.glow : '#5a7a4e'; c.lineWidth = 2;
        c.beginPath(); for (let s = 0; s <= 8; s++) { const su = s / 8, px = Math.sin(su * Math.PI * (1.2 - mine)) * 6 * su, py = -su * L; if (s === 0) c.moveTo(px, 4); else c.lineTo(px, py); } c.stroke();
        if (i === idx) for (let s = 1; s <= 5; s++) { const su = s / 5, px = Math.sin(su * Math.PI * (1.2 - mine)) * 6 * su, py = 4 - su * L; line(c, px, py, px + 4, py - 2, rgba(p.glow, .5), 1); }
        c.restore(); }
      if (unroll > .85 && unroll < 1) halo(c, 0, -20, 14, p.glow, (1 - unroll) * 2 * .3);
    } else if (o.type === 'MOSS') {
      // Boundary breathes; dense stipple is seeded so it is stable across frames.
      const breathe = 1 + Math.sin(phase / j.breathePeriod * TAU) * .03, r = rng(`moss:${o.seed}`);
      c.fillStyle = p.base; for (let i = 0; i < g.stipples; i++) { const a = r() * TAU, d = Math.sqrt(r()) * g.blob; c.fillRect(Math.cos(a) * d * breathe - 1, 2 + Math.sin(a) * d * .45 * breathe - 1, 2, 2); }
      c.strokeStyle = rgba(p.glow, .35); c.lineWidth = 1; c.beginPath(); c.ellipse(0, 2, g.blob * breathe, g.blob * .45 * breathe, 0, 0, TAU); c.stroke();
    } else if (o.type === 'ROCK') {
      // Lichen patches brighten one at a time (crust thickening); rock never moves.
      const r = rng(`lichen:${g.lichen}`), hot = Math.floor(phase / 6) % g.lichen;
      for (let i = 0; i < g.lichen; i++) { const a = r() * TAU, d = 6 + r() * 10, lx = Math.cos(a) * d, ly = Math.sin(a) * d * .6, glow = i === hot ? .5 + Math.sin((phase / 6 % 1) * Math.PI) * .4 : 0;
        if (glow > 0) halo(c, lx, ly, 5, i % 2 ? '#d6b0d6' : '#8ac9a8', glow * .5); }
    } else if (o.type === 'TREE') {
      // Canopy blobs breathe at staggered phases; occasional falling leaf (cosmetic).
      for (let i = 0; i < g.blobs; i++) { const bx = (i - (g.blobs - 1) / 2) * 14, by = -26 - (i % 2) * 8, br = g.canopy * .55 * (1 + Math.sin(phase / j.breathePeriod * TAU + i * 2.1) * .05);
        c.fillStyle = rgba(p.base, .85); c.beginPath(); c.arc(bx, by, br, 0, TAU); c.fill(); c.strokeStyle = rgba(p.glow, .5); c.lineWidth = .8; c.stroke(); }
      const leafT = ((phase / j.clausePeriod) % 1 + 1) % 1; if (leafT > .8) { const fall = (leafT - .8) / .2; c.fillStyle = rgba(p.glow, (1 - fall) * .8); c.save(); c.translate(Math.sin(fall * 6) * 8, -30 + fall * 34); c.rotate(fall * 4); c.beginPath(); c.ellipse(0, 0, 3, 1.5, 0, 0, TAU); c.fill(); c.restore(); }
    } else if (o.type === 'VINE') {
      // Self-standing strand pulse (climbing form is handled in drawPlant world-space).
      const u = ((phase / j.climbPeriod) % 1 + 1) % 1;
      const vx = 2 * (1 - u) * u * 8, vy = (1 - u) * (1 - u) * 8 + 2 * (1 - u) * u * -8 + u * u * -26;
      c.save(); c.globalCompositeOperation = 'lighter'; halo(c, vx, vy, 6, p.glow, .5); c.restore();
    }
  }
  /** Draw one plant; no state mutation, timers, or particle ownership.
    * @param {CanvasRenderingContext2D} ctx Target canvas context.
    * @param {Object} options
    * @param {'PROMPT'|'GROUNDING'|'RETRIEVAL'|'TOOLCALL'|'CHAIN'|'TEMPERATURE'|'GREP'|'ROUTING'|'SUBAGENT'|'REFUTE'|'FERN'|'MOSS'|'ROCK'|'TREE'|'VINE'} options.type Plant species. Legacy keys ANSWER/DOC/AUTOMATION/POLICY are aliases (see ALIAS).
    * @param {number|string} options.stage 0..4, or seed/sprout/growing/mature/harvest.
    * @param {number|string} options.seed Stable birth seed; defaults to 1.
    * @param {number|string} options.lineage 0..3 or family name; defaults Anthropic.
    * @param {number} options.tier 1..3; glow multiplier .8/1/1.3 (default 1).
    * @param {number} options.x Root world x in logical canvas pixels.
    * @param {number} options.y Root world y in logical canvas pixels.
    * @param {number} options.t Shared animation clock IN SECONDS, not rAF milliseconds.
    * @param {number} [options.scale=1] Additional display scale; jitter applies too.
    * @param {number} [options.glow=1] Glow strength (e.g. 1.3 at dusk, 0 in low LOD).
    * @param {number} [options.jobPeriod=7] Tool Call cycle length, seconds (>3.4).
    * @param {number} [options.harvestT=0] Harvest age, seconds; independent of t.
    * @param {boolean} [options.evo=false] Evolve variant: RETRIEVAL gains a Knowledge
    *   Base book-plinth; GREP doubles its beam-fan and gains scissor tips (sed).
    *   Overlay delta only — adds no cache entries.
    * @param {{x:number,y:number}} [options.climbTarget] VINE only: canopy anchor of the
    *   tree being climbed, in the SAME world space as x/y (canvas coordinates, not
    *   offsets). Without it the vine draws a short self-standing strand.
    * @param {number} [options.routeAngle] ROUTING only: world angle (radians) toward the
    *   neediest plant; the needle tracks it and the pointed petal brightens.
    */
  function drawPlant(ctx, options) {
    const o = Object.assign({}, options), n = normalize(o); o.type = n.type; const { g, p, canvas } = getCache(n.type, n.stage, n.j.variant, n.li), j = n.j, t = o.t || 0;
    const noSway = STRUCTURAL.indexOf(n.type) >= 0 || n.type === 'REFUTE';
    ctx.save(); ctx.translate(o.x || 0, o.y || 0); const scale = (o.scale === undefined ? 1 : o.scale) * j.scale; ctx.scale(scale, scale);
    if (!noSway) ctx.rotate(Math.sin(t * j.speed * TAU / (n.type === 'REFUTE' ? 6 : 2.2) + j.phase) * (n.type === 'REFUTE' ? .5 : 3) * Math.PI / 180);
    ctx.save(); const glowStrength = clamp(([.8, 1, 1.3][clamp((o.tier || 1) - 1, 0, 2)]) * (o.glow === undefined ? 1 : o.glow), 0, 2), inheritedAlpha = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = inheritedAlpha * Math.min(1, glowStrength); ctx.drawImage(canvas, 0, 0, W * DPR, H * DPR, -W / 2, -137, W, H); if (glowStrength > 1) { ctx.globalAlpha = inheritedAlpha * (glowStrength - 1); ctx.drawImage(canvas, 0, 0, W * DPR, H * DPR, -W / 2, -137, W, H); } ctx.restore();
    ctx.drawImage(canvas, 0, H * DPR, W * DPR, H * DPR, -W / 2, -137, W, H);
    if (n.type === 'VINE' && o.climbTarget && n.stage > 0) drawClimb(ctx, o, g, p, j, t, scale);
    if (n.stage > 0) overlays(ctx, o, g, p, j, t);
    ctx.restore();
    if (n.stage === 4) harvestFlare(ctx, { type: n.type, x: o.x, y: (o.y || 0) + g.cy * scale, t: o.harvestT || 0, seed: o.seed, scale });
  }
  /** Cached-only draw for plants past the 12-plant live-draw gate: stamps the
    * pre-rendered glow + base halves at (x,y), no sway, no overlays. Positional
    * args and a per-seed params memo keep it allocation-free once warm. */
  const stampJ = new Map();
  function stampPlant(ctx, type, stage, seed, lineage, x, y, scale) {
    let ty = type; if (!COLORS[ty]) { ty = String(type || 'PROMPT').toUpperCase(); if (ALIAS[ty]) ty = ALIAS[ty]; if (!COLORS[ty]) return; } else if (ALIAS[ty]) ty = ALIAS[ty];
    const st = clamp(stage | 0, 0, 4), li = clamp(lineage | 0, 0, 3), sd = seed === undefined ? 1 : seed; let j = stampJ.get(sd); if (!j) { j = plantParams(sd); stampJ.set(sd, j); }
    const canvas = getCache(ty, st, j.variant, li).canvas, k = (scale === undefined ? 1 : scale) * j.scale;
    ctx.save(); ctx.translate(x || 0, y || 0); ctx.scale(k, k); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(canvas, 0, 0, W * DPR, H * DPR, -W / 2, -137, W, H); ctx.restore(); ctx.drawImage(canvas, 0, H * DPR, W * DPR, H * DPR, -W / 2, -137, W, H); ctx.restore();
  }
  /** VINE climbing strand: live bezier root->canopy in WORLD space (drawn before the
    * overlays translate, so coordinates are the caller's canvas space). Leaf pairs are
    * stamped along the curve; a growth pulse climbs root->canopy every climbPeriod s.
    */
  function drawClimb(ctx, o, g, p, j, t, scale) {
    const ax = 0, ay = 0, bx = (o.climbTarget.x - (o.x || 0)) / scale, by = (o.climbTarget.y - (o.y || 0)) / scale;
    const cx = (ax + bx) / 2 + 18 * (bx < 0 ? 1 : -1), cy = Math.min(ay, by) - 12;
    ctx.strokeStyle = p.base; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(cx, cy, bx, by); ctx.stroke();
    const bez = u => ({ x: (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * cx + u * u * bx, y: (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * cy + u * u * by });
    for (let i = 0; i < g.leafPairs; i++) { const q = bez((i + .5) / g.leafPairs), a = Math.atan2(q.y - bez(i / g.leafPairs).y, q.x - bez(i / g.leafPairs).x);
      ctx.fillStyle = p.base; ctx.beginPath(); ctx.ellipse(q.x - 4, q.y, 3.4, 1.7, a - .6, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(q.x + 4, q.y, 3.4, 1.7, a + .6, 0, TAU); ctx.fill(); }
    const u = ((t * j.speed + j.phase / TAU * j.climbPeriod) / j.climbPeriod % 1 + 1) % 1, q = bez(u);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; halo(ctx, q.x, q.y, 7, p.glow, .55);
    const pop = ((t * j.speed + j.phase / TAU * j.climbPeriod) / j.climbPeriod * g.leafPairs % 1 + 1) % 1, pi = Math.floor(u * g.leafPairs);
    if (pop < .3) { const pq = bez((pi + .5) / g.leafPairs); halo(ctx, pq.x, pq.y, 5, p.glow, (1 - pop / .3) * .5); }
    ctx.restore();
  }
  /** Live-draw one fauna creature (never cached; few instances, cheap).
    * @param {CanvasRenderingContext2D} ctx Target canvas context.
    * @param {Object} o
    * @param {'bird'|'squirrel'|'chipmunk'|'deer'|'rabbit'} o.species Fauna species.
    * @param {number} o.x World x (feet/ground contact point) in canvas pixels.
    * @param {number} o.y World y (ground line) in canvas pixels.
    * @param {number} o.t Shared animation clock in SECONDS.
    * @param {number} [o.facing=1] 1 rightward, -1 leftward.
    * @param {'walk'|'rest'|'act'} [o.state='walk'] Gait state; 'act' fires the
    *   species signature (songbird chirp rings, squirrel deposit, chipmunk dig
    *   puff, deer graze head-bob, rabbit nibble leaf-particle).
    * @param {number|string} [o.seed=1] Stable per-instance seed for gait phase.
    */
  function drawFauna(ctx, o) {
    const sp = String(o.species || 'bird'), t = o.t || 0, f = o.facing === -1 ? -1 : 1, st = o.state || 'walk', j = plantParams(o.seed === undefined ? 1 : o.seed);
    const ph = t * j.speed * 4 + j.phase, step = Math.sin(ph), step2 = Math.sin(ph + Math.PI), gait = st === 'walk' ? 1 : 0;
    ctx.save(); ctx.translate(o.x || 0, o.y || 0); ctx.scale(f, 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (sp === 'bird') {
      const hop = st === 'walk' ? Math.abs(Math.sin(ph)) * -3 : 0, flap = st === 'act' ? Math.sin(t * 14) * 4 : 0;
      ctx.translate(0, hop - 4);
      ctx.fillStyle = '#d9a23a'; ctx.beginPath(); ctx.ellipse(0, 0, 4, 3, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-3, 0); ctx.quadraticCurveTo(-6, -2 + flap, -8, -1 + flap); ctx.quadraticCurveTo(-5, 1, -3, 1); ctx.fill();
      ctx.fillStyle = '#e8c98a'; ctx.beginPath(); ctx.arc(3.4, -2, 2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d9a23a'; ctx.beginPath(); ctx.moveTo(5, -2); ctx.lineTo(7.5, -1.4); ctx.lineTo(5, -.8); ctx.fill();
      ctx.fillStyle = '#1d1a26'; ctx.fillRect(3.8, -2.6, .8, .8);
      line(ctx, -1, 2.6, -1 + gait * step * 1.4, 4.4, '#8a6a3a', 1); line(ctx, 1, 2.6, 1 + gait * step2 * 1.4, 4.4, '#8a6a3a', 1);
      if (st === 'act') for (let i = 0; i < 3; i++) { const u = ((t * 1.2 + i * .33) % 1 + 1) % 1; ctx.strokeStyle = rgba('#a8e4ff', (1 - u) * .7); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(4, -4, 3 + u * 9, 0, TAU); ctx.stroke();
        const ny = -6 - u * 5 - i * 1.5; ctx.fillStyle = rgba('#a8e4ff', (1 - u) * .8); ctx.beginPath(); ctx.arc(4 + (i - 1) * 2.4, ny, .9, 0, TAU); ctx.fill(); }
    } else if (sp === 'squirrel') {
      const bob = st === 'walk' ? Math.abs(Math.sin(ph)) * -1.2 : 0; ctx.translate(0, bob);
      ctx.fillStyle = '#8a5a3a'; ctx.beginPath(); ctx.ellipse(0, -4, 5, 3.6, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = st === 'rest' ? '#a8764a' : '#8a5a3a'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(-4, -5); ctx.quadraticCurveTo(-8, -8 + (st === 'rest' ? Math.sin(t * 6) * 2.5 : Math.sin(ph) * 1), -9, -3); ctx.stroke();
      ctx.fillStyle = '#a8764a'; ctx.beginPath(); ctx.arc(4.6, -5.4, 2.4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1a26'; ctx.fillRect(5.4, -6, .7, .7); line(ctx, 6.6, -5.4, 8, -5, '#1d1a26', .8);
      ctx.fillStyle = '#8a5a3a'; ctx.beginPath(); ctx.ellipse(-1, -7.5, 2.6, 1.6, -.4, 0, TAU); ctx.fill();
      line(ctx, -2, -.6, -2 + gait * step * 1.6, 1.4, '#6a4530', 1.2); line(ctx, 2, -.6, 2 + gait * step2 * 1.6, 1.4, '#6a4530', 1.2);
      if (st === 'act') { ctx.fillStyle = '#b9e4a8'; ctx.beginPath(); ctx.arc(8, -4.4, 1.4, 0, TAU); ctx.fill(); halo(ctx, 8, -4.4, 5, '#b9e4a8', .4); }
    } else if (sp === 'chipmunk') {
      const dart = st === 'walk' ? Math.sin(ph) * 1.6 : 0; ctx.translate(dart * .4, st === 'walk' ? Math.abs(Math.sin(ph)) * -.8 : 0);
      ctx.fillStyle = '#b07a4a'; ctx.beginPath(); ctx.ellipse(0, -3, 4.4, 3, 0, 0, TAU); ctx.fill();
      line(ctx, -3.4, -3.4, 3.4, -3.4, '#6a4530', 1.1); line(ctx, -3, -4.6, 3, -4.6, '#6a4530', .8);
      ctx.fillStyle = '#c98a5a'; ctx.beginPath(); ctx.arc(3.8, -3.6, 2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1a26'; ctx.fillRect(4.4, -4.2, .7, .7); line(ctx, 5.4, -3.6, 6.6, -3.3, '#1d1a26', .7);
      ctx.fillStyle = '#b07a4a'; ctx.beginPath(); ctx.ellipse(-1.4, -6.4, 1.8, 1.1, -.3, 0, TAU); ctx.fill();
      line(ctx, -1.6, -.2, -1.6 + gait * step * 1.4, 1.2, '#8a5a3a', 1); line(ctx, 1.6, -.2, 1.6 + gait * step2 * 1.4, 1.2, '#8a5a3a', 1);
      if (st === 'act') { const u = ((t * 1.5) % 1 + 1) % 1; ctx.fillStyle = rgba('#9ac97f', (1 - u) * .6); for (let i = 0; i < 4; i++) ctx.fillRect(-3 + i * 2, -1 - u * 6, 1.4, 1.4); ctx.fillStyle = '#d9a23a'; ctx.beginPath(); ctx.arc(0, -2 - u * 4, 1.2, 0, TAU); ctx.fill(); }
    } else if (sp === 'deer') {
      const graze = st === 'act' ? Math.max(0, Math.sin(t * 1.4)) * 5 : 0, bob = st === 'walk' ? Math.abs(Math.sin(ph)) * -1 : 0; ctx.translate(0, bob);
      ctx.strokeStyle = '#7a6a5a'; ctx.lineWidth = 1.6;
      line(ctx, -4, -8, -4 + gait * step * 2, 0, '#7a6a5a', 1.6); line(ctx, 4, -8, 4 + gait * step2 * 2, 0, '#7a6a5a', 1.6);
      ctx.fillStyle = '#a8846a'; ctx.beginPath(); ctx.ellipse(0, -10, 6.5, 4, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a8846a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(5, -11); ctx.quadraticCurveTo(9, -14 + graze, 10, -10 + graze * 1.6); ctx.stroke();
      ctx.fillStyle = '#a8846a'; ctx.beginPath(); ctx.ellipse(10, -9.5 + graze * 1.6, 2.2, 1.5, .3, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#8a7050'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(8.5, -13 + graze); ctx.lineTo(9.5, -16 + graze); ctx.moveTo(10, -13 + graze); ctx.lineTo(10.5, -16.5 + graze); ctx.stroke();
      ctx.fillStyle = '#e8dcc8'; ctx.beginPath(); ctx.ellipse(-2, -12.5, 2.4, 1.6, -.3, 0, TAU); ctx.fill();
    } else { // rabbit
      const hop = st === 'walk' ? Math.abs(Math.sin(ph * 1.3)) * -3.5 : 0, twitch = st === 'rest' ? Math.sin(t * 9) * .25 : 0; ctx.translate(0, hop);
      ctx.fillStyle = '#c9c4c0'; ctx.beginPath(); ctx.ellipse(0, -3.5, 4.6, 3.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(3.6, -4.4, 2.1, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1a26'; ctx.fillRect(4.2, -5, .7, .7);
      ctx.fillStyle = '#c9c4c0'; ctx.save(); ctx.translate(3, -6.4); ctx.rotate(-.3 + twitch); ctx.beginPath(); ctx.ellipse(0, -2.6, 1, 3, 0, 0, TAU); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-1.4, -6.8, 1.6, 0, TAU); ctx.fill();
      line(ctx, -2, -.4, -2 + gait * step * 1.2, 1, '#a8a09c', 1.4); line(ctx, 2, -.4, 2 + gait * step2 * 1.2, 1, '#a8a09c', 1.4);
      if (st === 'act') { const u = ((t * .8) % 1 + 1) % 1; ctx.fillStyle = rgba('#b9e4a8', (1 - u) * .8); ctx.save(); ctx.translate(6 + u * 5, -5 - u * 3); ctx.rotate(u * 3); ctx.beginPath(); ctx.ellipse(0, 0, 2, 1, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    }
    ctx.restore();
  }
  /** Return deterministic particles; caller stores them and supplies age to drawBurst.
    * @param {Object} o x,y origin; seed stable RNG seed; count (default 10);
    * color CSS hex; speed pixels/sec (default 44); life seconds (default 1.5).
    */
  function burst(o = {}) { const r = rng(o.seed === undefined ? 1 : o.seed), out = []; for (let i = 0; i < (o.count === undefined ? 10 : o.count); i++) { const a = r() * TAU, s = (o.speed || 44) * (.4 + r() * .6); out.push({ x: o.x || 0, y: o.y || 0, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 12, life: o.life || 1.5, color: o.color || '#b9b0ff', size: 1 + r() * 1.8 }); } return out; }
  /** @param {Object} o particles from burst/spawnSpark; t = age in seconds. */
  function drawBurst(ctx, o) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (const p of o.particles) { if (o.t < 0 || o.t >= p.life) continue; ctx.globalAlpha = (1 - o.t / p.life); ctx.fillStyle = p.color; const x = p.x + p.vx * o.t, y = p.y + p.vy * o.t + 10 * o.t * o.t; ctx.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size); } ctx.restore(); }
  /** @param {Object} o type, x, y, t (age 0..1.5 seconds), seed, scale (optional). */
  function harvestFlare(ctx, o) { const t = o.t || 0; if (t < 0 || t >= 1.5) return; const p = COLORS[String(o.type || 'PROMPT').toUpperCase()] || COLORS.PROMPT; ctx.save(); ctx.translate(o.x || 0, o.y || 0); ctx.scale(o.scale || 1, o.scale || 1); ctx.globalCompositeOperation = 'lighter'; if (t < .6) { halo(ctx, 0, 0, 12 + 65 * t, p[1], (1 - t / .6) * .65); ctx.strokeStyle = rgba(p[1], (1 - t / .6) * .8); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 5 + t * 65, 0, TAU); ctx.stroke(); } drawBurst(ctx, { particles: burst({ seed: o.seed, color: p[1] }), t }); ctx.restore(); }
  /** Retrieval beam. Options object preferred; positional form is also supported.
    * @param {Object} o from/to {x,y}; t pulse age/phase in seconds; color hex
    * (default violet); alpha 0..1; bend signed curve lift (default 35).
    */
  function drawThread(ctx, o, to, t, color) { if (to) o = { from: o, to, t, color }; const a = o.from, b = o.to, u = ((o.t || 0) % 1 + 1) % 1, bend = o.bend === undefined ? 35 : o.bend, cx = (a.x + b.x) / 2, cy = Math.min(a.y, b.y) - bend; ctx.save(); ctx.globalAlpha *= o.alpha === undefined ? 1 : o.alpha; ctx.strokeStyle = rgba(o.color || '#b9b0ff', .32); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy, b.x, b.y); ctx.stroke(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const v = u - i * .015; if (v < 0) continue; const x = (1 - v) ** 2 * a.x + 2 * (1 - v) * v * cx + v * v * b.x, y = (1 - v) ** 2 * a.y + 2 * (1 - v) * v * cy + v * v * b.y; ctx.fillStyle = rgba(o.color || '#b9b0ff', (1 - i / 9) * .9); ctx.beginPath(); ctx.arc(x, y, i ? 1 : 2, 0, TAU); ctx.fill(); } ctx.restore(); }
  global.Flora = Object.freeze({ TYPES, STAGES, STAGE_NAMES: Object.freeze(STAGE_NAMES.slice()), LINEAGES, ALIAS, FLOWERS: Object.freeze(FLOWERS.slice()), STRUCTURAL: Object.freeze(STRUCTURAL.slice()), plantParams, drawPlant, stampPlant, drawFauna, harvestFlare, drawThread, burst, spawnSpark: burst, drawBurst, warm, cacheStats: () => ({ built: caches.size, total: 15 * 5 * 3 * 4, pending: pending.size }) });
})(typeof window === 'undefined' ? globalThis : window);


// ---- lineage.js ----
/* Hatzfarm — lineage system (Milestones 3–4; PLAN.md §2 pivot, §4 + §5).
 *
 * Standalone, dependency-free module. Load AFTER flora.js and BEFORE the inline
 * game script:  <script src="flora.js"></script><script src="lineage.js"></script>
 *
 * INTEGRATION POINTS (the only places the game should call into this file):
 *   1. Lineage.tierGate(gardenLevel) — lineage pick availability
 *      (Family at start, Model at LV 8, Frontier at LV 20).
 *   2. Lineage.modsFor(plant) — per-plant resolved stat modifiers + family
 *      growth style; apply on growth ticks, harvest XP, job cadence,
 *      visitor draw, decor aura radius, upgrade-card offers.
 *   3. Lineage.automodelCancel(plant, automodelLevel) — cons to strike
 *      through in tooltips (M3 acceptance test).
 *   4. Lineage.maybeVolunteerSprout(rng) — call once per space-cycle per
 *      Open-weight AUTOMATION plant; returns null or a sprout descriptor
 *      {type:'AUTOMATION', scale:.7, lineage:'Open-weight'}. Draw it with
 *      Flora.drawPlant({..., scale:.7}) — flora.js already hue-rotates
 *      Open-weight lineage sprites, so no extra tint work is needed.
 *   5. Lineage.hatz / Lineage.HATZ_LV / Lineage.hatzDue(...) — Hatz harness
 *      grants (all four abilities at Lv1 on garden LV 5; one raised to Lv2
 *      at LV 12/20/30/40).
 *   6. Rendering: pass {lineage, tier} through to Flora.drawPlant; use
 *      Flora.drawThread for retrieval threads and Flora.burst for job
 *      sparks — those primitives already exist in flora.js and are NOT
 *      duplicated here.
 *   7. Lineage.ABILITIES / Lineage.bonusFor(plant) — the 10 ability
 *      flowers (PLAN §2 pivot table) and their mature ecosystem-bonus
 *      magnitudes scaled through the M()/modsFor pipeline (M4 acceptance
 *      test: the same ability under two different models yields different
 *      numbers).
 *   8. Lineage.evoFor(plant) — null | {ability, into} when a RETRIEVAL or
 *      GREP flower reaches level 5 (promptstorm evo semantics).
 *   9. Lineage.STRUCTURAL — the 5 structural-flora passive definitions
 *      (fern/moss/rock/tree/vine) with base effect numbers.
 *  10. Lineage.faunaAttraction(ctx) — pure spawn-weight function for the
 *      5 fauna species from {score, visitorDraw, matureCount, ...}.
 *
 * This file is owned by the M3/M4-lineage worker. index.html, flora.js and
 * flora-test.html are owned by the M2/flora workers.
 */
(function (global) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- model lineage (fictional game names; no real benchmark claims) ----------
  // VERBATIM port from games/promptstorm/index.html (PLAN.md §4: "Port the
  // schema verbatim"). Fields: tier/family/name/sub/ico/lore/joke/pros/
  // cons[{t,m}]/mods{}/hook. Stat keys keep their promptstorm names; the
  // garden meaning of each key is the REMAP table below.
  const LINEAGE=[
    {id:'anthropic',tier:1,name:'Anthropic',sub:'Constitutional · Defense',ico:'🧭',lore:'Trained against a written constitution. Values first, velocity second.',joke:'Will politely decline to die.',pros:['+25 max HP','10% damage reduction','+10% Grounding damage'],cons:[{t:'−8% move speed',m:{speed:-.08}},{t:'−10% damage',m:{dmg:-.1}}],mods:{maxhp:25,dr:.1,orbit:.1}},
    {id:'openai',tier:1,name:'OpenAI',sub:'Scale · Attack',ico:'📈',lore:'Bet on scale, then bet on it again.',joke:'Ships first, reads the docs later.',pros:['+15% damage','−10% cooldowns'],cons:[{t:'−10% pickup radius',m:{magnet:-.1}},{t:'−10 max HP',m:{maxhp:-10}}],mods:{dmg:.15,cd:-.1}},
    {id:'open',tier:1,name:'Open-weight',sub:'Community · Speed',ico:'🧩',lore:'Weights on the internet and a thousand forks by Friday.',joke:'Free as in weights. Some assembly required.',pros:['+15% move speed','4 upgrade cards per level'],cons:[{t:'−15 max HP',m:{maxhp:-15}},{t:'−10% damage',m:{dmg:-.1}}],mods:{speed:.15,cards:1}},
    {id:'google',tier:1,name:'Google',sub:'Search · Growth',ico:'🔍',lore:'Indexed everything first, then started learning from it.',joke:'Invented the transformer. Still in beta.',pros:['+20% XP from tokens','Each level-up heals 10 HP'],cons:[{t:'−10% damage',m:{dmg:-.1}},{t:'−10 max HP',m:{maxhp:-10}}],mods:{xp:.2},hook:'google'},
    {id:'haiku',tier:2,family:'anthropic',name:'Haiku',ico:'🍃',lore:'Small and quick. Says it in seventeen syllables.',joke:'Brief. Calm. Unhurt.',pros:['Grace: 1.2s invulnerable after each hit','+20% max HP'],cons:[{t:'−20% damage',m:{dmg:-.2}},{t:'−15% pickup radius',m:{magnet:-.15}}],mods:{hpPct:.2},hook:'haiku'},
    {id:'sonnet',tier:2,family:'anthropic',name:'Sonnet',ico:'🎼',lore:'Balanced and dependable. Fourteen lines of competence.',joke:'The one everyone actually uses.',pros:['+1 level to every ability you own','15% damage reduction'],cons:[{t:'−10% damage',m:{dmg:-.1}},{t:'−10% move speed',m:{speed:-.1}}],mods:{dr:.15},hook:'sonnet'},
    {id:'opus',tier:2,family:'anthropic',name:'Opus',ico:'🎻',lore:'The big one. Built like a data centre, with the bill to match.',joke:'Magnificent. Also, have you seen the bill?',pros:['+60 max HP','25% damage reduction'],cons:[{t:'−25% move speed',m:{speed:-.25}},{t:'+20% cooldowns',m:{cd:.2}}],mods:{maxhp:60,dr:.25}},
    {id:'luna',tier:2,family:'openai',name:'Luna',ico:'🌙',lore:'A fictional lightweight model. Low latency, rapid fire.',joke:'Light footprint, many hits.',pros:['−25% cooldowns','+15% area'],cons:[{t:'−20% max HP',m:{hpPct:-.2}},{t:'−15% pickup radius',m:{magnet:-.15}}],mods:{cd:-.25,area:.15}},
    {id:'terra',tier:2,family:'openai',name:'Terra',ico:'🌍',lore:'A fictional heavyweight model. Every token lands like a meteor.',joke:'Grounded. Then cratered.',pros:['+80% damage','+30% area'],cons:[{t:'−25% move speed',m:{speed:-.25}},{t:'+25% cooldowns',m:{cd:.25}}],mods:{dmg:.8,area:.3}},
    {id:'sol',tier:2,family:'openai',name:'Sol',ico:'☀️',lore:'A fictional high-temperature model. Bright, loud, slightly scorched.',joke:'Runs hot. Ask the data centre.',pros:['+2 Temperature levels','Temperature damage ×3','+10% damage'],cons:[{t:'Overheat: lose 1 HP/s',hk:'overheat'},{t:'−15% max HP',m:{hpPct:-.15}}],mods:{dmg:.1},hook:'sol'},
    {id:'qwen',tier:2,family:'open',name:'Qwen',ico:'🐉',lore:'A generalist with a very large phrasebook.',joke:'Knows a little about everything, in 119 languages.',pros:['+30% move speed','7 ability slots instead of 5'],cons:[{t:'−20% damage',m:{dmg:-.2}},{t:'−15% max HP',m:{hpPct:-.15}}],mods:{speed:.3,slots:2}},
    {id:'minimax',tier:2,family:'open',name:'MiniMax',ico:'⚡',lore:'Minimum parameters awake, maximum tool calls out.',joke:'Does the most with the least. Bills accordingly.',pros:['+15% move speed','Tool Call fires twice','Enemies drop 2× tokens'],cons:[{t:'Prompt cooldown +40%',m:{boltcd:.4}},{t:'−15 max HP',m:{maxhp:-15}}],mods:{speed:.15},hook:'minimax'},
    {id:'deepseek',tier:2,family:'open',name:'DeepSeek',ico:'🐋',lore:'Many specialists, only a few awake at once.',joke:'Mixture of experts. Mostly the cheap ones.',pros:['+20% move speed','Every 20s one ability becomes the expert: 3× damage'],cons:[{t:'Other abilities −20% damage',m:{rest:-.2}},{t:'−10% area',m:{area:-.1}}],mods:{speed:.2},hook:'deepseek'},
    {id:'gemma',tier:2,family:'google',name:'Gemma',ico:'💎',lore:'Small open weights from a very large lab.',joke:'Fits on a laptop. Learns like a server farm.',pros:['+35% XP from tokens','+25% pickup radius'],cons:[{t:'−20% max HP',m:{hpPct:-.2}},{t:'−15% damage',m:{dmg:-.15}}],mods:{xp:.35,magnet:.25}},
    {id:'carbon',tier:2,family:'google',name:'Carbon',ico:'⚫',lore:'A fictional model that bonds to anything. Every lesson sticks.',joke:'Four bonds per atom. One bonus pick per four levels.',pros:['+15% XP from tokens','Every 4th level-up grants a bonus upgrade pick'],cons:[{t:'+15% cooldowns',m:{cd:.15}},{t:'−10% move speed',m:{speed:-.1}}],mods:{xp:.15},hook:'carbon'},
    {id:'argon',tier:2,family:'google',name:'Argon',ico:'🟣',lore:'A fictional inert model. Says little, absorbs everything.',joke:'Noble. Unreactive. Quietly compounding.',pros:['Compounding: +2% XP from tokens per level reached (max +60%)','+10% area'],cons:[{t:'−20% damage',m:{dmg:-.2}},{t:'−15% pickup radius',m:{magnet:-.15}}],mods:{area:.1},hook:'argon'},
    {id:'fable',tier:3,native:'anthropic',name:'Fable',ico:'📖',lore:'A fictional frontier model that writes the ending first.',joke:'Every enemy has a redemption arc.',pros:['+20% all stats','15% damage reduction','Narrative: a story-ring pulse; threats it finishes fight for you for 5s'],cons:[],mods:{all:.2,dr:.15},hook:'fable'},
    {id:'astra',tier:3,native:'openai',name:'Astra',ico:'✨',lore:'A fictional frontier model with a very long throw.',joke:'Aim for the stars. Hit everything.',pros:['+25% all stats','+20% damage','Starfall: stars strike every threat on screen every 8s'],cons:[],mods:{all:.25,dmg:.2},hook:'astra'},
    {id:'glm',tier:3,native:'open',name:'GLM',ico:'🌌',lore:'A fictional frontier model that reads the whole repo before you finish the sentence.',joke:'General Language Model. Specific about winning.',pros:['+25% move speed','+50% pickup radius','+2 upgrade slots (1 ability, 1 passive)','Long Context: +0.1% damage per token collected'],cons:[],mods:{speed:.25,magnet:.5,slots:1,pslots:1},hook:'glm'},
    {id:'neon',tier:3,native:'google',name:'Neon',ico:'💡',lore:'A fictional frontier model that lights up every time it learns.',joke:'Glows brighter with every level. Hard to look at by LV 40.',pros:['+20% all stats','+40% XP from tokens','Level Flash: every level-up blasts every threat on screen'],cons:[],mods:{all:.2,xp:.4},hook:'neon'},
  ];
  const FAM_COL={anthropic:'#e0875a',openai:'#4fb3e8',open:'#3f9b5c',google:'#d65ad6'};
  const LIN=id=>LINEAGE.find(l=>l.id===id), TIERS={1:{name:'Family'},2:{name:'Model',lv:8},3:{name:'Frontier',lv:20}};
  const ALL=['dmg','area','speed','magnet','hpPct'];

  // ---------- M(k) aggregator (VERBATIM logic; state accessors adapted) ----------
  // promptstorm's M reads the player object S (S.mc memo, S.lin picks,
  // S.native, hzl('automodel')). This port keeps the aggregation identical
  // but takes those from an explicit context so the module is standalone:
  //   ctx = {lin:[lineage ids, family › model › frontier], native:boolean,
  //          automodel:0..2, mc:{} memo cache}
  // Lineage.M(k) uses the garden-wide default context (see setContext);
  // Lineage.M(k, ctx) aggregates any explicit chain. Memo cache lives on
  // ctx.mc exactly as it lived on S.mc.
  let DEFAULT_CTX = { lin: [], native: false, automodel: 0, mc: {} };
  function setContext(o) {
    o = o || {};
    DEFAULT_CTX = {
      lin: Array.isArray(o.lin) ? o.lin.map(id => String(id).toLowerCase()) : [],
      native: !!o.native,
      automodel: clamp(o.automodel | 0, 0, 2),
      mc: {}
    };
    return DEFAULT_CTX;
  }
  const conOff = (L, i, ctx) => i < ((ctx && ctx.automodel) || 0);
  function M(k, ctx) {
    ctx = ctx || DEFAULT_CTX;
    if (k in ctx.mc) return ctx.mc[k];
    let s = 0;
    for (const id of ctx.lin) {
      const L = LIN(id), m = L.mods;
      let v = m[k] || 0;
      if (m.all) { if (ALL.includes(k)) v += m.all; if (k === 'cd') v -= m.all }
      L.cons.forEach((c, i) => { if (!conOff(L, i, ctx) && c.m && c.m[k]) v += c.m[k] * (L.tier === 2 && ctx.native ? .5 : 1) });
      s += v
    }
    return ctx.mc[k] = s
  }

  // ---------- stat remap (PLAN.md §4) ----------
  // promptstorm stat → garden meaning. Several sources fold into one garden
  // stat (boltcd→jobInterval; slots/pslots→cards).
  const REMAP = Object.freeze([
    { src: 'dmg',    dst: 'growth',         label: 'growth speed' },
    { src: 'maxhp',  dst: 'resilienceFlat', label: 'resilience points (pest resistance, untended endurance)' },
    { src: 'hpPct',  dst: 'resiliencePct',  label: 'resilience (fraction)' },
    { src: 'magnet', dst: 'visitorDraw',    label: 'visitor draw' },
    { src: 'cd',     dst: 'jobInterval',    label: 'routine-job interval (negative = faster)' },
    { src: 'boltcd', dst: 'jobInterval',    label: 'routine-job interval' },
    { src: 'speed',  dst: 'tendRate',       label: 'job walk speed / tend rate' },
    { src: 'xp',     dst: 'xp',             label: 'XP from harvests' },
    { src: 'area',   dst: 'aura',           label: 'decor aura radius' },
    { src: 'cards',  dst: 'cards',          label: 'upgrade-card offers per level-up' },
    { src: 'slots',  dst: 'cards',          label: 'upgrade-card offers' },
    { src: 'pslots', dst: 'cards',          label: 'upgrade-card offers' },
    { src: 'dr',     dst: 'pestResist',     label: 'pest growth-drain resistance' },
    { src: 'rest',   dst: 'rest',           label: 'growth of non-expert spaces while a DeepSeek expert window is active' },
  ]);

  // ---------- family growth styles (PLAN.md §4, data-driven) ----------
  // style keys the game interprets:
  //   growthMult  — multiplier on base growth rate
  //   sproutMult  — multiplier on growth during the seed/sprout stages
  //   resilienceMult — multiplier on pest growth-drain and untended endurance
  //   selfHeal    — tended plants recover growth ticks previously drunk by pests
  //   yieldMult   — multiplier on harvest token/XP yield
  //   feeder      — heavy feeder: pauses sooner when untended, drains the
  //                 Attention pool faster when tended
  //   volunteerChance — per-space-cycle chance an AUTOMATION plant forks a
  //                 volunteer sprout (×0.7 scale, hue-rotated by flora.js)
  //   indexing / indexXpPerCrystal — harvested Knowledge Crystals compound
  //                 this plant's XP from harvests
  const FAMILIES = [
    { id: 'anthropic', index: 0, name: 'Anthropic',  color: '#e0875a',
      blurb: 'slow, hardy, self-healing',
      style: { growthMult: .9, resilienceMult: 1.25, selfHeal: true } },
    { id: 'openai', index: 1, name: 'OpenAI', color: '#4fb3e8',
      blurb: 'big yields, heavy feeders',
      style: { yieldMult: 1.25, feeder: true } },
    { id: 'open', index: 2, name: 'Open-weight', color: '#3f9b5c',
      blurb: 'fast sprouting, fragile; automation seeds fork volunteer sprouts',
      style: { sproutMult: 1.35, resilienceMult: .8, volunteerChance: .05 } },
    { id: 'google', index: 3, name: 'Google', color: '#d65ad6',
      blurb: 'indexing: harvested Knowledge Crystals compound XP',
      style: { indexing: true, indexXpPerCrystal: .02 } },
  ];

  // ---------- garden semantics for lineage hooks (adaptation of promptstorm
  // hooks per PLAN.md §4: "Tier-2 hooks translate directly") ----------
  const HOOKS = {
    google:   'Indexing: every harvested Knowledge Crystal adds +2% XP from harvests for this plant (compounds).',
    haiku:    'Grace: 1.2s of pest immunity after each tending.',
    sonnet:   '+1 level to every garden ability this plant benefits from.',
    sol:      'Overheat: growth pauses for 1 tick every second unless tended (halved with a native frontier).',
    minimax:  'Routine jobs run twice per tick.',
    deepseek: 'Every 20s one space becomes the expert: 3× growth for the duration.',
    carbon:   'Every 4th garden level-up grants a bonus upgrade-card offer.',
    argon:    'Compounding: +2% XP from harvests per garden level reached (max +60%).',
    fable:    'Narrative: a story-ring pulse; pests it clears fertilize the space for 5s.',
    astra:    'Starfall: a star-strike clears growth-drain from every pest on screen every 8s.',
    glm:      'Long Context — reads the whole garden: +0.1% growth per plant ever harvested here.',
    neon:     'Level Flash: every garden level-up boosts every plant on screen for a moment.',
  };

  // ---------- Hatz harness abilities (PLAN.md §5; lore verbatim from promptstorm) ----------
  // Granted at garden LV 5 (all four at Lv1); one raised to Lv2 at LV 12/20/30/40.
  const HATZ = [
    { id: 'spaces', ico: '🗂️', name: 'Spaces', max: 3,
      lore: 'Stores policies, answers questions, remembers decisions, and runs the routine jobs to maintain them.',
      lv: { 1: 'Periodically opens a dashed-circle space zone for 8s: +30% growth inside, faster job cooldowns, routine jobs auto-tend everything inside.',
            2: 'The zone is 33% larger and lasts 11s.',
            3: 'Zone resonance: while open, every space counts as adjacent for synergy sets (unlocks Quiet Bloom).' } },
    { id: 'automodel', ico: '🎛️', name: 'Automodel', max: 2,
      lore: 'Reads every message and sends it to the right model, spending only the credits the job needs.',
      lv: { 1: 'Cancels the first con of each lineage pick.',
            2: 'Cancels both cons of each lineage pick.' } },
    { id: 'autotool', ico: '🛠️', name: 'Autotool', max: 3,
      lore: 'Tools picked for you, every time. Switch it off only if you really know better.',
      lv: { 1: 'When 5+ pests cluster in the garden, a Tool Call clears them unprompted (4s cooldown).',
            2: 'Threshold drops to 3+ pests; cooldown 2.5s.',
            3: 'Handtool Grove: an automation adjacent to 3 distinct plant types can harvest any adjacent space.' } },
    { id: 'activate', ico: '🚀', name: 'Activate', max: 2,
      lore: 'Bring more AI usage under Hatz.',
      lv: { 1: 'All routine jobs fire at once: a mass-tend pulse across every space.',
            2: 'The pulse also mass-harvests every mature plant at that instant.' } },
  ];
  const HATZ_LV = [5, 12, 20, 30, 40]; // verbatim: grant at [0]; Lv2 raises at [1..4].

  // ---------- resolution helpers ----------
  function famIdOf(x) {
    if (x === null || x === undefined) return null;
    if (typeof x === 'number') return FAMILIES[clamp(x | 0, 0, 3)].id;
    const s = String(x).toLowerCase();
    const f = FAMILIES.find(f => f.id === s || f.name.toLowerCase() === s);
    if (f) return f.id;
    const L = LIN(s);
    if (L) return L.family || L.native || null; // a model/frontier id: infer its family
    return null;
  }
  function isNative(frontier, family) {
    const F = LIN(String(frontier || '').toLowerCase());
    return !!F && F.tier === 3 && famIdOf(family) === F.native;
  }
  // Build (and memoize per plant object) the pick chain + context for a plant.
  // plant = {type, lineage, model?, frontier?, automodel?, tier?}
  //   lineage — family id | family name | flora index 0..3; may also be a
  //              tier-2/3 LINEAGE id ('haiku', 'glm', ...), which folds in.
  //   tier is a render hint for Flora (glow .8/1/1.3); it does not affect mods.
  const ctxCache = new WeakMap();
  function contextFor(plant) {
    plant = plant || {};
    let fam = famIdOf(plant.lineage);
    let model = plant.model ? String(plant.model).toLowerCase() : null;
    let frontier = plant.frontier ? String(plant.frontier).toLowerCase() : null;
    const selfLin = LIN(String(plant.lineage || '').toLowerCase());
    if (selfLin && selfLin.tier === 2 && !model) { model = selfLin.id; fam = selfLin.family; }
    else if (selfLin && selfLin.tier === 3 && !frontier) { frontier = selfLin.id; fam = selfLin.native; }
    else if (selfLin && selfLin.tier === 1) { fam = selfLin.id; }
    if (model && LIN(model) && LIN(model).tier === 3) { frontier = model; model = null; } // frontier passed as model
    const lin = [fam, model, frontier].filter(Boolean);
    const native = isNative(frontier, fam);
    const automodel = clamp(plant.automodel | 0, 0, 2);
    const sig = lin.join('|') + '|' + (native ? 1 : 0) + '|' + automodel;
    let rec = ctxCache.get(plant);
    if (!rec || rec.sig !== sig) { rec = { sig, ctx: { lin, native, automodel, mc: {} } }; ctxCache.set(plant, rec); }
    return rec.ctx;
  }
  // Resolved garden stat modifiers for one plant (see REMAP for meanings).
  function modsFor(plant) {
    const ctx = contextFor(plant), out = {};
    for (const r of REMAP) out[r.dst] = (out[r.dst] || 0) + M(r.src, ctx);
    const fam = FAMILIES.find(f => f.id === ctx.lin[0]) || FAMILIES[0];
    out.style = fam.style;
    out.family = fam.id;
    out.native = ctx.native;
    out.chain = ctx.lin.slice();
    return out;
  }
  // TIERS gates: Family at start, Model at LV 8, Frontier at LV 20.
  function tierGate(level) {
    level = level | 0;
    return { 1: true, 2: level >= TIERS[2].lv, 3: level >= TIERS[3].lv };
  }
  // Cons cancelled by Automodel at the given level (1 = first con of each
  // pick, 2 = both) — same semantics as promptstorm's conOff/hzl('automodel').
  function automodelCancel(plant, level) {
    level = clamp(level | 0, 0, 2);
    const ctx = contextFor(plant), out = [];
    for (const id of ctx.lin) {
      const L = LIN(id); if (!L) continue;
      L.cons.forEach((c, i) => { if (conOff(L, i, { automodel: level })) out.push({ pick: id, name: L.name, index: i, text: c.t }) });
    }
    return out;
  }
  // 5% per space-cycle for Open-weight automations: null, or a volunteer sprout
  // descriptor. flora.js hue-rotates Open-weight lineage sprites already, so
  // the only render-side duty is drawing at scale .7.
  function maybeVolunteerSprout(rng) {
    const r = typeof rng === 'function' ? rng : Math.random;
    if (r() >= FAMILIES[2].style.volunteerChance) return null;
    return { type: 'AUTOMATION', scale: .7, lineage: 'Open-weight' };
  }
  // Verbatim grant/raise gate from promptstorm: due when the next HATZ_LV
  // threshold is reached and (after the grant) some ability is still below Lv2.
  // hzN = thresholds consumed so far; hzLevels = {spaces:1, automodel:2, ...}.
  function hatzDue(level, hzN, hzLevels) {
    const hz = hzLevels || {};
    return hzN < HATZ_LV.length && level >= HATZ_LV[hzN] && (!hzN || HATZ.some(H => (hz[H.id] || 0) < 2));
  }

  // ---------- M4: ability flowers (PLAN.md §2 pivot table) ----------
  // The 10 promptstorm SPELLS become flower species, keyed by flora type.
  // lore is verbatim promptstorm; aura is the ecosystem bonus each mature
  // flower distributes (PLAN §2 flower table); artifact is the harvest
  // content type that feeds the §7 curation meta; evo mirrors promptstorm
  // (Retrieval → Knowledge Base, grep → sed, both at level 5).
  const ABILITIES = Object.freeze({
    PROMPT:    Object.freeze({ id: 'bolt',    name: 'Prompt',           ico: '✳️',
      lore: 'A minimum-token expression of intent. Say less, mean more.',
      aura: { stat: 'growth', base: .04, desc: 'growth pulse to nearest unharvested neighbor' },
      artifact: 'ANSWER', evo: null }),
    GROUNDING: Object.freeze({ id: 'orbit',   name: 'Grounding',         ico: '🛡️',
      lore: 'Anchoring answers to real sources so the model can\'t drift into fiction.',
      aura: { stat: 'pestResist', base: .05, desc: 'neighbors gain pest resistance' },
      artifact: 'POLICY', evo: null }),
    RETRIEVAL: Object.freeze({ id: 'strike',  name: 'Retrieval',         ico: '🔎',
      lore: 'Fetching the exact passage you need from a pile of documents, instead of guessing.',
      aura: { stat: 'xp', base: .06, desc: 'indexes the space: +xp on every nearby harvest' },
      artifact: 'DOC', evo: { at: 5, into: 'KNOWLEDGE' } }),
    TOOLCALL:  Object.freeze({ id: 'nova',     name: 'Tool Call',        ico: '🧰',
      lore: 'When words aren\'t enough, the model runs real code: a calculator, a search, an API.',
      aura: { stat: 'tendRate', base: .08, desc: 'auto-tends neighbors on its cycle' },
      artifact: 'AUTOMATION', evo: null }),
    CHAIN:     Object.freeze({ id: 'chain',    name: 'Chain-of-Thought', ico: '🔗',
      lore: 'Reasoning step by step, so each conclusion follows from the one before it.',
      aura: { stat: 'growth', base: .03, desc: 'bonus chains space-neighbor to space-neighbor' },
      artifact: 'DOC', evo: null }),
    TEMPERATURE: Object.freeze({ id: 'temp',  name: 'Temperature',      ico: '🔥',
      lore: 'The randomness dial. Turn it up and output gets hot, wild and unpredictable.',
      aura: { stat: 'growth', base: .05, desc: 'fast but volatile: ±growth jitter in radius' },
      artifact: 'ANSWER', evo: null }),
    GREP:      Object.freeze({ id: 'grep',     name: 'grep',             ico: '🔦',
      lore: 'Searching text for a pattern. Point it at a haystack and it finds every needle.',
      aura: { stat: 'tendRate', base: .05, desc: 'pests in radius are slowed ("grepped")' },
      artifact: 'AUTOMATION', evo: { at: 5, into: 'SED' } }),
    ROUTING:   Object.freeze({ id: 'route',   name: 'Prompt Routing',   ico: '🧭',
      lore: 'Sending each request to whatever can handle it best, instead of one-size-fits-all.',
      aura: { stat: 'visitorDraw', base: .05, desc: 'routes tend-pulses to the neediest plant in the space' },
      artifact: 'ANSWER', evo: null }),
    SUBAGENT:  Object.freeze({ id: 'sub',      name: 'Subagent',         ico: '🤖',
      lore: 'A delegated agent with its own context window. It takes a task, works it alone and reports back.',
      aura: { stat: 'tendRate', base: .06, desc: 'satellite minis tend neighbors independently' },
      artifact: 'AUTOMATION', evo: null }),
    REFUTE:    Object.freeze({ id: 'refute',   name: 'Refutation',       ico: '🧪',
      lore: 'Refutation runs make complex reasoning more durable.',
      aura: { stat: 'resiliencePct', base: .04, desc: 'reverses recent growth penalties in radius' },
      artifact: 'POLICY', evo: null }),
  });

  // ---------- M4: ecosystem-bonus scaling (the core pivot mechanic) ----------
  // bonusFor(plant) — mature-flower ecosystem bonus, SCALED BY THE PLANT'S
  // MODEL through the existing M()/modsFor pipeline. The same ability under
  // different models must yield different numbers (M4 acceptance test).
  //
  // plant = {type (a flora ability type), lineage, model?, frontier?,
  //          automodel?, level?} — same shape modsFor takes.
  //
  // Returns null for non-ability types / immature plants (no level →
  // treated as mature for design/testing; the game passes real levels).
  // Otherwise:
  //   {ability, auraStat, magnitude, radius, artifact, evo}
  //     ability    — the ABILITIES key ('RETRIEVAL', ...)
  //     auraStat   — the aura's garden stat id (modsFor key)
  //     magnitude  — aura.base × (1 + modsFor(plant)[aura.stat])
  //     radius     — base 2.5 tiles × (1 + mods.aura) × (1 + mods.aura × .5)
  //     artifact   — harvest content type
  //     evo        — evoFor(plant) result (null | {ability, into})
  //
  // Per-ability scaling stat (PLAN §2 → §4 remap; monotonic in the mods):
  //   PROMPT      growth        (dmg)      — growth pulse strength
  //   GROUNDING   pestResist    (dr)       — neighbor pest resistance
  //   RETRIEVAL   xp            (xp)        — harvest XP bonus in radius
  //   TOOLCALL    tendRate      (speed)    — auto-tend cadence
  //   CHAIN       growth        (dmg)      — chain bonus strength
  //   TEMPERATURE growth        (dmg)      — ± jitter amplitude
  //   GREP        tendRate      (speed)    — pest-slow strength
  //   ROUTING     visitorDraw   (magnet)   — routing pull / aura
  //   SUBAGENT    tendRate      (speed)    — satellite tend cadence
  //   REFUTE      resiliencePct (hpPct)    — penalty-reversal fraction
  // magnitude = base × (1 + mod) is monotonic in the mod and stays positive
  // for every roster value (worst-case mod > −1), so no clamping is needed.
  function bonusFor(plant) {
    plant = plant || {};
    const A = ABILITIES[plant.type];
    if (!A) return null;
    if (plant.level !== undefined && (plant.level | 0) < 5) return null; // not mature
    const m = modsFor(plant);
    const mod = m[A.aura.stat] || 0;
    return {
      ability: plant.type,
      auraStat: A.aura.stat,
      magnitude: +(A.aura.base * (1 + mod)).toFixed(4),
      radius: +(2.5 * (1 + m.aura) * (1 + m.aura * .5)).toFixed(3),
      artifact: A.artifact,
      evo: evoFor(plant),
    };
  }
  // Evolve-state check (promptstorm semantics: evolve at level 5).
  // null | {ability, into} — into is 'KNOWLEDGE' | 'SED' for RETRIEVAL/GREP.
  function evoFor(plant) {
    plant = plant || {};
    const A = ABILITIES[plant.type];
    if (!A || !A.evo) return null;
    return (plant.level | 0) >= A.evo.at ? { ability: plant.type, into: A.evo.into } : null;
  }

  // ---------- M4: structural flora passives (PLAN.md §2 structural table) ----------
  // Plantable, slow, physical; shape the ecosystem, never yield artifacts.
  // effect = base numbers the game applies; all scale with modsFor of the
  // structural plant itself the same way flower auras do (×(1+mod)).
  const STRUCTURAL = Object.freeze({
    FERN: Object.freeze({ id: 'FERN', passives: ['regen'],
      effect: { healPulse: .03, unrollInterval: 8 },
      desc: 'Self-Correction: unrolls a new frond on a cycle; each unroll heals adjacent flora.' }),
    MOSS: Object.freeze({ id: 'MOSS', passives: ['magnet'],
      effect: { radiusBonus: .25, spreadInterval: 45 },
      desc: 'Longer Context: the living carpet is the context window — spreads to adjacent soil, extending the aura/pickup radius of whatever grows on it.' }),
    ROCK: Object.freeze({ id: 'ROCK', passives: ['soc2', 'hp'],
      effect: { pestDeter: .5, lichenMax: 9 },
      desc: 'SOC 2 + RLHF: hardy anchor with a protective aura pests avoid; lichen crust thickens with each auditor stamp.' }),
    TREE: Object.freeze({ id: 'TREE', passives: ['dmg', 'area'],
      effect: { canopyGrowth: .10, canopyRadius: 3 },
      desc: 'More Parameters + Attention Span: canopy boosts growth of everything beneath; canopy radius = attention span.' }),
    VINE: Object.freeze({ id: 'VINE', passives: ['cd', 'compact'],
      effect: { fireRateMult: 1.5, rerouteDelay: 2 },
      desc: 'Batching + Compaction: climbs trees only; every flower a vine strand touches fires its ecosystem bonus more often. Re-routes if its tree is removed — never dies.' }),
  });

  // ---------- M4: fauna attraction weights (PLAN.md §2 fauna table) ----------
  // Pure function. ctx = {score (attractiveness 0–1000), visitorDraw,
  // matureCount, mossTiles?, spaceCount?, faunaCap?} — extras optional.
  // Returns relative spawn weights {bird, squirrel, chipmunk, deer, rabbit};
  // the game normalizes (or caps total fauna at ctx.faunaCap).
  //   bird     — favors mature flowers (song perches)
  //   squirrel — favors visitor draw (busy gardens carry more tend-pulses)
  //   chipmunk — favors moss carpet (dart along it, dig caches)
  //   deer     — favors space count (deer-paths between spaces)
  //   rabbit   — near-constant (jittery, unpredictable)
  function faunaAttraction(ctx) {
    ctx = ctx || {};
    const score = clamp(ctx.score | 0, 0, 1000);
    const mature = Math.max(0, ctx.matureCount | 0);
    const moss = Math.max(0, ctx.mossTiles | 0);
    const spaces = Math.max(1, ctx.spaceCount | 0 || 1);
    const vd = typeof ctx.visitorDraw === 'number' ? ctx.visitorDraw : 0;
    return {
      bird: +(1 + mature * .10 + score / 500).toFixed(3),
      squirrel: +(1 + Math.max(0, vd) * 2).toFixed(3),
      chipmunk: +(moss > 0 ? 1 + Math.min(moss, 40) * .08 : .25).toFixed(3),
      deer: +(1 + spaces * .15 + score / 800).toFixed(3),
      rabbit: 1,
    };
  }

  global.Lineage = Object.freeze({
    families: Object.freeze(FAMILIES),
    models: Object.freeze(LINEAGE),
    byId: LIN,
    colors: Object.freeze(FAM_COL),
    TIERS: Object.freeze(TIERS),
    ALL: Object.freeze(ALL.slice()),
    REMAP,
    hooks: Object.freeze(HOOKS),
    hatz: Object.freeze(HATZ),
    HATZ_LV: Object.freeze(HATZ_LV.slice()),
    M, conOff, setContext, contextFor, modsFor, tierGate,
    automodelCancel, maybeVolunteerSprout, isNative, hatzDue,
    ABILITIES, bonusFor, evoFor, STRUCTURAL, faunaAttraction,
  });
})(typeof window === 'undefined' ? globalThis : window);

/* ===================== INTEGRATION.md =====================
 * Global API surface — window.Lineage (frozen):
 *   Lineage.families — 4 family defs {id,index,name,color,blurb,style}
 *   Lineage.models   — full LINEAGE roster, verbatim promptstorm schema
 *                      (tier/family/name/sub/ico/lore/joke/pros/cons/mods/hook)
 *   Lineage.byId(id) — LINEAGE entry lookup
 *   Lineage.colors   — {anthropic:'#e0875a',openai:'#4fb3e8',open:'#3f9b5c',google:'#d65ad6'}
 *   Lineage.TIERS    — {1:{name:'Family'},2:{name:'Model',lv:8},3:{name:'Frontier',lv:20}}
 *   Lineage.REMAP    — promptstorm stat → garden stat table (for tooltips)
 *   Lineage.hooks    — garden semantics per lineage hook id
 *   Lineage.hatz     — 4 Hatz abilities with lv{1,2,3} semantics
 *   Lineage.HATZ_LV  — [5,12,20,30,40]
 *   Lineage.M(k, ctx?) — stat aggregator with memo cache; ctx defaults to the
 *                      garden-wide context set by setContext
 *   Lineage.setContext({lin,native,automodel}) — default pick chain + memo reset
 *   Lineage.modsFor(plant) — resolved modifiers for {type,lineage,model?,frontier?,
 *                      automodel?}: {growth,resilienceFlat,resiliencePct,visitorDraw,
 *                      jobInterval,tendRate,xp,aura,cards,pestResist,rest,
 *                      style,family,native,chain}
 *   Lineage.tierGate(level) — {1:true,2:bool,3:bool}
 *   Lineage.automodelCancel(plant, level) — [{pick,name,index,text}] cancelled cons
 *   Lineage.maybeVolunteerSprout(rng?) — null | {type:'AUTOMATION',scale:.7,lineage:'Open-weight'}
 *   Lineage.isNative(frontierId, familyRef) — bool
 *   Lineage.hatzDue(level, hzN, hzLevels) — bool (grant/raise gate)
 *   Lineage.ABILITIES — the 10 ability flowers keyed by flora type
 *                      (PROMPT, GROUNDING, RETRIEVAL, TOOLCALL, CHAIN,
 *                      TEMPERATURE, GREP, ROUTING, SUBAGENT, REFUTE):
 *                      {id, name, ico, lore, aura:{stat,base,desc},
 *                       artifact, evo:null|{at:5,into:'KNOWLEDGE'|'SED'}}
 *   Lineage.bonusFor(plant) — null (non-ability / immature) or the mature
 *                      ecosystem bonus {ability, auraStat, magnitude,
 *                      radius, artifact, evo}, magnitude scaled by the
 *                      plant's model through M()/modsFor (M4 test: same
 *                      ability, two models → different magnitudes)
 *   Lineage.evoFor(plant) — null | {ability, into} at level ≥ 5
 *                      (RETRIEVAL→KNOWLEDGE, GREP→SED)
 *   Lineage.STRUCTURAL — 5 structural flora {id, passives[], effect{},
 *                      desc} (FERN/MOSS/ROCK/TREE/VINE)
 *   Lineage.faunaAttraction(ctx) — pure spawn weights {bird, squirrel,
 *                      chipmunk, deer, rabbit} from {score, visitorDraw,
 *                      matureCount, mossTiles?, spaceCount?}
 *
 * Call sites the game adds (index.html, after flora.js + lineage.js):
 *   A. Script tags: <script src="flora.js"></script><script src="lineage.js"></script>
 *      before the inline game script.
 *   B. On garden level-up: const gate = Lineage.tierGate(S.level); when a new tier
 *      opens, offer that tier's Lineage.models picks; store the chain
 *      S.lin = [familyId, modelId?, frontierId?] and call
 *      Lineage.setContext({lin:S.lin, native:Lineage.isNative(S.lin[2],S.lin[0]),
 *      automodel:S.hatzLevels.automodel}).
 *   C. Growth/harvest math (per plant, cache the result): const m = Lineage.modsFor(plant);
 *      growth rate ×(1+m.growth)×m.style.growthMult (×m.style.sproutMult while <30% grown),
 *      harvest XP ×(1+m.xp)×m.style.yieldMult, automation job interval ×(1+m.jobInterval),
 *      visitor draw +m.visitorDraw, decor aura radius ×(1+m.aura).
 *   D. Tooltip: strike cons from Lineage.automodelCancel(plant, automodelLevel)
 *      (M3 acceptance test: "Automodel strikes cons in tooltip").
 *   E. Space-cycle tick, per Open-weight AUTOMATION plant:
 *      const s = Lineage.maybeVolunteerSprout(Math.random); if (s) plant a
 *      volunteer at scale .7 — hue rotation is automatic for Open-weight in flora.js.
 *   F. Hatz grants: if (Lineage.hatzDue(S.level, S.hzN, S.hatzLevels)) open the
 *      Hatz picker — grant all four at Lv1 on LV 5; raise one to Lv2 at LV
 *      12/20/30/40. Spaces zone: +30% growth inside, faster job cooldowns,
 *      auto-tend; Activate: fire all routine jobs; Autotool: pest-cluster Tool
 *      Call. Render lineage via Flora.drawPlant({type,stage,lineage,tier,...});
 *      retrieval threads via Flora.drawThread, job sparks via Flora.burst.
 *   G. Mature-flower tick (ecosystem-bonus distribution): for each mature
 *      ability flower, const b = Lineage.bonusFor(plant); if (b) apply
 *      b.magnitude of the b.auraStat bonus to flora within b.radius tiles
 *      (cache per plant — modsFor memoizes the chain). TEMPERATURE applies
 *      ±b.magnitude jitter; ROUTING redirects tend-pulses; others add.
 *   H. Evolve-state flip: on growth/level tick, const e = Lineage.evoFor(plant);
 *      when it flips null → {into:'KNOWLEDGE'|'SED'} at level 5, swap the
 *      flora render to the evolved palette/overlay delta (flora.js owns the
 *      visuals; this only answers "has it evolved").
 *   I. Structural-flora passives: read Lineage.STRUCTURAL[type].effect for
 *      the base numbers — FERN heal pulse on frond unroll, MOSS radius
 *      bonus on spread, ROCK pest deterrence, TREE canopy growth/radius,
 *      VINE fire-rate multiplier on touched flowers (+ re-route on tree
 *      removal, never die). Scale each by ×(1+modsFor(structural)[stat]).
 *   J. Fauna spawn weighting: per spawn window, weights =
 *      Lineage.faunaAttraction({score:S.attract, visitorDraw:m.visitorDraw,
 *      matureCount, mossTiles, spaceCount}); pick the species by weight and
 *      cap total fauna. Pure function — safe to call for live previews.
 * ========================================================= */

