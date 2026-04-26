"""
data_collection.py — Slow Fade project
Tries Spotify API first; falls back to approximate data.
Pulls Google Trends for all artist groups and cultural terms.
Saves all data as CSVs to data/.
"""

import os
import time
import pandas as pd
import numpy as np

# ── Spotify ──────────────────────────────────────────────────────────────────

client_id     = os.getenv('SPOTIPY_CLIENT_ID')
client_secret = os.getenv('SPOTIPY_CLIENT_SECRET')

spotify_available = False
if client_id and client_secret:
    try:
        import spotipy
        from spotipy.oauth2 import SpotifyClientCredentials
        sp = spotipy.Spotify(auth_manager=SpotifyClientCredentials(
            client_id=client_id,
            client_secret=client_secret
        ))
        sp.search(q='test', type='artist', limit=1)   # smoke-test
        spotify_available = True
        print("✓ Spotify credentials found and working")
    except Exception as e:
        print(f"✗ Spotify credentials found but failed: {e}")
        spotify_available = False
else:
    print("SPOTIFY CREDENTIALS NOT FOUND — using approximate data as primary audio-feature source")

# ── Seed artists ──────────────────────────────────────────────────────────────

SEED_ARTISTS_GROUPED = [
    ["Phoebe Bridgers", "Soccer Mommy", "Snail Mail", "Julien Baker", "Clairo"],
    ["beabadoobee", "Men I Trust", "Still Woozy", "Rex Orange County", "Mitski"],
    ["boygenius", "Alex G", "illuminati hotties", "Wednesday", "Hovvdy"],
    ["Wet Leg", "Waxahatchee", "Florist", "Beach House", "Angel Olsen"],
    ["Sharon Van Etten", "Lucy Dacus", "Adrianne Lenker", "Slow Pulp", "Ratboys"],
]

SEED_ARTISTS_FLAT = [a for group in SEED_ARTISTS_GROUPED for a in group]

# ── Approximate data (fallback) ───────────────────────────────────────────────

APPROXIMATE_TRENDS = {
    2008: {'energy': 0.72, 'valence': 0.52, 'acousticness': 0.22, 'danceability': 0.55},
    2010: {'energy': 0.70, 'valence': 0.50, 'acousticness': 0.25, 'danceability': 0.54},
    2012: {'energy': 0.67, 'valence': 0.48, 'acousticness': 0.29, 'danceability': 0.53},
    2014: {'energy': 0.63, 'valence': 0.45, 'acousticness': 0.34, 'danceability': 0.52},
    2016: {'energy': 0.58, 'valence': 0.42, 'acousticness': 0.39, 'danceability': 0.51},
    2018: {'energy': 0.54, 'valence': 0.39, 'acousticness': 0.44, 'danceability': 0.52},
    2020: {'energy': 0.50, 'valence': 0.37, 'acousticness': 0.49, 'danceability': 0.53},
    2022: {'energy': 0.48, 'valence': 0.38, 'acousticness': 0.47, 'danceability': 0.54},
    2024: {'energy': 0.51, 'valence': 0.40, 'acousticness': 0.44, 'danceability': 0.55},
}

ARTIST_DEBUT_YEARS = {
    "Phoebe Bridgers": 2017, "Bon Iver": 2007, "Big Thief": 2016,
    "Soccer Mommy": 2018, "Snail Mail": 2018, "Julien Baker": 2015,
    "beabadoobee": 2019, "Clairo": 2019, "Men I Trust": 2016,
    "Still Woozy": 2018, "Rex Orange County": 2017, "The Japanese House": 2015,
    "Mitski": 2012, "boygenius": 2018, "Alex G": 2011,
    "Hand Habits": 2017, "illuminati hotties": 2018, "caroline": 2021,
    "Wednesday": 2019, "Hovvdy": 2017, "Wet Leg": 2022,
    "Waxahatchee": 2012, "Florist": 2014, "Grouper": 2005,
    "Beach House": 2006, "Real Estate": 2008, "Angel Olsen": 2010,
    "Sharon Van Etten": 2009, "Lucy Dacus": 2016, "Adrianne Lenker": 2014,
    "Slow Pulp": 2020, "Ratboys": 2015, "The Weather Station": 2011,
}

