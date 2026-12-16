import json
import shutil
from datetime import date
from pathlib import Path

import polars as pl
import pytest

from demandpulse import cli, web_export
from demandpulse.app import views
from demandpulse.app.snapshot import MANIFEST as SNAPSHOT_MANIFEST
from demandpulse.app.snapshot import Snapshot

PAGES = ("overview", "stores", "forecasts", "risk", "customers")


@pytest.fixture(scope="module")
def exported(app_snapshot_dir, tmp_path_factory):
    out = tmp_path_factory.mktemp("web")
    manifest = web_export.export_web(app_snapshot_dir, out)
    return out, manifest


def load(out: Path, name: str):
    # parse_constant rejects NaN and Infinity, which browsers cannot parse.
    def strict(token):
        raise ValueError(f"non-standard JSON constant {token}")

    return json.loads((out / name).read_text(), parse_constant=strict)


def rows(table: dict) -> list[dict]:
    return [dict(zip(table["columns"], row, strict=True)) for row in table["rows"]]


def test_every_file_is_written_and_listed_in_the_manifest(exported, app_snapshot_dir):
    out, manifest = exported
    assert manifest["schema_version"] == 1
    assert set(manifest["files"]) == {f"{page}.json" for page in PAGES}
    for page in PAGES:
        load(out, f"{page}.json")
    stores = Snapshot(app_snapshot_dir).table("dim_store")["store_code"].to_list()
    assert sorted(p.stem for p in (out / "stores").glob("*.json")) == sorted(stores)
    assert manifest["store_files"] == len(stores)
    assert load(out, "manifest.json") == manifest


def test_manifest_describes_the_snapshot(exported, app_snapshot_dir):
    _, manifest = exported
    snap = Snapshot(app_snapshot_dir)
    assert manifest["synthetic"] is False
    assert manifest["weeks"]["count"] == snap.table("dim_date").height
    assert [c["id"] for c in manifest["comparisons"]] == [
        c for c in views.COMPARISON_LABELS if c in set(snap.table("dim_comparison")["comparison"])
    ]
    assert {r["id"] for r in manifest["runs"]} == set(snap.table("forecast_full_pooled")["run"])
    assert manifest["risk"]["primary_model"] in {m["id"] for m in manifest["risk"]["models"]}
    assert manifest["risk"]["origins"], "at least one risk origin with probabilities"


def test_kpis_and_bridge_are_the_view_functions_numbers(exported, app_snapshot_dir):
    out, manifest = exported
    snap = Snapshot(app_snapshot_dir)
    overview = load(out, "overview.json")
    for comparison in (c["id"] for c in manifest["comparisons"]):
        expected = views.network_kpis(snap.table("mart_region_benchmark"), comparison)
        assert overview["comparisons"][comparison]["kpis"] == pytest.approx(expected, abs=1e-4)
        bridge = rows(overview["comparisons"][comparison]["bridge"])
        variance = snap.table("mart_revenue_variance_region")
        expected_bridge = views.revenue_bridge(variance, comparison).to_dicts()
        assert bridge[0]["step"] == "Base period"
        assert bridge[-1]["step"] == "Current period"
        assert [(r["step"], r["kind"]) for r in bridge] == [
            (r["step"], r["kind"]) for r in expected_bridge
        ]
        for got, want in zip(bridge, expected_bridge, strict=True):
            assert got["value"] == pytest.approx(want["value"], abs=1e-3)


def test_weekly_sums_match_the_whole_network_trend(exported, app_snapshot_dir):
    out, _ = exported
    weekly = pl.DataFrame(rows(load(out, "overview.json")["weekly"]), orient="row")
    by_week = weekly.group_by("week_idx").agg(pl.col("revenue").sum()).sort("week_idx")
    trend = views.weekly_trend(Snapshot(app_snapshot_dir).table("store_week"))
    assert by_week["revenue"].to_list() == pytest.approx(trend["revenue"].to_list(), abs=1e-2)


def test_risk_has_every_target_origin_and_model_with_a_headline(exported):
    out, manifest = exported
    risk = load(out, "risk.json")
    scope = manifest["risk"]
    assert set(risk["targets"]) == {t["id"] for t in scope["targets"]}
    for target in risk["targets"].values():
        assert set(target["origins"]) == {str(o) for o in scope["origins"]}
        primary = target["origins"][str(scope["origins"][-1])]["models"][scope["primary_model"]]
        assert primary["headline"]["stores"] == len(primary["stores"]["rows"])
        assert "realised_miss" in primary["stores"]["columns"]


def test_every_risk_headline_is_the_aggregate_of_its_exported_stores(exported):
    # The site recomputes the headline from the stores rows when a region or format is chosen,
    # with exactly these rules; this keeps that recomputation equal to Python on unfiltered data.
    out, _ = exported
    risk = load(out, "risk.json")
    checked = 0
    for target in risk["targets"].values():
        for origin in target["origins"].values():
            for model in origin["models"].values():
                stores = rows(model["stores"])
                at_risk = [s["revenue_at_risk"] for s in stores if s["revenue_at_risk"] is not None]
                n = len(stores)
                expected = {
                    "stores": n,
                    "forecast_below_target": sum(s["forecast_shortfall"] > 0 for s in stores),
                    "revenue_at_risk": sum(at_risk) if at_risk else None,
                    "missed_in_hindsight": sum(s["realised_miss"] for s in stores) / n
                    if n
                    else None,
                }
                assert model["headline"] == pytest.approx(expected, abs=1e-4 * max(n, 1))
                checked += 1
    assert checked


