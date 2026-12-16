// ---- seasons.js ----
/* Hatzfarm — seasonal decor events (Milestone M8; PLAN.md §8, §10 M8).
 *
 * Standalone module. Sets ONE frozen global: `Seasons`.
 *   <script src="seasons.js"></script>   (after lod.js / space-render.js)
 * Works in the browser and in node (`vm` / `require`): attaches to globalThis
 * and also to module.exports when present. READ-ONLY over game state:
 * cosmetic reskin only (no gameplay effects, no time-limited recipes, no fail states).
 *
 * PUBLIC API (frozen global `Seasons`):
 *   currentSeason() -> 'winter' | 'spring' | 'summer' | 'autumn'
 *     Derives the current season from the real calendar (northern hemisphere by month):
 *     Dec-Feb: winter, Mar-May: spring, Jun-Aug: summer, Sep-Nov: autumn.
 *     Returns override season if set.
 *   setSeason(name) -> forces override ('winter', 'spring', 'summer', 'autumn', or null/unknown to clear).
 *   clearOverride() -> clears manual season override.
 *   drawAmbient(ctx, {w, h, t, season?, lod?, dim?}) -> draws procedural Canvas 2D ambient
 *     particles and color tint over the garden. Respects LOD tier (background -> 0 particles).
 *   getMetadata(season) -> returns meta object with name, color tint, particle descriptor, etc.
 *   SEASONS -> frozen catalog.
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;
  function hash(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  function rng(seed) { let a = hash(seed); return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  let overrideSeason = null;

  const SEASONS = Object.freeze({
    winter: Object.freeze({
      key: 'winter',
      name: 'Winter',
      metaphor: 'frost & quiet context window · cool stillness',
      tint: 'rgba(79, 179, 232, 0.04)',
      particleColor: '#e8f4ff',
      speed: 12,
      drift: 8,
      sizeMin: 1.5,
      sizeMax: 3.5,
      count: 32,
      type: 'snow',
    }),
    spring: Object.freeze({
      key: 'spring',
      name: 'Spring',
      metaphor: 'fine-tuning & fresh shoots · budding renewal',
      tint: 'rgba(90, 122, 78, 0.04)',
      particleColor: '#c8f0d8',
      speed: 18,
      drift: 15,
      sizeMin: 2,
      sizeMax: 4,
      count: 28,
      type: 'petals',
    }),
    summer: Object.freeze({
      key: 'summer',
      name: 'Summer',
      metaphor: 'high throughput & radiant heat · golden inference',
      tint: 'rgba(217, 162, 58, 0.05)',
      particleColor: '#ffe9a8',
      speed: 8,
      drift: 22,
      sizeMin: 1,
      sizeMax: 2.5,
      count: 20,
      type: 'motes',
    }),
    autumn: Object.freeze({
      key: 'autumn',
      name: 'Autumn',
      metaphor: 'harvest & memory compaction · amber leaves',
      tint: 'rgba(224, 106, 58, 0.04)',
      particleColor: '#e8945a',
      speed: 22,
      drift: 25,
      sizeMin: 2.5,
      sizeMax: 5,
      count: 26,
      type: 'leaves',
    }),
  });

  function currentSeason() {
    if (overrideSeason && SEASONS[overrideSeason]) return overrideSeason;
    const m = new Date().getMonth(); // 0-11
    if (m === 11 || m === 0 || m === 1) return 'winter';
    if (m >= 2 && m <= 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    return 'autumn';
  }

  function setSeason(name) {
    if (!name || !SEASONS[name]) { overrideSeason = null; return; }
    overrideSeason = name;
  }

  function clearOverride() {
    overrideSeason = null;
  }

  function getMetadata(name) {
    return SEASONS[name] || SEASONS.spring;
  }

  function drawAmbient(ctx, opts) {
    opts = opts || {};
    const w = num(opts.w, 800), h = num(opts.h, 600), t = num(opts.t, 0), dim = clamp(num(opts.dim, 1), 0, 1);
    const sName = currentSeason();
    const meta = SEASONS[sName] || SEASONS.spring;

    // Determine LOD particle cap
    let particleCount = meta.count;
    const lod = opts.lod || (global.LOD ? global.LOD.tier() : 'active');
    if (lod === 'background') return; // Background tier draws no particles
    if (lod === 'idle') particleCount = Math.floor(particleCount * 0.4);

    ctx.save();
    // Draw subtle color tint overlay
    ctx.fillStyle = meta.tint;
    ctx.fillRect(0, 0, w, h);

    // Draw ambient particles deterministically based on time t
    const r = rng(sName + ':particles');
    ctx.fillStyle = meta.particleColor;
    ctx.strokeStyle = meta.particleColor;

    for (let i = 0; i < particleCount; i++) {
      // Per-particle pseudo-random offsets
      const seedOffset = i * 137.5;
      const speedFactor = 0.5 + ((hash(i + ':sp') % 100) / 100);
      const size = meta.sizeMin + ((hash(i + ':sz') % 100) / 100) * (meta.sizeMax - meta.sizeMin);
      
      // Vertical movement wrapping around height
      const rawY = (t * meta.speed * speedFactor + (hash(i + ':y') % 1000) * 0.6) % (h + 40) - 20;
      // Horizontal drift with sine oscillation
      const baseX = (hash(i + ':x') % Math.max(1, w));
      const driftOffset = Math.sin(t * 1.5 + seedOffset) * meta.drift;
      const x = (baseX + driftOffset + w) % w;

      ctx.globalAlpha = Math.max(0, 0.3 + 0.4 * Math.sin(t + seedOffset)) * dim;

      if (meta.type === 'snow') {
        ctx.beginPath();
        ctx.arc(x, rawY, size, 0, TAU);
        ctx.fill();
      } else if (meta.type === 'petals') {
        ctx.save();
        ctx.translate(x, rawY);
        ctx.rotate(t * 2 + seedOffset);
        ctx.beginPath();
        ctx.ellipse(0, 0, size, size * 0.5, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (meta.type === 'motes') {
        ctx.beginPath();
        ctx.arc(x, rawY, size * 0.8, 0, TAU);
        ctx.fill();
      } else if (meta.type === 'leaves') {
        ctx.save();
        ctx.translate(x, rawY);
        ctx.rotate(t * 1.2 + seedOffset);
        ctx.fillRect(-size * 0.6, -size * 0.3, size * 1.2, size * 0.6);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  const Seasons = Object.freeze({
    currentSeason,
    setSeason,
    clearOverride,
    getMetadata,
    drawAmbient,
    SEASONS,
  });

  global.Seasons = Seasons;
  if (typeof module !== 'undefined' && module.exports) module.exports = Seasons;
})(typeof window === 'undefined' ? globalThis : window);


// ---- explore.js ----
/* Hatzfarm — close-up explore view + magnifying glass (Milestone M9).
 *
 * Standalone module. Sets ONE frozen global: `Explore`.
 *   <script src="explore.js"></script>   (after seasons.js; uses SpaceRender / Succession at call time)
 * Works in the browser and in node (`vm` / `require`): attaches to globalThis
 * and also to module.exports when present. UI-ONLY: reads state through
 * getState(), never writes it. Tend and harvest are delegated to the game's
 * own hooks, so the save, score and migration paths stay the game's. No save
 * fields, no score changes, no throws (worst case: the view stays closed).
 *
 * PUBLIC API (frozen global `Explore`):
 *   attach({getState, renderView, hooks, host?}) -> api
 *     Once at startup, like SHARE.attach. Sets the defaults that open() uses.
 *   open({spaceId, getState?, renderView?, hooks?}) -> boolean   (or open(spaceId))
 *     Opens the close-up for one Space (integer 0..2). Garbage / missing spaceId,
 *     or no such Space in state -> false, no-op.
 *   close() -> boolean   (false when not open)
 *   isOpen() -> boolean
 *   openSpace() -> spaceId, or -1 when closed
 *   setGlass(on) -> boolean   magnifying-glass tool. Details ONLY while on.
 *   glass() -> boolean
 *   note(text)   status line from the game; shown in the view only while the glass is on.
 *   hooks: tend(sp, geom, x, y) · harvest(sp, bloom) · synergies(spaceId) -> [{id, name}]
 *
 * Input in the view: click the garden = tend · click a mature bloom = harvest ·
 * ESC or ✕ = close · G = toggle glass. With the glass on, hovering a bloom shows
 * its key, artifact, lineage, level, growth and harvestable state; hovering the
 * rest of the Space shows its stage card. With the glass off there are no labels,
 * cards or numbers at all: just the living garden.
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const COUNT = 3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let deps = { getState: null, renderView: null, hooks: {}, host: null };
  let root = null, canvas = null, ctx = null, glassBtn = null, noteEl = null, built = false;
  let openId = -1, glassOn = false, hover = null, raf = 0, rings = [], floats = [], noteText = '';
  let W = 0, H = 0, K = 1;

  const hasDom = () => !!(global.document && typeof global.document.createElement === 'function');
  const sr = () => global.SpaceRender;
  const su = () => global.Succession;
  const ready = () => !!(sr() && su() && deps.getState);

  function ask(name, ...args) {
    const f = deps.hooks && deps.hooks[name];
    if (typeof f !== 'function') return null;
    try { return f(...args); } catch (e) { console.warn('[explore] ' + name + ' failed', e); return null; }
  }
  function getSpace(id) {
    let s = null;
    try { s = deps.getState ? deps.getState() : null; } catch (e) { return null; }
    const list = s && s.spaces;
    if (!Array.isArray(list)) return null;
    return list.find(x => x && x.id === id) || null;
  }
  function view(sp, now) {
    try { return deps.renderView ? deps.renderView(sp, now) : sp; } catch (e) { return sp; }
  }
  // The close-up geometry: centred, radius fitted to the shorter viewport side.
  const TWEEN_MS = 200, TWEEN_FADE_MS = 80;
  let tween = null;
  function geom() { return { id: openId, x: W / 2, y: H / 2, r: Math.min(W, H) * 0.44 }; }
  function bloomAt(sp, g, x, y) {
    const v = view(sp, Date.now());
    for (const b of v.blooms || []) {
      const a = sr().bloomAnchor(v, b, g);
      if (Math.hypot(x - a.x, y - (a.y - a.radius * .5)) < Math.max(10, a.radius)) {
        const bloom = (sp.blooms || []).find(q => q.key === b.key) || null;
        return bloom ? { bloom, radius: a.radius } : null;
      }
    }
    return null;
  }

  const RIPPLE_MS = 500, FLOAT_MS = 800, FLOAT_CAP = 6, FLOAT_RISE = 30;
  function ring(x, y, color, radius) {
    const max = Math.max(75, radius || 0);
    rings.push({ x, y, born: Date.now(), color, max });
  }
  function float(x, y, text, color) {
    floats = floats.filter(f => Math.hypot(f.x - x, f.y - y) > 16);
    if (floats.length >= FLOAT_CAP) floats.shift();
    floats.push({ x, y, born: Date.now(), text, color });
  }

  function drawCard(c, sp, h) {
    const lines = [];
    const b = h.bloom ? (sp.blooms || []).find(q => q.key === h.bloom) : null;
    if (b) {
      const def = su().BLOOMS[b.key] || { name: b.key, artifact: '' };
      lines.push({ t: `${def.name} · ${String(def.artifact).toLowerCase()} · ${sp.lineage}`, col: '#4fb3e8' });
      lines.push({ t: `level ${b.level || 0} · ${Math.floor(clamp(+b.growth || 0, 0, 1) * 100)}% grown · ${b.mature ? 'mature · harvestable' : 'growing'}`, col: '#ecebf3' });
    } else {
      const card = su().stageCard(sp);
      lines.push({ t: `${card.name} · ${card.garden} · ${sp.lineage}`, col: '#4fb3e8' });
      lines.push({ t: `stage ${card.stage} · ${card.stageName}${card.nextName ? ` · ${Math.floor(card.progress * 100)}% to ${card.nextName}` : ' · aligned'}`, col: '#ecebf3' });
    }
    const names = (ask('synergies', sp.id) || []).filter(Boolean).map(s => s.name);
    if (names.length) lines.push({ t: 'synergies here: ' + names.join(', '), col: '#d9a23a' });
    const tw = Math.min(340, W - 16), th = lines.length * 14 + 12;
    const x = clamp(h.x + 16, 6, Math.max(6, W - tw - 6)), y = clamp(h.y + 16, 6, Math.max(6, H - th - 6));
    c.font = '10px ui-monospace,monospace'; c.textAlign = 'left';
    c.fillStyle = '#16141bf5'; c.fillRect(x, y, tw, th);
    c.fillStyle = '#4fb3e8'; c.fillRect(x, y, 2, th);
    lines.forEach((l, i) => { c.fillStyle = l.col; c.fillText(l.t, x + 10, y + 17 + i * 14); });
  }

  function draw(now) {
    const sp = getSpace(openId);
    if (!sp) { close(); return; }
    const c = ctx, g = geom(), t = now / 1000;
    c.setTransform(K, 0, 0, K, 0, 0);
    c.fillStyle = '#0C0B10'; c.fillRect(0, 0, W, H);
    sr().drawSpace(c, { space: view(sp, now), x: g.x, y: g.y, r: g.r, t, dusk: 0, seed: sp.id, lod: 'full' });
    const syn = (ask('synergies', sp.id) || []).filter(Boolean);
    if (syn.length) sr().drawSynergyAura(c, { x: g.x, y: g.y, r: g.r, t, synergies: syn.map(s => ({ id: s.id, name: s.name })) });
    sr().drawRim(c, { x: g.x, y: g.y, r: g.r, t, space: sp, lineage: sp.lineage, stage: su().stageOf(sp), focused: false, label: '' });
    rings = rings.filter(r => now - r.born < RIPPLE_MS);
    for (const r of rings) {
      const k = (now - r.born) / RIPPLE_MS, e = k, R = 10 + e * r.max;
      c.save();
      c.globalAlpha = (1 - k * k) * .6; c.fillStyle = r.color;
      c.beginPath(); c.arc(r.x, r.y, R, 0, TAU); c.fill();
      c.globalAlpha = (1 - k * k) * .9; c.strokeStyle = r.color; c.lineWidth = 3 + k * 3;
      c.beginPath(); c.arc(r.x, r.y, R, 0, TAU); c.stroke();
      c.restore();
    }
    floats = floats.filter(f => now - f.born < FLOAT_MS);
    c.save(); c.font = '700 15px ui-monospace,monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const f of floats) {
      const k = (now - f.born) / FLOAT_MS;
      c.globalAlpha = 1 - k * k; c.fillStyle = f.color;
      c.fillText(f.text, f.x, f.y + FLOAT_RISE * (.5 - k));
    }
    c.restore();
    if (glassOn && hover) drawCard(c, sp, hover);
    if (tween) drawTween(c, g, now);
  }
  function snapOverview() {
    const doc = global.document, cv = doc.createElement('canvas');
    cv.width = Math.round(W * K); cv.height = Math.round(H * K);
    const sc = cv.getContext('2d');
    sc.fillStyle = '#0C0B10'; sc.fillRect(0, 0, cv.width, cv.height);
    for (const id of ['soil', 'plants', 'fx']) {
      const m = doc.getElementById(id);
      if (m && m.width && m.height) { try { sc.drawImage(m, 0, 0, cv.width, cv.height); } catch (e) { } }
    }
    return cv;
  }
  function drawTween(c, g, now) {
    const el = now - tween.born;
    if (el >= TWEEN_MS) { tween = null; return; }
    const k = el / TWEEN_MS, e = 1 - Math.pow(1 - k, 3), f = tween.from;
    const s = 1 + (g.r / f.r - 1) * e, cx = f.x + (g.x - f.x) * e, cy = f.y + (g.y - f.y) * e;
    c.save();
    c.globalAlpha = Math.min(1, (TWEEN_MS - el) / TWEEN_FADE_MS);
    c.fillStyle = '#0C0B10'; c.fillRect(0, 0, W, H);
    c.translate(cx, cy); c.scale(s, s); c.translate(-f.x, -f.y);
    c.drawImage(tween.img, 0, 0, W, H);
    c.restore();
  }

  function loop() {
    if (openId < 0) return;
    try { draw(Date.now()); } catch (e) { console.warn('[explore] draw failed; closing', e); close(); return; }
    raf = requestAnimationFrame(loop);
  }

  function resize() {
    if (!canvas) return;
    W = global.innerWidth || 1280; H = global.innerHeight || 800;
    K = Math.min(global.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * K); canvas.height = Math.round(H * K);
  }
  function syncGlass() {
    if (glassBtn) { glassBtn.textContent = glassOn ? 'glass on' : 'glass off'; glassBtn.setAttribute('aria-pressed', glassOn ? 'true' : 'false'); }
    if (noteEl) noteEl.textContent = glassOn ? noteText : '';
  }

  function onDown(e) {
    if (tween) { const live = Date.now() - tween.born < TWEEN_MS; tween = null; if (live) return; }
    const sp = getSpace(openId);
    if (!sp) { close(); return; }
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, g = geom();
    if (Math.hypot(x - g.x, y - g.y) > g.r * 1.08) return;
    const hit = bloomAt(sp, g, x, y), bloom = hit && hit.bloom;
    if (bloom && bloom.mature) {
      ring(x, y, '#d9a23a', hit.radius);
      const res = ask('harvest', sp, bloom);
      if (res && res.toStand) float(x, y, 'to the stand', '#d9a23a');
      else if (res && res.tokens) float(x, y, `+${res.tokens} tokens`, '#d9a23a');
      return;
    }
    ring(x, y, '#a8e4c9', g.r * .25);
    ask('tend', sp, g, x, y);
    float(x, y, `+${su().TUNING.tendNurture} nurture`, '#a8e4c9');
  }
  function onMove(e) {
    const sp = getSpace(openId);
    if (!sp) return;
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, g = geom();
    const inside = Math.hypot(x - g.x, y - g.y) <= g.r * 1.08;
    hover = inside ? { x, y, bloom: glassOn && ((bloomAt(sp, g, x, y) || {}).bloom || {}).key || null } : null;
    canvas.style.cursor = inside ? 'pointer' : 'default';
  }

  function injectStyle() {
    const s = global.document.createElement('style');
    s.textContent = '.sgExplore{position:absolute;inset:0;z-index:30;background:#0C0B10;touch-action:none;user-select:none}'
      + '.sgExplore canvas{pointer-events:auto;position:absolute;inset:0;width:100%;height:100%;display:block}'
      + '.sgExploreBar{position:absolute;right:12px;top:12px;display:flex;gap:6px;z-index:1}'
      + '.sgExploreBar button{background:#16141b;color:#ecebf3;border:1px solid #302638;padding:4px 10px;font:10px ui-monospace,monospace;letter-spacing:.1em;cursor:pointer;border-radius:3px}'
      + '.sgExploreBar button:hover{border-color:#d9a23a}'
      + '.sgExploreBar button[aria-pressed="true"]{border-color:#4fb3e8;color:#4fb3e8}'
      + '.sgExploreNote{position:absolute;left:18px;bottom:12px;font-size:10px;color:#9a97ab;pointer-events:none}';
    global.document.head.appendChild(s);
  }
  function build() {
    if (built || !hasDom()) return built;
    built = true;
    injectStyle();
    const doc = global.document;
    const host = deps.host || doc.getElementById('garden') || doc.body;
    root = doc.createElement('div');
    root.className = 'sgExplore';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'close-up of one Space');
    root.hidden = true;
    canvas = doc.createElement('canvas');
    canvas.setAttribute('aria-label', 'close-up of one Space: click the garden to tend it, a mature bloom to harvest');
    ctx = canvas.getContext('2d');
    const bar = doc.createElement('div');
    bar.className = 'sgExploreBar';
    const tendBtn = doc.createElement('button'); tendBtn.type = 'button'; tendBtn.textContent = 'tend';
    glassBtn = doc.createElement('button'); glassBtn.type = 'button';
    const closeBtn = doc.createElement('button'); closeBtn.type = 'button'; closeBtn.textContent = '✕ close'; closeBtn.setAttribute('aria-label', 'close');
    const note = doc.createElement('div'); note.className = 'sgExploreNote';
    noteEl = note;
    root.appendChild(canvas); root.appendChild(bar); root.appendChild(note);
    bar.appendChild(tendBtn); bar.appendChild(glassBtn); bar.appendChild(closeBtn);
    host.appendChild(root);
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', () => { hover = null; });
    tendBtn.addEventListener('click', () => {
      const sp = getSpace(openId); if (!sp) return;
      const g = geom(); ring(g.x, g.y, '#a8e4c9', g.r * .25); ask('tend', sp, g, g.x, g.y);
      float(g.x, g.y, `+${su().TUNING.tendNurture} nurture`, '#a8e4c9');
    });
    glassBtn.addEventListener('click', () => setGlass(!glassOn));
    closeBtn.addEventListener('click', close);
    doc.addEventListener('keydown', e => {
      if (openId < 0) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'g' || e.key === 'G') setGlass(!glassOn);
    });
    global.addEventListener('resize', () => { if (openId >= 0) resize(); });
    syncGlass();
    return true;
  }

  function configure(o) {
    if (!o) return;
    if (typeof o.getState === 'function') deps.getState = o.getState;
    if (typeof o.renderView === 'function') deps.renderView = o.renderView;
    if (o.hooks && typeof o.hooks === 'object') deps.hooks = Object.assign({}, deps.hooks, o.hooks);
    if (o.host) deps.host = o.host;
  }
  function attach(o) { configure(o); return api; }

  function open(o) {
    const id = typeof o === 'number' ? o : (o && o.spaceId);
    if (o && typeof o === 'object') configure(o);
    if (!Number.isInteger(id) || id < 0 || id >= COUNT) return false;
    if (!ready() || !hasDom()) return false;
    if (!getSpace(id)) return false;
    if (!build()) return false;
    if (openId !== id) { rings = []; floats = []; hover = null; noteText = ''; }
    openId = id;
    root.hidden = false;
    resize(); syncGlass();
    tween = null;
    const f = o && typeof o === 'object' && o.from;
    if (f && isFinite(f.x) && isFinite(f.y) && f.r > 0) { try { tween = { from: { x: f.x, y: f.y, r: f.r }, img: snapOverview(), born: Date.now() }; } catch (e) { tween = null; } }
    if (!raf) raf = requestAnimationFrame(loop);
    return true;
  }
  function close() {
    if (openId < 0) return false;
    openId = -1; hover = null; rings = []; floats = []; tween = null;
    if (raf && global.cancelAnimationFrame) global.cancelAnimationFrame(raf);
    raf = 0;
    if (root) root.hidden = true;
    return true;
  }
  function setGlass(on) {
    glassOn = !!on;
    if (!glassOn) hover = null;
    syncGlass();
    return glassOn;
  }
  function note(text) { noteText = text == null ? '' : String(text); if (built) syncGlass(); }

  const api = Object.freeze({
    attach, open, close, setGlass, note,
    isOpen: () => openId >= 0,
    openSpace: () => openId,
    glass: () => glassOn,
  });

  global.Explore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);


// ---- lore.js ----
/* Hatzfarm — origin-story lore card (PLAN.md §1 "Origin (2037)").
 *
 * Standalone module. Sets ONE frozen global: `Lore`.
 *   <script src="lore.js"></script>   (after explore.js)
 * Works in the browser and in node (`vm` / `require`), same pattern as seasons.js.
 * Presentation only: a DOM overlay with four beats of canon text. No save-format
 * fields. The only persistence is the localStorage flag LORE_KEY, a separate key.
 *
 * PUBLIC API (frozen global `Lore`):
 *   attach({hasSave?, showStatus?, titleEl?, host?}) -> void
 *     Call once at startup. Binds the HUD title (click / Enter = replay). On a
 *     first load (no save and no seen-flag) the card opens by itself. Garbage
 *     args fall back to safe defaults; attach never throws.
 *   show() -> boolean    opens the card (replayable). No-op while already open.
 *   dismiss() -> void    closes the card and sets the seen-flag (if it was open).
 *   isOpen() -> boolean
 *   isFirstRun() -> boolean  true from a first-load auto-open until dismissed;
 *     index.html skips the season boot line while this is true.
 *   BEATS -> frozen canon beats; joined with single spaces they equal the canon.
 */