ARTIST_FEATURES = {
    "Grouper":            {'energy': 0.22, 'valence': 0.18, 'acousticness': 0.88},
    "Bon Iver":           {'energy': 0.38, 'valence': 0.32, 'acousticness': 0.64},
    "Beach House":        {'energy': 0.42, 'valence': 0.36, 'acousticness': 0.35},
    "Real Estate":        {'energy': 0.58, 'valence': 0.62, 'acousticness': 0.28},
    "Waxahatchee":        {'energy': 0.52, 'valence': 0.44, 'acousticness': 0.52},
    "Angel Olsen":        {'energy': 0.48, 'valence': 0.38, 'acousticness': 0.45},
    "Sharon Van Etten":   {'energy': 0.55, 'valence': 0.42, 'acousticness': 0.38},
    "Mitski":             {'energy': 0.62, 'valence': 0.35, 'acousticness': 0.22},
    "Alex G":             {'energy': 0.54, 'valence': 0.48, 'acousticness': 0.38},
    "Julien Baker":       {'energy': 0.28, 'valence': 0.14, 'acousticness': 0.72},
    "Phoebe Bridgers":    {'energy': 0.32, 'valence': 0.22, 'acousticness': 0.68},
    "Big Thief":          {'energy': 0.44, 'valence': 0.46, 'acousticness': 0.58},
    "Soccer Mommy":       {'energy': 0.58, 'valence': 0.52, 'acousticness': 0.32},
    "Snail Mail":         {'energy': 0.52, 'valence': 0.38, 'acousticness': 0.35},
    "boygenius":          {'energy': 0.35, 'valence': 0.25, 'acousticness': 0.62},
    "Lucy Dacus":         {'energy': 0.48, 'valence': 0.42, 'acousticness': 0.44},
    "beabadoobee":        {'energy': 0.65, 'valence': 0.58, 'acousticness': 0.28},
    "Clairo":             {'energy': 0.42, 'valence': 0.48, 'acousticness': 0.52},
    "Rex Orange County":  {'energy': 0.55, 'valence': 0.64, 'acousticness': 0.38},
    "Men I Trust":        {'energy': 0.45, 'valence': 0.52, 'acousticness': 0.22},
    "Still Woozy":        {'energy': 0.62, 'valence': 0.68, 'acousticness': 0.18},
    "Wet Leg":            {'energy': 0.72, 'valence': 0.62, 'acousticness': 0.12},
    "Wednesday":          {'energy': 0.68, 'valence': 0.32, 'acousticness': 0.28},
    "Slow Pulp":          {'energy': 0.55, 'valence': 0.38, 'acousticness': 0.42},
    "Florist":            {'energy': 0.18, 'valence': 0.24, 'acousticness': 0.88},
    "Hovvdy":             {'energy': 0.38, 'valence': 0.52, 'acousticness': 0.62},
    "illuminati hotties": {'energy': 0.74, 'valence': 0.72, 'acousticness': 0.12},
    "The Weather Station":{'energy': 0.42, 'valence': 0.38, 'acousticness': 0.55},
    "Adrianne Lenker":    {'energy': 0.28, 'valence': 0.35, 'acousticness': 0.78},
    "Ratboys":            {'energy': 0.58, 'valence': 0.48, 'acousticness': 0.32},
}

# ── Spotify data collection ───────────────────────────────────────────────────

