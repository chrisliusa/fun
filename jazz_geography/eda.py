"""
eda.py
Jazz Geography — Project D
Load the dataset, compute stats, and produce 3 charts to output/.
"""

import os
import math
import warnings
import numpy as np
import pandas as pd
import matplotlib
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import matplotlib.ticker as mticker
from matplotlib.lines import Line2D
from collections import defaultdict

warnings.filterwarnings("ignore")
matplotlib.rcParams['font.family'] = 'DejaVu Sans'  # fallback if Inter not available

# ── Paths ─────────────────────────────────────────────────────────────────────
BASE = "/Users/chris/watershed_project/new_projects/jazz_geography"
DATA_PATH = os.path.join(BASE, "data", "jazz_musicians.csv")
OUTPUT_DIR = os.path.join(BASE, "output")
os.makedirs(OUTPUT_DIR, exist_ok=True)

# ── Design system ─────────────────────────────────────────────────────────────
BG    = '#faf9f7'
GRID  = '#ece9e4'
INK   = '#1e1e1e'
MUTED = '#888880'
GREEN = '#3a7d44'
AMBER = '#c4862a'
RED   = '#c41230'
BLUE  = '#5c7a9e'

# Region color palette
REGION_COLORS = {
    "US South":          '#c41230',   # RED
    "US Northeast":      '#5c7a9e',   # BLUE
    "US Midwest/West":   '#c4862a',   # AMBER
    "UK":                '#3a7d44',   # GREEN
    "Europe/Israel":     '#7c5cbf',   # purple
    "Latin America/Caribbean": '#e07b3a',  # orange
    "Canada":            '#6ba5a0',   # teal
    "Africa":            '#b5a642',   # olive
    "Asia/Pacific":      '#d4729a',   # pink
    "Middle East":       '#888880',   # muted
    "US Other":          '#c0b89a',   # warm grey
    "International Other": '#aaaaaa',
}

ERA_ORDER = ["origins", "swing", "bebop", "free_fusion", "neoclassical", "global"]
ERA_LABELS = {
    "origins":      "Origins\npre-1930",
    "swing":        "Swing\n1930–45",
    "bebop":        "Bebop\n1945–65",
    "free_fusion":  "Free/Fusion\n1965–85",
    "neoclassical": "Neoclassical\n1985–2005",
    "global":       "Global\n2005–",
}
ERA_SHORT = {
    "origins":      "Origins",
    "swing":        "Swing",
    "bebop":        "Bebop",
    "free_fusion":  "Free/Fusion",
    "neoclassical": "Neoclassical",
    "global":       "Global",
}

# ── Load data ─────────────────────────────────────────────────────────────────
df = pd.read_csv(DATA_PATH)
print(f"Loaded {len(df)} musicians")
print(df['region'].value_counts())

# ── Helper: HHI ───────────────────────────────────────────────────────────────
def compute_hhi(series):
    """Compute Herfindahl-Hirschman Index for a categorical series."""
    counts = series.value_counts()
    shares = counts / counts.sum()
    return (shares ** 2).sum()

# ── Aggregate by era ──────────────────────────────────────────────────────────
# For HHI and region shares we use all musicians (weighted equally)
era_region_counts = defaultdict(lambda: defaultdict(int))
for _, row in df.iterrows():
    era_region_counts[row['primary_era']][row['region']] += 1

# All regions that appear in the data
all_regions = sorted(df['region'].unique())

# Build a DataFrame: rows = eras, cols = regions
era_matrix = pd.DataFrame(
    {era: era_region_counts[era] for era in ERA_ORDER},
    index=all_regions
).T.fillna(0)

era_totals = era_matrix.sum(axis=1)
era_shares = era_matrix.div(era_totals, axis=0)  # fraction per region per era

# ── Compute HHI per era ───────────────────────────────────────────────────────
hhi_per_era = {}
for era in ERA_ORDER:
    shares = era_shares.loc[era]
    hhi_per_era[era] = (shares ** 2).sum()

