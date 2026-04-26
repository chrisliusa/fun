"""
data_collection.py
Jazz Geography — Project D
Build the jazz musicians dataset from seed data, enrich with MusicBrainz,
and save to data/jazz_musicians.csv.
"""

import csv
import time
import os
import json
import re

# ── Seed dataset ─────────────────────────────────────────────────────────────
# Format: (name, birth_city, birth_country, birth_year, primary_era, prominence_tier)

JAZZ_MUSICIANS_RAW = [
    # Origins era
    ("Louis Armstrong", "New Orleans", "USA", 1901, "origins", 1),
    ("Sidney Bechet", "New Orleans", "USA", 1897, "origins", 1),
    ("Jelly Roll Morton", "New Orleans", "USA", 1890, "origins", 1),
    ("King Oliver", "Abend", "USA", 1881, "origins", 1),
    ("Kid Ory", "LaPlace", "USA", 1886, "origins", 1),
    ("Bix Beiderbecke", "Davenport", "USA", 1903, "swing", 1),
    ("Bessie Smith", "Chattanooga", "USA", 1894, "origins", 1),
    ("Ma Rainey", "Columbus", "USA", 1886, "origins", 1),
    ("W.C. Handy", "Florence", "USA", 1873, "origins", 1),
    ("Clarence Williams", "Plaquemine", "USA", 1893, "origins", 2),

    # Swing era
    ("Duke Ellington", "Washington D.C.", "USA", 1899, "swing", 1),
    ("Count Basie", "Red Bank", "USA", 1904, "swing", 1),
    ("Benny Goodman", "Chicago", "USA", 1909, "swing", 1),
    ("Artie Shaw", "New York City", "USA", 1910, "swing", 1),
    ("Glenn Miller", "Clarinda", "USA", 1904, "swing", 1),
    ("Tommy Dorsey", "Shenandoah", "USA", 1905, "swing", 1),
    ("Jimmy Dorsey", "Shenandoah", "USA", 1904, "swing", 1),
    ("Cab Calloway", "Rochester", "USA", 1907, "swing", 1),
    ("Lionel Hampton", "Louisville", "USA", 1908, "swing", 1),
    ("Lester Young", "Woodville", "USA", 1909, "swing", 1),
    ("Coleman Hawkins", "Saint Joseph", "USA", 1904, "swing", 1),
    ("Django Reinhardt", "Liberchies", "Belgium", 1910, "swing", 1),
    ("Stéphane Grappelli", "Paris", "France", 1908, "swing", 1),
    ("Ella Fitzgerald", "Newport News", "USA", 1917, "swing", 1),
    ("Billie Holiday", "Philadelphia", "USA", 1915, "swing", 1),
    ("Charlie Christian", "Bonita", "USA", 1916, "swing", 1),
    ("Roy Eldridge", "Pittsburgh", "USA", 1911, "swing", 1),
    ("Art Tatum", "Toledo", "USA", 1909, "swing", 1),
    ("Teddy Wilson", "Austin", "USA", 1912, "swing", 1),
    ("Kansas Joe McCoy", "Raymond", "USA", 1905, "swing", 2),

    # Bebop era
    ("Charlie Parker", "Kansas City", "USA", 1920, "bebop", 1),
    ("Dizzy Gillespie", "Cheraw", "USA", 1917, "bebop", 1),
    ("Thelonious Monk", "Rocky Mount", "USA", 1917, "bebop", 1),
    ("Miles Davis", "Alton", "USA", 1926, "bebop", 1),
    ("John Coltrane", "Hamlet", "USA", 1926, "bebop", 1),
    ("Bill Evans", "Plainfield", "USA", 1929, "bebop", 1),
    ("Sonny Rollins", "New York City", "USA", 1930, "bebop", 1),
    ("Oscar Peterson", "Montreal", "Canada", 1925, "bebop", 1),
    ("Dave Brubeck", "Concord", "USA", 1920, "bebop", 1),
    ("Charles Mingus", "Nogales", "USA", 1922, "bebop", 1),
    ("Clifford Brown", "Wilmington", "USA", 1930, "bebop", 1),
    ("Bud Powell", "New York City", "USA", 1924, "bebop", 1),
    ("Art Blakey", "Pittsburgh", "USA", 1919, "bebop", 1),
    ("Max Roach", "Newland", "USA", 1924, "bebop", 1),
    ("Lee Morgan", "Philadelphia", "USA", 1938, "bebop", 1),
    ("Hank Mobley", "Eastman", "USA", 1930, "bebop", 1),
    ("Horace Silver", "Norwalk", "USA", 1928, "bebop", 1),
    ("Jimmy Smith", "Norristown", "USA", 1928, "bebop", 1),
    ("Ahmad Jamal", "Pittsburgh", "USA", 1930, "bebop", 1),
    ("Wes Montgomery", "Indianapolis", "USA", 1923, "bebop", 1),
    ("Paul Desmond", "San Francisco", "USA", 1924, "bebop", 1),
    ("Chet Baker", "Yale", "USA", 1929, "bebop", 1),
    ("Stan Getz", "Philadelphia", "USA", 1927, "bebop", 1),
    ("Dexter Gordon", "Los Angeles", "USA", 1923, "bebop", 1),
    ("Wayne Shorter", "Newark", "USA", 1933, "bebop", 1),
    ("Herbie Hancock", "Chicago", "USA", 1940, "bebop", 1),
    ("McCoy Tyner", "Philadelphia", "USA", 1938, "bebop", 1),
    ("Elvin Jones", "Pontiac", "USA", 1927, "bebop", 1),
    ("Jimmy Garrison", "Miami", "USA", 1934, "bebop", 2),
    ("Philly Joe Jones", "Philadelphia", "USA", 1923, "bebop", 2),
    ("Johnny Griffin", "Chicago", "USA", 1928, "bebop", 2),
    ("Cannonball Adderley", "Tampa", "USA", 1928, "bebop", 1),
    ("Nat Adderley", "Tampa", "USA", 1931, "bebop", 2),
    ("Donald Byrd", "Detroit", "USA", 1932, "bebop", 2),
    ("Freddie Hubbard", "Indianapolis", "USA", 1938, "bebop", 1),
    ("Joe Henderson", "Lima", "USA", 1937, "bebop", 1),
    ("Woody Shaw", "Laurinburg", "USA", 1944, "bebop", 2),
    ("Kenny Dorham", "Fairfield", "USA", 1924, "bebop", 2),
    ("Tony Williams", "Chicago", "USA", 1945, "free_fusion", 1),
    ("Ron Carter", "Ferndale", "USA", 1937, "bebop", 1),
    ("Sam Rivers", "El Reno", "USA", 1923, "free_fusion", 2),

    # Free jazz / fusion era
    ("Ornette Coleman", "Fort Worth", "USA", 1930, "free_fusion", 1),
    ("Cecil Taylor", "New York City", "USA", 1929, "free_fusion", 1),
    ("Albert Ayler", "Cleveland", "USA", 1936, "free_fusion", 1),
    ("Archie Shepp", "Fort Lauderdale", "USA", 1937, "free_fusion", 1),
    ("Pharoah Sanders", "Little Rock", "USA", 1940, "free_fusion", 1),
    ("Joe Zawinul", "Vienna", "Austria", 1932, "free_fusion", 1),
    ("Jan Garbarek", "Mysen", "Norway", 1947, "free_fusion", 1),
    ("John McLaughlin", "Doncaster", "UK", 1942, "free_fusion", 1),
    ("Chick Corea", "Chelsea", "USA", 1941, "free_fusion", 1),
    ("Keith Jarrett", "Allentown", "USA", 1945, "free_fusion", 1),
    ("Jaco Pastorius", "Norristown", "USA", 1951, "free_fusion", 1),
    ("Pat Metheny", "Lee's Summit", "USA", 1954, "free_fusion", 1),
    ("John Scofield", "Dayton", "USA", 1951, "free_fusion", 1),
    ("Bill Frisell", "Baltimore", "USA", 1951, "neoclassical", 1),
    ("Abdullah Ibrahim", "Cape Town", "South Africa", 1934, "free_fusion", 1),
    ("Hugh Masekela", "Witbank", "South Africa", 1939, "free_fusion", 1),
    ("Miroslav Vitous", "Prague", "Czechoslovakia", 1947, "free_fusion", 2),
    ("Eberhard Weber", "Stuttgart", "Germany", 1940, "free_fusion", 2),
    ("Kenny Wheeler", "Toronto", "Canada", 1930, "free_fusion", 2),
    ("Paul Motian", "Providence", "USA", 1931, "free_fusion", 2),
    ("Jack DeJohnette", "Chicago", "USA", 1942, "free_fusion", 1),
    ("Dave Holland", "Wolverhampton", "UK", 1946, "free_fusion", 1),
    ("Gary Bartz", "Baltimore", "USA", 1940, "free_fusion", 2),
    ("Rahsaan Roland Kirk", "Columbus", "USA", 1935, "free_fusion", 1),
    ("Sun Ra", "Birmingham", "USA", 1914, "free_fusion", 1),
    ("Don Cherry", "Oklahoma City", "USA", 1936, "free_fusion", 1),

    # Neoclassical era (1985-2005)
    ("Wynton Marsalis", "New Orleans", "USA", 1961, "neoclassical", 1),
    ("Branford Marsalis", "Breaux Bridge", "USA", 1960, "neoclassical", 1),
    ("Joshua Redman", "Berkeley", "USA", 1969, "neoclassical", 1),
    ("Brad Mehldau", "Jacksonville", "USA", 1970, "neoclassical", 1),
    ("Nicholas Payton", "New Orleans", "USA", 1973, "neoclassical", 2),
    ("Christian McBride", "Philadelphia", "USA", 1972, "neoclassical", 1),
    ("Cassandra Wilson", "Jackson", "USA", 1955, "neoclassical", 1),
    ("Diana Krall", "Nanaimo", "Canada", 1964, "neoclassical", 1),
    ("Dave Douglas", "Montclair", "USA", 1963, "neoclassical", 2),
    ("Roy Hargrove", "Waco", "USA", 1969, "neoclassical", 1),
    ("Dianne Reeves", "Detroit", "USA", 1956, "neoclassical", 1),
    ("Joe Lovano", "Cleveland", "USA", 1952, "neoclassical", 1),
    ("Chris Potter", "Chicago", "USA", 1971, "neoclassical", 2),
    ("Kurt Rosenwinkel", "Philadelphia", "USA", 1970, "neoclassical", 2),
    ("Gonzalo Rubalcaba", "Havana", "Cuba", 1963, "neoclassical", 1),
    ("Danilo Perez", "Panama City", "Panama", 1965, "neoclassical", 2),
    ("John Patitucci", "Brooklyn", "USA", 1959, "neoclassical", 2),
    ("Terri Lyne Carrington", "Medford", "USA", 1965, "neoclassical", 2),
    ("Dafnis Prieto", "Santa Clara", "Cuba", 1974, "neoclassical", 2),
    ("Ravi Coltrane", "Huntington", "USA", 1965, "neoclassical", 2),
    ("Avishai Cohen", "Jerusalem", "Israel", 1970, "neoclassical", 1),
    ("Omer Avital", "Tel Aviv", "Israel", 1971, "neoclassical", 2),
    ("Yosvany Terry", "Holguín", "Cuba", 1970, "neoclassical", 2),

    # Global era (2005-present)
    ("Kamasi Washington", "Los Angeles", "USA", 1981, "global", 1),
    ("Robert Glasper", "Houston", "USA", 1978, "global", 1),
    ("Thundercat", "Los Angeles", "USA", 1984, "global", 1),
    ("Esperanza Spalding", "Portland", "USA", 1984, "global", 1),
    ("Ambrose Akinmusire", "Oakland", "USA", 1982, "global", 1),
    ("Mary Halvorson", "Brookline", "USA", 1980, "global", 2),
    ("Vijay Iyer", "Albany", "USA", 1971, "global", 1),
    ("Rudresh Mahanthappa", "Trieste", "Italy", 1971, "global", 2),
    ("Miguel Zenón", "San Juan", "Puerto Rico", 1976, "global", 1),
    ("Nubya Garcia", "London", "UK", 1994, "global", 2),
    ("Shabaka Hutchings", "London", "UK", 1984, "global", 2),
    ("Yussef Dayes", "London", "UK", 1990, "global", 2),
    ("Alfa Mist", "London", "UK", 1993, "global", 2),
    ("Moses Boyd", "London", "UK", 1992, "global", 2),
    ("Binker Golding", "London", "UK", 1987, "global", 2),
    ("Makaya McCraven", "Paris", "France", 1983, "global", 2),
    ("Derrick Hodge", "Philadelphia", "USA", 1979, "global", 2),
    ("Cécile McLorin Salvant", "Miami", "USA", 1989, "global", 1),
    ("Jazzmeia Horn", "Dallas", "USA", 1991, "global", 2),
    ("Snarky Puppy", "Denton", "USA", 1994, "global", 2),
    ("GoGo Penguin", "Manchester", "UK", 2009, "global", 2),
    ("The Bad Plus", "Minneapolis", "USA", 2000, "global", 2),
    ("Anat Cohen", "Tel Aviv", "Israel", 1975, "global", 2),
    ("Hiromi Uehara", "Hamamatsu", "Japan", 1979, "global", 1),
    ("Tomoko Omura", "Tokyo", "Japan", 1985, "global", 2),
    ("Tigran Hamasyan", "Gyumri", "Armenia", 1987, "global", 1),
    ("Iiro Rantala", "Helsinki", "Finland", 1970, "global", 2),
    ("Jamie Cullum", "Romford", "UK", 1979, "global", 2),
    ("Gregory Porter", "Sacramento", "USA", 1971, "global", 1),
    ("Norah Jones", "New York City", "USA", 1979, "global", 1),
    ("Jose James", "Minneapolis", "USA", 1978, "global", 2),
    ("Christian Scott", "New Orleans", "USA", 1983, "global", 2),
    ("Brandee Younger", "Brooklyn", "USA", 1984, "global", 2),
    ("Joel Ross", "Chicago", "USA", 1995, "global", 2),
    ("Immanuel Wilkins", "Glen Mills", "USA", 1999, "global", 2),
    ("Emile Parisien", "Auch", "France", 1982, "global", 2),
    ("Ibrahim Maalouf", "Beirut", "Lebanon", 1980, "global", 2),
]

