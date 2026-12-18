# Emberline Duel

A card duel where **order is the weapon**, built for the make.fun
best-card-game bounty. You do not just play cards — you queue up to three
of them in a line, in the order they will strike, and the *shape* of that
line pays: costs that rise 1-2-3 hit harder, a falling line guards, three
cards of one suit flush, and a lead suit that beats the foe's telegraphed
intent strikes first. Both hands lie face up on a lantern-lit sky-table,
and every foe reads the line you played last turn and answers it — so a
shape that won once gets countered, and you must keep rewriting your line.

- **Five sky duelists**, each tougher and smarter, some richer in energy:
  Pip the Lantern-Keeper, Sister Briar, Captain Undertow, the Pyre Twins
  and Aurora, Last Duelist. Their AI picks the best legal line it can
  afford, counters your previous lead suit, turtles when hurt and takes
  lethal when it sees it; early foes misplay on purpose.
- **24 original cards** across four suits — Ember, Thorn, Tide and wild
  Star — with readable cost, ATK, GRD, mend and draw on every face.
  Ember beats Thorn, Thorn beats Tide, Tide beats Ember, Star beats all.
- **Shape bonuses:** Rising Line (+6 attack), Falling Line (+7 guard),
  one-suit Flush (+6 attack, +2 mend), Three Skies (draw 1) and
  First Strike (+4 attack, foe guard halved), all previewed live as you
  queue, with the exact numbers before you commit. **Momentum:** bonus
  lines chained turn after turn build stacks (max 3); each stack carried
  into your next bonus line adds +2 attack, and a bonus-free line or
  holding breaks the chain — so you must keep finding shapes while the
  foe counters your last one. Foes chain Momentum too, wall up when
  your last line hit hard, and value their own First Strike.
- **A full run:** 56 life carried across all five duels, energy that
  grows each turn, mend 18 and draft 1 of 3 cards into your deck after
  every win, score for damage, bonuses and first strikes, a victory
  screen under the aurora and a defeat screen that tells you why.
- **Controls:** mouse click (or keys 1-7) queues cards in striking order,
  Enter releases the line, Backspace undoes, Space holds for +3 guard
  and a draw, H help, M mute. Best score persists locally.
- **Presentation:** every one of the 24 cards carries its own drawn
  SVG scene (ember fox, grove titan, leviathan, nova bloom, sky lantern
  and friends) with gold-foil frames on the 3-cost cards, and each of
  the five duelists has a distinct portrait. Aurora ribbons, drifting
  sky lanterns, floating isles and a moon are painted on canvas; every
  sound is synthesized with WebAudio. Static files, zero network
  requests, no external assets. If both duelists fall in one exchange,
  the foe falls first and you take the duel.

Play locally: `node serve.ts` then open http://localhost:8080
(or just open `game/index.html`).
Hand in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
Self-test: `node tools/selftest.mjs` (rules, AI counter-reading, and a
200-run balance simulation of a greedy player against the real foe AI).

Source layout: `game/src/logic.js` (pure rules shared by browser and
self-test: cards, suits, line shapes, foe AI, exchange resolution),
`game/src/main.js` (table, turns, sound, screenshot staging),
`game/style.css`, `game/index.html`.

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/q295273425/emberline-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/q295273425/emberline-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Built for the [make.fun card game bounty](https://make.fun/bounty/best-card-game-20261218-0000).