print("\nHHI per era:")
for era in ERA_ORDER:
    print(f"  {era:15s}: {hhi_per_era[era]:.3f}")

# ── Key stats for narrative ───────────────────────────────────────────────────
# % of origins-era musicians from US South
origins_df = df[df['primary_era'] == 'origins']
origins_south_pct = (origins_df['region'] == 'US South').mean() * 100
print(f"\nOrigins era — US South share: {origins_south_pct:.1f}%")

# % global era born outside USA
global_df = df[df['primary_era'] == 'global']
global_non_us_pct = (global_df['birth_country'] != 'USA').mean() * 100
print(f"Global era — non-US share: {global_non_us_pct:.1f}%")

# New Orleans share by era
def new_orleans_share(era_df):
    return (era_df['birth_city'] == 'New Orleans').mean() * 100

print("\nNew Orleans share by era:")
for era in ERA_ORDER:
    era_df = df[df['primary_era'] == era]
    pct = new_orleans_share(era_df)
    if pct > 0:
        print(f"  {era:15s}: {pct:.1f}%")

# London boom
recent_df = df[df['birth_year'] >= 1980]
london_pct_recent = (recent_df['birth_city'] == 'London').mean() * 100
all_df_london = (df['birth_city'] == 'London').mean() * 100
print(f"\nLondon: {london_pct_recent:.1f}% of musicians born 1980+")
print(f"London: {all_df_london:.1f}% of all musicians")

# Historical UK share (pre-1980)
pre1980 = df[df['birth_year'] < 1980]
uk_pre1980 = (pre1980['birth_country'] == 'UK').mean() * 100
post1980 = df[df['birth_year'] >= 1980]
uk_post1980 = (post1980['birth_country'] == 'UK').mean() * 100
print(f"UK-born: {uk_pre1980:.1f}% pre-1980, {uk_post1980:.1f}% post-1980")

# Swing era NY concentration
swing_df = df[df['primary_era'] == 'swing']
swing_nyc = (swing_df['birth_city'] == 'New York City').mean() * 100
swing_northeast = (swing_df['region'] == 'US Northeast').mean() * 100
print(f"\nSwing era — NYC birth: {swing_nyc:.1f}%, Northeast: {swing_northeast:.1f}%")

# Bebop era Northeast
bebop_df = df[df['primary_era'] == 'bebop']
bebop_south = (bebop_df['region'] == 'US South').mean() * 100
bebop_ne = (bebop_df['region'] == 'US Northeast').mean() * 100
print(f"Bebop era — South: {bebop_south:.1f}%, Northeast: {bebop_ne:.1f}%")

# Save stats to a JSON file for use in narrative
import json
stats = {
    "total_musicians": len(df),
    "origins_south_pct": round(origins_south_pct, 1),
    "global_non_us_pct": round(global_non_us_pct, 1),
    "hhi_per_era": {era: round(v, 3) for era, v in hhi_per_era.items()},
    "london_pct_recent_birth": round(london_pct_recent, 1),
    "uk_pre1980_pct": round(uk_pre1980, 1),
    "uk_post1980_pct": round(uk_post1980, 1),
    "swing_nyc_birth_pct": round(swing_nyc, 1),
    "swing_northeast_pct": round(swing_northeast, 1),
    "bebop_south_pct": round(bebop_south, 1),
    "bebop_ne_pct": round(bebop_ne, 1),
    "era_region_shares": {era: era_shares.loc[era].to_dict() for era in ERA_ORDER},
    "era_counts": {era: int(era_totals[era]) for era in ERA_ORDER},
}
with open(os.path.join(BASE, "data", "stats.json"), "w") as f:
    json.dump(stats, f, indent=2)
print("\nStats saved to data/stats.json")

