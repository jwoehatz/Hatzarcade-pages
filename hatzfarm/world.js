// ---- pests.js ----
/* Hatzfarm — pests (Milestone 6; PLAN.md §6, §5 Autotool, §10 M6 test).
 *
 * Standalone, dependency-free module. Load AFTER flora.js (it may borrow the
 * Flora global if present, but never requires it — all lookups are guarded):
 *   <script src="flora.js"></script><script src="pests.js"></script>
 *
 * Pests are reskinned from promptstorm's ETYPES/CLU cluster-spawning concept:
 * the 4 threat archetypes (halluc/noise/drift/jail) become garden pests that
 * arrive in t-SNE-style clusters from fixed screen regions (edges), with the
 * same slow cluster-angle drift (cluA semantics: base angle + t * 0.012).
 *
 * NO-FAIL SEMANTICS (PLAN §6, critical): pests only SLOW growth. They sit on
 * plants and drink growth ticks; they never destroy mature plants, never
 * steal harvests, never reverse progress. growthPenalty() enforces this
 * structurally: the drain it returns is clamped to at most MAX_SLOW (85%)
 * of the CURRENT tick's growth, so a plant's progress is always monotonically
 * non-decreasing. A pest on a mature plant (zero growth tick) drinks nothing.
 * Clearing a pest yields small XP (clearReward).
 *
 * INTEGRATION POINTS (the only places the game should call into this file):
 *   1. Pests.spawnCluster({type, region?, count?, width, height, cx?, cy?,
 *      rng?, t?}) — cluster spawning from a fixed screen region/edge.
 *      Returns a cluster descriptor with member spawn positions (off-screen,
 *      heading toward the garden center). The game walks members inward.
 *   2. Pests.pickTarget(plants, type, rng?) — which plant a cluster heads
 *      for. Pests AVOID plants with high p.pestDeter (ROCK aura): weight
 *      falls as pestDeter rises. JAILBREAK prefers Policy-yielding flowers
 *      (REFUTE / GROUNDING per the 2026-11-19 pivot).
 *   3. Pests.growthPenalty(pests, plant, growthThisTick) — per-tick per-plant
 *      drain. Accepts p.pestResist (GROUNDING/GREP auras: reduces the drain)
 *      and p.pestDeter (ROCK aura: reduces it further; use pickTarget so
 *      pests avoid the plant entirely). Returns {drain, slowed, count,
 *      capped}; subtract drain from the tick's growth. NEVER negative growth.
 *   4. Pests.autotoolCheck(count, autotoolLevel, now, lastClearT) — Autotool
 *      hook (PLAN §5: "when N+ pests cluster, a Tool Call clears them
 *      unprompted"). Lv1: 5+ pests, 4 s cooldown; Lv2/Lv3: 3+, 2.5 s.
 *      Returns {clear, threshold, cooldown, reason}; the game performs the
 *      clear and awards Pests.clearReward(pests) XP.
 *   5. Pests.drawPest(ctx, {type, x, y, t, seed, facing, state, hostType}) —
 *      pure live-draw in the flora.js drawFauna style (few instances, cheap,
 *      never cached). HALLUCINATION renders in the host plant's palette at
 *      85% saturation with a subtly wrong silhouette and is PERFECTLY STILL
 *      (no t usage — stillness is the tell). JAILBREAK is a dark hexagon
 *      with a red glint. All draws pure: no state mutation, no timers, no
 *      particle ownership; animation solely from the shared t clock.
 *   6. Pests.drawTrail(ctx, {trail, t}) — NOISE slime-trail helper. The
 *      CALLER owns the trail state (array of {x, y, age} sampled along the
 *      slug's path); this renders shimmering slime fading over 20 s.
 *      Drop points older than Pests.TRAIL_LIFE from the array at leisure.
 *
 * This file is owned by the M6-pests worker. index.html, flora.js,
 * lineage.js and flora-test.html are owned by other workers.
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function hash(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function rng(seed) { let a = hash(seed); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; }
  function line(c, x, y, xx, yy, color, width) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x, y); c.lineTo(xx, yy); c.stroke(); }

  // ---------- color: saturation scaling for the HALLUCINATION mimic palette ----------
  // Scale a hex color's HSL saturation by f (0.85 for the mimic tell).
  function satHex(hex, f) {
    const n = parseInt(hex.slice(1), 16), R = (n >> 16) / 255, G = (n >> 8 & 255) / 255, B = (n & 255) / 255;
    const max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2, d = max - min;
    let h = 0, s = 0;
    if (d > 0) {
      s = l > .5 ? d / (2 - max - min) : d / (max + min);
      if (max === R) h = (G - B) / d + (G < B ? 6 : 0); else if (max === G) h = (B - R) / d + 2; else h = (R - G) / d + 4;
      h /= 6;
    }
    s *= f;
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const ch = t => { t = (t % 1 + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return '#' + [ch(h + 1 / 3), ch(h), ch(h - 1 / 3)].map(v => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
  }
  // Host palettes mirror flora.js COLORS for the flower types (flora.js does
  // not export COLORS; this local table is the documented fallback and is
  // only used to dress HALLUCINATION mimics in the host crop's colors).
  const HOST_COLORS = {
    PROMPT: ['#4fb3e8', '#a8e4ff'], GROUNDING: ['#5a7a4e', '#b9e4a8'], RETRIEVAL: ['#6a60ff', '#b9b0ff'],
    TOOLCALL: ['#d9a23a', '#ffe9a8'], CHAIN: ['#8a85d8', '#c9c4ff'], TEMPERATURE: ['#e06a3a', '#ffc9a3'],
    GREP: ['#4fb3e8', '#a8e4ff'], ROUTING: ['#d65ad6', '#f0b0f0'], SUBAGENT: ['#3f9b5c', '#a8e4c9'],
    REFUTE: ['#e0875a', '#ffc9a3'], ANSWER: ['#4fb3e8', '#a8e4ff'], DOC: ['#6a60ff', '#b9b0ff'],
    AUTOMATION: ['#d9a23a', '#ffe9a8'], POLICY: ['#e0875a', '#ffc9a3'],
  };
  /** Host-crop palette at 85% saturation — what a HALLUCINATION weed wears. */
  function hostPalette(hostType) {
    const k = String(hostType || 'PROMPT').toUpperCase();
    const c = HOST_COLORS[k] || HOST_COLORS.PROMPT;
    return { hostType: k, base: satHex(c[0], .85), glow: satHex(c[1], .85) };
  }

  // ---------- the 4 pest types (PLAN §6; promptstorm ETYPES reskinned) ----------
  // drain — growth-tick fraction one pest drinks per tick (before resist/deter)
  // xp     — clearing reward; speed — crawl px/s scale hint for the game's AI
  const TYPES = Object.freeze({ HALLUCINATION: 'HALLUCINATION', NOISE: 'NOISE', DRIFT: 'DRIFT', JAILBREAK: 'JAILBREAK' });
  const PESTS = Object.freeze({
    HALLUCINATION: Object.freeze({
      id: 'HALLUCINATION', name: 'Hallucination weed', ico: '❓',
      lore: 'Plausible nonsense. Wears the host crop\'s palette — but watch closely: it never moves.',
      tell: 'no idle animation — stillness is the tell',
      drain: .05, xp: 1, speed: 26, radius: 9, fastSpreading: true,
    }),
    NOISE: Object.freeze({
      id: 'NOISE', name: 'Noise slug', ico: '~',
      lore: 'Junk tokens on the move. Grazes growth ticks and leaves everything shimmering.',
      tell: 'shimmering slime trail (fades in 20 s)',
      drain: .03, xp: 1, speed: 14, radius: 8, trailLife: 20,
    }),
    DRIFT: Object.freeze({
      id: 'DRIFT', name: 'Drift vine', ico: '≈',
      lore: 'Stale knowledge creeping along the space rims, pulling growth wherever it goes.',
      tell: 'creeps along space rims; redirects space growth',
      drain: .04, xp: 2, speed: 8, radius: 10, rim: true,
    }),
    JAILBREAK: Object.freeze({
      id: 'JAILBREAK', name: 'Jailbreak beetle', ico: '!',
      lore: 'Adversarial and tough. Goes straight for whatever yields Policy.',
      tell: 'dark hexagon with a red glint',
      drain: .06, xp: 3, speed: 11, radius: 11, tough: true,
      prefers: Object.freeze(['REFUTE', 'GROUNDING']), // Policy-yielding flowers (pivot 2026-11-19)
    }),
  });

  // ---------- cluster spawning (promptstorm CLU semantics, reskinned) ----------
  // Fixed screen regions = the 8 compass edges. Each has a base cluster angle;
  // the effective angle drifts slowly with t (cluA: base + t * 0.012) and each
  // member jitters around the cluster centroid (3-sum gaussian-ish, like
  // promptstorm's (r+r+r-1.5) * .55).
  const REGIONS = Object.freeze({ N: 0, NE: TAU * .125, E: TAU * .25, SE: TAU * .375, S: TAU * .5, SW: TAU * .625, W: TAU * .75, NW: TAU * .875 });
  const REGION_LIST = Object.freeze(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);

  /** Spawn a pest cluster from a screen region/edge.
    * @param {Object} o
    * @param {string} o.type Pests.TYPES key (HALLUCINATION|NOISE|DRIFT|JAILBREAK).
    * @param {string} [o.region] One of Pests.REGION_LIST; random if omitted.
    * @param {number} [o.count] Members (default 3–5).
    * @param {number} o.width Screen width; o.height Screen height.
    * @param {number} [o.cx] Garden center x (default width/2); o.cy likewise.
    * @param {number} [o.t] Shared clock seconds (drifts the cluster angle).
    * @param {function} [o.rng] Seeded RNG (default Math.random).
    * @returns {{type,region,angle,count,members:Array<{x,y,seed,facing,phase}>,target:null}|null}
    * members spawn OFF-SCREEN at the region edge, facing the garden center.
    */
  function spawnCluster(o) {
    o = o || {};
    const def = PESTS[String(o.type || 'NOISE')];
    if (!def) return null;
    const r = typeof o.rng === 'function' ? o.rng : Math.random;
    const region = o.region && REGIONS[o.region] !== undefined ? String(o.region) : REGION_LIST[Math.floor(r() * REGION_LIST.length)];
    const w = Math.max(1, o.width || (typeof global.innerWidth === 'number' ? global.innerWidth : 800));
    const h = Math.max(1, o.height || 600);
    const cx = o.cx === undefined ? w / 2 : o.cx, cy = o.cy === undefined ? h / 2 : o.cy;
    const t = o.t === undefined ? 0 : o.t;
    const count = Math.max(1, (o.count | 0) || 3 + Math.floor(r() * 3));
    const spread = o.spread === undefined ? .55 : o.spread;
    const d = Math.hypot(w, h) / 2 + 60;
    const angle = REGIONS[region] + t * .012 + (r() + r() + r() - 1.5) * spread; // cluster centroid
    const members = [];
    for (let i = 0; i < count; i++) {
      const a = angle + (r() + r() + r() - 1.5) * spread * .5;
      const dd = d + r() * 40;
      members.push({
        x: cx + Math.cos(a) * dd, y: cy + Math.sin(a) * dd,
        seed: Math.floor(r() * 1e9) || 1,
        facing: Math.cos(a) > 0 ? -1 : 1, // head toward the garden center
        phase: r() * TAU,
      });
    }
    return { type: def.id, region, angle, count, members, target: null };
  }

  // ---------- no-fail growth-tick penalty ----------
  const MAX_SLOW = .85; // pests can drink at most 85% of a tick's growth — progress NEVER reverses
  /** Per-tick per-plant growth drain. pests = array of {type} (or a
    * {TYPE:count} map); plant = {pestResist?, pestDeter?}; growthThisTick =
    * the plant's unscaled growth for this tick. Returns {drain, slowed,
    * count, capped}; subtract drain from the tick's growth. drain is
    * clamped to [0, growthThisTick * MAX_SLOW], so growth stays >= 0 and
    * plant progress is monotonically non-decreasing (no-fail, PLAN §6).
    * pestResist (GROUNDING/GREP auras) and pestDeter (ROCK aura) each reduce
    * the drain multiplicatively, clamped to [0, .9] so some sip remains.
    */
  function growthPenalty(pests, plant, growthThisTick) {
    plant = plant || {};
    const resist = clamp(typeof plant.pestResist === 'number' ? plant.pestResist : 0, 0, .9);
    const deter = clamp(typeof plant.pestDeter === 'number' ? plant.pestDeter : 0, 0, .9);
    let raw = 0, n = 0;
    const add = (type, count) => { const d = PESTS[String(type)]; if (d && count > 0) { raw += d.drain * count; n += count; } };
    if (Array.isArray(pests)) { for (const p of pests) add(p && p.type, 1); }
    else if (pests && typeof pests === 'object') { for (const k in pests) add(k, pests[k]); }
    const growth = Math.max(0, typeof growthThisTick === 'number' ? growthThisTick : 0);
    const uncapped = raw * (1 - resist) * (1 - deter);
    const cap = growth * MAX_SLOW;
    const drain = +Math.min(uncapped, cap).toFixed(6); // round, then re-clamp: rounding must never exceed the cap
    return { drain: Math.min(drain, cap), slowed: drain > 0, count: n, capped: uncapped > cap };
  }

  /** Which plant should a cluster head for? Pests AVOID high-pestDeter plants
    * (ROCK aura): weight = 1 / (1 + pestDeter * 3). JAILBREAK doubles the
    * weight of Policy-yielding flowers (REFUTE / GROUNDING). Pure; the game
    * may re-call each retarget. Returns the chosen plant or null.
    */
  function pickTarget(plants, type, rng) {
    const r = typeof rng === 'function' ? rng : Math.random;
    const list = (Array.isArray(plants) ? plants : []).filter(p => p && typeof p.x === 'number' && typeof p.y === 'number');
    if (!list.length) return null;
    const def = PESTS[String(type || 'NOISE')];
    let best = null, bw = -1;
    for (const p of list) {
      const deter = clamp(typeof p.pestDeter === 'number' ? p.pestDeter : 0, 0, .9);
      let wgt = (1 / (1 + deter * 3)) * (.5 + r());
      if (def && def.prefers && def.prefers.indexOf(String(p.type).toUpperCase()) >= 0) wgt *= 2.2;
      if (wgt > bw) { bw = wgt; best = p; }
    }
    return best;
  }

  // ---------- Autotool hook (PLAN §5; thresholds match Lineage.hatz) ----------
  const AUTOTOOL = Object.freeze({ 0: Object.freeze({ n: Infinity, cd: 0 }), 1: Object.freeze({ n: 5, cd: 4 }), 2: Object.freeze({ n: 3, cd: 2.5 }), 3: Object.freeze({ n: 3, cd: 2.5 }) });
  /** Should Autotool auto-clear this cluster? count = pests currently
    * clustered (on one plant or garden-wide per PLAN §5); level = Autotool
    * 0..3; now/lastClearT in shared-clock seconds. Returns {clear, level,
    * threshold, cooldown (s remaining), reason}.
    */
  function autotoolCheck(count, level, now, lastClearT) {
    const lv = AUTOTOOL[clamp(level | 0, 0, 3)];
    const n = count | 0;
    if (!isFinite(lv.n)) return { clear: false, level: level | 0, threshold: null, cooldown: 0, reason: 'autotool not owned' };
    if (n < lv.n) return { clear: false, level: level | 0, threshold: lv.n, cooldown: 0, reason: 'below threshold' };
    const since = now - (lastClearT === undefined ? -1e9 : lastClearT);
    if (since < lv.cd) return { clear: false, level: level | 0, threshold: lv.n, cooldown: +(lv.cd - since).toFixed(2), reason: 'cooldown' };
    return { clear: true, level: level | 0, threshold: lv.n, cooldown: 0, reason: 'cluster' };
  }

  /** Small XP for clearing pests (PLAN §6: "Clearing a pest yields small XP").
    * Accepts an array of {type} or a {TYPE:count} map. */
  function clearReward(pests) {
    let xp = 0;
    const add = (type, count) => { const d = PESTS[String(type)]; if (d && count > 0) xp += d.xp * count; };
    if (Array.isArray(pests)) { for (const p of pests) add(p && p.type, 1); }
    else if (pests && typeof pests === 'object') { for (const k in pests) add(k, pests[k]); }
    return xp;
  }

  // ---------- live drawing (flora.js drawFauna style: pure, never cached) ----------
  const TRAIL_LIFE = 20; // seconds a NOISE slime trail takes to fade (PLAN §6)
  /** Deterministic per-instance jitter (same contract as Flora.plantParams). */
  function pestParams(seed) { const r = rng(seed === undefined ? 1 : seed); return { phase: r() * TAU, speed: .85 + r() * .3, scale: .9 + r() * .2, variant: Math.floor(r() * 3) }; }

  /** Live-draw one pest. Pure: no state mutation, no timers, no particle
    * ownership; animation comes solely from the shared t clock — EXCEPT
    * HALLUCINATION, which ignores t entirely (stillness is the tell).
    * @param {CanvasRenderingContext2D} ctx Target canvas context.
    * @param {Object} o
    * @param {'HALLUCINATION'|'NOISE'|'DRIFT'|'JAILBREAK'} o.type Pest type.
    * @param {number} o.x World x (ground contact point) in canvas pixels.
    * @param {number} o.y World y (ground line) in canvas pixels.
    * @param {number} o.t Shared animation clock in SECONDS.
    * @param {number|string} [o.seed=1] Stable per-instance seed.
    * @param {number} [o.facing=1] 1 rightward, -1 leftward.
    * @param {'crawl'|'rest'|'feed'} [o.state='crawl'] Behavior state.
    * @param {string} [o.hostType] HALLUCINATION only: the host crop's flora
    *   type — the weed wears its palette at 85% saturation.
    */
  function drawPest(ctx, o) {
    const type = String(o.type || 'NOISE'), t = o.t || 0, f = o.facing === -1 ? -1 : 1;
    const j = pestParams(o.seed);
    ctx.save(); ctx.translate(o.x || 0, o.y || 0); ctx.scale(f * j.scale, j.scale); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (type === 'HALLUCINATION') drawHalluc(ctx, o);
    else if (type === 'NOISE') drawNoise(ctx, j, t, o.state);
    else if (type === 'DRIFT') drawDrift(ctx, j, t, o.state);
    else drawJail(ctx, j, t, o.state);
    ctx.restore();
  }

  // HALLUCINATION mimic weed: host palette at 85% saturation, subtly wrong
  // silhouette (rigid straight stem, perfectly mirrored leaves, evenly
  // spaced square-tipped petals — real flora curves, jitters, rounds), and
  // ZERO animation. No t anywhere in this function. Stillness is the tell.
  function drawHalluc(ctx, o) {
    const pal = hostPalette(o.hostType);
    line(ctx, 0, 0, 0, -24, pal.base, 2); // rigid stem — real stems bezier-curve
    ctx.fillStyle = pal.base; // exact mirror-symmetric leaf pair — no birth jitter
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.quadraticCurveTo(-8, -14, -10, -9); ctx.quadraticCurveTo(-6, -7, 0, -10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.quadraticCurveTo(8, -14, 10, -9); ctx.quadraticCurveTo(6, -7, 0, -10); ctx.fill();
    ctx.save(); ctx.translate(0, -30); // 5 petals at perfect 72° spacing, squared tips
    for (let i = 0; i < 5; i++) {
      ctx.save(); ctx.rotate(i / 5 * TAU);
      ctx.fillStyle = pal.base; ctx.fillRect(-2.2, -9, 4.4, 7);
      ctx.strokeStyle = rgba(pal.glow, .5); ctx.lineWidth = .6; ctx.strokeRect(-2.2, -9, 4.4, 7);
      ctx.restore();
    }
    ctx.fillStyle = pal.glow; ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // NOISE slug: junk-token grazer; shimmering glyphs flicker along its back.
  // The slime trail is caller-owned state rendered by drawTrail.
  function drawNoise(ctx, j, t, st) {
    ctx.fillStyle = rgba('#b9b0ff', .18); ctx.beginPath(); ctx.ellipse(-5, -.4, 3.4, 1.2, 0, 0, TAU); ctx.fill(); // fresh slime dab
    ctx.fillStyle = '#7a7286'; ctx.beginPath(); ctx.ellipse(0, -3.5, 6.5, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9a90a8'; ctx.beginPath(); ctx.ellipse(1, -4.6, 4.6, 2.6, 0, 0, TAU); ctx.fill();
    ctx.font = '5px ui-monospace,monospace'; ctx.textAlign = 'center'; // junk-token shimmer
    const glyphs = '~%#$&*';
    for (let i = 0; i < 3; i++) {
      const a = .25 + .75 * Math.abs(Math.sin(t * (2.2 + i * .7) * j.speed + j.phase + i * 2.1));
      ctx.fillStyle = rgba('#ffe9a8', a * .8);
      ctx.fillText(glyphs[(i + Math.floor(t * 2 + j.phase)) % glyphs.length], -3 + i * 3, -5);
    }
    line(ctx, 5, -6, 7.5, -9, '#7a7286', .8); line(ctx, 6.5, -6, 9.5, -8, '#7a7286', .8);
    ctx.fillStyle = '#c9c4ff'; ctx.beginPath(); ctx.arc(7.5, -9, .7, 0, TAU); ctx.arc(9.5, -8, .7, 0, TAU); ctx.fill();
    if (st === 'feed') { ctx.fillStyle = rgba('#ffe9a8', .5 + .5 * Math.sin(t * 6)); ctx.beginPath(); ctx.arc(-7, -3, 1, 0, TAU); ctx.fill(); }
  }

  // DRIFT vine: creeper that redirects space growth; undulates slowly along
  // space rims, redirect chevrons showing growth being pulled with it.
  function drawDrift(ctx, j, t, st) {
    const w = Math.sin(t * 1.2 * j.speed + j.phase) * 2;
    ctx.strokeStyle = '#6a9a4f'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(-7, -3 + w, 0, 0); ctx.quadraticCurveTo(7, 3 - w, 14, 0); ctx.stroke();
    for (let i = 0; i < 3; i++) { // leaf pairs along the strand
      const x = -9 + i * 9, y = Math.sin(x * .3 + t * j.speed + j.phase) * 1.5;
      ctx.fillStyle = '#6a9a4f';
      ctx.beginPath(); ctx.moveTo(x, y - 1); ctx.quadraticCurveTo(x + 3, y - 5, x + 5, y - 3); ctx.quadraticCurveTo(x + 2, y, x, y - 1); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.quadraticCurveTo(x + 3, y + 5, x + 5, y + 3); ctx.quadraticCurveTo(x + 2, y, x, y + 1); ctx.fill();
    }
    ctx.strokeStyle = '#a8d68a'; ctx.lineWidth = 1; // curling tip
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.quadraticCurveTo(17, -2, 17, -5); ctx.quadraticCurveTo(17, -7, 15, -6); ctx.stroke();
    const u = ((t * .5 + j.phase) % 1 + 1) % 1; // growth being redirected along the creep
    ctx.strokeStyle = rgba('#a8d68a', (1 - u) * (st === 'rest' ? .25 : .5));
    ctx.beginPath(); ctx.moveTo(-2 + u * 10, -4); ctx.lineTo(2 + u * 10, -2); ctx.lineTo(-2 + u * 10, 0); ctx.stroke();
  }

  // JAILBREAK beetle: tough dark hexagon with a red glint; slow leg gait.
  function drawJail(ctx, j, t, st) {
    const gait = st === 'rest' ? 0 : Math.sin(t * 3 * j.speed + j.phase);
    ctx.strokeStyle = '#2a2332'; ctx.lineWidth = 1;
    for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 3; i++) {
      const lx = s * 6, ly = -3 + i * 3, k = (i % 2 ? gait : -gait) * 1.2;
      line(ctx, lx, ly, lx + s * 4, ly + 2 + k, '#2a2332', 1);
    }
    ctx.beginPath(); // dark hexagon shell
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + TAU / 12, px = Math.cos(a) * 7, py = Math.sin(a) * 6 - 3; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.closePath(); ctx.fillStyle = '#1d1a26'; ctx.fill();
    ctx.strokeStyle = '#3a2f42'; ctx.lineWidth = 1; ctx.stroke();
    line(ctx, -6, -3, 6, -3, '#3a2f42', .8); // shell ridge
    const g = .5 + .5 * Math.sin(t * 2.4 * j.speed + j.phase); // red glint
    ctx.strokeStyle = rgba('#ff5a5a', .35 + .55 * g); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-4, -6.5); ctx.lineTo(2, -7.5); ctx.stroke();
    ctx.fillStyle = rgba('#ff5a5a', .5 + .5 * g); ctx.beginPath(); ctx.arc(3, -6, 1, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2a2332'; ctx.beginPath(); ctx.arc(7.5, -3, 2.2, 0, TAU); ctx.fill(); // head
    ctx.fillStyle = rgba('#ff5a5a', .8); ctx.fillRect(8.6, -4, .8, .8);
  }

  /** Render a NOISE slime trail. Caller owns the state: trail = array of
    * {x, y, age} samples (age in seconds; drop entries older than
    * Pests.TRAIL_LIFE). Shimmering violet slime fades over 20 s. Pure.
    */
  function drawTrail(ctx, o) {
    const tr = Array.isArray(o.trail) ? o.trail : [], t = o.t || 0;
    ctx.save();
    for (let i = 0; i < tr.length; i++) {
      const p = tr[i]; if (!p) continue;
      const age = typeof p.age === 'number' ? p.age : 0;
      if (age < 0 || age >= TRAIL_LIFE) continue;
      const a = 1 - age / TRAIL_LIFE;
      ctx.fillStyle = rgba('#b9b0ff', a * .22);
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 3.2 * a + 1, 1.4 * a + .5, 0, 0, TAU); ctx.fill();
      const tw = .5 + .5 * Math.sin(t * 5 + i * 1.7); // shimmer
      ctx.fillStyle = rgba('#e8e4ff', a * tw * .5); ctx.fillRect(p.x - .7, p.y - .7, 1.4, 1.4);
    }
    ctx.restore();
  }

  global.Pests = Object.freeze({
    TYPES, PESTS, REGIONS, REGION_LIST: Object.freeze(REGION_LIST.slice()),
    MAX_SLOW, TRAIL_LIFE, AUTOTOOL,
    hostPalette, pestParams, spawnCluster, pickTarget, growthPenalty,
    autotoolCheck, clearReward, drawPest, drawTrail,
  });
})(typeof window === 'undefined' ? globalThis : window);

