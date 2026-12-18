# Emberline Duel — design notes

One idea: in most card battlers, *which* cards you play matters and the
order is decoration. Here order is the weapon. Each turn you queue up to
three cards in striking order within a growing energy budget, and the
shape of the line pays bonuses (rising costs, falling guard wall,
one-suit flush, three skies). Your lead card also duels the foe's
telegraphed intent suit for First Strike.

Both hands are face up — this is an open-information mind game, not a
draw-luck game. The foe AI enumerates every legal line, values attack,
guard, mend and draw, adds a counter-reading bonus for leading with a
suit that beats the suit you led with last turn, turtles when hurt and
takes lethal. Difficulty is five duelists with rising life and AI
sharpness (early foes mix noise into their choices; the Pyre Twins
also burn with +1 energy). Between duels
you mend 18 and draft one of three cards, so your deck — and the shapes it
can write — grows across the run. Life carries over; score rewards
damage, shape bonuses and first strikes.

Momentum chains the shapes together: a bonus line feeds a stack
(max 3), each stack carried into the next bonus line adds +2 attack,
and a bonus-free line breaks the chain. Both sides chain it, and the
foe AI also walls up in proportion to how hard your last line hit.

Balance is checked, not hoped for: `tools/selftest.mjs` simulates 200
full runs of a greedy player against the real AI (106 wins at the
latest check) and asserts the game is winnable but not a walkover,
alongside unit checks that the same three cards in a different order
produce a different outcome and that Momentum pays, caps and breaks
as designed.
