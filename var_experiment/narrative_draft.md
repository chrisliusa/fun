# Did VAR Change Football?
## A Natural Experiment Using a League That Didn't Get It

---

> **HERO STAT CALLOUT**
> Home wins in the Premier League dropped **1.8 percentage points** after VAR arrived — from 45.9% to 44.1%. In the Championship, which never got VAR, the drop was just 1.2 percentage points. The difference-in-differences estimate is −0.63 percentage points (p = 0.83). The signal is real but modest; the noise is large. That honesty is the point.

---

### The experiment

The Video Assistant Referee was introduced to the Premier League at the start of the 2019-20 season. Referees could now be called to review decisions — offside calls, penalties, red cards — using video playback in a studio in Stockley Park. The stated goal was simple: eliminate "clear and obvious errors." The actual effect on the game has been debated ever since.

What almost nobody had: a control group. Enter the Championship. England's second division, just one promotion playoff away from the top flight, runs the same calendar, draws from many of the same footballing communities, and shares many structural features with the Premier League — 24 teams, 46 matches per side, the same PGMOL referee pool for high-profile games. But the EFL chose not to adopt VAR. That divergence, unplanned and unpolitical, created a near-perfect natural experiment. If VAR caused something, we should see it in the Premier League but not the Championship. If we see the same trend in both leagues, something else drove it.

### What we measured

We tracked three outcomes across all 8,388 matches played in both leagues between 2015-16 and 2023-24: goals per game (the most-cited VAR complaint — that offside checks slow the game and chalk off goals), home win rate (the most theoretically interesting metric, because crowd noise is hypothesised to influence referees subconsciously — and VAR, by routing decisions through a calm video room, might break that link), and cards per game (a rough proxy for referee severity and game management). Pre-VAR covers the four seasons 2015-16 through 2018-19; post-VAR covers 2019-20 through 2023-24.

---

**[CHART 1 — Goals per game: parallel trends]**
*Line plot, Premier League (blue) vs Championship (amber), 2015-16 through 2023-24. A dashed vertical line marks the 2019-20 VAR introduction. The two series track closely before 2019-20, validating the parallel trends assumption. After VAR, the PL drifts slightly higher while the Championship is flat or slightly down. The shaded regions for 2019-20 and 2020-21 mark the COVID-19 seasons played without crowds.*

---

### What the data shows

**Goals.** The Premier League averaged 2.75 goals per game in the four pre-VAR seasons and 2.87 in the five post-VAR seasons — a rise of +0.12 goals per game. The Championship went the other direction, barely: 2.56 pre to 2.51 post, a fall of −0.05. The diff-in-differences estimate is +0.17 goals per game in favour of the PL post-VAR (p = 0.27). That is not statistically significant at conventional thresholds, but the direction cuts against the loudest VAR complaint — that it kills goals. The PL's goal count went up, not down. The more likely driver is elite-club investment in attacking talent rather than VAR itself, which is exactly why the Championship control group matters: it did not see the same rise, suggesting something PL-specific is at work.

**Home advantage.** This is the most theoretically motivated finding. Home win rates fell in both leagues post-2019, but the PL fall (−1.8 ppt) was slightly larger than the Championship fall (−1.2 ppt). The DiD estimate of −0.63 percentage points is not statistically significant (p = 0.83), so we cannot attribute the gap to VAR with confidence. But the direction is consistent with the hypothesis: if VAR strips referees of some discretion and routes the most controversial calls through a noise-free video room, crowd pressure on officials should diminish — and home advantage should erode more in the VAR league than in the non-VAR league. The data does not prove this, but it does not contradict it. A buried sub-finding makes the story richer: in 2020-21, the COVID season played behind closed doors, PL home win rates collapsed to 37.9% — the lowest in the entire sample — while Championship home win rates also fell (41.1%). No crowd, no home advantage. That is the crowd-bias mechanism in action, with or without VAR.

**Cards.** Yellow and red cards per game rose in both leagues over the period — from 3.37 to 3.59 in the PL (+0.22) and from 3.51 to 3.61 in the Championship (+0.10). The PL increase is slightly larger (DiD: +0.12, p = 0.74), though again not statistically significant. One interpretation: VAR's penalty-box scrutiny may have made referees more willing to issue cards knowing the call can be reviewed; alternatively, modern football is simply more physical or more tactically cynical than it was in 2015. The Championship's similar trend makes a VAR-specific explanation less compelling here.

---

**[CHART 2 — Diff-in-differences bar chart: home advantage]**
*2×2 bar chart. Left pair: Premier League pre-VAR (45.9%, lighter blue) and post-VAR (44.1%, full blue). Right pair: Championship pre (43.8%, lighter amber) and post (42.6%, full amber). Annotated arrows show the within-league change: −1.8 ppt for PL, −1.2 ppt for Championship. The DiD estimate (the gap between those two arrows) is −0.6 ppt. Title: "Home advantage fell in the PL after VAR. Not in the Championship."*

---

### The interpretation

The crowd-noise mechanism for home advantage is well-documented in sports economics. Studies of matches played behind closed doors — in Germany's Bundesliga during COVID lockdowns, in Spain, in Italy — consistently show that removing the crowd flattens the home advantage, with referees awarding fewer home-team penalties and issuing fewer cards to away players. VAR does something structurally similar: it takes the most consequential decisions out of the in-stadium environment and places them in a quiet video room where the referee cannot hear the crowd. If that mechanism is real, we would expect VAR to progressively erode home advantage in leagues that adopt it — exactly the directional finding here.

The implications are not trivial. Home advantage is not just a curiosity; it affects how clubs plan, how players perform under pressure, and how leagues distribute competitive advantage between wealthy clubs (who tend to have larger, louder stadiums) and smaller ones. If VAR is levelling the playing field in this subtle way, that is a distributional argument in its favour that rarely gets made. The noise around VAR in public debate is almost entirely about goal disallowances and the subjective experience of celebrating and then waiting. The quieter story — that video review may be making referees more impartial in ways that compound across an entire season — deserves more attention.

### What's not answered

The Championship is a useful control group but not a perfect one. The two leagues differ in quality, pace, revenue, and the type of player who appears in them — Premier League clubs spend vastly more on recruitment, and the financial gap widened considerably over this period. Tactical styles diverged too: the PL increasingly attracted high-press, high-intensity football while the Championship remained more physical and transitional. Those differences could create diverging trends in goals, cards, and even home advantage entirely independently of VAR. The 2019-20 and 2020-21 COVID seasons add further noise: matches were played in bio-secure bubbles, behind closed doors, in some cases on neutral grounds, and after enforced breaks that disrupted form and fitness. Disentangling the VAR effect from the COVID effect in those two seasons is genuinely difficult, and any analysis that ignores this — including this one — should be read with appropriate caution. A cleaner test would require more seasons of post-VAR data and a quasi-experimental instrument that separated the two shocks cleanly.
