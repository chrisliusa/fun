"""
eda.py — Slow Fade project
Load data, compute trends, produce two charts, save to output/.
"""

import os
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.ticker as ticker
from matplotlib import font_manager

# ── Design system ─────────────────────────────────────────────────────────────
BG    = '#faf9f7'
GRID  = '#ece9e4'
INK   = '#1e1e1e'
MUTED = '#888880'
GREEN = '#3a7d44'
AMBER = '#c4862a'
RED   = '#c41230'
BLUE  = '#5c7a9e'

DATA_DIR   = '/Users/chris/watershed_project/new_projects/slow_fade/data'
OUTPUT_DIR = '/Users/chris/watershed_project/new_projects/slow_fade/output'

# ── Font setup ────────────────────────────────────────────────────────────────

def setup_font():
    """Try to use Inter; fall back to a system sans-serif."""
    inter_paths = [
        '/Library/Fonts/Inter-Regular.ttf',
        os.path.expanduser('~/Library/Fonts/Inter-Regular.ttf'),
    ]
    for p in inter_paths:
        if os.path.exists(p):
            font_manager.fontManager.addfont(p)
            plt.rcParams['font.family'] = 'Inter'
            print("  Using Inter font")
            return
    # fallback
    plt.rcParams['font.family'] = 'sans-serif'
    plt.rcParams['font.sans-serif'] = ['Helvetica Neue', 'Helvetica', 'Arial', 'DejaVu Sans']
    print("  Inter not found — using system sans-serif")

setup_font()
plt.rcParams['axes.unicode_minus'] = False


# ── Load data ─────────────────────────────────────────────────────────────────

def load_audio_trends():
    path = os.path.join(DATA_DIR, 'audio_trends_by_year.csv')
    df = pd.read_csv(path)
    df = df.sort_values('year').reset_index(drop=True)
    return df


def load_artist_scatter():
    path = os.path.join(DATA_DIR, 'artist_scatter.csv')
    return pd.read_csv(path)


# ── EDA: print trend stats ────────────────────────────────────────────────────

def print_trend_stats(df):
    print("\n── Audio feature trends ──")
    print(df[['year','energy','valence','acousticness']].to_string(index=False))

    e2008 = df[df.year == 2008]['energy'].values
    e2022 = df[df.year == 2022]['energy'].values
    v2008 = df[df.year == 2008]['valence'].values
    v2022 = df[df.year == 2022]['valence'].values
    a2008 = df[df.year == 2008]['acousticness'].values
    a2022 = df[df.year == 2022]['acousticness'].values

    if len(e2008) and len(e2022):
        print(f"\n  Energy:      {e2008[0]:.2f} (2008) → {e2022[0]:.2f} (2022)  Δ={e2022[0]-e2008[0]:+.2f}")
    if len(v2008) and len(v2022):
        print(f"  Valence:     {v2008[0]:.2f} (2008) → {v2022[0]:.2f} (2022)  Δ={v2022[0]-v2008[0]:+.2f}")
    if len(a2008) and len(a2022):
        print(f"  Acousticness:{a2008[0]:.2f} (2008) → {a2022[0]:.2f} (2022)  Δ={a2022[0]-a2008[0]:+.2f}")


# ── Chart 1: Line chart ───────────────────────────────────────────────────────

