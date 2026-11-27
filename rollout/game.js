(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Rollout = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var METERS = ['credits', 'productivity', 'sentiment', 'adoption'];
  var REVIEW_EVERY = 8;
  var LAG = 3; // turns before realProductivity effects land
  var NO_REPEAT = 6;
  var MRR = 1;
  var ESCALATION = 0.15;
  var REAL_CAP = 70; // novelty wears off: real productivity erodes above this

  var ENDINGS = {
    credits_low: { title: 'Margin Call', text: 'Your Hatz invoice now has more digits than your payroll. The bank repossesses the office ficus. The AI drafts a lovely bankruptcy announcement for 40 credits.' },
    credits_high: { title: 'Dragon on a Credit Hoard', text: 'You saved every credit. Clients saw no value, cancelled, and bought a competitor\'s chatbot. Your unspent balance is etched on your tombstone.' },
    productivity_low: { title: 'Back to Fax', text: 'Output collapses. A client asks if the AI is "on strike". It is not. Your technicians are. They have returned to the fax machine, which they now worship.' },
    productivity_high: { title: 'Autopilot Into the Mountain', text: 'Everyone ships everything the AI writes, unread. A contract auto-approved itself, a model invented a regulation, and the compliance incident has its own Wikipedia page.' },
    sentiment_low: { title: 'Pitchforks.exe', text: 'Users hate it so much they form a union whose sole demand is uninstalling you. The CEO announces "a return to human values" and your contract.' },
    sentiment_high: { title: 'The Hype Bubble Pops', text: 'Clients believed AI would replace sleep. It did not. The bubble bursts on a Tuesday, and every disappointed exec blames the MSP who promised "transformation".' },
    adoption_low: { title: 'Ghost Town', text: 'Twelve licences, zero logins. The Hatz rep sends a "just checking in" email that is the only activity on the account in a month. Renewal: declined.' },
    adoption_high: { title: 'Everyone, Everywhere, All At Once', text: 'Usage explodes past budget. The intern pasted the payroll file, legal pasted the merger, and someone built an agent that emails other agents. Forever.' }
  };

  function mulberry32Step(a) {
    a = (a + 0x6D2B79F5) | 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return { state: a, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  }

  function flagsOk(req, flags) {
    if (!req) return true;
    for (var i = 0; i < req.length; i++) {
      var f = req[i];
      if (f.charAt(0) === '!') { if (flags[f.slice(1)]) return false; }
      else if (!flags[f]) return false;
    }
    return true;
  }

  function applySets(sets, flags) {
    if (!sets) return;
    if (Array.isArray(sets)) sets.forEach(function (f) { flags[f] = true; });
    else Object.keys(sets).forEach(function (f) { flags[f] = sets[f]; });
  }

  function hashSeed(str) { // FNV-1a
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }

  function magnitude(v) { v = Math.abs(v); return v <= 5 ? 'sm' : v <= 10 ? 'md' : 'lg'; }

  function createGame(cards, seed) {
    var g = { cards: cards, state: null };

    function rand() {
      var r = mulberry32Step(g.state.rng);
      g.state.rng = r.state;
      return r.value;
    }

    function draw() {
      var s = g.state;
      var pool = cards.filter(function (c) {
        if (c.once && s.flags['seen:' + c.id]) return false;
        if (s.recent.indexOf(c.id) !== -1) return false;
        return flagsOk(c.requires, s.flags);
      });
      if (!pool.length) pool = cards.filter(function (c) { return !c.requires && !c.once; });
      var total = 0;
      pool.forEach(function (c) { total += c.weight || 1; });
      var x = rand() * total;
      for (var i = 0; i < pool.length; i++) {
        x -= pool[i].weight || 1;
        if (x < 0) return pool[i];
      }
      return pool[pool.length - 1];
    }

    function checkEnd() {
      var s = g.state;
      for (var i = 0; i < METERS.length; i++) {
        var m = METERS[i], v = s.meters[m];
        if (v <= 0 || v >= 100) {
          var id = m + (v <= 0 ? '_low' : '_high');
          s.gameOver = true;
          s.ending = { id: id, meter: m, title: ENDINGS[id].title, text: ENDINGS[id].text };
          s.currentCard = null;
          return true;
        }
      }
      return false;
    }

    function clampAll() {
      var s = g.state;
      METERS.forEach(function (m) { s.meters[m] = Math.max(0, Math.min(100, Math.round(s.meters[m]))); });
      s.realProductivity = Math.max(0, Math.min(100, Math.round(s.realProductivity)));
    }

    function quarterlyReview() {
      var s = g.state;
      var gap = s.meters.productivity - s.realProductivity; // >0: felt exceeds real
      var d = { credits: 0, productivity: 0, sentiment: 0, adoption: 0 };
      var msg;
      if (gap > 6) {
        d.productivity = -Math.round(gap * 0.6);
        d.sentiment = -Math.round(gap / 2);
        d.credits = -Math.round(gap / 4);
        msg = 'The numbers are in: everyone FELT faster, but output is ' + gap + ' points below the vibe. The CFO asks what exactly the credits bought.';
      } else if (gap < -6) {
        d.productivity = Math.round(-gap / 3);
        d.sentiment = Math.round(-gap / 6);
        msg = 'Surprise: the metrics show real gains ' + (-gap) + ' points above what people feel. Clients grudgingly admit it works.';
      } else {
        msg = 'Felt and real productivity roughly agree (gap ' + gap + '). Nobody is impressed, nobody is fired.';
      }
      var felt = s.meters.productivity;
      METERS.forEach(function (m) { s.meters[m] += d[m]; });
      clampAll();
      s.lastReview = { quarter: s.turn / REVIEW_EVERY, felt: felt, feltAfter: s.meters.productivity, real: s.realProductivity, gap: gap, deltas: d, text: msg };
      s.reviews.push(s.lastReview);
    }

    function choose(side) {
      var s = g.state;
      if (s.gameOver || !s.currentCard) return s;
      if (side !== 'left' && side !== 'right') throw new Error('side must be left or right');
      var card = s.currentCard, opt = card[side], eff = opt.effects || {};
      s.lastReview = null;
      var k = escalation();
      METERS.forEach(function (m) { if (eff[m]) s.meters[m] += Math.round(eff[m] * k); });
      // Felt productivity bumps are partly real, but real payoff lags.
      var real = eff.realProductivity !== undefined ? eff.realProductivity : Math.round((eff.productivity || 0) * 0.4);
      if (real) s.pending.push({ at: s.turn + LAG, delta: real });
      applySets(card.sets, s.flags);
      applySets(opt.sets, s.flags);
      s.flags['seen:' + card.id] = true;
      s.history.push({ id: card.id, side: side });
      s.recent.push(card.id);
      if (s.recent.length > NO_REPEAT) s.recent.shift();
      s.turn++;
      // Coupling: MRR in (~+1.5/turn at start), usage burns credits as adoption climbs.
      // Low adoption = clients see no value and stop renewing seats.
      if (s.meters.adoption < 35) s.meters.credits -= 1;
      else s.meters.credits += MRR + (s.turn % 2) - Math.round((s.meters.adoption - 57) / 10);
      // Sentiment follows real results (slowly, both ways); felt productivity regresses toward real.
      if (s.turn % 2 === 0) {
        var sTarget = 50 + (s.realProductivity - 50) / 2;
        if (s.meters.sentiment < sTarget - 3) s.meters.sentiment += 1;
        else if (s.meters.sentiment > sTarget + 3) s.meters.sentiment -= 1;
        if (s.meters.productivity < s.realProductivity - 3) s.meters.productivity += 1;
        else if (s.meters.productivity > s.realProductivity + 3) s.meters.productivity -= 1;
      }
      if (s.meters.sentiment < 35) s.meters.adoption -= 1; // unhappy users stop logging in
      if (s.meters.adoption > 60 && s.realProductivity < REAL_CAP) s.realProductivity += 1;
      if (s.meters.adoption < 35) s.realProductivity -= 1;
      if (s.realProductivity > REAL_CAP) s.realProductivity -= 1; // novelty wears off
      s.pending = s.pending.filter(function (p) {
        if (p.at <= s.turn) { s.realProductivity += p.delta; return false; }
        return true;
      });
      clampAll();
      if (checkEnd()) return s;
      if (s.turn % REVIEW_EVERY === 0) { quarterlyReview(); if (checkEnd()) return s; }
      s.currentCard = draw();
      return s;
    }

    // Stakes rise every quarter: card effects scale up, so no strategy coasts forever.
    function escalation() { return 1 + ESCALATION * Math.floor(g.state.turn / REVIEW_EVERY); }

    function preview(side) {
      var s = g.state, out = {};
      if (!s.currentCard) return out;
      var eff = s.currentCard[side].effects || {};
      METERS.forEach(function (m) { if (eff[m]) out[m] = magnitude(eff[m] * escalation()); });
      return out;
    }

    function reset(newSeed) {
      if (newSeed === undefined) newSeed = (Math.random() * 4294967296) >>> 0;
      else if (typeof newSeed !== 'number' || !isFinite(newSeed)) newSeed = hashSeed(String(newSeed));
      g.state = {
        seed: newSeed, rng: newSeed | 0,
        meters: { credits: 50, productivity: 50, sentiment: 50, adoption: 50 },
        realProductivity: 50, flags: {}, turn: 0, pending: [], recent: [], history: [],
        reviews: [], lastReview: null, currentCard: null, gameOver: false, ending: null
      };
      g.state.currentCard = draw();
      return g.state;
    }

    g.choose = choose; g.reset = reset; g.preview = preview;
    g.quarters = function () { return Math.floor(g.state.turn / REVIEW_EVERY); };
    reset(seed);
    return g;
  }

  return { createGame: createGame, METERS: METERS, ENDINGS: ENDINGS, REVIEW_EVERY: REVIEW_EVERY };
});
