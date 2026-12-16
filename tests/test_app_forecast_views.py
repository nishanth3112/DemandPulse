import polars as pl
import pytest

from demandpulse.app import forecast_views
from demandpulse.app.snapshot import Snapshot

RUN, ORIGIN, STORE = "main", 104, "S03"


@pytest.fixture(scope="module")
def snap(app_snapshot_dir):
    return Snapshot(app_snapshot_dir)


@pytest.fixture(scope="module")
def weeks(snap):
    return snap.table("forecast_store_weeks")


def test_wape_by_store_matches_a_hand_computation(weeks):
    table = forecast_views.wape_by_store(weeks, RUN, ORIGIN, "lightgbm")
    rows = weeks.filter(
        (pl.col("run") == RUN)
        & (pl.col("origin") == ORIGIN)
        & (pl.col("store_code") == STORE)
        & (pl.col("model") == "lightgbm")
    )
    actual, forecast = rows["actual"].to_list(), rows["forecast"].to_list()
    wape = sum(abs(a - f) for a, f in zip(actual, forecast, strict=True)) / sum(actual)
    row = table.filter(pl.col("store_code") == STORE)
    assert row["wape"][0] == pytest.approx(wape)
    assert row["bias"][0] == pytest.approx((sum(forecast) - sum(actual)) / sum(actual))
    assert table["wape"].is_sorted()


def test_a_store_with_no_revenue_is_dropped_not_a_crash():
    weeks = pl.DataFrame(
        {
            "run": "main", "model": "ensemble", "origin": 1, "week_idx": [2, 3],
            "store_code": "Z", "actual": [0.0, 0.0], "forecast": [5.0, 6.0],
        }
    )  # fmt: skip
    assert forecast_views.wape_by_store(weeks, "main", 1, "ensemble").height == 0


def test_wape_by_store_rejects_an_origin_not_in_the_run(weeks):
    with pytest.raises(ValueError, match="No store forecasts"):
        forecast_views.wape_by_store(weeks, RUN, 1, "ensemble")
