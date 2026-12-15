// ---- succession.js ----
/* Hatzfarm — succession (Milestone S1; PLAN.md §2b, §10 "Succession milestones").
 *
 * Standalone, dependency-free module. Sets ONE frozen global: `Succession`.
 *   <script src="succession.js"></script>
 * Works in the browser and in node (`vm` / `require`): it attaches to
 * `globalThis` and also to `module.exports` when present.
 *
 * WHAT THIS IS: the per-Space stage machine. The game has EXACTLY 3 Spaces
 * (ids 0,1,2). Each Space is one ecosystem that climbs ecological succession
 * stages 0→9 — bare ground, rock, lichen, moss, ferns, tree, vines,
 * bromeliads, butterflies, climax — and each stage is read as a Hatz Space
 * maturing (PLAN §2b table; the readings live in Succession.STAGES[i].reading).
 *
 * NO-FAIL INVARIANT (the game's core rule, enforced structurally):
 *   space.stage, space.nurture and every space.layers.* value NEVER decrease
 *   through any API call. There is no subtraction path in this file: every
 *   write goes through monotone helpers (`raise`) that only take max(). tend()
 *   and idle() clamp negative/NaN amounts to 0. Pests elsewhere only slow
 *   growth; this module cannot regress even if handed garbage.
 *
 * THE THREE SPACES (PLAN §2b "The three Spaces"): fixed kinds, flavor only.
 *   Succession.KINDS = { sales:{id:0,key,name:'The Flower Garden',garden:'Dutch
 *   flower garden',character}, dev:{id:1,'The Glasshouse','overgrown botanical
 *   garden'}, ops:{id:2,'The Food Forest','food jungle'} };
 *   Succession.KIND_BY_ID = ['sales','dev','ops'].
 *   Succession.layerFlavor(kind|id, layerKey) → per-kind label for a layer
 *   (e.g. layerFlavor('ops','bromeliadCups') === 'pineapples'); also accepts
 *   'blooms'. Succession.FLAVOR is the raw table. Thresholds and growth rules
 *   are IDENTICAL across kinds — kind only says whose Space it is.
 *
 * ANSWERFLOWER STAND (sales kind only):
 *   space.stand = {unlocked, bouquets:[{key, artifact, lineage, cutAt, seed, value}], sold, revenue}
 *   (null on dev/ops). unlocked flips true once stage ≥ TUNING.standUnlockStage (7)
 *   and never reverts. While unlocked and stock < TUNING.standCap (12),
 *   harvestBloom pays NO tokens and instead pushes a bouquet, returning
 *   {tokens:0, artifact, toStand:true}. At cap it falls back to direct payment
 *   ({tokens, artifact, toStand:false}) so no harvest is wasted.
 *   Succession.sellBouquet(space, now?) → {tokens, bouquet}|null — shifts the
 *   oldest bouquet; tokens = harvest value × TUNING.standMultiplier (1.5).
 *   Succession.standDraw(space) → 0..1 (stock / standCap) visitor-draw bonus.
 *   Bouquets never spoil; an empty stand has no penalty.
 *
 * STATE SHAPE — Succession.newSpace(id, {lineage, kind, now}) returns
 *   (kind defaults from id via KIND_BY_ID; name is derived from kind):
 *   {
 *     id: 0|1|2, kind: 'sales'|'dev'|'ops', name: 'The Flower Garden'|..., lineage: 'Anthropic'|'OpenAI'|'Google'|'Open-weight'|...,
 *     stage: 0..9,           // derived from nurture vs STAGES[i].threshold, monotone
 *     nurture: number,       // cumulative growth points, monotone, uncapped
 *     layers: {              // per-layer progress 0..1 for the renderer (partial growth)
 *       rockPlaced,          // stage 1: boulder settling in
 *       lichenCrust,         // stage 2: crust thickening on the rock
 *       mossReach,           // stage 3: carpet reach off the rock
 *       fernCount,           // stage 4: fiddleheads unrolled
 *       treeHeight,          // stage 5: sapling → trunk
 *       canopyRadius,        // stages 5→7: canopy keeps widening while vines/bromeliads arrive
 *       vineStrands,         // stage 6: strands climbing the tree
 *       bromeliadCups,       // stage 7: cups in the canopy
 *       butterflyArrival,    // stage 8: how established the inference loop is
 *       aurora               // stage 9: climax aura intensity
 *     },
 *     blooms: [ {key, layer, openedAt, mature, growth, level, harvests} ],
 *     butterflies: [ {id, phase:'caterpillar'|'chrysalis'|'butterfly'|'gone', phaseT, seed, cup} ],
 *     nextButterflyId, butterflyClock, createdAt, lastTendAt
 *   }
 *   Layers are stored (not just derived) so migration can seed them above
 *   what nurture implies; every tick re-raises them to max(stored, derived).
 *
 * PUBLIC API
 *   Succession.STAGES — frozen array of 10 {id, key, name, reading, threshold,
 *     blooms, layer} (layer = the layers.* key that grows during this stage).
 *   Succession.BLOOMS — frozen {KEY: {key, name, layer, hostStage, artifact, tokens}}
 *     for the 10 abilities. Artifact map (unchanged from v2.1):
 *       PROMPT,TEMPERATURE,ROUTING → ANSWER;  GROUNDING,REFUTE → POLICY;
 *       RETRIEVAL,CHAIN → DOC;  TOOLCALL,GREP,SUBAGENT → AUTOMATION.
 *   Succession.TUNING — frozen defaults (see TUNING below). tend/idle/
 *     growBlooms/butterflyCycle accept an optional partial `tuning` override
 *     object as their last argument (missing keys fall back to defaults) so
 *     the game's `?tuning` panel can retune live.
 *   Succession.newSpace(id, {lineage='Anthropic', now=Date.now()}) → space
 *   Succession.tend(space, amount=1, now=Date.now(), tuning?) → result
 *     Player clicked the Space. Adds amount * tuning.tendNurture.
 *   Succession.idle(space, dtMs, rate=0.7, tuning?) → result
 *     Passive growth: dtMs/60000 * tuning.idleNurturePerMin * clamp(rate,0,1).
 *   result = {space, advanced:boolean, fromStage, toStage, events:[...]}
 *     events: {type:'stageUp', stage, name, reading}
 *             {type:'layerGrew', layer, from, to}
 *             {type:'bloomAvailable', bloom, layer}   // host layer now exists
 *   Succession.stageOf(space) → 0..9
 *   Succession.progressWithinStage(space) → 0..1 (1 at climax)
 *   Succession.stageCard(space) → {title, kind, name, garden, stageName, reading, progress, stage,
 *     nextStage, nextName, nextReading, blooms:[{key, name, mature, growth,
 *     artifact}], available:[bloom keys openable now], layers}
 *   Succession.availableBlooms(space) → keys whose host layer exists and
 *     which are not yet open.
 *   Succession.openBloom(space, key, now=Date.now(), {level=0, growth=0,
 *     mature=false}={}) → bloom record or null (host layer missing / already
 *     open). Returns the existing record if already open.
 *   Succession.growBlooms(space, dtMs, tuning?) → events
 *     [{type:'bloomMatured', bloom}] ; growth += dtMs / tuning.bloomMatureMs.
 *   Succession.harvestBloom(space, key, now?) → {tokens, artifact, bloom} or
 *     null if not mature. Resets growth/mature, increments harvests and level
 *     (capped at tuning.levelCap); tokens scale 1 + 0.1*level.
 *   Succession.butterflyCycle(space, dtMs, {promptBlooms=0, retrievalBlooms=0,
 *     rng=Math.random}, tuning?) → events. Only runs at stage ≥ 8. Life cycle:
 *       spawn (a request lands; rate = butterflySpawnPerMin * (1+promptBlooms*.5))
 *       caterpillar eats (retrieval; duration / (1+retrievalBlooms*.35))
 *       chrysalis (reasoning) → butterfly (answer) emerges
 *       pollinates a bromeliad cup (feeds context) → gone.
 *     Cap tuning.butterflyCap (4) concurrent. 'gone' entries are pruned.
 *     events: {type:'landed', id} {type:'pupated', id} {type:'emerged', id}
 *             {type:'pollinated', id, cup} {type:'left', id}
 *   Succession.snapshot(space) → {space, kind, stage, lineage, layers, stand:{unlocked,stock,sold}|null,
 *     blooms:[{key, mature, artifact, level}], butterflies:n}   (scorer input)
 *   Succession.migrateFromGrid(oldSave, now?) → {spaces:[s0,s1,s2],
 *     report:{migrated, total, byLayer, bySpace, lost:0}}   (see MIGRATION)
 *   Succession.checkInvariant(before, after) → {ok, violations:[...]} helper
 *     for harnesses/fuzzers.
 *
 * TUNING (nurture = growth points)
 *   thresholds (cumulative nurture to REACH stage):
 *     0:0  1:150  2:900  3:2400  4:5000  5:9000  6:14000  7:20000  8:26000  9:32000
 *   tendNurture 25 per click. idleNurturePerMin 30 at rate 1 (×rate, 0.5..0.85
 *   in practice → 15..25.5/min, 900..1530/h). Tending is ~20× idle per minute
 *   at one click every 2 s.
 *   Pacing check: active play at ~0.5 click/s = 300/min → stage 5 (9000) in
 *   ~30 min (20–40 with slower/faster clicking). Stage 9 (32000): e.g. 1 h of
 *   tending (18000) + ~9 h idle at 0.75 (~12000), or ~24 h pure idle — "a few
 *   hours of mixed play" to a day of leaving it running.
 *   bloomMatureMs 120000 (2 min). levelCap 10.
 *   butterflies: spawnPerMin 1.5, caterpillarMs 12000, chrysalisMs 8000,
 *   butterflyMs 10000 (flight before pollinating), cap 4.
 *
 * MIGRATION (v2.1 grid save → 3 Spaces), Succession.migrateFromGrid:
 *   1. Space bucket = floor(col * 3 / gridSize) of the old space the plant
 *      sits in (left third → 0, middle → 1, right third → 2). Plants whose
 *      space can't be resolved go to Space 1. Kinds follow the bucket:
 *      left→sales (Flower Garden), middle→dev (Glasshouse), right→ops (Food Forest).
 *   2. Lineage of each new Space = most common plant lineage in its bucket
 *      (ties → first seen; empty → 'Anthropic').
 *   3. Structural plants contribute to a layer: rock→rockPlaced (stage 1),
 *      moss→mossReach (3), fern→fernCount (4), tree→treeHeight+canopyRadius
 *      (5), vine→vineStrands (6). Contribution = max(0.35, plant.growth 0..1
 *      ∨ level/5), accumulated and clamped to 1.
 *   4. Ability flowers → openBloom on their host layer (GROUNDING/REFUTE →
 *      lichen (2), PROMPT/TEMPERATURE → moss (3), RETRIEVAL/GREP → tree (5),
 *      TOOLCALL/CHAIN/ROUTING → vines (6), SUBAGENT → bromeliads (7)),
 *      carrying level, growth and mature (level ≥ 5). Legacy aliases
 *      answer/doc/automation/policy map to prompt/retrieval/toolcall/refute.
 *      Duplicate flowers of the same key in one bucket merge: the bloom keeps
 *      the max level/growth; still counted as migrated.
 *   5. Space starting stage = highest host/layer stage among its plants;
 *      nurture = that stage's threshold; all lower layers are set to 1.
 *   6. ZERO LOSS: report.migrated === number of old plants with a recognised
 *      type; report.lost counts unknown types (never silently dropped — they
 *      are listed in report.unknown).
 *
 * This file is owned by the S1-succession worker. index.html, flora.js,
 * lineage.js, visitors.js and pests.js are owned by other workers.
 */
