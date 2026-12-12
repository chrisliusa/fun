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
the longer the slide. The taps run out at the Heady Topper can; past it the bar keeps going to Pookie's
corner, where the pint lands in front of a guy sitting at the bar, turns into a beer mug, and he asks
"Would you like a beer in a mug?"

Sound effects are synthesized in the browser (no audio files): the slide, the tap, the pour, the can
cracking open, a ting that gets longer for deeper levels, a ka-ching when you close the tab. The speaker
button in the header mutes them, and the choice is remembered.

Seven Heady Toppers = 14.0%, the top of the glass. Only Pookie answers can push past it.

- 7 rounds per game, 25 seconds each (round 7 is "Last call"; the results screen is "Closing the tab"), picked from the 15 prompts in `answers.js`:
  NYC restaurants and bars, places in the USA, TV since 2016, Francophone countries, coed rec sports,
  Emma Stone movies, soccer teams, French slang, universities in the USA, France and the UK, karaoke songs, airport codes, pet names, wine varieties, types of cheese and things you do every day.
- Every "Open a tab" deals a fresh random 7.
- Wrong answers can be retried until time runs out. Small typos are forgiven.

## Editing the answers

Everything lives in `answers.js`. Each prompt has `bud`, `lion`, `two`, `lunch` lists,
one `heady` answer, and a `pookie` list. Write aliases after a `|`:
`"Katz's Delicatessen|katz|katzs"`. Pookie beats every other tier, even when the same
answer appears elsewhere. To add a prompt, copy a block and give it a new `id`.

Open `index.html` in a browser to play (keep `answers.js` beside it).

## Playing it on the web

The game is two static files (`index.html` and `answers.js`), so any static host works.
With GitHub Pages on this repo (Settings → Pages → Deploy from a branch → this branch, `/ (root)`),
it is served at `https://chrisliusa.github.io/fun/krouple_of_beers/`.