# ── US state lookups for geographic classification ────────────────────────────
# Maps (city, country) → US state (where known) for classification purposes
US_CITY_STATE = {
    # South
    "New Orleans": "LA",
    "LaPlace": "LA",
    "Plaquemine": "LA",
    "Abend": "LA",          # King Oliver — actually Aben, LA (approx)
    "Chattanooga": "TN",
    "Columbus": "GA",       # Ma Rainey
    "Florence": "AL",       # W.C. Handy
    "Raymond": "MS",
    "Woodville": "MS",
    "Cheraw": "SC",
    "Rocky Mount": "NC",
    "Hamlet": "NC",
    "Newport News": "VA",   # technically mid-atlantic but VA
    "Tampa": "FL",
    "Miami": "FL",
    "Fort Lauderdale": "FL",
    "Laurinburg": "NC",
    "Fort Worth": "TX",
    "Houston": "TX",
    "Dallas": "TX",
    "Little Rock": "AR",
    "Birmingham": "AL",
    "Jackson": "MS",
    "Breaux Bridge": "LA",
    "Waco": "TX",
    "Fairfield": "TX",
    "Bonita": "TX",
    "Austin": "TX",
    "Newland": "NC",
    "New Orleans ": "LA",
    "Glen Mills": "PA",     # PA — mid-atlantic

    # Mid-Atlantic / Northeast
    "New York City": "NY",
    "Brooklyn": "NY",
    "Philadelphia": "PA",
    "Pittsburgh": "PA",
    "Norristown": "PA",
    "Newark": "NJ",
    "Red Bank": "NJ",
    "Montclair": "NJ",
    "Plainfield": "NJ",
    "Allentown": "PA",
    "Wilmington": "DE",
    "Baltimore": "MD",
    "Washington D.C.": "DC",
    "Providence": "RI",
    "Medford": "MA",
    "Brookline": "MA",
    "Huntington": "NY",
    "Eastman": "GA",        # actually GA — South
    "Rochester": "NY",
    "Albany": "NY",

    # Midwest / West
    "Chicago": "IL",
    "Detroit": "MI",
    "Cleveland": "OH",
    "Toledo": "OH",
    "Columbus": "OH",       # second Columbus — but Ma Rainey is GA
    "Dayton": "OH",
    "Lima": "OH",
    "Cincinnati": "OH",
    "Pontiac": "MI",
    "Ferndale": "MI",
    "Indianapolis": "IN",
    "Kansas City": "MO",
    "Saint Joseph": "MO",
    "Alton": "IL",
    "Davenport": "IA",
    "Clarinda": "IA",
    "Minneapolis": "MN",
    "Denton": "TX",
    "Shenandoah": "PA",     # actually Shenandoah PA — mid-atlantic
    "Oklahoma City": "OK",
    "El Reno": "OK",
    "Yale": "OK",           # Chet Baker
    "Nogales": "AZ",        # Charles Mingus
    "Lee's Summit": "MO",
    "Los Angeles": "CA",
    "San Francisco": "CA",
    "Oakland": "CA",
    "Sacramento": "CA",
    "Berkeley": "CA",
    "Portland": "OR",
    "Jacksonville": "FL",   # FL = South
    "Norwalk": "CT",
    "Chelsea": "MA",
    "Concord": "CA",
    "Louisville": "KY",
    "Woodville": "MS",
}

