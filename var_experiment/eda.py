"""
eda.py
Load all downloaded CSVs, compute per-season metrics, run diff-in-diff regressions,
and produce three charts saved to output/.
"""

import os
import glob
import warnings
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import statsmodels.formula.api as smf
from matplotlib import rcParams

warnings.filterwarnings("ignore")

# ── paths ─────────────────────────────────────────────────────────────────────
DATA_DIR   = "/Users/chris/watershed_project/new_projects/var_experiment/data"
OUTPUT_DIR = "/Users/chris/watershed_project/new_projects/var_experiment/output"
os.makedirs(OUTPUT_DIR, exist_ok=True)

# ── design system ─────────────────────────────────────────────────────────────
BG    = '#faf9f7'
GRID  = '#ece9e4'
INK   = '#1e1e1e'
MUTED = '#888880'
GREEN = '#3a7d44'
AMBER = '#c4862a'
RED   = '#c41230'
BLUE  = '#5c7a9e'

rcParams['font.family'] = 'sans-serif'
rcParams['font.sans-serif'] = ['Inter', 'Helvetica Neue', 'Arial', 'sans-serif']
rcParams['text.color'] = INK
rcParams['axes.labelcolor'] = INK
rcParams['xtick.color'] = INK
rcParams['ytick.color'] = INK

# ── season metadata ───────────────────────────────────────────────────────────
SEASON_CODES = ["1516","1617","1718","1819","1920","2021","2122","2223","2324"]
SEASON_LABELS = {
    "1516": "2015-16", "1617": "2016-17", "1718": "2017-18", "1819": "2018-19",
    "1920": "2019-20", "2021": "2020-21", "2122": "2021-22", "2223": "2022-23",
    "2324": "2023-24",
}
# x-axis positions (integer)
SEASON_X = {code: i for i, code in enumerate(SEASON_CODES)}

VAR_SEASON = "1920"   # first PL season with VAR
VAR_X = SEASON_X[VAR_SEASON]  # = 4

COVID_SEASONS = {"1920", "2021"}  # played behind closed doors


# ── load data ─────────────────────────────────────────────────────────────────
def load_all() -> pd.DataFrame:
    rows = []
    for season in SEASON_CODES:
        for league, code in [("PL", "PremierLeague"), ("Championship", "Championship")]:
            path = os.path.join(DATA_DIR, f"{code}_{season}.csv")
            if not os.path.exists(path):
                print(f"  [MISSING] {path}")
                continue
            df = pd.read_csv(path, encoding="latin1", low_memory=False)
            # keep only rows with valid result
            df = df[df["FTR"].isin(["H","D","A"])].copy()
            df["season"] = season
            df["league"] = league
            rows.append(df)
    return pd.concat(rows, ignore_index=True)


# ── compute per-season metrics ────────────────────────────────────────────────
def season_metrics(df: pd.DataFrame) -> pd.DataFrame:
    records = []
    for (season, league), g in df.groupby(["season", "league"]):
        n = len(g)
        goals_pg       = (g["FTHG"] + g["FTAG"]).mean()
        home_goals_pg  = g["FTHG"].mean()
        away_goals_pg  = g["FTAG"].mean()
        home_win_rate  = (g["FTR"] == "H").mean()
        draw_rate      = (g["FTR"] == "D").mean()
        away_win_rate  = (g["FTR"] == "A").mean()

        cards_pg = 0.0
        for col in ["HY","AY","HR","AR"]:
            if col in g.columns:
                cards_pg += g[col].fillna(0).mean()

        records.append({
            "season": season,
            "league": league,
            "n_games": n,
            "goals_pg": goals_pg,
            "home_goals_pg": home_goals_pg,
            "away_goals_pg": away_goals_pg,
            "home_win_rate": home_win_rate,
            "draw_rate": draw_rate,
            "away_win_rate": away_win_rate,
            "cards_pg": cards_pg,
            "season_label": SEASON_LABELS[season],
            "season_x": SEASON_X[season],
            "is_covid": season in COVID_SEASONS,
        })
    return pd.DataFrame(records).sort_values(["league","season"])


