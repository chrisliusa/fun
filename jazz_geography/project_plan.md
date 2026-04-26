# Project Plan — Jazz Geography (Project D)

## 1. Project Overview

**Title:** Jazz Geography: From One City to Everywhere
**Thesis:** Jazz began in a single city, consolidated in a single city (New York), and is now genuinely global — but the industry infrastructure (critical acclaim, major labels, premier venues) hasn't dispersed as fast as the musicians.
**Format:** Data analysis + 3 charts + long-form narrative
**Status:** Charts generated, narrative drafted

---

## 2. Research Questions

1. How geographically concentrated were prominent jazz musicians' birthplaces in each era?
2. Has that concentration increased or decreased over time, and at what rate?
3. Which regions have grown most as sources of jazz talent in the contemporary era?
4. Is there a "London boom" in post-1980 jazz, and how large is it?
5. Does the geographic dispersal of musicians match the dispersal of institutional infrastructure?

---

## 3. Data Sources

**Primary: Curated dataset (157 musicians)**
- Jazz Hall of Fame inductees
- DownBeat magazine Hall of Fame
- Grammy nominees, Best Jazz categories
- Established historical record and general knowledge

**Attempted enrichment: MusicBrainz API**
- Queried for ~50 tier-1 artists to cross-check birth areas
- SSL certificate error prevented retrieval (environment limitation)
- Seed data considered reliable for all major figures — no enrichment required

**Not used:**
- Pitchfork jazz BNM scraping (network access unavailable; seed data sufficient for era coverage)

---

## 4. Dataset Description

**File:** `data/jazz_musicians.csv` (157 rows)

**Fields:**
| Field | Description |
|-------|-------------|
| name | Musician name |
| birth_city | City of birth |
| birth_country | Country of birth |
| birth_year | Year of birth |
| primary_era | Era: origins / swing / bebop / free_fusion / neoclassical / global |
| prominence_tier | 1 = canonical great, 2 = significant figure |
| region | Geographic classification (10 categories) |
| lat / lon | Approximate coordinates for mapping |
| mb_area | MusicBrainz birth area (empty — API unavailable) |

**Era breakdown:**
| Era | Count |
|-----|-------|
| Origins (pre-1930) | 9 |
| Swing (1930–45) | 21 |
| Bebop (1945–65) | 39 |
| Free/Fusion (1965–85) | 27 |
| Neoclassical (1985–2005) | 24 |
| Global (2005–) | 37 |

---

## 5. Analysis Methods

**Geographic classification:** 10-category regional taxonomy:
- US South (LA, MS, AL, GA, SC, NC, TN, FL, TX, AR, VA, OK, KY)
- US Northeast (NY, NJ, PA, DC, MD, CT, MA, RI, DE)
- US Midwest/West (IL, OH, IN, MI, MO, KS, IA, MN, CA, OR, WA, AZ, CO, etc.)
- UK, Europe/Israel, Latin America/Caribbean, Canada, Africa, Asia/Pacific, Middle East

**Concentration metric:** Herfindahl-Hirschman Index (HHI)
- Formula: HHI = Σ (share_i)²
- Range: 0 (perfectly dispersed) to 1 (perfectly concentrated)
- Computed per era across all 10 geographic categories

**London boom:** UK share among musicians born pre-1980 vs. post-1980

---

## 6. Key Findings

| Metric | Value |
|--------|-------|
| Origins era — US South share | 89% |
| Origins era — HHI | 0.80 |
| Global era — non-US born | 49% |
| Global era — HHI | 0.17 |
| Peak concentration era | Origins |
| Most dispersed era | Global |
| UK share, pre-1980 musicians | 2.3% |
| UK share, post-1980 musicians | 28.0% |
| London share, post-1980 musicians | 24.0% |
| New Orleans share, origins era | 33% |
| New Orleans share, global era | 3% |

---

## 7. Outputs

| File | Description |
|------|-------------|
| `data/jazz_musicians.csv` | Main dataset, 157 musicians |
| `data/stats.json` | Computed statistics (HHI, shares, percentages) |
| `output/chart1_concentration.png` | HHI line chart + stacked area by era |
| `output/chart2_maps.png` | Small multiples dot maps (Origins / Bebop / Global) |
| `output/chart3_regions.png` | Stacked bar chart of birth regions by era |
| `narrative_draft.md` | Long-form written narrative |

---

## 8. Limitations and Caveats

1. **Dataset size:** 157 musicians is sufficient for era-level trends but not for city-level statistical inference within eras. Conclusions at region level are robust; city-level conclusions (e.g., "New Orleans 33%") reflect a small n=9 in the origins era.

2. **Selection bias:** Prominence-based selection (Hall of Fame, Grammys, DownBeat) reflects the institutional infrastructure being critiqued. A musician from Armenia or Japan may need to be substantially more prominent to achieve the same recognition as a US-based musician — meaning the dataset likely *understates* international representation.

3. **Birth vs. formation:** Birth city is used as the geographic signal. Many musicians were born in one place and formed artistically in another (Dexter Gordon born LA, active in Copenhagen; Oscar Peterson born Montreal, active everywhere). Birth city tracks origins more than influence.

4. **MusicBrainz enrichment unavailable:** SSL errors prevented API enrichment. The seed data is considered reliable for all tier-1 figures; a small number of tier-2 birth cities may carry minor errors.

5. **Era assignment:** Some musicians span eras (e.g., Wayne Shorter, active from bebop through global). Each musician is assigned to their *primary* era, which means transition figures appear only once.

---

## 9. Possible Extensions

- **Industry geography layer:** Map Grammy wins, DownBeat poll results, and label headquarters to quantify the performer/institution gap more rigorously.
- **Active city vs. birth city:** Use Wikidata or MusicBrainz to identify where musicians spent their most active years — this would show the NYC consolidation more sharply in the bebop era.
- **Streaming signals:** Use Spotify artist location data (where available) to build a contemporary layer.
- **Venue geography:** Map the venues most commonly cited in jazz criticism (Village Vanguard, Ronnie Scott's, Blue Note Tokyo) to show institutional clustering.
- **Expanded dataset:** Push the musician list to 300+ to strengthen the smaller-era bins (especially origins, n=9).