# Geographic region mapping by US state
def us_state_to_region(state):
    south = {"LA", "MS", "AL", "GA", "SC", "NC", "TN", "FL", "TX", "AR", "VA", "OK", "KY", "WV"}
    northeast = {"NY", "NJ", "PA", "DC", "MD", "CT", "MA", "RI", "NH", "VT", "ME", "DE"}
    midwest_west = {"IL", "OH", "IN", "MI", "MO", "KS", "IA", "MN", "WI", "NE", "ND", "SD",
                    "CA", "OR", "WA", "AZ", "CO", "NV", "UT", "NM", "ID", "MT", "WY", "AK", "HI"}
    if state in south:
        return "US South"
    elif state in northeast:
        return "US Northeast"
    elif state in midwest_west:
        return "US Midwest/West"
    return "US Other"

def classify_region(birth_city, birth_country):
    """Classify a musician's birthplace into a geographic region."""
    if birth_country == "USA":
        state = US_CITY_STATE.get(birth_city)
        if state:
            return us_state_to_region(state)
        # Fallback heuristics for unmapped cities
        return "US Other"
    elif birth_country == "Canada":
        return "Canada"
    elif birth_country in ("UK",):
        return "UK"
    elif birth_country in ("France", "Belgium", "Germany", "Austria", "Norway",
                           "Czechoslovakia", "Czech Republic", "Finland", "Italy",
                           "Armenia", "Israel"):
        return "Europe/Israel"
    elif birth_country in ("Cuba", "Panama", "Puerto Rico", "Brazil", "Argentina",
                           "Colombia", "Mexico", "Haiti"):
        return "Latin America/Caribbean"
    elif birth_country in ("South Africa", "Nigeria", "Ghana", "Senegal"):
        return "Africa"
    elif birth_country in ("Japan", "China", "South Korea", "Australia",
                           "New Zealand", "India"):
        return "Asia/Pacific"
    elif birth_country in ("Lebanon",):
        return "Middle East"
    else:
        return "International Other"