# ═══════════════════════════════════════════════════════════════════════════════
# CHART 1 — Concentration index + stacked area of US South / NE / Other US / Intl
# ═══════════════════════════════════════════════════════════════════════════════
def make_chart1():
    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(10, 8),
                                    gridspec_kw={'height_ratios': [1, 1.4]})
    fig.patch.set_facecolor(BG)

    x = np.arange(len(ERA_ORDER))
    x_labels = [ERA_LABELS[e] for e in ERA_ORDER]

    # ── Panel 1: HHI line ──
    ax1.set_facecolor(BG)
    hhi_vals = [hhi_per_era[e] for e in ERA_ORDER]

    ax1.plot(x, hhi_vals, color=BLUE, linewidth=2.2, marker='o',
             markersize=7, markerfacecolor=BG, markeredgecolor=BLUE, markeredgewidth=2)

    # Shade under line
    ax1.fill_between(x, hhi_vals, alpha=0.12, color=BLUE)

    # Annotate HHI values
    for i, (xi, yi) in enumerate(zip(x, hhi_vals)):
        ax1.annotate(f"{yi:.2f}", (xi, yi),
                     textcoords="offset points", xytext=(0, 10),
                     ha='center', fontsize=8.5, color=INK, fontweight='500')

    ax1.set_xlim(-0.4, len(ERA_ORDER) - 0.6)
    ax1.set_ylim(0, 0.65)
    ax1.set_xticks(x)
    ax1.set_xticklabels(x_labels, fontsize=8.5, color=INK)
    ax1.set_ylabel("HHI", fontsize=9, color=MUTED)
    ax1.yaxis.set_label_coords(-0.06, 0.5)

    for spine in ['top', 'right']:
        ax1.spines[spine].set_visible(False)
    for spine in ['bottom', 'left']:
        ax1.spines[spine].set_color(GRID)
    ax1.grid(True, axis='y', color=GRID, linewidth=0.6)
    ax1.tick_params(axis='both', colors=MUTED, length=0)

    # Title on top panel
    ax1.set_title("Jazz's geography: from one city to everywhere",
                  fontsize=15, fontweight='300', pad=26, loc='left', color=INK)
    ax1.text(0, 1.02,
             "Geographic concentration of prominent jazz musicians' birthplaces, by era. "
             "Higher HHI = more concentrated.",
             transform=ax1.transAxes, fontsize=9, color=MUTED)

    # ── Panel 2: Stacked area — US South / US Northeast / US Midwest-West / International ──
    ax2.set_facecolor(BG)

    # Aggregate into 4 buckets
    bucket_map = {
        "US South":          "US South",
        "US Northeast":      "US Northeast",
        "US Midwest/West":   "US Midwest/West",
        "US Other":          "US Midwest/West",
        "UK":                "International",
        "Europe/Israel":     "International",
        "Canada":            "International",
        "Latin America/Caribbean": "International",
        "Africa":            "International",
        "Asia/Pacific":      "International",
        "Middle East":       "International",
        "International Other": "International",
    }
    buckets = ["US South", "US Northeast", "US Midwest/West", "International"]
    bucket_colors = [RED, BLUE, AMBER, GREEN]

    bucket_shares = {b: [] for b in buckets}
    for era in ERA_ORDER:
        total = era_totals[era]
        bucket_totals = {b: 0.0 for b in buckets}
        for region in all_regions:
            bucket = bucket_map.get(region, "International")
            bucket_totals[bucket] += era_matrix.loc[era, region]
        for b in buckets:
            bucket_shares[b].append(bucket_totals[b] / total if total > 0 else 0)

    # Build stacked
    bottoms = np.zeros(len(ERA_ORDER))
    legend_handles = []
    for b, color in zip(buckets, bucket_colors):
        vals = np.array(bucket_shares[b])
        ax2.bar(x, vals, bottom=bottoms, color=color, alpha=0.82,
                width=0.55, label=b)
        bottoms += vals
        legend_handles.append(mpatches.Patch(color=color, alpha=0.82, label=b))

    # Add percentage labels inside bars for dominant segments
    bottoms2 = np.zeros(len(ERA_ORDER))
    for b, color in zip(buckets, bucket_colors):
        vals = np.array(bucket_shares[b])
        for i, (xi, h) in enumerate(zip(x, vals)):
            if h > 0.08:  # only label if segment > 8%
                mid = bottoms2[i] + h / 2
                ax2.text(xi, mid, f"{h*100:.0f}%",
                         ha='center', va='center', fontsize=7.5,
                         color='white', fontweight='600')
        bottoms2 += vals

    ax2.set_xlim(-0.4, len(ERA_ORDER) - 0.6)
    ax2.set_ylim(0, 1.02)
    ax2.set_xticks(x)
    ax2.set_xticklabels(x_labels, fontsize=8.5, color=INK)
    ax2.set_ylabel("Share of musicians", fontsize=9, color=MUTED)
    ax2.yaxis.set_label_coords(-0.06, 0.5)
    ax2.yaxis.set_major_formatter(mticker.PercentFormatter(xmax=1, decimals=0))

    for spine in ['top', 'right']:
        ax2.spines[spine].set_visible(False)
    for spine in ['bottom', 'left']:
        ax2.spines[spine].set_color(GRID)
    ax2.grid(True, axis='y', color=GRID, linewidth=0.6, zorder=0)
    ax2.tick_params(axis='both', colors=MUTED, length=0)

    ax2.legend(handles=legend_handles, loc='lower right',
               fontsize=8, frameon=False,
               labelcolor=INK, ncol=2)

    # Sample counts below x-axis on ax2
    for i, era in enumerate(ERA_ORDER):
        n = int(era_totals[era])
        ax2.annotate(f"n={n}", (i, -0.06),
                     xycoords=('data', 'axes fraction'),
                     ha='center', fontsize=7.5, color=MUTED)

    plt.tight_layout(pad=1.5)
    out = os.path.join(OUTPUT_DIR, "chart1_concentration.png")
    fig.savefig(out, dpi=150, bbox_inches='tight', facecolor=BG)
    plt.close()
    print(f"Saved {out}")

