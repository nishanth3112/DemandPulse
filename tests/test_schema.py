import datetime as dt
import io

import polars as pl
import pytest

from demandpulse.ingest.schema import SILVER_SCHEMA, SchemaError, normalize
from iowa_factory import HEADER, line


def raw(*lines):
    text = "\n".join([HEADER, *lines]) + "\n"
    return pl.read_csv(io.BytesIO(text.encode()), infer_schema_length=0)


def test_normalize_types_cleans_and_derives_columns():
    frame = normalize(raw(line(store="010884", day="2026-02-12")), first_line=7)

    assert dict(frame.schema) == SILVER_SCHEMA
    row = frame.row(0, named=True)
    assert row["line_no"] == 7
    assert row["store_no"] == 10884
    assert row["week_start"] == dt.date(2026, 2, 9)  # the Monday of that ISO week
    assert row["vendor_name"] == "SAZERAC COMPANY INC"  # inner double space collapsed
    assert row["state_price"] == pytest.approx(21.75)
    assert row["price_per_liter"] == pytest.approx(29.0)
    assert str(row["sales_usd"]) == "261.00"


def test_missing_state_prices_are_derived_from_sales():
    # 2020 has no state_bottle_cost or state_bottle_retail at all.
    frame = normalize(raw(line(cost="", price="")), first_line=1)
    row = frame.row(0, named=True)
    assert row["state_cost"] is None
    assert row["state_price"] == pytest.approx(21.75)


def test_returns_keep_their_sign_and_a_positive_price():
    frame = normalize(raw(line(bottles=-2, dollars="-43.5")), first_line=1)
    row = frame.row(0, named=True)
    assert row["bottles"] == -2
    assert str(row["sales_usd"]) == "-43.50"
    assert row["state_price"] == pytest.approx(21.75)


def test_blank_county_and_category_become_null():
    frame = normalize(raw(line(county_fips="", county="", category="", category_name="")), 1)
    row = frame.row(0, named=True)
    assert row["county_fips"] is None
    assert row["city"] is None
    assert row["category_code"] is None


def test_a_changed_header_is_a_schema_error():
    bad = raw(line()).rename({"im_desc": "item_description"})
    with pytest.raises(SchemaError, match="missing columns \\['im_desc'\\]"):
        normalize(bad, first_line=1)


def test_a_bad_number_fails_loudly():
    with pytest.raises(pl.exceptions.InvalidOperationError):
        normalize(raw(line(dollars="12.5x")), first_line=1)