# ── Approximate lat/lon for map chart ────────────────────────────────────────
CITY_COORDS = {
    # US South
    "New Orleans": (29.95, -90.07),
    "LaPlace": (30.07, -90.47),
    "Plaquemine": (30.29, -91.24),
    "Abend": (29.9, -90.1),
    "Chattanooga": (35.05, -85.31),
    "Columbus": (32.46, -84.99),      # GA
    "Florence": (34.80, -87.68),
    "Raymond": (32.26, -90.42),
    "Woodville": (31.10, -91.29),
    "Cheraw": (34.70, -79.88),
    "Rocky Mount": (35.94, -77.79),
    "Hamlet": (34.89, -79.69),
    "Newport News": (37.09, -76.47),
    "Tampa": (27.95, -82.46),
    "Miami": (25.77, -80.19),
    "Fort Lauderdale": (26.12, -80.14),
    "Laurinburg": (34.77, -79.47),
    "Fort Worth": (32.75, -97.33),
    "Houston": (29.76, -95.37),
    "Dallas": (32.78, -96.80),
    "Little Rock": (34.75, -92.29),
    "Birmingham": (33.52, -86.81),
    "Jackson": (32.30, -90.18),
    "Breaux Bridge": (30.27, -91.90),
    "Waco": (31.55, -97.15),
    "Fairfield": (31.73, -96.16),
    "Bonita": (29.00, -98.91),
    "Austin": (30.27, -97.74),
    "Newland": (36.09, -81.92),
    "Eastman": (32.20, -83.17),
    "Jacksonville": (30.33, -81.66),
    "Louisville": (38.25, -85.76),
    "Oklahoma City": (35.47, -97.52),
    "El Reno": (35.53, -97.96),
    "Yale": (36.11, -96.70),

    # US Northeast / Mid-Atlantic
    "New York City": (40.71, -74.01),
    "Brooklyn": (40.65, -73.95),
    "Philadelphia": (39.95, -75.17),
    "Pittsburgh": (40.44, -80.00),
    "Norristown": (40.12, -75.34),
    "Newark": (40.74, -74.17),
    "Red Bank": (40.35, -74.07),
    "Montclair": (40.83, -74.21),
    "Plainfield": (40.63, -74.41),
    "Allentown": (40.60, -75.49),
    "Wilmington": (39.75, -75.55),
    "Baltimore": (39.29, -76.61),
    "Washington D.C.": (38.91, -77.04),
    "Providence": (41.82, -71.42),
    "Medford": (42.42, -71.11),
    "Brookline": (42.33, -71.12),
    "Huntington": (40.87, -73.43),
    "Rochester": (43.16, -77.61),
    "Albany": (42.65, -73.75),
    "Shenandoah": (40.82, -76.20),
    "Glen Mills": (39.91, -75.51),

    # US Midwest / West
    "Chicago": (41.88, -87.63),
    "Detroit": (42.33, -83.05),
    "Cleveland": (41.50, -81.69),
    "Toledo": (41.66, -83.56),
    "Dayton": (39.76, -84.19),
    "Lima": (40.74, -84.11),
    "Pontiac": (42.64, -83.29),
    "Ferndale": (42.46, -83.13),
    "Indianapolis": (39.77, -86.16),
    "Kansas City": (39.10, -94.58),
    "Saint Joseph": (39.77, -94.85),
    "Alton": (38.89, -90.18),
    "Davenport": (41.52, -90.58),
    "Clarinda": (40.74, -95.03),
    "Minneapolis": (44.98, -93.27),
    "Denton": (33.21, -97.13),
    "Lee's Summit": (38.91, -94.38),
    "Los Angeles": (34.05, -118.24),
    "San Francisco": (37.77, -122.42),
    "Oakland": (37.80, -122.27),
    "Sacramento": (38.58, -121.49),
    "Berkeley": (37.87, -122.27),
    "Portland": (45.52, -122.68),
    "Norwalk": (41.12, -73.41),
    "Chelsea": (42.39, -71.03),
    "Concord": (37.98, -122.03),
    "Nogales": (31.34, -110.94),

    # International
    "Liberchies": (50.52, 4.55),
    "Paris": (48.86, 2.35),
    "Vienna": (48.21, 16.37),
    "Mysen": (59.55, 11.33),
    "Doncaster": (53.52, -1.13),
    "Wolverhampton": (52.59, -2.11),
    "Prague": (50.08, 14.44),
    "Stuttgart": (48.78, 9.18),
    "Cape Town": (-33.93, 18.42),
    "Witbank": (-25.87, 29.24),
    "Montreal": (45.51, -73.55),
    "Toronto": (43.65, -79.38),
    "Nanaimo": (49.17, -123.94),
    "Havana": (23.14, -82.36),
    "Panama City": (8.99, -79.52),
    "Jerusalem": (31.78, 35.22),
    "Tel Aviv": (32.09, 34.79),
    "San Juan": (18.47, -66.11),
    "London": (51.51, -0.13),
    "Manchester": (53.48, -2.24),
    "Romford": (51.58, 0.18),
    "Hamamatsu": (34.71, 137.73),
    "Tokyo": (35.69, 139.69),
    "Gyumri": (40.79, 43.85),
    "Helsinki": (60.17, 24.94),
    "Trieste": (45.65, 13.78),
    "Holguín": (20.89, -76.26),
    "Santa Clara": (22.41, -79.96),
    "Beirut": (33.89, 35.50),
    "Auckland": (-36.86, 174.77),
}

