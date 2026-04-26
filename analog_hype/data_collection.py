"""
data_collection.py
Analog Hype Cycle — Project E
Pulls Google Trends data for film cameras and attempts KEH.com price scraping.
"""

import time
import pandas as pd
import requests
from bs4 import BeautifulSoup
from pytrends.request import TrendReq
import json
import os

DATA_DIR = "/Users/chris/watershed_project/new_projects/analog_hype/data"

# ── Camera list ──────────────────────────────────────────────────────────────
CAMERAS = [
    {"name": "Contax T2",             "search_term": "Contax T2",                  "approx_2015_price": 150,  "approx_2021_peak": 900,  "approx_2024_price": 650},
    {"name": "Olympus Stylus Epic",   "search_term": "Olympus Stylus Epic mju",     "approx_2015_price": 60,   "approx_2021_peak": 350,  "approx_2024_price": 280},
    {"name": "Nikon L35AF",           "search_term": "Nikon L35AF",                 "approx_2015_price": 80,   "approx_2021_peak": 450,  "approx_2024_price": 380},
    {"name": "Canon Sure Shot Supreme","search_term": "Canon Sure Shot Supreme",    "approx_2015_price": 35,   "approx_2021_peak": 180,  "approx_2024_price": 150},
    {"name": "Yashica T4",            "search_term": "Yashica T4",                  "approx_2015_price": 80,   "approx_2021_peak": 400,  "approx_2024_price": 280},
    {"name": "Ricoh GR1",             "search_term": "Ricoh GR1 film",              "approx_2015_price": 120,  "approx_2021_peak": 600,  "approx_2024_price": 550},
    {"name": "Canon AE-1",            "search_term": "Canon AE-1 film camera",      "approx_2015_price": 60,   "approx_2021_peak": 180,  "approx_2024_price": 150},
    {"name": "Pentax K1000",          "search_term": "Pentax K1000",                "approx_2015_price": 45,   "approx_2021_peak": 120,  "approx_2024_price": 100},
    {"name": "Minolta X-700",         "search_term": "Minolta X-700",               "approx_2015_price": 30,   "approx_2021_peak": 80,   "approx_2024_price": 70},
    {"name": "Nikon FM2",             "search_term": "Nikon FM2",                   "approx_2015_price": 200,  "approx_2021_peak": 380,  "approx_2024_price": 350},
    {"name": "Leica M6",              "search_term": "Leica M6",                    "approx_2015_price": 1200, "approx_2021_peak": 3800, "approx_2024_price": 3200},
    {"name": "Mamiya RB67",           "search_term": "Mamiya RB67",                 "approx_2015_price": 180,  "approx_2021_peak": 450,  "approx_2024_price": 380},
]

# Save camera metadata
with open(os.path.join(DATA_DIR, "cameras.json"), "w") as f:
    json.dump(CAMERAS, f, indent=2)
print("Saved cameras.json")

# ── Google Trends ─────────────────────────────────────────────────────────────
# Groups of up to 5 search terms
TREND_GROUPS = [
    ["Contax T2", "Olympus Stylus Epic mju", "Canon AE-1 film camera", "Nikon L35AF", "Yashica T4"],
    ["Ricoh GR1 film", "Canon Sure Shot Supreme", "Pentax K1000", "Minolta X-700", "Nikon FM2"],
    ["Leica M6", "Mamiya RB67"],
]

pytrends = TrendReq(hl='en-US', tz=360)
all_trends = {}

for i, group in enumerate(TREND_GROUPS):
    print(f"Fetching trends group {i+1}/{len(TREND_GROUPS)}: {group}")
    try:
        pytrends.build_payload(group, cat=0, timeframe='2014-01-01 2024-12-31', geo='')
        df = pytrends.interest_over_time()
        if not df.empty:
            if 'isPartial' in df.columns:
                df = df.drop(columns=['isPartial'])
            fname = os.path.join(DATA_DIR, f"trends_group_{i+1}.csv")
            df.to_csv(fname)
            print(f"  Saved {fname} — shape {df.shape}")
            for col in df.columns:
                all_trends[col] = df[col]
        else:
            print(f"  WARNING: empty result for group {i+1}")
    except Exception as e:
        print(f"  ERROR for group {i+1}: {e}")

    if i < len(TREND_GROUPS) - 1:
        print("  Sleeping 10s...")
        time.sleep(10)

