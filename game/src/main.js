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
  function cardEl(card, opts) {
    opts = opts || {};
    var suit = L.SUITS[card.suit];
    var el = document.createElement('div');
    el.className = 'card' + (opts.small ? ' small' : '') +
      (opts.queued ? ' queued' : '') + (opts.dim ? ' unaffordable' : '');
    var stats = '';
    if (card.atk) stats += '<span class="atk">ATK ' + card.atk + '</span>';
    if (card.guard) stats += '<span class="grd">GRD ' + card.guard + '</span>';
    if (card.heal) stats += '<span class="hel">+HP ' + card.heal + '</span>';
    if (card.draw) stats += '<span class="drw">DRAW ' + card.draw + '</span>';
    el.innerHTML =
      '<div class="cost">' + card.cost + '</div>' +
      (opts.order ? '<div class="order">' + opts.order + '</div>' : '') +
      '<div class="suitband" style="background:' + SUIT_BG[card.suit] + '">' +
        suit.glyph + ' ' + suit.name.toUpperCase() + '</div>' +
      '<div class="art" style="background:' + SUIT_BG[card.suit] + '">' +
        suit.glyph + '</div>' +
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
      best: storedBest()
    };
    startDuel(0);
  }
  function startDuel(idx) {
    var foe = L.FOES[idx];
    S.duel = idx; S.turn = 0; S.queue = []; S.lastPlayerSuits = [];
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
      foeHp: S.foeHp, foeMaxHp: S.foeMaxHp, playerHp: S.playerHp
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
    $('foe-hpfill').style.width = (100 * S.foeHp / S.foeMaxHp) + '%';
    $('foe-hptext').textContent = 'FOE LIFE ' + S.foeHp + ' / ' + S.foeMaxHp;
    $('player-hpfill').style.width = (100 * S.playerHp / S.playerMaxHp) + '%';
    $('player-hptext').textContent = 'YOUR LIFE ' + S.playerHp + ' / ' + S.playerMaxHp;
    $('deck-count').textContent = S.deck.length;
    $('discard-count').textContent = S.discard.length;
    $('turn-label').textContent = 'Turn ' + (S.turn + 1) +
      ' · foe energy ' + foeEnergy();
    $('streak').textContent = S.bonusesEarned
      ? S.bonusesEarned + ' line bonus' + (S.bonusesEarned > 1 ? 'es' : '') +
        ' earned this run — keep the shapes coming.'
      : 'No line bonuses yet — shape your line!';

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
    var prev = L.scoreLine(qc, S.intentSuit);
    if (!qc.length) {
      $('preview-body').innerHTML =
        'Queue up to 3 cards.<br><span class="bonus">Rising Line</span> costs 1-2-3: +6 atk<br>' +
        '<span class="bonus">Flush</span> one suit x3: +6 atk<br>' +
        '<span class="bonus">First Strike</span> lead beats intent: +4';
    } else {
      var lines = ['ATK ' + prev.atk + ' attack &middot; GRD ' + prev.guard +
        ' guard' + (prev.heal ? ' &middot; MEND ' + prev.heal : '') +
        (prev.draw ? ' &middot; DRAW ' + prev.draw : '')];
      prev.bonuses.forEach(function (b) {
        lines.push('<span class="bonus">' + b.name + '</span> ' + b.detail);
      });
      if (qc.length < 3) lines.push('Add ' + (3 - qc.length) +
        ' more for shape bonuses.');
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
      playerGuard: S.playerGuard, foeGuard: S.foeGuard
    });
    S.playerGuard = 0; S.foeGuard = 0;
    S.playerHp = r.playerHp; S.foeHp = r.foeHp;
    S.score += r.scoreGain;
    S.bonusesEarned += r.player.bonuses.length;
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
    S.playerHp = Math.min(S.playerMaxHp, S.playerHp + 16);
    showOverlay(
      '<div class="kicker">' + foe.title.toUpperCase() + ' — WON</div>' +
      '<h1 class="title" style="font-size:64px">The line <span class="ember">holds.</span></h1>' +
      '<div class="tagline">' + foe.name + ' bows out. You mend +16 life (now ' +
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
      '<div class="end-stat"><div class="v">' + S.best + '</div><div class="k">BEST SCORE</div></div></div>';
  }
  function runWon() {
    sfx.win();
    showOverlay(
      '<div class="kicker">ALL FIVE DUELISTS BEATEN</div>' +
      '<h1 class="title">VICTORY</h1>' +
      '<div class="tagline">Aurora lowers her lantern. The sky writes your line in light:<br>' +
      'order, read and answered, all the way up.</div>' + endStats() +
      '<button class="big-btn" id="again">DUEL AGAIN</button>' +
      '<div class="keys">Enter — play again &middot; M — mute</div>');
    $('again').onclick = function () { hideOverlay(); newRun(); };
    render();
  }
  function runLost() {
    sfx.lose();
    showOverlay(
      '<div class="kicker">YOUR LIFE REACHES ZERO IN ' +
        L.FOES[S.duel].title.toUpperCase() + '</div>' +
      '<h1 class="title">DEFEAT</h1>' +
      '<div class="tagline">' + L.FOES[S.duel].name +
      ' read your line one turn too well.<br>Change the shape — rising, falling, flush — and the sky answers differently.</div>' +
      endStats() +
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
      '<div class="features">' +
      '<div class="feature"><b>SHAPE THE LINE</b><br>Rising costs 1-2-3, a falling ' +
      'guard wall, a one-suit flush, three skies — the order you click is the combo.</div>' +
      '<div class="feature"><b>READ THE INTENT</b><br>Both hands lie face up and the ' +
      'foe telegraphs its lead suit. Beat it with yours for First Strike.</div>' +
      '<div class="feature"><b>THEY READ YOU BACK</b><br>Each foe counters the line ' +
      'you played last turn. Win five duels, draft a card after each, keep your life.</div>' +
      '</div>' +
      '<button class="big-btn" id="start">BEGIN THE DUELS</button>' +
      '<div class="keys">Mouse or keys 1-7 queue cards &middot; Enter releases the line ' +
      '&middot; Backspace undo &middot; H help &middot; M mute</div>');
    var fan = $('fan');
    ['pyre', 'grove', 'leviathan', 'nova'].forEach(function (id) {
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
      'Thorn beats Tide, Tide beats Ember, Star beats all — +4 attack and halves foe guard.</div>' +
      '<div class="feature" style="width:760px"><b>THE GAUNTLET</b> — five duelists, ' +
      'each smarter, tougher and richer in energy. They counter your previous line, ' +
      'so vary your shapes. After each win: mend 16 and draft 1 of 3 cards. ' +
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
      S.playerHp = 31; S.foeHp = 27; S.turn = 2;
      S.hand = ['spark', 'flare', 'pyre', 'briar', 'comet', 'spring'];
      S.foeHand = ['splash', 'wave', 'mist', 'leviathan', 'current'];
      S.intentSuit = 'tide'; S.queue = [0, 1];
      S.deck = S.deck.slice(0, 9); S.discard = ['cinder', 'mist', 'sap'];
      log('Your line is rising: Spark Dart \u2192 Flare Lance \u2192 ?  ' +
        'Lead Ember is read by Tide — finish the shape or change the lead.');
      render(); return;
    }
    if (shot === 'win') {
      S.duel = 4; S.score = 4860; S.bonusesEarned = 17; S.playerHp = 23;
      S.foeHp = 0; S.foeMaxHp = L.FOES[4].hp; S.turn = 6; runWon();
      log('Aurora bows. The final line still glows over the table.'); return;
    }
    if (shot === 'loss') {
      S.duel = 3; S.score = 2180; S.bonusesEarned = 8; S.playerHp = 0; S.foeHp = 18; S.foeMaxHp = L.FOES[3].hp;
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