# ── diff-in-diff regression ───────────────────────────────────────────────────
def run_did(metrics: pd.DataFrame, outcome: str) -> dict:
    """
    Outcome = b0 + b1(PL) + b2(PostVAR) + b3(PL*PostVAR) + e
    b3 is the DiD causal estimate.
    """
    df = metrics.copy()
    df["is_pl"]      = (df["league"] == "PL").astype(int)
    df["post_var"]   = df["season"].apply(
        lambda s: 1 if SEASON_X[s] >= VAR_X else 0
    )
    df["pl_post"]    = df["is_pl"] * df["post_var"]

    # weight by number of games for precision
    model = smf.wls(
        f"{outcome} ~ is_pl + post_var + pl_post",
        data=df,
        weights=df["n_games"],
    ).fit()

    return {
        "b0":       model.params["Intercept"],
        "b1_pl":    model.params["is_pl"],
        "b2_post":  model.params["post_var"],
        "b3_did":   model.params["pl_post"],
        "b3_pval":  model.pvalues["pl_post"],
        "b3_ci":    model.conf_int().loc["pl_post"].tolist(),
        "r2":       model.rsquared,
        "model":    model,
    }


# ── chart helpers ─────────────────────────────────────────────────────────────
def style_ax(ax):
    ax.set_facecolor(BG)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_color(GRID)
    ax.spines["bottom"].set_color(GRID)
    ax.tick_params(axis="both", which="both", length=0, labelsize=9)
    ax.grid(True, axis="y", color=GRID, linewidth=0.6)


def set_season_xticks(ax, metrics):
    xs = sorted(metrics["season_x"].unique())
    labels = [SEASON_LABELS[SEASON_CODES[x]] for x in xs]
    ax.set_xticks(xs)
    ax.set_xticklabels(labels, rotation=35, ha="right", fontsize=8.5)