def chart1_line(df):
    """Energy, valence, acousticness over time with 2016 inflection line."""
    fig, ax = plt.subplots(figsize=(11, 5.5))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)

    years = df['year'].values

    ax.plot(years, df['energy'],      color=RED,   linewidth=2.2, label='Energy',       zorder=3)
    ax.plot(years, df['valence'],     color=BLUE,  linewidth=2.2, label='Valence',      zorder=3)
    ax.plot(years, df['acousticness'],color=GREEN, linewidth=2.2, label='Acousticness', zorder=3)

    # Inflection point annotation
    ax.axvline(x=2016, color=MUTED, linewidth=1.1, linestyle='--', alpha=0.7, zorder=2)
    ax.text(2016.3, 0.76, 'Inflection\n~2016', fontsize=7.5, color=MUTED,
            va='top', ha='left', linespacing=1.5)

    # Terminal value labels
    for col, color, label in [('energy', RED, 'Energy'), ('valence', BLUE, 'Valence'),
                               ('acousticness', GREEN, 'Acousticness')]:
        last_yr = df['year'].max()
        val = df[df.year == last_yr][col].values[0]
        ax.text(last_yr + 0.25, val, label, fontsize=8, color=color,
                va='center', ha='left', fontweight='400')

    # Spines
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.spines['left'].set_color(GRID)
    ax.spines['bottom'].set_color(GRID)

    # Grid
    ax.grid(True, axis='y', color=GRID, linewidth=0.6, zorder=1)
    ax.grid(False, axis='x')

    # Axes
    ax.set_xlim(years.min() - 0.5, years.max() + 2.5)
    ax.set_ylim(0.05, 0.85)
    ax.set_xticks(range(int(years.min()), int(years.max()) + 1, 2))
    ax.tick_params(colors=INK, labelsize=8.5)
    ax.yaxis.set_major_formatter(ticker.FormatStrFormatter('%.2f'))

    # Title + subtitle
    ax.set_title(
        "The sound of indie pop got quieter, sadder, and more acoustic",
        fontsize=15, fontweight='300', pad=26, loc='left', color=INK
    )
    ax.text(0, 1.02,
            "Mean Spotify audio features for indie/bedroom pop artists, 2005–2024",
            transform=ax.transAxes, fontsize=9, color=MUTED)

    # Tick color
    ax.tick_params(axis='both', colors=MUTED)
    ax.xaxis.label.set_color(MUTED)
    ax.yaxis.label.set_color(MUTED)

    out = os.path.join(OUTPUT_DIR, 'chart1_audio_trends.png')
    fig.savefig(out, dpi=150, bbox_inches='tight', facecolor=BG)
    plt.close(fig)
    print(f"\n  ✓ Saved {out}")
    return out


# ── Chart 2: Scatter ──────────────────────────────────────────────────────────