(function (global) {
  'use strict';
  const LORE_KEY = 'hatzfarm.loreSeen';
  const SAVE_KEY = 'spacesgarden.save';
  const WELCOME = 'welcome to the farm · nature is healing';
  const MOTES = 12;
  const BEATS = Object.freeze([
    'the year is 2037, during the great 2027 outage the least accessible development staff at Anthropic and MRNA ran into each other at a comic book store, got to talking',
    'and by 2030 we had plants that generate compute.',
    '7 years later, cyber horticulturalization is destroying society',
    'so everybody stays home and gardens LLM\'s - nature is healing',
  ]);
  const CSS = ''
    + '.loreCard{position:absolute;inset:0;z-index:30;background:#0c0b10ee;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;cursor:pointer;overflow:hidden;pointer-events:auto;user-select:none}'
    + '.loreCard[hidden]{display:none}'
    + '.loreCard:focus{outline:none}'
    + '.loreMote{position:absolute;width:3px;height:3px;border-radius:50%;background:#d9a23a;opacity:0;animation:loreDrift 16s linear infinite;pointer-events:none}'
    + '@keyframes loreDrift{0%{transform:translateY(0);opacity:0}25%{opacity:.45}100%{transform:translateY(-70px);opacity:0}}'
    + '.loreEye{font:10px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.2em;color:#9a97ab;text-transform:uppercase}'
    + '.loreTitle{font:400 25px Georgia,serif;color:#f0e6d7;margin:0}'
    + '.loreRule{width:48px;height:2px;background:#d9a23a}'
    + '.loreBeat{font:400 18px/1.6 Georgia,serif;color:#ecebf3;max-width:min(620px,88vw);min-height:5.5em;margin:0}'
    + '.loreHint{font:10px/1.6 ui-monospace,SFMono-Regular,Consolas,monospace;color:#777186;letter-spacing:.1em}'
    + '.loreSkip{background:none;border:1px solid #302638;color:#9a97ab;font:10px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.15em;padding:4px 10px;border-radius:3px;cursor:pointer}'
    + '.loreSkip:hover{color:#ecebf3;border-color:#d9a23a}'
    + '@media (prefers-reduced-motion:reduce){.loreMote{animation:none;display:none}}';

  const doc = () => global.document || null;
  const hasSaveDefault = () => { try { const s = global.localStorage; return !!(s && s.getItem(SAVE_KEY)); } catch (e) { return false; } };
  const seen = () => { try { const s = global.localStorage; return !!(s && s.getItem(LORE_KEY) === '1'); } catch (e) { return false; } };
  const markSeen = () => { try { const s = global.localStorage; if (s) s.setItem(LORE_KEY, '1'); } catch (e) { /* storage unavailable: the card simply returns next load */ } };

  let hasSave = hasSaveDefault;
  let showStatus = () => {};
  let host = null;
  let root = null, beatEl = null, countEl = null, skipBtn = null, styled = false;
  let beat = 0, open = false, firstRun = false, keyBound = false, boundTitle = null;

  function el(tag, cls, text) {
    const n = doc().createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function injectStyle() {
    const d = doc();
    if (styled || !d || !d.head) return;
    styled = true;
    const s = d.createElement('style');
    s.textContent = CSS;
    d.head.appendChild(s);
  }

  function render() {
    beatEl.textContent = BEATS[beat];
    countEl.textContent = (beat + 1) + ' / ' + BEATS.length + ' · click or press any key to continue';
  }

  function build() {
    if (root) return root;
    const d = doc();
    if (!d || !d.createElement) return null;
    injectStyle();
    const target = host || d.getElementById('garden') || d.body;
    if (!target || !target.appendChild) return null;
    const card = el('div', 'loreCard');
    card.id = 'loreCard';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', 'the origin story');
    card.tabIndex = 0;
    for (let i = 0; i < MOTES; i++) {
      const m = el('div', 'loreMote');
      m.style.left = ((i * 37) % 100) + '%';
      m.style.top = (40 + ((i * 23) % 60)) + '%';
      m.style.animationDelay = (-i * 1.3) + 's';
      card.appendChild(m);
    }
    card.appendChild(el('div', 'loreEye', 'the origin story · 2037'));
    card.appendChild(el('h2', 'loreTitle', 'Hatzfarm'));
    card.appendChild(el('div', 'loreRule'));
    beatEl = el('p', 'loreBeat', '');
    countEl = el('div', 'loreHint', '');
    skipBtn = el('button', 'loreSkip', 'skip · esc');
    skipBtn.type = 'button';
    skipBtn.addEventListener('click', e => { if (e && e.stopPropagation) e.stopPropagation(); dismiss(); });
    card.appendChild(beatEl);
    card.appendChild(countEl);
    card.appendChild(skipBtn);
    card.addEventListener('click', advance);
    target.appendChild(card);
    root = card;
    return root;
  }

  function advance() {
    if (!open) return;
    if (beat < BEATS.length - 1) { beat++; render(); } else dismiss();
  }

  function show() {
    try {
      if (open) return true;
      if (!build()) return false;
      beat = 0;
      render();
      root.hidden = false;
      open = true;
      if (root.focus) root.focus();
      return true;
    } catch (e) { return false; }
  }

  function dismiss() {
    try {
      if (!open) return;
      open = false;
      if (root) root.hidden = true;
      markSeen();
      if (firstRun) { firstRun = false; showStatus(WELCOME); }
    } catch (e) { /* never throw from the overlay */ }
  }

  function onKey(e) {
    try {
      if (!open) return;
      if (e && e.target && e.target === skipBtn) return;
      if (e && e.key === 'Escape') { dismiss(); return; }
      advance();
    } catch (err) { /* never throw from the overlay */ }
  }

  function bindTitle(t) {
    t.setAttribute('role', 'button');
    t.setAttribute('tabindex', '0');
    t.setAttribute('aria-label', 'show the origin story');
    t.style.cursor = 'pointer';
    t.style.pointerEvents = 'auto';
    t.addEventListener('click', () => show());
    t.addEventListener('keydown', e => { if (e && (e.key === 'Enter' || e.key === ' ')) { if (e.preventDefault) e.preventDefault(); show(); } });
    boundTitle = t;
  }

  function attach(o) {
    try {
      const cfg = o && typeof o === 'object' ? o : {};
      if (typeof cfg.hasSave === 'function') hasSave = cfg.hasSave;
      if (typeof cfg.showStatus === 'function') showStatus = cfg.showStatus;
      if (cfg.host && typeof cfg.host.appendChild === 'function') host = cfg.host;
      const d = doc();
      if (d && d.querySelector) {
        const title = cfg.titleEl && typeof cfg.titleEl.addEventListener === 'function' ? cfg.titleEl : d.querySelector('.hud .title');
        if (title && title !== boundTitle) bindTitle(title);
      }
      if (d && !keyBound && d.addEventListener) { d.addEventListener('keydown', onKey); keyBound = true; }
      let saved = false;
      try { saved = !!hasSave(); } catch (e) { saved = false; }
      if (!seen() && !saved) firstRun = show();
    } catch (e) { /* attach is best-effort: the game runs without the card */ }
  }

  const Lore = Object.freeze({
    attach,
    show,
    dismiss,
    isOpen: () => open,
    isFirstRun: () => firstRun,
    BEATS,
  });

  global.Lore = Lore;
  if (typeof module !== 'undefined' && module.exports) module.exports = Lore;
})(typeof window === 'undefined' ? globalThis : window);


// ---- gardner.js ----
/* Hatzfarm — The Gardner: a wandering NPC who tends the three Spaces and leaves memos.
 *
 * Standalone module. Sets ONE frozen global: `Gardner`.
 *   <script src="gardner.js"></script>   (after lore.js)
 * Works in the browser and in node (`vm` / `require`), same pattern as lore.js.
 * PERSISTENCE: no localStorage of its own. The host saves serialise() as the
 * additive `gardner` save field and hands it back via restore(o). Accepting a
 * proposal goes through the game's own bloom path (hooks.openBloom), and nothing
 * is ever applied without the player pressing Accept.
 * UI: a dock (bottom-right) shows his activity, tend ring and favor tier; G reads
 * a waiting memo, J opens the journal. Accepted proposals raise favor, and each
 * tier shortens his tend interval (TIERS).
 *
 * PUBLIC API (frozen global `Gardner`):
 *   attach({getState, geomFor, tend, notice, host, mapButton, hooks}) -> void
 *     Call once at startup. tend(id) tends a Space; hooks.openBloom(id, key) ->
 *     {ok, reason} with reason 'notReady' | 'poor' | 'exists'. Garbage args fall
 *     back to safe defaults; attach never throws.
 *   tick(dt) -> void          advance the walker and the memo clock (seconds).
 *   draw(c, {t, lod}) -> void draw the Gardner on the plants layer; skipped at background.
 *   postMemo() -> boolean     post a memo now (no-op while one is unopened).
 *   hasMemo() -> boolean
 *   openMemo() -> boolean     opens the proposal card for the unopened memo.
 *   dismissMemo() -> boolean  closes the card and clears the memo (maybe next season).
 *   isCardOpen() -> boolean
 *   warpTo(id) -> boolean     moves the walker to a Space (harness / debug).
 *   state() -> {at, phase, memo, cardOpen}   read-only snapshot.
 *   serialise() -> {v, favor, journal[{i,s}], memo}   restore(o) -> boolean
 *   openJournal() / closeJournal() / isJournalOpen()   setActive(bool) shows/hides the dock.
 *   CATALOG -> frozen proposal templates; each pairs 1-2 abilities with a justification.
 */
(function (global) {
  'use strict';
  const TAU = Math.PI * 2;
  const MEMO_MIN = 20, MEMO_SPAN = 6;  // seconds between memos
  const DWELL = 18, WALK = 4, TEND_EVERY = 8, STROLL_EVERY = 5, STROLL_SPEED = 14;
  const CSS = ''
    + '.gBadge{margin:7px 0 0 6px;background:#16141b;color:#d9a23a;border:1px solid #302638;border-left:2px solid #d9a23a;padding:4px 10px;font:10px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.15em;cursor:pointer;pointer-events:auto}'
    + '.gBadge[hidden]{display:none}.gBadge:hover{color:#ecebf3}'
    + '.gCard{position:absolute;inset:0;z-index:31;background:#0c0b10cc;display:flex;align-items:center;justify-content:center;padding:24px;pointer-events:auto}'
    + '.gCard[hidden]{display:none}'
    + '.gBox{background:#16141b;border:1px solid #302638;border-left:2px solid #d9a23a;border-radius:6px;padding:20px 22px;max-width:min(560px,92vw);display:flex;flex-direction:column;gap:12px;font-family:Georgia,serif;color:#ecebf3}'
    + '.gEye{font:10px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.2em;color:#9a97ab;text-transform:uppercase}'
    + '.gTitle{font:400 19px Georgia,serif;color:#f0e6d7;margin:0}'
    + '.gBody{font:400 14px/1.6 Georgia,serif;color:#ecebf3;margin:0}'
    + '.gMeta{font:400 13px/1.6 Georgia,serif;font-style:italic;color:#d9a23a;margin:0}'
    + '.gRow{display:flex;gap:10px;justify-content:flex-end;margin-top:4px}'
    + '.gBtn{background:none;border:1px solid #302638;color:#9a97ab;font:10px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.15em;padding:5px 12px;border-radius:3px;cursor:pointer}'
    + '.gBtn:hover{color:#ecebf3;border-color:#d9a23a}.gBtn.gGo{color:#d9a23a;border-color:#d9a23a}'
    + '.gDock{position:absolute;right:14px;bottom:34px;z-index:15;display:flex;gap:12px;align-items:center;background:#16141bf5;border:1px solid #302638;border-left:3px solid #d9a23a;border-radius:8px;padding:10px 14px 10px 10px;min-width:300px;max-width:min(380px,90vw);pointer-events:auto;cursor:pointer;transition:transform .3s,border-color .3s,box-shadow .3s;font-family:Georgia,serif}'
    + '.gDock[hidden]{display:none}.gDock.gHot{transform:translateY(-12px);border-color:#d9a23a;box-shadow:0 0 0 2px #d9a23a55,0 0 22px #d9a23a44;animation:gPulse 1.4s ease-in-out infinite}'
    + '@keyframes gPulse{50%{box-shadow:0 0 0 5px #d9a23a22,0 0 30px #d9a23a66}}'
    + '.gPort{position:relative;flex:0 0 64px;height:64px}.gPort canvas{position:absolute;inset:0;width:64px;height:64px;pointer-events:none}'
    + '.gTxt{display:flex;flex-direction:column;gap:3px;min-width:0}'
    + '.gTag{font:10px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.15em;color:#9a97ab}'
    + '.gNow{font:16px Georgia,serif;color:#f0e6d7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.gKeys{display:flex;gap:6px;margin-top:3px}.gKeys button{background:none;border:1px solid #302638;color:#9a97ab;font:10px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.12em;padding:3px 8px;border-radius:3px;cursor:pointer}'
    + '.gKeys button:hover{color:#ecebf3;border-color:#d9a23a}.gKeys .gRead{color:#d9a23a;border-color:#d9a23a}.gKeys .gRead[hidden]{display:none}'
    + '.gTease{position:absolute;right:0;bottom:calc(100% + 12px);background:#f0e6d7;color:#3d2f1f;font:italic 14px/1.4 Georgia,serif;padding:9px 13px;border-radius:8px;max-width:340px;pointer-events:none;opacity:0;transform:translateY(6px);transition:opacity .35s,transform .35s}'
    + '.gTease:after{content:"";position:absolute;left:34px;bottom:-8px;border:8px solid transparent;border-bottom:0;border-top-color:#f0e6d7}'
    + '.gDock.gHot .gTease{opacity:1;transform:none}'
    + '.gJour{list-style:none;margin:0;padding:0;max-height:52vh;overflow:auto;display:flex;flex-direction:column;gap:10px}'
    + '.gJour li{border-left:2px solid #302638;padding:4px 0 4px 10px}.gJour .gJT{font:15px Georgia,serif;color:#f0e6d7}'
    + '.gJour .gJS{font:10px ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.15em;margin-left:8px}'
    + '.gJour .gJM{font:italic 13px/1.5 Georgia,serif;color:#9a97ab;margin-top:2px}'
    + '@media(max-height:420px),(max-width:560px){.gDock{min-width:0;padding:6px 8px;bottom:26px;right:8px}.gPort{flex-basis:40px;height:40px}.gPort canvas{width:40px;height:40px}.gNow{font-size:12px}.gTease{display:none}}';
  const TIERS = Object.freeze([
    { at: 0, name: 'stranger', every: 8 },
    { at: 2, name: 'neighbor', every: 6 },
    { at: 5, name: 'friend', every: 5 },
    { at: 9, name: 'old hand', every: 4 },
  ]);
  const VERBS = [
    ['deadheading', 'watering the beds in', 'cutting a bouquet in', 'checking for aphids in'],
    ['pruning', 'mulching under the canopy in', 'picking windfalls in', 'staking saplings in'],
    ['turning compost in', 'misting the specimens in', 'repotting in', 'sweeping the paths in']];
  const VERB_EVERY = 6;
  const JOURNAL_CAP = 40;
  const CATALOG = Object.freeze([
    { space: 2, keys: ['GROUNDING', 'REFUTE'],
      why: 'Rootgrip anchors answers to their sources and Thornguard tries to break them. Together the Food Forest\'s answers hold up under a second look: Rootgrip gives its neighbors some pest resistance, and Thornguard gives the beds a reason to be checked before they are trusted.',
      metaphor: 'Rootgrip (grounding) is the trellis that keeps the answer from wandering. Thornguard (refutation) is the gardener who pulls a weed to see if it grows back. One checks the answer, the other tries to break it, the way a critic model reviews a draft.' },
    { space: 0, keys: ['PROMPT', 'ROUTING'],
      why: 'A clear seedcall says what a plant should do, and the Wayfinder Vine sends it to the bed that suits it. The Flower Garden gets one intent and one dispatcher for every bouquet.',
      metaphor: 'Wayfinder Vine (prompt routing) is the greenhouse dispatcher: each seedling goes to the bed that suits it, the way a router sends each question to the model that can answer it best.' },
    { space: 1, keys: ['RETRIEVAL'],
      why: 'Taproot reaches through the whole Glasshouse, so the beds can find what they need without searching by hand. It pairs well with the Glow recipes that depend on it.',
      metaphor: 'Taproot (retrieval) is the librarian\'s card catalog. It does not write the answer; it finds the passage the answer needs, the way a vector index hands a model its context.' },
    { space: 2, keys: ['GREP', 'TOOLCALL'],
      why: 'Truffle Snout finds the needle and Handtool acts on it. Together the Food Forest can search its own beds and act on the matches without a gardener.',
      metaphor: 'Truffle Snout (grep) is the sieve and Handtool (tool call) is the hand that acts on what the sieve found. An agent that searches a codebase, then edits the line it matched, does exactly this.' },
    { space: 1, keys: ['CHAIN', 'SUBAGENT'],
      why: 'Ring Growth works one bed step by step. An Offshoot takes a row off the gardener\'s hands and works it alone. Together the Glasshouse thinks in steps and hands off the steps that need their own context.',
      metaphor: 'Ring Growth (chain-of-thought) is one gardener working a bed in order. An Offshoot (subagent) is a second pair of hands with its own context window, which reports back when the row is done.' },
    { space: 0, keys: ['TEMPERATURE', 'CHAIN'],
      why: 'Sunwarm makes the answers wild and Ring Growth gives the wildness a trellis. The Flower Garden gets the variety of the bloom and the steps that keep it on the path.',
      metaphor: 'Sunwarm (temperature) is the wind and Ring Growth (chain-of-thought) is the trellis. The wind shapes the vine, and the trellis keeps the vine from falling over.' },
    { space: 2, keys: ['PROMPT', 'GROUNDING'],
      why: 'Seedcall sets the fence rules and Rootgrip supplies the sources. Together they keep the Food Forest\'s answers inside the rules and tied to real references.',
      metaphor: 'A constitution and a citation list keep a model honest together: one says what it may do, the other says where it got the claim. Seedcall is the prompt, Rootgrip is the grounding.' },
    { space: 2, keys: ['RETRIEVAL', 'GROUNDING'],
      why: 'Taproot fetches the exact passage and Rootgrip anchors the answer to it. Together the Food Forest answers from its own documents and says where each sentence came from.',
      metaphor: 'Retrieval fetches the document and grounding makes the answer stick to it, the way a retrieval index hands a reranker its candidates. Hallucinations stop at the root.' },
    // 9
    { space: 1, keys: ['TOOLCALL', 'REFUTE'],
      why: 'Handtool tends the specimens on its own cycle, and Thornguard walks behind it undoing any setback the work leaves in the beds. The Glasshouse can keep its escaped plants busy without anyone having to follow behind and check.',
      metaphor: 'Handtool (tool call) runs the real code: the search, the calculator, the API. Thornguard (refutation) checks what came back before it is trusted, the way an agent verifies a tool result instead of passing it along as fact.' },
    // 10
    { space: 0, keys: ['RETRIEVAL', 'PROMPT'],
      why: 'Taproot indexes the whole Flower Garden, and Seedcall gives each bouquet a short line of intent. Every row on display gets a plain request and the right passage to answer it.',
      metaphor: 'Seedcall (prompt) states what is wanted in few words. Taproot (retrieval) fetches the passage the answer needs. Together they work like a retrieval-augmented prompt: the question plus the context that makes it answerable.' },
    // 11
    { space: 2, keys: ['ROUTING', 'SUBAGENT'],
      why: 'The Wayfinder Vine sends attention to the neediest plant in the Food Forest, and an Offshoot takes the row it is sent to and works it alone. Compost, pineapples and all, nothing waits for a gardener to notice it.',
      metaphor: 'Wayfinder Vine (routing) decides which task goes where. Offshoot (subagent) takes the task and works it in its own context window. An orchestrator that dispatches work to specialist agents does exactly this.' },
    // 12
    { space: 1, keys: ['GREP', 'RETRIEVAL'],
      why: 'Taproot indexes the Glasshouse, and Truffle Snout slows the pests that wander through the beds. The specimens that escaped their beds are easier to find, and easier to look after once found.',
      metaphor: 'Taproot (retrieval) finds the passages that are likely to matter. Truffle Snout (grep) matches an exact pattern across the text. Semantic search and literal search catch different things, so a coding agent often uses both.' },
    // 13
    { space: 0, keys: ['TEMPERATURE', 'GROUNDING'],
      why: 'Sunwarm gives the Flower Garden its quick, uneven growth, and Rootgrip gives the neighboring beds some pest resistance. The tulips can still vary row to row, and the whole display holds up a little better.',
      metaphor: 'Sunwarm (temperature) turns up the randomness of the output. Rootgrip (grounding) keeps the claims tied to real sources. A model can be varied in its wording while the facts underneath stay anchored.' },
    // 14
    { space: 1, keys: ['TEMPERATURE'],
      why: 'Sunwarm warms the Glasshouse beds fast, with a little jitter in how much each one takes. The specimens that escaped their beds are already used to a bit of unpredictability, so the variety would suit them.',
      metaphor: 'Sunwarm (temperature) is the dial that decides how adventurous each pick is. Turned up, a model samples less likely words and the output varies from run to run, which is good for brainstorming and less good for arithmetic.' },
    // 15
    { space: 2, keys: ['GREP'],
      why: 'Truffle Snout works the Food Forest floor and slows the pests it finds in the leaf litter. In a forest where everything feeds something, a nose that finds the trouble early keeps the compost heap calm.',
      metaphor: 'Truffle Snout (grep) matches a literal pattern across a pile of text and reports every hit. It does not understand the text, which is why it is fast, exact and cheap compared to asking a model to read it all.' },
    // 16
    { space: 0, keys: ['REFUTE'],
      why: 'Thornguard walks the tulip rows and undoes recent setbacks in the beds around it. The Flower Garden is on display all day, so it helps to have something quietly mending the rows before a visitor stops at the stand.',
      metaphor: 'Thornguard (refutation) is a second pass that argues against the first answer. A model that tries to find the flaw in its own reasoning tends to hold up better than one that is asked once.' },
    // 17
    { space: 1, keys: ['ROUTING', 'TOOLCALL'],
      why: 'The Wayfinder Vine finds the neediest specimen in the Glasshouse and Handtool does the tending there. Between them the escaped beds get visited without anyone walking the rows.',
      metaphor: 'Wayfinder Vine (prompt routing) decides which handler gets the request and Handtool (tool call) is the handler that runs real code. A router that picks the calculator for a sum and the model for a poem is this pairing.' },
    // 18
    { space: 2, keys: ['SUBAGENT'],
      why: 'An Offshoot sends small satellites out to tend the Food Forest on their own. Since everything here feeds something else, extra hands that work independently fit the place well.',
      metaphor: 'Offshoot (subagent) is a delegated agent with its own context window. It takes one task, works it alone and reports back, so the main conversation does not fill up with the details.' },
  ]);
  const doc = () => global.document || null;
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const safe = (fn, ...a) => { try { return typeof fn === 'function' ? fn(...a) : undefined; } catch (e) { return undefined; } };

  let cfg = { getState: () => null, geomFor: () => null, tend: () => {}, notice: () => {}, host: null, mapButton: null, hooks: {} };
  let rng = Math.random, dockAcc = 0, clock = 0;
  let walker = null, memo = null, nextGap = MEMO_MIN, acc = 0, deck = [], lastIdx = -1;
  let badge = null, card = null, cardOpen = false, styled = false, keyBound = false;
  // Persistent bits (serialise/restore): favor = accepted proposals; journal = every memo and what became of it.
  let favor = 0, journal = [], dock = null, jourCard = null, jourOpen = false, active = true;
  const tier = () => { let t = TIERS[0]; for (const x of TIERS) if (favor >= x.at) t = x; return t; };
  const tierIdx = () => TIERS.indexOf(tier());
  function logMemo(idx, status) {
    if (!(idx >= 0)) return;
    const last = journal[journal.length - 1];
    if (last && last.i === idx && last.s === 'waiting') last.s = status;
    else journal.push({ i: idx, s: status });
    if (journal.length > JOURNAL_CAP) journal.splice(0, journal.length - JOURNAL_CAP);
    paintDock();
  }

  function place(id) {
    const g = safe(cfg.geomFor, id);
    return g && isFinite(g.x) && isFinite(g.y) ? { x: g.x, y: g.y + g.r * 0.8 } : null;
  }
  function spaceName(id) { const s = safe(cfg.getState); const a = s && s.spaces; return (a && a[id] && a[id].name) || 'the garden'; }
  function listNames(keys) { return keys.map(k => (global.Succession && Succession.BLOOMS[k] ? Succession.BLOOMS[k].name : k)).join(' and '); }
  function ensureWalker() { if (!walker) walker = { at: 0, to: 1, phase: 'dwell', t: 0, tendAcc: 0, strollAcc: 0, stroll: null, x: 0, y: 0, facing: 1, from: null, dest: null }; return walker; }

  // A point on a Space's rim, at a random angle — the Gardner strolls rim-to-rim while dwelling.
  function rimPoint(id, ang) {
    const g = safe(cfg.geomFor, id);
    return g && isFinite(g.x) && isFinite(g.y) && isFinite(g.r) ? { x: g.x + Math.cos(ang) * g.r * 0.85, y: g.y + Math.sin(ang) * g.r * 0.85 } : null;
  }

  let tickErr = false;
  function tick(dt) {
    try {
      dt = clamp(num(dt, 0), 0, 2);
      clock += dt;
      const w = ensureWalker();
      w.t += dt;
      if (w.phase === 'dwell') {
        // Amble between rim points instead of standing still: pick a nearby rim
        // point every STROLL_EVERY seconds and drift toward it at STROLL_SPEED px/s.
        w.strollAcc += dt;
        if (!w.stroll && w.strollAcc >= STROLL_EVERY) {
          const from = { x: w.x, y: w.y }, to = rimPoint(w.at, rng() * TAU);
          if (to) w.stroll = { from, to, len: Math.hypot(to.x - from.x, to.y - from.y) };
          w.strollAcc = 0;
        }
        if (w.stroll) {
          const s = w.stroll, step = STROLL_SPEED * dt;
          if (s.len > 1) {
            const f = clamp(step / s.len, 0, 1);
            w.x += (s.to.x - s.from.x) * f; w.y += (s.to.y - s.from.y) * f;
            w.facing = s.to.x < s.from.x ? -1 : 1;
            if (Math.hypot(s.to.x - w.x, s.to.y - w.y) < 1.5) w.stroll = null;
          } else w.stroll = null;
        }
        w.tendAcc += dt;
        if (w.tendAcc >= tier().every) { w.tendAcc = 0; safe(cfg.tend, w.at); }
        if (w.t >= DWELL) { w.phase = 'walk'; w.t = 0; w.stroll = null; w.to = (w.at + 1) % 3; w.from = { x: w.x, y: w.y }; w.dest = place(w.to); }
      } else {
        const f = clamp(w.t / WALK, 0, 1), a = w.from, b = w.dest;
        if (a && b) { w.x = a.x + (b.x - a.x) * f; w.y = a.y + (b.y - a.y) * f; w.facing = b.x < a.x ? -1 : 1; }
        if (f >= 1) { w.at = w.to; w.phase = 'dwell'; w.t = 0; w.tendAcc = 0; w.strollAcc = 0; w.stroll = null; }
      }
      if (!memo && !cardOpen) { acc += dt; if (acc >= nextGap) postMemo(); }
      dockAcc += dt; if (dockAcc >= 0.25) { dockAcc = 0; paintDock(); }
    } catch (e) { if (!tickErr) { tickErr = true; try { console.warn('[gardner] tick failed', e); } catch (_) {} } } // the walker is cosmetic: never throw into the frame
  }

  function pick() {
    if (!deck.length) {
      deck = CATALOG.map((_, i) => i).filter(i => i !== lastIdx);
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    }
    lastIdx = deck.pop();
    return CATALOG[lastIdx];
  }

  function postMemo() {
    try {
      if (memo) return false;
      memo = { entry: pick() };
      acc = 0; nextGap = MEMO_MIN + rng() * MEMO_SPAN;
      logMemo(lastIdx, 'waiting');
      if (badge) { badge.textContent = 'MEMO \u25cf'; badge.hidden = false; }
      safe(cfg.notice, 'the gardner has a memo for you · press G to read');
      return true;
    } catch (e) { return false; }
  }

  function injectStyle() {
    const d = doc();
    if (styled || !d || !d.head) return;
    styled = true;
    const s = d.createElement('style');
    s.textContent = CSS;
    d.head.appendChild(s);
  }

  function el(tag, cls, text) {
    const n = doc().createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function buildCard() {
    if (card) return card;
    const d = doc();
    if (!d || !d.createElement) return null;
    injectStyle();
    const target = cfg.host && cfg.host.appendChild ? cfg.host : d.getElementById('garden') || d.body;
    if (!target || !target.appendChild) return null;
    const root = el('div', 'gCard');
    root.id = 'gardnerCard';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'the gardner\'s memo');
    const box = el('div', 'gBox');
    box.appendChild(el('div', 'gEye', 'a memo from the gardner'));
    card = { root, title: el('h2', 'gTitle', ''), body: el('p', 'gBody', ''), meta: el('p', 'gMeta', ''), note: el('div', 'gEye', ''), accept: el('button', 'gBtn gGo', 'accept'), dismiss: el('button', 'gBtn', 'maybe next season') };
    card.accept.type = 'button';
    card.dismiss.type = 'button';
    card.accept.addEventListener('click', e => { if (e && e.stopPropagation) e.stopPropagation(); accept(); });
    card.dismiss.addEventListener('click', e => { if (e && e.stopPropagation) e.stopPropagation(); dismissMemo(); });
    card.root.addEventListener('click', e => { if (e && e.target === card.root) closeCard(); });
    const row = el('div', 'gRow');
    row.appendChild(card.dismiss);
    row.appendChild(card.accept);
    box.append(card.title, card.body, card.meta, card.note, row);
    root.appendChild(box);
    target.appendChild(root);
    return card;
  }

  function fillCard(m) {
    const c = buildCard();
    if (!c) return false;
    const e = m.entry, names = listNames(e.keys), sp = spaceName(e.space);
    c.title.textContent = 'a proposal for ' + sp;
    c.body.textContent = 'I would like to open ' + names + ' in ' + sp + '. ' + e.why;
    c.meta.textContent = 'In other words: ' + e.metaphor;
    c.note.textContent = '';
    c.root.hidden = false;
    cardOpen = true;
    return true;
  }

  function closeCard() {
    cardOpen = false;
    if (card) card.root.hidden = true;
    paintDock();
  }

  function openMemo() {
    try {
      if (!memo || cardOpen) return !!memo && cardOpen;
      return fillCard(memo);
    } catch (e) { return false; }
  }

  function dismissMemo() {
    try {
      if (!memo) return false;
      logMemo(CATALOG.indexOf(memo.entry), 'next season');
      memo = null; closeCard();
      if (badge) badge.hidden = true;
      safe(cfg.notice, 'the gardner nods and waits for the next season');
      return true;
    } catch (e) { return false; }
  }

  function accept() {
    try {
      if (!memo) return false;
      const e = memo.entry, sid = e.space, hook = cfg.hooks && cfg.hooks.openBloom;
      const state = safe(cfg.getState);
      if (!state || !state.spaces || !state.spaces[sid] || typeof hook !== 'function') { memo = null; closeCard(); if (badge) badge.hidden = true; return false; }
      const results = e.keys.map(k => safe(hook, sid, k) || { ok: false, reason: 'notReady' });
      const opened = e.keys.filter((k, i) => results[i] && results[i].ok);
      if (!opened.length) {
        const reason = results.find(r => r && r.reason === 'poor') ? 'poor' : 'notReady';
        if (results.every(r => r && r.reason === 'exists')) { logMemo(CATALOG.indexOf(e), 'already growing'); memo = null; closeCard(); if (badge) badge.hidden = true; safe(cfg.notice, 'the gardner smiles · ' + spaceName(sid) + ' is already growing that'); return false; }
        safe(cfg.notice, reason === 'poor' ? 'the gardner will wait · not enough tokens yet' : 'the soil isn\'t ready for that yet');
        if (card) card.note.textContent = reason === 'poor' ? 'not enough tokens yet · the memo waits' : 'the soil isn\'t ready for that yet · the memo waits';
        return false;
      }
      const before = tierIdx();
      favor++; logMemo(CATALOG.indexOf(e), 'took root');
      memo = null; closeCard(); if (badge) badge.hidden = true;
      safe(cfg.notice, 'the gardner\'s proposal took root · ' + listNames(opened) + ' in ' + spaceName(sid));
      if (tierIdx() > before) safe(cfg.notice, 'the gardner is now your ' + tier().name + ' · he tends every ' + tier().every + 's');
      safe(cfg.changed);
      return true;
    } catch (err) { return false; }
  }

  function reopen(idx) {
    if (memo || !CATALOG[idx]) return false;
    memo = { entry: CATALOG[idx] }; lastIdx = idx;
    logMemo(idx, 'waiting'); closeJournal();
    return fillCard(memo);
  }

  // The dock: portrait (live mini Gardner + tend ring), what he is doing now, favor tier, READ and JOURNAL.
  function buildDock() {
    const d = doc(), host = cfg.host;
    if (dock || !d || !d.createElement || !host || !host.appendChild) return;
    injectStyle();
    const root = el('div', 'gDock'); root.id = 'gardnerDock'; root.hidden = true;
    root.setAttribute('role', 'button'); root.setAttribute('aria-label', 'the gardner');
    const port = el('div', 'gPort'), cv = d.createElement('canvas'); cv.width = 128; cv.height = 128; port.appendChild(cv);
    const txt = el('div', 'gTxt'), tag = el('div', 'gTag', ''), now = el('div', 'gNow', ''), keys = el('div', 'gKeys');
    const read = el('button', 'gRead', '[G] READ'), jb = el('button', '', '[J] JOURNAL');
    read.type = jb.type = 'button'; read.hidden = true;
    read.addEventListener('click', e => { e.stopPropagation(); openMemo(); });
    jb.addEventListener('click', e => { e.stopPropagation(); openJournal(); });
    root.addEventListener('click', () => { if (memo) openMemo(); else openJournal(); });
    keys.append(read, jb); txt.append(tag, now, keys);
    const tease = el('div', 'gTease', '');
    root.append(tease, port, txt);
    host.appendChild(root);
    dock = { root, cv, ctx: cv.getContext && cv.getContext('2d'), tag, now, read, jb, tease };
  }

  function paintDock() {
    if (!dock) return;
    const w = ensureWalker(), t = tier();
    dock.root.hidden = !active;
    if (!active) return;
    const hot = !!memo && !cardOpen;
    dock.root.classList.toggle('gHot', hot);
    dock.tag.textContent = 'THE GARDNER \u00b7 ' + '\u273f'.repeat(tierIdx() + 1) + ' ' + t.name.toUpperCase();
    dock.now.textContent = memo ? 'has a memo for you' : w.phase === 'walk' ? 'walking to ' + spaceName(w.to) : (VERBS[w.at % 3][(Math.floor(w.t / VERB_EVERY) + w.at) % 4]) + ' ' + spaceName(w.at);
    dock.read.hidden = !memo;
    dock.jb.textContent = '[J] JOURNAL ' + journal.length;
    if (memo) dock.tease.textContent = '\u201c' + spaceName(memo.entry.space) + ' could use ' + listNames(memo.entry.keys) + '.\u201d';
    const c = dock.ctx;
    if (c) {
      c.clearRect(0, 0, 128, 128);
      c.fillStyle = '#22202a'; c.beginPath(); c.arc(64, 64, 54, 0, TAU); c.fill();
      const p = w.phase === 'dwell' ? clamp(w.tendAcc / t.every, 0, 1) : 0;
      c.strokeStyle = '#d9a23a'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.arc(64, 64, 58, -Math.PI / 2, -Math.PI / 2 + TAU * p); c.stroke();
      c.save(); c.beginPath(); c.arc(64, 64, 52, 0, TAU); c.clip();
      const keep = { x: w.x, y: w.y, facing: w.facing }; w.x = 64; w.y = 104; w.facing = 1;
      draw(c, { t: clock, lod: 'active', scale: 4.2 });
      w.x = keep.x; w.y = keep.y; w.facing = keep.facing;
      c.restore();
    }
  }

  function buildJournal() {
    if (jourCard) return jourCard;
    const d = doc(); if (!d || !d.createElement) return null;
    injectStyle();
    const target = cfg.host && cfg.host.appendChild ? cfg.host : d.body;
    const root = el('div', 'gCard'); root.id = 'gardnerJournal'; root.hidden = true;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'the gardner\'s journal');
    const box = el('div', 'gBox'), list = el('ul', 'gJour'), close = el('button', 'gBtn', 'close');
    close.type = 'button'; close.addEventListener('click', e => { e.stopPropagation(); closeJournal(); });
    root.addEventListener('click', e => { if (e.target === root) closeJournal(); });
    const head = el('div', 'gEye', ''), row = el('div', 'gRow'); row.appendChild(close);
    box.append(head, el('h2', 'gTitle', 'The Gardner\'s Journal'), list, row);
    root.appendChild(box); target.appendChild(root);
    jourCard = { root, list, head };
    return jourCard;
  }

  function openJournal() {
    try {
      const j = buildJournal(); if (!j) return false;
      closeCard();
      const seen = new Set(journal.map(x => x.i)).size;
      j.head.textContent = 'memos \u00b7 ' + seen + ' of ' + CATALOG.length + ' found \u00b7 favor ' + favor + ' (' + tier().name + ')';
      j.list.textContent = '';
      if (!journal.length) j.list.appendChild(el('li', '', 'No memos yet. He writes one every half minute or so.'));
      const COL = { 'took root': '#7fb36a', 'next season': '#d65ad6', 'waiting': '#d9a23a', 'already growing': '#9a97ab' };
      for (let k = journal.length - 1; k >= 0; k--) {
        const x = journal[k], e = CATALOG[x.i]; if (!e) continue;
        const li = el('li'), t = el('div', 'gJT', listNames(e.keys) + ' \u00b7 ' + spaceName(e.space));
        const s = el('span', 'gJS', x.s.toUpperCase()); s.style.color = COL[x.s] || '#9a97ab'; t.appendChild(s);
        li.append(t, el('div', 'gJM', e.metaphor));
        if (x.s === 'next season' && !memo) {
          const b = el('button', 'gBtn gGo', '\u21ba re-open'); b.type = 'button';
          b.addEventListener('click', ev => { ev.stopPropagation(); reopen(x.i); });
          li.appendChild(b);
        }
        j.list.appendChild(li);
      }
      j.root.hidden = false; jourOpen = true;
      return true;
    } catch (e) { return false; }
  }
  function closeJournal() { jourOpen = false; if (jourCard) jourCard.root.hidden = true; }

  function serialise() {
    return { v: 1, favor, journal: journal.map(x => ({ i: x.i, s: x.s })), memo: memo ? CATALOG.indexOf(memo.entry) : -1 };
  }
  function restore(o) {
    try {
      if (!o || typeof o !== 'object') return false;
      favor = Math.max(0, num(o.favor, 0) | 0);
      journal = (Array.isArray(o.journal) ? o.journal : []).filter(x => x && Number.isInteger(x.i) && CATALOG[x.i] && typeof x.s === 'string').slice(-JOURNAL_CAP).map(x => ({ i: x.i, s: x.s }));
      memo = Number.isInteger(o.memo) && CATALOG[o.memo] ? { entry: CATALOG[o.memo] } : null;
      if (memo) lastIdx = o.memo;
      if (badge) badge.hidden = !memo;
      paintDock();
      return true;
    } catch (e) { return false; }
  }
  function setActive(on) { active = !!on; paintDock(); }

  function buildBadge() {
    const d = doc(), anchor = cfg.mapButton;
    if (badge || !d || !d.createElement || !anchor || !anchor.parentNode) return;
    injectStyle();
    badge = d.createElement('button');
    badge.type = 'button';
    badge.className = 'gBadge';
    badge.id = 'gardnerMemo';
    badge.hidden = true;
    badge.setAttribute('aria-label', 'open the gardner\'s memo');
    badge.textContent = 'MEMO \u25cf';
    badge.addEventListener('click', e => { if (e && e.stopPropagation) e.stopPropagation(); openMemo(); });
    anchor.parentNode.insertBefore(badge, anchor.nextSibling);
  }

  function onKey(e) {
    try {
      if (!e) return;
      if (e.key === 'Escape') { if (cardOpen) closeCard(); if (jourOpen) closeJournal(); return; }
      const tg = e.target && e.target.tagName;
      if (!active || e.ctrlKey || e.metaKey || e.altKey || tg === 'INPUT' || tg === 'TEXTAREA') return;
      if ((e.key === 'g' || e.key === 'G') && memo && !cardOpen) { closeJournal(); openMemo(); }
      else if (e.key === 'j' || e.key === 'J') { if (jourOpen) closeJournal(); else openJournal(); }
    } catch (err) { /* never throw from the overlay */ }
  }

  function attach(o) {
    try {
      const c = o && typeof o === 'object' ? o : {};
      for (const k of ['getState', 'geomFor', 'tend', 'notice', 'changed']) if (typeof c[k] === 'function') cfg[k] = c[k];
      if (c.host && typeof c.host.appendChild === 'function') cfg.host = c.host;
      if (c.mapButton && typeof c.mapButton.addEventListener === 'function') cfg.mapButton = c.mapButton;
      if (c.hooks && typeof c.hooks === 'object') cfg.hooks = c.hooks;
      if (typeof c.random === 'function') rng = c.random;
      buildDock(); if (!dock) buildBadge(); paintDock();
      const d = doc();
      if (d && !keyBound && d.addEventListener) { d.addEventListener('keydown', onKey); keyBound = true; }
      if (!walker) { ensureWalker(); const p = place(0); if (p) { walker.x = p.x; walker.y = p.y; } }
    } catch (e) { /* attach is best-effort: the game runs without the Gardner */ }
  }

  function draw(c, o) {
    try {
      if (!c || typeof c.save !== 'function') return;
      const opt = o && typeof o === 'object' ? o : {};
      if (opt.lod === 'background') return;
      const w = ensureWalker();
      if (!w.x && !w.y) { const p = place(0); if (p) { w.x = p.x; w.y = p.y; } }
      const t = num(opt.t, 0), s = num(opt.scale, 2.2), bob = Math.sin(t * 2.2) * 1.6, x = w.x, y = w.y - 26 + bob;
      const full = opt.lod !== 'idle', G = '#5a7a4e', GOLD = '#d9a23a', CREAM = '#f0e6d7', DARK = '#3d2f1f', DENIM = '#4a5a6e';
      const step = Math.sin(t * 2.2), tilt = 0.25 + Math.sin(t * 0.9) * 0.2;
      c.save();
      if (opt.scale == null && full) {
        // in-world presence: gold ground ring, and watering drops while he dwells
        c.strokeStyle = memo ? 'rgba(217,162,58,' + (0.55 + 0.35 * Math.sin(t * 4)) + ')' : 'rgba(217,162,58,0.4)';
        c.lineWidth = 2; c.beginPath(); c.ellipse(w.x, w.y + 9, 22, 5, 0, 0, TAU); c.stroke();
        if (w.phase === 'dwell') for (let k = 0; k < 6; k++) { const ph = (t * 1.3 + k / 6) % 1; c.fillStyle = 'rgba(140,190,230,' + (1 - ph) * 0.8 + ')'; c.beginPath(); c.arc(x + w.facing * (24 + ph * 14), y + 4 + ph * ph * 26, 1.6, 0, TAU); c.fill(); }
      }
      c.translate(x, y); c.scale(w.facing * s, s);
      c.rotate(0.05 + step * 0.015);
      // boots + legs
      c.fillStyle = DARK;
      c.beginPath(); c.ellipse(-2.4 + step * 0.8, 15.5, 2.6, 1.5, 0, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(2.6 - step * 0.8, 15.5, 2.6, 1.5, 0, 0, TAU); c.fill();
      c.fillStyle = DENIM; c.fillRect(-3.8, 9, 3, 6); c.fillRect(0.8, 9, 3, 6);
      // shirt + overalls
      c.fillStyle = CREAM; c.beginPath(); c.ellipse(0, 3, 5.6, 7, 0, 0, TAU); c.fill();
      c.fillStyle = G; c.beginPath(); c.moveTo(-4.6, 1); c.lineTo(4.6, 1); c.lineTo(5, 11); c.lineTo(-5, 11); c.closePath(); c.fill();
      if (full) {
        c.strokeStyle = DARK; c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(-3.2, 1); c.lineTo(-2.4, -3); c.moveTo(3.2, 1); c.lineTo(2.4, -3); c.stroke();
        c.fillStyle = GOLD; c.fillRect(-1.6, 3.5, 3.2, 2.6);
      }
      // off arm (back) holding memo
      c.strokeStyle = CREAM; c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-4, -1); c.quadraticCurveTo(-7, 3, -6, 6); c.stroke();
      if (memo) {
        c.save(); c.translate(-6, 6.5); c.rotate(-0.2 + Math.sin(t * 3) * 0.08);
        c.fillStyle = CREAM; c.fillRect(-2.2, -3, 4.4, 5.6);
        c.fillStyle = GOLD; c.fillRect(-2.2, -3, 4.4, 1.2);
        c.restore();
      }
      // head + shadowed face
      c.fillStyle = '#d8b58f'; c.beginPath(); c.arc(0.6, -4, 3.2, 0, TAU); c.fill();
      if (full) { c.fillStyle = DARK; c.beginPath(); c.arc(2, -3.6, 0.5, 0, TAU); c.fill(); }
      c.fillStyle = 'rgba(61,47,31,0.45)'; c.beginPath(); c.ellipse(0.6, -5.4, 3.4, 1, 0, 0, TAU); c.fill();
      // wide-brim straw hat
      c.fillStyle = GOLD; c.beginPath(); c.ellipse(0, -7, 9.5, 2.1, -0.06, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(0, -9.2, 4.2, 3.4, 0, Math.PI, TAU); c.fill();
      c.fillStyle = DARK; c.fillRect(-4.1, -9.4, 8.2, 1.3);
      if (full) {
        c.strokeStyle = DARK; c.lineWidth = 0.5;
        c.beginPath(); c.moveTo(-8, -7); c.lineTo(-5, -6.3); c.moveTo(5.5, -6.4); c.lineTo(8.4, -7.2); c.stroke();
        if (memo) { c.fillStyle = CREAM; c.fillRect(2.2, -10.6, 2.4, 3); }
      }
      // front arm + tilting watering can
      c.save(); c.translate(5, 3); c.rotate(tilt);
      c.strokeStyle = CREAM; c.lineWidth = 2.2; c.beginPath(); c.moveTo(-2, -3); c.lineTo(1, 1.5); c.stroke();
      if (full) {
        c.fillStyle = '#9a97ab'; c.fillRect(0, 1, 6, 5);
        c.strokeStyle = '#9a97ab'; c.lineWidth = 0.9;
        c.beginPath(); c.moveTo(6, 3); c.lineTo(10, 0); c.moveTo(0.5, 1); c.quadraticCurveTo(3, -3, 5.5, 1); c.stroke();
        c.fillStyle = GOLD; c.beginPath(); c.arc(10, -0.2, 0.9, 0, TAU); c.fill();
      } else { c.fillStyle = '#9a97ab'; c.fillRect(0, 1, 6, 5); }
      c.restore();
      c.restore();
    } catch (e) { /* drawing is cosmetic */ }
  }

  function warpTo(id) {
    try {
      if (!(id === 0 || id === 1 || id === 2)) return false;
      const w = ensureWalker(), p = place(id);
      w.at = id; w.phase = 'dwell'; w.t = 0; w.tendAcc = 0; w.strollAcc = 0; w.stroll = null;
      if (p) { w.x = p.x; w.y = p.y; }
      return true;
    } catch (e) { return false; }
  }

  function state() {
    const w = ensureWalker();
    return { at: w.at, phase: w.phase, memo: !!memo, cardOpen, favor, tier: tier().name, journal: journal.length };
  }

  const Gardner = Object.freeze({
    attach, tick, draw, postMemo, hasMemo: () => !!memo, openMemo, dismissMemo,
    isCardOpen: () => cardOpen, warpTo, state, CATALOG, TIERS,
    openJournal, closeJournal, isJournalOpen: () => jourOpen, serialise, restore, setActive,
    favor: () => favor, journal: () => journal.map(x => ({ ...x })),
  });

  global.Gardner = Gardner;
  if (typeof module !== 'undefined' && module.exports) module.exports = Gardner;
})(typeof window === 'undefined' ? globalThis : window);


// ---- lod.js ----
/* Hatzfarm — LOD tiers + DPR/battery (Milestone 8a; PLAN §8 "Rendering architecture").
 *
 * Standalone, dependency-free module. Load BEFORE the game script:
 *   <script src="lod.js"></script>
 *
 * Three auto tiers (PLAN: visibility + window size + no-input timer):
 *   active     60 fps, 40 motes, glow on mature plants + FX, fireflies on
 *   idle       30 fps (caller skips alternate rAF), 12 motes, glow on events
 *              only, fireflies ≤ 4
 *   background 4 fps heartbeat (caller ticks logic + renders once per beat),
 *              0 motes, no glow
 *
 * NO-FAIL: LOD only gates RENDERING. Logic always runs on real elapsed time
 * (callers accumulate dt across skipped frames), so nothing dies and no
 * stage ever regresses at any tier — the garden keeps living.
 *
 * PUBLIC API (frozen global `LOD`):
 *   tier()  → 'active' | 'idle' | 'background'. Recomputed on every call
 *             from live inputs: document.visibilityState === 'hidden' →
 *             background; no pointer/key/wheel input for idleMs (60 s) or
 *             min(innerWidth, innerHeight) < smallPx (640) → idle.
 *   caps()  → { fps, motes, glow, fireflies } for the current tier.
 *   dpr()   → devicePixelRatio capped at DPR_CAP (2) — the retina/battery budget.
 *   attach(opts?) → wires passive input listeners that reset the no-input
 *             timer and, when opts.heartbeat is given, a 250 ms interval
 *             that calls it only while the tab is hidden (the 4 fps
 *             heartbeat; it self-no-ops when visible). opts.idleMs and
 *             opts.smallPx override the thresholds (harness / tuning).
 *   TIERS   → frozen per-tier caps table. DPR_CAP → 2.
 *
 * This module owns no clock and no canvas: every animation phase stays on
 * the caller's single `t` clock, so throttling never desyncs anything.
 */
(function (global) {
  'use strict';
  const DPR_CAP = 2, NO_INPUT_MS = 60000, SMALL_PX = 640, HEARTBEAT_MS = 250;
  const TIERS = Object.freeze({
    active: Object.freeze({ fps: 60, motes: 40, glow: true, fireflies: 10 }),
    idle: Object.freeze({ fps: 30, motes: 12, glow: false, fireflies: 4 }),
    background: Object.freeze({ fps: 4, motes: 0, glow: false, fireflies: 0 })
  });
  let lastInput = Date.now(), idleMs = NO_INPUT_MS, smallPx = SMALL_PX, hbTimer = 0;

  function compute() {
    const doc = global.document;
    if (doc && doc.visibilityState === 'hidden') return 'background';
    if (Date.now() - lastInput >= idleMs) return 'idle';
    const w = +global.innerWidth, h = +global.innerHeight;
    if (Number.isFinite(w) && Number.isFinite(h) && Math.min(w, h) < smallPx) return 'idle';
    return 'active';
  }
  function tier() { return compute(); }
  function caps() { return TIERS[compute()]; }
  function dpr() { return Math.min(+global.devicePixelRatio || 1, DPR_CAP); }
  function noteInput() { lastInput = Date.now(); }
  function attach(opts) {
    opts = opts || {};
    if (Number.isFinite(opts.idleMs)) idleMs = Math.max(0, opts.idleMs);
    if (Number.isFinite(opts.smallPx)) smallPx = Math.max(0, opts.smallPx);
    for (const ev of ['pointerdown', 'pointermove', 'keydown', 'wheel'])
      if (global.addEventListener) global.addEventListener(ev, noteInput, { passive: true });
    if (opts.heartbeat && !hbTimer && global.setInterval)
      hbTimer = global.setInterval(() => { if (compute() === 'background') opts.heartbeat(); }, HEARTBEAT_MS);
    return api;
  }
  const api = Object.freeze({ tier, caps, dpr, attach, TIERS, DPR_CAP });
  global.LOD = api;
  return api;
})(typeof window === 'undefined' ? globalThis : window);