(function (global) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;
  const nonNeg = v => Math.max(0, num(v, 0));

  // ---------- stage table (PLAN §2b) ----------
  const STAGES = Object.freeze([
    { id: 0, key: 'bare', name: 'Fallow Plot', layer: null,
      reading: 'Nothing here yet. The soil is just thinking about it.', threshold: 0, blooms: [] },
    { id: 1, key: 'rock', name: 'Bedrock', layer: 'rockPlaced',
      reading: 'The foundation model: the one fixed, heavy thing everything grows on.', threshold: 150, blooms: ['GROUNDING', 'REFUTE'] },
    { id: 2, key: 'lichen', name: 'Lichen Crust', layer: 'lichenCrust',
      reading: 'Fine-tuning / RLHF / SOC 2: the hardened surface layer.', threshold: 900, blooms: ['GROUNDING', 'REFUTE'] },
    { id: 3, key: 'moss', name: 'Moss', layer: 'mossReach',
      reading: 'Shared memory / context window: the living layer that remembers.', threshold: 2400, blooms: ['PROMPT', 'TEMPERATURE'] },
    { id: 4, key: 'ferns', name: 'Ferns', layer: 'fernCount',
      reading: 'Self-correction: the first things that grow on their own.', threshold: 5000, blooms: [] },
    { id: 5, key: 'tree', name: 'Old Growth', layer: 'treeHeight',
      reading: 'The knowledge base: trunk rings = documents ingested; canopy radius = attention span.', threshold: 9000, blooms: ['RETRIEVAL', 'GREP'] },
    { id: 6, key: 'vines', name: 'Vines', layer: 'vineStrands',
      reading: 'Automations & chains: they only exist by climbing the tree — automation needs a knowledge base.', threshold: 14000, blooms: ['TOOLCALL', 'CHAIN', 'ROUTING'] },
    { id: 7, key: 'bromeliads', name: 'Bromeliads', layer: 'bromeliadCups',
      reading: 'Agents / sessions living on the KB; each cup is that session\'s context pool.', threshold: 20000, blooms: ['SUBAGENT'] },
    { id: 8, key: 'butterflies', name: 'Pollinators', layer: 'butterflyArrival',
      reading: 'Requests becoming answers (inference): a prompt lands as a caterpillar, eats, pupates, emerges and pollinates.', threshold: 26000, blooms: [] },
    { id: 9, key: 'climax', name: 'Aligned', layer: 'aurora',
      reading: 'The whole Space hums in one key. Nobody asked it to.', threshold: 32000, blooms: [] },
  ].map(s => Object.freeze({ ...s, blooms: Object.freeze(s.blooms.slice()) })));

  const LAYER_KEYS = Object.freeze(['rockPlaced', 'lichenCrust', 'mossReach', 'fernCount', 'treeHeight', 'canopyRadius', 'vineStrands', 'bromeliadCups', 'butterflyArrival', 'aurora']);
  // Which stage each layer grows in (canopyRadius spans 5→7, handled in deriveLayers).
  const LAYER_STAGE = Object.freeze({ rockPlaced: 1, lichenCrust: 2, mossReach: 3, fernCount: 4, treeHeight: 5, canopyRadius: 5, vineStrands: 6, bromeliadCups: 7, butterflyArrival: 8, aurora: 9 });

  // ---------- bloom roster (PLAN §2b "Where the ability flowers went") ----------
  const B = (key, name, layer, hostStage, artifact, tokens) => [key, Object.freeze({ key, name, layer, hostStage, artifact, tokens })];
  const BLOOMS = Object.freeze(Object.fromEntries([
    B('GROUNDING', 'Rootgrip', 'lichenCrust', 2, 'POLICY', 9),
    B('REFUTE', 'Thornguard', 'lichenCrust', 2, 'POLICY', 7),
    B('PROMPT', 'Seedcall', 'mossReach', 3, 'ANSWER', 3),
    B('TEMPERATURE', 'Sunwarm', 'mossReach', 3, 'ANSWER', 4),
    B('RETRIEVAL', 'Taproot', 'treeHeight', 5, 'DOC', 8),
    B('GREP', 'Truffle Snout', 'treeHeight', 5, 'AUTOMATION', 6),
    B('TOOLCALL', 'Handtool', 'vineStrands', 6, 'AUTOMATION', 5),
    B('CHAIN', 'Ring Growth', 'vineStrands', 6, 'DOC', 10),
    B('ROUTING', 'Wayfinder Vine', 'vineStrands', 6, 'ANSWER', 6),
    B('SUBAGENT', 'Offshoot', 'bromeliadCups', 7, 'AUTOMATION', 12),
  ]));
  const BLOOM_KEYS = Object.freeze(Object.keys(BLOOMS));

  // ---------- the three fixed Spaces (PLAN §2b "The three Spaces") ----------
  const KINDS = Object.freeze({
    sales: Object.freeze({ id: 0, key: 'sales', name: 'The Flower Garden', garden: 'Dutch flower garden', character: 'tidy striped rows, showy bulbs, everything on display for visitors' }),
    dev: Object.freeze({ id: 1, key: 'dev', name: 'The Glasshouse', garden: 'overgrown botanical garden', character: 'dense, specimen tags, things escaping their beds, experiments everywhere' }),
    ops: Object.freeze({ id: 2, key: 'ops', name: 'The Food Forest', garden: 'food jungle', character: 'layered and productive — everything feeds something else' }),
  });
  const KIND_BY_ID = Object.freeze(['sales', 'dev', 'ops']);
  // Per-kind flavor labels for the layers (flavor ONLY — thresholds/rules identical across kinds).
  const FLAVOR = Object.freeze({
    rockPlaced: ['tidy stone border', 'cracked plinth with a brass specimen label', 'a cistern'],
    lichenCrust: ['lime-washed stone', 'lichen over the label', 'mineral scale on the cistern'],
    mossReach: ['clipped lawn stripes', 'moss over everything, no edges', 'ground-cover crops'],
    fernCount: ['neat ranks', 'running wild past the rim', 'edible fiddleheads'],
    treeHeight: ['pollarded linden, formal', 'palm-house giant bursting the frame', 'fruit tree, canopy heavy with harvest'],
    canopyRadius: ['formal crown', 'crown bursting the frame', 'harvest canopy'],
    vineStrands: ['trained on a trellis', 'volunteers climbing anything', 'beans / squash climbing the tree'],
    bromeliadCups: ['showy cultivated blooms in pots', 'wild epiphytes', 'pineapples'],
    butterflyArrival: ['the showiest wings', 'odd rare species', 'pollinators'],
    aurora: ['show-garden glow', 'glasshouse haze', 'forest shimmer'],
    blooms: ['tulips / hyacinths in color rows = pipeline stages', 'labeled specimens = feature flags; some escaped', 'routine-job crops on a harvest cadence'],
  });
  function kindOf(kind) { return KINDS[kind] || KINDS[KIND_BY_ID[clamp(Math.floor(num(kind, 0)), 0, 2)]] || KINDS.sales; }
  function layerFlavor(kind, layer) { const k = kindOf(kind), row = FLAVOR[layer]; return row ? row[k.id] : null; }

  const TUNING = Object.freeze({
    tendNurture: 25,
    idleNurturePerMin: 30,
    bloomMatureMs: 120000,
    levelCap: 10,
    standMultiplier: 1.5,   // a bouquet sale is worth more than a direct harvest
    standCap: 12,           // bouquets held at once; beyond this harvests pay tokens directly
    standUnlockStage: 7,
    butterflySpawnPerMin: 1.5,
    butterflyCap: 4,
    caterpillarMs: 12000,
    chrysalisMs: 8000,
    butterflyMs: 10000,
  });
  const tune = t => t ? { ...TUNING, ...t } : TUNING;

  // ---------- monotone helpers (the only writers of stage / layers / nurture) ----------
  function raise(obj, key, value) { const v = clamp(num(value, 0), 0, 1), cur = num(obj[key], 0); if (v > cur) obj[key] = v; return obj[key]; }
  function stageForNurture(n) { let s = 0; for (let i = 1; i < STAGES.length; i++) if (n >= STAGES[i].threshold) s = i; return s; }
  function fracWithin(n, stage) {
    if (stage >= 9) return 1;
    const a = STAGES[stage].threshold, b = STAGES[stage + 1].threshold;
    return clamp((n - a) / (b - a), 0, 1);
  }
  // Layer values implied by nurture alone; stored layers are raised to these.
  function deriveLayers(n) {
    const stage = stageForNurture(n), out = {};
    for (const k of LAYER_KEYS) {
      const ls = LAYER_STAGE[k];
      if (k === 'canopyRadius') {
        // widens across stages 5,6,7: 0 at 9000, 1 at 26000
        out[k] = stage < 5 ? 0 : clamp((n - STAGES[5].threshold) / (STAGES[8].threshold - STAGES[5].threshold), 0, 1);
      } else out[k] = stage > ls ? 1 : stage === ls ? fracWithin(n, stage) : 0;
    }
    return out;
  }
  function emptyLayers() { return Object.fromEntries(LAYER_KEYS.map(k => [k, 0])); }

  function newSpace(id, opts) {
    const o = opts || {}, now = num(o.now, Date.now()), sid = clamp(Math.floor(num(id, 0)), 0, 2);
    const K = KINDS[o.kind] || KINDS[KIND_BY_ID[sid]];
    return {
      id: sid, kind: K.key, name: K.name, lineage: o.lineage || 'Anthropic',
      stage: 0, nurture: 0, layers: emptyLayers(), blooms: [], butterflies: [],
      nextButterflyId: 1, butterflyClock: 0, createdAt: now, lastTendAt: now,
      stand: K.key === 'sales' ? { unlocked: false, bouquets: [], sold: 0, revenue: 0 } : null,
    };
  }
  // Answerflower stand (sales only). Unlock is monotonic — once true, never reverts.
  function standOf(space) {
    if (kindOf(space.kind || space.id).key !== 'sales') return null;
    if (!space.stand || typeof space.stand !== 'object') space.stand = { unlocked: false, bouquets: [], sold: 0, revenue: 0 };
    if (!Array.isArray(space.stand.bouquets)) space.stand.bouquets = [];
    return space.stand;
  }
  function syncStand(space, T) {
    const st = standOf(space); if (!st) return null;
    if (stageOf(space) >= (T || TUNING).standUnlockStage) st.unlocked = true;
    return st;
  }

  // Apply a non-negative nurture delta and reconcile stage/layers. Returns the result shape.
  function grow(space, delta, now) {
    const fromStage = stageOf(space), events = [];
    const before = { ...space.layers };
    space.nurture = nonNeg(space.nurture) + nonNeg(delta);
    const derived = deriveLayers(space.nurture);
    for (const k of LAYER_KEYS) raise(space.layers, k, derived[k]);
    const toStage = Math.max(fromStage, stageForNurture(space.nurture));
    space.stage = toStage;
    syncStand(space, TUNING);
    for (const k of LAYER_KEYS) if (space.layers[k] > before[k]) events.push({ type: 'layerGrew', layer: k, from: before[k], to: space.layers[k] });
    for (let s = fromStage + 1; s <= toStage; s++) {
      events.push({ type: 'stageUp', stage: s, name: STAGES[s].name, reading: STAGES[s].reading });
      for (const key of STAGES[s].blooms) if (!findBloom(space, key)) events.push({ type: 'bloomAvailable', bloom: key, layer: BLOOMS[key].layer });
    }
    if (now != null) space.lastTendAt = Math.max(num(space.lastTendAt, 0), num(now, 0));
    return { space, advanced: toStage > fromStage, fromStage, toStage, events };
  }
  function tend(space, amount, now, tuning) {
    const T = tune(tuning);
    return grow(space, nonNeg(amount === undefined ? 1 : amount) * nonNeg(T.tendNurture), now === undefined ? Date.now() : now);
  }
  function idle(space, dtMs, rate, tuning) {
    const T = tune(tuning);
    const r = clamp(num(rate, 0.7), 0, 1);
    return grow(space, nonNeg(dtMs) / 60000 * nonNeg(T.idleNurturePerMin) * r, null);
  }

  // ---------- queries ----------
  function stageOf(space) { return clamp(Math.floor(Math.max(num(space.stage, 0), stageForNurture(num(space.nurture, 0)))), 0, 9); }
  function progressWithinStage(space) {
    const s = stageOf(space);
    if (s >= 9) return 1;
    const layerKey = STAGES[s].layer;
    const byNurture = fracWithin(num(space.nurture, 0), s);
    return layerKey ? Math.max(byNurture, num(space.layers && space.layers[layerKey], 0)) : byNurture;
  }
  function findBloom(space, key) { return (space.blooms || []).find(b => b.key === key) || null; }
  function layerExists(space, layerKey) { return stageOf(space) >= LAYER_STAGE[layerKey] || num(space.layers && space.layers[layerKey], 0) > 0; }
  function availableBlooms(space) { return BLOOM_KEYS.filter(k => !findBloom(space, k) && layerExists(space, BLOOMS[k].layer)); }
  function stageCard(space) {
    const s = stageOf(space), st = STAGES[s], nx = s < 9 ? STAGES[s + 1] : null, K = kindOf(space.kind || space.id);
    return {
      title: `${K.name} · ${space.lineage}`, kind: K.key, name: K.name, garden: K.garden, stage: s, stageName: st.name, reading: st.reading,
      progress: progressWithinStage(space), nextStage: nx ? nx.id : null, nextName: nx ? nx.name : null, nextReading: nx ? nx.reading : null,
      blooms: (space.blooms || []).map(b => ({ key: b.key, name: BLOOMS[b.key].name, mature: !!b.mature, growth: num(b.growth, 0), artifact: BLOOMS[b.key].artifact })),
      available: availableBlooms(space), layers: { ...space.layers },
    };
  }

  // ---------- blooms ----------
  function openBloom(space, key, now, init) {
    const def = BLOOMS[key]; if (!def) return null;
    const existing = findBloom(space, key); if (existing) return existing;
    if (!layerExists(space, def.layer)) return null;
    const i = init || {}, level = clamp(Math.floor(num(i.level, 0)), 0, TUNING.levelCap);
    const b = { key, layer: def.layer, openedAt: num(now, Date.now()), mature: !!i.mature || num(i.growth, 0) >= 1, growth: clamp(num(i.growth, 0), 0, 1), level, harvests: 0 };
    if (b.mature) b.growth = 1;
    space.blooms.push(b);
    return b;
  }
  function growBlooms(space, dtMs, tuning) {
    const T = tune(tuning), events = [], step = nonNeg(dtMs) / Math.max(1, T.bloomMatureMs);
    for (const b of space.blooms || []) {
      if (b.mature) continue;
      b.growth = clamp(num(b.growth, 0) + step, 0, 1);
      if (b.growth >= 1) { b.mature = true; events.push({ type: 'bloomMatured', bloom: b.key }); }
    }
    return events;
  }
  function harvestBloom(space, key, now, tuning) {
    const T = tune(tuning), b = findBloom(space, key);
    if (!b || !b.mature) return null;
    const def = BLOOMS[key], tokens = Math.round(def.tokens * (1 + 0.1 * num(b.level, 0)));
    b.mature = false; b.growth = 0; b.harvests = num(b.harvests, 0) + 1; b.level = Math.min(T.levelCap, num(b.level, 0) + 1);
    b.lastHarvestAt = num(now, Date.now());
    const st = syncStand(space, T);
    if (st && st.unlocked && st.bouquets.length < T.standCap) {
      st.bouquets.push({ key, artifact: def.artifact, lineage: space.lineage, cutAt: b.lastHarvestAt, seed: Math.random(), value: tokens });
      return { tokens: 0, artifact: def.artifact, toStand: true, bloom: b };
    }
    return { tokens, artifact: def.artifact, toStand: false, bloom: b };
  }
  function sellBouquet(space, now, tuning) {
    const T = tune(tuning), st = syncStand(space, T);
    if (!st || st.bouquets.length === 0) return null;
    const bouquet = st.bouquets.shift();
    const tokens = Math.round(num(bouquet.value, BLOOMS[bouquet.key] ? BLOOMS[bouquet.key].tokens : 0) * nonNeg(T.standMultiplier));
    st.sold = num(st.sold, 0) + 1; st.revenue = num(st.revenue, 0) + tokens; st.lastSaleAt = num(now, Date.now());
    return { tokens, bouquet };
  }
  function standDraw(space, tuning) {
    const T = tune(tuning), st = standOf(space);
    return st ? clamp(st.bouquets.length / Math.max(1, T.standCap), 0, 1) : 0;
  }

  // ---------- butterflies: the inference loop (stage ≥ 8) ----------
  function butterflyCycle(space, dtMs, opts, tuning) {
    const T = tune(tuning), o = opts || {}, events = [], dt = nonNeg(dtMs);
    if (!Array.isArray(space.butterflies)) space.butterflies = [];
    if (stageOf(space) < 8 || dt === 0) return events;
    const rng = typeof o.rng === 'function' ? o.rng : Math.random;
    const prompt = nonNeg(o.promptBlooms), retrieval = nonNeg(o.retrievalBlooms);
    const eatMs = T.caterpillarMs / (1 + retrieval * 0.35);
    const cups = Math.max(1, Math.round(1 + num(space.layers.bromeliadCups, 0) * 5));
    for (const bf of space.butterflies) {
      bf.phaseT += dt;
      if (bf.phase === 'caterpillar' && bf.phaseT >= eatMs) { bf.phase = 'chrysalis'; bf.phaseT = 0; events.push({ type: 'pupated', id: bf.id }); }
      else if (bf.phase === 'chrysalis' && bf.phaseT >= T.chrysalisMs) { bf.phase = 'butterfly'; bf.phaseT = 0; events.push({ type: 'emerged', id: bf.id }); }
      else if (bf.phase === 'butterfly' && bf.phaseT >= T.butterflyMs) {
        bf.cup = Math.floor(bf.seed * cups) % cups; events.push({ type: 'pollinated', id: bf.id, cup: bf.cup });
        bf.phase = 'gone'; bf.phaseT = 0; events.push({ type: 'left', id: bf.id });
      }
    }
    space.butterflies = space.butterflies.filter(b => b.phase !== 'gone');
    // spawn: poisson-ish via accumulated expected count
    const perMs = nonNeg(T.butterflySpawnPerMin) * (1 + prompt * 0.5) / 60000;
    space.butterflyClock = num(space.butterflyClock, 0) + dt * perMs;
    while (space.butterflyClock >= 1 && space.butterflies.length < T.butterflyCap) {
      space.butterflyClock -= 1;
      if (rng() < 0.85) {
        const id = space.nextButterflyId = num(space.nextButterflyId, 1); space.nextButterflyId++;
        space.butterflies.push({ id, phase: 'caterpillar', phaseT: 0, seed: rng(), cup: null });
        events.push({ type: 'landed', id });
      }
    }
    if (space.butterflyClock > 3) space.butterflyClock = 3;
    return events;
  }

  // ---------- scorer view ----------
  function snapshot(space) {
    return {
      space: space.id, kind: kindOf(space.kind || space.id).key, stage: stageOf(space), lineage: space.lineage, layers: { ...space.layers },
      blooms: (space.blooms || []).map(b => ({ key: b.key, mature: !!b.mature, artifact: BLOOMS[b.key].artifact, level: num(b.level, 0) })),
      butterflies: (space.butterflies || []).filter(b => b.phase !== 'gone').length,
      stand: (st => st ? { unlocked: !!st.unlocked, stock: st.bouquets.length, sold: num(st.sold, 0) } : null)(standOf(space)),
    };
  }

  // ---------- migration from the v2.1 grid save ----------
  const STRUCT_LAYER = Object.freeze({ rock: 'rockPlaced', moss: 'mossReach', fern: 'fernCount', tree: 'treeHeight', vine: 'vineStrands' });
  const LEGACY_ALIAS = Object.freeze({ answer: 'prompt', doc: 'retrieval', automation: 'toolcall', policy: 'refute', knowledge: 'retrieval', sed: 'grep' });
  function migrateFromGrid(oldSave, now) {
    const t0 = num(now, Date.now()), save = oldSave || {}, gridSize = Math.max(1, num(save.gridSize, 3));
    const spaceCol = new Map(); for (const s of save.spaces || []) if (s && typeof s.id === 'number') spaceCol.set(s.id, num(s.col, 1));
    const bucketOf = p => { const col = spaceCol.has(p.space) ? spaceCol.get(p.space) : (gridSize - 1) / 2; return clamp(Math.floor(col * 3 / gridSize), 0, 2); };
    const buckets = [[], [], []];
    const report = { migrated: 0, total: (save.plants || []).length, byLayer: {}, bySpace: [0, 0, 0], lost: 0, unknown: [] };
    for (const p of save.plants || []) { if (p && typeof p === 'object') buckets[bucketOf(p)].push(p); else { report.lost++; report.unknown.push(p); } }
    const spaces = [0, 1, 2].map(id => {
      const plants = buckets[id], counts = {};
      for (const p of plants) if (p.lineage) counts[p.lineage] = (counts[p.lineage] || 0) + 1;
      let lineage = 'Anthropic', best = -1; for (const [k, v] of Object.entries(counts)) if (v > best) { best = v; lineage = k; }
      const sp = newSpace(id, { lineage, now: t0 });
      sp.createdAt = Math.min(t0, ...plants.map(p => num(p.plantedAt, t0)));
      let topStage = 0; const layerAdd = emptyLayers(), bloomInit = {};
      for (const p of plants) {
        const raw = String(p.type || '').toLowerCase(), type = LEGACY_ALIAS[raw] || raw;
        const strength = Math.max(0.35, clamp(Math.max(num(p.growth, 0), num(p.level, 0) / 5), 0, 1));
        if (STRUCT_LAYER[type]) {
          const L = STRUCT_LAYER[type]; layerAdd[L] += strength; if (type === 'tree') layerAdd.canopyRadius += strength * 0.5;
          topStage = Math.max(topStage, LAYER_STAGE[L]); report.byLayer[L] = (report.byLayer[L] || 0) + 1; report.migrated++; report.bySpace[id]++;
        } else if (BLOOMS[type.toUpperCase()]) {
          const key = type.toUpperCase(), def = BLOOMS[key], cur = bloomInit[key] || { level: 0, growth: 0, mature: false };
          const level = Math.max(cur.level, num(p.level, 0)), growth = Math.max(cur.growth, clamp(num(p.growth, 0), 0, 1));
          bloomInit[key] = { level, growth, mature: cur.mature || level >= 5 || growth >= 1 };
          topStage = Math.max(topStage, def.hostStage); report.byLayer[def.layer] = (report.byLayer[def.layer] || 0) + 1; report.migrated++; report.bySpace[id]++;
        } else { report.lost++; report.unknown.push(p); }
      }
      sp.nurture = STAGES[topStage].threshold; sp.stage = topStage;
      const derived = deriveLayers(sp.nurture);
      for (const k of LAYER_KEYS) { raise(sp.layers, k, derived[k]); if (LAYER_STAGE[k] < topStage) raise(sp.layers, k, 1); raise(sp.layers, k, layerAdd[k]); }
      for (const [key, init] of Object.entries(bloomInit)) openBloom(sp, key, t0, init);
      return sp;
    });
    return { spaces, report };
  }

  // ---------- invariant checker for harnesses ----------
  function checkInvariant(before, after) {
    const v = [];
    if (after.stage < before.stage) v.push(`stage ${before.stage}→${after.stage}`);
    if (after.nurture < before.nurture) v.push(`nurture ${before.nurture}→${after.nurture}`);
    for (const k of LAYER_KEYS) if (num(after.layers[k], 0) < num(before.layers[k], 0)) v.push(`${k} ${before.layers[k]}→${after.layers[k]}`);
    return { ok: v.length === 0, violations: v };
  }

  const Succession = Object.freeze({
    STAGES, BLOOMS, BLOOM_KEYS, LAYER_KEYS, LAYER_STAGE, TUNING, KINDS, KIND_BY_ID, FLAVOR, layerFlavor,
    sellBouquet, standDraw,
    newSpace, tend, idle, stageOf, progressWithinStage, stageCard, availableBlooms,
    openBloom, growBlooms, harvestBloom, butterflyCycle, snapshot, migrateFromGrid, checkInvariant,
  });
  global.Succession = Succession;
  if (typeof module !== 'undefined' && module.exports) module.exports = Succession;
})(typeof globalThis !== 'undefined' ? globalThis : this);


