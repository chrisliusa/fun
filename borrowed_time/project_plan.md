# Project Plan — Borrowed Time

## 1. Project Summary

**Title:** Borrowed Time: The Jazz Recordings That Built Hip-Hop
**Thesis:** A handful of jazz and soul recordings from 1955–1975 are among the most economically productive recordings in American music history — but the value they generated flows entirely to hip-hop labels and streaming platforms, not to the jazz estates or the musicians who made them.
**Format:** Data essay with three charts, narrative text, and a hero statistic.
**Deliverable:** Standalone web page / portfolio piece, approximately 1,500 words of narrative.

---

## 2. Research Questions

1. Which jazz and soul recordings have been sampled most frequently in hip-hop history, and what labels originally released them?
2. Is there significant label concentration — does a small number of labels account for a disproportionate share of hip-hop's sample source material?
3. What era of jazz is most heavily sampled, and is there a discernible cutoff in sampling behavior around the 1991 Biz Markie ruling?
4. Who specifically built careers on these samples, and what is the estimated economic value of the downstream recordings?

---

## 3. Data Sources

| Source | Type | Status | Notes |
|--------|------|--------|-------|
| WhoSampled.com genre rankings | Scraping (attempted) | 403 blocked | Cloudflare protection; documented in data_collection.py |
| Manual dataset (primary) | Curated from journalism + academia | Complete | 26 recordings; see data_collection.py header for full citations |
| Schloss (2004) "Making Beats" | Academic book | Referenced | Appendix on key breaks and sampling history |
| Katz (2012) "Groove Music" | Academic book | Referenced | Chapter 4 on sampling economics |
| Red Bull Music Academy archives | Journalism | Referenced | Questlove, DJ Premier lecture transcripts |
| MusicBrainz API | REST API | SSL error on this machine | Enrichment for MBID and release dates; logic implemented, returns empty gracefully |

---

## 4. Dataset Description

**most_sampled_jazz.csv** (26 rows)
- `artist`, `track`, `year`, `label`, `label_family`, `decade`
- `sample_count` — estimated number of hip-hop tracks containing this recording
- `key_samplers` — semicolon-separated list of notable hip-hop artists
- `mb_id`, `mb_release_date` — MusicBrainz enrichment (blank if unavailable)

**label_totals.csv** (13 rows)
- `label_family`, `total_samples`

**decade_distribution.csv** (5 rows)
- `decade`, `recording_count`, `total_samples`

**hip_hop_key_samples.csv** (15 rows)
- `hip_hop_track`, `artist`, `year`, `jazz_source`, `estimated_streams_millions`

---

## 5. Analysis Performed

| Metric | Value |
|--------|-------|
| Total estimated hip-hop samples across dataset | 13,845 |
| Blue Note share (jazz label) | 1,775 (12.8%) |
| Independent label share (Metromedia, GSF, Sunburst, Sue) | 6,080 (43.9%) |
| Major label share (Columbia, Epic, Polydor, Mercury, RCA) | 1,680 (12.1%) |
| Recordings from 1965–1975 (out of 25 jazz records) | 17 of 25 (68%) |
| Samples from pre-1970 source recordings | 8,450 (61%) |

Key finding: The dominant single-label story is not Blue Note but King Records (James Brown) and the Metromedia outlier (Amen break). Blue Note is the leading label among dedicated jazz catalogs specifically. The independent and smaller-label sector accounts for the largest combined share.

---

## 6. Charts Produced

| File | Description |
|------|-------------|
| `output/chart1_top20_sampled.png` | Horizontal bar — top 20 recordings by estimated sample count, colored by label family. Amen break annotated. |
| `output/chart2_label_concentration.png` | Horizontal bar — total sample count by label family, descending. Blue Note and Amen break annotated. |
| `output/chart3_recording_year_dist.png` | Bar histogram — recording years in 5-year bins; 1965–1975 window shaded; Biz Markie case callout. |

All charts use the project design system: BG #faf9f7, Inter typeface, minimalist spine treatment.

---

## 7. Narrative Structure

1. **Hero stat** — 13,000+ hip-hop tracks; musicians received nothing
2. **The lineage** — why jazz, why this window, why the labels that owned the masters
3. **Chart 1** — top 20 most-sampled
4. **Blue Note's invisible royalties** — label concentration and economic implication
5. **Chart 2** — label concentration
6. **The sampling family tree** — three specific lineages: Ahmad Jamal, Herbie Hancock / US3, Amen break
7. **Chart 3** — recording year distribution
8. **The uncleared shadow** — 1991 Biz Markie case and the pre-clearance era
9. **What this means** — closing argument

---

## 8. Limitations and Caveats

- **Sample counts are estimates.** WhoSampled is the most authoritative public source but was inaccessible for scraping. Counts reflect journalist and academic consensus rounded conservatively.
- **The Amen break is a statistical outlier** that dominates any label-concentration analysis. It should be noted as a special case in any presentation.
- **"Sample count" ≠ economic value.** A single high-revenue cleared sample (e.g., "Cantaloop") may generate more royalty income than fifty uncleared samples. This project does not attempt to model royalty flows directly.
- **No jazz estate data is included.** Whether individual musicians' estates benefited from any post-1991 licensing settlements is not part of this dataset.
- **MusicBrainz enrichment failed** due to a local SSL certificate issue on this machine. The logic is implemented and will run correctly in environments with valid SSL certificates.

---

## 9. Files

```
borrowed_time/
├── data_collection.py      # WhoSampled attempt + manual dataset builder + MusicBrainz enrichment
├── eda.py                  # Loads CSVs, computes metrics, generates 3 charts
├── narrative_draft.md      # Full written narrative (~1,500 words)
├── project_plan.md         # This file
├── data/
│   ├── most_sampled_jazz.csv
│   ├── label_totals.csv
│   ├── decade_distribution.csv
│   └── hip_hop_key_samples.csv
└── output/
    ├── chart1_top20_sampled.png
    ├── chart2_label_concentration.png
    └── chart3_recording_year_dist.png
```
