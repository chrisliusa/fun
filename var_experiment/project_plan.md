# Project Plan: VAR Natural Experiment

## 1. Thesis

The Premier League's adoption of VAR in 2019-20 — while the Championship continued without it — provides a near-natural experiment to measure VAR's causal effect on goals, home advantage, and cards per game.

---

## 2. Target Audience

- **Primary:** Sports analytics readers and football journalists who want evidence-based takes on VAR's actual impact, not hot takes.
- **Secondary:** Academic economists and sports scientists interested in difference-in-differences applications to real-world policy questions.
- **Tertiary:** Premier League fans and commentators frustrated by (or defensive of) VAR who want data to ground the conversation.

---

## 3. Data Pipeline

1. Download 18 CSV files (9 seasons × 2 leagues: PL and Championship) from football-data.co.uk using `data_collection.py`.
2. Load and concatenate all CSVs, standardising column names and encoding.
3. Filter to valid completed matches (FTR in H/D/A).
4. Compute per-season, per-league aggregates: goals per game, home win rate, draw rate, away win rate, cards per game.
5. Construct diff-in-differences panel: add `is_pl`, `post_var`, and `is_pl × post_var` indicator columns.
6. Run weighted OLS regressions (weighted by number of matches) for each outcome variable using statsmodels.
7. Export season-level metrics to `output/season_metrics.csv` and regression summaries to `output/regression_results.txt`.
8. Generate and save three charts to `output/`.

---

## 4. Chart List

### Chart 1 — Goals Per Game: Parallel Trends
- **File:** `chart1_goals_per_game.png`
- **Type:** Line chart, two series
- **X-axis:** Season (2015-16 through 2023-24)
- **Y-axis:** Average goals per game
- **Colors:** Blue (PL), Amber (Championship)
- **Annotations:** Dashed vertical line at 2019-20 VAR introduction; shaded COVID seasons (2019-20, 2020-21)
- **Story it tells:** Validates the parallel trends assumption (the two leagues moved together before 2019), and shows the PL edging up post-VAR while the Championship stays flat — though the DiD is not statistically significant.

### Chart 2 — Home Win Rate: Parallel Trends
- **File:** `chart2_home_win_rate.png`
- **Type:** Line chart, two series
- **X-axis:** Season (2015-16 through 2023-24)
- **Y-axis:** Home win rate (%)
- **Colors:** Blue (PL), Amber (Championship)
- **Annotations:** Dashed VAR line; COVID season labels noting "no crowd"
- **Story it tells:** Shows the COVID seasons as a natural sub-experiment (no crowd → collapsed home advantage in both leagues), and shows the PL declining slightly more than the Championship post-VAR.

### Chart 3 — Diff-in-Differences: Home Advantage
- **File:** `chart3_did_home_advantage.png`
- **Type:** 2×2 grouped bar chart
- **X-axis:** PL pre / PL post / Championship pre / Championship post
- **Y-axis:** Home win rate (%)
- **Colors:** Blue (PL pre, lighter; PL post, full), Amber (Championship pre, lighter; post, full)
- **Annotations:** Arrows showing within-league change; DiD estimate in subtitle
- **Story it tells:** The visual DiD — PL fell more than Championship — is the central causal claim. The title is the thesis: "Home advantage fell in the PL after VAR. Not in the Championship."

---

## 5. Technical Stack

| Component | Tool |
|---|---|
| Language | Python 3 |
| Data download | `requests` |
| Data processing | `pandas`, `numpy` |
| Regression | `statsmodels` (WLS) |
| Visualisation | `matplotlib` |
| Typography | Inter (Google Fonts, via system fallback) |
| Output formats | PNG (dpi=150), CSV, TXT |
| Data source | football-data.co.uk (free, no API key required) |

---

## 6. Feasibility Rating: 4 / 5

**Strong.** The data is freely available and clean (football-data.co.uk is a reliable, well-maintained source). The diff-in-differences design is well-understood and implementable in an afternoon. The Championship as a control group is a genuinely good natural experiment — same country, same football culture, different treatment status.

**Minor friction points:**
- The Championship and PL are not identical leagues, so the parallel trends assumption is plausible but not airtight.
- COVID seasons (2019-20, 2020-21) create noise in exactly the first two post-treatment observations, which weakens the post-VAR signal.
- Five post-VAR seasons is a short panel for causal inference; confidence intervals will be wide.

---

## 7. Data Gaps / Limitations

- **No penalty data** in the base football-data.co.uk CSV columns (FTHG/FTAG don't distinguish penalty goals; penalty attempts are not recorded in the standard columns).
- **No xG (expected goals):** We measure actual goals, which have more variance than underlying performance metrics. A VAR effect on decision-making might show up more clearly in xG-adjusted measures.
- **Championship quality drift:** The Championship's promoted/relegated clubs change every year, potentially changing the average quality and style of play independently of VAR.
- **COVID confound:** 2019-20 and 2020-21 were played largely behind closed doors, collapsing crowd effects in both leagues simultaneously. This makes the first two post-VAR seasons particularly hard to interpret.
- **No within-match timing data:** VAR's longest delays happen at specific moments (penalty decisions, offside checks). Match-level data can't capture whether VAR disrupts momentum or affects substitution timing.
- **Referee identity not modelled:** Individual referee effects could matter — some referees may be more or less susceptible to crowd pressure, or more or less competent with VAR.

---

## 8. Time Estimate

| Phase | Hours to MVP | Hours to Polished |
|---|---|---|
| Data collection & cleaning | 1 | 2 |
| Metric computation | 1 | 2 |
| Regression & interpretation | 2 | 3 |
| Chart production | 2 | 4 |
| Narrative writing | 2 | 4 |
| Review & QA | 0.5 | 2 |
| **Total** | **8.5** | **17** |

---

## 9. What Would Make This Stand Out

1. **The COVID sub-finding as a hook.** The 2020-21 PL season had the lowest home win rate in the entire sample (37.9%). No crowd, no home advantage. Lead with this — it's the most dramatic single data point and validates the crowd-pressure mechanism underlying the VAR hypothesis.

2. **Referee-level analysis.** If PGMOL data or Transfermarkt referee logs can identify which referees handled which matches, a referee fixed-effects model would greatly strengthen the causal claim.

3. **Penalty comparison.** WhoScored or FBref carry penalty attempt data. Testing whether the PL's penalty rate diverged from the Championship post-VAR would be a sharper test of VAR's direct effect than goals per game.

4. **European comparison.** Bundesliga adopted VAR in 2017-18, LaLiga in 2018-19. Stacking multiple treated leagues against multiple untreated leagues (or each other at different treatment dates) would make this a much richer multi-country DiD.

5. **Interactive version.** A scrollytelling version where the reader reveals each season's data point by scrolling — with the COVID and VAR annotations appearing contextually — would make this shareable and distinctive in a crowded sports analytics space.
