"""Per-store forecast accuracy for the web export.

Every forecast here comes from a historical backtest: models saw only data up to the origin and
the "actual" weeks were already known when this snapshot was built. Functions are pure so they
can be tested without a UI framework.
"""

import polars as pl


def _window(weeks: pl.DataFrame, run: str, origin: int) -> pl.DataFrame:
    window = weeks.filter((pl.col("run") == run) & (pl.col("origin") == origin))
    if not window.height:
        raise ValueError(f"No store forecasts for run {run!r} at origin {origin}")
    return window


def _error_columns() -> list[pl.Expr]:
    actual = pl.col("actual").sum()
    return [
        pl.when(actual > 0)
        .then((pl.col("actual") - pl.col("forecast")).abs().sum() / actual)
        .alias("wape"),
        pl.when(actual > 0).then((pl.col("forecast").sum() - actual) / actual).alias("bias"),
        actual.alias("actual_total"),
        pl.col("forecast").sum().alias("forecast_total"),
    ]


def wape_by_store(forecast_weeks: pl.DataFrame, run: str, origin: int, model: str) -> pl.DataFrame:
    """WAPE per store for one model and origin, stores with no revenue in the window dropped."""
    window = _window(forecast_weeks, run, origin).filter(pl.col("model") == model)
    return (
        window.group_by("store_code")
        .agg(_error_columns())
        .drop_nulls("wape")
        .select("store_code", "wape", "bias", "actual_total")
        .sort("wape")
    )
