// Emberline Duel self-test: rules, AI, balance simulation, file checks.
// Run: node tools/selftest.mjs
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const L = require('../game/src/logic.js');

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) pass++; else { fail++; console.log('FAIL', name); }
}
const C = (id) => L.BY_ID[id];

// --- catalogue sanity ---
ok(L.CARDS.length === 24, '24 cards');
ok(new Set(L.CARDS.map((c) => c.id)).size === 24, 'unique card ids');
for (const c of L.CARDS) {
  ok(c.cost >= 1 && c.cost <= 3, c.id + ' cost in 1..3');
  ok(!!L.SUITS[c.suit], c.id + ' suit known');
  ok(c.name.length > 2 && c.text.length > 5, c.id + ' named with flavour');
  ok(c.atk + c.guard + c.heal + c.draw > 0, c.id + ' does something');
}
for (const suit of ['ember', 'thorn', 'tide', 'star']) {
  ok(L.CARDS.filter((c) => c.suit === suit).length === 6, suit + ' has 6 cards');
}
ok(L.FOES.length === 5, 'five foes');
for (let i = 1; i < 5; i++) {
  ok(L.FOES[i].hp > L.FOES[i - 1].hp, 'foe hp rises at ' + i);
  ok(L.FOES[i].smarts > L.FOES[i - 1].smarts, 'foe smarts rise at ' + i);
}
for (const f of L.FOES) for (const id of f.deck) ok(!!C(id), f.name + ' deck card ' + id);
for (const id of L.START_DECK) ok(!!C(id), 'start deck card ' + id);
ok(L.START_DECK.length >= 15, 'start deck size');

// --- suit cycle ---
ok(L.beats('ember', 'thorn') && L.beats('thorn', 'tide') && L.beats('tide', 'ember'),
  'suit cycle');
ok(!L.beats('thorn', 'ember') && !L.beats('ember', 'ember'), 'cycle is one-way');
ok(L.beats('star', 'ember') && L.beats('star', 'tide') && !L.beats('star', 'star'),
  'star is wild');

// --- line shapes: order is the weapon ---
const rising = L.scoreLine([C('spark'), C('flare'), C('pyre')], 'tide');
ok(rising.bonuses.some((b) => b.name === 'Rising Line'), 'rising line pays');
ok(rising.bonuses.some((b) => b.name === 'Ember Flush'), 'ember flush pays');
ok(rising.atk === 4 + 7 + 11 + 6 + 6, 'rising+flush attack sums, got ' + rising.atk);
const sameCardsReversed = L.scoreLine([C('pyre'), C('flare'), C('spark')], 'tide');
ok(sameCardsReversed.bonuses.some((b) => b.name === 'Falling Line'),
  'same cards reversed = falling line, not rising');
ok(sameCardsReversed.atk !== rising.atk, 'order changes the outcome');
const firstStrike = L.scoreLine([C('splash')], 'ember');
ok(firstStrike.firstStrike && firstStrike.atk === 4 + 4, 'first strike +4');
ok(!L.scoreLine([C('spark')], 'tide').firstStrike, 'read lead gets no bonus');
const threeSkies = L.scoreLine([C('spark'), C('briar'), C('wave')], 'star');
ok(threeSkies.bonuses.some((b) => b.name === 'Three Skies'), 'three skies pays');
ok(!L.legalLine([C('pyre'), C('grove'), C('leviathan')], 6), 'over-energy illegal');
ok(L.legalLine([C('pyre'), C('grove')], 6), 'exact energy legal');
ok(!L.legalLine([], 5) && !L.legalLine([C('spark'), C('cinder'), C('moth'), C('sap')], 9),
  'line holds 1..3 cards');
ok(L.energyFor(0, 0) === 3 && L.energyFor(4, 0) === 7 && L.energyFor(9, 2) === 9,
  'energy curve caps');

// --- momentum chain ---
{
  const fed = L.scoreLine([C('thornprick'), C('vine'), C('grove')], 'tide', 2);
  ok(fed.bonuses.some((b) => b.name === 'Momentum x2'), 'momentum pays into a bonus line');
  ok(fed.atk === 3 + 6 + 8 + 6 + 6 + 4 + 4, 'rising+flush+first+momentum sums, got ' + fed.atk);
  ok(fed.nextMomentum === 3, 'chain grows to cap');
  const starved = L.scoreLine([C('spark'), C('briar')], 'tide', 2);
  ok(starved.shapeBonuses === 0 && starved.nextMomentum === 0,
    'bonus-free line breaks the chain and momentum does not pay');
  ok(L.scoreLine([C('splash')], 'ember', 3).nextMomentum === 3, 'chain caps at 3');
  ok(L.scoreLine([C('splash')], 'ember', 9).atk ===
     L.scoreLine([C('splash')], 'ember', 3).atk, 'momentum input clamped');
}

