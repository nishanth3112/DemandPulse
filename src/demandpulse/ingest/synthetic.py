"""A small Iowa-shaped lake for tests and the offline demo, with no network and no real data.

Invented stores sit in real county codes and order real category codes from invented vendors and
items, with December and summer peaks, returns, and no state prices before mid-2025 (as in Iowa's
own files). Bronze is written the way ingest writes it and Silver is built by the real Silver code,
so everything downstream runs on the real layout.
"""

import hashlib
import io
import random
import zipfile
from datetime import UTC, date, datetime, timedelta

import polars as pl

from demandpulse.ingest.bronze import BronzeManifest, bronze_manifest_key, bronze_zip_key
from demandpulse.ingest.schema import SOURCE_COLUMNS
from demandpulse.ingest.silver import SilverReport, build_silver_years
from demandpulse.iowa_gold.reference import CENSUS_KEY
from demandpulse.storage import Store

# Real Iowa county codes and names; the populations are invented round figures for the demo.
COUNTIES = (
    ("19153", "POLK", 490000),
    ("19113", "LINN", 230000),
    ("19163", "SCOTT", 175000),
    ("19103", "JOHNSON", 155000),
    ("19013", "BLACK HAWK", 130000),
    ("19193", "WOODBURY", 105000),
    ("19061", "DUBUQUE", 99000),
    ("19169", "STORY", 98000),
)
CATEGORIES = (
    ("1011200", "STRAIGHT BOURBON WHISKIES"),
    ("1022200", "100% AGAVE TEQUILA"),
    ("1031100", "AMERICAN VODKAS"),
    ("1041100", "AMERICAN DRY GINS"),
    ("1051100", "AMERICAN BRANDIES"),
    ("1062200", "WHITE RUM"),
    ("1071000", "COCKTAILS/RTD"),
    ("1081200", "CREAM LIQUEURS"),
    ("1091100", "AMERICAN DISTILLED SPIRIT SPECIALTY"),
)
VENDORS = ("PRAIRIE SPIRITS CO", "CEDAR RIVER IMPORTS", "HAWKEYE DISTILLING",
           "LOESS HILLS BRANDS", "RIVER BEND SPIRITS", "RACCOON VALLEY TRADING")  # fmt: skip
SIZES_ML = (750, 1750, 375, 1000)
# One item per price tier in each category: value, standard, premium, super-premium per 750 ml.
PRICE_750 = (9.0, 22.0, 38.0, 65.0)
TIER_WORDS = ("HOUSE", "CLASSIC", "SELECT", "RESERVE")
MARKUP = 1.5
# Iowa's own files publish state cost and retail prices only from mid-2025.
PRICES_PUBLISHED_FROM = date(2025, 7, 1)
# Fixed zip timestamps and fetch time, so the same seed gives byte-identical Bronze.
ZIP_TIME = (2026, 1, 1, 0, 0, 0)
GALLONS_PER_LITER = 0.264172


def _items() -> list[dict]:
    items = []
    for c, (code, name) in enumerate(CATEGORIES):
        for t, price_750 in enumerate(PRICE_750):
            ml = SIZES_ML[(c + t) % len(SIZES_ML)]
            items.append({
                "item_no": str(900000 + 10 * c + t),
                "desc": f"{name.split()[-1]} {TIER_WORDS[t]} {ml}ML",
                "category": code,
                "category_name": name,
                "vendor": (c + t) % len(VENDORS),
                "ml": ml,
                "price": price_750 * ml / 750,
            })  # fmt: skip
    return items


def _stores(count: int, rng: random.Random, first: date, last: date) -> list[dict]:
    stores = []
    for i in range(count):
        fips, county, _ = COUNTIES[i % len(COUNTIES)]
        stores.append({
            "no": 3000 + i,
            "name": f"DEMO LIQUOR {i + 1:03d}",
            "fips": fips,
            "county": county,
            "city": f"{county} CITY",
            "zip": f"5{i:04d}",
            "every": 1 + i % 2,  # real stores order every one or two weeks
            "size": rng.uniform(0.5, 3.0),
            "opens": first + timedelta(weeks=60) if i == 0 else first,
            "closes": last - timedelta(weeks=30) if i == 1 else last,
        })  # fmt: skip
    return stores


def _season(day: date) -> float:
    holidays = 0.4 * (day.month == 12) + 0.2 * (day.month == 11 and day.day >= 20)
    return 1.0 + holidays + 0.15 * (day.month in (6, 7))