# Merge all trends into one wide CSV
if all_trends:
    trend_df = pd.DataFrame(all_trends)
    trend_df.index.name = 'date'
    trend_df.to_csv(os.path.join(DATA_DIR, "trends_all.csv"))
    print(f"Saved trends_all.csv — shape {trend_df.shape}")

# ── KEH.com current prices ────────────────────────────────────────────────────
print("\nAttempting KEH.com scrape...")

KEH_SEARCHES = [
    ("Contax T2",              "https://www.keh.com/shop/cameras/film-cameras/35mm-cameras.html?q=contax+t2"),
    ("Olympus Stylus Epic",    "https://www.keh.com/shop/cameras/film-cameras/35mm-cameras.html?q=olympus+stylus+epic"),
    ("Nikon L35AF",            "https://www.keh.com/shop/cameras/film-cameras/35mm-cameras.html?q=nikon+l35af"),
    ("Canon Sure Shot Supreme","https://www.keh.com/shop/cameras/film-cameras/35mm-cameras.html?q=canon+sure+shot+supreme"),
    ("Yashica T4",             "https://www.keh.com/shop/cameras/film-cameras/35mm-cameras.html?q=yashica+t4"),
    ("Canon AE-1",             "https://www.keh.com/shop/cameras/film-cameras/35mm-cameras.html?q=canon+ae-1"),
    ("Leica M6",               "https://www.keh.com/shop/cameras/film-cameras/35mm-cameras.html?q=leica+m6"),
]

headers = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5',
}

keh_results = []
keh_accessible = True

try:
    test_resp = requests.get("https://www.keh.com/shop/cameras/film-cameras.html", headers=headers, timeout=15)
    print(f"  KEH test request status: {test_resp.status_code}")
    if test_resp.status_code != 200:
        keh_accessible = False
        print("  KEH returned non-200; will use anchor prices only.")
except Exception as e:
    keh_accessible = False
    print(f"  KEH not accessible: {e}")

if keh_accessible:
    for name, url in KEH_SEARCHES:
        try:
            resp = requests.get(url, headers=headers, timeout=15)
            if resp.status_code == 200:
                soup = BeautifulSoup(resp.text, 'html.parser')
                # KEH uses various price selectors; try common patterns
                prices = []
                for sel in ['.price', '.product-price', '[data-price]', '.keh-price']:
                    els = soup.select(sel)
                    for el in els:
                        txt = el.get_text(strip=True).replace('$', '').replace(',', '')
                        try:
                            prices.append(float(txt))
                        except ValueError:
                            pass
                if prices:
                    median_price = sorted(prices)[len(prices)//2]
                    keh_results.append({"camera": name, "keh_median_price": median_price,
                                        "keh_price_count": len(prices), "url": url})
                    print(f"  {name}: found {len(prices)} prices, median ${median_price:.0f}")
                else:
                    print(f"  {name}: no prices parsed from page")
                    keh_results.append({"camera": name, "keh_median_price": None,
                                        "keh_price_count": 0, "url": url})
            else:
                print(f"  {name}: status {resp.status_code}")
                keh_results.append({"camera": name, "keh_median_price": None, "url": url})
            time.sleep(3)
        except Exception as e:
            print(f"  {name}: error — {e}")
            keh_results.append({"camera": name, "keh_median_price": None, "url": url, "error": str(e)})

if keh_results:
    keh_df = pd.DataFrame(keh_results)
    keh_df.to_csv(os.path.join(DATA_DIR, "keh_prices.csv"), index=False)
    print("Saved keh_prices.csv")
else:
    print("No KEH data collected; using anchor prices from CAMERAS list.")

print("\nData collection complete.")
