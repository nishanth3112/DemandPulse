import io

from demandpulse.iowa_gold.reference import CENSUS_KEY, CENSUS_URL, county_population
from demandpulse.storage import LocalStore

# Census files are Latin-1: "Doña Ana" (New Mexico) would break a UTF-8 decode.
CENSUS = (
    "SUMLEV,STATE,COUNTY,STNAME,CTYNAME,ESTIMATESBASE2020,POPESTIMATE2020,POPESTIMATE2025\n"
    "040,19,000,Iowa,Iowa,3190000,3190369,3241488\n"
    "050,19,153,Iowa,Polk County,492400,492401,511000\n"
    "050,19,013,Iowa,Black Hawk County,131100,131144,130368\n"
    "050,35,013,New Mexico,Do\xf1a Ana County,219500,219561,226000\n"
).encode("latin-1")


class Opener:
    def __init__(self):
        self.calls = []

    def __call__(self, url):
        self.calls.append(url)
        return io.BytesIO(CENSUS)


def test_county_population_is_fetched_once_and_kept_in_the_lake(tmp_path):
    store, opener = LocalStore(tmp_path / "lake"), Opener()

    county_population(store, opener)
    county_population(store, opener)

    assert opener.calls == [CENSUS_URL]
    assert store.read_bytes(CENSUS_KEY) == CENSUS


def test_only_iowa_counties_one_row_per_estimate_year(tmp_path):
    frame = county_population(LocalStore(tmp_path / "lake"), Opener()).sort("county_fips", "year")

    assert frame.columns == ["county_fips", "county_name", "year", "population"]
    assert frame.rows() == [
        ("19013", "BLACK HAWK", 2020, 131144),
        ("19013", "BLACK HAWK", 2025, 130368),
        ("19153", "POLK", 2020, 492401),
        ("19153", "POLK", 2025, 511000),
    ]
