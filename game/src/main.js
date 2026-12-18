// Emberline Duel - table, turns, sound and screenshot staging.
// Rules live in logic.js; this file only presents and animates them.
(function () {
  'use strict';
  var L = window.Emberline;
  var $ = function (id) { return document.getElementById(id); };
  var params = new URLSearchParams(location.search);
  var shot = params.get('shot');
  var rng = L.mulberry(shot ? 20261218 : (Date.now() % 2147483647));

  var S = null; // game state
  function storedBest() {
    try { return Number(localStorage.getItem('emberline-best') || 0); }
    catch (e) { return 0; }
  }
  var muted = false;
  var busy = false;

  /* ---------------- sound (all synthesized, no files) ---------------- */
  var AC = null;
  function tone(freq, dur, type, vol, slide) {
    if (muted) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      var o = AC.createOscillator(), g = AC.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, AC.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.12, AC.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
      o.connect(g); g.connect(AC.destination);
      o.start(); o.stop(AC.currentTime + dur);
    } catch (e) { /* sound is decoration */ }
  }
  var sfx = {
    pick: function (n) { tone(520 + n * 160, 0.14, 'triangle', 0.14); },
    unpick: function () { tone(340, 0.1, 'triangle', 0.08); },
    strike: function () { tone(220, 0.28, 'sawtooth', 0.1, 70); tone(880, 0.18, 'square', 0.05); },
    hurt: function () { tone(160, 0.3, 'sawtooth', 0.12, 60); },
    heal: function () { tone(660, 0.3, 'sine', 0.1, 990); },
    bonus: function () { [660, 880, 1100].forEach(function (f, i) {
      setTimeout(function () { tone(f, 0.22, 'triangle', 0.12); }, i * 90); }); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) {
      setTimeout(function () { tone(f, 0.4, 'triangle', 0.14); }, i * 140); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) {
      setTimeout(function () { tone(f, 0.45, 'sine', 0.13); }, i * 170); }); }
  };

  /* ---------------- sky backdrop ---------------- */
  function paintSky(t) {
    var c = $('sky'), x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 720);
    g.addColorStop(0, '#070b24'); g.addColorStop(0.55, '#14204e');
    g.addColorStop(1, '#2a1a4a');
    x.fillStyle = g; x.fillRect(0, 0, 1280, 720);
    // aurora ribbons
    for (var b = 0; b < 3; b++) {
      x.beginPath();
      for (var px = 0; px <= 1280; px += 32) {
        var py = 60 + b * 46 + Math.sin(px / 210 + b * 1.7 + t / 2600) * 34;
        px === 0 ? x.moveTo(px, py) : x.lineTo(px, py);
      }
      x.strokeStyle = ['rgba(64,255,170,.20)', 'rgba(76,195,255,.16)',
        'rgba(255,160,80,.13)'][b];
      x.lineWidth = 34 - b * 7; x.lineCap = 'round'; x.stroke();
    }
    // stars
    var sr = L.mulberry(99);
    x.fillStyle = '#ffffff';
    for (var i = 0; i < 150; i++) {
      var sx = sr() * 1280, sy = sr() * 460, r = sr() * 1.7 + 0.4;
      x.globalAlpha = 0.35 + sr() * 0.65;
      x.beginPath(); x.arc(sx, sy, r, 0, 7); x.fill();
    }
    x.globalAlpha = 1;
    // moon
    var mg = x.createRadialGradient(1140, 92, 8, 1140, 92, 90);
    mg.addColorStop(0, 'rgba(255,244,200,.95)');
    mg.addColorStop(0.35, 'rgba(255,230,170,.35)');
    mg.addColorStop(1, 'rgba(255,230,170,0)');
    x.fillStyle = mg; x.beginPath(); x.arc(1140, 92, 90, 0, 7); x.fill();
    x.fillStyle = '#fff3cf'; x.beginPath(); x.arc(1140, 92, 34, 0, 7); x.fill();
    // floating isles + lanterns
    var lr = L.mulberry(7);
    for (var j = 0; j < 26; j++) {
      var lx = lr() * 1280;
      var ly = 120 + lr() * 520 + Math.sin(t / 1800 + j * 2.1) * 7;
      var s = 3 + lr() * 6;
      var lg = x.createRadialGradient(lx, ly, 1, lx, ly, s * 4);
      lg.addColorStop(0, 'rgba(255,190,90,.95)');
      lg.addColorStop(1, 'rgba(255,140,50,0)');
      x.fillStyle = lg; x.beginPath(); x.arc(lx, ly, s * 4, 0, 7); x.fill();
      x.fillStyle = '#ffd9a0';
      x.beginPath(); x.ellipse(lx, ly, s * 0.75, s, 0, 0, 7); x.fill();
    }
    x.fillStyle = 'rgba(10,14,38,.85)';
    [[90, 640, 260], [1010, 660, 320], [470, 690, 380]].forEach(function (isle) {
      x.beginPath(); x.ellipse(isle[0], isle[1], isle[2], 42, 0, 0, 7); x.fill();
    });
    if (!shot) requestAnimationFrame(paintSky);
  }

  /* ---------------- card DOM ---------------- */
  var SUIT_BG = {
    ember: 'linear-gradient(160deg,#ffb35c,#e05e1a 70%)',
    thorn: 'linear-gradient(160deg,#a8e063,#2e7d32 70%)',
    tide: 'linear-gradient(160deg,#6fd3ff,#1565c0 70%)',
    star: 'linear-gradient(160deg,#ffe082,#b8860b 70%)'
  };
  var SUIT_SKY = { ember: ['#ffd9a0', '#e05e1a', '#5e1a08'],
                   thorn: ['#e6ffd0', '#4caf50', '#123d1e'],
                   tide:  ['#d6f3ff', '#1e88c7', '#0a2a5e'],
                   star:  ['#fff3cf', '#d99a16', '#3a2408'] };
  // One hand-drawn emblem per card, so no two faces share a picture:
  // fox, titan-tree, leviathan, nova-bloom, lantern and friends.
  var EMBLEM = {
    spark: 'M50 8 L58 30 L74 24 L62 40 L70 54 L50 44 L30 54 L38 40 L26 24 L42 30 Z',
    cinder: 'M50 6 L78 16 V36 C78 50 66 58 50 62 C34 58 22 50 22 36 V16 Z M50 18 L64 24 V36 C64 45 58 50 50 53 C42 50 36 45 36 36 V24 Z',
    flare: 'M22 56 L70 10 L78 4 L76 16 L34 58 L18 62 Z M62 30 L82 22 L72 40 Z',
    pyre: 'M50 2 C58 16 74 22 72 40 C70 54 60 62 50 62 C40 62 30 54 28 40 C27 30 34 24 38 14 C42 22 46 24 46 16 C46 10 48 5 50 2 Z',
    kindle: 'M50 58 C28 42 22 28 30 18 C37 10 48 13 50 22 C52 13 63 10 70 18 C78 28 72 42 50 58 Z M50 20 C54 27 58 30 56 37 C54 43 46 43 44 37 C42 30 46 27 50 20 Z',
    emberfox: 'M26 6 L44 20 L56 20 L74 6 L72 34 L50 60 L28 34 Z M38 32 L46 32 L42 38 Z M54 32 L62 32 L58 38 Z',
    thornprick: 'M50 2 L58 34 L84 22 L62 42 L78 58 L50 48 L22 58 L38 42 L16 22 L42 34 Z',
    briar: 'M14 58 C8 36 24 20 38 28 C40 14 60 14 62 28 C76 20 92 36 86 58 Z M34 44 L40 34 L44 46 Z M58 44 L64 32 L68 46 Z',
    vine: 'M24 60 C24 34 44 44 44 28 C44 14 62 12 66 24 C69 33 60 38 56 32 M66 24 L82 10 L80 30 Z M44 28 L28 16 L30 34 Z',
    grove: 'M46 62 L48 38 L34 48 L38 34 L24 34 L38 22 C30 8 44 2 50 10 C56 2 70 8 62 22 L76 34 L62 34 L66 48 L52 38 L54 62 Z',
    sap: 'M50 4 C58 20 72 30 72 44 C72 56 62 62 50 62 C38 62 28 56 28 44 C28 30 42 20 50 4 Z M50 22 C55 30 60 35 58 42 C56 48 44 48 42 42 C40 35 45 30 50 22 Z',
    moth: 'M48 26 C30 6 12 12 16 28 C19 40 36 40 46 36 L46 52 L50 60 L54 52 L54 36 C64 40 81 40 84 28 C88 12 70 6 52 26 Z',
    splash: 'M8 44 C20 26 34 26 42 38 C48 16 68 10 82 22 C70 24 66 34 72 44 C60 34 48 40 44 52 C34 40 20 40 8 52 Z',
    mist: 'M22 48 C10 48 8 32 20 28 C24 14 44 10 54 20 C68 12 84 22 80 36 C90 42 84 52 72 50 Z M26 58 H74 L68 62 H32 Z',
    wave: 'M6 56 C18 30 36 34 46 22 C54 8 76 6 88 20 C76 20 70 30 76 42 C64 30 50 38 44 52 C34 40 18 42 6 56 Z M14 62 H86 L80 66 H20 Z',
    leviathan: 'M10 52 C26 52 30 30 46 28 C60 26 62 12 78 8 L74 20 L88 16 L78 30 C86 44 76 58 60 54 C44 50 40 62 24 60 Z M70 24 a3 3 0 1 0 .1 0 Z',
    spring: 'M50 60 V34 M50 34 C38 34 30 24 34 12 C44 16 50 24 50 34 C50 24 56 16 66 12 C70 24 62 34 50 34 M28 60 C36 52 44 58 50 54 C56 58 64 52 72 60 L72 64 H28 Z',
    current: 'M10 22 H58 L48 12 L74 26 L48 40 L58 30 H10 Z M90 48 H42 L52 38 L26 52 L52 66 L42 56 H90 Z',
    comet: 'M74 8 a13 13 0 1 0 .1 0 Z M64 18 L16 54 L30 52 L22 62 L46 40 Z M58 28 L24 62 L40 58 Z',
    nova: 'M50 4 L58 24 L78 14 L66 32 L88 36 L68 44 L80 60 L58 50 L50 68 L42 50 L20 60 L32 44 L12 36 L34 32 L22 14 L42 24 Z',
    wish: 'M62 6 a22 22 0 1 0 14 34 a26 26 0 1 1 -14 -34 Z M30 14 L34 26 L46 26 L36 34 L40 46 L30 38 L20 46 L24 34 L14 26 L26 26 Z',
    eclipse: 'M50 8 a24 24 0 1 0 .1 0 Z M62 14 a20 20 0 1 0 .1 0 Z M14 32 L26 28 L20 40 Z M86 32 L74 28 L80 40 Z M50 58 L54 66 L46 66 Z',
    lantern: 'M38 14 H62 L58 22 H42 Z M36 24 C30 38 36 50 50 52 C64 50 70 38 64 24 Z M44 56 H56 L52 64 H48 Z M50 30 L54 40 L50 48 L46 40 Z',
    aurora: 'M12 62 C24 30 34 44 44 12 L54 12 C46 40 38 34 30 62 Z M40 62 C52 26 62 42 72 8 L82 10 C72 38 64 34 56 62 Z'
  };
  function artSvg(card) {
    var sky = SUIT_SKY[card.suit];
    var seed = 0;
    for (var i = 0; i < card.id.length; i++) seed += card.id.charCodeAt(i) * (i + 3);
    var dots = '';
    for (var d = 0; d < 9; d++) {
      var dx = (seed * (d + 7) * 37) % 96 + 2, dy = (seed * (d + 3) * 17) % 34 + 3;
      dots += '<circle cx="' + dx + '" cy="' + dy + '" r="1.3" fill="#fff" opacity=".75"/>';
    }
    var hill = 44 + (seed % 9);
    return '<svg viewBox="0 0 100 68" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<defs><linearGradient id="sky-' + card.suit + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="' + sky[0] + '"/><stop offset=".55" stop-color="' +
      sky[1] + '"/><stop offset="1" stop-color="' + sky[2] + '"/></linearGradient></defs>' +
      '<rect width="100" height="68" fill="url(#sky-' + card.suit + ')"/>' + dots +
      '<circle cx="' + (18 + seed % 64) + '" cy="14" r="8" fill="#fff8dc" opacity=".9"/>' +
      '<text x="86" y="30" font-size="30" fill="#ffffff" opacity=".28" ' +
        'text-anchor="middle">' + L.SUITS[card.suit].glyph + '</text>' +
      '<path d="M0 ' + (hill - 8) + ' L30 ' + (hill - 20) + ' L58 ' + (hill - 8) +
        ' L82 ' + (hill - 18) + ' L100 ' + (hill - 9) +
        ' V68 H0 Z" fill="rgba(255,255,255,.20)"/>' +
      '<path d="M0 ' + hill + ' L26 ' + (hill - 13) + ' L48 ' + hill + ' L72 ' +
        (hill - 16) + ' L100 ' + hill + ' V68 H0 Z" fill="rgba(8,10,34,.42)"/>' +
      '<circle cx="50" cy="34" r="27" fill="#fff3cf" opacity=".34"/>' +
      '<path d="' + EMBLEM[card.id] + '" fill="#fff6da" stroke="rgba(40,20,0,.55)" ' +
        'stroke-width="1.6" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))"/>' +
      '<path d="M0 62 C24 54 38 64 56 58 C74 52 88 60 100 56 V68 H0 Z" fill="rgba(5,6,24,.72)"/>' +
      '</svg>';
  }
  // Five distinct duelist portraits, drawn the same way.
  var FOE_ART = [
    '<path d="M50 8 C66 8 76 24 74 42 L84 92 H16 L26 42 C24 24 34 8 50 8 Z" fill="#3a2410"/><circle cx="50" cy="38" r="17" fill="#ffd9a8"/><path d="M32 30 C40 16 60 16 68 30 L62 22 H38 Z" fill="#ffb35c"/><rect x="70" y="52" width="18" height="24" rx="5" fill="#ffcf7a" stroke="#8a4b12" stroke-width="3"/><circle cx="79" cy="64" r="5" fill="#fff3cf"/>',
    '<path d="M50 6 L58 22 L76 12 L68 30 L86 30 L70 42 L80 92 H20 L30 42 L14 30 L32 30 L24 12 L42 22 Z" fill="#1e5c2e"/><circle cx="50" cy="44" r="17" fill="#f2d7b8"/><path d="M33 40 C36 24 64 24 67 40 C58 32 42 32 33 40 Z" fill="#2e7d32"/><circle cx="43" cy="45" r="2.4" fill="#123d1e"/><circle cx="57" cy="45" r="2.4" fill="#123d1e"/>',
    '<path d="M14 30 C30 12 70 12 86 30 C72 38 28 38 14 30 Z" fill="#0a2a5e"/><rect x="36" y="10" width="28" height="16" rx="4" fill="#123a6e"/><path d="M24 44 H76 L84 92 H16 Z" fill="#123a6e"/><circle cx="50" cy="46" r="15" fill="#e8c39a"/><path d="M35 52 C38 72 44 80 50 84 C56 80 62 72 65 52 C58 60 42 60 35 52 Z" fill="#dfe9f5"/><circle cx="44" cy="45" r="2.4" fill="#0a2a5e"/><circle cx="56" cy="45" r="2.4" fill="#0a2a5e"/><circle cx="50" cy="18" r="4" fill="#ffd75e"/>',
    '<path d="M34 4 C40 16 50 18 46 32 C44 42 34 44 28 36 C22 27 28 14 34 4 Z" fill="#ff7a3c"/><path d="M66 4 C72 16 82 18 78 32 C76 42 66 44 60 36 C54 27 60 14 66 4 Z" fill="#ffb35c"/><circle cx="36" cy="56" r="14" fill="#ffd9a8"/><circle cx="64" cy="56" r="14" fill="#f2c79a"/><path d="M16 92 C20 72 44 70 50 80 C56 70 80 72 84 92 Z" fill="#5e1a08"/>',
    '<path d="M50 2 L58 20 L78 8 L68 28 L88 28 L70 40 L78 92 H22 L30 40 L12 28 L32 28 L22 8 L42 20 Z" fill="#274b73"/><circle cx="50" cy="46" r="17" fill="#ffe3c2"/><path d="M32 42 C36 24 64 24 68 42 C58 32 42 32 32 42 Z" fill="#7ee8c7"/><circle cx="43" cy="47" r="2.4" fill="#173a5e"/><circle cx="57" cy="47" r="2.4" fill="#173a5e"/><path d="M44 58 C48 61 52 61 56 58" stroke="#b96a4a" stroke-width="2.4" fill="none"/>'
  ];
  function cardEl(card, opts) {
    opts = opts || {};
    var suit = L.SUITS[card.suit];
    var el = document.createElement('div');
    el.className = 'card rarity-' + card.cost + (opts.small ? ' small' : '') +
      (opts.queued ? ' queued' : '') + (opts.dim ? ' unaffordable' : '');
    var stats = '';
    if (card.atk) stats += '<span class="atk">&#9876; ATK ' + card.atk + '</span>';
    if (card.guard) stats += '<span class="grd">&#128737; GRD ' + card.guard + '</span>';
    if (card.heal) stats += '<span class="hel">&#10084; +' + card.heal + ' HP</span>';
    if (card.draw) stats += '<span class="drw">&#10022; DRAW ' + card.draw + '</span>';
    el.innerHTML =
      '<div class="cost">' + card.cost + '</div>' +
      (opts.order ? '<div class="order">' + opts.order + '</div>' : '') +
      '<div class="suitband" style="background:' + SUIT_BG[card.suit] + '">' +
        suit.glyph + ' ' + suit.name.toUpperCase() +
        (card.cost === 3 ? ' &#9733;' : '') + '</div>' +
      '<div class="art">' + artSvg(card) + '</div>' +
      '<div class="cname">' + card.name + '</div>' +
      '<div class="stats">' + stats + '</div>' +
      '<div class="ctext">' + card.text + '</div>';
    el.title = card.name + ' — cost ' + card.cost + ', ' + suit.name;
    return el;
  }

  /* ---------------- state ---------------- */
  function newRun() {
    S = {
      duel: 0, score: 0, playerHp: 56, playerMaxHp: 56,
      deckIds: L.START_DECK.slice(), bonusesEarned: 0, turns: 0,
      momentum: 0, foeMomentum: 0, lastPlayerAtk: 0, bestChain: 0,
      best: storedBest()
    };
    startDuel(0);
  }
  function startDuel(idx) {
    var foe = L.FOES[idx];
    S.duel = idx; S.turn = 0; S.queue = []; S.lastPlayerSuits = [];
    S.momentum = 0; S.foeMomentum = 0; S.lastPlayerAtk = 0;
    S.playerGuard = 0; S.foeGuard = 0;
    S.foeHp = foe.hp; S.foeMaxHp = foe.hp;
    S.deck = L.shuffled(S.deckIds, rng); S.discard = [];
    S.foeDeck = L.shuffled(foe.deck, rng); S.foeDiscard = [];
    S.hand = []; S.foeHand = [];
    draw(S, 'hand', 'deck', 'discard', 5);
    draw(S, 'foeHand', 'foeDeck', 'foeDiscard', 5);
    planFoe();
    log(foe.name + ' steps onto the sky-table. ' + foe.taunt);
    render();
  }
  function draw(st, handK, deckK, discK, n) {
    for (var i = 0; i < n; i++) {
      if (!st[deckK].length) {
        if (!st[discK].length) return;
        st[deckK] = L.shuffled(st[discK], rng); st[discK] = [];
      }
      st[handK].push(st[deckK].pop());
    }
  }
  function foeEnergy() { return L.energyFor(S.turn, L.FOES[S.duel].energy); }
  function playerEnergy() { return L.energyFor(S.turn, 1); } // the Line-Writer's edge
  function planFoe() {
    var foe = L.FOES[S.duel];
    var hand = S.foeHand.map(function (id) { return L.BY_ID[id]; });
    S.foePlan = L.chooseFoeLine(hand, foeEnergy(), {
      lastPlayerSuits: S.lastPlayerSuits, smarts: foe.smarts,
      foeHp: S.foeHp, foeMaxHp: S.foeMaxHp, playerHp: S.playerHp,
      momentum: S.foeMomentum, expectedPlayerAtk: S.lastPlayerAtk,
      // The foe plans before you queue, so it values First Strike
      // against the lead suit you showed last turn -- its best read.
      playerLeadSuit: S.lastPlayerSuits[0] || null
    }, rng);
    S.intentSuit = S.foePlan.length ? hand[S.foePlan[0]].suit : 'star';
  }
  function queueCards() {
    return S.queue.map(function (i) { return L.BY_ID[S.hand[i]]; });
  }
  function queueCost() {
    return queueCards().reduce(function (a, c) { return a + c.cost; }, 0);
  }

  /* ---------------- render ---------------- */
  function log(msg) { $('log').textContent = msg; }
  function counterSuit(suit) {
    var found = 'star';
    Object.keys(L.SUITS).forEach(function (k) {
      if (L.SUITS[k].beats === suit) found = k;
    });
    return found;
  }
  function render() {
    var foe = L.FOES[S.duel];
    $('score').textContent = S.score;
    $('best').textContent = Math.max(S.best, S.score);
    $('duel-label').textContent = 'DUEL ' + (S.duel + 1) + ' OF 5 · TURN ' + (S.turn + 1);
    $('foe-name').textContent = foe.name;
    $('foe-title').textContent = foe.title;
    $('foe-taunt').textContent = '\u201C' + foe.taunt + '\u201D';
    $('foe-portrait').style.background =
      'radial-gradient(circle at 50% 32%,#fff6da,' + foe.hue + ' 58%,#1a1440)';
    $('foe-portrait').style.borderColor = foe.hue;
    $('foe-face').innerHTML = '<svg viewBox="0 0 100 96" aria-hidden="true">' +
      FOE_ART[S.duel] + '</svg>';
    $('foe-hpfill').style.width = (100 * S.foeHp / S.foeMaxHp) + '%';
    $('foe-hptext').textContent = 'FOE LIFE ' + S.foeHp + ' / ' + S.foeMaxHp;
    $('player-hpfill').style.width = (100 * S.playerHp / S.playerMaxHp) + '%';
    $('player-hptext').textContent = 'YOUR LIFE ' + S.playerHp + ' / ' + S.playerMaxHp;
    $('deck-count').textContent = S.deck.length;
    $('discard-count').textContent = S.discard.length;
    $('turn-label').textContent = 'Turn ' + (S.turn + 1) +
      ' · foe energy ' + foeEnergy();
    $('streak').innerHTML = '<span class="momentum">MOMENTUM ' +
      '\u25C6'.repeat(S.momentum) + '\u25C7'.repeat(3 - S.momentum) +
      (S.momentum ? ' +' + (S.momentum * 2) + ' atk if this line earns a bonus'
                  : ' — earn a bonus to start the chain') + '</span><br>' +
      (S.bonusesEarned
        ? S.bonusesEarned + ' line bonuses earned this run.'
        : 'No line bonuses yet — shape your line!');

    var intent = L.SUITS[S.intentSuit];
    $('intent-suit').textContent = intent.glyph;
    $('intent-suit').style.color = intent.color;
    $('intent').style.borderColor = intent.color;
    $('intent-name').textContent = intent.name.toUpperCase();
    $('intent-hint').textContent = 'Lead ' +
      L.SUITS[counterSuit(S.intentSuit)].name.toUpperCase() +
      ' to strike first (+4)';

    var fh = $('foe-hand'); fh.innerHTML = '';
    S.foeHand.forEach(function (id) {
      fh.appendChild(cardEl(L.BY_ID[id], { small: true }));
    });

    var q = $('queue'); q.innerHTML = '';
    var qc = queueCards();
    for (var i = 0; i < 3; i++) {
      if (qc[i]) {
        var el = cardEl(qc[i], { small: true, queued: true, order: i + 1 });
        (function (pos) {
          el.style.cursor = 'pointer';
          el.onclick = function () { unqueue(pos); };
        })(i);
        q.appendChild(el);
      } else {
        var slot = document.createElement('div');
        slot.className = 'slot';
        slot.innerHTML = '<b>' + (i + 1) + '</b>' +
          (i === 0 ? 'lead card<br>beats intent?' :
           i === 1 ? 'second card' : 'third card<br>shape pays');
        q.appendChild(slot);
      }
    }

    var energy = playerEnergy(), spent = queueCost();
    $('energy-pips').textContent =
      '\u25CF'.repeat(Math.max(0, energy - spent)) +
      '\u25CB'.repeat(Math.min(energy, spent));
    $('energy-text').textContent = (energy - spent) + ' / ' + energy;
    var prev = L.scoreLine(qc, S.intentSuit, S.momentum);
    var chipNames = ['Rising', 'Falling', 'Flush', 'Three Skies',
                     'First Strike', 'Momentum'];
    var chips = chipNames.map(function (n) {
      var lit = prev.bonuses.some(function (b) { return b.name.indexOf(n) >= 0; });
      return '<span class="chip' + (lit ? ' lit' : '') + '">' + n + '</span>';
    }).join('');
    if (!qc.length) {
      $('preview-body').innerHTML = '<div class="chips">' + chips + '</div>' +
        'Queue 3 cards in striking order.<br>Rising 1-2-3 &middot; Flush one suit<br>' +
        'lead beats intent = First Strike<br>chain bonuses for Momentum.';
    } else {
      var lines = ['<div class="chips">' + chips + '</div>',
        '<b class="totals">&#9876; ' + prev.atk + ' ATK &middot; ' +
        prev.guard + ' GRD</b>' +
        (prev.heal ? ' <span class="bonus">+' + prev.heal + 'HP</span>' : '') +
        (prev.draw ? ' &middot; <span class="bonus">DRAW ' + prev.draw + '</span>' : '')];
      var short = prev.bonuses.map(function (b) {
        return '<span class="bonus">' + b.name + '</span>';
      });
      for (var bi = 0; bi < short.length; bi += 2) {
        lines.push(short.slice(bi, bi + 2).join(' &middot; '));
      }
      if (qc.length < 3) lines.push('Add ' + (3 - qc.length) +
        ' more for shape bonuses.' +
        (S.momentum && !prev.shapeBonuses
          ? ' <span class="warn">Releasing now breaks Momentum!</span>' : ''));
      else if (!prev.shapeBonuses) lines.push(
        '<span class="warn">No bonus — Momentum chain breaks!</span>');
      $('preview-body').innerHTML = lines.join('<br>');
    }

    var hand = $('hand'); hand.innerHTML = '';
    S.hand.forEach(function (id, idx) {
      var card = L.BY_ID[id];
      var pos = S.queue.indexOf(idx);
      var afford = pos >= 0 || (S.queue.length < 3 &&
        spent + card.cost <= energy);
      var el = cardEl(card, { queued: pos >= 0, order: pos >= 0 ? pos + 1 : 0,
        dim: !afford });
      el.onclick = function () { toggleCard(idx); };
      hand.appendChild(el);
    });
    $('resolve').disabled = busy || !S.queue.length;
    $('undo').disabled = busy || !S.queue.length;
    $('pass').disabled = busy;
  }

  function floater(text, x, y, cls) {
    var f = document.createElement('div');
    f.className = 'floater ' + (cls || '');
    f.textContent = text;
    f.style.left = x + 'px'; f.style.top = y + 'px';
    $('floaters').appendChild(f);
    setTimeout(function () { f.remove(); }, 1550);
  }

  /* ---------------- play ---------------- */
  function toggleCard(idx) {
    if (busy) return;
    var pos = S.queue.indexOf(idx);
    if (pos >= 0) { S.queue.splice(pos, 1); sfx.unpick(); }
    else {
      if (S.queue.length >= 3) { log('A line holds three cards. Release it, or undo.'); return; }
      if (queueCost() + L.BY_ID[S.hand[idx]].cost > playerEnergy()) {
        log('Not enough energy for that card in this line.'); return;
      }
      S.queue.push(idx); sfx.pick(S.queue.length);
    }
    render();
  }
  function unqueue(pos) {
    if (busy) return;
    S.queue.splice(pos, 1); sfx.unpick(); render();
  }

  function resolveTurn(hold) {
    if (busy) return;
    busy = true;
    var pIdx = hold ? [] : S.queue.slice();
    var pCards = pIdx.map(function (i) { return L.BY_ID[S.hand[i]]; });
    var fCards = S.foePlan.map(function (i) { return L.BY_ID[S.foeHand[i]]; });
    if (hold) S.playerGuard += 3;
    var r = L.resolveExchange(pCards, fCards, {
      playerHp: S.playerHp, playerMaxHp: S.playerMaxHp,
      foeHp: S.foeHp, foeMaxHp: S.foeMaxHp,
      playerGuard: S.playerGuard, foeGuard: S.foeGuard,
      momentum: S.momentum, foeMomentum: S.foeMomentum
    });
    S.playerGuard = 0; S.foeGuard = 0;
    S.playerHp = r.playerHp; S.foeHp = r.foeHp;
    S.score += r.scoreGain;
    S.bonusesEarned += r.player.shapeBonuses;
    S.momentum = hold ? 0 : r.player.nextMomentum;
    S.foeMomentum = r.foe.nextMomentum;
    S.bestChain = Math.max(S.bestChain, S.momentum);
    S.lastPlayerAtk = r.player.atk;
    S.turns++;

    var names = pCards.map(function (c) { return c.name; }).join(' \u2192 ') || 'a held breath';
    var fnames = fCards.map(function (c) { return c.name; }).join(' \u2192 ');
    var bonusText = r.player.bonuses.map(function (b) { return b.name; }).join(' + ');
    log('Your line: ' + names + (bonusText ? '  [' + bonusText + ']' : '') +
      ' — dealt ' + r.toFoe + ', took ' + r.toPlayer + '. Foe: ' + fnames + '.');

    if (r.toFoe) { sfx.strike(); floater('-' + r.toFoe, 300, 120, 'hurt');
      $('foe-portrait').classList.add('shake'); }
    if (r.player.bonuses.length) { sfx.bonus();
      floater(bonusText + '!', 470, 300, ''); }
    if (r.toPlayer) { sfx.hurt(); floater('-' + r.toPlayer, 1010, 430, 'hurt'); }
    if (r.player.heal) { sfx.heal(); floater('+' + r.player.heal, 1030, 380, 'heal'); }
    setTimeout(function () { $('foe-portrait').classList.remove('shake'); }, 500);

    // discard played, refill, foe reads your line for next turn
    S.lastPlayerSuits = pCards.map(function (c) { return c.suit; });
    pIdx.slice().sort(function (a, b) { return b - a; }).forEach(function (i) {
      S.discard.push(S.hand.splice(i, 1)[0]);
    });
    S.foePlan.slice().sort(function (a, b) { return b - a; }).forEach(function (i) {
      S.foeDiscard.push(S.foeHand.splice(i, 1)[0]);
    });
    S.queue = [];
    draw(S, 'hand', 'deck', 'discard', 5 - S.hand.length + r.player.draw + (hold ? 1 : 0));
    while (S.hand.length > 7) S.discard.push(S.hand.pop());
    draw(S, 'foeHand', 'foeDeck', 'foeDiscard', 5 - S.foeHand.length);
    S.turn++;
    planFoe();
    render();

    setTimeout(function () {
      busy = false;
      if (S.foeHp <= 0) duelWon();
      else if (S.playerHp <= 0) runLost();
      else render();
    }, shot ? 0 : 650);
  }

  function duelWon() {
    var foe = L.FOES[S.duel];
    S.score += 300 + S.duel * 150;
    sfx.win();
    if (S.duel >= L.FOES.length - 1) return runWon();
    var pool = L.shuffled(L.CARDS.map(function (c) { return c.id; })
      .filter(function (id) { return L.BY_ID[id].cost >= 2; }), rng);
    var picks = pool.slice(0, 3);
    S.playerHp = Math.min(S.playerMaxHp, S.playerHp + 18);
    showOverlay(
      '<div class="kicker">' + foe.title.toUpperCase() + ' — WON</div>' +
      '<h1 class="title" style="font-size:64px">The line <span class="ember">holds.</span></h1>' +
      '<div class="tagline">' + foe.name + ' bows out. You mend +18 life (now ' +
        S.playerHp + ' / ' + S.playerMaxHp + '). Score ' + S.score +
        '.<br>Take one card into your deck for the next duel:</div>' +
      '<div class="reward-row" id="reward-row"></div>' +
      '<div class="keys">Click a card, or press 1-3. The next foe has read every line you played.</div>');
    var row = $('reward-row');
    S.rewardPicks = picks;
    picks.forEach(function (id) {
      var el = cardEl(L.BY_ID[id], {});
      el.onclick = function () {
        S.rewardPicks = null;
        S.deckIds.push(id); sfx.bonus(); hideOverlay(); startDuel(S.duel + 1);
      };
      row.appendChild(el);
    });
    render();
  }

  function endStats() {
    if (S.score > S.best) {
      S.best = S.score;
      try { localStorage.setItem('emberline-best', String(S.best)); } catch (e) {}
    }
    return '<div class="end-stats">' +
      '<div class="end-stat"><div class="v">' + S.score + '</div><div class="k">FINAL SCORE</div></div>' +
      '<div class="end-stat"><div class="v">' + (S.duel + 1) + ' / 5</div><div class="k">DUELS REACHED</div></div>' +
      '<div class="end-stat"><div class="v">' + S.bonusesEarned + '</div><div class="k">LINE BONUSES</div></div>' +
      '<div class="end-stat"><div class="v">' + (S.bestChain || 0) + ' / 3</div><div class="k">BEST MOMENTUM</div></div>' +
      '<div class="end-stat"><div class="v">' + S.best + '</div><div class="k">BEST SCORE</div></div></div>';
  }
  function endLadder(felledAt) {
    return '<div class="end-ladder">' + L.FOES.map(function (f, i) {
      var cls = i === felledAt ? 'felled' : (i < S.duel || felledAt < 0)
        ? 'beaten' : 'waiting';
      var mark = cls === 'beaten' ? '&#10003; ' : cls === 'felled' ? '&#10007; ' : '';
      return '<span class="rung ' + cls + '">' + mark +
        f.name.split(',')[0] + '</span>';
    }).join('<span class="rung-arrow">&#8594;</span>') + '</div>';
  }
  function runWon() {
    sfx.win();
    showOverlay(
      '<div class="rays"></div>' +
      '<div class="kicker">&#9733; ALL FIVE DUELISTS BEATEN &#9733;</div>' +
      '<h1 class="title victory-title">VICTORY</h1>' +
      '<div class="fan fan-small" id="win-fan"></div>' +
      '<div class="tagline">Aurora lowers her lantern. The sky writes your line in light:<br>' +
      'order, read and answered, all the way up.</div>' + endLadder(-1) + endStats() +
      '<button class="big-btn" id="again">DUEL AGAIN</button>' +
      '<div class="keys">Enter — play again &middot; M — mute</div>');
    $('again').onclick = function () { hideOverlay(); newRun(); };
    ['thornprick', 'vine', 'grove'].forEach(function (id, i) {
      $('win-fan').appendChild(cardEl(L.BY_ID[id],
        { small: true, queued: true, order: i + 1 }));
    });
    render();
  }
  function runLost() {
    sfx.lose();
    showOverlay(
      '<div class="rays cool"></div>' +
      '<div class="kicker">YOUR LIFE REACHES ZERO IN ' +
        L.FOES[S.duel].title.toUpperCase() + '</div>' +
      '<h1 class="title defeat-title">DEFEAT</h1>' +
      '<div class="broken-line"><span>1</span><i></i><span>2</span><i class="snapped"></i><span class="dim">3</span></div>' +
      '<div class="tagline">' + L.FOES[S.duel].name +
      ' read your line one turn too well.<br>Change the shape — rising, falling, flush — and the sky answers differently.</div>' +
      endLadder(S.duel) + endStats() +
      '<button class="big-btn" id="again">TRY THE LINE AGAIN</button>' +
      '<div class="keys">Enter — play again &middot; M — mute</div>');
    $('again').onclick = function () { hideOverlay(); newRun(); };
    render();
  }

  /* ---------------- screens ---------------- */
  function showOverlay(html) {
    var o = $('overlay');
    o.innerHTML = '<div class="panel">' + html + '</div>';
    o.classList.add('show');
  }
  function hideOverlay() { $('overlay').classList.remove('show'); }
  function fanCards(ids) {
    return '<div class="fan" id="fan"></div>';
  }
  function titleScreen() {
    showOverlay(
      '<div class="kicker">A CARD DUEL WHERE ORDER IS THE WEAPON</div>' +
      '<h1 class="title">EMBER<span class="ember">LINE</span> DUEL</h1>' +
      '<div class="tagline">Queue three cards in a line. Shape it, lead it, ' +
      'and out-read five sky duelists who learn your lines.</div>' +
      fanCards() +
      '<div class="ladder">' + L.FOES.map(function (f, i) {
        return '<span class="rung" style="border-color:' + f.hue + '">' +
          (i + 1) + ' &middot; ' + f.name.split(',')[0] + '</span>';
      }).join('<span class="rung-arrow">&#8594;</span>') + '</div>' +
      '<div class="features">' +
      '<div class="feature"><span class="fic">&#8599; 1-2-3</span>' +
      '<b>SHAPE THE LINE</b><br>Rising costs, a falling guard wall, a one-suit ' +
      'flush, three skies — the order you click is the combo.</div>' +
      '<div class="feature"><span class="fic">&#128065; &#9876;</span>' +
      '<b>READ THE INTENT</b><br>Both hands face up; the foe telegraphs its ' +
      'lead suit. Beat it with yours for First Strike.</div>' +
      '<div class="feature"><span class="fic">&#9670;&#9670;&#9670;</span>' +
      '<b>CHAIN THE MOMENTUM</b><br>Bonus lines back to back build Momentum ' +
      '(+2 attack a stack) — but foes counter your last line. Draft after each win.</div>' +
      '</div>' +
      '<button class="big-btn" id="start">BEGIN THE DUELS</button>' +
      '<div class="keys">Mouse or keys 1-7 queue cards &middot; Enter releases the line ' +
      '&middot; Backspace undo &middot; H help &middot; M mute</div>');
    var fan = $('fan');
    ['emberfox', 'pyre', 'grove', 'leviathan', 'nova'].forEach(function (id) {
      fan.appendChild(cardEl(L.BY_ID[id], {}));
    });
    $('start').onclick = function () { sfx.bonus(); hideOverlay(); newRun(); };
  }
  function helpScreen() {
    showOverlay(
      '<div class="kicker">HOW TO PLAY</div>' +
      '<h1 class="title" style="font-size:60px">Write the <span class="ember">line</span></h1>' +
      '<div class="features" style="flex-direction:column;align-items:center">' +
      '<div class="feature" style="width:760px"><b>YOUR TURN</b> — click up to 3 cards ' +
      'from your hand, in striking order, within your energy (grows each turn). ' +
      'Press RELEASE THE LINE. Attack is stopped by the other side\u2019s guard; ' +
      'the rest cuts life. Mend heals, draw refills your hand.</div>' +
      '<div class="feature" style="width:760px"><b>SHAPE BONUSES</b> — Rising Line ' +
      '(costs ascend) +6 attack. Falling Line (costs descend) +7 guard. Flush ' +
      '(3 of one suit) +6 attack, +2 mend. Three Skies (all suits differ) draw 1. ' +
      'First Strike: your lead suit beats the foe intent — Ember beats Thorn, ' +
      'Thorn beats Tide, Tide beats Ember, Star beats all — +4 attack and halves foe guard. ' +
      'Momentum: a bonus line feeds the chain (+1 stack, max 3); each stack carried ' +
      'into your next bonus line adds +2 attack. A bonus-free line or holding breaks it. ' +
      'If both duelists fall in one exchange, the foe falls first and you take the duel.</div>' +
      '<div class="feature" style="width:760px"><b>THE GAUNTLET</b> — five duelists, ' +
      'each smarter and tougher (the Pyre Twins burn hotter). They counter your previous line, ' +
      'so vary your shapes. After each win: mend 18 and draft 1 of 3 cards. ' +
      'Beat Aurora to win; fall to zero life and the run ends.</div></div>' +
      '<button class="big-btn" id="close-help">BACK TO THE TABLE</button>');
    $('close-help').onclick = function () {
      hideOverlay(); if (!S) titleScreen();
    };
  }

  /* ---------------- screenshot staging ---------------- */
  function stageShot() {
    newRun();
    if (shot === 'title') { titleScreen(); return; }
    if (shot === 'table') {
      // Mid-duel vs Captain Undertow, a Rising Line half-queued.
      S.duel = 2; S.score = 1240; S.bonusesEarned = 5; S.turns = 9;
      startDuel(2);
      S.playerHp = 31; S.foeHp = 27; S.turn = 2; S.momentum = 2; S.bestChain = 2;
      S.hand = ['thornprick', 'vine', 'grove', 'comet', 'spring', 'emberfox'];
      S.foeHand = ['splash', 'briar', 'pyre', 'leviathan', 'current'];
      S.intentSuit = 'tide'; S.queue = [0, 1, 2];
      S.deck = S.deck.slice(0, 9); S.discard = ['cinder', 'mist', 'sap'];
      log('Rising Thorn Flush leads into Tide: First Strike + Momentum x2. ' +
        'Release the line — but Captain Undertow is already reading it.');
      render(); return;
    }
    if (shot === 'win') {
      S.duel = 4; S.score = 4860; S.bonusesEarned = 17; S.playerHp = 23; S.bestChain = 3;
      S.foeHp = 0; S.foeMaxHp = L.FOES[4].hp; S.turn = 6; runWon();
      log('Aurora bows. The final line still glows over the table.'); return;
    }
    if (shot === 'loss') {
      S.duel = 3; S.score = 2180; S.bonusesEarned = 8; S.playerHp = 0; S.bestChain = 2; S.foeHp = 18; S.foeMaxHp = L.FOES[3].hp;
      S.turn = 4; runLost();
      log('The Pyre Twins read your last line and answer it in full.'); return;
    }
    titleScreen();
  }

  /* ---------------- input ---------------- */
  $('resolve').onclick = function () { resolveTurn(false); };
  $('pass').onclick = function () { resolveTurn(true); };
  $('undo').onclick = function () { unqueue(S.queue.length - 1); };
  $('mute').onclick = function () {
    muted = !muted;
    $('mute').textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  };
  $('help-btn').onclick = function () {
    if (!$('overlay').classList.contains('show')) helpScreen();
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'm' || e.key === 'M') { $('mute').click(); return; }
    if (e.key === 'h' || e.key === 'H') {
      if (!$('overlay').classList.contains('show')) helpScreen();
      return;
    }
    if ($('overlay').classList.contains('show')) {
      if (S && S.rewardPicks && e.key >= '1' && e.key <= '3') {
        var cards = document.querySelectorAll('#reward-row .card');
        var pick = cards[Number(e.key) - 1];
        if (pick) pick.click();
        return;
      }
      if (e.key === 'Enter') {
        var b = $('start') || $('again') || $('close-help');
        if (b) b.click();
      }
      return;
    }
    if (!S || busy) return;
    if (e.key >= '1' && e.key <= '7') {
      var idx = Number(e.key) - 1;
      if (idx < S.hand.length) toggleCard(idx);
    } else if (e.key === 'Enter') resolveTurn(false);
    else if (e.key === 'Backspace') { e.preventDefault(); unqueue(S.queue.length - 1); }
    else if (e.key === ' ') { e.preventDefault(); resolveTurn(true); }
  });

  paintSky(4000);
  if (shot) stageShot(); else { newRun(); titleScreen(); }
})();
