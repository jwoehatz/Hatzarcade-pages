#!/usr/bin/env node
'use strict';
// Usage: node sim.js [N=1000] [strategy|all] [MAX=2000]
// strategies: random | left | right | greedy | chase-credits | chase-productivity | chase-sentiment | chase-adoption
var Rollout = require('./game.js');
var cards = require('./cards.js');
var METERS = Rollout.METERS;

var N = parseInt(process.argv[2] || '1000', 10);
var which = process.argv[3] || 'all';
var MAX = parseInt(process.argv[4] || '2000', 10);
var ALL = ['random', 'left', 'right', 'greedy'].concat(METERS.map(function (m) { return 'chase-' + m; }));
if (which !== 'all' && ALL.indexOf(which) === -1) { console.error('strategy must be one of: all, ' + ALL.join(', ')); process.exit(1); }

function after(g, side) {
  var eff = g.state.currentCard[side].effects || {}, k = 1 + 0.1 * g.quarters(), out = {};
  METERS.forEach(function (m) { out[m] = g.state.meters[m] + Math.round((eff[m] || 0) * k); });
  return out;
}
function worst(m) { var w = 0; METERS.forEach(function (x) { w = Math.max(w, Math.abs(m[x] - 50)); }); return w; }
function lead(m, t) { var l = Infinity; METERS.forEach(function (x) { if (x !== t) l = Math.min(l, m[t] - m[x]); }); return l; }

// Shared store-card policy: play cards where they help the win condition.
function playStore(g) {
  var s = g.state;
  for (var i = s.store.length - 1; i >= 0; i--) {
    var c = s.store[i], tgt = null;
    if (c.kind === 'adoption') {
      var low = s.clients.filter(function (x) { return x.adoption < 20; }).sort(function (a, b) { return b.adoption - a.adoption; });
      tgt = low[0] || null;
      if (!tgt && !(c.size === 'large' && s.clients.some(function (x) { return x.naysayers.length; }))) continue;
    } else if (c.kind === 'credits') {
      var bad = s.clients.filter(function (x) { return x.naysayers.length || x.adoption < 6; });
      if (!bad.length) continue;
      tgt = bad[0];
    } else if (c.kind === 'sentiment') {
      if (s.shield > 0) continue;
    }
    g.playStored(i, tgt ? tgt.id : undefined);
    if (s.gameOver) return;
  }
}

function makeChooser(strategy) {
  var pick = 12345;
  return function (g) {
    if (strategy === 'left' || strategy === 'right') return strategy;
    if (strategy === 'random') { pick = (Math.imul(pick, 1103515245) + 12345) >>> 0; return (pick >>> 16) & 1 ? 'left' : 'right'; }
    var L = after(g, 'left'), R = after(g, 'right');
    if (strategy === 'greedy') return worst(L) <= worst(R) ? 'left' : 'right';
    var t = strategy.slice(6);
    // chase: maximise lead of target meter while staying out of the death zone; the target is allowed closer to its edge
    function score(m) {
      var danger = 0;
      METERS.forEach(function (x) { var lim = x === t ? 8 : 15; var d = Math.min(m[x], 100 - m[x]); if (d < lim) danger += (lim - d) * 10; });
      return Math.min(lead(m, t), 25) - danger;
    }
    // only chase when the lead is within reach; otherwise play safe like greedy
    if (lead(g.state.meters, t) < -10) return worst(L) <= worst(R) ? 'left' : 'right';
    return score(L) >= score(R) ? 'left' : 'right';
  };
}

