"""Iowa county population from the Census Bureau's county estimates, for sales per person.

The file is fetched once into the lake (reference/census/) and read from there afterwards, so a
rebuild needs no network and every build uses the same figures.
"""

import io

import polars as pl

from demandpulse.ingest.hub import Opener, http_open
from demandpulse.storage import Store

CENSUS_URL = (
    "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/counties/totals/"
    "co-est2025-alldata.csv"
)
CENSUS_KEY = "reference/census/co-est2025-alldata.csv"
IOWA_STATE_FIPS = "19"
ESTIMATE_PREFIX = "POPESTIMATE"


def county_population(store: Store, opener: Opener | None = None) -> pl.DataFrame:
    if not store.exists(CENSUS_KEY):
        with (opener or http_open)(CENSUS_URL) as response:
            store.write_bytes(CENSUS_KEY, response.read())
    # The Census Bureau publishes these files in Latin-1.
    text = store.read_bytes(CENSUS_KEY).decode("latin-1")
    raw = pl.read_csv(io.StringIO(text), infer_schema_length=0)
    years = [
        c
        for c in raw.columns
        if c.startswith(ESTIMATE_PREFIX) and c[len(ESTIMATE_PREFIX) :].isdigit()
    ]
    iowa = raw.filter((pl.col("STATE") == IOWA_STATE_FIPS) & (pl.col("COUNTY") != "000"))
    return (
        iowa.select(
            (pl.col("STATE") + pl.col("COUNTY")).alias("county_fips"),
            pl.col("CTYNAME").str.strip_suffix(" County").str.to_uppercase().alias("county_name"),
            *years,
        )
        .unpivot(index=["county_fips", "county_name"], variable_name="column", value_name="value")
        .select(
            "county_fips",
            "county_name",
            pl.col("column").str.slice(len(ESTIMATE_PREFIX)).cast(pl.Int32).alias("year"),
            pl.col("value").cast(pl.Int64).alias("population"),
        )
    )