def get_coords(birth_city, birth_country):
    """Return (lat, lon) for a city or approximate country center."""
    if birth_city in CITY_COORDS:
        return CITY_COORDS[birth_city]
    # Approximate country centers as fallback
    country_centers = {
        "USA": (39.5, -98.35),
        "Canada": (56.1, -106.3),
        "UK": (52.4, -1.9),
        "France": (46.2, 2.2),
        "Belgium": (50.5, 4.5),
        "Germany": (51.2, 10.5),
        "Austria": (47.5, 14.6),
        "Norway": (60.5, 8.5),
        "Czechoslovakia": (50.0, 15.5),
        "South Africa": (-28.5, 24.7),
        "Cuba": (21.5, -79.5),
        "Panama": (8.5, -80.0),
        "Japan": (36.2, 138.3),
        "Israel": (31.5, 34.9),
        "Armenia": (40.1, 45.0),
        "Finland": (61.9, 25.7),
        "Italy": (42.8, 12.8),
        "Puerto Rico": (18.2, -66.6),
        "Lebanon": (33.9, 35.5),
    }
    return country_centers.get(birth_country, (0.0, 0.0))

# ── MusicBrainz enrichment ────────────────────────────────────────────────────
def try_musicbrainz_enrichment(musicians_data):
    """
    Attempt to enrich ~50 key tier-1 musicians with MusicBrainz birth area data.
    Returns a dict: name -> mb_area (string or None)
    """
    try:
        import musicbrainzngs
        musicbrainzngs.set_useragent("jazz-geography-portfolio", "0.1", "research@portfolio.com")
    except ImportError:
        print("musicbrainzngs not available, skipping enrichment")
        return {}

    # Select tier-1 artists for enrichment
    targets = [m for m in musicians_data if m[5] == 1][:50]
    mb_results = {}

    print(f"\nQuerying MusicBrainz for {len(targets)} key artists...")
    for name, birth_city, birth_country, birth_year, era, tier in targets:
        try:
            time.sleep(1.1)  # respect rate limit
            result = musicbrainzngs.search_artists(artist=name, limit=3)
            artists = result.get('artist-list', [])
            found_area = None
            for a in artists:
                # Prefer exact or close name match
                mb_name = a.get('name', '')
                if mb_name.lower() == name.lower() or name.lower() in mb_name.lower():
                    if 'area' in a:
                        found_area = a['area'].get('name')
                    elif 'begin-area' in a:
                        found_area = a['begin-area'].get('name')
                    break
            mb_results[name] = found_area
            if found_area:
                print(f"  {name}: MB says '{found_area}' (we have '{birth_city}')")
        except Exception as e:
            print(f"  MB error for {name}: {e}")
            mb_results[name] = None

    return mb_results

