"""
eda.py — Borrowed Time
=======================
Loads CSVs from data/, computes metrics, and produces 3 charts to output/.

Charts:
  1. Top 20 jazz recordings by hip-hop sample count (horizontal bar)
  2. Sample count by originating label family (horizontal bar, sorted)
  3. Distribution of source recording years with Biz Markie case annotation

Design system: see project spec.
"""

import os
import csv
import math
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib import rcParams

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR  = os.path.join(BASE_DIR, "data")
OUT_DIR   = os.path.join(BASE_DIR, "output")
os.makedirs(OUT_DIR, exist_ok=True)

# ---------------------------------------------------------------------------
# Design system
# ---------------------------------------------------------------------------
BG    = '#faf9f7'
GRID  = '#ece9e4'
INK   = '#1e1e1e'
MUTED = '#888880'
GREEN = '#3a7d44'
AMBER = '#c4862a'
RED   = '#c41230'
BLUE  = '#5c7a9e'

rcParams['font.family'] = 'sans-serif'
rcParams['font.sans-serif'] = ['Inter', 'Helvetica Neue', 'Helvetica', 'Arial']
rcParams['text.color']       = INK
rcParams['axes.labelcolor']  = INK
rcParams['xtick.color']      = INK
rcParams['ytick.color']      = INK

# ---------------------------------------------------------------------------
# Label-family → color mapping
# ---------------------------------------------------------------------------
LABEL_COLOR = {
    "Blue Note":          BLUE,
    "Impulse!":           BLUE,
    "Independent":        GREEN,
    "Metromedia":         GREEN,
    "King":               MUTED,
    "CTI":                MUTED,
    "Chess/Argo":         MUTED,
    "ABC":                MUTED,
    "Major (Columbia)":   AMBER,
    "Major (Epic)":       AMBER,
    "Major (Polydor)":    AMBER,
    "Major (Mercury)":    AMBER,
    "Major (Victor/RCA)": AMBER,
    "Major (Atlantic)":   AMBER,
    "Prestige":           MUTED,
    "Other":              MUTED,
}

def label_color(family):
    return LABEL_COLOR.get(family, MUTED)