def get_spotify_audio_trends():
    """Fetch real audio features per album year from Spotify API."""
    all_artists = list(set(
        SEED_ARTISTS_FLAT + list(ARTIST_DEBUT_YEARS.keys())
    ))
    records = []

    for artist_name in all_artists:
        try:
            result = sp.search(q='artist:' + artist_name, type='artist', limit=1)
            items = result['artists']['items']
            if not items:
                print(f"  ✗ {artist_name}: not found on Spotify")
                continue
            artist_id = items[0]['id']
            print(f"  → {artist_name}: found (id={artist_id})")

            albums = sp.artist_albums(artist_id, album_type='album', limit=50)
            album_items = albums.get('items', [])

            for album in album_items:
                release = album.get('release_date', '')
                if not release:
                    continue
                year = int(release[:4])
                if year < 2005 or year > 2024:
                    continue

                tracks_resp = sp.album_tracks(album['id'], limit=50)
                track_ids = [t['id'] for t in tracks_resp.get('items', [])]
                if not track_ids:
                    continue

                features = sp.audio_features(track_ids)
                for f in features:
                    if f is None:
                        continue
                    records.append({
                        'artist': artist_name,
                        'album': album['name'],
                        'year': year,
                        'energy': f['energy'],
                        'valence': f['valence'],
                        'acousticness': f['acousticness'],
                        'danceability': f['danceability'],
                    })
            time.sleep(0.2)
        except Exception as e:
            print(f"  ✗ {artist_name}: error — {e}")
            continue

    df = pd.DataFrame(records)
    return df


# ── Google Trends collection ──────────────────────────────────────────────────

def fetch_trends_with_retry(pytrends, kw_list, timeframe, retries=3, wait=20):
    """Build payload and fetch interest_over_time with retry on 429."""
    for attempt in range(retries):
        try:
            pytrends.build_payload(kw_list, cat=0, timeframe=timeframe, geo='', gprop='')
            df = pytrends.interest_over_time()
            return df
        except Exception as e:
            err = str(e)
            if '429' in err or 'Too Many Requests' in err or 'response' in err.lower():
                wait_time = wait * (attempt + 1)
                print(f"    Rate limited (attempt {attempt+1}/{retries}), waiting {wait_time}s...")
                time.sleep(wait_time)
            else:
                print(f"    Error: {e}")
                return None
    print(f"    Failed after {retries} attempts")
    return None


def collect_google_trends():
    from pytrends.request import TrendReq

    pytrends = TrendReq(hl='en-US', tz=360)
    timeframe = '2010-01-01 2024-12-31'
    all_dfs = []

    print("\n── Google Trends: Artist groups ──")
    for i, group in enumerate(SEED_ARTISTS_GROUPED):
        print(f"  Group {i+1}: {group}")
        df = fetch_trends_with_retry(pytrends, group, timeframe, wait=25)
        if df is not None and not df.empty:
            if 'isPartial' in df.columns:
                df = df.drop(columns=['isPartial'])
            df.index = pd.to_datetime(df.index)
            all_dfs.append(df)
            print(f"    ✓ Got {len(df)} rows")
        else:
            print(f"    ✗ No data returned")
        # Polite wait between groups
        if i < len(SEED_ARTISTS_GROUPED) - 1:
            time.sleep(8)

    # Merge all artist trend groups
    if all_dfs:
        artist_trends = pd.concat(all_dfs, axis=1)
        # Fill missing with 0 (no search interest)
        artist_trends = artist_trends.fillna(0)
    else:
        print("  No artist trend data obtained — creating empty DataFrame")
        artist_trends = pd.DataFrame()

    if not artist_trends.empty:
        artist_trends.to_csv('/Users/chris/watershed_project/new_projects/slow_fade/data/google_trends_artists.csv')
        print(f"  ✓ Saved google_trends_artists.csv ({artist_trends.shape})")

    # Cultural terms
    print("\n── Google Trends: Cultural terms ──")
    cultural_terms = ["bedroom pop", "indie pop", "lo-fi music", "sad girl music", "hyperpop"]
    time.sleep(10)
    df_cultural = fetch_trends_with_retry(pytrends, cultural_terms, timeframe, wait=25)
    if df_cultural is not None and not df_cultural.empty:
        if 'isPartial' in df_cultural.columns:
            df_cultural = df_cultural.drop(columns=['isPartial'])
        df_cultural.index = pd.to_datetime(df_cultural.index)
        df_cultural.to_csv('/Users/chris/watershed_project/new_projects/slow_fade/data/google_trends_cultural.csv')
        print(f"  ✓ Saved google_trends_cultural.csv ({df_cultural.shape})")
    else:
        print("  ✗ No cultural term data obtained")
        df_cultural = pd.DataFrame()

    return artist_trends, df_cultural


# ── Build year-level audio feature table ─────────────────────────────────────

