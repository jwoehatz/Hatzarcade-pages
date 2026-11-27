(function () {
  'use strict';
  var LABELS = { credits: 'Credits/Margin', productivity: 'Productivity', sentiment: 'Sentiment', adoption: 'Adoption' };
  var T = Rollout.TUNING;
  var TIPS = {
    credits: 'Credits/Margin: your AI profit. Empty = program cancelled; full = clients feel throttled. Both ends lose.',
    productivity: 'Productivity: real output gains. Arrives late. Too low or too high (headcount panic) ends the run.',
    sentiment: 'Sentiment: how clients feel about it. Tracks perceived, not real, productivity. Too high = hype.',
    adoption: 'Adoption: overall usage. Drives credit burn. Too high = ungoverned sprawl.'
  };
  var engine = Rollout.createGame(ROLLOUT_CARDS);
  var $ = function (id) { return document.getElementById(id); };
  var meterEls = {}, tiles = {};

  Rollout.METERS.forEach(function (m) {
    var wrap = document.createElement('div'); wrap.className = 'meter';
    wrap.setAttribute('role', 'meter'); wrap.setAttribute('aria-label', LABELS[m]); wrap.setAttribute('aria-valuemin', '0'); wrap.setAttribute('aria-valuemax', '100');
    var dot = document.createElement('div'); dot.className = 'dot';
    var bar = document.createElement('div'); bar.className = 'bar';
    var fill = document.createElement('div'); fill.className = 'fill';
    var lab = document.createElement('div'); lab.textContent = LABELS[m];
    bar.appendChild(fill); wrap.appendChild(dot); wrap.appendChild(bar); wrap.appendChild(lab);
    $('meters').appendChild(wrap);
    wrap.title = TIPS[m];
    meterEls[m] = { fill: fill, dot: dot, wrap: wrap };
  });

  var pendingKey = null, queue = [], current = null, pickIndex = null;

  function showDots(side) {
    var p = side ? engine.preview(side) : {};
    Rollout.METERS.forEach(function (m) { meterEls[m].dot.className = 'dot' + (p[m] ? ' ' + p[m] : ''); });
    var c = engine.state.currentCard;
    $('choiceLabel').textContent = side && c ? c[side].label : '';
  }

  function overlayOpen() { return $('overlay').style.display === 'flex'; }
  function nextOverlay() {
    pendingKey = null;
    current = queue.shift() || null;
    if (!current) { $('overlay').style.display = 'none'; return; }
    $('ovBox').className = 'box' + (current.cls ? ' ' + current.cls : '');
    $('ovTitle').textContent = current.title; $('ovText').textContent = current.text; $('ovSub').textContent = current.sub || '';
    $('ovBtn').textContent = current.btn; $('overlay').style.display = 'flex'; $('ovBtn').focus();
  }
  $('ovBtn').addEventListener('click', function () { var a = current && current.action; nextOverlay(); if (a) a(); });

  function toast(n) {
    var el = document.createElement('div'); el.className = 'toast ' + n.type; el.textContent = n.text;
    $('toasts').appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3500);
    while ($('toasts').children.length > 5) $('toasts').removeChild($('toasts').firstChild);
  }

  function renderBook() {
    var s = engine.state, live = {};
    s.clients.forEach(function (c) {
      live[c.id] = true;
      var t = tiles[c.id];
      if (!t) {
        t = { el: document.createElement('div') }; t.el.className = 'tile';
        t.nm = document.createElement('div'); t.nm.className = 'nm';
        t.meta = document.createElement('div'); t.meta.className = 'meta';
        t.ab = document.createElement('div'); t.ab.className = 'ab';
        t.fill = document.createElement('div'); var line = document.createElement('span'); line.className = 'line'; line.style.left = T.WIN_ADOPTION + '%';
        t.ab.appendChild(t.fill); t.ab.appendChild(line);
        t.icons = document.createElement('div');
        t.mail = document.createElement('details'); t.mail.className = 'mail';
        var ms = document.createElement('summary'); ms.textContent = '✉ Latest email'; ms.title = 'What this client is saying this turn';
        t.mfrom = document.createElement('div'); t.mfrom.className = 'mfrom';
        t.msub = document.createElement('div'); t.msub.className = 'msub';
        t.mbody = document.createElement('div'); t.mbody.className = 'mbody';
        t.mail.appendChild(ms); t.mail.appendChild(t.mfrom); t.mail.appendChild(t.msub); t.mail.appendChild(t.mbody);
        t.el.appendChild(t.nm); t.el.appendChild(t.meta); t.el.appendChild(t.ab); t.el.appendChild(t.icons); t.el.appendChild(t.mail);
        $('book').appendChild(t.el); tiles[c.id] = t;
      }
      t.nm.textContent = c.name;
      t.meta.textContent = c.vertical + ' · ' + c.seats + ' seats · ' + Math.round(c.adoption) + '%' + (c.protect > 0 ? ' · grant' : '');
      t.fill.style.width = Math.round(c.adoption) + '%';
      t.icons.textContent = '★'.repeat(c.superusers.length) + (c.naysayers.length ? ' ' : '') + '✖'.repeat(c.naysayers.length);
      t.icons.setAttribute('aria-label', c.superusers.length + ' superusers, ' + c.naysayers.length + ' naysayers');
      t.el.classList.toggle('ok', c.adoption >= T.WIN_ADOPTION);
      if (window.ROLLOUT_EMAILS) {
        var em = ROLLOUT_EMAILS.compose(c, s.meters, s.turn);
        t.mfrom.textContent = 'From: ' + em.from; t.msub.textContent = em.subject; t.mbody.textContent = em.body;
      }
      t.el.title = c.name + ' (' + c.vertical + ', ' + c.seats + ' seats). Adoption ' + Math.round(c.adoption) + '%; ' + T.WIN_ADOPTION + '%+ counts toward the win.' + (c.protect > 0 ? ' Credit Grant protecting this client.' : '');
      t.ab.title = 'Client adoption ' + Math.round(c.adoption) + '%. Pink line = ' + T.WIN_ADOPTION + '% win threshold.';
      t.icons.title = c.superusers.length + ' superuser(s) ★: lift productivity/adoption, burn credits. ' + c.naysayers.length + ' naysayer(s) ✖: drag sentiment/adoption and spread.';
    });
    Object.keys(tiles).forEach(function (id) {
      if (live[id]) return;
      var el = tiles[id].el; delete tiles[id];
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 500);
    });
  }

  function renderStore() {
    var s = engine.state, box = $('store');
    while (box.firstChild) box.removeChild(box.firstChild);
    s.store.forEach(function (c, i) {
      var b = document.createElement('button'); b.type = 'button';
      b.textContent = c.size + ' ' + c.name;
      b.title = Rollout.STORE_KINDS[c.kind].desc[c.size];
      if (c.kind === 'credits') {
        b.title += ' (costs ' + T.GRANT_COST + ' credits)';
        if (s.meters.credits <= T.GRANT_COST) { b.title += ' WARNING: this will end the game (Margin Call)'; b.textContent = '⚠ ' + b.textContent; b.className = 'danger'; }
      }
      b.setAttribute('aria-label', 'Play ' + b.textContent + ': ' + b.title);
      b.addEventListener('click', function () { startPlay(i); });
      box.appendChild(b);
    });
    var st = engine.streak(), el = $('streak');
    while (el.firstChild) el.removeChild(el.firstChild);
    if (!st.meter) { el.textContent = s.store.length >= T.STORE_CAP ? 'Store full. Play a card to earn more.' : 'No meter leads by ' + T.STORE_X + '+. Lead with one to earn an event card.'; return; }
    var txt = document.createElement('span');
    txt.textContent = LABELS[st.meter] + ' lead: ' + st.turns + '/' + st.nextAt + ' → ' + (st.size ? 'upgrading ' + st.size : 'small') + ' ' + st.card + ' ';
    var pb = document.createElement('span'); pb.className = 'pb'; var f = document.createElement('div');
    f.style.width = Math.min(100, 100 * st.turns / st.nextAt) + '%'; pb.appendChild(f);
    el.appendChild(txt); el.appendChild(pb);
    if (s.shield) { var sh = document.createElement('span'); sh.textContent = ' · Exec Sponsor shield ×' + s.shield; el.appendChild(sh); }
  }

  function needsTarget(c) { return c.kind === 'adoption' || c.kind === 'credits' || (c.kind === 'productivity' && c.size === 'medium'); }
  function startPlay(i) {
    if (overlayOpen() || engine.state.gameOver) return;
    var c = engine.state.store[i];
    if (!c) return;
    if (!needsTarget(c)) { playStored(i); return; }
    pickIndex = i;
    var sel = $('pickSel'); while (sel.firstChild) sel.removeChild(sel.firstChild);
    engine.state.clients.forEach(function (cl) {
      var o = document.createElement('option'); o.value = cl.id;
      o.textContent = cl.name + ' (' + Math.round(cl.adoption) + '%, ✖' + cl.naysayers.length + ')'; sel.appendChild(o);
    });
    $('picker').style.display = 'block'; sel.focus();
  }
  $('pickGo').addEventListener('click', function () { var i = pickIndex; $('picker').style.display = 'none'; pickIndex = null; if (i !== null) playStored(i, $('pickSel').value); });
  $('pickX').addEventListener('click', function () { $('picker').style.display = 'none'; pickIndex = null; });

  function render() {
    var s = engine.state;
    Rollout.METERS.forEach(function (m) { meterEls[m].fill.style.height = s.meters[m] + '%'; meterEls[m].wrap.setAttribute('aria-valuenow', String(s.meters[m])); });
    $('quarter').textContent = 'Quarters survived: ' + engine.quarters() + '  ·  Turn ' + s.turn + '  ·  Clients: ' + s.clients.length;
    $('win').textContent = 'Goal: ' + engine.winCount() + ' / ' + T.WIN_CLIENTS + ' clients at ' + T.WIN_ADOPTION + '%+ adoption';
    var c = s.currentCard;
    $('character').textContent = c ? c.character : '';
    $('text').textContent = c ? c.text : '';
    $('hintL').textContent = c ? '← ' + c.left.label : '';
    $('hintR').textContent = c ? c.right.label + ' →' : '';
    $('btnL').textContent = c ? '← ' + c.left.label : ''; $('btnR').textContent = c ? c.right.label + ' →' : '';
    $('btnL').title = 'Choose: ' + (c ? c.left.label : '') + ' (or press ← twice)'; $('btnR').title = 'Choose: ' + (c ? c.right.label : '') + ' (or press → twice)';
    $('card').title = 'Drag left or right to decide. Dots over the meters show what moves, not which way.';
    Rollout.METERS.forEach(function (m) { meterEls[m].wrap.title = TIPS[m] + ' Now: ' + Math.round(s.meters[m]) + '.'; });
    $('quarter').title = 'A quarterly review happens every few turns.'; $('win').title = 'Win: ' + T.WIN_CLIENTS + ' clients at ' + T.WIN_ADOPTION + '%+ adoption at the same time.';
    $('streak').title = 'Keep one meter ' + T.STORE_X + '+ above all others to earn a stored event card.';
    pendingKey = null;
    showDots(null);
    $('card').style.transform = '';
    renderBook(); renderStore();
    s.notices.forEach(toast);
    s.notices = [];
    if (s.lastEvent) {
      var e = s.lastEvent;
      queue.push({ cls: 'event', title: e.title, text: e.who + ': ' + e.text, sub: e.cancelled ? 'Cancelled by your Exec Sponsor.' : '', btn: 'Brace' });
      s.lastEvent = null;
    }
    if (s.lastReview && !s.gameOver) {
      var r = s.lastReview;
      queue.push({ title: 'Quarterly Review — Q' + r.quarter, text: r.text, sub: 'Felt productivity: ' + r.felt + ' → ' + r.feltAfter + ' · Real: ' + r.real, btn: 'Continue' });
    }
    if (s.gameOver) {
      var rv = s.lastReview ? ' The final straw was the Q' + s.lastReview.quarter + ' review: ' + s.lastReview.text : '';
      queue.push({ cls: s.won ? 'win' : '', title: s.ending.title, text: s.ending.text,
        sub: 'You lasted ' + engine.quarters() + ' quarters (' + s.turn + ' turns). Signed ' + s.stats.signed + ', churned ' + s.stats.churned + '.' + rv,
        btn: 'New rollout', action: function () { reset(); } });
    }
    if (!overlayOpen()) nextOverlay();
  }

  function choose(side) { if (overlayOpen() || engine.state.gameOver) return engine.state; pendingKey = null; engine.choose(side); render(); return engine.state; }
  function playStored(i, target) { if (overlayOpen() || engine.state.gameOver) return engine.state; engine.playStored(i, target); render(); return engine.state; }
  function reset(seed) {
    $('overlay').style.display = 'none'; queue = []; current = null;
    Object.keys(tiles).forEach(function (id) { var el = tiles[id].el; if (el.parentNode) el.parentNode.removeChild(el); });
    tiles = {};
    engine.reset(seed); render(); return engine.state;
  }

  var card = $('card'), startX = null, dx = 0, TH = 80;
  card.addEventListener('pointerdown', function (e) { if (overlayOpen()) return; startX = e.clientX; dx = 0; card.classList.add('dragging'); card.setPointerCapture(e.pointerId); });
  card.addEventListener('pointermove', function (e) {
    if (startX === null) return;
    dx = e.clientX - startX;
    card.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 15 + 'deg)';
    showDots(Math.abs(dx) > 20 ? (dx < 0 ? 'left' : 'right') : null);
  });
  function endDrag() {
    if (startX === null) return;
    startX = null; card.classList.remove('dragging');
    if (Math.abs(dx) > TH) choose(dx < 0 ? 'left' : 'right'); else { card.style.transform = ''; showDots(null); }
  }
  card.addEventListener('pointerup', endDrag);
  card.addEventListener('pointercancel', endDrag);
  $('btnL').addEventListener('click', function () { choose('left'); });
  $('btnR').addEventListener('click', function () { choose('right'); });

  document.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    if (e.key === 'Enter' && overlayOpen()) { e.preventDefault(); $('ovBtn').click(); return; }
    var side = e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowRight' ? 'right' : null;
    if (!side || overlayOpen() || e.target.tagName === 'SELECT') return;
    e.preventDefault();
    if (pendingKey === side) choose(side);
    else { pendingKey = side; showDots(side); card.style.transform = 'translateX(' + (side === 'left' ? -30 : 30) + 'px)'; }
  });

  window.game = {
    get state() { return engine.state; },
    choose: choose,
    playStored: playStored,
    reset: reset,
    preview: function (side) { return engine.preview(side); }
  };
  render();
})();