// --- exchange resolution ---
const ex = L.resolveExchange([C('splash'), C('wave')], [C('spark'), C('cinder')],
  { playerHp: 40, playerMaxHp: 40, foeHp: 26, foeMaxHp: 26 });
ok(ex.player.firstStrike, 'tide lead strikes first vs ember');
ok(ex.toFoe === Math.max(0, ex.player.atk - Math.floor(ex.foe.guard / 2)),
  'first strike halves foe guard');
ok(ex.foeHp === 26 - ex.toFoe, 'foe hp applied');
ok(ex.scoreGain > 0, 'score accrues');
const lethal = L.resolveExchange([C('pyre'), C('flare')], [],
  { playerHp: 5, playerMaxHp: 40, foeHp: 10, foeMaxHp: 26 });
ok(lethal.foeHp === 0, 'lethal clamps at zero');
const mend = L.resolveExchange([C('kindle')], [],
  { playerHp: 38, playerMaxHp: 40, foeHp: 10, foeMaxHp: 26 });
ok(mend.playerHp === 40, 'mend clamps at max');

// --- foe AI reads you ---
const rng = L.mulberry(42);
for (let trial = 0; trial < 60; trial++) {
  const hand = L.shuffled(L.CARDS.map((c) => c.id), rng).slice(0, 5).map(C);
  const line = L.chooseFoeLine(hand, 5,
    { smarts: 1, lastPlayerSuits: ['ember'], foeHp: 20, foeMaxHp: 40, playerHp: 30 }, rng);
  ok(line.length >= 1 && line.length <= 3, 'ai line size');
  ok(L.legalLine(line.map((i) => hand[i]), 5), 'ai line legal');
  ok(new Set(line).size === line.length, 'ai line has no repeats');
}
// Given a choice, a smart foe leads with the suit that beats your last lead.
{
  const hand = [C('splash'), C('spark'), C('thornprick')]; // tide beats ember
  const line = L.chooseFoeLine(hand, 1,
    { smarts: 1, lastPlayerSuits: ['ember'], foeHp: 30, foeMaxHp: 30, playerHp: 30 },
    L.mulberry(1));
  ok(hand[line[0]].suit === 'tide', 'ai counters your last lead suit');
}
// A hurt foe turtles: guard/heal line beats a pure attack of similar size.
{
  const hand = [C('briar'), C('flare')];
  const line = L.chooseFoeLine(hand, 2,
    { smarts: 1, lastPlayerSuits: [], foeHp: 4, foeMaxHp: 40, playerHp: 30 },
    L.mulberry(1));
  ok(hand[line[0]].id === 'briar', 'hurt foe guards');
}