def build_audio_trends_from_approximate():
    """Interpolate approximate data to annual resolution."""
    years = list(range(2005, 2025))
    anchor_years = sorted(APPROXIMATE_TRENDS.keys())
    features = ['energy', 'valence', 'acousticness', 'danceability']

    rows = []
    for yr in years:
        row = {'year': yr}
        for feat in features:
            # Linear interpolation between anchor points
            lo = max([y for y in anchor_years if y <= yr], default=anchor_years[0])
            hi = min([y for y in anchor_years if y >= yr], default=anchor_years[-1])
            if lo == hi:
                row[feat] = APPROXIMATE_TRENDS[lo][feat]
            else:
                t = (yr - lo) / (hi - lo)
                row[feat] = APPROXIMATE_TRENDS[lo][feat] * (1 - t) + APPROXIMATE_TRENDS[hi][feat] * t
        rows.append(row)

    df = pd.DataFrame(rows)
    df.to_csv('/Users/chris/watershed_project/new_projects/slow_fade/data/audio_trends_by_year.csv', index=False)
    print(f"  ✓ Saved audio_trends_by_year.csv (interpolated approximate data, {len(df)} rows)")
    return df


def build_audio_trends_from_spotify(df_tracks):
    """Aggregate real Spotify track data to annual means."""
    if df_tracks.empty:
        return build_audio_trends_from_approximate()
    annual = df_tracks.groupby('year')[['energy','valence','acousticness','danceability']].mean().reset_index()
    annual.to_csv('/Users/chris/watershed_project/new_projects/slow_fade/data/audio_trends_by_year.csv', index=False)
    print(f"  ✓ Saved audio_trends_by_year.csv (real Spotify data, {len(annual)} rows)")
    return annual


# ── Artist scatter data ───────────────────────────────────────────────────────

def build_artist_scatter():
    """Combine ARTIST_FEATURES with ARTIST_DEBUT_YEARS."""
    rows = []
    for artist, features in ARTIST_FEATURES.items():
        if artist in ARTIST_DEBUT_YEARS:
            rows.append({
                'artist': artist,
                'debut_year': ARTIST_DEBUT_YEARS[artist],
                'energy': features['energy'],
                'valence': features['valence'],
                'acousticness': features['acousticness'],
            })
    df = pd.DataFrame(rows)
    df.to_csv('/Users/chris/watershed_project/new_projects/slow_fade/data/artist_scatter.csv', index=False)
    print(f"  ✓ Saved artist_scatter.csv ({len(df)} artists)")
    return df


# ── Main ──────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    print("=" * 60)
    print("SLOW FADE — Data Collection")
    print("=" * 60)

    # 1. Audio features
    print("\n── Audio features ──")
    if spotify_available:
        print("  Fetching from Spotify API...")
        df_tracks = get_spotify_audio_trends()
        df_tracks.to_csv('/Users/chris/watershed_project/new_projects/slow_fade/data/spotify_tracks_raw.csv', index=False)
        print(f"  ✓ Saved spotify_tracks_raw.csv ({len(df_tracks)} tracks)")
        df_audio = build_audio_trends_from_spotify(df_tracks)
    else:
        print("  Using approximate/hardcoded data...")
        df_audio = build_audio_trends_from_approximate()

    # 2. Artist scatter
    print("\n── Artist scatter data ──")
    df_scatter = build_artist_scatter()

    # 3. Google Trends
    print("\n── Google Trends ──")
    try:
        df_artist_trends, df_cultural_trends = collect_google_trends()
    except Exception as e:
        print(f"  ✗ Google Trends failed entirely: {e}")
        df_artist_trends = pd.DataFrame()
        df_cultural_trends = pd.DataFrame()

    # 4. Summary
    print("\n" + "=" * 60)
    print("Collection complete. Files in data/:")
    for fname in ['audio_trends_by_year.csv', 'artist_scatter.csv',
                  'google_trends_artists.csv', 'google_trends_cultural.csv',
                  'spotify_tracks_raw.csv']:
        fpath = f'/Users/chris/watershed_project/new_projects/slow_fade/data/{fname}'
        if os.path.exists(fpath):
            size = os.path.getsize(fpath)
            print(f"  {fname} ({size:,} bytes)")
    print("=" * 60)