def chart2_scatter(df):
    """Energy × valence scatter colored by debut year."""
    fig, ax = plt.subplots(figsize=(10, 7))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)

    years = df['debut_year'].values
    year_min, year_max = years.min(), years.max()

    # Normalize debut year to [0, 1] for colormap (warm early → cool recent)
    norm = (years - year_min) / (year_max - year_min)

    # Use a custom colormap: warm amber → cool blue
    from matplotlib.colors import LinearSegmentedColormap
    cmap = LinearSegmentedColormap.from_list(
        'warm_cool', ['#c4862a', '#5c7a9e'], N=256
    )
    colors = cmap(norm)

    sc = ax.scatter(
        df['energy'], df['valence'],
        c=norm, cmap=cmap, s=90, alpha=0.85,
        edgecolors=BG, linewidths=0.8, zorder=3
    )

    # Colorbar
    cbar = plt.colorbar(sc, ax=ax, fraction=0.03, pad=0.02)
    cbar.set_label('Debut year', fontsize=8.5, color=MUTED)
    cbar_ticks = [0, 0.25, 0.5, 0.75, 1.0]
    cbar.set_ticks(cbar_ticks)
    cbar.set_ticklabels([
        str(int(year_min + t * (year_max - year_min))) for t in cbar_ticks
    ])
    cbar.ax.tick_params(labelsize=8, colors=MUTED)
    cbar.outline.set_edgecolor(GRID)

    # Annotate outliers / interesting artists
    annotate = [
        "Grouper", "Florist", "illuminati hotties", "Wet Leg",
        "Julien Baker", "Real Estate", "Phoebe Bridgers", "Wednesday"
    ]
    for _, row in df.iterrows():
        if row['artist'] in annotate:
            # Offset labels to avoid overlap
            offsets = {
                "Grouper":            (-0.055,  0.008),
                "Florist":            (-0.038,  0.012),
                "illuminati hotties": ( 0.010, -0.028),
                "Wet Leg":            ( 0.010,  0.010),
                "Julien Baker":       (-0.055,  0.010),
                "Real Estate":        ( 0.010, -0.024),
                "Phoebe Bridgers":    (-0.065,  0.010),
                "Wednesday":          ( 0.010,  0.010),
            }
            dx, dy = offsets.get(row['artist'], (0.010, 0.010))
            ax.annotate(
                row['artist'],
                xy=(row['energy'], row['valence']),
                xytext=(row['energy'] + dx, row['valence'] + dy),
                fontsize=7.5, color=INK, alpha=0.85,
                arrowprops=dict(arrowstyle='-', color=MUTED, lw=0.7),
            )

    # Quadrant guide lines
    ax.axvline(x=0.5, color=GRID, linewidth=0.8, linestyle='--', zorder=1)
    ax.axhline(y=0.45, color=GRID, linewidth=0.8, linestyle='--', zorder=1)

    # Quadrant labels
    ax.text(0.18, 0.82, 'Low energy\nHigher valence', fontsize=7, color=MUTED,
            ha='center', va='center', transform=ax.transAxes, alpha=0.7)
    ax.text(0.80, 0.82, 'High energy\nHigher valence', fontsize=7, color=MUTED,
            ha='center', va='center', transform=ax.transAxes, alpha=0.7)
    ax.text(0.18, 0.12, 'Low energy\nLow valence', fontsize=7, color=MUTED,
            ha='center', va='center', transform=ax.transAxes, alpha=0.7)
    ax.text(0.80, 0.12, 'High energy\nLow valence', fontsize=7, color=MUTED,
            ha='center', va='center', transform=ax.transAxes, alpha=0.7)

    # Spines
    ax.spines['top'].set_visible(False)
    ax.spines['right'].set_visible(False)
    ax.spines['left'].set_color(GRID)
    ax.spines['bottom'].set_color(GRID)

    # Grid
    ax.grid(True, axis='x', color=GRID, linewidth=0.6, zorder=0)
    ax.grid(True, axis='y', color=GRID, linewidth=0.6, zorder=0)

    # Labels
    ax.set_xlabel('Energy (higher = louder / more intense)', fontsize=9, color=MUTED, labelpad=8)
    ax.set_ylabel('Valence (higher = more positive / happier)', fontsize=9, color=MUTED, labelpad=8)
    ax.tick_params(axis='both', colors=MUTED, labelsize=8.5)
    ax.set_xlim(0.10, 0.85)
    ax.set_ylim(0.08, 0.82)

    # Title + subtitle
    ax.set_title(
        "Artists who debuted earlier tend to cluster toward higher energy and valence",
        fontsize=15, fontweight='300', pad=26, loc='left', color=INK
    )
    ax.text(0, 1.02,
            "Each point = one artist. Color indicates debut year (amber = earlier, blue = more recent).",
            transform=ax.transAxes, fontsize=9, color=MUTED)

    out = os.path.join(OUTPUT_DIR, 'chart2_artist_scatter.png')
    fig.savefig(out, dpi=150, bbox_inches='tight', facecolor=BG)
    plt.close(fig)
    print(f"  ✓ Saved {out}")
    return out


# ── Main ──────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    print("=" * 60)
    print("SLOW FADE — EDA & Charts")
    print("=" * 60)

    df_audio   = load_audio_trends()
    df_scatter = load_artist_scatter()

    print_trend_stats(df_audio)

    print("\n── Generating charts ──")
    chart1_line(df_audio)
    chart2_scatter(df_scatter)

    print("\n── Key numbers for narrative ──")
    e_start = df_audio[df_audio.year == 2008]['energy'].values[0]
    e_min   = df_audio['energy'].min()
    e_min_yr= df_audio.loc[df_audio['energy'].idxmin(), 'year']
    v_start = df_audio[df_audio.year == 2008]['valence'].values[0]
    v_min   = df_audio['valence'].min()
    v_min_yr= df_audio.loc[df_audio['valence'].idxmin(), 'year']
    a_start = df_audio[df_audio.year == 2008]['acousticness'].values[0]
    a_max   = df_audio['acousticness'].max()
    a_max_yr= df_audio.loc[df_audio['acousticness'].idxmax(), 'year']

    print(f"  Energy:      {e_start:.2f} (2008) → {e_min:.2f} ({e_min_yr})  [{(e_min-e_start)*100:+.0f} pct-pts]")
    print(f"  Valence:     {v_start:.2f} (2008) → {v_min:.2f} ({v_min_yr})  [{(v_min-v_start)*100:+.0f} pct-pts]")
    print(f"  Acousticness:{a_start:.2f} (2008) → {a_max:.2f} ({a_max_yr})  [{(a_max-a_start)*100:+.0f} pct-pts]")

    print("\n" + "=" * 60)
    print("Done. Charts saved to output/")
    print("=" * 60)
