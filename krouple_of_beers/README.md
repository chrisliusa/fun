# Krouple of Beers

Krillion, a couple of beers, and a couple. The name is all three.
A rarity-guessing bar game for two. Name an answer to each prompt; the rarer it is,
the further down the bar your pint slides and the more ABV it adds to your tab.

| Tier | Beer | ABV added | Lands at |
|---|---|---|---|
| Plankton | Bud Light | +0.2% | handle 1 |
| Schooler | Lion Lager | +0.6% | handle 5 |
| Rare | Bells Two Hearted | +1.2% | handle 10 |
| Deep Cut | Maine Lunch | +1.7% | handle 20 |
| One in a Krillion | Heady Topper | +2.0% | the can at the end |
| Ours | Pookie Beer | +3.0% | off the end of the bar |

The bar opens on a back bar of bottles with no tiers in view; the ranked taps start off-screen to the right.

Seven Heady Toppers = 14.0%, the top of the glass. Only Pookie answers can push past it.

- 7 rounds per game, 25 seconds each (round 7 is "Last call"; the results screen is "Closing the tab"), picked from the 9 prompts in `answers.js`.
  "Open a tab" gives the same 7 for everyone that day; "Random flight" shuffles.
- Wrong answers can be retried until time runs out. Small typos are forgiven.

## Editing the answers

Everything lives in `answers.js`. Each prompt has `bud`, `lion`, `two`, `lunch` lists,
one `heady` answer, and a `pookie` list. Write aliases after a `|`:
`"Katz's Delicatessen|katz|katzs"`. Pookie beats every other tier, even when the same
answer appears elsewhere. To add a prompt, copy a block and give it a new `id`.

Open `index.html` in a browser to play (keep `answers.js` beside it).