# ── chart 1: goals per game ───────────────────────────────────────────────────
def chart_goals(metrics: pd.DataFrame, did: dict):
    pl   = metrics[metrics["league"] == "PL"].sort_values("season_x")
    chmp = metrics[metrics["league"] == "Championship"].sort_values("season_x")

    fig, ax = plt.subplots(figsize=(10, 5))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)

    ax.plot(pl["season_x"],   pl["goals_pg"],   color=BLUE,  lw=2.2, marker="o",
            markersize=5, label="Premier League", zorder=3)
    ax.plot(chmp["season_x"], chmp["goals_pg"], color=AMBER, lw=2.2, marker="o",
            markersize=5, label="Championship", zorder=3)

    # highlight COVID seasons
    for season in COVID_SEASONS:
        x = SEASON_X[season]
        ax.axvspan(x - 0.4, x + 0.4, color=MUTED, alpha=0.10, zorder=1)

    # VAR introduction line
    ax.axvline(VAR_X - 0.5, color=INK, lw=1.2, ls="--", alpha=0.55, zorder=2)
    ymin, ymax = ax.get_ylim()
    ax.text(VAR_X - 0.45, ymax - (ymax - ymin) * 0.05,
            "VAR introduced →", fontsize=8, color=INK, alpha=0.7, va="top")

    style_ax(ax)
    set_season_xticks(ax, metrics)
    ax.set_ylabel("Goals per game", fontsize=9)
    ax.legend(fontsize=9, frameon=False)

    did_str = f"DiD estimate: {did['b3_did']:+.3f} goals/game (p={did['b3_pval']:.3f})"
    ax.set_title("Goals per game — Premier League vs Championship (2015–2024)",
                 fontsize=15, fontweight="300", pad=26, loc="left", color=INK)
    ax.text(0, 1.02, did_str, transform=ax.transAxes, fontsize=9, color=MUTED)

    fig.tight_layout()
    path = os.path.join(OUTPUT_DIR, "chart1_goals_per_game.png")
    fig.savefig(path, dpi=150, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [SAVED] {path}")


# ── chart 2: home win rate ────────────────────────────────────────────────────
def chart_home_win(metrics: pd.DataFrame, did: dict):
    pl   = metrics[metrics["league"] == "PL"].sort_values("season_x")
    chmp = metrics[metrics["league"] == "Championship"].sort_values("season_x")

    fig, ax = plt.subplots(figsize=(10, 5))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)

    ax.plot(pl["season_x"],   pl["home_win_rate"] * 100,   color=BLUE,  lw=2.2,
            marker="o", markersize=5, label="Premier League", zorder=3)
    ax.plot(chmp["season_x"], chmp["home_win_rate"] * 100, color=AMBER, lw=2.2,
            marker="o", markersize=5, label="Championship", zorder=3)

    # COVID shading
    _ymin_hw, _ymax_hw = ax.get_ylim()
    for season in COVID_SEASONS:
        x = SEASON_X[season]
        ax.axvspan(x - 0.4, x + 0.4, color=MUTED, alpha=0.10, zorder=1)
        ax.text(x, _ymin_hw + (_ymax_hw - _ymin_hw) * 0.02,
                "COVID\n(no crowd)", fontsize=7, color=MUTED, ha="center", va="bottom")

    ax.axvline(VAR_X - 0.5, color=INK, lw=1.2, ls="--", alpha=0.55, zorder=2)
    ymin2, ymax2 = ax.get_ylim()
    ax.text(VAR_X - 0.45, ymax2 - (ymax2 - ymin2) * 0.05,
            "VAR introduced →", fontsize=8, color=INK, alpha=0.7, va="top")

    style_ax(ax)
    set_season_xticks(ax, metrics)
    ax.set_ylabel("Home win rate (%)", fontsize=9)
    ax.legend(fontsize=9, frameon=False)

    did_str = f"DiD estimate: {did['b3_did']*100:+.2f} pct pts (p={did['b3_pval']:.3f})"
    ax.set_title("Home win rate — Premier League vs Championship (2015–2024)",
                 fontsize=15, fontweight="300", pad=26, loc="left", color=INK)
    ax.text(0, 1.02, did_str, transform=ax.transAxes, fontsize=9, color=MUTED)

    fig.tight_layout()
    path = os.path.join(OUTPUT_DIR, "chart2_home_win_rate.png")
    fig.savefig(path, dpi=150, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [SAVED] {path}")


# ── chart 3: 2×2 diff-in-diff bar chart ──────────────────────────────────────
def chart_did_bars(metrics: pd.DataFrame, did: dict):
    """
    2×2: PL pre / PL post / Championship pre / Championship post
    on home win rate. Arrow shows the within-PL change.
    """
    def mean_hw(league, pre_post):
        rows = metrics[metrics["league"] == league].copy()
        rows["post_var"] = rows["season"].apply(
            lambda s: "post" if SEASON_X[s] >= VAR_X else "pre"
        )
        return rows[rows["post_var"] == pre_post]["home_win_rate"].mean() * 100

    pl_pre    = mean_hw("PL", "pre")
    pl_post   = mean_hw("PL", "post")
    ch_pre    = mean_hw("Championship", "pre")
    ch_post   = mean_hw("Championship", "post")

    fig, ax = plt.subplots(figsize=(9, 5.5))
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)

    xs = [0, 1, 2.5, 3.5]
    vals = [pl_pre, pl_post, ch_pre, ch_post]
    colors_bar = [BLUE, BLUE, AMBER, AMBER]
    alphas = [0.45, 1.0, 0.45, 1.0]

    bars = ax.bar(xs, vals, width=0.7, color=colors_bar,
                  alpha=1.0, zorder=3)
    for bar, alpha in zip(bars, alphas):
        bar.set_alpha(alpha)

    # annotate bar values
    for x, v in zip(xs, vals):
        ax.text(x, v + 0.4, f"{v:.1f}%", ha="center", va="bottom",
                fontsize=10, fontweight="500", color=INK)

    # arrow showing PL change
    ax.annotate(
        "", xy=(1, pl_post + 2.5), xytext=(0, pl_pre + 2.5),
        arrowprops=dict(arrowstyle="->", color=BLUE, lw=1.8),
    )
    pl_delta = pl_post - pl_pre
    ax.text(0.5, max(pl_pre, pl_post) + 3.5,
            f"{pl_delta:+.1f} ppt", ha="center", fontsize=9,
            color=BLUE, fontweight="500")

    # arrow showing Championship change
    ax.annotate(
        "", xy=(3.5, ch_post + 2.5), xytext=(2.5, ch_pre + 2.5),
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=1.8),
    )
    ch_delta = ch_post - ch_pre
    ax.text(3.0, max(ch_pre, ch_post) + 3.5,
            f"{ch_delta:+.1f} ppt", ha="center", fontsize=9,
            color=AMBER, fontweight="500")

    ax.set_xticks(xs)
    ax.set_xticklabels(["PL\nPre-VAR\n(2015–19)", "PL\nPost-VAR\n(2019–24)",
                         "Championship\nPre (2015–19)", "Championship\nPost (2019–24)"],
                       fontsize=9)
    ax.set_ylabel("Home win rate (%)", fontsize=9)

    did_val  = did["b3_did"] * 100
    did_pval = did["b3_pval"]
    sig_star = "**" if did_pval < 0.05 else ("*" if did_pval < 0.1 else "")
    subtitle = (
        f"DiD estimate: {did_val:+.2f} ppt {sig_star}  "
        f"(p={did_pval:.3f}) — PL change minus Championship change"
    )

    ax.set_title(
        "Home advantage fell in the PL after VAR. Not in the Championship.",
        fontsize=15, fontweight="300", pad=26, loc="left", color=INK,
    )
    ax.text(0, 1.02, subtitle, transform=ax.transAxes, fontsize=9, color=MUTED)

    pl_patch   = mpatches.Patch(color=BLUE,  label="Premier League")
    ch_patch   = mpatches.Patch(color=AMBER, label="Championship")
    ax.legend(handles=[pl_patch, ch_patch], fontsize=9, frameon=False, loc="lower right")

    style_ax(ax)
    ax.spines["bottom"].set_visible(False)
    ax.set_ylim(0, max(vals) + 10)

    fig.tight_layout()
    path = os.path.join(OUTPUT_DIR, "chart3_did_home_advantage.png")
    fig.savefig(path, dpi=150, bbox_inches="tight", facecolor=BG)
    plt.close(fig)
    print(f"  [SAVED] {path}")