// --- full-run balance simulation (greedy player vs the real AI) ---
function simulateRun(seed) {
  const r = L.mulberry(seed);
  let playerHp = 56; const deckIds = L.START_DECK.slice();
  for (let duel = 0; duel < 5; duel++) {
    const foe = L.FOES[duel];
    let foeHp = foe.hp, turn = 0, lastSuits = [], momentum = 0, foeMomentum = 0, lastAtk = 0;
    let deck = L.shuffled(deckIds, r), discard = [], hand = [];
    let fdeck = L.shuffled(foe.deck, r), fdiscard = [], fhand = [];
    const draw = (h, d, x, n) => {
      for (let i = 0; i < n; i++) {
        if (!d.length) { if (!x.length) return; d.push(...L.shuffled(x, r)); x.length = 0; }
        h.push(d.pop());
      }
    };
    draw(hand, deck, discard, 5); draw(fhand, fdeck, fdiscard, 5);
    let guard = 0;
    while (foeHp > 0 && playerHp > 0 && turn < 40) {
      const fline = L.chooseFoeLine(fhand.map(C), L.energyFor(turn, foe.energy),
        { smarts: foe.smarts, lastPlayerSuits: lastSuits, foeHp, foeMaxHp: foe.hp, playerHp, momentum: foeMomentum, expectedPlayerAtk: lastAtk, playerLeadSuit: lastSuits[0] || null }, r);
      const intent = fline.length ? C(fhand[fline[0]]).suit : 'star';
      // greedy player: best legal line by the same scoring the UI previews
      let best = [], bestVal = -1;
      const hc = hand.map(C), energy = L.energyFor(turn, 1);
      const consider = (idxs) => {
        const cards = idxs.map((i) => hc[i]);
        if (!L.legalLine(cards, energy)) return;
        const s = L.scoreLine(cards, intent, momentum);
        const v = s.atk * 1.2 + s.guard * 1.0 + s.heal * (playerHp < 24 ? 1.6 : 1.0) + s.draw * 2;
        if (v > bestVal) { bestVal = v; best = idxs; }
      };
      for (let i = 0; i < hc.length; i++) consider([i]);
      for (let i = 0; i < hc.length; i++) for (let j = 0; j < hc.length; j++)
        if (j !== i) consider([i, j]);
      for (let i = 0; i < hc.length; i++) for (let j = 0; j < hc.length; j++)
        for (let k = 0; k < hc.length; k++)
          if (j !== i && k !== i && k !== j) consider([i, j, k]);
      const res = L.resolveExchange(best.map((i) => hc[i]),
        fline.map((i) => C(fhand[i])),
        { playerHp, playerMaxHp: 56, foeHp, foeMaxHp: foe.hp, playerGuard: guard, momentum, foeMomentum });
      guard = 0; playerHp = res.playerHp; foeHp = res.foeHp;
      momentum = res.player.nextMomentum; foeMomentum = res.foe.nextMomentum; lastAtk = res.player.atk;
      lastSuits = best.map((i) => hc[i].suit);
      best.slice().sort((a, b) => b - a).forEach((i) => discard.push(hand.splice(i, 1)[0]));
      fline.slice().sort((a, b) => b - a).forEach((i) => fdiscard.push(fhand.splice(i, 1)[0]));
      draw(hand, deck, discard, 5 - hand.length + res.player.draw);
      while (hand.length > 7) discard.push(hand.pop());
      draw(fhand, fdeck, fdiscard, 5 - fhand.length);
      turn++;
    }
    if (playerHp <= 0) return { won: false, duel };
    playerHp = Math.min(56, playerHp + 18);
    const reward = L.shuffled(L.CARDS.filter((c) => c.cost >= 2).map((c) => c.id), r)
      .slice(0, 3).sort((a, b) => (L.BY_ID[b].atk + L.BY_ID[b].guard) -
        (L.BY_ID[a].atk + L.BY_ID[a].guard))[0]; // player drafts the best of 3
    deckIds.push(reward);
  }
  return { won: true, duel: 4 };
}
let wins = 0; const reached = [0, 0, 0, 0, 0];
for (let s = 1; s <= 200; s++) {
  const r = simulateRun(s * 7919);
  if (r.won) wins++;
  reached[r.duel]++;
}
console.log('sim: greedy player wins', wins, '/200 runs; fell at duels', reached.join(','));
ok(wins > 15, 'game is winnable by a greedy line-writer');
ok(wins < 190, 'game is not a walkover');

// --- static-file hygiene ---
const html = readFileSync(new URL('../game/index.html', import.meta.url), 'utf8');
ok(!/https?:\/\//.test(html), 'index.html makes no network references');
const main = readFileSync(new URL('../game/src/main.js', import.meta.url), 'utf8');
ok(!/fetch\(|XMLHttpRequest|https?:\/\//.test(main), 'main.js makes no network calls');
for (const f of ['../main.ts', '../vendor/makefun-game.ts', '../LICENSE',
                 '../README.md', '../shots.json']) {
  ok(existsSync(new URL(f, import.meta.url)), 'exists ' + f);
}
const shots = JSON.parse(readFileSync(new URL('../shots.json', import.meta.url), 'utf8'));
ok(shots.length === 4, 'four screenshots planned');
for (const s of shots) {
  const p = new URL('../screenshots/' + s.name, import.meta.url);
  if (existsSync(p)) ok(statSync(p).size <= 262144, s.name + ' <= 256KiB');
}

console.log('selftest:', pass, 'passed,', fail, 'failed');
process.exit(fail ? 1 : 0);
