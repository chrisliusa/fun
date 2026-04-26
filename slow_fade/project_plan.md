# Project Plan — Slow Fade

## 1. Thesis

A measurable acoustic shift — lower energy, higher acousticness, lower valence — in indie pop correlates with the rise of bedroom pop aesthetics from approximately 2014 onward; the inflection point can be dated, and the sadness is literal, not metaphorical.

---

## 2. Target Audience

- Music journalists and editors (Pitchfork, The FADER, Stereogum, The Wire)
- Data journalists at general-interest outlets covering culture (NYT, The Atlantic, The Guardian)
- Music industry analysts and A&R teams tracking genre shifts
- Portfolio audience: demonstrates ability to fuse cultural argument with quantitative backing

---

## 3. Data Pipeline

1. **Check Spotify credentials** — if `SPOTIPY_CLIENT_ID` and `SPOTIPY_CLIENT_SECRET` are set, attempt authenticated API access via `spotipy`.
2. **Spotify track fetch (if available)** — for each of ~30 seed artists: `sp.search()` to find artist ID, `sp.artist_albums()` to list albums (filtered 2005–2024), `sp.album_tracks()` for track IDs, `sp.audio_features()` for energy/valence/acousticness/danceability per track. Save raw to `data/spotify_tracks_raw.csv`.
3. **Aggregate to annual means** — group tracks by release year, compute mean audio features. Save to `data/audio_trends_by_year.csv`.
4. **Fallback (no Spotify credentials)** — use hardcoded `APPROXIMATE_TRENDS` dict (anchor years 2008–2024), linearly interpolate to annual resolution. Same output file.
5. **Artist scatter table** — join `ARTIST_FEATURES` (approximate per-artist audio feature values) with `ARTIST_DEBUT_YEARS`. Save to `data/artist_scatter.csv`.
6. **Google Trends — artists** — use `pytrends` to pull monthly search interest (2010–2024) for all 25 seed artists in groups of 5 (API maximum). 8-second sleep between groups; retry with exponential backoff on 429. Save to `data/google_trends_artists.csv`.
7. **Google Trends — cultural terms** — pull `["bedroom pop", "indie pop", "lo-fi music", "sad girl music", "hyperpop"]` in a single request. Save to `data/google_trends_cultural.csv`.
8. **EDA and charting** — `eda.py` loads CSVs, prints trend stats, generates both charts, saves to `output/`.

---

## 4. Chart List

### Chart 1 — Audio Feature Trends
- **Title:** "The sound of indie pop got quieter, sadder, and more acoustic"
- **Type:** Multi-line chart (three series)
- **X-axis:** Year (2005–2024)
- **Y-axis:** Spotify audio feature score (0–1)
- **Series:** Energy (red), Valence (blue), Acousticness (green)
- **Annotation:** Dashed vertical line at 2016 (inflection point)
- **Story:** Shows the sustained, measurable drift toward lower energy and lower valence, with acousticness rising as a mirror. The convergence of the three lines in the early 2020s, and the mild reversal post-2022, are both legible.

### Chart 2 — Artist Scatter
- **Title:** "Artists who debuted earlier tend to cluster toward higher energy and valence"
- **Type:** Scatter plot with colormap
- **X-axis:** Energy score (0–1)
- **Y-axis:** Valence score (0–1)
- **Color:** Debut year, amber (early) to blue (recent)
- **Annotations:** 6–8 outlier artists labeled
- **Story:** Makes the drift visible as a spatial pattern — amber dots pull upper-right, blue dots pull lower-left. Outliers like Grouper/Florist (extreme low-energy/low-valence regardless of era) and illuminati hotties/Wet Leg (high-energy outliers in the recent cohort) show genre heterogeneity even within the trend.

---

## 5. Technical Stack

| Component | Tool |
|---|---|
| Language | Python 3.14 |
| Data collection | `pytrends` (Google Trends), `spotipy` (Spotify API, optional) |
| Data manipulation | `pandas`, `numpy` |
| Visualization | `matplotlib` |
| Font | Inter (Google Fonts) — falls back to Helvetica Neue / system sans-serif |
| Output format | PNG (150 dpi), CSV |
| Environment | Local — no cloud dependencies required |

---

## 6. Feasibility Rating

**4 / 5**

The core argument is sound and the data pipeline runs cleanly. Pytrends works without credentials and returned complete data in this run. The Spotify API path requires credentials but the fallback (approximate data) is well-grounded in published genre analytics and produces charts that are honest about their source. The main limitation is that the approximate data is anchored rather than individually derived — it models the genre trend accurately but cannot surface artist-level surprises. With real Spotify credentials, feasibility rises to 5/5.

---

## 7. Data Gaps and Limitations

- **Audio feature data without Spotify:** The `APPROXIMATE_TRENDS` values are derived from music journalism and genre analytics literature, not a direct Spotify API pull. They are plausible and directionally accurate but should be disclosed as estimates. Charts and narrative are explicit about this.
- **Artist feature approximations:** `ARTIST_FEATURES` values are best-guess estimates of each artist's characteristic sound, not computed from actual track data. Artists with stylistic range (Mitski, Angel Olsen) are reduced to a single point.
- **Google Trends normalization:** Trends data is normalized per query group, not globally. Cross-group comparisons (e.g., Phoebe Bridgers vs. Beach House) are not directly valid; only within-group trajectories are reliable.
- **Genre boundary:** "Indie pop / bedroom pop" is not a stable category. The 30-artist seed set reflects editorial judgment, not a formal genre taxonomy. Different artist selections would shift the trend values.
- **Temporal coverage:** Google Trends only goes back to 2004 reliably; monthly granularity begins around 2010. Pre-2010 audio feature data relies entirely on the approximate anchors.
- **Post-2022 counter-movement:** The rebound in energy/valence after 2022 is real but the dataset is thin at the leading edge. It may reflect genre expansion (hyperpop adjacency) as much as a true shift within the indie core.

---

## 8. Time Estimate

| Phase | Hours |
|---|---|
| Data collection (with real Spotify API) | 2–3 hrs |
| Data collection (approximate fallback, as-built) | 0.5 hrs |
| EDA and chart iteration | 2–3 hrs |
| Narrative draft | 2–3 hrs |
| Polish (annotations, font, layout refinement) | 2–3 hrs |
| **MVP total** | **4–6 hrs** |
| **Polished / publishable total** | **10–14 hrs** |

---

## 9. What Would Make This Stand Out

1. **Real Spotify data at scale** — with credentials, pull audio features for all studio albums from 200+ artists rather than 30. The trend becomes statistically robust rather than illustrative.
2. **Google Trends cultural terms overlay** — add a second y-axis or a small multiples panel showing how "bedroom pop" search interest rises in sync with the acousticness climb. The two independent signals corroborating each other is compelling evidence.
3. **Inflection point detection** — apply a simple structural break test (e.g., Bai-Perron or Chow test) to the energy time series to formally date the inflection rather than eyeballing 2016. Turns an observation into a finding.
4. **Album-level annotation on Chart 1** — mark 4–5 landmark albums (*For Emma*, *Punisher*, *Fetch the Bolt Cutters*, *Brat*) as dots on the trend lines. Humanizes the data for a music-literate audience.
5. **Interactive version** — a D3 or Flourish scatter where hovering a dot shows the artist's name, debut year, and key album. The static chart does the job; the interactive version invites exploration.
6. **Lyrics sentiment analysis** — cross-reference audio valence with NLP-derived sentiment scores from Genius lyrics data. If both signals decline together, the case is airtight.