def _year_rows(year: int, items: list[dict], stores: list[dict], rng: random.Random,
               coverage_end: date) -> pl.DataFrame:  # fmt: skip
    rows: dict[str, list[str]] = {c: [] for c in SOURCE_COLUMNS}
    start, end = date(year, 1, 1), min(date(year, 12, 31), coverage_end)
    day = start + timedelta(days=(1 - start.weekday()) % 7)  # orders go in on Tuesdays
    invoice = 0
    while day <= end:
        for shop in stores:
            if not shop["opens"] <= day <= shop["closes"] or day.isocalendar().week % shop["every"]:
                continue
            invoice += 1
            lines = max(1, round(3 * shop["size"] * _season(day) * (1 + 0.03 * (year - 2020))))
            for item in rng.sample(items, min(lines, len(items))):
                bottles = rng.choice((6, 12, 12, 24)) * (-1 if rng.random() < 0.01 else 1)
                price = round(item["price"] * 1.02 ** (year - 2020), 2)
                published = day >= PRICES_PUBLISHED_FROM
                liters = bottles * item["ml"] / 1000
                values = {
                    "invoice_id": f"S{year}-{invoice:06d}",
                    "ordered_on": day.isoformat(),
                    "store_no": str(shop["no"]),
                    "store_name": shop["name"],
                    "store_address": f"{shop['no']} MAIN ST",
                    "store_city": shop["city"],
                    "store_zip_code": shop["zip"],
                    "county_fips_code": shop["fips"],
                    "county_name": shop["county"],
                    "category_code": item["category"],
                    "category_name": item["category_name"],
                    "vendor_number": str(700 + item["vendor"]),
                    "vendor_name": VENDORS[item["vendor"]],
                    "item_no": item["item_no"],
                    "im_desc": item["desc"],
                    "pack": "12",
                    "bottle_volume_ml": str(item["ml"]),
                    "state_bottle_cost": f"{price / MARKUP:.2f}" if published else "",
                    "state_bottle_retail": f"{price:.2f}" if published else "",
                    "sales_bottles": str(bottles),
                    "sales_dollars": f"{price * bottles:.2f}",
                    "sales_liters": f"{liters:g}",
                    "sales_gallons": f"{liters * GALLONS_PER_LITER:.6f}",
                }
                for column in SOURCE_COLUMNS:
                    rows[column].append(values[column])
        day += timedelta(weeks=1)
    return pl.DataFrame(rows, schema=dict.fromkeys(SOURCE_COLUMNS, pl.String))


def write_synthetic_census(store: Store) -> None:
    years = range(2020, 2026)
    header = "SUMLEV,STATE,COUNTY,STNAME,CTYNAME," + ",".join(f"POPESTIMATE{y}" for y in years)
    lines = [header] + [
        f"050,19,{fips[2:]},Iowa,{name.title()} County,"
        + ",".join(str(population + 500 * (y - 2020)) for y in years)
        for fips, name, population in COUNTIES
    ]
    store.write_bytes(CENSUS_KEY, ("\n".join(lines) + "\n").encode("latin-1"))


def write_synthetic_lake(
    store: Store,
    *,
    years: tuple[int, ...] = (2023, 2024, 2025, 2026),
    stores: int = 30,
    seed: int = 7,
    coverage_end: date = date(2026, 11, 30),
) -> SilverReport:
    rng = random.Random(seed)
    items = _items()
    shops = _stores(stores, rng, date(years[0], 1, 1), coverage_end)
    fetched_at = datetime.combine(coverage_end + timedelta(days=1), datetime.min.time(), UTC)
    for year in years:
        frame = _year_rows(year, items, shops, rng, coverage_end)
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as zf:
            name = f"iowa_liquor_sales_{year}_synthetic_rows_part_0001.csv"
            info = zipfile.ZipInfo(name, date_time=ZIP_TIME)
            zf.writestr(info, frame.write_csv(), compress_type=zipfile.ZIP_DEFLATED)
        data = buffer.getvalue()
        key = bronze_zip_key(year, fetched_at)
        store.write_bytes(key, data)
        manifest = BronzeManifest(
            year=year,
            dataset_id=0,
            source_url="synthetic",
            zip_key=key,
            zip_bytes=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
            num_rows=frame.height,
            coverage_end=min(date(year, 12, 31), coverage_end),
            hub_last_updated=fetched_at,
            license="synthetic demo data",
            fetched_at=fetched_at,
        )
        store.write_bytes(bronze_manifest_key(year), manifest.model_dump_json(indent=2).encode())
    write_synthetic_census(store)
    return build_silver_years(list(years), store)
