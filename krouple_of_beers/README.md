# Krouple of Beers

Krillion, a couple of beers, and a couple. The name is all three.
A rarity-guessing bar game for two. Name an answer to each prompt; the rarer it is,
the further down the bar your pint slides and the more ABV it adds to your tab.

| Tier | Beer | ABV added |
|---|---|---|
| Plankton | Bud Light | +0.2% |
| Schooler | Lion Lager | +0.6% |
| Rare | Bells Two Hearted | +1.2% |
| Deep Cut | Maine Lunch | +1.7% |
| One in a Krillion | Heady Topper (poured from the can) | +2.0% |
| Ours | Pookie Beer, in Pookie's corner at the very end | +3.0% |

The bar opens on a back bar of bottles with no tiers in view. Each level sits at the end of its own long run of
plain taps (wider than any screen), so you only ever see the level your pint lands on. The deeper the level,
the longer the slide. At the very end is Pookie's corner: string lights, a heart tap, and a second pint
waiting to clink with yours.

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