# ═══════════════════════════════════════════════════════════════════════════════
# CHART 2 — Small multiple dot maps (Origins, Bebop, Global)
# ═══════════════════════════════════════════════════════════════════════════════
def draw_simple_landmass(ax, xlim, ylim):
    """Draw approximate continent outlines using matplotlib polygons.
    These are very simplified shapes for background context only."""
    from matplotlib.patches import Polygon
    from matplotlib.collections import PatchCollection

    land_color = '#dedad4'
    ocean_color = '#e8f0f5'

    ax.set_facecolor(ocean_color)

    # Simplified continent polygons (lon, lat) - very rough
    landmasses = [
        # Continental USA (rough)
        [(-125,48),(-70,47),(-66,44),(-67,44),(-70,42),(-72,41),(-75,38),(-76,35),
         (-80,32),(-81,31),(-81,29),(-87,30),(-88,30),(-90,29),(-97,26),(-97,26),
         (-97,26),(-100,22),(-105,21),(-115,22),(-117,30),(-124,37),(-124,40),(-125,48)],
        # Alaska
        [(-170,71),(-141,60),(-130,55),(-141,60),(-170,71)],
        # Canada (rough)
        [(-141,60),(-52,47),(-52,50),(-60,47),(-70,47),(-80,44),(-83,46),(-95,49),
         (-110,49),(-125,50),(-130,55),(-141,60)],
        # Mexico/Central America
        [(-117,30),(-97,26),(-90,16),(-83,10),(-77,8),(-75,8),(-77,8),
         (-80,10),(-85,11),(-90,14),(-90,16),(-100,22),(-105,21),(-117,30)],
        # Cuba / Caribbean (small dots skipped)
        [(-84,22),(-75,20),(-72,20),(-77,23),(-84,22)],
        # South America (rough)
        [(-80,10),(-77,8),(-73,4),(-52,-3),(-35,-5),(-35,-8),(-38,-12),(-40,-20),
         (-44,-23),(-52,-32),(-58,-38),(-63,-42),(-65,-55),(-68,-55),(-70,-50),
         (-72,-42),(-70,-30),(-65,-22),(-62,-15),(-58,-10),(-60,-5),(-55,5),
         (-50,6),(-48,0),(-50,-5),(-55,-10),(-58,-15),(-65,-20),(-68,-22),
         (-70,-18),(-70,-10),(-72,-5),(-74,0),(-76,2),(-77,5),(-80,7),(-80,10)],
        # UK/Ireland
        [(-6,50),(-2,50),(0,52),(1,53),(0,56),(-2,58),(-5,58),(-6,56),(-5,53),(-6,50)],
        # Europe (rough)
        [(-10,36),(36,36),(35,42),(28,41),(22,41),(15,44),(14,46),(8,44),(5,44),
         (2,51),(3,53),(8,55),(13,56),(15,58),(20,60),(25,61),(28,60),(27,56),
         (22,54),(18,54),(14,54),(10,55),(8,58),(5,58),(2,57),(-2,51),(-5,48),
         (-8,44),(-9,40),(-8,37),(-6,37),(-10,36)],
        # Scandinavia
        [(5,58),(8,58),(14,56),(18,57),(20,58),(25,60),(28,60),(27,56),(22,54),(14,54),(8,55),(5,58)],
        # Africa (rough)
        [(-18,15),(-16,20),(-17,21),(-15,23),(-10,30),(-2,35),(10,37),(25,37),(37,37),
         (43,12),(50,12),(43,12),(37,11),(42,11),(43,8),(42,4),(40,-2),(38,-10),
         (34,-18),(33,-25),(32,-30),(29,-34),(24,-34),(18,-34),(17,-30),(15,-22),
         (12,-18),(10,-10),(9,-5),(8,4),(5,6),(3,6),(-2,5),(-8,5),(-15,12),(-18,15)],
        # Middle East / Arabian Peninsula
        [(37,37),(43,37),(56,22),(60,22),(56,22),(43,12),(37,11),(37,37)],
        # Russia/Central Asia (very rough)
        [(28,60),(40,60),(60,70),(100,72),(140,72),(170,65),(140,55),(130,44),
         (100,50),(70,55),(60,60),(50,55),(40,55),(28,60)],
        # China/East Asia
        [(75,35),(100,50),(130,44),(125,32),(121,30),(115,24),(110,20),(100,22),
         (100,14),(102,10),(105,22),(110,22),(115,24),(120,30),(125,32),(130,35),
         (130,44),(125,48),(120,50),(110,54),(100,55),(75,40),(75,35)],
        # Japan
        [(130,32),(135,34),(140,36),(141,40),(140,43),(130,44),(130,40),(130,35),(130,32)],
        # Australia (rough)
        [(114,-22),(115,-34),(122,-34),(130,-33),(137,-35),(140,-38),(148,-38),
         (154,-28),(152,-24),(148,-20),(142,-11),(136,-12),(130,-14),(122,-18),
         (114,-22)],
        # South Asia / India
        [(60,22),(75,35),(88,26),(90,22),(88,16),(80,8),(78,8),(76,10),(72,18),(60,22)],
        # Southeast Asia
        [(100,14),(105,22),(110,22),(115,24),(120,14),(110,2),(105,-5),(102,4),
         (100,6),(100,14)],
    ]

    patches = []
    for pts in landmasses:
        poly = Polygon(pts, closed=True)
        patches.append(poly)

    collection = PatchCollection(patches, facecolor=land_color,
                                  edgecolor='#c8c4be', linewidth=0.3, zorder=1)
    ax.add_collection(collection)

    # US state borders (very rough grid lines for the US panels)
    ax.set_xlim(xlim)
    ax.set_ylim(ylim)