function run(strategy) {
  var choose = makeChooser(strategy), useStore = strategy !== 'random' && strategy !== 'left' && strategy !== 'right';
  var r = { endings: {}, lengths: [], wins: 0, earned: { credits: 0, productivity: 0, sentiment: 0, adoption: 0 }, signed: 0, churned: 0, surprise: 0, surpriseBad: 0, timeouts: 0, maxClients: 0 };
  for (var i = 0; i < N; i++) {
    var g = Rollout.createGame(cards, i + 1);
    while (!g.state.gameOver && g.state.turn < MAX) {
      if (useStore && g.state.store.length) { playStore(g); if (g.state.gameOver) break; }
      g.choose(choose(g));
    }
    var s = g.state, e = s.ending ? s.ending.id : 'timeout';
    if (e === 'timeout') r.timeouts++;
    if (s.won) r.wins++;
    r.endings[e] = (r.endings[e] || 0) + 1;
    r.lengths.push(s.turn);
    METERS.forEach(function (m) { r.earned[m] += s.stats.earned[m]; });
    r.signed += s.stats.signed; r.churned += s.stats.churned;
    r.surprise += s.stats.surpriseDeltas.length;
    s.stats.surpriseDeltas.forEach(function (d) { if (!(d < 0)) r.surpriseBad++; });
  }
  r.lengths.sort(function (a, b) { return a - b; });
  r.mean = r.lengths.reduce(function (a, b) { return a + b; }, 0) / N;
  r.median = r.lengths[Math.floor(N / 2)];
  return r;
}

// Engine assertion test: forced Surprise Releases always lower adoption, from many states.
(function testSurprise() {
  var bad = 0, n = 0;
  for (var seed = 1; seed <= 300; seed++) {
    var g = Rollout.createGame(cards, seed);
    for (var t = 0; t < 40 && !g.state.gameOver; t++) {
      var before = g.state.meters.adoption;
      g.fireEvent('surprise_release'); n++;
      if (g.state.shield === 0 && !(g.state.meters.adoption < before) && before > 0) bad++;
      if (!g.state.gameOver) g.choose(t % 2 ? 'left' : 'right');
    }
  }
  if (bad) { console.error('FAIL: Surprise Release did not lower adoption in ' + bad + ' of ' + n); process.exit(1); }
  console.log('Surprise Release test: ' + n + ' forced releases, all lowered adoption. OK');
})();

var list = which === 'all' ? ALL : [which];
var rows = [], totalSurprise = 0, totalBad = 0;
console.log('\nGames per strategy: ' + N + ', turn cap ' + MAX + '\n');
console.log(['strategy'.padEnd(19), 'win%', 'mean', 'med', 'cards/g', 'cr', 'pr', 'se', 'ad', 'sign/g', 'churn/g', 'timeouts', 'top ending'].join('  '));
list.forEach(function (st) {
  var r = run(st);
  totalSurprise += r.surprise; totalBad += r.surpriseBad;
  var top = Object.keys(r.endings).sort(function (a, b) { return r.endings[b] - r.endings[a]; })[0];
  var tot = METERS.reduce(function (a, m) { return a + r.earned[m]; }, 0);
  console.log([st.padEnd(19), (100 * r.wins / N).toFixed(1).padStart(4), r.mean.toFixed(0).padStart(4), String(r.median).padStart(3),
    (tot / N).toFixed(2).padStart(7)].concat(METERS.map(function (m) { return (r.earned[m] / N).toFixed(1).padStart(2); }))
    .concat([(r.signed / N).toFixed(1).padStart(6), (r.churned / N).toFixed(1).padStart(7), String(r.timeouts).padStart(8), top + ' ' + (100 * r.endings[top] / N).toFixed(0) + '%']).join('  '));
  rows.push({ st: st, r: r });
});
console.log('\nEnding distribution (%):');
var keys = Object.keys(Rollout.ENDINGS).concat(['timeout']);
console.log('strategy'.padEnd(19) + keys.map(function (k) { return k.slice(0, 9).padStart(10); }).join(''));
rows.forEach(function (x) {
  console.log(x.st.padEnd(19) + keys.map(function (k) { return (100 * (x.r.endings[k] || 0) / N).toFixed(1).padStart(10); }).join(''));
});
console.log('\nSurprise Releases across all sims: ' + totalSurprise + ', non-negative adoption deltas: ' + totalBad);
if (totalBad) { console.error('FAIL: Surprise Release raised or kept adoption'); process.exit(1); }
