"""
data_collection.py
Download Premier League (E0) and Championship (E1) CSV files from football-data.co.uk
for seasons 2015-16 through 2023-24.
"""

import os
import time
import requests

BASE_URL = "https://www.football-data.co.uk/mmz4281"
DATA_DIR = "/Users/chris/watershed_project/new_projects/var_experiment/data"

SEASONS = ["1516", "1617", "1718", "1819", "1920", "2021", "2122", "2223", "2324"]
LEAGUES = {"E0": "PremierLeague", "E1": "Championship"}


def download_csv(season: str, league_code: str, league_name: str) -> bool:
    url = f"{BASE_URL}/{season}/{league_code}.csv"
    filename = f"{league_name}_{season}.csv"
    filepath = os.path.join(DATA_DIR, filename)

    if os.path.exists(filepath):
        print(f"  [SKIP] {filename} already exists")
        return True

    try:
        print(f"  [GET]  {url}")
        response = requests.get(url, timeout=15)
        response.raise_for_status()

        with open(filepath, "wb") as f:
            f.write(response.content)

        kb = len(response.content) / 1024
        print(f"  [OK]   {filename}  ({kb:.1f} KB)")
        return True

    except requests.exceptions.HTTPError as e:
        print(f"  [ERR]  {filename} — HTTP {e.response.status_code}: {e}")
        return False
    except requests.exceptions.RequestException as e:
        print(f"  [ERR]  {filename} — {e}")
        return False


def main():
    os.makedirs(DATA_DIR, exist_ok=True)

    success = 0
    failure = 0
    failed_files = []

    total = len(SEASONS) * len(LEAGUES)
    print(f"Downloading {total} CSV files to {DATA_DIR}/\n")

    for season in SEASONS:
        print(f"Season {season}:")
        for league_code, league_name in LEAGUES.items():
            ok = download_csv(season, league_code, league_name)
            if ok:
                success += 1
            else:
                failure += 1
                failed_files.append(f"{league_name}_{season}.csv")
            time.sleep(0.5)  # be polite to the server
        print()

    print("=" * 50)
    print(f"Done. {success}/{total} files downloaded successfully.")
    if failed_files:
        print(f"Failed ({failure}):")
        for f in failed_files:
            print(f"  - {f}")
    else:
        print("All files downloaded without errors.")


if __name__ == "__main__":
    main()