def make_chart2():
    eras_to_show = ["origins", "bebop", "global"]
    era_display = {
        "origins": "Origins (pre-1930)",
        "bebop":   "Bebop (1945–65)",
        "global":  "Global (2005–)",
    }
    era_bounds = {
        "origins": ((-108, -60), (22, 52)),
        "bebop":   ((-132, -60), (22, 52)),
        "global":  ((-168, 178), (-48, 78)),
    }

    fig, axes = plt.subplots(1, 3, figsize=(15, 5.2))
    fig.patch.set_facecolor(BG)

    fig.text(0.015, 0.97, "Three eras, three geographies",
             fontsize=15, fontweight='300', va='top', color=INK)
    fig.text(0.015, 0.915,
             "Birthplace of prominent jazz musicians. Dot size = number of musicians from that city.",
             fontsize=9, color=MUTED, va='top')

    for ax, era in zip(axes, eras_to_show):
        xlim, ylim = era_bounds[era]
        era_df = df[df['primary_era'] == era].copy()

        city_groups = era_df.groupby(
            ['birth_city', 'birth_country', 'lat', 'lon']
        ).size().reset_index(name='count')

        draw_simple_landmass(ax, xlim, ylim)

        # Plot dots
        for _, row in city_groups.iterrows():
            lon, lat = row['lon'], row['lat']
            n = row['count']
            # Skip if outside current view
            if not (xlim[0] <= lon <= xlim[1] and ylim[0] <= lat <= ylim[1]):
                continue
            size = 50 + n * 45
            ax.scatter(lon, lat, s=size, color=BLUE, alpha=0.82,
                       zorder=6, edgecolors='white', linewidth=0.8)
            label = row['birth_city']
            # Label all cities in Origins/Bebop; only notable in Global
            show_label = True
            if era == "global" and n < 2:
                show_label = False
            if show_label:
                if len(label) > 14:
                    label = label[:12] + "…"
                label_str = f"{label} ({n})" if n > 1 else label
                ax.annotate(
                    label_str,
                    (lon, lat),
                    textcoords="offset points",
                    xytext=(6, 5),
                    fontsize=5.8,
                    color=INK,
                    zorder=7,
                    bbox=dict(boxstyle='round,pad=0.15', fc='white', alpha=0.55, lw=0),
                )

        ax.set_title(era_display[era], fontsize=10, fontweight='500',
                     color=INK, pad=8, loc='center')

        for spine in ax.spines.values():
            spine.set_color(GRID)
            spine.set_linewidth(0.8)
        ax.set_xticks([])
        ax.set_yticks([])

        n_total = len(era_df)
        ax.text(0.02, 0.05, f"n = {n_total} musicians",
                transform=ax.transAxes, fontsize=7.5, color=MUTED, zorder=8)

    plt.tight_layout(rect=[0, 0, 1, 0.90], pad=1.0)
    out = os.path.join(OUTPUT_DIR, "chart2_maps.png")
    fig.savefig(out, dpi=150, bbox_inches='tight', facecolor=BG)
    plt.close()
    print(f"Saved {out}")