# ---------------------------------------------------------------------------
# CSV helpers
# ---------------------------------------------------------------------------
def load_csv(filename):
    path = os.path.join(DATA_DIR, filename)
    with open(path, newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


# ---------------------------------------------------------------------------
# Load data
# ---------------------------------------------------------------------------
def load_all():
    records    = load_csv("most_sampled_jazz.csv")
    label_tot  = load_csv("label_totals.csv")
    decade_dist= load_csv("decade_distribution.csv")
    hh_samples = load_csv("hip_hop_key_samples.csv")

    # Cast types
    for r in records:
        r['year']         = int(r['year'])
        r['sample_count'] = int(r['sample_count'])

    for r in label_tot:
        r['total_samples'] = int(r['total_samples'])

    for r in decade_dist:
        r['recording_count'] = int(r['recording_count'])
        r['total_samples']   = int(r['total_samples'])

    for r in hh_samples:
        r['year']                       = int(r['year'])
        r['estimated_streams_millions'] = int(r['estimated_streams_millions'])

    return records, label_tot, decade_dist, hh_samples


# ---------------------------------------------------------------------------
# Metrics / derived stats
# ---------------------------------------------------------------------------
def compute_metrics(records, label_tot):
    total = sum(r['sample_count'] for r in records)
    bn    = sum(r['sample_count'] for r in records if r['label_family'] == 'Blue Note')
    ind   = sum(r['sample_count'] for r in records if r['label_family'] in ('Independent', 'Metromedia'))
    maj   = sum(r['sample_count'] for r in records
                if r['label_family'].startswith('Major'))
    n_1965_1975 = sum(1 for r in records if 1965 <= r['year'] <= 1975)
    n_pre_biz   = sum(r['sample_count'] for r in records if r['year'] < 1970)
    n_post_biz  = sum(r['sample_count'] for r in records if r['year'] >= 1970)
    print(f"\n--- Key Metrics ---")
    print(f"Total sample count (all records): {total:,}")
    print(f"Blue Note share: {bn:,} ({bn/total*100:.1f}%)")
    print(f"Independent label share: {ind:,} ({ind/total*100:.1f}%)")
    print(f"Major label share: {maj:,} ({maj/total*100:.1f}%)")
    print(f"Recordings from 1965-1975: {n_1965_1975}")
    print(f"Samples from pre-1970 recordings: {n_pre_biz:,}")
    print(f"Samples from 1970+ recordings:    {n_post_biz:,}")
    return {
        'total': total, 'bn': bn, 'ind': ind, 'maj': maj,
        'bn_pct': bn/total*100,
    }


# ---------------------------------------------------------------------------
# CHART 1 — Top 20 by sample count (horizontal bar)
# ---------------------------------------------------------------------------
def chart_top20(records):
    # Exclude the placeholder Nas row (no jazz source)
    jazz_records = [r for r in records if r['artist'] != 'Nas']
    # Sort descending, take top 20
    top20 = sorted(jazz_records, key=lambda x: x['sample_count'], reverse=True)[:20]
    # Plot bottom-to-top (highest at top)
    top20_rev = list(reversed(top20))

    labels = [f"{r['artist']} — \"{r['track']}\" ({r['year']})" for r in top20_rev]
    values = [r['sample_count'] for r in top20_rev]
    colors = [label_color(r['label_family']) for r in top20_rev]

    fig, ax = plt.subplots(figsize=(12, 10))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)

    bars = ax.barh(range(len(labels)), values, color=colors, height=0.65, zorder=2)

    # Spine / grid
    for spine in ['top', 'right']:
        ax.spines[spine].set_visible(False)
    for spine in ['left', 'bottom']:
        ax.spines[spine].set_color(GRID)
    ax.tick_params(axis='both', length=0)
    ax.grid(True, axis='x', color=GRID, linewidth=0.6, zorder=1)
    ax.set_yticks(range(len(labels)))
    ax.set_yticklabels(labels, fontsize=8.5, color=INK)
    ax.set_xlabel("Estimated number of hip-hop tracks containing a sample",
                  fontsize=8.5, color=MUTED, labelpad=8)

    # Value labels on bars
    for i, (bar, val) in enumerate(zip(bars, values)):
        ax.text(bar.get_width() + 18, bar.get_y() + bar.get_height() / 2,
                f"{val:,}", va='center', fontsize=7.5, color=MUTED)

    # Annotate Amen break (always the highest bar = last in reversed list)
    amen_idx = len(labels) - 1
    ax.annotate(
        "The Amen break — 4,800+\nsamples across all genres",
        xy=(values[-1], amen_idx),
        xytext=(values[-1] - 1600, amen_idx - 2.3),
        fontsize=7.5, color=INK,
        arrowprops=dict(arrowstyle='->', color=MUTED, lw=0.8),
        ha='right',
    )

    # Legend
    legend_elements = [
        mpatches.Patch(color=BLUE,  label='Blue Note / Impulse!'),
        mpatches.Patch(color=GREEN, label='Independent'),
        mpatches.Patch(color=AMBER, label='Major label'),
        mpatches.Patch(color=MUTED, label='Other (King, CTI, Chess…)'),
    ]
    ax.legend(handles=legend_elements, loc='lower right', fontsize=7.5,
              frameon=False, labelcolor=INK)

    # Title & subtitle
    ax.set_title("Twenty recordings. Thousands of songs.",
                 fontsize=15, fontweight='300', pad=26, loc='left', color=INK)
    ax.text(0, 1.02,
            "Most-sampled jazz and soul recordings in hip-hop history, "
            "by number of songs sampled. Source: WhoSampled.",
            transform=ax.transAxes, fontsize=9, color=MUTED)

    ax.set_xlim(0, max(values) * 1.18)

    plt.tight_layout()
    out = os.path.join(OUT_DIR, "chart1_top20_sampled.png")
    fig.savefig(out, dpi=150, bbox_inches='tight', facecolor=BG)
    plt.close(fig)
    print(f"[Chart 1] Saved to {out}")


