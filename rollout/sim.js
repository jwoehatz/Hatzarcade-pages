#!/usr/bin/env node
'use strict';
var Rollout = require('./game.js');
var cards = require('./cards.js');

var N = parseInt(process.argv[2] || '1000', 10);
var strategy = process.argv[3] || 'random';
if (['random', 'left', 'right', 'greedy'].indexOf(strategy) === -1) { console.error('strategy must be random|left|right|greedy'); process.exit(1); }

var endings = {}, lengths = [], appear = {}, MAX = 2000;
cards.forEach(function (c) { appear[c.id] = 0; });
var pick = 12345;
function worst(g, side) {
  var eff = g.state.currentCard[side].effects || {}, w = 0;
  Rollout.METERS.forEach(function (m) { w = Math.max(w, Math.abs(g.state.meters[m] + (eff[m] || 0) - 50)); });
  return w;
}
function chooser(g) {
  if (strategy === 'greedy') return worst(g, 'left') <= worst(g, 'right') ? 'left' : 'right';
  if (strategy !== 'random') return strategy;
  pick = (Math.imul(pick, 1103515245) + 12345) >>> 0;
  return (pick >>> 16) & 1 ? 'left' : 'right';
}

for (var i = 0; i < N; i++) {
  var g = Rollout.createGame(cards, i + 1);
  while (!g.state.gameOver && g.state.turn < MAX) {
    appear[g.state.currentCard.id]++;
    g.choose(chooser(g));
  }
  var e = g.state.ending ? g.state.ending.id : 'timeout';
  endings[e] = (endings[e] || 0) + 1;
  lengths.push(g.state.turn);
}

lengths.sort(function (a, b) { return a - b; });
var mean = lengths.reduce(function (a, b) { return a + b; }, 0) / N;
console.log('Strategy: ' + strategy + ', games: ' + N);
console.log('\nEndings:');
Object.keys(endings).sort(function (a, b) { return endings[b] - endings[a]; }).forEach(function (k) {
  console.log('  ' + k.padEnd(20) + String(endings[k]).padStart(6) + '  ' + (100 * endings[k] / N).toFixed(1) + '%');
});
console.log('\nGame length (turns): mean ' + mean.toFixed(1) + ', median ' + lengths[Math.floor(N / 2)] + ', max ' + lengths[N - 1]);
console.log('Timeouts (hit ' + MAX + ' turns): ' + (endings.timeout || 0));
if (process.argv[4] !== 'cards') process.exit(0);
console.log('\nCard appearances:');
Object.keys(appear).sort(function (a, b) { return appear[b] - appear[a]; }).forEach(function (k) {
  console.log('  ' + k.padEnd(20) + String(appear[k]).padStart(7) + (appear[k] === 0 ? '   <-- NEVER DRAWN' : ''));
});
