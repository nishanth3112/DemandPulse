"""Iowa Liquor Sales CSV columns and their typed, cleaned Silver form."""

import polars as pl

SOURCE_COLUMNS = (
    "invoice_id", "ordered_on", "store_no", "store_name", "store_address", "store_city",
    "store_zip_code", "county_fips_code", "county_name", "category_code", "category_name",
    "vendor_number", "vendor_name", "item_no", "im_desc", "pack", "bottle_volume_ml",
    "state_bottle_cost", "state_bottle_retail", "sales_bottles", "sales_dollars", "sales_liters",
    "sales_gallons",
)  # fmt: skip

SILVER_SCHEMA: dict[str, pl.DataType] = {
    "ordered_on": pl.Date(),
    "week_start": pl.Date(),
    "invoice_id": pl.String(),
    "line_no": pl.Int64(),
    "item_no": pl.String(),
    "store_no": pl.Int32(),
    "store_name": pl.String(),
    "city": pl.String(),
    "zip": pl.String(),
    "county_fips": pl.String(),
    "county_name": pl.String(),
    "category_code": pl.String(),
    "category_name": pl.String(),
    "vendor_no": pl.String(),
    "vendor_name": pl.String(),
    "item_desc": pl.String(),
    "pack": pl.Int32(),
    "bottle_ml": pl.Int32(),
    "state_cost": pl.Float64(),
    "state_price": pl.Float64(),
    "bottles": pl.Int32(),
    # Exact cents so yearly totals reconcile without float drift.
    "sales_usd": pl.Decimal(14, 2),
    "liters": pl.Float64(),
    "price_per_liter": pl.Float64(),
}


class SchemaError(ValueError):
    pass


def _text(column: str) -> pl.Expr:
    cleaned = pl.col(column).str.strip_chars().str.replace_all(r"\s+", " ").str.to_uppercase()
    return pl.when(cleaned == "").then(None).otherwise(cleaned)


def _number(column: str, dtype: pl.DataType) -> pl.Expr:
    return _text(column).cast(dtype, strict=True)


def normalize(raw: pl.DataFrame, first_line: int) -> pl.DataFrame:
    """One CSV part, read as text, to Silver rows. `first_line` continues line numbers across the
    parts of a year, because invoice_id + item_no is not unique (an item can repeat on one)."""
    missing = [c for c in SOURCE_COLUMNS if c not in raw.columns]
    unexpected = [c for c in raw.columns if c not in SOURCE_COLUMNS]
    if missing or unexpected:
        raise SchemaError(f"missing columns {missing}, unexpected columns {unexpected}")

    bottles = _number("sales_bottles", pl.Int32())
    sales = _number("sales_dollars", pl.Decimal(14, 2))
    # 2020 publishes no state prices at all; the price per bottle is still sales / bottles.
    state_price = pl.coalesce(
        _number("state_bottle_retail", pl.Float64()),
        (sales.cast(pl.Float64) / bottles.cast(pl.Float64)).abs(),
    )
    ordered_on = pl.col("ordered_on").str.strip_chars().str.to_date("%Y-%m-%d", strict=True)
    frame = raw.select(
        ordered_on.alias("ordered_on"),
        ordered_on.dt.truncate("1w").alias("week_start"),
        _text("invoice_id").alias("invoice_id"),
        pl.int_range(first_line, first_line + raw.height, dtype=pl.Int64).alias("line_no"),
        _text("item_no").alias("item_no"),
        _number("store_no", pl.Int32()).alias("store_no"),
        _text("store_name").alias("store_name"),
        _text("store_city").alias("city"),
        _text("store_zip_code").alias("zip"),
        _text("county_fips_code").alias("county_fips"),
        _text("county_name").alias("county_name"),
        _text("category_code").alias("category_code"),
        _text("category_name").alias("category_name"),
        _text("vendor_number").alias("vendor_no"),
        _text("vendor_name").alias("vendor_name"),
        _text("im_desc").alias("item_desc"),
        _number("pack", pl.Int32()).alias("pack"),
        _number("bottle_volume_ml", pl.Int32()).alias("bottle_ml"),
        _number("state_bottle_cost", pl.Float64()).alias("state_cost"),
        state_price.alias("state_price"),
        bottles.alias("bottles"),
        sales.alias("sales_usd"),
        _number("sales_liters", pl.Float64()).alias("liters"),
    )
    return frame.with_columns(
        (pl.col("state_price") * 1000 / pl.col("bottle_ml")).alias("price_per_liter")
    ).select(list(SILVER_SCHEMA))