# ---------------------------------------------------------------------------
# CHART 2 — Label concentration (horizontal bar, sorted by total)
# ---------------------------------------------------------------------------
def chart_label_concentration(label_tot, metrics):
    # Sort descending
    rows = sorted(label_tot, key=lambda x: x['total_samples'], reverse=True)

    labels = [r['label_family'] for r in rows]
    values = [r['total_samples'] for r in rows]
    colors = [label_color(lf) for lf in labels]

    fig, ax = plt.subplots(figsize=(10, 6))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)

    bars = ax.barh(range(len(labels)), values, color=colors, height=0.6, zorder=2)

    for spine in ['top', 'right']:
        ax.spines[spine].set_visible(False)
    for spine in ['left', 'bottom']:
        ax.spines[spine].set_color(GRID)
    ax.tick_params(axis='both', length=0)
    ax.grid(True, axis='x', color=GRID, linewidth=0.6, zorder=1)
    ax.set_yticks(range(len(labels)))
    ax.set_yticklabels(labels, fontsize=9, color=INK)
    ax.set_xlabel("Estimated total hip-hop samples", fontsize=8.5,
                  color=MUTED, labelpad=8)

    # Value labels
    total = metrics['total']
    for bar, val, lf in zip(bars, values, labels):
        pct = val / total * 100
        ax.text(bar.get_width() + 15,
                bar.get_y() + bar.get_height() / 2,
                f"{val:,}  ({pct:.0f}%)",
                va='center', fontsize=8, color=MUTED)

    # Annotate Blue Note bar — leading jazz label by dedicated jazz catalog
    bn_idx = labels.index("Blue Note") if "Blue Note" in labels else None
    if bn_idx is not None:
        ax.annotate(
            f"Blue Note: {metrics['bn_pct']:.0f}% — the leading\njazz label in hip-hop's sample canon",
            xy=(values[bn_idx], bn_idx),
            xytext=(values[bn_idx] * 0.42, bn_idx + 1.6),
            fontsize=8, color=INK,
            arrowprops=dict(arrowstyle='->', color=MUTED, lw=0.8),
        )
    # Annotate Metromedia (Amen break outlier)
    meta_idx = labels.index("Metromedia") if "Metromedia" in labels else None
    if meta_idx is not None:
        ax.annotate(
            "One recording:\nthe Amen break (4,800+)",
            xy=(values[meta_idx], meta_idx),
            xytext=(values[meta_idx] * 0.52, meta_idx - 1.1),
            fontsize=8, color=INK,
            arrowprops=dict(arrowstyle='->', color=MUTED, lw=0.8),
        )

    ax.set_title(
        "Blue Note Records produced a disproportionate share of hip-hop's raw material",
        fontsize=15, fontweight='300', pad=26, loc='left', color=INK)
    ax.text(0, 1.02,
            "Total hip-hop sample count by originating record label.",
            transform=ax.transAxes, fontsize=9, color=MUTED)

    ax.set_xlim(0, max(values) * 1.3)

    plt.tight_layout()
    out = os.path.join(OUT_DIR, "chart2_label_concentration.png")
    fig.savefig(out, dpi=150, bbox_inches='tight', facecolor=BG)
    plt.close(fig)
    print(f"[Chart 2] Saved to {out}")