/* ===================== INTEGRATION.md =====================
 * Global API surface — window.Pests (frozen):
 *   Pests.TYPES      — {HALLUCINATION, NOISE, DRIFT, JAILBREAK}
 *   Pests.PESTS      — per-type defs {id, name, ico, lore, tell, drain, xp,
 *                      speed, radius, ...} (JAILBREAK.prefers =
 *                      ['REFUTE','GROUNDING'] — Policy-yielding flowers)
 *   Pests.REGIONS    — 8 fixed screen regions (compass edges) with base
 *                      cluster angles; Pests.REGION_LIST — their names
 *   Pests.MAX_SLOW   — 0.85: the drain cap fraction (no-fail guarantee)
 *   Pests.TRAIL_LIFE — 20 s NOISE slime-trail fade
 *   Pests.AUTOTOOL   — {0:{n:Infinity},1:{n:5,cd:4},2:{n:3,cd:2.5},3:{n:3,cd:2.5}}
 *   Pests.hostPalette(hostType) — {hostType, base, glow}: the host crop's
 *                      flora palette at 85% saturation (mimic dressing)
 *   Pests.pestParams(seed) — deterministic jitter {phase, speed, scale, variant}
 *   Pests.spawnCluster({type, region?, count?, width, height, cx?, cy?,
 *                      rng?, t?, spread?}) — cluster descriptor
 *                      {type, region, angle, count, members[{x,y,seed,
 *                      facing,phase}], target:null}; members spawn off-screen
 *                      at the region edge facing the garden center
 *   Pests.pickTarget(plants, type, rng?) — plant a cluster should head for;
 *                      avoids high pestDeter (ROCK aura); JAILBREAK prefers
 *                      REFUTE/GROUNDING. Pure.
 *   Pests.growthPenalty(pests, plant, growthThisTick) — {drain, slowed,
 *                      count, capped}. pests = [{type}] or {TYPE:count};
 *                      plant = {pestResist?, pestDeter?}. drain ∈
 *                      [0, growthThisTick × MAX_SLOW] — growth never goes
 *                      negative, progress never reverses (no-fail, §6).
 *   Pests.autotoolCheck(count, level, now, lastClearT) — {clear, level,
 *                      threshold, cooldown, reason}; PLAN §5 Autotool.
 *   Pests.clearReward(pests) — small XP for clearing ([{type}] or {TYPE:count})
 *   Pests.drawPest(ctx, {type, x, y, t, seed, facing, state, hostType}) —
 *                      pure live-draw (drawFauna style, never cached).
 *                      HALLUCINATION ignores t entirely (stillness tell).
 *   Pests.drawTrail(ctx, {trail, t}) — caller-owned [{x,y,age}] slime trail,
 *                      shimmering, fades over Pests.TRAIL_LIFE seconds.
 *
 * Call sites the game adds (index.html, after flora.js + lineage.js):
 *   A. Script tags: <script src="pests.js"></script> after flora.js.
 *   B. Spawn window: const c = Pests.spawnCluster({type, region, count,
 *      width, height, t}); c.target = Pests.pickTarget(plants, type);
 *      walk c.members toward c.target at Pests.PESTS[type].speed.
 *   C. Growth tick, per plant: const g = baseGrowth(plant);
 *      const pen = Pests.growthPenalty(pestsOn(plant), plant, g);
 *      plant.progress += g - pen.drain;  // never negative, never reverses
 *   D. Autotool tick: const a = Pests.autotoolCheck(clusterCount,
 *      S.hatzLevels.autotool, t, S.lastAutotoolT); if (a.clear) {
 *      clear the cluster; S.xp += Pests.clearReward(pests);
 *      S.lastAutotoolT = t; }
 *   E. Render (live layer, after cached plants): Pests.drawPest(ctx, {...})
 *      per pest; for NOISE, sample {x,y,age} trail points as it crawls and
 *      Pests.drawTrail(ctx, {trail, t}) before the slug; drop points older
 *      than Pests.TRAIL_LIFE.
 * ========================================================= */