// ---- space-render.js ----
/* Hatzfarm — Space ecosystem renderer (milestone S2, succession pivot).
 * Dependency: flora.js must be loaded first (uses Flora.drawPlant/plantParams/
 * drawThread/LINEAGES). Exposes a frozen global `SpaceRender`. Safe to inline.
 *
 * ONE Space = ONE ecosystem assembled by ecological succession (PLAN §2b):
 *   0 bare ground → 1 rock → 2 lichen crust → 3 moss → 4 ferns → 5 tree →
 *   6 vines → 7 bromeliads → 8 butterflies → 9 climax aurora.
 * Each layer is driven by `space.layers.<key>` progress 0..1 and does NOT render
 * at 0. Missing fields default to 0 / empty, so a bare `{}` is a valid Space.
 *
 * THE THREE SPACES (PLAN §2b "The three Spaces"): `space.kind` ∈ sales|dev|ops
 * (default by id 0/1/2) restyles ONE shared layer pipeline via the KIND table:
 *   sales · The Flower Garden — stone border rock, striped clipped lawn, ferns in
 *     ranks, pollarded formal tree, trellised vines, potted showy bromeliads,
 *     tulip colour-rows behind blooms, symmetric; + answerflower stand on the rim.
 *   dev · The Glasshouse — cracked plinth + brass label, edgeless moss, ferns
 *     overhanging the rim, palm-house giant (fronds, taller, wider), volunteer
 *     vines, wild epiphytes, brass specimen tags (some blooms "escaped").
 *   ops · The Food Forest — cistern rock, ground-cover crop rows, edible
 *     fiddleheads, fruit tree heavy with fruit, bean/squash vines, PINEAPPLES
 *     for bromeliads, crop stakes + crates behind blooms, terrace contours.
 *   drawStand(ctx, { space, x, y, r, t, dusk, lod }) / standAnchor(space, G) →
 *     {x,y,scale}: the sales answerflower stand at unit (.72,.62) — straddling the
 *     rim, lower-right. Drawn by drawSpace automatically when stand.unlocked.
 *     Buckets fill 0 / 1–4 / 5–8 / 9–12; bouquet heads use the bloom key colour.
 *
 * INPUT SHAPE (succession.js contract; all fields optional):
 *   space = { id, kind:'sales'|'dev'|'ops', name, lineage:'Anthropic'|'OpenAI'|
 *     'Open-weight'|'Google', stage:0..9,
 *     stand:{ unlocked, bouquets:[{key, artifact, lineage, cutAt, seed}], sold },
 *     nurture, layers:{ lichenCrust, mossReach, fernCount, treeHeight,
 *     canopyRadius, vineStrands, bromeliadCups },             // each 0..1
 *     blooms:[{ key:<Flora ability key>, layer:'rock'|'moss'|'tree'|'vines'|
 *               'bromeliads', growth:0..1, mature, seed, evo?, harvestT? }],
 *     butterflies:[{ id, phase:'caterpillar'|'chrysalis'|'butterfly'|'gone',
 *                    phaseT:0..1, seed }] }
 *
 * PUBLIC API (all draws are pure: no state mutation, timers or particle ownership;
 * every animation phase derives from the shared `t` clock IN SECONDS plus a
 * per-seed phase offset so three Spaces never sync):
 *   drawSpace(ctx, { space, x, y, r, t, dusk=0, seed=space.id, lod='full' })
 *       Draws the whole ecosystem centred on (x,y), radius r. Order bottom→top:
 *       soil, moss, rock+lichen, ferns, trunk, canopy, vines, bromeliads, blooms,
 *       butterflies, aurora. Everything is ctx.clip()'d to the circle EXCEPT the
 *       canopy and butterflies, which may overhang the rim by ≤ 0.12 r.
 *       lod: 'full' | 'corner' (no glows, half the particle detail) |
 *            'background' (cached bases only, nothing animated).
 *   drawRim(ctx, { x, y, r, t, label, lineage, stage, focused, space?, id? })
 *       Dashed #4fb3e8 Spaces-brand circle + monospace label. Default label is
 *       `🗂️ ${space.name || KIND_NAMES[space.kind]}` when `space` is passed,
 *       else `🗂️ SPACE ${id+1}`; lineage tint fades in from stage 5; focus pulse.
 *   drawSynergyAura(ctx, { x, y, r, t, synergies:[{id,name,color?}] })
 *       Lattice threads + glow in each synergy's colour, STRICTLY clipped to the
 *       circle. Draw AFTER drawSpace, BEFORE drawRim.
 *   layerAnchor(space, layer, { x, y, r }) → { x, y, scale }
 *       World position of a layer (see LAYER GEOMETRY). `scale` = r / 180 — the
 *       size multiplier the game should apply to pest / visitor / pulse sprites.
 *       layer ∈ soil|rock|lichen|moss|ferns|tree|canopy|vines|bromeliads|
 *               butterflies|aurora. Deterministic from (space, layer, geometry).
 *   bloomAnchor(space, bloom, { x, y, r }) → { x, y, scale, radius }
 *       World root of one bloom + its hit radius; deterministic from the bloom's
 *       seed and host layer. `scale` is the exact scale passed to Flora.drawPlant.
 *   drawButterfly(ctx, { phase, phaseT, x, y, t, seed, lineage, scale=1 })
 *       Metamorphosis sprite. Caterpillar inches along a leaf at (x,y); chrysalis
 *       hangs FROM (x,y) with inner glow ∝ phaseT; butterfly drifts a figure-8
 *       around (x,y) with a two-frame flap and lineage-tinted wings.
 *   warm(space)   Prewarms every cache bucket the Space currently needs, via
 *                 requestIdleCallback (setTimeout fallback).
 *   stats()       { built, pending, max, bytes } cache stats.
 *   LAYERS, BUCKETS, LINEAGE_TINTS — constants for the integrator.
 *
 * LAYER GEOMETRY (unit space: 1 = r, +y down, origin = circle centre):
 *   soil        (0, .35)          rock/lichen   (-.30, .14)  boulder ≈ .28 × .18 r
 *   moss        (.02, .40)  carpet ellipse rx = .18+.62·reach, ry = .07+.2·reach
 *   ferns       5 crown slots: (-.56,.44) (.52,.50) (-.08,.64) (.64,.22) (-.66,.10)
 *               count = ceil(fernCount·5); the newest fern unrolls with the frac
 *   tree        root (.22, .54); trunk height = .12 + .80·treeHeight r
 *   canopy      centre (.22, .54 − height); radius = (.08 + .36·canopyRadius) r
 *   vines       3 root slots (-.02,.62) (.46,.62) (.30,.70) → climb to canopy;
 *               count = ceil(vineStrands·3)
 *   bromeliads  4 cup slots in the canopy at (-.55,.15) (.45,-.05) (0,-.6)
 *               (-.1,.55) × canopy radius; count = ceil(bromeliadCups·4), the
 *               newest cup's water level = frac
 *   butterflies caterpillar on the moss/fern edge, chrysalis under the canopy,
 *               butterfly orbiting the canopy — see butterflyPose()
 *   aurora      circle centre, radius r
 *
 * CACHE SCHEME: offscreen canvases at DPR 2, keyed `${layer}/${bucket}/${li}/${kind}`
 * where bucket = round(progress · (BUCKETS−1)) with BUCKETS = 6, li = lineage
 * index 0..3, kind ∈ sales|dev|ops. Per kind: soil (1), rock+lichen (6×4),
 * moss (6, lineage-neutral), trunk (6×4), canopy (6×4), auroraGlow (4) → ≤ 83
 * per kind, ≤ 249 total (in practice ~15 live), each ≤ 1.1 r² logical px at a
 * reference r of 128. Trunk and moss are drawn stretched to the EXACT progress so
 * partial growth reads continuously between buckets. Glows are pre-baked radial
 * gradients — no live shadowBlur anywhere.
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2, DPR = 2, U = 128, BUCKETS = 6, REF_R = 180;
  const LAYERS = Object.freeze(['soil', 'rock', 'lichen', 'moss', 'ferns', 'tree', 'canopy', 'vines', 'bromeliads', 'butterflies', 'aurora', 'stand']);
  const KINDS = Object.freeze(['sales', 'dev', 'ops']);
  const KIND_NAMES = Object.freeze({ sales: 'The Flower Garden', dev: 'The Glasshouse', ops: 'The Food Forest' });
  /* Per-kind restyling of the shared layer pipeline (PLAN §2b "The three Spaces"). */
  const KIND = Object.freeze({
    sales: { ki: 0, soil: '#1a1620', soilHi: '#241c2c', rockShape: 'border', mossStyle: 'stripes', mossA: '#4f7a3c', mossB: '#5f8e48', fernRanks: true, fernSpread: 1, treeShape: 'pollard', canopy: '#5a8a4a', canopyDeep: '#3b6236', trellis: true, bromStyle: 'pot', bloomStyle: 'tulip', fruit: null, fernOver: 0, wingShow: 1.25 },
    dev: { ki: 1, soil: '#121a16', soilHi: '#1c2a22', rockShape: 'plinth', mossStyle: 'wild', mossA: '#3f6a3a', mossB: '#5a8a52', fernRanks: false, fernSpread: 1.5, treeShape: 'palm', canopy: '#4a7a52', canopyDeep: '#2e5238', trellis: false, bromStyle: 'wild', bloomStyle: 'specimen', fruit: null, fernOver: 1, wingShow: .9 },
    ops: { ki: 2, soil: '#1a1812', soilHi: '#2a2418', rockShape: 'cistern', mossStyle: 'crops', mossA: '#5a7a34', mossB: '#8aa84a', fernRanks: true, fernSpread: 1.1, treeShape: 'fruit', canopy: '#5a7a3e', canopyDeep: '#3d5a2c', trellis: false, bromStyle: 'pineapple', bloomStyle: 'crop', fruit: '#e06a3a', fernOver: 0, wingShow: 1 } });
  const BLOOM_COLORS = { PROMPT: '#4fb3e8', GROUNDING: '#5a7a4e', RETRIEVAL: '#6a60ff', TOOLCALL: '#d9a23a', CHAIN: '#8a85d8', TEMPERATURE: '#e06a3a', GREP: '#4fb3e8', ROUTING: '#d65ad6', SUBAGENT: '#3f9b5c', REFUTE: '#e0875a', ANSWER: '#4fb3e8', DOC: '#6a60ff', AUTOMATION: '#d9a23a', POLICY: '#e0875a' };
  const LINEAGES = ['Anthropic', 'OpenAI', 'Open-weight', 'Google'];
  const LINEAGE_TINTS = Object.freeze(['#e0875a', '#4fb3e8', '#3f9b5c', '#d65ad6']);
  const C = { soil: '#15131b', soilEdge: '#0c0b10', trace: '#1d1a26', rock: '#6a6578', rockDark: '#4a4552', rockHi: '#8a85a0', lichenA: '#8ac9a8', lichenB: '#d6b0d6', moss: '#4a6a3f', mossGlow: '#9ac97f', fern: '#5a7a4e', fernGlow: '#b9e4a8', trunk: '#7a6a5a', trunkDark: '#4e4238', ring: '#a08a70', canopy: '#5a7a4e', canopyDeep: '#3e5a38', canopyGlow: '#b9e4a8', vine: '#6a9a4f', vineGlow: '#a8d68a', brom: '#2f5a3a', bromLeaf: '#3f7a4a', water: '#7fc9e8', waterHi: '#dff6ff', brand: '#4fb3e8', violet: '#6a60ff' };
  const FERN_SLOTS = [[-.56, .44], [.52, .50], [-.08, .64], [.64, .22], [-.66, .10]];
  const VINE_SLOTS = [[-.02, .62], [.46, .62], [.30, .70]];
  const CUP_SLOTS = [[-.55, .15], [.45, -.05], [0, -.6], [-.1, .55]];
  const BLOOM_STAGE = g => g < .1 ? 0 : g < .3 ? 1 : g < .8 ? 2 : 3;
  const caches = new Map(), pending = new Set();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const frac = v => ((v % 1) + 1) % 1;
  const lerp = (a, b, u) => a + (b - a) * u;
  function hash(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function rng(seed) { let a = hash(seed); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${clamp(a, 0, 1)})`; }
  function halo(c, x, y, radius, color, alpha) { if (radius <= 0 || alpha <= 0) return; const g = c.createRadialGradient(x, y, 0, x, y, radius); g.addColorStop(0, rgba(color, alpha)); g.addColorStop(.35, rgba(color, alpha * .35)); g.addColorStop(1, rgba(color, 0)); c.fillStyle = g; c.fillRect(x - radius, y - radius, radius * 2, radius * 2); }
  function line(c, x, y, xx, yy, color, width) { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x, y); c.lineTo(xx, yy); c.stroke(); }
  function lineageIndex(l) { if (typeof l === 'number') return clamp(l | 0, 0, 3); const i = LINEAGES.findIndex(s => s.toLowerCase() === String(l || 'Anthropic').toLowerCase()); return i < 0 ? 0 : i; }
  function bucket(p) { return Math.round(clamp(p, 0, 1) * (BUCKETS - 1)); }
  const bucketP = b => b / (BUCKETS - 1);

  /** Normalise a Space into a fully-populated read-only view. Tolerates `{}`. */
  function view(space) {
    const s = space || {}, L = s.layers || {}, g = k => clamp(+L[k] || 0, 0, 1);
    const li = lineageIndex(s.lineage), stage = clamp(s.stage | 0, 0, 9), kind = KINDS.indexOf(s.kind) >= 0 ? s.kind : KINDS[clamp(s.id | 0, 0, 2)], K = KIND[kind], st = s.stand || {};
    const lay = { lichenCrust: g('lichenCrust'), mossReach: g('mossReach'), fernCount: g('fernCount'), treeHeight: g('treeHeight'), canopyRadius: g('canopyRadius'), vineStrands: g('vineStrands'), bromeliadCups: g('bromeliadCups') };
    const tree = { rx: .22, ry: .54, h: lay.treeHeight > 0 ? .12 + .80 * lay.treeHeight : 0 };
    tree.cx = tree.rx; tree.cy = tree.ry - tree.h; tree.R = lay.canopyRadius > 0 ? .08 + .36 * lay.canopyRadius : 0;
    if (K.treeShape === 'palm') { tree.h *= 1.15; tree.cy = tree.ry - tree.h; tree.R *= 1.2; }
    if (K.treeShape === 'pollard') { tree.R *= .85; }
    return { id: s.id | 0, li, lineage: LINEAGES[li], stage, kind, K, name: s.name || KIND_NAMES[kind], nurture: +s.nurture || 0, lay, tree, blooms: Array.isArray(s.blooms) ? s.blooms : [], butterflies: Array.isArray(s.butterflies) ? s.butterflies : [], hasRock: stage >= 1, stand: { unlocked: !!st.unlocked && kind === 'sales', bouquets: Array.isArray(st.bouquets) ? st.bouquets : [], sold: +st.sold || 0 }, seedBase: s.id === undefined ? 0 : s.id };
  }
  function spaceParams(seed) { const r = rng(`space:${seed}`); return { phase: r() * TAU, speed: .9 + r() * .2, breathe: 7 + r() * 3, leafPeriod: 30 + r() * 30, vinePeriod: 5 + r() * 4, unroll: 6 + r() * 4, lichenPeriod: 5 + r() * 3, shimmer: 3 + r() * 2 }; }

  /* ───────────── cached bases (unit px = U per r, DPR 2) ───────────── */
  function makeCanvas(w, h) { const canvas = document.createElement('canvas'); canvas.width = Math.ceil(w * DPR); canvas.height = Math.ceil(h * DPR); const c = canvas.getContext('2d'); c.scale(DPR, DPR); c.lineCap = 'round'; c.lineJoin = 'round'; return { canvas, c, w, h }; }
  function build(layer, b, li, kind) {
    const p = bucketP(b), tint = LINEAGE_TINTS[li], K = KIND[kind] || KIND.sales;
    if (layer === 'soil') { // 2r × 2r disc; kind sets the ground tone + decor (rows / overgrowth / terraces).
      const o = makeCanvas(U * 2.1, U * 2.1), c = o.c, cx = U * 1.05, cy = U * 1.05; o.ox = cx; o.oy = cy;
      const g = c.createRadialGradient(cx, cy + U * .3, U * .1, cx, cy, U); g.addColorStop(0, K.soilHi); g.addColorStop(.7, K.soil); g.addColorStop(1, C.soilEdge); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, U, 0, TAU); c.fill();
      c.save(); c.beginPath(); c.arc(cx, cy, U, 0, TAU); c.clip(); const r = rng('soil:' + kind);
      c.strokeStyle = C.trace; c.lineWidth = .8; for (let i = 0; i < 14; i++) { let x = r() * U * 2, y = r() * U * 2; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { const d = r() < .5 ? [1, 0] : [0, 1], len = 10 + r() * 30; x += d[0] * len * (r() < .5 ? 1 : -1); y += d[1] * len * (r() < .5 ? 1 : -1); c.lineTo(x, y); } c.stroke(); c.fillStyle = '#2a2438'; c.fillRect(x - 1, y - 1, 2, 2); }
      c.fillStyle = '#1f1b28'; for (let i = 0; i < 60; i++) c.fillRect(r() * U * 2.1, r() * U * 2.1, 1.2, 1.2);
      if (kind === 'sales') { // raked bulb rows, symmetric, plus a gravel path up the middle.
        c.strokeStyle = rgba('#8a7a6a', .18); c.lineWidth = 1; for (let i = -5; i <= 5; i++) { const y = cy + U * .2 + i * U * .11; c.beginPath(); c.moveTo(cx - U, y); c.lineTo(cx + U, y); c.stroke(); }
        c.fillStyle = rgba('#8a7a6a', .22); c.fillRect(cx - U * .035, cy - U, U * .07, U * 2); c.fillStyle = rgba('#b0a090', .25); for (let i = 0; i < 70; i++) c.fillRect(cx - U * .03 + r() * U * .06, r() * U * 2.1, 1, 1);
      } else if (kind === 'dev') { // glasshouse: faint iron glazing bars across the whole disc, a floor grate.
        c.strokeStyle = rgba('#8aa8a0', .14); c.lineWidth = 1; for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(cx + i * U * .26, cy - U); c.lineTo(cx + i * U * .26, cy + U); c.stroke(); } c.beginPath(); c.arc(cx, cy, U * .75, 0, TAU); c.stroke(); c.beginPath(); c.arc(cx, cy, U * .45, 0, TAU); c.stroke();
        c.fillStyle = rgba('#2e4a3a', .5); for (let i = 0; i < 160; i++) { c.beginPath(); c.arc(r() * U * 2.1, r() * U * 2.1, 1 + r() * 2.5, 0, TAU); c.fill(); }
      } else { // food forest: stacked terrace contours (permaculture diagram) + mulch flecks.
        c.strokeStyle = rgba('#a08a50', .22); c.lineWidth = 1.2; for (let i = 0; i < 6; i++) { const y = cy - U * .5 + i * U * .26; c.beginPath(); c.moveTo(cx - U, y + 6); c.quadraticCurveTo(cx, y - 6, cx + U, y + 6); c.stroke(); }
        c.fillStyle = rgba('#8a6a3a', .35); for (let i = 0; i < 120; i++) c.fillRect(r() * U * 2.1, r() * U * 2.1, 2, 1);
      }
      c.restore();
      return o;
    }
    if (layer === 'rock') { // sales: smooth stone border; dev: rounded plinth + brass label; ops: rounded cistern. Veins in lineage tint; lichen at bucket density.
      const w = U * .72, h = U * .5, o = makeCanvas(w, h), c = o.c, cx = w / 2, cy = h * .55; o.ox = cx; o.oy = cy; const rx = U * .28, ry = U * .18, r = rng(`rock:${li}:${kind}`);
      c.fillStyle = '#0a090dcc'; c.beginPath(); c.ellipse(cx, cy + ry * .85, rx * 1.1, ry * .35, 0, 0, TAU); c.fill();
      // ── smooth river-stone silhouettes (bezier/rounded, no zigzag) ──
      if (K.rockShape === 'border') { // one smooth rounded slab spanning the border
        c.beginPath(); c.moveTo(cx - rx, cy + ry * .55);
        c.bezierCurveTo(cx - rx * 1.05, cy - ry * .2, cx - rx * .55, cy - ry * 1.05, cx, cy - ry * .95);
        c.bezierCurveTo(cx + rx * .55, cy - ry * 1.05, cx + rx * 1.05, cy - ry * .2, cx + rx, cy + ry * .55);
        c.bezierCurveTo(cx + rx * .85, cy + ry * .9, cx - rx * .85, cy + ry * .9, cx - rx, cy + ry * .55); c.closePath();
      }
      else if (K.rockShape === 'plinth') { // smoothly rounded pedestal
        c.beginPath(); c.moveTo(cx - rx * .78, cy + ry * .9);
        c.bezierCurveTo(cx - rx * .85, cy + ry * .2, cx - rx * .78, cy - ry * .7, cx - rx * .55, cy - ry * .92);
        c.lineTo(cx + rx * .55, cy - ry * .92);
        c.bezierCurveTo(cx + rx * .78, cy - ry * .7, cx + rx * .85, cy + ry * .2, cx + rx * .78, cy + ry * .9);
        c.bezierCurveTo(cx + rx * .5, cy + ry * 1.05, cx - rx * .5, cy + ry * 1.05, cx - rx * .78, cy + ry * .9); c.closePath();
      }
      else if (K.rockShape === 'cistern') { // rounded basin
        c.beginPath(); c.moveTo(cx - rx * .82, cy + ry * .9);
        c.bezierCurveTo(cx - rx * .9, cy + ry * .1, cx - rx * .82, cy - ry * .55, cx - rx * .5, cy - ry * .78);
        c.quadraticCurveTo(cx, cy - ry * 1.15, cx + rx * .5, cy - ry * .78);
        c.bezierCurveTo(cx + rx * .82, cy - ry * .55, cx + rx * .9, cy + ry * .1, cx + rx * .82, cy + ry * .9);
        c.bezierCurveTo(cx + rx * .5, cy + ry * 1.05, cx - rx * .5, cy + ry * 1.05, cx - rx * .82, cy + ry * .9); c.closePath();
      }
      else { c.beginPath(); c.moveTo(cx - rx, cy + ry * .5); c.bezierCurveTo(cx - rx * 1.05, cy - ry * .4, cx - rx * .5, cy - ry * 1.1, cx - rx * .1, cy - ry); c.bezierCurveTo(cx + rx * .5, cy - ry * 1.05, cx + rx * 1.02, cy - ry * .3, cx + rx * .95, cy + ry * .3); c.bezierCurveTo(cx + rx * .8, cy + ry * .9, cx - rx * .6, cy + ry * .95, cx - rx, cy + ry * .5); c.closePath(); }
      // ── soft shading: 3-stop linear + soft radial highlight top-left ──
      const g = c.createLinearGradient(cx - rx, cy - ry, cx + rx * .6, cy + ry); g.addColorStop(0, C.rockHi); g.addColorStop(.5, C.rock); g.addColorStop(1, C.rockDark); c.fillStyle = g; c.fill();
      const hg = c.createRadialGradient(cx - rx * .35, cy - ry * .55, 0, cx - rx * .35, cy - ry * .55, rx * .9); hg.addColorStop(0, rgba('#fff', .14)); hg.addColorStop(1, rgba('#fff', 0)); c.fillStyle = hg; c.fill();
      c.strokeStyle = rgba('#3a3542', .5); c.lineWidth = 1; c.stroke();
      c.save(); c.clip();
      // ── per-kind interior detail (softened) ──
      if (K.rockShape === 'border') { // gentle horizontal bedding seam + faint vertical joints
        c.strokeStyle = rgba('#2a2630', .35); c.lineWidth = 1; c.beginPath(); c.moveTo(cx - rx * .9, cy + ry * .25); c.quadraticCurveTo(cx, cy + ry * .15, cx + rx * .9, cy + ry * .25); c.stroke();
        for (let i = 1; i <= 2; i++) { const xj = cx - rx * .4 + i * rx * .4; c.strokeStyle = rgba('#2a2630', .22); c.beginPath(); c.moveTo(xj, cy - ry * .7); c.quadraticCurveTo(xj + rx * .05, cy, xj - rx * .03, cy + ry * .6); c.stroke(); }
      }
      if (K.rockShape === 'plinth') { // gentle thin cracks (low alpha, soft curves)
        c.strokeStyle = rgba('#1a1820', .45); c.lineWidth = .8; c.beginPath(); c.moveTo(cx - rx * .3, cy - ry * .85); c.quadraticCurveTo(cx - rx * .15, cy - ry * .3, cx - rx * .2, cy + ry * .2); c.quadraticCurveTo(cx - rx * .3, cy + ry * .55, cx - rx * .35, cy + ry * .75); c.stroke();
        c.beginPath(); c.moveTo(cx + rx * .4, cy - ry * .5); c.quadraticCurveTo(cx + rx * .25, cy, cx + rx * .2, cy + ry * .4); c.stroke();
        // brass label plate + two tiny text lines (kept intact)
        c.fillStyle = '#b08a3a'; c.fillRect(cx - rx * .25, cy + ry * .15, rx * .5, ry * .3); c.strokeStyle = '#5a4520'; c.lineWidth = .6; c.strokeRect(cx - rx * .25, cy + ry * .15, rx * .5, ry * .3); c.fillStyle = '#4a3a18'; c.fillRect(cx - rx * .18, cy + ry * .26, rx * .22, 1); c.fillRect(cx - rx * .18, cy + ry * .34, rx * .32, 1);
      }
      if (K.rockShape === 'cistern') { // water ellipse + highlight (kept), soft waterline rings
        c.fillStyle = rgba(C.water, .5); c.beginPath(); c.ellipse(cx, cy - ry * .55, rx * .62, ry * .22, 0, 0, TAU); c.fill(); c.fillStyle = rgba(C.waterHi, .6); c.beginPath(); c.ellipse(cx - rx * .2, cy - ry * .6, rx * .18, ry * .06, 0, 0, TAU); c.fill();
        c.strokeStyle = rgba('#2a2630', .3); c.lineWidth = .8; for (let i = 0; i < 3; i++) { const y = cy - ry * .2 + i * ry * .45; c.beginPath(); c.moveTo(cx - rx * .85, y); c.quadraticCurveTo(cx, y + ry * .05, cx + rx * .85, y); c.stroke(); }
      }
      // ── lineage-tint veins (kept; softened glow pass) ──
      for (let i = 0; i < 4; i++) { const x0 = cx - rx * .9 + r() * rx * .4, y0 = cy - ry * .8 + r() * ry * 1.4; c.strokeStyle = rgba(tint, .5 + r() * .25); c.lineWidth = .7 + r() * .6; c.beginPath(); c.moveTo(x0, y0); let x = x0, y = y0; for (let k = 0; k < 4; k++) { x += rx * (.25 + r() * .25); y += (r() - .5) * ry * .5; c.lineTo(x, y); } c.stroke(); c.strokeStyle = rgba(tint, .12); c.lineWidth = 2.2; c.stroke(); }
      // ── soft mottling: 3 low-alpha darker patches instead of 18 hard dots ──
      c.fillStyle = rgba('#000', .08); for (let i = 0; i < 3; i++) { const mx = cx + (r() - .5) * rx * 1.3, my = cy + (r() - .5) * ry * 1.3, mr = rx * (.18 + r() * .14); c.beginPath(); c.ellipse(mx, my, mr, mr * .6, r() * TAU, 0, TAU); c.fill(); }
      // ── soft top-left sheen ──
      line(c, cx - rx * .6, cy - ry * .5, cx + rx * .3, cy - ry * .95, rgba('#fff', .1), 1.2);
      // ── lichen crust (kept as-is) ──
      if (p > 0) { const lr = rng(`lichen:${li}`), n = Math.round(2 + p * 10); for (let i = 0; i < n; i++) { const a = lr() * TAU, d = lr() * .85, lx = cx + Math.cos(a) * d * rx * .95, ly = cy + Math.sin(a) * d * ry * .95, col = i % 2 ? C.lichenB : C.lichenA, s = (2.5 + lr() * 3) * (.6 + p * .4); c.fillStyle = rgba(col, .35 + p * .45); c.beginPath(); for (let k = 0; k < 7; k++) { const ka = k / 7 * TAU, kr = s * (.75 + lr() * .5); k ? c.lineTo(lx + Math.cos(ka) * kr, ly + Math.sin(ka) * kr * .75) : c.moveTo(lx + Math.cos(ka) * kr, ly + Math.sin(ka) * kr * .75); } c.closePath(); c.fill(); c.fillStyle = rgba(col, .25); c.beginPath(); c.arc(lx, ly, s * .35, 0, TAU); c.fill(); } }
      c.restore();
      if (li === 0) { c.strokeStyle = rgba(tint, .3); c.setLineDash([2, 5]); c.beginPath(); c.ellipse(cx, cy - ry * .2, rx * .9, ry * .6, -.2, Math.PI, TAU); c.stroke(); c.setLineDash([]); }
      return o;
    }
    if (layer === 'moss') { // carpet blob at bucket reach; dense stipple; lineage-neutral body.
      const reach = bucketP(Math.max(b, 1)), wild = K.mossStyle === 'wild', rx = U * (.18 + .62 * reach) * (wild ? 1.25 : 1), ry = U * (.07 + .2 * reach) * (wild ? 1.6 : 1), w = rx * 2.3, h = ry * 2.6, o = makeCanvas(w, h), c = o.c, cx = w / 2, cy = h / 2; o.ox = cx; o.oy = cy; o.rx = rx; o.ry = ry; const r = rng(`moss:${b}:${kind}`);
      if (K.mossStyle === 'stripes') { c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.closePath(); } // clipped lawn: crisp oval edge
      else { c.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * TAU, wob = 1 + Math.sin(a * 3 + 1) * (wild ? .2 : .08) + Math.sin(a * 5) * (wild ? .12 : .05); const x = cx + Math.cos(a) * rx * wob, y = cy + Math.sin(a) * ry * wob; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); }
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, rx); g.addColorStop(0, rgba(K.mossB, wild ? .6 : .35)); g.addColorStop(.6, rgba(K.mossA, .8)); g.addColorStop(1, rgba(K.mossA, wild ? .2 : .45)); c.fillStyle = g; c.fill();
      c.save(); c.clip();
      if (K.mossStyle === 'stripes') { for (let i = -6; i <= 6; i++) { c.fillStyle = rgba(i % 2 ? K.mossA : K.mossB, .9); c.fillRect(cx - rx, cy + i * ry * .17, rx * 2, ry * .17); } c.strokeStyle = rgba('#2a3a22', .6); c.lineWidth = 1; c.beginPath(); c.ellipse(cx, cy, rx - 1, ry - 1, 0, 0, TAU); c.stroke(); }
      else if (K.mossStyle === 'crops') { for (let row = -3; row <= 3; row++) { const y = cy + row * ry * .3; for (let x = cx - rx; x < cx + rx; x += 7) { c.fillStyle = (row + Math.round(x / 7)) % 2 ? '#6a8a3a' : '#88a84a'; c.beginPath(); c.ellipse(x, y, 3.2, 2.2, 0, 0, TAU); c.fill(); c.fillStyle = rgba('#e0c050', .6); c.fillRect(x - .6, y - .6, 1.2, 1.2); } } }
      else { const n = Math.round(120 + reach * 320); for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()), x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry, v = r(); c.fillStyle = v < .5 ? K.mossA : v < .85 ? '#5d7f4d' : C.mossGlow; c.fillRect(x - 1, y - 1, 2 + (v > .95 ? 2 : 0), 2); } }
      c.restore();
      if (wild) { c.fillStyle = rgba(K.mossA, .45); for (let i = 0; i < 40; i++) { c.beginPath(); c.arc(cx + (r() - .5) * rx * 2.2, cy + (r() - .5) * ry * 2.4, 2 + r() * 4, 0, TAU); c.fill(); } }
      return o;
    }
    if (layer === 'trunk') { // trunk at bucket height; rings = documents ingested.
      const hgt = U * (.12 + .80 * bucketP(Math.max(b, 1))), w = U * .34, h = hgt + U * .08, o = makeCanvas(w, h), c = o.c, bx = w / 2, by = h - U * .04; o.ox = bx; o.oy = by; o.hgt = hgt;
      const sapling = b <= 1, palm = K.treeShape === 'palm', tw = (sapling ? U * .035 : U * (.05 + .05 * bucketP(b))) * (palm ? .75 : 1);
      c.fillStyle = '#0a090dbb'; c.beginPath(); c.ellipse(bx, by, tw * 2.4, tw * .9, 0, 0, TAU); c.fill();
      if (palm) { c.beginPath(); c.moveTo(bx - tw * 1.1, by); c.quadraticCurveTo(bx - tw * 2.2, by - hgt * .5, bx - tw * .5, by - hgt); c.lineTo(bx + tw * .5, by - hgt); c.quadraticCurveTo(bx + tw * .2, by - hgt * .5, bx + tw * 1.1, by); c.closePath(); }
      else if (K.treeShape === 'pollard') { c.beginPath(); c.moveTo(bx - tw * 1.3, by); c.lineTo(bx - tw * .7, by - hgt * .85); c.lineTo(bx - tw * 1.2, by - hgt); c.lineTo(bx + tw * 1.2, by - hgt); c.lineTo(bx + tw * .7, by - hgt * .85); c.lineTo(bx + tw * 1.3, by); c.closePath(); }
      else { c.beginPath(); c.moveTo(bx - tw * 1.4, by); c.quadraticCurveTo(bx - tw * .9, by - hgt * .4, bx - tw * .55, by - hgt); c.lineTo(bx + tw * .55, by - hgt); c.quadraticCurveTo(bx + tw * .9, by - hgt * .4, bx + tw * 1.4, by); c.closePath(); }
      const g = c.createLinearGradient(bx - tw, 0, bx + tw, 0); g.addColorStop(0, C.trunkDark); g.addColorStop(.45, C.trunk); g.addColorStop(1, C.trunkDark); c.fillStyle = g; c.fill();
      const rings = Math.round(bucketP(b) * 9); c.strokeStyle = rgba(C.ring, palm ? .8 : .5); c.lineWidth = palm ? 1.4 : .9; for (let i = 1; i <= rings; i++) { const y = by - hgt * (i / (rings + 1)), hw = tw * (1.4 - (i / (rings + 1)) * .8); c.beginPath(); c.moveTo(bx - hw, y); c.quadraticCurveTo(bx, y + 2.5, bx + hw, y); c.stroke(); }
      if (K.treeShape === 'fruit' && !sapling) { c.strokeStyle = C.trunk; c.lineWidth = tw * .5; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(bx, by - hgt * .7); c.quadraticCurveTo(bx + s * tw * 2, by - hgt * .85, bx + s * tw * 3.5, by - hgt * 1.02); c.stroke(); } }
      c.strokeStyle = rgba(tint, .35); c.lineWidth = 1.2; c.beginPath(); c.moveTo(bx + tw * 1.1, by - 2); c.quadraticCurveTo(bx + tw * .8, by - hgt * .5, bx + tw * .45, by - hgt + 2); c.stroke();
      if (sapling) { c.fillStyle = C.canopy; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(bx + s * U * .05, by - hgt * .75, U * .06, U * .028, s * .6, 0, TAU); c.fill(); } }
      return o;
    }
    if (layer === 'canopy') { // 3–5 overlapping blobs at bucket radius, lineage edge tint.
      const R = U * (.08 + .36 * bucketP(Math.max(b, 1))), w = R * 2.8, h = R * 2.8, o = makeCanvas(w, h), c = o.c, cx = w / 2, cy = h / 2; o.ox = cx; o.oy = cy; o.R = R; const r = rng(`canopy:${b}:${kind}`);
      if (K.treeShape === 'palm') { // palm-house giant: 9–13 long fronds radiating from the crown.
        const fr = 9 + Math.min(4, b); for (let i = 0; i < fr; i++) { const a = i / fr * TAU - Math.PI / 2 + .2, L = R * 1.35 * (.8 + r() * .3); c.save(); c.translate(cx, cy); c.rotate(a); c.strokeStyle = i % 2 ? K.canopyDeep : K.canopy; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, -L * .15, L, L * .12); c.stroke(); c.fillStyle = rgba(i % 2 ? K.canopy : '#6a9a62', .85); for (let s = 1; s <= 9; s++) { const u = s / 9, px = u * L, py = -L * .15 * 2 * u * (1 - u) + L * .12 * u * u, len = 8 * (1 - u * .5); c.beginPath(); c.moveTo(px, py); c.lineTo(px - 2, py - len); c.lineTo(px + 3, py); c.lineTo(px - 2, py + len); c.closePath(); c.fill(); } c.restore(); }
        c.fillStyle = '#5a4a3a'; c.beginPath(); c.arc(cx, cy, R * .12, 0, TAU); c.fill();
      } else {
        const pollard = K.treeShape === 'pollard', blobs = pollard ? 1 : 3 + (b > 2 ? 2 : 0);
        const pts = [[0, 0, 1]]; for (let i = 1; i < blobs; i++) pts.push([Math.cos(i / (blobs - 1) * TAU + .5) * R * .5, Math.sin(i / (blobs - 1) * TAU + .5) * R * .35, .6 + r() * .25]);
        c.fillStyle = rgba('#000', .25); for (const q of pts) { c.beginPath(); c.arc(cx + q[0] + 2, cy + q[1] + 4, R * q[2], 0, TAU); c.fill(); }
        for (const q of pts) { const g = c.createRadialGradient(cx + q[0] - R * q[2] * .3, cy + q[1] - R * q[2] * .35, 0, cx + q[0], cy + q[1], R * q[2]); g.addColorStop(0, '#6f9460'); g.addColorStop(.6, K.canopy); g.addColorStop(1, K.canopyDeep); c.fillStyle = g; c.beginPath(); c.arc(cx + q[0], cy + q[1], R * q[2], 0, TAU); c.fill(); }
        c.save(); c.beginPath(); for (const q of pts) { c.moveTo(cx + q[0] + R * q[2], cy + q[1]); c.arc(cx + q[0], cy + q[1], R * q[2], 0, TAU); } c.clip();
        c.fillStyle = rgba(C.canopyGlow, .18); for (let i = 0; i < 40 + b * 20; i++) { c.beginPath(); c.ellipse(cx + (r() - .5) * R * 2.2, cy + (r() - .5) * R * 1.9, 2.2, 1.1, r() * TAU, 0, TAU); c.fill(); }
        if (pollard) { c.strokeStyle = rgba('#2a3a22', .5); c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, R * .97, 0, TAU); c.stroke(); }
        if (K.fruit) { const n = 6 + b * 4; for (let i = 0; i < n; i++) { const fx = cx + (r() - .5) * R * 1.7, fy = cy + (r() - .3) * R * 1.5; c.fillStyle = K.fruit; c.beginPath(); c.arc(fx, fy, 3, 0, TAU); c.fill(); c.fillStyle = rgba('#fff', .5); c.beginPath(); c.arc(fx - 1, fy - 1, 1, 0, TAU); c.fill(); } }
        const tg = c.createLinearGradient(cx - R, cy + R, cx + R, cy - R); tg.addColorStop(0, rgba(tint, li === 0 ? .14 : .06)); tg.addColorStop(.6, rgba(tint, 0)); tg.addColorStop(1, rgba(tint, li === 3 ? .4 : .22)); c.fillStyle = tg; c.fillRect(0, 0, w, h); c.restore();
      }
      return o;
    }
    if (layer === 'auroraGlow') { const o = makeCanvas(U * 2, U * 2), c = o.c; o.ox = U; o.oy = U; halo(c, U, U * .7, U, tint, .35); halo(c, U * 1.3, U * 1.1, U * .6, C.brand, .3); halo(c, U * .6, U * 1.2, U * .5, C.violet, .25); return o; }
    throw new Error(`Unknown cache layer: ${layer}`);
  }
  function key(layer, b, li, kind) { return `${layer}/${b}/${li}/${kind || 'sales'}`; }
  function getCache(layer, b, li, kind) { const k = key(layer, b, li, kind); if (!caches.has(k)) caches.set(k, build(layer, b, li, kind || 'sales')); return caches.get(k); }
  function stamp(ctx, o, x, y, k, sy) { ctx.save(); ctx.translate(x, y); ctx.scale(k, k * (sy === undefined ? 1 : sy)); ctx.drawImage(o.canvas, 0, 0, o.canvas.width, o.canvas.height, -o.ox, -o.oy, o.w, o.h); ctx.restore(); }

  /* ───────────── geometry ───────────── */
  const world = (G, ux, uy) => ({ x: G.x + ux * G.r, y: G.y + uy * G.r });
  // Composition per kind: sales = symmetric ranks, dev = scattered past the rim, ops = stacked terraces.
  const FERN_BY_KIND = { sales: [[-.5, .46], [-.25, .46], [0, .46], [-.5, .62], [-.25, .62]], dev: [[-.62, .5], [.6, .58], [-.2, .72], [.74, .18], [-.78, .08]], ops: [[-.55, .36], [-.2, .36], [-.6, .58], [-.15, .58], [.1, .74]] };
  const VINE_BY_KIND = { sales: [[.08, .60], [.36, .60], [.22, .66]], dev: [[-.1, .66], [.56, .62], [.34, .74]], ops: [[-.02, .62], [.46, .64], [.26, .72]] };
  const CUP_BY_KIND = { sales: [[-.7, .3], [.7, .3], [0, -.5], [0, .5]], dev: [[-.6, .2], [.5, -.1], [.1, -.65], [-.2, .6]], ops: [[-.5, .2], [.5, .2], [0, -.55], [0, .55]] };
  function fernList(v) { const n = Math.ceil(v.lay.fernCount * 5 - 1e-9), S = FERN_BY_KIND[v.kind] || FERN_SLOTS; return S.slice(0, clamp(n, 0, 5)).map((s, i) => ({ ux: s[0], uy: s[1], growth: i < n - 1 ? 1 : clamp(frac(v.lay.fernCount * 5) || 1, .15, 1), i })); }
  function vineList(v) { const n = Math.ceil(v.lay.vineStrands * 3 - 1e-9), S = VINE_BY_KIND[v.kind] || VINE_SLOTS; return S.slice(0, clamp(n, 0, 3)).map((s, i) => ({ ux: s[0], uy: s[1], growth: i < n - 1 ? 1 : clamp(frac(v.lay.vineStrands * 3) || 1, .2, 1), i })); }
  function cupList(v) { const n = Math.ceil(v.lay.bromeliadCups * 4 - 1e-9), S = CUP_BY_KIND[v.kind] || CUP_SLOTS, pot = v.K.bromStyle === 'pot'; return S.slice(0, clamp(n, 0, 4)).map((s, i) => ({ ux: pot ? .22 + (i - 1.5) * .17 : v.tree.cx + s[0] * v.tree.R, uy: pot ? .78 : v.tree.cy + s[1] * v.tree.R, fill: i < n - 1 ? 1 : clamp(frac(v.lay.bromeliadCups * 4) || 1, .1, 1), i })); }
  // Answerflower stand: on the rim, lower-right (sales only).
  const STAND_U = { ux: .72, uy: .62 };
  /** Where a layer sits, in unit space. */
  function unitAnchor(v, layer) {
    switch (layer) {
      case 'rock': case 'lichen': return { ux: -.30, uy: layer === 'rock' ? .14 : .02 };
      case 'moss': return { ux: .02, uy: .40 };
      case 'ferns': { const f = fernList(v); return f.length ? { ux: f[f.length - 1].ux, uy: f[f.length - 1].uy } : { ux: FERN_SLOTS[0][0], uy: FERN_SLOTS[0][1] }; }
      case 'tree': return { ux: v.tree.rx, uy: v.tree.ry - v.tree.h * .5 };
      case 'canopy': return { ux: v.tree.cx, uy: v.tree.cy };
      case 'vines': { const vl = vineList(v); return vl.length ? { ux: vl[vl.length - 1].ux, uy: vl[vl.length - 1].uy } : { ux: VINE_SLOTS[0][0], uy: VINE_SLOTS[0][1] }; }
      case 'bromeliads': { const cl = cupList(v); return cl.length ? { ux: cl[cl.length - 1].ux, uy: cl[cl.length - 1].uy } : { ux: v.tree.cx, uy: v.tree.cy }; }
      case 'butterflies': return { ux: v.tree.cx + .25, uy: v.tree.cy - .1 };
      case 'aurora': return { ux: 0, uy: 0 };
      case 'stand': return { ux: STAND_U.ux, uy: STAND_U.uy };
      default: return { ux: 0, uy: .35 };
    }
  }
  function layerAnchor(space, layer, G) { const v = view(space), a = unitAnchor(v, layer), w = world(G, a.ux, a.uy); return { x: w.x, y: w.y, scale: G.r / REF_R }; }
  /** Bloom root in unit space + Flora scale (relative to r/REF_R) and hit radius (unit). */
  function unitBloom(v, bloom) {
    const r = rng(`bloom:${bloom.seed === undefined ? bloom.key : bloom.seed}:${bloom.key}`), a = r(), b = r(), layer = bloom.layer || 'moss';
    let ux, uy, k = .5;
    if (layer === 'rock') { ux = -.30 + (a - .5) * .4; uy = .02 + (b - .5) * .1; k = .42; }
    else if (layer === 'moss') { const reach = Math.max(v.lay.mossReach, .2), ang = a * TAU, d = .35 + b * .6; ux = .02 + Math.cos(ang) * (.18 + .62 * reach) * d; uy = .40 + Math.sin(ang) * (.07 + .2 * reach) * d + .03; k = .4; }
    else if (layer === 'tree') { const h = Math.max(v.tree.h, .12); ux = v.tree.rx + (a < .5 ? -1 : 1) * .07; uy = v.tree.ry - h * (.25 + b * .5); k = .36; }
    else if (layer === 'vines') { const vl = vineList(v), s = vl.length ? vl[Math.floor(a * vl.length) % vl.length] : { ux: VINE_SLOTS[0][0], uy: VINE_SLOTS[0][1] }; const u = .3 + b * .5, e = vineEnd(v, s.i || 0); ux = lerp(s.ux, e.ux, u) + (s.ux < e.ux ? -1 : 1) * .08 * Math.sin(u * Math.PI); uy = lerp(s.uy, e.uy, u); k = .34; }
    else { const cl = cupList(v), s = cl.length ? cl[Math.floor(a * cl.length) % cl.length] : { ux: v.tree.cx, uy: v.tree.cy }; ux = s.ux; uy = s.uy - .02; k = .3; }
    let escaped = false;
    if (v.K.bloomStyle === 'tulip' && (layer === 'moss' || layer === 'rock')) { // colour rows: same key → same row, evenly spaced along it.
      const row = (hash(String(bloom.key)) % 4), col = Math.floor(a * 5); ux = -.62 + col * .22 + (row % 2) * .05; uy = .28 + row * .1; if (layer === 'rock') { ux = -.55 + col * .13; uy = -.02; }
    } else if (v.K.bloomStyle === 'specimen' && b > .8) { escaped = true; ux += (a - .5) * .5; uy += (b - .5) * .35; } // some specimens escaped their bed
    else if (v.K.bloomStyle === 'crop' && layer === 'moss') { const col = Math.floor(a * 6), row = Math.floor(b * 3); ux = -.5 + col * .2; uy = .3 + row * .1; }
    return { ux: clamp(ux, -.85, .85), uy: clamp(uy, -.85, .85), k, hit: k * .55, escaped };
  }
  function bloomAnchor(space, bloom, G) { const v = view(space), u = unitBloom(v, bloom || {}), w = world(G, u.ux, u.uy), k = G.r / REF_R; return { x: w.x, y: w.y, scale: u.k * k, radius: u.hit * G.r }; }
  function vineEnd(v, i) {
    if (v.K.trellis) { const ang = [2.6, .5, 1.6][i % 3]; return { ux: v.tree.cx + Math.cos(ang) * v.tree.R * .8, uy: v.tree.cy + Math.sin(ang) * v.tree.R * .5 + v.tree.R * .2 }; } // trained vine: arcs to the canopy edge
    // Climbing vine: the tip wraps the trunk partway up, hugging its side.
    const r = rng(`vineEnd:${v.id}:${i}`), side = i % 2 ? 1 : -1, h = Math.max(v.tree.h, .12);
    return { ux: v.tree.rx + side * (.05 + r() * .025), uy: v.tree.ry - h * (.45 + r() * .5) };
  }
  /** Deterministic butterfly placement per phase. Returns unit anchor + drift params. */
  function butterflyPose(v, bf, idx) {
    const r = rng(`bf:${bf.seed === undefined ? idx : bf.seed}`), a = r(), b = r();
    if (bf.phase === 'caterpillar') { const f = fernList(v), s = f.length ? f[Math.floor(a * f.length) % f.length] : null; return s ? { ux: s.ux + .02, uy: s.uy - .14 * s.growth, dir: a < .5 ? -1 : 1 } : { ux: .02 + (a - .5) * .5, uy: .36 + b * .08, dir: a < .5 ? -1 : 1 }; }
    if (bf.phase === 'chrysalis') { const R = Math.max(v.tree.R, .1); return { ux: v.tree.cx + (a - .5) * R * 1.2, uy: v.tree.cy + R * .55, dir: 1 }; }
    const R = Math.max(v.tree.R, .15); return { ux: v.tree.cx + (a - .5) * R * 1.4, uy: v.tree.cy - R * .4 - b * .25, dir: 1 };
  }

  /* ───────────── live overlays ───────────── */
  function drawFern(ctx, f, G, t, sp, glowOn, half) {
    const K = f.K || KIND.sales, w = world(G, f.ux, f.uy), k = G.r / REF_R * (.8 + .4 * f.growth) * K.fernSpread, ph = t * sp.speed + sp.phase + f.i * 1.7, fronds = K.fernRanks ? 4 : 3 + (f.i % 3), cyc = frac(ph / sp.unroll), unroll = cyc < .6 ? cyc / .6 : cyc < .75 ? 1 : 1 - (cyc - .75) / .25, idx = Math.floor(ph / sp.unroll) % fronds, edible = K.bloomStyle === 'crop';
    ctx.save(); ctx.translate(w.x, w.y); ctx.scale(k, k); ctx.rotate(Math.sin(ph / 3 * TAU) * (K.fernRanks ? 2 : 5) * Math.PI / 180 + (K.fernOver ? (f.i % 2 ? .4 : -.4) : 0)); ctx.lineCap = 'round';
    if (edible) { ctx.fillStyle = rgba('#e0c050', .25); ctx.beginPath(); ctx.ellipse(0, 3, 16, 5, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#0a090daa'; ctx.beginPath(); ctx.ellipse(0, 2, 14, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a4a34'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 3.5, 0, 0, TAU); ctx.fill();
    for (let i = 0; i < fronds; i++) { const a = (i - (fronds - 1) / 2) * .55, mine = (i === idx ? lerp(.35, 1, unroll) : .55 + (i % 2) * .3) * f.growth, L = 34 * mine;
      ctx.save(); ctx.rotate(a); ctx.strokeStyle = i === idx && unroll > .9 ? C.fernGlow : C.fern; ctx.lineWidth = 2.2;
      ctx.beginPath(); for (let s = 0; s <= 10; s++) { const su = s / 10, px = Math.sin(su * Math.PI * (1.3 - mine)) * 7 * su, py = -su * L; s ? ctx.lineTo(px, py) : ctx.moveTo(px, 2); } ctx.stroke();
      const leaflets = half ? 4 : 7; for (let s = 1; s <= leaflets; s++) { const su = s / leaflets, px = Math.sin(su * Math.PI * (1.3 - mine)) * 7 * su, py = -su * L, len = 6 * (1 - su * .6) * mine; ctx.strokeStyle = rgba(C.fernGlow, .55); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - len, py - len * .4); ctx.moveTo(px, py); ctx.lineTo(px + len, py - len * .4); ctx.stroke(); }
      if (mine < .5 * f.growth + .01) { ctx.fillStyle = edible ? '#c9d86a' : C.fernGlow; ctx.beginPath(); ctx.arc(Math.sin(Math.PI * (1.3 - mine)) * 7, -L, edible ? 3.2 : 2.4, 0, TAU); ctx.fill(); if (edible) { ctx.strokeStyle = '#5a7a2e'; ctx.lineWidth = .8; ctx.beginPath(); ctx.arc(Math.sin(Math.PI * (1.3 - mine)) * 7, -L, 1.6, 0, Math.PI * 1.5); ctx.stroke(); } }
      ctx.restore(); }
    if (glowOn && unroll > .85 && unroll < 1) halo(ctx, 0, -22, 18, C.fernGlow, (1 - unroll) * 2 * .35);
    ctx.restore();
  }
  function drawVine(ctx, vn, v, G, t, sp, glowOn) {
    const a = world(G, vn.ux, vn.uy), e = vineEnd(v, vn.i), bw = world(G, e.ux, e.uy);
    const climb = !v.K.trellis;
    // Climber vines: while growing (growth<1) the tip climbs the trunk partway up; once
    // full-grown (growth>=1) it arcs from that trunk position out toward the canopy edge,
    // trellis-style. Sales trellis vines keep their trained arc unchanged. The blend is
    // continuous in growth so the handoff never jitter; geometry is seeded-deterministic.
    let bx, by, cx, cy;
    if (climb) {
      const g = clamp(vn.growth, 0, 1), full = g >= 1;
      // Trunk-climb tip: ascends the trunk side proportionally to growth (0→1 reaches the
      // seeded wrap height .45–.95 of tree.h). This is the "growing" look and the arc start.
      const trunkTip = { x: bw.x, y: lerp(a.y, bw.y, g) };
      if (!full) { // growing: hug the trunk, control point pulls the curve against the trunk.
        bx = trunkTip.x; by = trunkTip.y;
        cx = (a.x + bx) / 2 + (bx - a.x) * .18; cy = Math.max(a.y, by) + G.r * .05;
      } else { // full-grown: arc from trunk-climb position out toward the canopy edge.
        const R = Math.max(v.tree.R, .1), ang = [2.6, .5, 1.6][vn.i % 3];
        const canopy = world(G, v.tree.cx + Math.cos(ang) * R * .8, v.tree.cy + Math.sin(ang) * R * .5 + R * .2);
        bx = canopy.x; by = canopy.y;
        // Control point lifts from the trunk tip up-and-out toward the canopy, giving the arc.
        cx = lerp(trunkTip.x, bx, .35); cy = Math.min(trunkTip.y, by) - G.r * (v.kind === 'dev' ? .22 : .14) * .6;
      }
    } else { // sales trellis: unchanged trained arc.
      bx = lerp(a.x, bw.x, vn.growth); by = lerp(a.y, bw.y, vn.growth);
      cx = (a.x + bx) / 2 + G.r * (v.kind === 'dev' ? .22 : .14) * (bx < a.x ? 1 : -1);
      cy = Math.min(a.y, by) - G.r * (v.kind === 'dev' ? .22 : .14) * .6;
    }
    const bez = u => ({ x: (1 - u) ** 2 * a.x + 2 * (1 - u) * u * cx + u * u * bx, y: (1 - u) ** 2 * a.y + 2 * (1 - u) * u * cy + u * u * by });
    const k = G.r / REF_R, pairs = 4 + vn.i * 2, ph = t * sp.speed + sp.phase + vn.i * 2.3, u = frac(ph / sp.vinePeriod), q = bez(u);
    ctx.save(); ctx.lineCap = 'round';
    if (v.K.trellis) { // trained vine: a visible lath trellis between root and canopy.
      const full = world(G, e.ux, e.uy); ctx.strokeStyle = rgba('#b09a7a', .7); ctx.lineWidth = 1.2 * k; const ex = full.x - a.x, ey = full.y - a.y; for (let i = 0; i <= 4; i++) { const u = i / 4; ctx.beginPath(); ctx.moveTo(a.x + ex * u - 7 * k, a.y + ey * u); ctx.lineTo(a.x + ex * u + 7 * k, a.y + ey * u); ctx.stroke(); } for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(a.x + s * 7 * k, a.y); ctx.lineTo(full.x + s * 7 * k, full.y); ctx.stroke(); } }
    if (v.K.bloomStyle === 'crop') { // bean/squash: a fat squash leaf at the root.
      ctx.fillStyle = '#6a9a3a'; ctx.beginPath(); ctx.ellipse(a.x - 6 * k, a.y + 2 * k, 9 * k, 5 * k, -.3, 0, TAU); ctx.fill(); ctx.fillStyle = '#e8a83a'; ctx.beginPath(); ctx.ellipse(a.x + 7 * k, a.y + 3 * k, 5 * k, 3.6 * k, 0, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = C.vine; ctx.lineWidth = (v.K.trellis ? 1.4 : 1.8) * k; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy, bx, by); ctx.stroke();
    for (let i = 0; i < pairs; i++) { const p = bez((i + .5) / pairs), p0 = bez(i / pairs), ang = Math.atan2(p.y - p0.y, p.x - p0.x), pop = (Math.floor(u * pairs) === i && frac(u * pairs) < .3) ? 1 + (1 - frac(u * pairs) / .3) * .4 : 1;
      ctx.fillStyle = pop > 1 ? C.vineGlow : C.vine; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang); ctx.beginPath(); ctx.ellipse(-4 * k, 0, 4 * k * pop, 1.9 * k * pop, -.6, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(4 * k, 0, 4 * k * pop, 1.9 * k * pop, .6, 0, TAU); ctx.fill();
      if (v.K.bloomStyle === 'crop' && i % 2) { ctx.fillStyle = '#8ab84a'; ctx.beginPath(); ctx.ellipse(0, 5 * k, 1.4 * k, 4.5 * k, .2, 0, TAU); ctx.fill(); }
      ctx.restore(); }
    if (glowOn) { ctx.globalCompositeOperation = 'lighter'; halo(ctx, q.x, q.y, 8 * k, C.vineGlow, .6); } else { ctx.fillStyle = C.vineGlow; ctx.beginPath(); ctx.arc(q.x, q.y, 1.6 * k, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  function drawBromeliad(ctx, cup, v, G, t, sp, glowOn) {
    const style = v.K.bromStyle, w = world(G, cup.ux, cup.uy), k = G.r / REF_R * .9, tint = LINEAGE_TINTS[v.li], ph = t * sp.speed + sp.phase + cup.i * 1.3, leaves = style === 'wild' ? 11 : 8;
    ctx.save(); ctx.translate(w.x, w.y); ctx.scale(k, k); ctx.lineCap = 'round';
    if (style === 'pot') { ctx.fillStyle = '#0a090daa'; ctx.beginPath(); ctx.ellipse(0, 12, 10, 3, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#b86a3a'; ctx.beginPath(); ctx.moveTo(-8, 2); ctx.lineTo(-6, 12); ctx.lineTo(6, 12); ctx.lineTo(8, 2); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#d08a4a'; ctx.fillRect(-9, 0, 18, 3); }
    if (style === 'pineapple') { // the fruit: a studded golden ovoid under the leaf crown.
      ctx.fillStyle = '#d9a23a'; ctx.beginPath(); ctx.ellipse(0, 9, 6, 8.5, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = rgba('#7a5a1a', .7); ctx.lineWidth = .7; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(-6, 9 + i * 3); ctx.lineTo(6, 3 + i * 3); ctx.moveTo(-6, 3 + i * 3); ctx.lineTo(6, 9 + i * 3); ctx.stroke(); } ctx.fillStyle = rgba('#ffe9a8', .5); ctx.beginPath(); ctx.ellipse(-2, 5, 1.5, 3, 0, 0, TAU); ctx.fill(); }
    for (let i = 0; i < leaves; i++) { const spread = style === 'pineapple' ? .45 : 1, a = (i / leaves * TAU + Math.PI / 2 + cup.i) * spread + (style === 'pineapple' ? Math.PI * (1 - spread) : 0), len = (style === 'pineapple' ? 11 : 13) + (i % 2) * 4 + (style === 'wild' ? (i % 3) * 5 : 0), sway = Math.sin(ph / 4 * TAU + i) * (style === 'wild' ? .08 : .04); ctx.save(); ctx.rotate(a + sway); ctx.fillStyle = i % 2 ? C.brom : C.bromLeaf; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(3.5, -len * .5, 0, -len); ctx.quadraticCurveTo(-3.5, -len * .5, 0, 0); ctx.fill(); ctx.strokeStyle = rgba(tint, .55); ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(1.5, -len * .5); ctx.stroke(); ctx.restore(); }
    if (style === 'pot') { ctx.fillStyle = tint; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + ph * .1; ctx.beginPath(); ctx.ellipse(Math.cos(a) * 5, -3 + Math.sin(a) * 3, 3.2, 2, a, 0, TAU); ctx.fill(); } }
    ctx.fillStyle = rgba(tint, .8); ctx.beginPath(); ctx.ellipse(0, 0, 5.2, 3.4, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#10151a'; ctx.beginPath(); ctx.ellipse(0, .4, 4.2, 2.6, 0, 0, TAU); ctx.fill();
    // Water cup: level = fill; shimmer runs across the surface.
    const lvl = cup.fill, shimmer = frac(ph / sp.shimmer); ctx.save(); ctx.beginPath(); ctx.ellipse(0, .4, 4.2, 2.6, 0, 0, TAU); ctx.clip(); ctx.fillStyle = rgba(C.water, .85); ctx.fillRect(-5, 3 - lvl * 5.4, 10, 6); ctx.fillStyle = rgba(C.waterHi, .9); ctx.fillRect(-4.5 + shimmer * 7, 3 - lvl * 5.4, 1.6, .9); ctx.restore();
    ctx.strokeStyle = rgba(C.waterHi, .5 + lvl * .3); ctx.lineWidth = .6; ctx.beginPath(); ctx.ellipse(0, 3 - lvl * 5.4 + (1 - lvl) * .2, 4.2 * lerp(.6, 1, lvl), 1.2 * lerp(.6, 1, lvl), 0, 0, TAU); ctx.stroke();
    if (glowOn) { ctx.globalCompositeOperation = 'lighter'; halo(ctx, 0, 0, 10, C.water, .18 + lvl * .22 + Math.sin(ph) * .05); }
    ctx.restore();
  }
  function drawLichenPulse(ctx, v, G, t, sp) { const w = world(G, -.30, .14), r = rng(`lichen:${v.li}`), n = Math.round(2 + v.lay.lichenCrust * 10), hot = Math.floor((t * sp.speed + sp.phase) / sp.lichenPeriod) % n, glow = .4 + Math.sin(frac((t * sp.speed + sp.phase) / sp.lichenPeriod) * Math.PI) * .5, k = G.r / U; ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < n; i++) { const a = r() * TAU, d = r() * .85; r(); r(); for (let q = 0; q < 14; q++) r(); if (i !== hot) continue; halo(ctx, w.x + Math.cos(a) * d * U * .28 * k, w.y + Math.sin(a) * d * U * .18 * k, 7 * k, i % 2 ? C.lichenB : C.lichenA, glow * .5); } ctx.restore(); }

  /** Metamorphosis sprite: caterpillar → chrysalis → butterfly. Pure; animation from t. */
  function drawButterfly(ctx, o) {
    const phase = o.phase || 'butterfly', pT = clamp(+o.phaseT || 0, 0, 1), t = o.t || 0, li = lineageIndex(o.lineage), tint = LINEAGE_TINTS[li], j = rng(`bf:${o.seed === undefined ? 1 : o.seed}`), ph0 = j() * TAU, spd = .85 + j() * .3, k = o.scale === undefined ? 1 : o.scale, ph = t * spd + ph0;
    if (phase === 'gone') return;
    ctx.save(); ctx.translate(o.x || 0, o.y || 0); ctx.scale(k, k); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (phase === 'caterpillar') { // segmented, inching along a leaf; grows a little with phaseT.
      const dir = o.dir || 1, inch = frac(ph / 1.6), hump = Math.sin(inch * Math.PI), segs = 5 + Math.round(pT * 2), len = 2.6 * (1 + pT * .3);
      ctx.scale(dir, 1); ctx.translate(frac(ph / 1.6 / 4) * 10 - 5, 0);
      ctx.fillStyle = rgba(C.fern, .8); ctx.beginPath(); ctx.ellipse(0, 1, 11, 3, 0, 0, TAU); ctx.fill(); line(ctx, -10, 1, 10, 1, rgba(C.fernGlow, .5), .6);
      for (let i = 0; i < segs; i++) { const u = i / (segs - 1), x = (u - .5) * len * (segs - 1) * (1 - hump * .25), y = -2 - Math.sin(u * Math.PI) * hump * 4; ctx.fillStyle = i % 2 ? '#8fc46a' : '#6fa84f'; ctx.beginPath(); ctx.arc(x, y, 1.9, 0, TAU); ctx.fill(); if (i % 2) { ctx.fillStyle = rgba(tint, .8); ctx.fillRect(x - .5, y - 2.6, 1, 1); } }
      ctx.fillStyle = '#5a8a3f'; ctx.beginPath(); ctx.arc(len * (segs - 1) / 2 * (1 - hump * .25) + 1.2, -2.2, 2.2, 0, TAU); ctx.fill(); ctx.fillStyle = '#1d1a26'; ctx.fillRect(len * (segs - 1) / 2 * (1 - hump * .25) + 2, -3, .8, .8);
    } else if (phase === 'chrysalis') { // hangs from (x,y); sways; inner glow brightens with phaseT.
      const sway = Math.sin(ph / 2.4 * TAU) * .08; ctx.rotate(sway);
      line(ctx, 0, 0, 0, 4, '#8a8578', .9);
      const g = ctx.createLinearGradient(0, 4, 0, 18); g.addColorStop(0, '#6a6a4a'); g.addColorStop(.5, '#8a8a5a'); g.addColorStop(1, '#5a5a3a'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 4); ctx.bezierCurveTo(4.2, 7, 4, 15, 0, 18); ctx.bezierCurveTo(-4, 15, -4.2, 7, 0, 4); ctx.fill();
      ctx.strokeStyle = rgba('#d9a23a', .6); ctx.lineWidth = .6; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-3, 8 + i * 3); ctx.quadraticCurveTo(0, 9.5 + i * 3, 3, 8 + i * 3); ctx.stroke(); }
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; halo(ctx, 0, 11, 7, tint, pT * .7); ctx.fillStyle = rgba(tint, pT * .55); ctx.beginPath(); ctx.ellipse(0, 11, 2 * pT, 4 * pT, 0, 0, TAU); ctx.fill(); ctx.restore();
    } else { // butterfly: figure-8 drift, two-frame flap, lineage-tinted wings.
      const dx = Math.sin(ph / 3.2 * TAU) * 9, dy = Math.sin(ph / 1.6 * TAU) * 4.5, flap = Math.sin(ph * 9) > 0 ? 1 : .35, facing = Math.cos(ph / 3.2 * TAU) < 0 ? -1 : 1;
      ctx.translate(dx, dy); ctx.scale(facing, 1); ctx.rotate(Math.sin(ph / 3.2 * TAU) * .25);
      const wing = (sx, up) => { ctx.save(); ctx.scale(sx * flap, 1); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 7); g.addColorStop(0, rgba('#fff', .9)); g.addColorStop(.5, tint); g.addColorStop(1, rgba(tint, .7)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(5, -6.5, 8.5, -3, 6.5, 0); ctx.bezierCurveTo(7, 3.5, 3, 5, 0, 1); ctx.fill(); ctx.strokeStyle = rgba('#1d1a26', .5); ctx.lineWidth = .5; ctx.stroke(); ctx.fillStyle = rgba('#1d1a26', .45); ctx.beginPath(); ctx.arc(4.6, -1.6, 1, 0, TAU); ctx.fill(); ctx.restore(); };
      wing(-1); wing(1);
      ctx.fillStyle = '#2a2433'; ctx.beginPath(); ctx.ellipse(0, .5, 1, 3.4, 0, 0, TAU); ctx.fill(); line(ctx, 0, -2.5, -1.6, -5, '#2a2433', .5); line(ctx, 0, -2.5, 1.6, -5, '#2a2433', .5);
      if (pT < .15) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; halo(ctx, 0, 0, 10, tint, (1 - pT / .15) * .5); ctx.restore(); }
    }
    ctx.restore();
  }

  /** Kind-specific dressing around a bloom: tulip cup (sales), specimen tag (dev), crop stake (ops). */
  function drawBloomDecor(ctx, v, bl, u, w, kf, stage) {
    const col = BLOOM_COLORS[String(bl.key).toUpperCase()] || C.brand, s = u.k * kf; ctx.save(); ctx.translate(w.x, w.y); ctx.scale(s, s);
    if (v.K.bloomStyle === 'tulip') { // a tulip/hyacinth cup in the bloom's colour behind the stem base — reads as a colour row from afar.
      ctx.fillStyle = rgba(col, stage >= 2 ? .9 : .45); for (const dx of [-14, 14]) { ctx.beginPath(); ctx.moveTo(dx - 5, -8); ctx.quadraticCurveTo(dx, -26, dx + 5, -8); ctx.lineTo(dx + 4, 0); ctx.lineTo(dx - 4, 0); ctx.closePath(); ctx.fill(); line(ctx, dx, 0, dx, 10, '#4a7a3a', 1.6); }
    } else if (v.K.bloomStyle === 'specimen') { // brass specimen tag on a stake; escaped ones get a red dot.
      line(ctx, 18, 8, 18, -10, '#8a8578', 1.2); ctx.fillStyle = '#d8d4c8'; ctx.fillRect(12, -18, 16, 9); ctx.strokeStyle = '#5a5a4a'; ctx.lineWidth = .6; ctx.strokeRect(12, -18, 16, 9); ctx.fillStyle = col; ctx.fillRect(14, -15, 7, 1.2); ctx.fillRect(14, -12, 10, 1.2); if (u.escaped) { ctx.fillStyle = '#e06a3a'; ctx.beginPath(); ctx.arc(26, -16, 1.6, 0, TAU); ctx.fill(); }
    } else if (v.K.bloomStyle === 'crop') { // crop row stake + a produce crate glyph when mature.
      line(ctx, -16, 6, -16, -14, '#8a6a3a', 1.4); ctx.fillStyle = rgba(col, .8); ctx.fillRect(-19, -16, 6, 4); if (stage >= 3) { ctx.fillStyle = '#a07a3a'; ctx.fillRect(10, -2, 12, 7); ctx.strokeStyle = '#5a4020'; ctx.lineWidth = .6; ctx.strokeRect(10, -2, 12, 7); ctx.fillStyle = col; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(13 + i * 3, -3, 1.6, 0, TAU); ctx.fill(); } }
    }
    ctx.restore();
  }
  function standAnchor(space, G) { const w = world(G, STAND_U.ux, STAND_U.uy); return { x: w.x, y: w.y, scale: G.r / REF_R }; }
  /** Answerflower stand at the Flower Garden's gate (sales only; sits ON the rim). */
  function drawStand(ctx, o) {
    const v = view(o.space); if (!v.stand.unlocked) return;
    const G = { x: o.x || 0, y: o.y || 0, r: o.r || REF_R }, t = o.t || 0, dusk = clamp(+o.dusk || 0, 0, 1), lod = o.lod || 'full', w = world(G, STAND_U.ux, STAND_U.uy), k = G.r / REF_R, tint = LINEAGE_TINTS[v.li], sp = spaceParams(`stand:${v.id}`), ph = t * sp.speed + sp.phase, bq = v.stand.bouquets, n = bq.length, tier = n === 0 ? 0 : n <= 4 ? 1 : n <= 8 ? 2 : 3;
    ctx.save(); ctx.translate(w.x, w.y); ctx.scale(k, k); ctx.lineCap = 'round';
    if (lod === 'background') { // cheap silhouette: counter slab + awning band only — no posts/buckets/sign/shimmer.
      ctx.fillStyle = '#0a090d'; ctx.beginPath(); ctx.ellipse(0, 14, 34, 6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3a2e1e'; ctx.fillRect(-28, -2, 56, 9);   // counter slab
      ctx.fillStyle = tint; ctx.fillRect(-28, -30, 56, 6);       // awning band (lineage tint)
      ctx.fillStyle = '#2a221a'; ctx.fillRect(-28, -24, 56, 2);  // awning shadow line
      ctx.restore();
      return;
    }
    ctx.fillStyle = '#0a090dbb'; ctx.beginPath(); ctx.ellipse(0, 14, 34, 6, 0, 0, TAU); ctx.fill();
    // posts, counter
    line(ctx, -24, 12, -24, -30, '#6a5238', 2.4); line(ctx, 24, 12, 24, -30, '#6a5238', 2.4);
    ctx.fillStyle = '#8a6a48'; ctx.fillRect(-28, -2, 56, 6); ctx.fillStyle = '#6a5238'; ctx.fillRect(-26, 4, 52, 9); ctx.strokeStyle = '#4a3828'; ctx.lineWidth = .6; for (let i = -22; i < 24; i += 8) line(ctx, i, 4, i, 13, '#4a3828', .6);
    // striped awning (lineage tint), scallops sway
    ctx.save(); ctx.translate(0, -30); for (let i = -4; i < 4; i++) { ctx.fillStyle = i % 2 ? tint : '#f0e6d7'; ctx.fillRect(i * 7, -6, 7, 6); const sway = Math.sin(ph / 2.6 * TAU + i * .8) * .8; ctx.beginPath(); ctx.moveTo(i * 7, 0); ctx.quadraticCurveTo(i * 7 + 3.5, 5 + sway, i * 7 + 7, 0); ctx.closePath(); ctx.fill(); } ctx.fillStyle = '#5a4a3a'; ctx.fillRect(-29, -7, 58, 1.5); ctx.restore();
    if (dusk > .15 && lod === 'full') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = -3; i <= 3; i++) { const bx = i * 8, by = -24 + Math.abs(i) * .6, tw = .7 + Math.sin(ph * 3 + i) * .3; ctx.fillStyle = rgba('#ffe9a8', .9); ctx.beginPath(); ctx.arc(bx, by, 1.2, 0, TAU); ctx.fill(); halo(ctx, bx, by, 6, '#d9a23a', .35 * tw * dusk); } ctx.restore(); }
    // buckets (3) with bouquets distributed across them
    const buckets = 3, per = Math.ceil(Math.max(n, 1) / buckets); for (let b = 0; b < buckets; b++) { const bx = (b - 1) * 15, fillN = clamp(n - b * per, 0, per);
      ctx.fillStyle = '#9aa0a8'; ctx.beginPath(); ctx.moveTo(bx - 6, -4); ctx.lineTo(bx - 5, 8); ctx.lineTo(bx + 5, 8); ctx.lineTo(bx + 6, -4); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#5a6068'; ctx.lineWidth = .6; ctx.stroke(); line(ctx, bx - 6, -2, bx + 6, -2, '#c8ccd2', .8);
      for (let i = 0; i < fillN; i++) { const q = bq[b * per + i] || {}, col = BLOOM_COLORS[String(q.key || '').toUpperCase()] || tint, jx = bx + (i - (fillN - 1) / 2) * 3.2, r = rng(`bq:${q.seed === undefined ? i : q.seed}`), lean = (r() - .5) * .3, crinkle = frac(ph / (6 + r() * 4)) < .08 ? 1 : 0;
        ctx.save(); ctx.translate(jx, -4); ctx.rotate(lean); line(ctx, 0, 0, 0, -10, '#4a7a3a', 1); ctx.fillStyle = crinkle ? '#fff8ec' : '#e8dcc8'; ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(0, -12); ctx.lineTo(3, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = col; for (let f = 0; f < 3; f++) { ctx.beginPath(); ctx.arc((f - 1) * 2.4, -13 - (f % 2) * 2, 2, 0, TAU); ctx.fill(); } if (crinkle && lod === 'full') { ctx.globalCompositeOperation = 'lighter'; halo(ctx, 0, -8, 6, '#ffe9a8', .4); } ctx.restore(); } }
    // chalkboard sign + coin jar
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(-27, -22, 14, 10); ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 1; ctx.strokeRect(-27, -22, 14, 10); ctx.fillStyle = '#e8e4d8'; ctx.fillRect(-24, -19, 8, 1); ctx.fillRect(-24, -16, 5, 1); ctx.fillStyle = tint; ctx.fillRect(-24, -16, 2, 1);
    if (v.stand.sold > 0) { ctx.fillStyle = rgba('#c9d8e8', .5); ctx.fillRect(18, -9, 7, 8); ctx.fillStyle = '#d9a23a'; ctx.fillRect(19, -4, 5, 2); const glint = frac(ph / 4); if (glint < .12 && lod === 'full') { ctx.save(); ctx.globalCompositeOperation = 'lighter'; halo(ctx, 21.5, -5, 6, '#ffe9a8', (1 - glint / .12) * .7); ctx.restore(); } }
    if (tier === 0) { ctx.fillStyle = rgba('#e8e4d8', .3); ctx.font = '5px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.fillText('— open —', 0, -8); }
    ctx.restore();
  }
  function drawAurora(ctx, v, G, t, sp, dusk, lod) {
    const tint = LINEAGE_TINTS[v.li], cols = [tint, C.brand, C.violet, C.mossGlow], ph = t * sp.speed * .6 + sp.phase, k = G.r / U;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    stamp(ctx, getCache('auroraGlow', 0, v.li, v.kind), G.x, G.y, k); ctx.globalAlpha = .35 + dusk * .3;
    const bands = lod === 'corner' ? 2 : 4; for (let b = 0; b < bands; b++) { const col = cols[b % cols.length], y0 = G.y - G.r * (.75 - b * .22), g = ctx.createLinearGradient(0, y0 - G.r * .12, 0, y0 + G.r * .12); g.addColorStop(0, rgba(col, 0)); g.addColorStop(.5, rgba(col, .22)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.beginPath();
      for (let i = 0; i <= 24; i++) { const u = i / 24, x = G.x - G.r + u * G.r * 2, y = y0 + Math.sin(u * 5 + ph + b) * G.r * .05 + Math.sin(u * 11 - ph * 1.3) * G.r * .025; i ? ctx.lineTo(x, y - G.r * .12) : ctx.moveTo(x, y - G.r * .12); }
      for (let i = 24; i >= 0; i--) { const u = i / 24, x = G.x - G.r + u * G.r * 2, y = y0 + Math.sin(u * 5 + ph + b) * G.r * .05 + Math.sin(u * 11 - ph * 1.3) * G.r * .025; ctx.lineTo(x, y + G.r * .12); } ctx.closePath(); ctx.fill(); }
    if (lod !== 'corner') { const r = rng(`aurora:${v.id}`); for (let i = 0; i < 18; i++) { const a = r() * TAU, d = r(), spd = .3 + r() * .5, tw = r() * TAU; const x = G.x + Math.cos(a + ph * spd * .3) * d * G.r * .9, y = G.y + Math.sin(a + ph * spd * .3) * d * G.r * .9, al = (Math.sin(ph * 2 + tw) * .5 + .5) * .7; ctx.fillStyle = rgba(cols[i % 4], al); ctx.fillRect(x - .8, y - .8, 1.6, 1.6); } }
    ctx.restore();
  }

  /* ───────────── public draws ───────────── */
  function drawSpace(ctx, o) {
    const v = view(o.space), G = { x: o.x || 0, y: o.y || 0, r: o.r || REF_R }, t = o.t || 0, dusk = clamp(+o.dusk || 0, 0, 1), lod = o.lod || 'full', sp = spaceParams(o.seed === undefined ? v.id : o.seed), k = G.r / U, kf = G.r / REF_R;
    const live = lod !== 'background', glowOn = lod === 'full', half = lod === 'corner', L = v.lay, glowMul = 1 + dusk * .3;
    ctx.save(); ctx.beginPath(); ctx.arc(G.x, G.y, G.r, 0, TAU); ctx.clip();
    stamp(ctx, getCache('soil', 0, 0, v.kind), G.x, G.y, k);
    if (L.mossReach > 0) { const o2 = getCache('moss', bucket(L.mossReach), 0, v.kind), w = world(G, .02, .40), rx = U * (.18 + .62 * L.mossReach), ry = U * (.07 + .2 * L.mossReach), br = 1 + (live ? Math.sin((t * sp.speed + sp.phase) / sp.breathe * TAU) * .03 : 0); ctx.save(); ctx.translate(w.x, w.y); ctx.scale(k * rx / o2.rx * br, k * ry / o2.ry * br); ctx.drawImage(o2.canvas, 0, 0, o2.canvas.width, o2.canvas.height, -o2.ox, -o2.oy, o2.w, o2.h); ctx.restore(); if (glowOn) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; halo(ctx, w.x, w.y, rx * k * .8, C.mossGlow, .08 * glowMul); ctx.restore(); } }
    if (v.hasRock) { const w = world(G, -.30, .14); stamp(ctx, getCache('rock', bucket(L.lichenCrust), v.li, v.kind), w.x, w.y, k); if (live && L.lichenCrust > 0) drawLichenPulse(ctx, v, G, t, sp); }
    if (live && L.fernCount > 0) for (const f of fernList(v)) { f.K = v.K; if (v.K.fernOver) { ctx.restore(); ctx.save(); ctx.beginPath(); ctx.arc(G.x, G.y, G.r * 1.12, 0, TAU); ctx.clip(); } drawFern(ctx, f, G, t, sp, glowOn, half); if (v.K.fernOver) { ctx.restore(); ctx.save(); ctx.beginPath(); ctx.arc(G.x, G.y, G.r, 0, TAU); ctx.clip(); } }
    if (L.treeHeight > 0) { const w = world(G, v.tree.rx, v.tree.ry), o2 = getCache('trunk', bucket(L.treeHeight), v.li, v.kind); stamp(ctx, o2, w.x, w.y, k, (U * v.tree.h) / o2.hgt); }
    ctx.restore();
    // Canopy (+ breathe + falling leaf) is allowed to overhang the rim slightly.
    if (L.canopyRadius > 0 && v.tree.h > 0) { const w = world(G, v.tree.cx, v.tree.cy), o2 = getCache('canopy', bucket(L.canopyRadius), v.li, v.kind), br = 1 + (live ? Math.sin((t * sp.speed + sp.phase) / sp.breathe * TAU) * .04 : 0); ctx.save(); ctx.beginPath(); ctx.arc(G.x, G.y, G.r * 1.12, 0, TAU); ctx.clip(); stamp(ctx, o2, w.x, w.y, k * (U * v.tree.R) / o2.R * br);
      if (glowOn) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; halo(ctx, w.x, w.y - v.tree.R * G.r * .2, v.tree.R * G.r * 1.3, C.canopyGlow, .1 * glowMul); ctx.restore(); }
      if (live) { const lt = frac((t * sp.speed + sp.phase) / sp.leafPeriod); if (lt > .85) { const fall = (lt - .85) / .15; ctx.fillStyle = rgba(C.canopyGlow, (1 - fall) * .85); ctx.save(); ctx.translate(w.x + Math.sin(fall * 7) * 12 * kf, w.y + v.tree.R * G.r * .4 + fall * v.tree.h * G.r * .9); ctx.rotate(fall * 5); ctx.beginPath(); ctx.ellipse(0, 0, 3.5 * kf, 1.6 * kf, 0, 0, TAU); ctx.fill(); ctx.restore(); } }
      ctx.restore(); }
    ctx.save(); ctx.beginPath(); ctx.arc(G.x, G.y, G.r, 0, TAU); ctx.clip();
    if (live && L.vineStrands > 0 && v.tree.h > 0) for (const vn of vineList(v)) drawVine(ctx, vn, v, G, t, sp, glowOn);
    if (live && L.bromeliadCups > 0 && v.tree.R > 0) for (const cup of cupList(v)) drawBromeliad(ctx, cup, v, G, t, sp, glowOn);
    if (live && global.Flora) for (let bi = 0; bi < v.blooms.length; bi++) { const bl = v.blooms[bi]; if (!bl || !bl.key) continue; const u = unitBloom(v, bl), w = world(G, u.ux, u.uy), growth = clamp(+bl.growth || 0, 0, 1); let stage = bl.harvestT > 0 && bl.harvestT < 1.5 ? 4 : bl.mature ? 3 : BLOOM_STAGE(growth); try { if (!isLive(v.id, bi) && global.Flora.stampPlant) global.Flora.stampPlant(ctx, bl.key, stage, bl.seed === undefined ? bl.key : bl.seed, v.li, w.x, w.y, u.k * kf); else global.Flora.drawPlant(ctx, { type: bl.key, stage, seed: bl.seed === undefined ? bl.key : bl.seed, lineage: v.li, x: w.x, y: w.y, t, scale: u.k * kf, glow: glowOn ? glowMul : 0, evo: !!bl.evo, harvestT: bl.harvestT || 0, routeAngle: bl.routeAngle }); } catch (e) { /* unknown bloom key: skip, never throw mid-frame */ }
      drawBloomDecor(ctx, v, bl, u, w, kf, stage); }
    if (live && v.stage >= 9) drawAurora(ctx, v, G, t, sp, dusk, lod);
    ctx.restore();
    if (live) { ctx.save(); ctx.beginPath(); ctx.arc(G.x, G.y, G.r * 1.12, 0, TAU); ctx.clip(); v.butterflies.forEach((bf, i) => { if (!bf || bf.phase === 'gone') return; const pose = butterflyPose(v, bf, i), w = world(G, pose.ux, pose.uy); drawButterfly(ctx, { phase: bf.phase, phaseT: bf.phaseT, x: w.x, y: w.y, t, seed: bf.seed === undefined ? i : bf.seed, lineage: v.li, scale: kf * (half ? .9 : 1) * v.K.wingShow, dir: pose.dir }); }); ctx.restore(); }
    if ((live || lod === 'background') && v.stand.unlocked) drawStand(ctx, { space: o.space, x: G.x, y: G.y, r: G.r, t, dusk, lod });
  }

  function drawRim(ctx, o) {
    const G = { x: o.x || 0, y: o.y || 0, r: o.r || REF_R }, t = o.t || 0, li = lineageIndex(o.lineage), stage = clamp(o.stage | 0, 0, 9), tintA = clamp((stage - 4) / 5, 0, 1) * .5, pulse = o.focused ? Math.sin(t * TAU / 1.6) * .5 + .5 : 0, kf = G.r / REF_R;
    ctx.save(); ctx.lineCap = 'butt';
    if (o.focused) { ctx.strokeStyle = rgba(C.brand, .18 + pulse * .22); ctx.lineWidth = 6 * kf; ctx.beginPath(); ctx.arc(G.x, G.y, G.r + 3 * kf, 0, TAU); ctx.stroke(); }
    ctx.setLineDash([7 * kf, 6 * kf]); ctx.lineDashOffset = -t * 4 * kf; ctx.strokeStyle = rgba(C.brand, .55 + pulse * .25); ctx.lineWidth = 1.4 * kf; ctx.beginPath(); ctx.arc(G.x, G.y, G.r, 0, TAU); ctx.stroke();
    if (tintA > 0) { ctx.strokeStyle = rgba(LINEAGE_TINTS[li], tintA); ctx.lineWidth = 1.4 * kf; ctx.lineDashOffset = -t * 4 * kf + 6.5 * kf; ctx.beginPath(); ctx.arc(G.x, G.y, G.r, 0, TAU); ctx.stroke(); }
    ctx.setLineDash([]);
    const label = o.label === undefined ? (o.space && (o.space.name || KIND_NAMES[o.space.kind]) ? `🗂️ ${o.space.name || KIND_NAMES[o.space.kind]}` : `🗂️ SPACE ${(o.id | 0) + 1}`) : o.label; if (label) { ctx.font = `${Math.max(9, 11 * kf)}px ui-monospace,SFMono-Regular,Consolas,monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = rgba(C.brand, .85); ctx.fillText(label, G.x, G.y - G.r - 10 * kf); }
    ctx.restore();
  }

  function drawSynergyAura(ctx, o) {
    const G = { x: o.x || 0, y: o.y || 0, r: o.r || REF_R }, t = o.t || 0, syn = Array.isArray(o.synergies) ? o.synergies.filter(Boolean) : []; if (!syn.length) return;
    const lod = o.lod || 'full', kf = G.r / REF_R; ctx.save(); ctx.beginPath(); ctx.arc(G.x, G.y, G.r, 0, TAU); ctx.clip(); ctx.globalCompositeOperation = 'lighter';
    if (lod === 'background') { ctx.restore(); return; } // overview at rest: no aura
    syn.forEach((s, si) => { const col = s.color || [C.violet, '#d9a23a', C.brand][si % 3], r = rng(`syn:${s.id === undefined ? s.name : s.id}`), ph = t * .5 + r() * TAU, nodes = [];
      if (lod === 'full') for (let i = 0; i < 6; i++) nodes.push({ x: G.x + Math.cos(r() * TAU + ph * .15 * (i % 2 ? 1 : -1)) * (.3 + r() * .55) * G.r, y: G.y + Math.sin(r() * TAU + ph * .12) * (.3 + r() * .55) * G.r });
      halo(ctx, G.x, G.y + G.r * .15, G.r * .95, col, .07 + Math.sin(ph) * .02);
      if (lod === 'full') { ctx.strokeStyle = rgba(col, .25); ctx.lineWidth = 1 * kf; for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) { if ((i + j + si) % 3) continue; ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); ctx.stroke(); }
      for (let i = 0; i < nodes.length; i++) { const n = nodes[i], m = nodes[(i + 1) % nodes.length]; if (global.Flora) global.Flora.drawThread(ctx, { from: n, to: m, t: t / 2.5 + i * .2, color: col, alpha: .7, bend: 20 * kf }); halo(ctx, n.x, n.y, 8 * kf, col, .35); } }
      ctx.strokeStyle = rgba(col, .35); ctx.lineWidth = 2.5 * kf; ctx.setLineDash([3 * kf, 9 * kf]); ctx.lineDashOffset = t * 12 * kf * (si % 2 ? -1 : 1); ctx.beginPath(); ctx.arc(G.x, G.y, G.r - (3 + si * 4) * kf, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (s.name) { ctx.font = `${Math.max(8, 9 * kf)}px ui-monospace,monospace`; ctx.textAlign = 'center'; ctx.fillStyle = rgba(col, .8); ctx.fillText(String(s.name).toUpperCase(), G.x, G.y + G.r - (14 + si * 12) * kf); } });
    ctx.restore();
  }

  function warm(space) {
    const v = view(space), kd = v.kind, want = [['soil', 0, 0, kd]]; if (v.lay.mossReach > 0) want.push(['moss', bucket(v.lay.mossReach), 0, kd]); if (v.hasRock) want.push(['rock', bucket(v.lay.lichenCrust), v.li, kd]); if (v.lay.treeHeight > 0) want.push(['trunk', bucket(v.lay.treeHeight), v.li, kd]); if (v.lay.canopyRadius > 0) want.push(['canopy', bucket(v.lay.canopyRadius), v.li, kd]); if (v.stage >= 9) want.push(['auroraGlow', 0, v.li, kd]);
    // Pre-bake the adjacent bucket(s) the render will roll into next, so the
    // first frame after a bucket boundary doesn't miss the cache. Bucketed
    // layers only (moss/rock/trunk/canopy); soil + auroraGlow are single-bucket.
    const bucketed = { moss: 1, rock: 1, trunk: 1, canopy: 1 };
    for (const [l, b, li, kd2] of want.slice()) if (bucketed[l]) for (const nb of (b > 0 ? [b - 1] : []).concat(b < BUCKETS - 1 ? [b + 1] : [])) want.push([l, nb, li, kd2]);
    for (const [l, b, li, kd2] of want) { const k = key(l, b, li, kd2); if (caches.has(k) || pending.has(k)) continue; pending.add(k); const run = () => { pending.delete(k); getCache(l, b, li, kd2); }; if (global.requestIdleCallback) global.requestIdleCallback(run, { timeout: 1000 }); else global.setTimeout(run, 0); }
    if (global.Flora) for (const bl of v.blooms) if (bl && bl.key) try { global.Flora.warm({ type: bl.key, stage: bl.mature ? 3 : BLOOM_STAGE(+bl.growth || 0), seed: bl.seed === undefined ? bl.key : bl.seed, lineage: v.li }); } catch (e) { /* unknown key */ }
  }
  /* ───────────── 12-plant live-draw gate (PLAN §8 "Live-draw threshold: 12 plants") ─────────────
   * gate(views) runs once per frame BEFORE drawSpace. It counts drawable blooms
   * (bl && bl.key) across every Space; at or under LIVE_DRAW_MAX all stay live.
   * Above it, the top 12 by a deterministic rule stay live — interacting first
   * (harvest flare running or bl.interact truthy), then newest (bl.openedAt),
   * then lowest id (bl.seed) — and the rest stamp from cached sprites with no
   * sway or overlays. Preallocated typed arrays only: zero per-frame allocation.
   * Without a gate() call this frame, drawSpace draws every bloom live. */
  const LIVE_DRAW_MAX = 12, GATE_CAP = 256, GATE_SPACES = 64;
  const gSpace = new Int32Array(GATE_CAP), gIdx = new Int32Array(GATE_CAP), gInt = new Uint8Array(GATE_CAP), gNew = new Float64Array(GATE_CAP), gId = new Float64Array(GATE_CAP), gPick = new Uint8Array(GATE_CAP);
  const gOff = new Int32Array(GATE_SPACES).fill(-1), gLen = new Int32Array(GATE_SPACES), gLive = new Uint8Array(GATE_CAP);
  const gStat = { drawable: 0, live: 0, cached: 0, frame: 0 };
  let gOn = false;
  function better(a, b) { if (gInt[a] !== gInt[b]) return gInt[a] > gInt[b]; if (gNew[a] !== gNew[b]) return gNew[a] > gNew[b]; return gId[a] < gId[b]; }
  function gate(views) {
    gOff.fill(-1); let n = 0, slot = 0;
    for (let s = 0; s < views.length; s++) {
      const sp = views[s]; if (!sp) continue; const id = sp.id | 0, bl = Array.isArray(sp.blooms) ? sp.blooms : null; if (id < 0 || id >= GATE_SPACES) continue;
      gOff[id] = slot; gLen[id] = bl ? bl.length : 0;
      if (bl) for (let i = 0; i < bl.length && slot < GATE_CAP; i++, slot++) { const b = bl[i]; gLive[slot] = 0; if (!b || !b.key || n >= GATE_CAP) continue;
        gSpace[n] = slot; gIdx[n] = i; gInt[n] = (b.interact || (b.harvestT > 0 && b.harvestT < 1.5)) ? 1 : 0; gNew[n] = +b.openedAt || 0; gId[n] = b.seed === undefined ? id * 1000 + i : +b.seed || 0; gPick[n] = 0; n++; }
    }
    let live = 0;
    if (n <= LIVE_DRAW_MAX) { for (let i = 0; i < n; i++) gLive[gSpace[i]] = 1; live = n; }
    else for (; live < LIVE_DRAW_MAX; live++) { let best = -1; for (let i = 0; i < n; i++) if (!gPick[i] && (best < 0 || better(i, best))) best = i; gPick[best] = 1; gLive[gSpace[best]] = 1; }
    gStat.drawable = n; gStat.live = live; gStat.cached = n - live; gStat.frame++; gOn = true; return gStat;
  }
  function isLive(spaceId, i) { if (!gOn) return true; const id = spaceId | 0; if (id < 0 || id >= GATE_SPACES || gOff[id] < 0 || i >= gLen[id]) return true; return gLive[gOff[id] + i] === 1; }
  function gateStats() { return gStat; }

  function stats() { let bytes = 0; for (const o of caches.values()) bytes += o.canvas.width * o.canvas.height * 4; return { built: caches.size, pending: pending.size, max: 3 * (1 + 4 * BUCKETS * 4 + 4), bytes }; }

  global.SpaceRender = Object.freeze({ LAYERS, KINDS, KIND_NAMES, BUCKETS, LINEAGE_TINTS, REF_R, drawSpace, drawRim, drawSynergyAura, drawStand, standAnchor, layerAnchor, bloomAnchor, drawButterfly, warm, stats, view, gate, isLive, gateStats, LIVE_DRAW_MAX });
})(typeof window === 'undefined' ? globalThis : window);