# ---------------------------------------------------------------------------
# CHART 3 — Recording year distribution
# ---------------------------------------------------------------------------
def chart_year_distribution(records):
    # Filter out placeholder Nas row
    jazz_records = [r for r in records if r['artist'] != 'Nas']
    years = [r['year'] for r in jazz_records]

    # Bin into 5-year windows: 1940, 1945, ... 1980
    bin_edges = list(range(1940, 1982, 5))
    bins = {e: 0 for e in bin_edges[:-1]}
    bin_samples = {e: 0 for e in bin_edges[:-1]}
    for r in jazz_records:
        y = r['year']
        for i, edge in enumerate(bin_edges[:-1]):
            if edge <= y < bin_edges[i+1]:
                bins[edge] += 1
                bin_samples[edge] += r['sample_count']
                break

    bin_keys   = sorted(bins.keys())
    bin_counts = [bins[k] for k in bin_keys]
    bin_samp   = [bin_samples[k] for k in bin_keys]

    # Color bars: highlight 1965-1975 window
    bar_colors = []
    for k in bin_keys:
        if 1965 <= k < 1975:
            bar_colors.append(BLUE)
        elif 1975 <= k < 1980:
            bar_colors.append(BLUE)
        else:
            bar_colors.append(GRID)

    fig, ax = plt.subplots(figsize=(11, 6))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)

    bar_width = 4.2
    x_positions = bin_keys
    bars = ax.bar(x_positions, bin_counts, width=bar_width,
                  color=bar_colors, align='edge', zorder=2)

    for spine in ['top', 'right']:
        ax.spines[spine].set_visible(False)
    for spine in ['left', 'bottom']:
        ax.spines[spine].set_color(GRID)
    ax.tick_params(axis='both', length=0)
    ax.grid(True, axis='y', color=GRID, linewidth=0.6, zorder=1)

    ax.set_xticks(bin_keys)
    ax.set_xticklabels(
        [f"{k}–{k+4}" for k in bin_keys],
        fontsize=8, rotation=45, ha='right', color=INK
    )
    ax.set_ylabel("Number of recordings", fontsize=8.5, color=MUTED, labelpad=8)

    # Annotate bar values
    for bar, cnt, samp in zip(bars, bin_counts, bin_samp):
        if cnt > 0:
            ax.text(bar.get_x() + bar.get_width() / 2,
                    bar.get_height() + 0.08,
                    str(cnt), ha='center', fontsize=8, color=MUTED)

    # Biz Markie case vertical line (1991 — no sampling before licensing requirement)
    BIZ_MARKIE_YEAR = 1991
    # Draw as annotation on x-axis context (the year 1991 is beyond our recording-year range,
    # so we annotate with a note about sampling behavior shift instead)
    # Add a bracket / shading for the 1965-1975 window
    ax.axvspan(1965, 1980, alpha=0.08, color=BLUE, zorder=0, label='Core sampling window')

    # Text callout for the Biz Markie case
    ax.text(
        0.97, 0.93,
        "The Biz Markie case (1991)\nrequired all samples to be\nlicensed — but the source\nrecordings predate this ruling\nby 15–30 years.",
        transform=ax.transAxes, fontsize=7.5, color=INK,
        va='top', ha='right',
        bbox=dict(boxstyle='round,pad=0.4', facecolor=BG, edgecolor=GRID, linewidth=0.8),
    )

    ax.set_title("The golden age of sampling source material: 1965–1975",
                 fontsize=15, fontweight='300', pad=26, loc='left', color=INK)
    ax.text(0, 1.02,
            "Distribution of jazz/soul recording years among the "
            "most-sampled tracks in hip-hop.",
            transform=ax.transAxes, fontsize=9, color=MUTED)

    # Shaded region label
    ax.text(1967.5, max(bin_counts) * 0.55,
            "Core\nwindow", fontsize=7.5, color=BLUE, ha='center', alpha=0.7)

    plt.tight_layout()
    out = os.path.join(OUT_DIR, "chart3_recording_year_dist.png")
    fig.savefig(out, dpi=150, bbox_inches='tight', facecolor=BG)
    plt.close(fig)
    print(f"[Chart 3] Saved to {out}")


# ---------------------------------------------------------------------------
# MAIN
# ---------------------------------------------------------------------------
def main():
    print("=" * 60)
    print("Borrowed Time — EDA & Charts")
    print("=" * 60)

    records, label_tot, decade_dist, hh_samples = load_all()
    metrics = compute_metrics(records, label_tot)

    chart_top20(records)
    chart_label_concentration(label_tot, metrics)
    chart_year_distribution(records)

    print("\nAll charts saved to output/")
    print("EDA complete.")


if __name__ == "__main__":
    main()