// ---- visitors.js ----
/* Hatzfarm — visitors & attractiveness, PER SPACE (Milestone S3; PLAN.md §2b, §7, §10 "Succession milestones").
 *
 * Standalone, dependency-free module. Sets ONE frozen global: `Visitors`.
 * Load AFTER succession.js / lineage.js and BEFORE the inline game script:
 *   <script src="succession.js"></script><script src="lineage.js"></script>
 *   <script src="visitors.js"></script>
 * May reference Lineage when loaded (guarded with typeof); works alone and in
 * node (`vm` / `require`): attaches to globalThis and module.exports.
 *
 * THE RULE (Jesse, 2026-11-20): visible synergy effects only work WITHIN ONE
 * SPACE. Everything in this file is evaluated per Space and then averaged;
 * no component, set, harmony pair or synergy ever reads across Spaces, so
 * nothing can leak. A change inside Space A leaves perSpace[B] byte-identical.
 *
 * SNAPSHOT CONTRACT — Visitors.score(gardenSnapshot) takes (PRIMARY shape):
 *   gardenSnapshot = {
 *     spaces: [ Succession.snapshot(s0), Succession.snapshot(s1), Succession.snapshot(s2) ],
 *              // each: {space:0|1|2, kind:'sales'|'dev'|'ops', stage:0..9, lineage,
 *              //        layers:{rockPlaced..aurora}, stand:{unlocked,stock,sold}|null,
 *              //        blooms:[{key, mature, artifact, level, staleDays?, lineage?}], butterflies:n}
 *              // OPTIONAL extras the integrator may add to a space entry:
 *              //   model (tier-2 id), frontier (tier-3 id) — tier-sensitive recipes
 *              //   (Retrieval Glow, Constitutional Trellis, Distillation Fountain,
 *              //   MoE Meadow, Long Context Garden, Alignment Bloom) need them;
 *              //   `lineage` may itself be a model/frontier id and is then used.
 *              //   stand.bouquets:[{artifact}] or stand.artifacts:n — Market Day
 *              //   reads distinct bouquet artifacts; when absent it is inferred
 *              //   from harvested blooms (level ≥ 1) in that Space.
 *              //   bloom.staleDays — >STALE_DAYS (2) while mature = stale (−5).
 *     pests: [{space, type?}],              // type 'beetle' = jailbreak beetle; counted in that Space
 *     decor: [{space, blocking?}],          // blocking !== false → −4 in that Space
 *     hatz:  {spaces, automodel, autotool, activate},   // Hatz levels (0 default), garden-wide
 *     lineage?: {model?, frontier?},        // garden-wide defaults for every Space's model/frontier
 *     magnet?, now?
 *   }
 *   LEGACY shape (pre-pivot M7: {spaces:[{id,row,col}], flora:[{type,space,mature,artifact,
 *   tags,lineage,model,frontier,staleDays,evo}], pests, decor, hatz, magnet}) is still
 *   accepted — detected by `flora` present / no `stage` on the spaces entries. Beds are
 *   bucketed into the 3 Spaces by column third (left→0 sales, middle→1 dev, right→2 ops,
 *   like Succession.migrateFromGrid); flora become blooms (type = bloom key, MOSS/TREE/
 *   VINE/ROCK/FERN raise the inferred stage); the Space stage is inferred as the highest
 *   host stage present. Legacy gardens therefore score, but most new-vocabulary recipes
 *   won't fire for them. The new shape is primary.
 *
 * BREAKDOWN SHAPE — Visitors.score(...) returns (PURE):
 *   {
 *     total,                                 // 0–1000 = Σ perSpace[i].total / 3
 *     coherence, harmony, variety, tidiness, aura,   // garden-level = mean of the 3 Spaces
 *     perSpace: [ {space, kind, name, stage, coherence, harmony, variety, tidiness, aura, total,
 *                  sets, harmonyPairs, activeSynergies, tidinessPenalties, standDraw} ×3 ],
 *     sets, harmonyPairs, tidinessPenalties, // unions of the per-Space lists, each item tagged {space}
 *     activeSynergies,                       // union, each {id,name,flavor,effect,aura,space,kind?}
 *     visitorsPerDay, standDraw, moment
 *   }
 *   Component semantics (PLAN §7, scoped to a Space; each Space scores 0–1000 on its own):
 *   - Coherence 300: a set = 3+ mature artifact-holding blooms in the SAME Space sharing a
 *     topic tag (tags from the artifact: ANSWER/DOC/AUTOMATION/POLICY → ARTIFACTS[].tags);
 *     60 + 15 × min(|set|−3, 2); NAMED_RECIPES ×2.
 *   - Harmony 250: every mature artifact bloom in a Space is adjacent to every other.
 *     HARMONY matrix per pair (DOC↔POLICY +4, DOC↔ANSWER +4, ANSWER↔AUTOMATION +4,
 *     POLICY↔ANSWER +3, AUTOMATION↔POLICY −3, same artifact −2); +1 when the two blooms
 *     sit on ADJACENT SUCCESSION LAYERS (rock–moss, moss–ferns, tree–vines,
 *     vines–bromeliads; GROUNDING/REFUTE live on the rock group); +2 lineage affinity only
 *     when both blooms carry an explicit matching `lineage` (Succession blooms don't, so
 *     this is off by default — a Space's blooms all share its lineage anyway).
 *   - Variety 150: 25 × artifact types present + 10 × distinct tags (max 10)
 *     + SUCCESSION BONUS 10 × max(0, stage − 4) (i.e. +10 per stage ≥ 5, up to +50 at
 *     climax — a climax Space is naturally more varied). Capped at 150.
 *   - Tidiness 200, start 200: −8 per pest in the Space, −5 per stale mature-unharvested
 *     bloom (mature && staleDays > STALE_DAYS=2; staleDays missing → 0, never stale),
 *     −6 per duplicate bloom key beyond 2 (kept for legacy; impossible with Succession),
 *     −4 per blocking decor in the Space. Empty Spaces cost nothing.
 *   - Synergy Aura 100: 25–50 per active synergy IN THAT SPACE, MAX 3 PER SPACE
 *     ([DECISION] max-3 cap is now per Space), capped at 100.
 *
 * SYNERGIES (Visitors.SYNERGIES; each recipe tests ONE Space's normalized snapshot).
 *   "N blooms holding artifact X" = Σ (1 + level) over MATURE blooms of that artifact
 *   (there is one bloom per key, so harvest levels count — PLAN "GROUNDING/REFUTE levels
 *   count"). mature(KEY) = that bloom is open and mature. Kind-specific recipes only
 *   fire in their kind (signature synergies).
 *   id                      | test (one Space)                                                                      | effect / aura
 *   complianceShowcase      | Anthropic family · POLICY blooms ≥ 3 (levels count) · Spaces Lv2                     | +20% resilience; auditors always stamp · 50
 *   longContextGarden       | frontier glm · layers.mossReach ≥ 1 · DOC blooms ≥ 2 (RETRIEVAL/CHAIN, levels count) | Harmony range extends; light-thread lattice · 50
 *   swarmBloom              | Open-weight family · stage ≥ 6 · AUTOMATION blooms ≥ 2 · Activate Lv1              | cd −20%; automations self-harvest 24h · 25
 *   retrievalGlow           | mature RETRIEVAL · mature PROMPT · any tier-2 model                                   | answers +1 star; hallucination weeds −50% · 25
 *   redTeamThicket          | OpenAI family · a jailbreak beetle pest IN THIS SPACE · Automodel Lv2                 | beetles convert to fertilizer · 25
 *   searchCascade           | Google family · mature GREP · layers.canopyRadius ≥ .8 · Autotool Lv1               | +15% growth downstream of the canopy · 25
 *   constitutionalTrellis   | Anthropic tier-2 model · POLICY blooms ≥ 3 · mature PROMPT · stage ≥ 6 (vines)      | trellis answers immune to drift · 25
 *   distillationFountain    | frontier + same-lineage tier-2 model · Automodel Lv2                                   | xp +25% garden-wide 24h · 50
 *   functionCallGrove       | Autotool Lv3 · mature TOOLCALL · 3 distinct artifact types mature                    | that automation harvests any layer · 25
 *   moeMeadow               | Open-weight tier-2 model · one mature bloom of EACH artifact type · Activate Lv2     | counts as a set of every type · 25
 *   alignmentBloom          | any frontier · stage 9 · all four artifact types mature · Spaces Lv3                 | +50 permanent aura; Garden Card frame · 50
 *   marketDay      (sales)  | stand unlocked · stock ≥ 6 · bouquets of ≥ 2 different artifacts                    | visitors buy 2 bouquets per tour · 25
 *   specimenEscape (dev)    | stage ≥ 7 · 4+ distinct bloom keys open · mature TEMPERATURE                         | a volunteer bloom opens free, occasionally · 25
 *   guildPlanting  (ops)    | stage ≥ 6 · TOOLCALL + GROUNDING + RETRIEVAL all mature (the permaculture guild)     | pests in this Space drain 30% less · 25
 *   Visitors.evaluate(gardenSnapshot) → union of active synergies, each tagged {space}.
 *   Visitors.evaluateSpace(spaceSnapshot, hatz?, pests?) → that Space's active list (max 3).
 *   The integrator applies effects (marketDay → sell 2 via Succession.sellBouquet;
 *   guildPlanting → pass a 0.7 drain multiplier to pests; specimenEscape → occasional
 *   free Succession.openBloom) — this module only reports them.
 *
 * VISITORS
 *   Visitors.visitorsPerDay(magnet, moment, standDraw) = 2 + magnet/100 + Σ standDraw
 *   (+1 at Curated Corner and above). breakdown.standDraw = Σ Succession-style
 *   stand draw (stock / 12) over sales Spaces — a stocked stand draws visitors.
 *   Visitors.pickVisitor(breakdown, rng, opts) — weighted archetype pick (PLAN §7 table)
 *   with KIND PREFERENCE: the best Space (highest perSpace total; opts.bestKind
 *   overrides) doubles its archetype's weight — MSP Client ↔ sales, Auditor ↔ ops,
 *   End-user ↔ dev. CEO / lineage model unchanged. opts = {lineage, familiesPresent, force}.
 *   Visitors.zoneScores(breakdown, snapshot?) → [{space, score}] = perSpace totals, sorted desc.
 *   Visitors.planTour(gardenSnapshot, breakdown?, pick?, rng?) → TOUR PLAN:
 *     { visitor: pick, spaces: [ids in visit order — top 2 by perSpace total],
 *       zones: same as spaces (legacy alias), inspections: [{space, bloomKey, artifact}] (3 total,
 *       drawn from mature blooms in the toured Spaces), synergy: first active synergy in the first
 *       Space (or null), quote, leaves, buysAt: 0 | null }
 *     buysAt = 0 (the sales Space id) when the tour includes the Flower Garden AND its stand has
 *     stock: MSP clients ALWAYS buy; everyone else with p = 0.5. The integrator calls
 *     Succession.sellBouquet(space0) when the walker reaches the stand (×2 under Market Day).
 *   Quotes: QUOTES[archetype] + KIND_QUOTES[archetype][kind]; planTour draws kind quotes for the
 *   first toured Space half the time.
 *
 * DISPLAY MOMENTS stay garden-level on breakdown.total (300/600/900/1000):
 *   Visitors.displayMoment(score), Visitors.MOMENTS. Visitors.gardenCard(gardenSnapshot, opts)
 *   → {title, name, moment, score, components, sets, synergies, spaces:[{space, name, kind, stage,
 *   total, signature}], crest, foil, generatedAt}; signature = the Space's kind-specific synergy
 *   if active, else its first active synergy, else null.
 *
 * DRAWING — Visitors.drawVisitor(ctx, {species, x, y, t, facing, state, seed, lineage, scale}):
 *   pure live-draw of the 5 archetypes (unchanged from M7).
 *
 * This file is owned by the S3 visitor worker. index.html, succession.js, flora.js,
 * lineage.js, pests.js, space-render.js are owned by other workers/the integrator.
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  function hash(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function rng(seed) { let a = hash(seed); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a})`; }
  function line(c, x, y, xx, yy, color, width) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x, y); c.lineTo(xx, yy); c.stroke(); }

  // ---------- lineage fallbacks (Lineage used when loaded; these keep the module standalone) ----------
  const FAMS = ['anthropic', 'openai', 'open', 'google'];
  const FAM_COL = { anthropic: '#e0875a', openai: '#4fb3e8', open: '#3f9b5c', google: '#d65ad6' };
  const MODEL_FALLBACK = {
    haiku: { tier: 2, family: 'anthropic' }, sonnet: { tier: 2, family: 'anthropic' }, opus: { tier: 2, family: 'anthropic' },
    luna: { tier: 2, family: 'openai' }, terra: { tier: 2, family: 'openai' }, sol: { tier: 2, family: 'openai' },
    qwen: { tier: 2, family: 'open' }, minimax: { tier: 2, family: 'open' }, deepseek: { tier: 2, family: 'open' },
    gemma: { tier: 2, family: 'google' }, carbon: { tier: 2, family: 'google' }, argon: { tier: 2, family: 'google' },
    fable: { tier: 3, native: 'anthropic' }, astra: { tier: 3, native: 'openai' },
    glm: { tier: 3, native: 'open' }, neon: { tier: 3, native: 'google' },
  };
  function modelInfo(id) {
    if (id == null) return null;
    if (typeof global.Lineage !== 'undefined' && global.Lineage.byId) { const L = global.Lineage.byId(String(id).toLowerCase()); if (L) return { tier: L.tier, family: L.family || L.native, native: L.native }; }
    return MODEL_FALLBACK[String(id).toLowerCase()] || null;
  }
  function famOf(v) {
    if (v == null) return null;
    if (typeof v === 'number') return FAMS[clamp(v | 0, 0, 3)];
    const s = String(v).toLowerCase();
    if (s === 'anthropic' || s === 'openai' || s === 'google') return s;
    if (s === 'open' || s === 'open-weight') return 'open';
    const m = modelInfo(s);
    return m ? (m.family || m.native) : null;
  }
  function famColor(v) { const f = famOf(v); return f ? FAM_COL[f] : '#b9b0ff'; }
  const tierOf = id => { const m = modelInfo(id); return m ? m.tier : 0; };

  // ---------- the three Spaces & the succession vocabulary (mirrors succession.js; local so the module stands alone) ----------
  const KIND_BY_ID = Object.freeze(['sales', 'dev', 'ops']);
  const KIND_NAME = Object.freeze({ sales: 'The Flower Garden', dev: 'The Glasshouse', ops: 'The Food Forest' });
  const KIND_ID = Object.freeze({ sales: 0, dev: 1, ops: 2 });
  // Bloom key → {layer group index in succession order, host stage, default artifact}.
  // Layer groups: 0 rock(+lichen) · 1 moss · 2 ferns · 3 tree · 4 vines · 5 bromeliads.
  const BLOOM_DEF = Object.freeze({
    GROUNDING: { group: 0, stage: 2, artifact: 'POLICY' }, REFUTE: { group: 0, stage: 2, artifact: 'POLICY' },
    PROMPT: { group: 1, stage: 3, artifact: 'ANSWER' }, TEMPERATURE: { group: 1, stage: 3, artifact: 'ANSWER' },
    RETRIEVAL: { group: 3, stage: 5, artifact: 'DOC' }, GREP: { group: 3, stage: 5, artifact: 'AUTOMATION' },
    TOOLCALL: { group: 4, stage: 6, artifact: 'AUTOMATION' }, CHAIN: { group: 4, stage: 6, artifact: 'DOC' }, ROUTING: { group: 4, stage: 6, artifact: 'ANSWER' },
    SUBAGENT: { group: 5, stage: 7, artifact: 'AUTOMATION' },
  });
  // Adjacent layer pairs in the succession order (PLAN §7 harmony bonus): rock–moss, moss–ferns, tree–vines, vines–bromeliads.
  const ADJ_GROUPS = Object.freeze(new Set(['0|1', '1|2', '3|4', '4|5']));
  const LEGACY_STRUCT_STAGE = Object.freeze({ ROCK: 1, LICHEN: 2, MOSS: 3, FERN: 4, TREE: 5, VINE: 6, BROMELIAD: 7 });
  const STALE_DAYS = 2;
  const STAND_CAP = 12;

  // ---------- artifacts (the 4 harvest types; PLAN §2) ----------
  const ARTIFACTS = Object.freeze({
    ANSWER: Object.freeze({ name: 'Nectar', icon: '💬', tags: Object.freeze(['resolution', 'retrieval', 'authn']) }),
    DOC: Object.freeze({ name: 'Pressed Leaf', icon: '📄', tags: Object.freeze(['grounding', 'retrieval', 'citation']) }),
    AUTOMATION: Object.freeze({ name: 'Compost Loop', icon: '⚙️', tags: Object.freeze(['automation', 'resolution']) }),
    POLICY: Object.freeze({ name: 'Seed Law', icon: '📜', tags: Object.freeze(['authz', 'audit', 'citation']) }),
  });
  const ART_KEYS = Object.freeze(['ANSWER', 'DOC', 'AUTOMATION', 'POLICY']);
  const NAMED_RECIPES = Object.freeze([
    Object.freeze({ name: 'Access Control', tags: Object.freeze(['authn', 'authz', 'audit']) }),
    Object.freeze({ name: 'Grounded Retrieval', tags: Object.freeze(['retrieval', 'grounding', 'citation']) }),
    Object.freeze({ name: 'Closed Loop', tags: Object.freeze(['automation', 'resolution', 'audit']) }),
  ]);
  const HARMONY = Object.freeze({
    'DOC|POLICY': 4, 'DOC|ANSWER': 4, 'ANSWER|AUTOMATION': 4, 'POLICY|ANSWER': 3, 'AUTOMATION|POLICY': -3,
  });

  // ---------- snapshot normalization ----------
  function normBloom(b) {
    b = b || {};
    const key = String(b.key || b.type || '').toUpperCase();
    const def = BLOOM_DEF[key];
    let artifact = b.artifact ? String(b.artifact).toUpperCase() : (def ? def.artifact : (ARTIFACTS[key] ? key : null));
    if (artifact && !ARTIFACTS[artifact]) artifact = null;
    const tags = Array.isArray(b.tags) ? b.tags.map(t => String(t).toLowerCase()) : (artifact ? ARTIFACTS[artifact].tags.slice() : []);
    return {
      key, artifact, tags, mature: b.mature !== undefined ? !!b.mature : !!artifact,
      level: num(b.level, 0), staleDays: num(b.staleDays, 0), group: def ? def.group : -1,
      lineage: b.lineage != null ? famOf(b.lineage) : null,
    };
  }
  function normSpace(raw, idx, gl) {
    raw = raw || {};
    const id = clamp(num(raw.space !== undefined ? raw.space : raw.id, idx) | 0, 0, 2);
    const kind = KIND_BY_ID.indexOf(raw.kind) >= 0 ? raw.kind : KIND_BY_ID[id];
    const lin = raw.lineage != null ? String(raw.lineage).toLowerCase() : null;
    let model = raw.model != null ? String(raw.model).toLowerCase() : (gl.model || null);
    let frontier = raw.frontier != null ? String(raw.frontier).toLowerCase() : (gl.frontier || null);
    if (lin && tierOf(lin) === 2 && !raw.model) model = lin;
    if (lin && tierOf(lin) === 3 && !raw.frontier) frontier = lin;
    if (model && tierOf(model) === 3) { frontier = frontier || model; model = null; }
    if (model && tierOf(model) !== 2) model = null;
    if (frontier && tierOf(frontier) !== 3) frontier = null;
    const family = famOf(raw.lineage) || (model && famOf(model)) || (frontier && famOf(frontier)) || null;
    const layers = Object.assign({}, raw.layers || {});
    const st = raw.stand;
    const stand = st ? {
      unlocked: !!st.unlocked, stock: num(st.stock, Array.isArray(st.bouquets) ? st.bouquets.length : 0) | 0, sold: num(st.sold, 0),
      artifacts: Array.isArray(st.bouquets) ? new Set(st.bouquets.map(x => String((x && x.artifact) || '').toUpperCase()).filter(Boolean)).size
        : Array.isArray(st.artifacts) ? new Set(st.artifacts.map(String)).size : num(st.artifacts, -1),
    } : null;
    const blooms = (raw.blooms || []).map(normBloom);
    return {
      space: id, kind, name: KIND_NAME[kind], stage: clamp(num(raw.stage, 0) | 0, 0, 9), lineage: raw.lineage,
      family, model, frontier, layers, stand, blooms, butterflies: num(raw.butterflies, 0),
      holders: blooms.filter(b => b.mature && b.artifact), pests: [], decor: [],
    };
  }
  function isLegacy(snap) {
    if (Array.isArray(snap.flora) || Array.isArray(snap.plants)) return true;
    const sp = Array.isArray(snap.spaces) ? snap.spaces : [];
    return sp.length > 0 && sp.every(s => s && s.stage === undefined && s.blooms === undefined);
  }
  /** Legacy (M7 grid) → 3 Spaces by column third, like Succession.migrateFromGrid. */
  function legacyToSpaces(snap) {
    const beds = Array.isArray(snap.spaces) && snap.spaces.length ? snap.spaces : Array.from({ length: 9 }, (_, id) => ({ id, row: Math.floor(id / 3), col: id % 3 }));
    const cols = Math.max(1, ...beds.map(b => num(b.col, 0) + 1));
    const bucket = bed => { const b = beds.find(x => x.id === bed); return b ? clamp(Math.floor(num(b.col, 0) * 3 / cols), 0, 2) : 1; };
    const spaces = [0, 1, 2].map(i => ({ space: i, kind: KIND_BY_ID[i], stage: 0, lineage: null, layers: {}, stand: null, blooms: [], butterflies: 0, _fams: new Map() }));
    for (const f of (snap.flora || snap.plants || [])) {
      if (!f) continue;
      const s = spaces[bucket(f.space)];
      const type = String(f.type || '').toUpperCase();
      if (LEGACY_STRUCT_STAGE[type] && !f.artifact) { s.stage = Math.max(s.stage, LEGACY_STRUCT_STAGE[type]); continue; }
      const def = BLOOM_DEF[type];
      const key = def ? type : (ARTIFACTS[type] ? 'RETRIEVAL' : type);
      const artifact = f.artifact ? String(f.artifact).toUpperCase() : (ARTIFACTS[type] ? type : (def ? def.artifact : null));
      const mature = f.mature !== undefined ? !!f.mature : !!artifact;
      s.blooms.push({ key, artifact, tags: f.tags, mature, level: f.evo ? 1 : 0, staleDays: f.staleDays, lineage: f.lineage });
      if (mature && BLOOM_DEF[key]) s.stage = Math.max(s.stage, BLOOM_DEF[key].stage);
      const fam = famOf(f.lineage) || famOf(f.model) || famOf(f.frontier);
      if (fam) s._fams.set(fam, (s._fams.get(fam) || 0) + 1);
      if (f.model && tierOf(f.model) === 2) s.model = s.model || String(f.model).toLowerCase();
      if (f.frontier && tierOf(f.frontier) === 3) s.frontier = s.frontier || String(f.frontier).toLowerCase();
    }
    for (const s of spaces) { let best = null, n = 0; for (const [f, c] of s._fams) if (c > n) { best = f; n = c; } s.lineage = best; delete s._fams; }
    const remap = list => (list || []).map(p => Object.assign({}, p || {}, { space: bucket((p || {}).space) }));
    return { spaces, pests: remap(snap.pests), decor: remap(snap.decor), hatz: snap.hatz, magnet: snap.magnet, now: snap.now, lineage: snap.lineage };
  }
  function normalize(snap) {
    if (snap && snap.__norm) return snap;
    snap = snap || {};
    if (isLegacy(snap)) snap = legacyToSpaces(snap);
    const gl = snap.lineage && typeof snap.lineage === 'object' ? { model: snap.lineage.model ? String(snap.lineage.model).toLowerCase() : null, frontier: snap.lineage.frontier ? String(snap.lineage.frontier).toLowerCase() : null } : {};
    const raw = Array.isArray(snap.spaces) ? snap.spaces : [];
    const spaces = [0, 1, 2].map(i => normSpace(raw.find(s => s && (s.space === i || (s.space === undefined && s.id === i))) || raw[i] || { space: i }, i, gl));
    for (const p of (snap.pests || [])) { if (!p) continue; const s = spaces[clamp(num(p.space, 0) | 0, 0, 2)]; s.pests.push({ space: s.space, type: String(p.type || 'weed').toLowerCase() }); }
    for (const d of (snap.decor || [])) { if (!d) continue; const s = spaces[clamp(num(d.space, 0) | 0, 0, 2)]; s.decor.push({ space: s.space, blocking: d.blocking !== false }); }
    const hatz = snap.hatz || {};
    const families = new Set(), models = new Set(), frontiers = new Set();
    for (const s of spaces) { if (s.family) families.add(s.family); if (s.model) models.add(s.model); if (s.frontier) frontiers.add(s.frontier); }
    return {
      __norm: true, spaces, hatz: { spaces: hatz.spaces | 0, automodel: hatz.automodel | 0, autotool: hatz.autotool | 0, activate: hatz.activate | 0 },
      families, models, frontiers, magnet: num(snap.magnet, 0), now: snap.now || null,
    };
  }

  // ---------- synergies (11 recipes re-keyed to the succession vocabulary + 3 signatures; max 3 per Space) ----------
  const mature = (s, key) => s.blooms.some(b => b.key === key && b.mature);
  const artCount = (s, art) => s.holders.filter(b => b.artifact === art).reduce((n, b) => n + 1 + Math.max(0, b.level | 0), 0);
  const typesMature = s => new Set(s.holders.map(b => b.artifact)).size;
  const allTypes = s => ART_KEYS.every(t => s.holders.some(b => b.artifact === t));
  const modelFam = s => (s.model ? famOf(s.model) : null);
  const layer = (s, k) => num(s.layers[k], 0);
  function standArtifacts(s) {
    if (!s.stand) return 0;
    if (s.stand.artifacts >= 0) return s.stand.artifacts;
    return new Set(s.blooms.filter(b => b.level > 0 && b.artifact).map(b => b.artifact)).size;
  }
  const SYNERGIES = Object.freeze([
    Object.freeze({ id: 'complianceShowcase', name: 'Glass Cloister', aura: 50,
      flavor: 'Constitutional AI — the rules read themselves to the model first.',
      effect: '+20% resilience in this Space; auditors always leave stamps',
      test: (s, g) => s.family === 'anthropic' && artCount(s, 'POLICY') >= 3 && g.hatz.spaces >= 2 }),
    Object.freeze({ id: 'longContextGarden', name: 'Slow Meadow', aura: 50,
      flavor: 'The garden remembers every weed it ever pulled.',
      effect: 'moss links into one light-thread lattice; harmony reaches every layer',
      test: s => s.frontier === 'glm' && layer(s, 'mossReach') >= 1 && artCount(s, 'DOC') >= 2 }),
    Object.freeze({ id: 'swarmBloom', name: 'Murmuration', aura: 25,
      flavor: 'Many small open models beat one big one, if you don\'t mind the buzzing.',
      effect: 'firefly swarm on the vines; cooldowns −20%; automations self-harvest 24h',
      test: (s, g) => s.family === 'open' && s.stage >= 6 && artCount(s, 'AUTOMATION') >= 2 && g.hatz.activate >= 1 }),
    Object.freeze({ id: 'retrievalGlow', name: 'Taproot Glow', aura: 25,
      flavor: 'Every answer grows in soil made of documents.',
      effect: 'tree prisms beam into the moss blooms; answers +1 star; hallucination weeds −50% here',
      test: (s, g) => mature(s, 'RETRIEVAL') && mature(s, 'PROMPT') && (!!s.model || g.models.size > 0) }),
    Object.freeze({ id: 'redTeamThicket', name: 'Red Team Thicket', aura: 25,
      flavor: 'The best defense is paying people to break your defense.',
      effect: 'beetles orbit a dark bloom and convert to fertilizer',
      test: (s, g) => s.family === 'openai' && s.pests.some(p => p.type === 'beetle') && g.hatz.automodel >= 2 }),
    Object.freeze({ id: 'searchCascade', name: 'Search Cascade', aura: 25,
      flavor: 'Water flows to whatever the canopy links to most.',
      effect: 'a watering-can of light cascades from the canopy; +15% growth downstream',
      test: (s, g) => s.family === 'google' && mature(s, 'GREP') && layer(s, 'canopyRadius') >= .8 && g.hatz.autotool >= 1 }),
    Object.freeze({ id: 'constitutionalTrellis', name: 'Constitutional Trellis', aura: 25,
      flavor: 'Critique-and-revise — the vine checks itself against the fence.',
      effect: 'policies grow into a trellis the vines climb; answers here are immune to drift',
      test: s => modelFam(s) === 'anthropic' && artCount(s, 'POLICY') >= 3 && mature(s, 'PROMPT') && s.stage >= 6 }),
    Object.freeze({ id: 'distillationFountain', name: 'Distillation Fountain', aura: 50,
      flavor: 'Teaching the intern everything minus the hallucinations.',
      effect: 'the big model pours light into the small one; xp +25% garden-wide 24h',
      test: (s, g) => !!s.frontier && !!s.model && (modelInfo(s.frontier) || {}).native === modelFam(s) && g.hatz.automodel >= 2 }),
    Object.freeze({ id: 'functionCallGrove', name: 'Handtool Grove', aura: 25,
      flavor: 'Give a model a hammer, every layer looks like a nail.',
      effect: 'gear-calyx blossoms open like toolboxes; Tool Call can harvest any layer here',
      test: (s, g) => g.hatz.autotool >= 3 && mature(s, 'TOOLCALL') && typesMature(s) >= 3 }),
    Object.freeze({ id: 'moeMeadow', name: 'Specialist Beds', aura: 25,
      flavor: 'Eight experts, one gardener, nobody admits who did the watering.',
      effect: 'all four blooms share one glowing root system; this Space counts as a set of every type',
      test: (s, g) => modelFam(s) === 'open' && allTypes(s) && g.hatz.activate >= 2 }),
    Object.freeze({ id: 'alignmentBloom', name: 'Quiet Bloom', aura: 50,
      flavor: 'The day the policies, docs, answers and jobs finally agree.',
      effect: 'aurora inside the circle; +50 permanent aura; unlocks the Garden Card frame',
      test: (s, g) => !!s.frontier && s.stage >= 9 && allTypes(s) && g.hatz.spaces >= 3 }),
    // Signature synergies — one per Space kind.
    Object.freeze({ id: 'marketDay', name: 'Market Day', aura: 25, kind: 'sales',
      flavor: 'The pipeline ends in a sale. The garden grows the inventory.',
      effect: 'visitors buy 2 bouquets per tour',
      test: s => s.kind === 'sales' && !!s.stand && s.stand.unlocked && s.stand.stock >= 6 && standArtifacts(s) >= 2 }),
    Object.freeze({ id: 'specimenEscape', name: 'Specimen Escape', aura: 25, kind: 'dev',
      flavor: 'The label said "experimental". The label is now three beds away.',
      effect: 'a volunteer bloom opens for free, occasionally',
      test: s => s.kind === 'dev' && s.stage >= 7 && new Set(s.blooms.map(b => b.key)).size >= 4 && mature(s, 'TEMPERATURE') }),
    Object.freeze({ id: 'guildPlanting', name: 'Guild Planting', aura: 25, kind: 'ops',
      flavor: 'Everything feeds something else. Nobody files a ticket.',
      effect: 'the permaculture guild — pests in this Space drain 30% less',
      test: s => s.kind === 'ops' && s.stage >= 6 && mature(s, 'TOOLCALL') && mature(s, 'GROUNDING') && mature(s, 'RETRIEVAL') }),
  ]);
  function evalSpace(s, g) {
    const active = [];
    for (const S of SYNERGIES) {
      if (active.length >= 3) break; // max 3 active per Space [DECISION]
      let ok = false; try { ok = !!S.test(s, g); } catch (e) { ok = false; }
      if (ok) active.push({ id: S.id, name: S.name, flavor: S.flavor, effect: S.effect, aura: S.aura, kind: S.kind || null, space: s.space });
    }
    return active;
  }
  /** Pure: one Space's active synergies (max 3). spaceSnap = Succession.snapshot(space). */
  function evaluateSpace(spaceSnap, hatz, pests) {
    const g = normalize({ spaces: [spaceSnap], hatz, pests: (pests || []).map(p => Object.assign({}, p, { space: spaceSnap && spaceSnap.space })) });
    return evalSpace(g.spaces[clamp((spaceSnap && spaceSnap.space) | 0, 0, 2)], g);
  }
  /** Pure: union of active synergies across the 3 Spaces, each tagged {space}. */
  function evaluate(snap) {
    const g = normalize(snap);
    return g.spaces.flatMap(s => evalSpace(s, g));
  }

  // ---------- attractiveness score (0–1000, pure, per Space then averaged) ----------
  function scoreSpace(s, g) {
    const sets = [];
    const seen = new Set(), byTag = new Map();
    s.holders.forEach((h, i) => { for (const tag of h.tags) { if (!byTag.has(tag)) byTag.set(tag, []); byTag.get(tag).push(i); } });
    for (const [tag, members] of byTag) {
      if (members.length < 3) continue;
      const sig = members.slice().sort().join('~');
      if (seen.has(sig)) continue;
      seen.add(sig);
      sets.push({ space: s.space, tag, size: members.length, score: 60 + 15 * Math.min(members.length - 3, 2), named: false });
    }
    const union = new Set(); for (const h of s.holders) for (const tag of h.tags) union.add(tag);
    for (const r of NAMED_RECIPES) {
      if (!r.tags.every(t => union.has(t))) continue;
      const n = s.holders.filter(h => h.tags.some(t => r.tags.indexOf(t) >= 0)).length;
      if (n >= 3) sets.push({ space: s.space, tag: r.name, recipe: r.tags.slice(), size: n, score: (60 + 15 * Math.min(n - 3, 2)) * 2, named: true });
    }
    const coherence = clamp(sets.reduce((t, x) => t + x.score, 0), 0, 300);
    let harmonyRaw = 0; const harmonyPairs = [];
    for (let i = 0; i < s.holders.length; i++) for (let j = i + 1; j < s.holders.length; j++) {
      const a = s.holders[i], b = s.holders[j];
      let v, kind;
      if (a.artifact === b.artifact) { v = -2; kind = 'duplicate'; }
      else { v = HARMONY[[a.artifact, b.artifact].sort().join('|')] || 0; kind = v > 0 ? 'affinity' : v < 0 ? 'discord' : 'none'; }
      if (a.group >= 0 && b.group >= 0 && ADJ_GROUPS.has([a.group, b.group].sort().join('|'))) { v += 1; kind += '+layer'; }
      if (a.lineage && a.lineage === b.lineage) { v += 2; kind += '+lineage'; }
      if (v === 0) continue;
      harmonyRaw += v;
      harmonyPairs.push({ space: s.space, a: { key: a.key, artifact: a.artifact }, b: { key: b.key, artifact: b.artifact }, score: v, kind });
    }
    const harmony = clamp(harmonyRaw, 0, 250);
    const typesPresent = new Set(s.holders.map(h => h.artifact));
    const tagsPresent = new Set(); for (const h of s.holders) for (const t of h.tags) tagsPresent.add(t);
    const successionBonus = 10 * Math.max(0, s.stage - 4);
    const variety = clamp(25 * typesPresent.size + 10 * Math.min(tagsPresent.size, 10) + successionBonus, 0, 150);
    const tidinessPenalties = []; let tidiness = 200;
    const pestCount = s.pests.length;
    if (pestCount) { tidiness -= 8 * pestCount; tidinessPenalties.push({ space: s.space, label: 'pests', count: pestCount, amount: -8 * pestCount }); }
    const stale = s.blooms.filter(b => b.mature && b.staleDays > STALE_DAYS).length;
    if (stale) { tidiness -= 5 * stale; tidinessPenalties.push({ space: s.space, label: 'stale mature-unharvested (>' + STALE_DAYS + ' days)', count: stale, amount: -5 * stale }); }
    const byKey = new Map(); for (const b of s.blooms) byKey.set(b.key, (byKey.get(b.key) || 0) + 1);
    let dupCount = 0; for (const n of byKey.values()) if (n > 2) dupCount += n - 2;
    if (dupCount) { tidiness -= 6 * dupCount; tidinessPenalties.push({ space: s.space, label: 'duplicate blooms beyond 2', count: dupCount, amount: -6 * dupCount }); }
    const blocking = s.decor.filter(d => d.blocking).length;
    if (blocking) { tidiness -= 4 * blocking; tidinessPenalties.push({ space: s.space, label: 'decor blocking a layer', count: blocking, amount: -4 * blocking }); }
    tidiness = clamp(tidiness, 0, 200);
    const activeSynergies = evalSpace(s, g);
    const aura = clamp(activeSynergies.reduce((t, x) => t + x.aura, 0), 0, 100);
    const total = clamp(coherence + harmony + variety + tidiness + aura, 0, 1000);
    const standDraw = s.stand && s.stand.unlocked ? clamp(s.stand.stock / STAND_CAP, 0, 1) : 0;
    return { space: s.space, kind: s.kind, name: s.name, stage: s.stage, coherence, harmony, variety, tidiness, aura, total,
      sets, harmonyPairs, activeSynergies, tidinessPenalties, standDraw, successionBonus };
  }
  function score(snap) {
    const g = normalize(snap);
    const perSpace = g.spaces.map(s => scoreSpace(s, g));
    const mean = k => perSpace.reduce((t, p) => t + p[k], 0) / 3;
    const total = clamp(mean('total'), 0, 1000);
    const standDraw = perSpace.reduce((t, p) => t + p.standDraw, 0);
    const moment = displayMoment(total);
    return {
      total, coherence: mean('coherence'), harmony: mean('harmony'), variety: mean('variety'), tidiness: mean('tidiness'), aura: mean('aura'),
      perSpace,
      sets: perSpace.flatMap(p => p.sets), harmonyPairs: perSpace.flatMap(p => p.harmonyPairs),
      activeSynergies: perSpace.flatMap(p => p.activeSynergies), tidinessPenalties: perSpace.flatMap(p => p.tidinessPenalties),
      visitorsPerDay: visitorsPerDay(g.magnet, moment, standDraw), standDraw, moment,
    };
  }

  // ---------- visitors (PLAN §7 table + kind preference) ----------
  const ARCHETYPES = Object.freeze([
    Object.freeze({ id: 'mspClient', name: 'Day Tripper', rarity: 1, weights: Object.freeze({ C: 35, H: 15, V: 20, T: 30 }), prefers: 'sales',
      leaves: 'retainer coins + 20% ticket seed' }),
    Object.freeze({ id: 'endUser', name: 'Wanderer', rarity: 1, weights: Object.freeze({ C: 10, H: 25, V: 35, T: 30 }), prefers: 'dev',
      leaves: 'stars + plants an answer seed' }),
    Object.freeze({ id: 'auditor', name: 'Surveyor', rarity: .6, weights: Object.freeze({ C: 30, H: 10, V: 5, T: 55 }), prefers: 'ops',
      leaves: 'compliance stamp — or a "finding" (pest bait) if Tidiness < 100' }),
    Object.freeze({ id: 'ceo', name: 'Estate Owner', rarity: .35, weights: Object.freeze({ C: 20, H: 20, V: 15, T: 45 }), auraX: 2,
      leaves: 'big tip + Garden Card endorsement' }),
    Object.freeze({ id: 'lineageModel', name: 'Cousin', rarity: .12, affinityOnly: true,
      leaves: '+25% growth 24h + Everbloom Crystal on first visit' }),
  ]);
  const QUOTES = Object.freeze({
    mspClient: Object.freeze(['We were told there would be a garden.', 'Do you take retainers? Asking for a friend.', 'Our tickets used to pile up like this. Now they bloom.']),
    endUser: Object.freeze(['I found the answer before I finished asking.', 'Five stars. Would get lost here again.', 'Can I plant one of these at home?']),
    auditor: Object.freeze(['Show me the policy that permits you to have policies.', 'Where is the evidence space? I\'ll wait.', 'This moss is undocumented. Literally.']),
    ceo: Object.freeze(['I want three of these on my desk by Monday.', 'Synergy. I said it first.', 'The board will love the aurora. Expense it.']),
    lineageModel: Object.freeze(['I wrote this. I was younger then.', 'Every parameter remembers this soil.', 'I was trained on gardens like this. Almost.']),
  });
  const KIND_QUOTES = Object.freeze({
    mspClient: Object.freeze({ sales: Object.freeze(['A bouquet? Wrap two. The board likes closure.', 'I came for a quote and left with tulips. Invoice me.']) }),
    endUser: Object.freeze({ dev: Object.freeze(['Is the Glasshouse supposed to be escaping?', 'Every specimen has a label and none of them agree.']) }),
    auditor: Object.freeze({ ops: Object.freeze(['The Food Forest feeds itself. Who signed off on that?', 'Pineapples are a bromeliad. I checked. Twice.']) }),
    ceo: Object.freeze({ sales: Object.freeze(['The stand pays for itself. I said that before it did.']) }),
  });
  /** Deterministic quote pick per archetype + seed (+ optional Space kind pool). */
  function quoteFor(archetype, seed, kind) {
    const base = QUOTES[archetype] || QUOTES.endUser;
    const kq = kind && KIND_QUOTES[archetype] && KIND_QUOTES[archetype][kind];
    const q = kq ? base.concat(kq) : base;
    return q[Math.floor(rng(seed === undefined ? 1 : seed)() * q.length) % q.length];
  }
  /** Visitors/day = 2 + magnet/100 + Σ standDraw (+1 at "Curated Corner" and above). */
  function visitorsPerDay(magnet, moment, standDraw) {
    const m = moment && moment.threshold !== undefined ? moment : displayMoment(0);
    return +(2 + num(magnet, 0) / 100 + num(standDraw, 0) + (m.threshold >= 300 ? 1 : 0)).toFixed(2);
  }
  function bestSpace(breakdown) {
    if (!breakdown || !Array.isArray(breakdown.perSpace) || !breakdown.perSpace.length) return null;
    return breakdown.perSpace.reduce((a, b) => (b.total > a.total ? b : a));
  }
  /** Pure weighted archetype pick. opts = {lineage, familiesPresent, force, bestKind}. */
  function pickVisitor(breakdown, rand, opts) {
    const b = breakdown || { total: 0, coherence: 0, harmony: 0, variety: 0, tidiness: 0, aura: 0 };
    const r = typeof rand === 'function' ? rand : Math.random;
    opts = opts || {};
    const fams = opts.familiesPresent ? new Set([...opts.familiesPresent].map(famOf).filter(Boolean)) : null;
    const affinity = famOf(opts.lineage);
    const best = bestSpace(b);
    const bestKind = opts.bestKind || (best ? best.kind : null);
    const c = clamp(b.coherence / 300, 0, 1), h = clamp(b.harmony / 250, 0, 1),
      v = clamp(b.variety / 150, 0, 1), t = clamp(b.tidiness / 200, 0, 1), a = clamp(b.aura / 100, 0, 1);
    const weights = ARCHETYPES.map(A => {
      if (opts.force === A.id) return 1e9;
      if (A.affinityOnly) return affinity && (!fams || fams.has(affinity)) ? A.rarity : 0;
      let w = A.rarity * (A.weights.C * c + A.weights.H * h + A.weights.V * v + A.weights.T * t) / 100;
      if (A.auraX) w += A.rarity * A.auraX * a * A.weights.T / 100;
      if (A.prefers && A.prefers === bestKind) w *= 2; // kind preference
      return w;
    });
    const total = weights.reduce((s, w) => s + w, 0);
    if (total <= 0) return { archetype: ARCHETYPES[1], weight: 0, quote: quoteFor('endUser', 1) };
    let pick = r() * total, idx = 0;
    for (; idx < weights.length - 1; idx++) { pick -= weights[idx]; if (pick <= 0) break; }
    const A = ARCHETYPES[idx];
    return { archetype: A, weight: +weights[idx].toFixed(4), quote: quoteFor(A.id, Math.floor(r() * 1e9)) };
  }
  /** Per-Space totals, sorted desc — the tour planner's input. Pure. */
  function zoneScores(breakdown, snapshot) {
    const b = breakdown && breakdown.perSpace ? breakdown : score(snapshot);
    return b.perSpace.map(p => ({ space: p.space, score: p.total })).sort((x, y) => y.score - x.score || x.space - y.space);
  }
  /** Tour planner (see header "VISITORS"). Pure given rand. */
  function planTour(snapshot, breakdown, visitorPick, rand) {
    const g = normalize(snapshot), b = breakdown && breakdown.perSpace ? breakdown : score(g);
    const r = typeof rand === 'function' ? rand : Math.random;
    const pick = visitorPick || pickVisitor(b, r);
    const spaces = zoneScores(b, g).slice(0, 2).map(z => z.space);
    const pool = [];
    for (const id of spaces) for (const h of g.spaces[id].holders) pool.push({ space: id, bloomKey: h.key, artifact: h.artifact });
    const inspections = [];
    for (let i = 0; i < 3 && pool.length; i++) inspections.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    const first = b.perSpace.find(p => p.space === spaces[0]) || b.perSpace[0];
    const synergy = (first && first.activeSynergies[0]) || null;
    const archetype = pick.archetype || ARCHETYPES[1];
    const leaves = archetype.id === 'auditor' && (first ? first.tidiness : b.tidiness) < 100 ? 'a "finding" (pest bait)' : archetype.leaves;
    const sales = g.spaces[KIND_ID.sales];
    const stocked = spaces.indexOf(sales.space) >= 0 && sales.stand && sales.stand.unlocked && sales.stand.stock > 0;
    const buysAt = stocked && (archetype.id === 'mspClient' || r() < .5) ? sales.space : null;
    let quote = pick.quote || quoteFor(archetype.id, 1);
    const firstKind = first ? first.kind : null;
    if (firstKind && KIND_QUOTES[archetype.id] && KIND_QUOTES[archetype.id][firstKind] && r() < .5) {
      const kq = KIND_QUOTES[archetype.id][firstKind]; quote = kq[Math.floor(r() * kq.length) % kq.length];
    }
    return { visitor: pick, spaces, zones: spaces, inspections, synergy, quote, leaves, buysAt };
  }

  // ---------- display moments (PLAN §7; garden-level on breakdown.total) ----------
  const MOMENTS = Object.freeze([
    Object.freeze({ threshold: 300, id: 'curated', name: 'Tended Corner', effect: '+1 visitor/day; first aura; one Space glows at dusk' }),
    Object.freeze({ threshold: 600, id: 'showcase', name: 'Open Gardens', effect: 'garden-wide evening glow; rare status items can spawn' }),
    Object.freeze({ threshold: 900, id: 'frontier', name: 'Frontier Garden', effect: 'aurora; guaranteed lineage-model visit; Garden Card auto-generates' }),
    Object.freeze({ threshold: 1000, id: 'aligned', name: 'Aligned', effect: 'seasonal spectacle one week, then gentle decay to 940 (re-earn loop, not loss)' }),
  ]);
  function displayMoment(scoreValue) {
    const s = clamp(num(scoreValue, 0), 0, 1000);
    let reached = null, next = null;
    for (const M of MOMENTS) { if (s >= M.threshold) reached = M; else { next = M; break; } }
    if (reached) return { threshold: reached.threshold, id: reached.id, name: reached.name, effect: reached.effect, next: next ? next.threshold : null };
    return { threshold: 0, id: null, name: 'Settling In', effect: '', next: MOMENTS[0].threshold };
  }
  /** Garden Card descriptor (Frontier Garden, 900) with a per-Space row. */
  function gardenCard(snapshot, opts) {
    const g = normalize(snapshot), b = score(g);
    opts = opts || {};
    const crestFamilies = [...g.families].map(id => ({ id, color: FAM_COL[id] || '#b9b0ff' }));
    const chain = [];
    if (g.families.size) chain.push([...g.families][0]);
    if (g.models.size) chain.push([...g.models][0]);
    if (g.frontiers.size) chain.push([...g.frontiers][0]);
    const spaces = b.perSpace.map(p => {
      const sig = p.activeSynergies.find(x => x.kind === p.kind) || p.activeSynergies[0] || null;
      return { space: p.space, name: p.name, kind: p.kind, stage: p.stage, total: p.total, signature: sig ? sig.name : null };
    });
    return {
      title: 'GARDEN CARD', name: opts.name || 'Hatzfarm',
      moment: b.moment, score: b.total,
      components: { coherence: b.coherence, harmony: b.harmony, variety: b.variety, tidiness: b.tidiness, aura: b.aura },
      sets: b.sets, synergies: b.activeSynergies, spaces,
      crest: { families: crestFamilies, chain },
      foil: !!opts.foil, generatedAt: g.now,
    };
  }

  // ---------- visitor rendering (pure live-draw, drawFauna style) ----------
  function vParams(seed) {
    const r = rng(seed === undefined ? 1 : seed);
    return { phase: r() * TAU, speed: .85 + r() * .3, scale: .9 + r() * .2, variant: Math.floor(r() * 3) };
  }
  /** Draw one visitor. Pure: no state mutation, no timers; animation comes
   * solely from the shared t clock. species: mspClient | endUser | auditor |
   * ceo | lineageModel. lineage (0..3 or family/model ref) tints the
   * lineageModel in its family color. state: walk | rest | act. */
  function drawVisitor(ctx, o) {
    const sp = String(o.species || 'endUser'), t = o.t || 0, f = o.facing === -1 ? -1 : 1, st = o.state || 'walk', j = vParams(o.seed);
    const ph = t * j.speed * 4 + j.phase, step = Math.sin(ph), step2 = Math.sin(ph + Math.PI), gait = st === 'walk' ? 1 : 0;
    const sc = (o.scale === undefined ? 1 : o.scale) * j.scale * (sp === 'ceo' ? 1.3 : 1);
    ctx.save(); ctx.translate(o.x || 0, o.y || 0); ctx.scale(f * sc, sc); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const bob = st === 'walk' ? Math.abs(Math.sin(ph)) * -1.2 : 0; ctx.translate(0, bob);
    const legs = (color, w) => { line(ctx, -1.6, -3, -1.6 + gait * step * 1.6, 1, color, w); line(ctx, 1.6, -3, 1.6 + gait * step2 * 1.6, 1, color, w); };
    if (sp === 'mspClient') {
      ctx.fillStyle = '#2a2332'; ctx.beginPath(); ctx.ellipse(0, -7, 4.4, 5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#d9a23a'; ctx.lineWidth = .8; ctx.stroke();
      ctx.fillStyle = '#e7dcc9'; ctx.beginPath(); ctx.arc(2.6, -13, 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1a26'; ctx.fillRect(3.6, -14, .8, .8);
      legs('#1d1a26', 1.4);
      // Briefcase glyph.
      ctx.fillStyle = '#494038'; ctx.fillRect(4.6, -6.5, 5.4, 4.4); ctx.strokeStyle = '#d9a23a'; ctx.lineWidth = .7; ctx.strokeRect(4.6, -6.5, 5.4, 4.4); line(ctx, 6.6, -6.5, 8, -6.5, '#d9a23a', 1);
      if (st === 'act') { ctx.fillStyle = '#d9a23a'; ctx.beginPath(); ctx.arc(7.3, -9, 1.1, 0, TAU); ctx.fill(); }
    } else if (sp === 'endUser') {
      ctx.fillStyle = '#4fb3e8'; ctx.beginPath(); ctx.ellipse(0, -7, 4.2, 4.8, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#a8e4ff'; ctx.lineWidth = .8; ctx.stroke();
      ctx.fillStyle = '#e8f4ff'; ctx.beginPath(); ctx.arc(2.4, -13, 2.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1a26'; ctx.fillRect(3.4, -14, .8, .8);
      legs('#2a5a7a', 1.4);
      if (st === 'act') for (let i = 0; i < 3; i++) { const u = ((t * 1.1 + i * .33) % 1 + 1) % 1; ctx.strokeStyle = rgba('#ffe9a8', (1 - u) * .8); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(5, -12, 2 + u * 7, 0, TAU); ctx.stroke(); }
    } else if (sp === 'auditor') {
      ctx.fillStyle = '#6a6578'; ctx.beginPath(); ctx.ellipse(0, -7, 4.2, 4.8, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#b9b0ff'; ctx.lineWidth = .8; ctx.stroke();
      ctx.fillStyle = '#e7dcc9'; ctx.beginPath(); ctx.arc(2.4, -13, 2.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1a26'; ctx.fillRect(3.4, -14, .8, .8);
      legs('#3a3545', 1.4);
      // Clipboard glyph, held forward.
      ctx.save(); ctx.translate(5.4, -8); ctx.rotate(-.15 + (st === 'act' ? Math.sin(t * 6) * .1 : 0));
      ctx.fillStyle = '#8a8578'; ctx.fillRect(-2.6, -3.4, 5.2, 7); ctx.strokeStyle = '#e7dcc9'; ctx.lineWidth = .7; ctx.strokeRect(-2.6, -3.4, 5.2, 7);
      ctx.fillStyle = '#d9a23a'; ctx.fillRect(-1.4, -4.2, 2.8, 1.4);
      line(ctx, -1.6, -1.4, 1.6, -1.4, '#16141b', .8); line(ctx, -1.6, .4, 1.6, .4, '#16141b', .8); line(ctx, -1.6, 2.2, .6, 2.2, '#16141b', .8);
      ctx.restore();
    } else if (sp === 'ceo') {
      ctx.fillStyle = '#1d1a26'; ctx.beginPath(); ctx.ellipse(0, -8, 5, 5.6, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#d9a23a'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#e7dcc9'; ctx.beginPath(); ctx.arc(2.8, -15, 2.9, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1a26'; ctx.fillRect(3.9, -16.2, .9, .9);
      // Gold tie.
      ctx.fillStyle = '#d9a23a'; ctx.beginPath(); ctx.moveTo(1.2, -11.4); ctx.lineTo(3.4, -10.8); ctx.lineTo(2.2, -4.6); ctx.closePath(); ctx.fill();
      legs('#0f0d14', 1.7);
      if (st === 'act') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const u = (t * .7) % 1; ctx.strokeStyle = rgba('#ffe9a8', (1 - u) * .6); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, -9, 8 + u * 9, 0, TAU); ctx.stroke(); ctx.restore(); }
    } else { // lineageModel — rendered in its family color, faint halo, floats.
      const col = famColor(o.lineage);
      const float = Math.sin(t * 1.6 + j.phase) * 1.6; ctx.translate(0, float - 3);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g2 = ctx.createRadialGradient(0, -8, 0, 0, -8, 13); g2.addColorStop(0, rgba(col, .5)); g2.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g2; ctx.fillRect(-13, -21, 26, 26); ctx.restore();
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, -8, 4, 5.2, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#e8e4ff'; ctx.lineWidth = .8; ctx.stroke();
      ctx.fillStyle = '#f0eaff'; ctx.beginPath(); ctx.arc(2.2, -14.5, 2.4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1a26'; ctx.fillRect(3.1, -15.5, .8, .8);
      // Parameter-spark trail.
      for (let i = 0; i < 3; i++) { const u = ((t * .8 + i * .37) % 1 + 1) % 1; ctx.fillStyle = rgba(col, (1 - u) * .7); ctx.fillRect(-5 - u * 8 - i * 2, -8 + Math.sin(u * 6 + i) * 2, 1.4, 1.4); }
      if (st === 'act') { ctx.strokeStyle = rgba('#e8e4ff', .7); ctx.lineWidth = .8; ctx.beginPath(); ctx.arc(0, -9, 9 + Math.sin(t * 3) * 1.5, 0, TAU); ctx.stroke(); }
    }
    ctx.restore();
  }


  const Visitors = Object.freeze({
    ARTIFACTS, NAMED_RECIPES, HARMONY, SYNERGIES, KIND_NAME, KIND_BY_ID, STALE_DAYS,
    score, evaluate, evaluateSpace, normalize,
    ARCHETYPES, QUOTES, KIND_QUOTES, quoteFor, pickVisitor, planTour, zoneScores, visitorsPerDay,
    MOMENTS, displayMoment, gardenCard,
    drawVisitor, famColor,
  });
  global.Visitors = Visitors;
  if (typeof module !== 'undefined' && module.exports) module.exports = Visitors;
})(typeof window === 'undefined' ? globalThis : window);


// ---- share.js ----
/* Hatzfarm — garden map + share card (Milestone M8c; PLAN.md §9, §10 M8).
 *
 * Standalone module. Sets ONE frozen global: `SHARE`.
 *   <script src="share.js"></script>   (after succession.js / space-render.js)
 * Works in the browser and in node (`vm` / `require`): attaches to globalThis
 * and also to module.exports when present. Everything here is READ-ONLY over
 * the save: no function mutates state, no timers own game state, no-fail by
 * construction (worst case is a blank canvas, never a thrown frame).
 *
 * WHAT THIS IS (PLAN §9): the end-screen "t-SNE of your garden" hoverable
 * scatter + the share card + the POWERED BY HATZ.AI branding pass.
 *
 * T-SNE GARDEN MAP — procedural, deterministic (no real t-SNE):
 *   SHARE.mapLayout(state, {w,h}) → layout
 *     One point per succession layer reached, per bloom and per butterfly,
 *     clustered by succession layer (rock…butterflies, + 'aligned' at 9) and
 *     coloured per Space. Positions come from a seeded rng keyed by
 *     `${space}:${kind}:${id}` — same save, same map, every time.
 *   SHARE.drawMap(ctx, layout, {t, hover}) — pure draw; hover point gets the
 *     game's monospace micro-label (panel #16141b, gold border-left) with the
 *     LLM-metaphor name.
 *   SHARE.hitTest(layout, x, y) → point|null (nearest within ~11px).
 *
 * SHARE CARD:
 *   SHARE.renderCard(state, opts?) → 1200×630 canvas. Dark card: three Space
 *     mini-renders (SpaceRender at t=0; stylised stage glyphs if unavailable),
 *     Space names + stage labels (stage 9 = "Aligned"), tokens, days tended,
 *     optional score/moment, POWERED BY HATZ.AI footer. Procedural only.
 *     opts: {score, moment, now}.
 *   SHARE.downloadCard(state, opts?) — canvas.toBlob → <a download> (browser).
 *
 * WIRING (index.html keeps a one-button + one-container footprint):
 *   SHARE.attach({getState, getScore?, mapButton?, overlay?}) — injects its
 *   own <style>, builds the overlay DOM on first open, wires the HUD "map"
 *   button, Esc/backdrop/✕ close, hover labels, a "save card" button and the
 *   branding footer. Returns {open, close, download, renderCard} or null when
 *   the overlay container is missing (headless harnesses).
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;
  function hash(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function rng(seed) { let a = hash(seed); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${clamp(a, 0, 1)})`; }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  const Suc = global.Succession || null;
  const SR = global.SpaceRender || null;
  const MONO = 'ui-monospace,SFMono-Regular,Consolas,monospace';
  // Succession clusters (short labels; names prefer Succession.STAGES — stage 9 is 'Aligned').
  const STAGE_META = Object.freeze([
    Object.freeze({ stage: 1, key: 'rock', label: 'bedrock', name: 'Bedrock', layerKey: 'rockPlaced', metaphor: 'the foundation model' }),
    Object.freeze({ stage: 2, key: 'lichen', label: 'lichen', name: 'Lichen Crust', layerKey: 'lichenCrust', metaphor: 'fine-tuning · RLHF · SOC 2' }),
    Object.freeze({ stage: 3, key: 'moss', label: 'moss', name: 'Moss', layerKey: 'mossReach', metaphor: 'shared memory / context window' }),
    Object.freeze({ stage: 4, key: 'ferns', label: 'ferns', name: 'Ferns', layerKey: 'fernCount', metaphor: 'self-correction' }),
    Object.freeze({ stage: 5, key: 'tree', label: 'old growth', name: 'Old Growth', layerKey: 'treeHeight', metaphor: 'the knowledge base' }),
    Object.freeze({ stage: 6, key: 'vines', label: 'vines', name: 'Vines', layerKey: 'vineStrands', metaphor: 'automations & chains' }),
    Object.freeze({ stage: 7, key: 'bromeliads', label: 'bromeliads', name: 'Bromeliads', layerKey: 'bromeliadCups', metaphor: 'agents / sessions' }),
    Object.freeze({ stage: 8, key: 'butterflies', label: 'pollinators', name: 'Pollinators', layerKey: 'butterflyArrival', metaphor: 'inference · requests become answers' }),
    Object.freeze({ stage: 9, key: 'aligned', label: 'aligned', name: 'Aligned', layerKey: 'aurora', metaphor: 'the synergy aura' }),
  ]);
  const HOST_STAGE = Object.freeze({ lichenCrust: 2, mossReach: 3, treeHeight: 5, vineStrands: 6, bromeliadCups: 7 });
  const RENDER_LAYER = Object.freeze({ lichenCrust: 'rock', mossReach: 'moss', treeHeight: 'tree', vineStrands: 'vines', bromeliadCups: 'bromeliads' });
  const SPACE_COLORS = Object.freeze({ sales: '#d65ad6', dev: '#4fb3e8', ops: '#3f9b5c' });
  const SPACE_NAMES = Object.freeze({ sales: 'The Flower Garden', dev: 'The Glasshouse', ops: 'The Food Forest' });
  const BLOOM_COLORS = Object.freeze({ PROMPT: '#4fb3e8', GROUNDING: '#5a7a4e', RETRIEVAL: '#6a60ff', TOOLCALL: '#d9a23a', CHAIN: '#8a85d8', TEMPERATURE: '#e06a3a', GREP: '#4fb3e8', ROUTING: '#d65ad6', SUBAGENT: '#3f9b5c', REFUTE: '#e0875a' });
  const ARTIFACT_NAMES = Object.freeze({ ANSWER: 'answer', POLICY: 'policy', DOC: 'doc', AUTOMATION: 'automation' });
  const BF_PHASE = Object.freeze({ caterpillar: 'a request lands · eating (retrieval)', chrysalis: 'reasoning · pupating', butterfly: 'an answer · pollinating the cups' });

  const stOf = sp => Suc ? Suc.stageOf(sp) : clamp(sp.stage | 0, 0, 9);
  const stageName = s => (Suc ? Suc.STAGES[s].name : STAGE_META[s - 1].name);
  const kindColor = (sp, i) => SPACE_COLORS[sp && sp.kind] || ['#d65ad6', '#4fb3e8', '#3f9b5c'][clamp(i | 0, 0, 2)];
  const kindName = (sp, i) => (sp && sp.name) || SPACE_NAMES[sp && sp.kind] || `Space ${(i | 0) + 1}`;

  /* ───────────── t-SNE garden map ───────────── */
  function place(p, col, si, colW, rowH, top) {
    const r = rng(p.id), a = r() * TAU, d = Math.sqrt(r()), j = Math.min(colW, rowH) * .22;
    p.x = col.x + Math.cos(a) * d * j;
    p.y = top + rowH * (si + .5) + Math.sin(a) * d * j * .9;
  }
  // Deterministic de-overlap inside one cluster (fixed order → fixed result).
  function relax(pts, minD, iter) {
    for (let k = 0; k < iter; k++) for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= minD) continue;
      if (d < 1e-4) { const an = (hash(a.id + '|' + b.id) % 360) * Math.PI / 180; dx = Math.cos(an); dy = Math.sin(an); d = 1; }
      const push = (minD - d) / 2 / d; a.x -= dx * push; a.y -= dy * push; b.x += dx * push; b.y += dy * push;
    }
  }
  function mapLayout(state, o) {
    o = o || {};
    const w = Math.max(200, o.w || 800), h = Math.max(160, o.h || 420);
    const spaces = ((state && Array.isArray(state.spaces)) ? state.spaces : []).filter(Boolean).slice(0, 3);
    const maxStage = spaces.length ? Math.max(0, ...spaces.map(stOf)) : 0;
    const points = [], links = [], columns = [];
    if (!maxStage) return { w, h, points, links, columns, empty: true };
    const padX = Math.max(24, w * .05), top = 56, bottom = h - 34;
    const colW = (w - padX * 2) / maxStage, rowH = (bottom - top) / 3;
    for (let s = 1; s <= maxStage; s++) columns.push({ stage: s, x: padX + (s - .5) * colW, label: STAGE_META[s - 1].label, metaphor: STAGE_META[s - 1].metaphor, points: [] });
    const colOf = s => columns[s - 1];
    spaces.forEach((sp, si) => {
      const st = stOf(sp), color = kindColor(sp, si), name = kindName(sp, si);
      let prev = null;
      for (let s = 1; s <= st; s++) {
        const meta = STAGE_META[s - 1], prog = clamp(num(sp.layers && sp.layers[meta.layerKey], s < st ? 1 : 0), 0, 1);
        const p = {
          id: `${sp.id}:L${s}`, space: sp.id, color, type: 'layer', stage: s, progress: prog, r: 5.5,
          lines: [{ t: `${name} · ${meta.name}`, col: color }, { t: meta.metaphor, col: '#ecebf3' }, { t: `stage ${s} · ${Math.round(prog * 100)}% established`, col: '#9a97ab' }],
        };
        place(p, colOf(s), si, colW, rowH, top); points.push(p); colOf(s).points.push(p);
        if (prev) links.push({ a: prev, b: p, color });
        prev = p;
      }
      for (const b of Array.isArray(sp.blooms) ? sp.blooms : []) {
        if (!b || !b.key) continue;
        const def = Suc ? Suc.BLOOMS[b.key] : null;
        if (!def && !BLOOM_COLORS[b.key]) continue;
        const hs = def ? def.hostStage : (HOST_STAGE[b.layer] || 3);
        if (hs < 1 || hs > maxStage) continue;
        const mature = b.mature === true, growth = clamp(num(b.growth, 0), 0, 1), level = b.level | 0;
        const p = {
          id: `${sp.id}:B:${b.key}`, space: sp.id, color, type: 'bloom', key: b.key, stage: hs, mature, growth, level, r: 3.2,
          lines: [
            { t: `${name} · ${def ? def.name : b.key}`, col: color },
            { t: def ? `yields ${ARTIFACT_NAMES[def.artifact] || 'an'} artifact · lv ${level}` : `an ability bloom · lv ${level}`, col: '#ecebf3' },
            { t: mature ? 'mature ✓ · harvest it in the garden' : `${Math.floor(growth * 100)}% grown`, col: '#9a97ab' },
          ],
        };
        place(p, colOf(hs), si, colW, rowH, top); points.push(p); colOf(hs).points.push(p);
      }
      if (st >= 8) for (const bf of Array.isArray(sp.butterflies) ? sp.butterflies : []) {
        if (!bf || bf.phase === 'gone') continue;
        const p = {
          id: `${sp.id}:F:${bf.id | 0}`, space: sp.id, color, type: 'butterfly', phase: bf.phase, stage: 8, r: 2.8,
          lines: [{ t: `${name} · butterfly`, col: color }, { t: BF_PHASE[bf.phase] || BF_PHASE.butterfly, col: '#ecebf3' }, { t: 'requests becoming answers (inference)', col: '#9a97ab' }],
        };
        place(p, colOf(8), si, colW, rowH, top); points.push(p); colOf(8).points.push(p);
      }
    });
    for (const col of columns) relax(col.points, 11, 8);
    for (const p of points) { p.x = clamp(p.x, 8, w - 8); p.y = clamp(p.y, top - 8, h - 26); }
    return { w, h, points, links, columns, empty: false };
  }
  function hitTest(M, x, y) {
    if (!M || M.empty) return null;
    let best = null, bd = Infinity;
    for (const p of M.points) { const d = Math.hypot(x - p.x, y - p.y); if (d < Math.max(11, p.r + 7) && d < bd) { best = p; bd = d; } }
    return best;
  }
  // The game's monospace micro-label: panel #16141b, gold border-left (PLAN §8).
  function labelPanel(c, p, w, h) {
    c.font = `10px ${MONO}`;
    const tw = Math.min(280, Math.max(...p.lines.map(l => c.measureText(l.t).width)) + 18);
    const th = p.lines.length * 13 + 10;
    const x = clamp(p.x + 14, 6, Math.max(6, w - tw - 6)), y = clamp(p.y + 14, 6, Math.max(6, h - th - 6));
    c.fillStyle = '#16141bf5'; c.fillRect(x, y, tw, th);
    c.fillStyle = '#d9a23a'; c.fillRect(x, y, 2, th);
    const prev = c.textAlign; c.textAlign = 'left';
    p.lines.forEach((l, i) => { c.fillStyle = l.col; c.fillText(l.t, x + 10, y + 15 + i * 13); });
    c.textAlign = prev;
  }
  function drawMap(c, M, o) {
    o = o || {};
    const w = M.w, h = M.h, t = num(o.t, 0), hover = o.hover || null;
    c.clearRect(0, 0, w, h);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    if (M.empty) { c.fillStyle = '#777186'; c.font = `11px ${MONO}`; c.fillText('bare ground · tend a Space and the map grows', w / 2, h / 2); return; }
    // cluster hulls + labels
    c.font = `10px ${MONO}`;
    for (const col of M.columns) {
      if (!col.points.length) continue;
      c.fillStyle = '#9a97ab'; c.fillText(col.label.toUpperCase(), col.x, 20);
      c.fillStyle = '#777186'; c.font = `8px ${MONO}`; c.fillText(col.metaphor, col.x, 31); c.font = `10px ${MONO}`;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of col.points) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      c.strokeStyle = 'rgba(154,151,171,.16)'; c.setLineDash([4, 5]); c.lineWidth = 1;
      c.beginPath(); c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.max(18, (x1 - x0) / 2 + 16), Math.max(14, (y1 - y0) / 2 + 16), 0, 0, TAU); c.stroke();
      c.setLineDash([]);
    }
    // per-Space succession trajectories
    for (const l of M.links) { c.strokeStyle = rgba(l.color, .22); c.lineWidth = 1; c.beginPath(); c.moveTo(l.a.x, l.a.y); c.lineTo(l.b.x, l.b.y); c.stroke(); }
    // points
    for (const p of M.points) {
      const br = 1 + Math.sin(t * 1.4 + hash(p.id) % 7) * .05;
      if (p.type === 'layer') {
        const r = p.r * br;
        c.strokeStyle = rgba(p.color, .3); c.lineWidth = 1.4; c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.stroke();
        c.strokeStyle = p.color; c.beginPath(); c.arc(p.x, p.y, r, -Math.PI / 2, -Math.PI / 2 + p.progress * TAU); c.stroke();
        c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, 1.6, 0, TAU); c.fill();
      } else if (p.type === 'bloom') {
        const r = p.r * br;
        if (p.mature) { c.strokeStyle = 'rgba(217,162,58,.8)'; c.lineWidth = 1; c.beginPath(); c.arc(p.x, p.y, r + 2.5, 0, TAU); c.stroke(); }
        c.fillStyle = BLOOM_COLORS[p.key] || p.color; c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.fill();
      } else {
        c.save(); c.translate(p.x, p.y); c.rotate(Math.PI / 4); c.fillStyle = rgba(p.color, .9); c.fillRect(-2, -2, 4, 4); c.restore();
      }
      if (p === hover) { c.strokeStyle = '#ecebf3'; c.lineWidth = 1; c.beginPath(); c.arc(p.x, p.y, p.r + 5, 0, TAU); c.stroke(); }
    }
    // legend
    c.textAlign = 'left'; c.font = `9px ${MONO}`;
    let lx = Math.max(20, w * .05);
    for (const k of ['sales', 'dev', 'ops']) {
      c.fillStyle = SPACE_COLORS[k]; c.beginPath(); c.arc(lx, h - 14, 3, 0, TAU); c.fill();
      c.fillStyle = '#9a97ab'; c.fillText(SPACE_NAMES[k], lx + 8, h - 10); lx += 8 + c.measureText(SPACE_NAMES[k]).width + 22;
    }
    c.textAlign = 'center';
    if (hover) labelPanel(c, hover, w, h);
  }

  /* ───────────── share card ───────────── */
  // Stylised stage glyphs (fallback when SpaceRender is not loaded).
  function drawGlyphs(c, sp, st, x, y, r) {
    c.strokeStyle = 'rgba(79,179,232,.55)'; c.setLineDash([7, 6]); c.lineWidth = 1.2;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.setLineDash([]);
    for (let s = 1; s <= st; s++) {
      const gy = y + r * .72 - (s - 1) * (r * 1.44 / 9), col = kindColor(sp, sp.id);
      c.strokeStyle = c.fillStyle = col; c.lineWidth = 1.4;
      if (s === 1) { c.beginPath(); c.arc(x, gy, 6, 0, TAU); c.stroke(); }
      else if (s === 2) { c.fillStyle = '#8ac9a8'; c.fillRect(x - 4, gy - 2, 2, 2); c.fillRect(x + 2, gy - 3, 2, 2); c.fillRect(x - 1, gy + 2, 2, 2); }
      else if (s === 3) { c.fillStyle = 'rgba(74,106,63,.9)'; for (let i = 0; i < 8; i++) c.fillRect(x - 8 + i * 2, gy + Math.sin(i) * 2, 1.6, 1.6); }
      else if (s === 4) { c.beginPath(); c.arc(x - 4, gy, 4, Math.PI, TAU); c.stroke(); c.beginPath(); c.arc(x + 4, gy, 4, Math.PI, TAU); c.stroke(); }
      else if (s === 5) { c.beginPath(); c.moveTo(x, gy + 8); c.lineTo(x, gy - 2); c.stroke(); c.beginPath(); c.arc(x, gy - 5, 6, 0, TAU); c.stroke(); }
      else if (s === 6) { c.beginPath(); c.moveTo(x - 6, gy + 6); c.quadraticCurveTo(x, gy - 6, x + 6, gy - 4); c.stroke(); }
      else if (s === 7) { c.fillStyle = '#3f7a4a'; c.beginPath(); c.ellipse(x, gy, 5, 3, 0, 0, TAU); c.fill(); }
      else if (s === 8) { c.beginPath(); c.moveTo(x, gy); c.lineTo(x - 5, gy - 4); c.lineTo(x - 5, gy + 4); c.closePath(); c.moveTo(x, gy); c.lineTo(x + 5, gy - 4); c.lineTo(x + 5, gy + 4); c.closePath(); c.fill(); }
      else { c.strokeStyle = 'rgba(106,96,255,.8)'; c.beginPath(); c.arc(x, gy, 8, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    }
  }
  function drawCardSpace(c, sp, x, y, r) {
    const st = stOf(sp);
    const keys = Suc ? Suc.BLOOM_KEYS : Object.keys(BLOOM_COLORS);
    const view = {
      ...sp, stage: st,
      blooms: (Array.isArray(sp.blooms) ? sp.blooms : []).map(b => ({ key: b.key, layer: RENDER_LAYER[b.layer] || 'moss', growth: clamp(num(b.growth, 0), 0, 1), mature: b.mature === true, seed: (sp.id | 0) * 100 + Math.max(0, keys.indexOf(b.key)) * 7, level: b.level | 0, harvestT: 0 })),
      butterflies: (Array.isArray(sp.butterflies) ? sp.butterflies : []).filter(b => b && b.phase !== 'gone').map(b => ({ phase: b.phase, phaseT: .5, seed: b.seed })),
    };
    if (SR) {
      try {
        SR.drawSpace(c, { space: view, x, y, r, t: 0, dusk: 0, lod: 'corner', seed: sp.id });
        SR.drawRim(c, { x, y, r, t: 0, lineage: sp.lineage, stage: st, space: { name: kindName(sp, sp.id) } });
        return;
      } catch (e) { /* fall through to glyphs */ }
    }
    drawGlyphs(c, sp, st, x, y, r);
  }
  function renderCard(state, opts) {
    opts = opts || {};
    const W = 1200, H = 630;
    const now = num(opts.now, (state && num(state.savedAt, Date.now())) || Date.now());
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'); c.lineCap = 'round'; c.lineJoin = 'round';
    // bg: soil tone + circuit traces + vignette (same palette as the game tile)
    c.fillStyle = '#0C0B10'; c.fillRect(0, 0, W, H);
    const r = rng('card:traces');
    c.strokeStyle = '#1d1a26'; c.fillStyle = '#1d1a26'; c.lineWidth = 1;
    for (let i = 0; i < 30; i++) {
      const x = r() * 1160 + 20, y = r() * 590 + 20, dx = (i % 2 ? 1 : -1) * (20 + i % 5 * 10), dy = (i % 3 ? 1 : -1) * (14 + i % 7 * 7);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y); c.lineTo(x + dx, y + dy); c.stroke();
      c.beginPath(); c.arc(x + dx, y + dy, 2, 0, TAU); c.fill();
    }
    const v = c.createRadialGradient(600, 315, 80, 600, 315, 720); v.addColorStop(0, '#00000000'); v.addColorStop(1, '#00000099'); c.fillStyle = v; c.fillRect(0, 0, W, H);
    // header
    c.textAlign = 'left'; c.fillStyle = '#9a97ab'; c.font = `11px ${MONO}`; c.fillText('H A T Z F A R M', 50, 46);
    c.fillStyle = '#d9a23a'; c.font = `bold 24px ${MONO}`; c.fillText('GARDEN CARD', 50, 78);
    c.textAlign = 'right'; c.fillStyle = '#777186'; c.font = `10px ${MONO}`; c.fillText('three spaces · ecological succession', W - 50, 46);
    // three Space panels
    const spaces = ((state && Array.isArray(state.spaces)) ? state.spaces : []).filter(Boolean).slice(0, 3);
    const pw = 350, ph = 352, py = 104, gap = 25, x0 = 50;
    spaces.forEach((sp, i) => {
      const px = x0 + i * (pw + gap), st = stOf(sp), color = kindColor(sp, sp.id);
      c.fillStyle = '#16141b'; roundRect(c, px, py, pw, ph, 10); c.fill();
      c.strokeStyle = '#302638'; c.lineWidth = 1; roundRect(c, px + .5, py + .5, pw - 1, ph - 1, 10); c.stroke();
      c.save(); roundRect(c, px, py, pw, ph, 10); c.clip();
      drawCardSpace(c, sp, px + pw / 2, py + 158, 100);
      c.restore();
      c.textAlign = 'center';
      c.fillStyle = color; c.font = `bold 13px ${MONO}`; c.fillText(kindName(sp, sp.id).toUpperCase(), px + pw / 2, py + 288);
      c.fillStyle = '#ecebf3'; c.font = `11px ${MONO}`; c.fillText(`stage ${st} · ${stageName(st).toLowerCase()}`, px + pw / 2, py + 308);
      c.fillStyle = '#9a97ab'; c.font = `10px ${MONO}`;
      const stand = sp.stand && sp.stand.unlocked ? ` · stand ${sp.stand.bouquets.length}/${Suc ? Suc.TUNING.standCap : 12}` : '';
      c.fillText(`${sp.lineage || ''}${stand}`, px + pw / 2, py + 326);
    });
    // stats
    const days = Math.max(0, Math.floor((now - num(state && state.createdAt, now)) / 86400000));
    const mature = spaces.reduce((n, sp) => n + ((Array.isArray(sp.blooms) ? sp.blooms : []).filter(b => b && b.mature).length), 0);
    const sy = py + ph + 46;
    const segs = [
      { t: `◆ ${num(state && state.tokens, 0)} TOKENS`, col: '#d9a23a', bold: true },
      { t: `   ${mature} blooms mature`, col: '#ecebf3' },
      { t: `   day ${days} tended`, col: '#ecebf3' },
    ];
    if (opts.score != null) segs.push({ t: `   score ${Math.round(opts.score)}${opts.moment ? ` — ${opts.moment}` : ''}`, col: '#9a97ab' });
    c.textAlign = 'left';
    let sx = 50;
    for (const s of segs) { c.font = `${s.bold ? 'bold ' : ''}12px ${MONO}`; c.fillStyle = s.col; c.fillText(s.t, sx, sy); sx += c.measureText(s.t).width; }
    // footer + branding (matches the HUD .tag: gold dot)
    c.strokeStyle = '#302638'; c.lineWidth = 1; c.beginPath(); c.moveTo(50, 556); c.lineTo(W - 50, 556); c.stroke();
    c.fillStyle = '#777186'; c.font = `10px ${MONO}`; c.textAlign = 'left';
    c.fillText('a cozy idler · nothing withers, nothing dies · nature is healing', 50, 586);
    c.font = `11px ${MONO}`;
    const b1 = 'POWERED BY HATZ', dot = '.', b2 = 'AI';
    const w1 = c.measureText(b1).width, w2 = c.measureText(dot).width, w3 = c.measureText(b2).width;
    const bx = W - 50 - (w1 + w2 + w3);
    c.textAlign = 'right';
    c.fillStyle = '#777186'; c.fillText(b1, bx + w1, 586);
    c.fillStyle = '#d9a23a'; c.fillText(dot, bx + w1 + w2, 586);
    c.fillStyle = '#777186'; c.fillText(b2, bx + w1 + w2 + w3, 586);
    return cv;
  }
  function downloadCard(state, opts) {
    const cv = renderCard(state, opts);
    if (!cv.toBlob) return null;
    cv.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'hatzfarm-card.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }, 'image/png');
    return true;
  }

  /* ───────────── overlay wiring (index.html: one button + one container) ───────────── */
  let styleDone = false;
  function injectStyle() {
    if (styleDone || !global.document || !global.document.head) return;
    styleDone = true;
    const s = document.createElement('style');
    s.textContent = ''
      + '.hudBtn{pointer-events:auto;margin:7px 0 0;background:#16141b;color:#9a97ab;border:1px solid #302638;border-left:2px solid #d9a23a;min-width:44px;min-height:44px;padding:12px 14px;font:11px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.15em;cursor:pointer;border-radius:3px;transition:background-color 120ms,border-color 120ms,transform 120ms}'
      + '.hudBtn:hover{color:#ecebf3;border-color:#4fb3e8}'
      + '.hudBtn:active{background:#2b2218;border-color:#d9a23a;transform:translateY(1px)}'
      + '.shareOverlay{position:absolute;inset:0;background:#0c0b10d9;display:flex;align-items:center;justify-content:center;z-index:20;pointer-events:auto;opacity:0;transition:opacity 200ms ease}'
      + '.shareOverlay.sgOpen{opacity:1}'
      + '.hudBtn.sgOn{background:#2b2218;border-color:#d9a23a;color:#ecebf3}'
      + '.sgOrigin{position:absolute;pointer-events:none;box-sizing:border-box;background:#2b2218;border:2px solid #d9a23a;border-radius:4px;z-index:21;animation:sgOriginPulse 700ms ease-out forwards}'
      + '@keyframes sgOriginPulse{0%{transform:scale(1);opacity:1}60%{transform:scale(1.7);opacity:.85}100%{transform:scale(1.9);opacity:0}}'
      + '.shareOverlay[hidden]{display:none}'
      + '.sgSharePanel{background:#16141b;border:1px solid #302638;border-left:2px solid #d9a23a;border-radius:8px;display:flex;flex-direction:column;width:min(920px,94vw);max-height:88vh;transform-origin:50% 50%;transform:scale(.6);opacity:0;transition:transform 200ms cubic-bezier(.2,.8,.2,1),opacity 200ms ease}'
      + '.shareOverlay.sgOpen .sgSharePanel{transform:scale(1);opacity:1}'
      + '.shareOverlay.sgClosing{opacity:0;transition-duration:150ms}'
      + '.shareOverlay.sgClosing .sgSharePanel{transform:scale(.6);opacity:0;transition-duration:150ms}'
      + '.sgShareHead{display:flex;align-items:baseline;gap:12px;padding:12px 16px;border-bottom:1px solid #302638}'
      + '.sgShareHead b{color:#ecebf3;font-size:12px;letter-spacing:.2em}'
      + '.sgShareHead span{color:#777186;font-size:10px;flex:1}'
      + '.sgShareClose{background:none;border:none;color:#9a97ab;font:12px ui-monospace,monospace;cursor:pointer;padding:0 2px}'
      + '.sgShareClose:hover{color:#ecebf3}'
      + '.sgShareCanvas{width:100%;height:min(56vh,520px);display:block;cursor:crosshair}'
      + '.sgShareFoot{display:flex;align-items:center;gap:14px;padding:10px 16px;border-top:1px solid #302638;font-size:10px;color:#777186}'
      + '.sgShareFoot button{background:#2b2218;color:#ffe9a8;border:1px solid #d9a23a;padding:4px 12px;font:10px ui-monospace,monospace;letter-spacing:.1em;cursor:pointer;border-radius:3px}'
      + '.sgShareBrand{margin-left:auto;font-style:normal;letter-spacing:.1em;color:#777186}'
      + '.sgShareBrand span{color:#d9a23a}';
    document.head.appendChild(s);
  }
  function attach(o) {
    if (!global.document) return null;
    o = o || {};
    const getState = o.getState || (() => null);
    const getScore = o.getScore || null;
    injectStyle();
    const btn = o.mapButton || document.getElementById('mapBtn');
    const overlay = o.overlay || document.getElementById('shareOverlay');
    if (!overlay) return null;
    let built = false, canvas = null, ctx = null, raf = 0, layout = null, hover = null, open = false;
    const scoreOpts = () => { const b = getScore ? getScore() : null; return b ? { score: b.total, moment: b.moment && b.moment.name } : {}; };
    function build() {
      if (built) return; built = true;
      overlay.className = (overlay.className ? overlay.className + ' ' : '') + 'shareOverlay';
      overlay.hidden = true;
      overlay.innerHTML = '<div class="sgSharePanel" role="dialog" aria-label="garden map">'
        + '<div class="sgShareHead"><b>GARDEN MAP</b><span>each dot is a layer or bloom · clustered by succession · coloured by Space</span><button type="button" class="sgShareClose" aria-label="close">✕</button></div>'
        + '<canvas class="sgShareCanvas"></canvas>'
        + '<div class="sgShareFoot"><span>esc to close · hover a dot</span><button type="button" class="sgShareCard">save card</button><i class="sgShareBrand">POWERED BY HATZ<span>.</span>AI</i></div></div>';
      canvas = overlay.querySelector('.sgShareCanvas'); ctx = canvas.getContext('2d');
      overlay.querySelector('.sgShareClose').addEventListener('click', close);
      overlay.querySelector('.sgShareCard').addEventListener('click', () => { const s = getState(); if (s) downloadCard(s, scoreOpts()); });
      overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
      canvas.addEventListener('pointermove', e => {
        const rect = canvas.getBoundingClientRect(), p = hitTest(layout, e.clientX - rect.left, e.clientY - rect.top);
        if (p !== hover) { hover = p; draw(); }
      });
      canvas.addEventListener('pointerleave', () => { if (hover) { hover = null; draw(); } });
      document.addEventListener('keydown', e => { if (open && e.key === 'Escape') close(); });
      if (typeof global.addEventListener === 'function') global.addEventListener('resize', () => { if (open) size(); });
    }
    function size() {
      const w = canvas.clientWidth || 600, h = canvas.clientHeight || 400, k = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      layout = mapLayout(getState(), { w, h });
      hover = null;
    }
    function draw() { if (!layout) return; drawMap(ctx, layout, { t: (global.performance && performance.now ? performance.now() : Date.now()) / 1000, hover }); }
    function loop() { if (!open) return; draw(); raf = requestAnimationFrame(loop); }
    let hideTimer = 0;
    function openMap() {
      build(); open = true;
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
      overlay.classList.remove('sgClosing', 'sgOpen');
      overlay.hidden = false;
      const panel = overlay.querySelector('.sgSharePanel');
      if (btn) {
        const br = btn.getBoundingClientRect(), or = overlay.getBoundingClientRect();
        panel.style.transformOrigin = `${br.left + br.width / 2 - or.left - panel.offsetLeft}px ${br.top + br.height / 2 - or.top - panel.offsetTop}px`;
        btn.classList.add('sgOn');
        const ghost = document.createElement('div');
        ghost.className = 'sgOrigin';
        ghost.style.cssText = `left:${br.left - or.left}px;top:${br.top - or.top}px;width:${br.width}px;height:${br.height}px`;
        overlay.appendChild(ghost);
        setTimeout(() => ghost.remove(), 720);
      }
      void overlay.offsetWidth;
      overlay.classList.add('sgOpen');
      size(); raf = requestAnimationFrame(loop);
    }
    function close() {
      open = false;
      if (btn) btn.classList.remove('sgOn');
      overlay.classList.remove('sgOpen');
      overlay.classList.add('sgClosing');
      if (raf) cancelAnimationFrame(raf); raf = 0;
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { hideTimer = 0; overlay.hidden = true; overlay.classList.remove('sgClosing'); }, 150);
    }
    if (btn) btn.addEventListener('click', () => (open ? close() : openMap()));
    return {
      open: openMap, close,
      download: () => { const s = getState(); return s ? downloadCard(s, scoreOpts()) : null; },
      renderCard: () => renderCard(getState(), scoreOpts()),
    };
  }

  const SHARE = Object.freeze({ mapLayout, drawMap, hitTest, renderCard, downloadCard, attach, SPACE_COLORS, STAGE_META });
  global.SHARE = SHARE;
  if (typeof module !== 'undefined' && module.exports) module.exports = SHARE;
})(typeof window === 'undefined' ? globalThis : window);