# ═══════════════════════════════════════════════════════════════════════════════
# CHART 3 — Stacked bar chart: top regions per era (detailed)
# ═══════════════════════════════════════════════════════════════════════════════
def make_chart3():
    fig, ax = plt.subplots(figsize=(11, 6))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)

    # Show more granular regions
    regions_ordered = [
        "US South",
        "US Northeast",
        "US Midwest/West",
        "UK",
        "Latin America/Caribbean",
        "Europe/Israel",
        "Canada",
        "Africa",
        "Asia/Pacific",
        "Middle East",
        "US Other",
    ]
    # Filter to only regions that appear
    regions_present = [r for r in regions_ordered if r in all_regions]

    x = np.arange(len(ERA_ORDER))
    width = 0.6

    bottoms = np.zeros(len(ERA_ORDER))
    legend_handles = []

    for region in regions_present:
        vals = []
        for era in ERA_ORDER:
            total = era_totals[era]
            count = era_matrix.loc[era, region] if region in era_matrix.columns else 0
            vals.append(count / total if total > 0 else 0)
        vals = np.array(vals)
        color = REGION_COLORS.get(region, '#aaaaaa')
        bars = ax.bar(x, vals, bottom=bottoms, color=color, alpha=0.88,
                      width=width, label=region, zorder=3)

        # Add labels for large-enough segments
        for i, (xi, h) in enumerate(zip(x, vals)):
            if h > 0.09:
                mid = bottoms[i] + h / 2
                ax.text(xi, mid, f"{h*100:.0f}%",
                        ha='center', va='center', fontsize=7.5,
                        color='white', fontweight='600', zorder=4)
        bottoms += vals
        legend_handles.append(mpatches.Patch(color=color, alpha=0.88, label=region))

    ax.set_xlim(-0.5, len(ERA_ORDER) - 0.5)
    ax.set_ylim(0, 1.02)
    ax.set_xticks(x)
    ax.set_xticklabels([ERA_SHORT[e] for e in ERA_ORDER], fontsize=9.5, color=INK)
    ax.set_ylabel("Share of musicians", fontsize=9, color=MUTED)
    ax.yaxis.set_major_formatter(mticker.PercentFormatter(xmax=1, decimals=0))

    for spine in ['top', 'right']:
        ax.spines[spine].set_visible(False)
    for spine in ['bottom', 'left']:
        ax.spines[spine].set_color(GRID)
    ax.grid(True, axis='y', color=GRID, linewidth=0.6, zorder=0)
    ax.tick_params(axis='both', colors=MUTED, length=0)

    ax.set_title("Where jazz musicians were born, by era",
                 fontsize=15, fontweight='300', pad=26, loc='left', color=INK)
    ax.text(0, 1.02,
            "Birthplace region of prominent jazz musicians, grouped by era.",
            transform=ax.transAxes, fontsize=9, color=MUTED)

    # Sample counts
    for i, era in enumerate(ERA_ORDER):
        n = int(era_totals[era])
        ax.annotate(f"n={n}", (i, -0.055),
                    xycoords=('data', 'axes fraction'),
                    ha='center', fontsize=7.5, color=MUTED)

    # Legend — two columns, outside right
    ax.legend(handles=legend_handles,
              loc='upper left', bbox_to_anchor=(1.01, 1.0),
              fontsize=8, frameon=False, labelcolor=INK,
              title="Birth region", title_fontsize=8)

    plt.tight_layout()
    out = os.path.join(OUTPUT_DIR, "chart3_regions.png")
    fig.savefig(out, dpi=150, bbox_inches='tight', facecolor=BG)
    plt.close()
    print(f"Saved {out}")

# ── Run all charts ─────────────────────────────────────────────────────────────
print("\nGenerating charts...")
make_chart1()
make_chart2()
make_chart3()
print("\nAll charts saved to output/")

# ── Print final narrative stats ───────────────────────────────────────────────
print("\n=== KEY STATS FOR NARRATIVE ===")
print(f"  Total musicians: {len(df)}")
print(f"  Origins era — US South share: {origins_south_pct:.1f}%")
print(f"  Global era — non-US share: {global_non_us_pct:.1f}%")
print(f"  HHI range: {min(hhi_per_era.values()):.3f} (most dispersed) to {max(hhi_per_era.values()):.3f} (most concentrated)")
print(f"  Peak HHI era: {max(hhi_per_era, key=hhi_per_era.get)}")
print(f"  UK share post-1980 musicians: {uk_post1980:.1f}%")
print(f"  UK share pre-1980 musicians: {uk_pre1980:.1f}%")
print(f"  London % of musicians born 1980+: {london_pct_recent:.1f}%")