# ── main ──────────────────────────────────────────────────────────────────────
def main():
    print("Loading data...")
    df = load_all()
    print(f"  {len(df):,} match records loaded\n")

    print("Computing per-season metrics...")
    metrics = season_metrics(df)
    print(metrics[["season_label","league","n_games","goals_pg",
                    "home_win_rate","cards_pg"]].to_string(index=False))
    metrics.to_csv(os.path.join(OUTPUT_DIR, "season_metrics.csv"), index=False)
    print()

    print("Running diff-in-diff regressions...")
    did_goals     = run_did(metrics, "goals_pg")
    did_home_win  = run_did(metrics, "home_win_rate")
    did_cards     = run_did(metrics, "cards_pg")

    print(f"\n  Goals/game DiD (b3):     {did_goals['b3_did']:+.4f}  "
          f"p={did_goals['b3_pval']:.4f}")
    print(f"  Home win rate DiD (b3):  {did_home_win['b3_did']:+.4f}  "
          f"p={did_home_win['b3_pval']:.4f}")
    print(f"  Cards/game DiD (b3):     {did_cards['b3_did']:+.4f}  "
          f"p={did_cards['b3_pval']:.4f}")

    # print full summaries to a text file
    with open(os.path.join(OUTPUT_DIR, "regression_results.txt"), "w") as fh:
        for name, res in [("Goals/game", did_goals),
                           ("Home win rate", did_home_win),
                           ("Cards/game", did_cards)]:
            fh.write(f"\n{'='*60}\n{name}\n{'='*60}\n")
            fh.write(res["model"].summary().as_text())
            fh.write("\n")

    print("\nGenerating charts...")
    chart_goals(metrics, did_goals)
    chart_home_win(metrics, did_home_win)
    chart_did_bars(metrics, did_home_win)

    print("\nKey numbers for narrative:")
    pl = metrics[metrics["league"] == "PL"].copy()
    ch = metrics[metrics["league"] == "Championship"].copy()

    def split(df):
        pre  = df[df["season"].apply(lambda s: SEASON_X[s] < VAR_X)]
        post = df[df["season"].apply(lambda s: SEASON_X[s] >= VAR_X)]
        return pre, post

    pl_pre, pl_post   = split(pl)
    ch_pre, ch_post   = split(ch)

    print(f"  PL goals/game:   pre={pl_pre['goals_pg'].mean():.3f}  "
          f"post={pl_post['goals_pg'].mean():.3f}  "
          f"delta={pl_post['goals_pg'].mean()-pl_pre['goals_pg'].mean():+.3f}")
    print(f"  Chmp goals/game: pre={ch_pre['goals_pg'].mean():.3f}  "
          f"post={ch_post['goals_pg'].mean():.3f}  "
          f"delta={ch_post['goals_pg'].mean()-ch_pre['goals_pg'].mean():+.3f}")
    print(f"  PL home win%:    pre={pl_pre['home_win_rate'].mean()*100:.1f}%  "
          f"post={pl_post['home_win_rate'].mean()*100:.1f}%  "
          f"delta={( pl_post['home_win_rate'].mean()-pl_pre['home_win_rate'].mean())*100:+.1f}ppt")
    print(f"  Chmp home win%:  pre={ch_pre['home_win_rate'].mean()*100:.1f}%  "
          f"post={ch_post['home_win_rate'].mean()*100:.1f}%  "
          f"delta={(ch_post['home_win_rate'].mean()-ch_pre['home_win_rate'].mean())*100:+.1f}ppt")
    print(f"  PL cards/game:   pre={pl_pre['cards_pg'].mean():.3f}  "
          f"post={pl_post['cards_pg'].mean():.3f}  "
          f"delta={pl_post['cards_pg'].mean()-pl_pre['cards_pg'].mean():+.3f}")
    print(f"  Chmp cards/game: pre={ch_pre['cards_pg'].mean():.3f}  "
          f"post={ch_post['cards_pg'].mean():.3f}  "
          f"delta={ch_post['cards_pg'].mean()-ch_pre['cards_pg'].mean():+.3f}")
    print("\nDone.")


if __name__ == "__main__":
    main()