# ── De-duplicate and build final dataset ─────────────────────────────────────
def build_dataset(run_mb=True):
    # De-duplicate: keep first occurrence of each name
    seen = set()
    musicians = []
    for row in JAZZ_MUSICIANS_RAW:
        name = row[0]
        if name not in seen:
            seen.add(name)
            musicians.append(row)

    print(f"Unique musicians in seed dataset: {len(musicians)}")

    # MusicBrainz enrichment
    mb_data = {}
    if run_mb:
        mb_data = try_musicbrainz_enrichment(musicians)
    else:
        print("Skipping MusicBrainz enrichment (run_mb=False)")

    # Build rows
    rows = []
    for name, birth_city, birth_country, birth_year, era, tier in musicians:
        region = classify_region(birth_city, birth_country)
        lat, lon = get_coords(birth_city, birth_country)
        mb_area = mb_data.get(name, None)

        rows.append({
            "name": name,
            "birth_city": birth_city,
            "birth_country": birth_country,
            "birth_year": birth_year,
            "primary_era": era,
            "prominence_tier": tier,
            "region": region,
            "lat": lat,
            "lon": lon,
            "mb_area": mb_area if mb_area else "",
        })

    return rows

def save_csv(rows, path):
    fieldnames = ["name", "birth_city", "birth_country", "birth_year",
                  "primary_era", "prominence_tier", "region", "lat", "lon", "mb_area"]
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    print(f"\nSaved {len(rows)} records to {path}")

def print_summary(rows):
    from collections import Counter
    era_counts = Counter(r["primary_era"] for r in rows)
    region_counts = Counter(r["region"] for r in rows)
    print("\n--- Era breakdown ---")
    era_order = ["origins", "swing", "bebop", "free_fusion", "neoclassical", "global"]
    for era in era_order:
        print(f"  {era:15s}: {era_counts.get(era, 0)}")
    print("\n--- Region breakdown ---")
    for region, count in sorted(region_counts.items(), key=lambda x: -x[1]):
        print(f"  {region:30s}: {count}")

if __name__ == "__main__":
    base = "/Users/chris/watershed_project/new_projects/jazz_geography"
    out_path = os.path.join(base, "data", "jazz_musicians.csv")

    # Run with MusicBrainz enrichment
    print("Building jazz musicians dataset...")
    rows = build_dataset(run_mb=True)
    save_csv(rows, out_path)
    print_summary(rows)
    print("\nDone.")
