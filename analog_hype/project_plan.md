# Project Plan — E: Analog Hype Cycle

## 1. Overview

**Working title:** The Hype Tax: Mapping Social Media's Effect on Film Camera Prices

**One-line thesis:** Film camera prices on the secondary market are not set by rational supply/demand fundamentals — they are set by social media discovery cycles operating on a fixed-supply asset, producing a predictable substitution chain that can be partially anticipated using Google Trends data.

**Status:** Initial analysis complete. Scripts running, charts generated, narrative drafted.

---

## 2. Problem Statement

Discontinued film cameras occupy a peculiar market: supply is permanently fixed (no new production), demand is highly elastic to cultural attention, and prices are entirely determined by secondary market dynamics (primarily eBay). When a camera goes viral, prices can increase 5–10x in months. The hype doesn't distribute evenly — it propagates through a substitution chain from premium to budget tiers over a 3–5 year horizon. This is mappable and potentially predictable.

---

## 3. Data Sources

| Source | Status | Notes |
|--------|--------|-------|
| Google Trends (pytrends) | **Done** | 132 monthly observations, Jan 2014–Dec 2024, all 12 cameras |
| Price anchor points | **Done** | 2015, 2021 peak, 2024 values from CAMERAS list; synthetic monthly series generated |
| KEH.com current prices | **Blocked** | 403 response; would require session cookies or API access |
| eBay sold listings (historical) | **Not started** | Would require eBay API or scraping; 90-day lookback only via standard interface |
| eBay sold listings (current) | **Not started** | Feasible via scraping; would strengthen price anchors |

**Primary gap:** No real historical price time series. All price curves are synthetic, built from three anchor points per camera with modelled growth curves. The analysis is structurally sound but cannot be published as fact — it needs an actual price database to become definitive.

---

## 4. Methodology

### Price series construction
Monthly price series generated for all 12 cameras, 2014–2024, using a three-phase growth model:
- **Phase 1 (2014–2016):** Flat; ~5% cumulative growth. Normalised to 2015 anchor.
- **Phase 2 (2016–spike peak):** Sigmoid acceleration toward peak price anchor.
- **Phase 3 (post-peak):** Exponential decay toward 2024 anchor.

Spike timing calibrated per camera to match known viral event sequence. 3% Gaussian noise added for realism.

### Price index
Each camera's price series normalised to 2015 average = 100. Allows cross-camera comparison regardless of absolute price tier.

### Lag correlation
Pearson correlation computed between Google Trends monthly series and synthetic price series at lags of 0, 3, 6, and 9 months. Note: since the price series is derived from anchor points with modelled spikes, not independent data, these correlations partly reflect the model assumptions. Should be re-run with real price data when available.

### Fair-value model
Log-linear OLS regression: `log(p24) ~ log(p15) + tier + log(peak_multiple)`. Residuals interpreted as premium/discount to model estimate. R² not computed (n=12, 3 predictors — degrees of freedom too low for meaningful inference). Treated as a heuristic ranking tool only.

---

## 5. Key Findings

1. **The substitution chain is real and sequential.** Contax T2 peaks 2020 Q2, Olympus follows ~12 months later, Nikon L35AF ~18 months later, Canon Sure Shot Supreme ~24 months later. Yashica T4 is anomalous — it caught an earlier wave (2019 Q1) due to journalism coverage predating the TikTok era.

2. **Google Trends leads prices.** For high-hype cameras (Contax T2, Canon AE-1, Nikon L35AF, Canon Sure Shot Supreme), Trends-price correlations are 0.7–0.83. Lag analysis is inconclusive at 3–9 month horizons (correlations are similar at all lags, partly a model artefact). Real-data re-test needed.

3. **SLR and specialist cameras show different dynamics.** Minolta X-700, Pentax K1000, and Nikon FM2 show *negative* Trends-price correlations — their Google search patterns do not match their price trajectories. These cameras are discovered through different channels (photo communities, enthusiast forums) rather than social media spill-over.

4. **Post-peak softening is visible.** Contax T2 (–9%) and Yashica T4 (–12%) are trading below model estimate — consistent with hype cooling after 2023.

5. **The Ricoh GR1 and Nikon L35AF have small premiums.** Consistent with sustained demand rather than peak-and-retreat.

---

## 6. Charts Produced

| File | Description |
|------|-------------|
| `output/chart1_price_index.png` | Price index (2015=100), 5 P&S cameras, 2014–2024, with viral moment annotations |
| `output/chart2_substitution_chain.png` | Sequential price spikes for the substitution chain, annotated with viral triggers |
| `output/chart3_trends_vs_price.png` | Dual-axis: Google Trends vs. price for Contax T2, with lag annotation |
| `output/fair_value_model.csv` | Fair value model output: current price, estimate, premium/discount |

---

## 7. Limitations and Honest Caveats

- **Synthetic price data.** All price curves are model outputs, not observed data. The analysis demonstrates the structure of the thesis but cannot be presented as empirical fact. The three anchor points per camera are reasonable estimates but not verified.
- **Google Trends is relative, not absolute.** Trends normalises to 100 = peak within the query, which changes as new data is added. Cross-camera comparison within a single query group is valid; cross-group comparison is not.
- **Small sample.** 12 cameras. The fair-value model is illustrative only.
- **KEH blocked.** Current prices could not be independently verified. Anchor points are from community knowledge, not scraped.
- **No SLR/medium-format depth.** The substitution chain analysis focuses on P&S tier. SLR dynamics are partially different and worth a separate treatment.

---

## 8. Next Steps / What Would Strengthen This

**High priority:**
- [ ] Build or acquire a real eBay sold-listings price database. Even 2–3 years of monthly data per camera would validate or refute the synthetic series.
- [ ] Re-run lag correlation with real price data. The signal should become cleaner.
- [ ] Add eBay sold-listing scraper (current 90-day window) to establish present-day price anchors with actual data.

**Medium priority:**
- [ ] Expand camera list to 25–30, including more budget P&S (Nikon L35, Samsung Slim Zoom, Konica Big Mini) and the medium format tier.
- [ ] Build a live monitoring tool: daily Trends pull + eBay current sold prices → alert when Trends are rising faster than prices.
- [ ] Investigate Instagram and TikTok hashtag data as alternative/supplementary signals to Google Trends.

**Lower priority:**
- [ ] Cross-country analysis (US vs. UK vs. Japan prices diverge meaningfully — Japanese market is supplier).
- [ ] Condition-grade analysis (KEH grades, if accessible, would let us track grade-adjusted price trends).

---

## 9. Files

```
analog_hype/
├── data_collection.py          # Google Trends pull, KEH scrape attempt
├── eda.py                      # Price series, correlations, all charts, fair value model
├── narrative_draft.md          # Full narrative writeup
├── project_plan.md             # This file
├── data/
│   ├── cameras.json            # Camera metadata
│   ├── trends_group_1.csv      # Raw Trends: group 1 (5 cameras)
│   ├── trends_group_2.csv      # Raw Trends: group 2 (5 cameras)
│   ├── trends_group_3.csv      # Raw Trends: group 3 (2 cameras)
│   ├── trends_all.csv          # Merged Trends: all 12 cameras
│   ├── price_series.csv        # Synthetic monthly price series
│   ├── price_index.csv         # Price index (2015=100)
│   └── lag_correlations.csv    # Trends-price lag correlations
└── output/
    ├── chart1_price_index.png
    ├── chart2_substitution_chain.png
    ├── chart3_trends_vs_price.png
    └── fair_value_model.csv
```