def test_store_file_holds_that_stores_history_and_forecasts(exported, app_snapshot_dir):
    out, _ = exported
    snap = Snapshot(app_snapshot_dir)
    code = snap.table("store_week")["store_code"][0]
    store = load(out, f"stores/{code}.json")
    assert store["profile"]["store_code"] == code
    expected_weeks = snap.table("store_week").filter(pl.col("store_code") == code).height
    assert len(store["weekly"]["rows"]) == expected_weeks
    assert {"run", "model", "origin", "actual", "forecast"} <= set(store["forecasts"]["columns"])


def test_retention_drops_the_short_final_period(exported, app_snapshot_dir):
    out, _ = exported
    cohort = Snapshot(app_snapshot_dir).table("mart_customer_cohort")
    full = cohort["weeks_in_period"].max()
    retention = rows(load(out, "customers.json")["retention"])
    kept = {(r["cohort_period"], r["periods_since_first"]) for r in retention}
    short = cohort.filter(pl.col("weeks_in_period") < full)
    since = short["period_idx"] - short["cohort_period"]
    assert kept.isdisjoint(zip(short["cohort_period"], since, strict=True))
    assert len(kept) >= cohort.filter(pl.col("weeks_in_period") == full).height


def test_retention_fills_full_periods_without_returning_customers_with_zero():
    # Cohort 2 had nobody back in period 3; period 4 is short (2 weeks) and stays out.
    cohort = pl.DataFrame(
        {
            "cohort_period": [1, 1, 1, 1, 2, 2, 1, 2],
            "period_idx": [1, 2, 3, 4, 2, 4, 5, 5],
            "weeks_in_period": [4, 4, 4, 4, 4, 4, 2, 2],
            "retention_rate": [1.0, 0.5, 0.4, 0.3, 1.0, 0.2, 0.1, 0.1],
            "cohort_customers": [10, 10, 10, 10, 5, 5, 10, 5],
            "is_baseline_cohort": [True, True, True, True, False, False, True, False],
        }
    ).with_columns((pl.col("period_idx") - pl.col("cohort_period")).alias("periods_since_first"))
    got = web_export.retention_table(cohort)
    assert got.columns == [
        "cohort_period", "periods_since_first", "retention_rate", "cohort_customers",
        "is_baseline_cohort",
    ]  # fmt: skip
    assert got.rows() == [
        (1, 0, 1.0, 10, True),
        (1, 1, 0.5, 10, True),
        (1, 2, 0.4, 10, True),
        (1, 3, 0.3, 10, True),
        (2, 0, 1.0, 5, False),
        (2, 1, 0.0, 5, False),
        (2, 2, 0.2, 5, False),
    ]


def test_no_customer_or_basket_level_columns_anywhere(exported):
    out, _ = exported
    for path in out.rglob("*.json"):
        text = path.read_text()
        for banned in ("cust_code", "basket_id", 'prod_code"'):
            assert banned not in text, (path.name, banned)


def test_table_rounds_floats_nulls_nan_and_infinity_and_writes_iso_dates():
    frame = pl.DataFrame(
        {
            "d": [date(2006, 4, 10)],
            "x": [1.23456789],
            "y": [float("nan")],
            "z": [float("inf")],
            "w": [float("-inf")],
        }
    )
    assert web_export.table(frame) == {
        "columns": ["d", "x", "y", "z", "w"],
        "rows": [["2006-04-10", 1.234568, None, None, None]],
    }


def test_shares_keep_enough_precision_to_round_like_the_published_figures():
    # 0.9605263 must survive the export so the site shows 96.1%, not 96.0%.
    assert web_export.table(pl.DataFrame({"p": [0.9605263157894738]}))["rows"] == [[0.960526]]


def test_a_new_export_removes_store_files_left_by_an_earlier_one(app_snapshot_dir, tmp_path):
    (tmp_path / "stores").mkdir()
    (tmp_path / "stores" / "STALE.json").write_text("{}")
    web_export.export_web(app_snapshot_dir, tmp_path)
    assert not (tmp_path / "stores" / "STALE.json").exists()


def test_a_synthetic_snapshot_is_flagged(app_snapshot_dir, tmp_path):
    snapshot = tmp_path / "snapshot"
    shutil.copytree(app_snapshot_dir, snapshot)
    manifest = json.loads((snapshot / SNAPSHOT_MANIFEST).read_text())
    (snapshot / SNAPSHOT_MANIFEST).write_text(json.dumps({**manifest, "synthetic": True}))
    assert web_export.export_web(snapshot, tmp_path / "out")["synthetic"] is True


def test_over_budget_names_the_files_that_are_too_big():
    problems = web_export.over_budget(
        {"risk.json": 30, "stores.json": 5}, {"STORE1": 9}, page_budget=10, store_budget=8
    )
    assert problems == [
        "risk.json is 30 bytes (budget 10)",
        "stores/STORE1.json is 9 bytes (budget 8)",
    ]


def test_cli_exports_from_a_snapshot_folder(app_snapshot_dir, tmp_path):
    assert (
        cli.main(["web", "export", "--snapshot", str(app_snapshot_dir), "--out", str(tmp_path)])
        == 0
    )
    assert (tmp_path / "manifest.json").is_file()
