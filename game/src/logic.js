// Emberline Duel - pure rules. Shared by the browser table and the
// Node self-test, so what is tested is exactly what is played.
//
// The heart of the game is ORDER. You do not just play cards, you queue
// up to three of them in a line, and the shape of that line pays:
//   Rising Line  costs strictly ascend      -> each step strikes harder
//   Falling Line costs strictly descend     -> each step guards harder
//   Flush        three cards of one suit    -> a burst of bonus damage
//   First Strike your lead suit beats the foe's telegraphed intent suit
//   Momentum     chain bonus lines turn after turn: each stack you carry
//                into a bonus line adds +2 attack; a bonus-free line
//                (or holding) breaks the chain back to zero.
// Both hands are face up. The foe reads the line you played last turn
// and answers it, so a line that won once will be countered next turn.
(function (root) {
  'use strict';

  var SUITS = {
    ember: { name: 'Ember', glyph: '\u25B2', beats: 'thorn', color: '#ff7a3c' },
    thorn: { name: 'Thorn', glyph: '\u25C6', beats: 'tide', color: '#7ee787' },
    tide:  { name: 'Tide',  glyph: '\u25CF', beats: 'ember', color: '#4cc3ff' },
    star:  { name: 'Star',  glyph: '\u2726', beats: null, color: '#ffd75e' }
  };

  function beats(a, b) {
    if (!a || !b) return false;
    if (a === 'star') return b !== 'star';
    return SUITS[a] && SUITS[a].beats === b;
  }

  // id, name, suit, cost, atk, guard, heal, draw, text
  var CARDS = [
    ['spark',    'Spark Dart',    'ember', 1, 4, 0, 0, 0, 'A quick tongue of flame.'],
    ['cinder',   'Cinder Veil',   'ember', 1, 1, 4, 0, 0, 'Ash that turns a blade.'],
    ['flare',    'Flare Lance',   'ember', 2, 7, 0, 0, 0, 'Straight through the guard.'],
    ['pyre',     'Pyre Herald',   'ember', 3, 11, 0, 0, 0, 'It announces the fire.'],
    ['kindle',   'Kindle Heart',  'ember', 2, 3, 0, 4, 0, 'Warmth, banked for later.'],
    ['emberfox', 'Ember Fox',     'ember', 2, 5, 2, 0, 1, 'It bites, then it watches.'],
    ['thornprick','Thorn Prick',  'thorn', 1, 3, 2, 0, 0, 'Small, and it stays.'],
    ['briar',    'Briar Wall',    'thorn', 2, 0, 9, 0, 0, 'A hedge with opinions.'],
    ['vine',     'Vine Lash',     'thorn', 2, 6, 2, 0, 0, 'It pulls the foe closer.'],
    ['grove',    'Grove Titan',   'thorn', 3, 8, 6, 0, 0, 'Slow roots, heavy shade.'],
    ['sap',      'Sap Charm',     'thorn', 1, 0, 2, 3, 0, 'Sweet, and mending.'],
    ['moth',     'Thorn Moth',    'thorn', 1, 2, 0, 0, 1, 'It knows a shortcut.'],
    ['splash',   'Splash Cut',    'tide',  1, 4, 1, 0, 0, 'Water finds the seam.'],
    ['mist',     'Mist Screen',   'tide',  1, 0, 5, 0, 0, 'Hard to hit what fades.'],
    ['wave',     'Wave Breaker',  'tide',  2, 8, 0, 0, 0, 'The shore always loses.'],
    ['leviathan','Leviathan',     'tide',  3, 12, 0, 0, 0, 'It was sleeping. Was.'],
    ['spring',   'Spring Song',   'tide',  2, 2, 2, 5, 0, 'A cold, clean chorus.'],
    ['current',  'Cross Current', 'tide',  2, 4, 0, 0, 2, 'Two roads at once.'],
    ['comet',    'Comet Tail',    'star',  2, 6, 3, 0, 0, 'Wild suit: beats any intent.'],
    ['nova',     'Nova Bloom',    'star',  3, 10, 4, 3, 0, 'A garden of light, briefly.'],
    ['wish',     'Small Wish',    'star',  1, 2, 2, 2, 1, 'Ask quietly.'],
    ['eclipse',  'Eclipse',       'star',  3, 9, 9, 0, 0, 'Day and night agree.'],
    ['lantern',  'Sky Lantern',   'star',  1, 0, 3, 0, 1, 'It carries your name up.'],
    ['aurora',   'Aurora Veil',   'star',  2, 3, 7, 0, 0, 'Curtains of green fire.']
  ].map(function (r) {
    return { id: r[0], name: r[1], suit: r[2], cost: r[3], atk: r[4],
             guard: r[5], heal: r[6], draw: r[7], text: r[8] };
  });
  var BY_ID = {};
  CARDS.forEach(function (c) { BY_ID[c.id] = c; });

  var FOES = [
    { name: 'Pip the Lantern-Keeper', title: 'Duel 1 · First Light', hp: 22,
      energy: 0, smarts: 0.35, hue: '#ffb35c',
      deck: ['spark','cinder','thornprick','splash','mist','spark','sap','moth','flare','briar','wave','lantern'],
      taunt: 'Mind the order you light them in.' },
    { name: 'Sister Briar', title: 'Duel 2 · The Hedge Maze', hp: 25,
      energy: 0, smarts: 0.55, hue: '#7ee787',
      deck: ['thornprick','briar','vine','sap','moth','thornprick','grove','cinder','splash','vine','briar','kindle','flare'],
      taunt: 'I read your last line like a hedge reads wind.' },
    { name: 'Captain Undertow', title: 'Duel 3 · The Drowned Bell', hp: 28,
      energy: 0, smarts: 0.7, hue: '#4cc3ff',
      deck: ['splash','mist','wave','current','spring','splash','leviathan','wave','mist','emberfox','flare','aurora','current'],
      taunt: 'Every tide you send, I send back colder.' },
    { name: 'The Pyre Twins', title: 'Duel 4 · Two Flames, One Line', hp: 32,
      energy: 1, smarts: 0.85, hue: '#ff7a3c',
      deck: ['spark','flare','pyre','kindle','emberfox','flare','cinder','kindle','comet','wave','grove','nova','spark'],
      taunt: 'We finish each other\u2019s lines. Yours too.' },
    { name: 'Aurora, Last Duelist', title: 'Duel 5 · The Sky Opens', hp: 33,
      energy: 0, smarts: 0.92, hue: '#ffd75e',
      deck: ['comet','nova','eclipse','aurora','wish','leviathan','pyre','grove','flare','wave','vine','aurora','wish','lantern'],
      taunt: 'Show me a line the sky has never seen.' }
  ];

  var START_DECK = ['spark','cinder','thornprick','splash','mist','flare',
    'briar','wave','sap','moth','kindle','vine','emberfox','spring',
    'lantern','wish','spark','thornprick'];

  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffled(ids, rng) {
    var a = ids.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function energyFor(turn, bonus) {
    return Math.min(3 + turn, 7) + (bonus || 0);
  }

  // Score one queued line. intentSuit is the suit the other side leads
  // with (telegraphed). momentum is the chain carried into this line
  // (0..3): it only pays if this line itself earns a shape/first-strike
  // bonus, so the chain must be fed every turn. Returns totals plus
  // the named bonuses earned and how many of them feed the chain.
  function scoreLine(cards, intentSuit, momentum) {
    var atk = 0, guard = 0, heal = 0, draw = 0, cost = 0;
    cards.forEach(function (c) {
      atk += c.atk; guard += c.guard; heal += c.heal;
      draw += c.draw; cost += c.cost;
    });
    var bonuses = [];
    if (cards.length === 3) {
      var a = cards[0].cost, b = cards[1].cost, d = cards[2].cost;
      if (a < b && b < d) { atk += 6; bonuses.push({ name: 'Rising Line', detail: '+6 attack' }); }
      if (a > b && b > d) { guard += 7; bonuses.push({ name: 'Falling Line', detail: '+7 guard' }); }
      if (cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit) {
        atk += 6; heal += 2;
        bonuses.push({ name: SUITS[cards[0].suit].name + ' Flush', detail: '+6 attack, +2 mend' });
      }
      if (cards[0].suit !== cards[1].suit && cards[1].suit !== cards[2].suit &&
          cards[0].suit !== cards[2].suit) {
        draw += 1; bonuses.push({ name: 'Three Skies', detail: '+1 draw' });
      }
    }
    var firstStrike = cards.length > 0 && beats(cards[0].suit, intentSuit);
    if (firstStrike) {
      atk += 4;
      bonuses.push({ name: 'First Strike', detail: 'lead suit beats intent, +4 attack' });
    }
    var shapeBonuses = bonuses.length;
    var stacks = Math.max(0, Math.min(3, momentum || 0));
    if (shapeBonuses > 0 && stacks > 0) {
      atk += stacks * 2;
      bonuses.push({ name: 'Momentum x' + stacks,
                     detail: 'chain held, +' + (stacks * 2) + ' attack' });
    }
    return { atk: atk, guard: guard, heal: heal, draw: draw, cost: cost,
             bonuses: bonuses, firstStrike: firstStrike,
             shapeBonuses: shapeBonuses,
             nextMomentum: shapeBonuses > 0 ? Math.min(3, stacks + 1) : 0 };
  }

  function legalLine(cards, energy) {
    if (cards.length === 0 || cards.length > 3) return false;
    var cost = 0;
    cards.forEach(function (c) { cost += c.cost; });
    return cost <= energy;
  }

  // The foe AI. It sees your previous line (lastPlayerSuits) and your
  // current guard/HP, and picks the best legal line it can afford.
  // smarts < 1 mixes in noise, so early foes misplay on purpose.
  function chooseFoeLine(hand, energy, ctx, rng) {
    ctx = ctx || {};
    var best = null, bestScore = -Infinity;
    var n = hand.length;
    function consider(idxs) {
      var cards = idxs.map(function (i) { return hand[i]; });
      if (!legalLine(cards, energy)) return;
      var s = scoreLine(cards, ctx.playerLeadSuit || null, ctx.momentum || 0);
      var value = s.atk * 1.15 + s.guard * 0.8 + s.heal * 1.0 + s.draw * 2.2;
      // Its own First Strike also halves your guard: worth more than
      // the +4 already counted. And guard is worth more the harder
      // you hit last turn (expectedPlayerAtk), so a foe facing a hot
      // line walls up instead of racing.
      if (s.firstStrike) value += 3;
      if (ctx.expectedPlayerAtk) {
        value += Math.min(s.guard, ctx.expectedPlayerAtk) *
                 Math.min(0.9, ctx.expectedPlayerAtk / 18);
      }
      // Feeding its own chain keeps next turn's Momentum alive.
      if (s.shapeBonuses > 0) value += 1.5 + (ctx.momentum || 0);
      // Reading you: lead with a suit that beats the suit you led with
      // last turn, and punish a repeated flush suit.
      if (ctx.lastPlayerSuits && ctx.lastPlayerSuits.length) {
        if (beats(cards[0].suit, ctx.lastPlayerSuits[0])) value += 5;
        if (ctx.lastPlayerSuits.every(function (x) { return x === cards[0].suit; })) value -= 2;
      }
      if (ctx.foeHp !== undefined && ctx.foeMaxHp &&
          ctx.foeHp < ctx.foeMaxHp * 0.35) {
        value += s.guard * 0.7 + s.heal * 1.2; // turtle when hurt
      }
      if (ctx.playerHp !== undefined && ctx.playerHp <= s.atk) value += 30; // lethal
      value += (1 - (ctx.smarts === undefined ? 1 : ctx.smarts)) *
               (rng ? rng() : Math.random()) * 14;
      if (value > bestScore) { bestScore = value; best = idxs.slice(); }
    }
    var i, j, k;
    for (i = 0; i < n; i++) consider([i]);
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (j !== i) consider([i, j]);
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (j !== i)
      for (k = 0; k < n; k++) if (k !== i && k !== j) consider([i, j, k]);
    return best || [];
  }

  // Resolve one exchange. Both lines were queued blind to each other's
  // exact cards but knowing the telegraphed lead suits (intents).
  // Simultaneous KO: if both sides fall in the same exchange the
  // duelist who was challenged (the foe) falls first, so the player
  // takes the duel -- the table checks foeHp before playerHp.
  function resolveExchange(playerCards, foeCards, state) {
    var p = scoreLine(playerCards, foeCards.length ? foeCards[0].suit : null,
                      state.momentum || 0);
    var f = scoreLine(foeCards, playerCards.length ? playerCards[0].suit : null,
                      state.foeMomentum || 0);
    var pGuard = p.guard + (state.playerGuard || 0);
    var fGuard = f.guard + (state.foeGuard || 0);
    if (p.firstStrike) fGuard = Math.floor(fGuard / 2);
    if (f.firstStrike) pGuard = Math.floor(pGuard / 2);
    var toFoe = Math.max(0, p.atk - fGuard);
    var toPlayer = Math.max(0, f.atk - pGuard);
    return {
      player: p, foe: f, toFoe: toFoe, toPlayer: toPlayer,
      playerHp: Math.max(0, Math.min(state.playerMaxHp,
        state.playerHp - toPlayer + p.heal)),
      foeHp: Math.max(0, Math.min(state.foeMaxHp,
        state.foeHp - toFoe + f.heal)),
      scoreGain: toFoe * 10 + p.bonuses.length * 25 +
                 (p.firstStrike ? 40 : 0)
    };
  }

  var api = { SUITS: SUITS, CARDS: CARDS, BY_ID: BY_ID, FOES: FOES,
    START_DECK: START_DECK, beats: beats, mulberry: mulberry,
    shuffled: shuffled, energyFor: energyFor, scoreLine: scoreLine,
    legalLine: legalLine, chooseFoeLine: chooseFoeLine,
    resolveExchange: resolveExchange };
  root.Emberline = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
