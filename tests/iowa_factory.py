"""Tiny Iowa Liquor Sales fixtures: CSV parts zipped like the Hub serves them, and a fake Hub."""

import io
import json
import urllib.error
import zipfile

from demandpulse.ingest.hub import metadata_url, rows_url

HEADER = (
    "invoice_id,ordered_on,store_no,store_name,store_address,store_city,store_zip_code,"
    "county_fips_code,county_name,category_code,category_name,vendor_number,vendor_name,"
    "item_no,im_desc,pack,bottle_volume_ml,state_bottle_cost,state_bottle_retail,"
    "sales_bottles,sales_dollars,sales_liters,sales_gallons"
)


def line(
    *,
    invoice: str = "INV-1",
    day: str = "2026-01-05",
    store: str = "2130",
    county_fips: str = "19013",
    county: str = "BLACK HAWK",
    category: str = "1011200",
    category_name: str = "STRAIGHT BOURBON WHISKIES",
    item: str = "918026",
    bottles: int = 12,
    dollars: str = "261",
    cost: str = "14.5",
    price: str = "21.75",
    ml: int = 750,
) -> str:
    """One CSV line in the Hub's column order; an empty county_fips also blanks the address."""
    liters = bottles * ml / 1000
    address, city, zip_code = ("617 SYCAMORE", "WATERLOO", "50703") if county_fips else ("", "", "")
    return ",".join(
        [
            invoice, day, store, "SYCAMORE CONVENIENCE", address, city, zip_code, county_fips,
            county, category, category_name, "421", "SAZERAC COMPANY  INC", item, "BUFFALO TRACE",
            "12", str(ml), cost, price, str(bottles), dollars, f"{liters:g}",
            f"{liters * 0.264172:.6f}",
        ]
    )  # fmt: skip


def rows_zip(parts: list[list[str]], year: int = 2026, dataset_id: int = 1263) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for index, rows in enumerate(parts, start=1):
            name = f"iowa_liquor_sales_{year}_{dataset_id}_rows_part_{index:04d}.csv"
            zf.writestr(name, "\n".join([HEADER, *rows]) + "\n")
    return buffer.getvalue()


def info_json(
    dataset_id: int = 1263, num_rows: int = 4, coverage_end: str = "2026-11-30", year: int = 2026
) -> bytes:
    return json.dumps(
        {
            "data": {
                "id": dataset_id,
                "title": f"Iowa Liquor Sales, {year}",
                "numRows": num_rows,
                "lastUpdated": "2026-12-05T18:24:01.310183-06:00",
                "latestDataCoverageDate": f"{coverage_end}T00:00:00-06:00",
                "metadata": {
                    "metadatafield15": "[CC BY](https://creativecommons.org/licenses/by/4.0/)"
                },
            }
        }
    ).encode()


def standard_year() -> list[list[str]]:
    """Four lines in two parts: an order, a two-line invoice repeating one item, and a return."""
    return [
        [
            line(invoice="INV-1", day="2026-01-05"),
            line(invoice="INV-2", day="2026-02-10", bottles=3, dollars="65.25"),
        ],
        [
            line(invoice="INV-2", day="2026-02-10", bottles=6, dollars="130.5"),
            line(invoice="INV-3", day="2026-02-11", bottles=-2, dollars="-43.5"),
        ],
    ]


class FakeHub:
    """Serves metadata and zips by URL the way hub.http_open does, and records every request."""

    def __init__(self) -> None:
        self.responses: dict[str, bytes] = {}
        self.calls: list[str] = []

    def publish(
        self,
        parts: list[list[str]],
        *,
        year: int = 2026,
        dataset_id: int = 1263,
        coverage_end: str = "2026-11-30",
        num_rows: int | None = None,
    ) -> None:
        rows = sum(len(part) for part in parts) if num_rows is None else num_rows
        self.responses[metadata_url(dataset_id)] = info_json(dataset_id, rows, coverage_end, year)
        self.responses[rows_url(dataset_id)] = rows_zip(parts, year, dataset_id)

    def __call__(self, url: str) -> io.BytesIO:
        self.calls.append(url)
        if url not in self.responses:
            raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)
        return io.BytesIO(self.responses[url])

    def downloads(self) -> list[str]:
        return [url for url in self.calls if url.endswith("rows.csv")]
