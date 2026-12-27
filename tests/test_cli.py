import datetime

import polars as pl
import pytest

from demandpulse import cli
from iowa_factory import FakeHub, standard_year


def test_gold_build_validates_and_exports_marts(silver_lake, tmp_path, capsys):
    args = [
        "--local-root", str(silver_lake), "gold", "build",
        "--source-glob", "fixture", "--window-weeks", "2", "--year-weeks", "4",
        "--work-dir", str(tmp_path / "work"), "--threads", "2", "--memory-limit", "1GB",
    ]  # fmt: skip
    assert cli.main(args) == 0

    out = capsys.readouterr().out
    assert "checks passed" in out
    assert "FAIL" not in out
    assert (silver_lake / "gold" / "mart_store_scorecard.parquet").exists()


def test_gold_validate_fails_when_nothing_was_built(silver_lake, tmp_path):
    args = [
        "--local-root", str(silver_lake), "gold", "validate",
        "--source-glob", "fixture", "--work-dir", str(tmp_path / "work"),
    ]  # fmt: skip
    with pytest.raises(FileNotFoundError, match="build Gold first"):
        cli.main(args)


def test_forecast_backtest_and_report_run_from_saved_inputs(tmp_path, capsys):
    from demandpulse.forecasting.panel import representative_subset
    from demandpulse.forecasting.runner import save_inputs
    from demandpulse.storage import LocalStore
    from forecast_data import make_seasonal_panel

    lake = tmp_path / "lake"
    panel = make_seasonal_panel()
    save_inputs(LocalStore(lake), panel, representative_subset(panel, per_stratum=2))
    base = ["--local-root", str(lake), "forecast"]

    assert cli.main([*base, "backtest", "seasonal_naive", "trailing_mean_13", "--run", "t"]) == 0
    assert cli.main([*base, "report", "--run", "t"]) == 0

    out = capsys.readouterr().out
    assert "# Forecast model comparison: run `t`" in out
    assert (lake / "forecast" / "runs" / "t" / "report.md").exists()
    assert (lake / "forecast" / "runs" / "t" / "forecasts" / "seasonal_naive.parquet").exists()


def test_forecast_prepare_explains_when_the_data_is_too_short(silver_lake, tmp_path):
    gold_args = [
        "--local-root", str(silver_lake), "gold", "build",
        "--source-glob", "fixture", "--window-weeks", "2", "--year-weeks", "4",
        "--work-dir", str(tmp_path / "work"), "--threads", "2", "--memory-limit", "1GB",
    ]  # fmt: skip
    assert cli.main(gold_args) == 0
    prepare = [
        "--local-root", str(silver_lake), "forecast", "prepare",
        "--source-glob", "fixture", "--work-dir", str(tmp_path / "work"),
    ]  # fmt: skip
    with pytest.raises(ValueError, match="No series are eligible"):
        cli.main(prepare)


def test_risk_run_scores_saved_forecasts_and_writes_the_report(tmp_path, capsys):
    from demandpulse.forecasting.panel import Subset
    from demandpulse.forecasting.runner import save_inputs
    from demandpulse.storage import LocalStore
    from risk_data import make_forecasts, make_panel, save_forecasts, store_weeks

    frame = make_panel()
    lake = tmp_path / "lake"
    store = LocalStore(lake)
    series = frame.select("store_code", "prod_code_30").unique().with_columns(stratum=pl.lit("x"))
    save_inputs(store, frame, Subset(series=series, seed=1))
    forecasts = make_forecasts(frame)
    save_forecasts(store, forecasts, "main", [78, 91, 104])
    save_forecasts(store, forecasts, "robustness", [85, 98])
    weeks = store_weeks(frame)
    (lake / "gold").mkdir()
    weeks.select(
        pl.col("week_idx").alias("shop_week"), "store_code", "revenue", "baskets", "units"
    ).write_parquet(lake / "gold/fct_store_week.parquet")
    weeks.select(pl.col("week_idx").alias("shop_week"), "week_idx").unique().write_parquet(
        lake / "gold/dim_date.parquet"
    )

    code = cli.main(
        [
            "--local-root",
            str(lake),
            "risk",
            "run",
            "--top-k",
            "3",
            "--work-dir",
            str(tmp_path / "w"),
        ]
    )

    assert code == 0
    assert "# Revenue risk report" in capsys.readouterr().out
    assert store.exists("risk/report.md")


def test_app_export_writes_a_snapshot_the_dashboard_can_open(tmp_path):
    from app_data import write_lake
    from demandpulse.app.snapshot import Snapshot

    lake = tmp_path / "lake"
    write_lake(lake)
    out = tmp_path / "snapshot"

    assert cli.main(["--local-root", str(lake), "app", "export", "--out", str(out)]) == 0

    assert Snapshot(out).has("store_week")


def test_sources_lists_every_year_with_the_attribution(capsys):
    assert cli.main(["sources"]) == 0
    out = capsys.readouterr().out
    assert "Iowa Department of Revenue" in out
    assert "CC BY 4.0" in out
    assert "2026  dataset 1263  https://idh-be.iowa.gov/api/v1/datasets/1263/rows.csv" in out


@pytest.fixture
def iowa_cli(tmp_path, monkeypatch):
    """A registry with 2026 (plus this calendar year, so the current-year check passes), a fake
    Hub serving 2026, and a lake directory."""
    years = sorted({2026, datetime.date.today().year})
    body = "license: CC BY 4.0\nattribution: Iowa Department of Revenue\nyears:\n" + "".join(
        f"  - {{year: {y}, dataset_id: {1263 + y - 2026}}}\n" for y in years
    )
    registry = tmp_path / "sources.yaml"
    registry.write_text(body)
    fake = FakeHub()
    fake.publish(standard_year())
    monkeypatch.setattr("demandpulse.ingest.hub.http_open", fake)
    lake = tmp_path / "lake"

    def run(*args):
        return cli.main(["--sources-file", str(registry), "--local-root", str(lake), *args])

    return run, lake, fake


def test_ingest_copies_the_selected_year_into_bronze(iowa_cli):
    run, lake, fake = iowa_cli
    assert run("ingest", "--years", "2026") == 0
    assert (lake / "bronze/iowa/_manifests/2026.json").exists()
    assert run("ingest", "--years", "2026") == 0
    assert len(fake.downloads()) == 1


def test_ingest_refuses_a_known_issue_year_unless_overridden(tmp_path, capsys):
    registry = tmp_path / "sources.yaml"
    registry.write_text(
        "license: CC BY 4.0\nattribution: x\nyears:\n"
        '  - {year: 2026, dataset_id: 1263, known_issue: "truncated file"}\n'
    )
    args = ["--sources-file", str(registry), "--local-root", str(tmp_path / "lake")]
    assert cli.main([*args, "ingest", "--years", "2026"]) == 2
    assert "truncated file" in capsys.readouterr().err


def test_silver_builds_after_ingest(iowa_cli):
    run, lake, _ = iowa_cli
    assert run("ingest", "--years", "2026") == 0
    assert run("silver", "--years", "2026") == 0
    assert (lake / "silver/iowa/_manifests/2026.json").exists()
    assert run("silver", "--years", "2026", "--force") == 0


def test_run_ingests_builds_and_checks_quality(iowa_cli, capsys):
    run, lake, _ = iowa_cli
    assert run("run", "--years", "2026") == 0
    assert "# Iowa Liquor Sales data quality" in capsys.readouterr().out


def test_quality_fails_on_an_empty_lake(iowa_cli):
    run, _, _ = iowa_cli
    assert run("quality", "--years", "2026") == 1


def test_iowa_demo_builds_a_synthetic_lake_and_its_gold(tmp_path, capsys):
    assert cli.main(["iowa-demo", "--out", str(tmp_path / "demo"), "--stores", "6"]) == 0
    out = capsys.readouterr().out
    assert "All Gold checks passed." in out
    assert "Revenue bridge" in out
    assert (tmp_path / "demo" / "gold" / "iowa" / "_manifest.json").is_file()


def test_iowa_gold_build_is_unchanged_on_a_second_run_and_rebuilds_when_forced(tmp_path, capsys):
    demo = tmp_path / "demo"
    assert cli.main(["iowa-demo", "--out", str(demo), "--stores", "6"]) == 0
    capsys.readouterr()

    assert cli.main(["--local-root", str(demo), "iowa-gold", "build"]) == 0
    assert "Unchanged" in capsys.readouterr().out
    assert cli.main(["--local-root", str(demo), "iowa-gold", "build", "--force"]) == 0
    assert "All Gold checks passed." in capsys.readouterr().out


def test_iowa_gold_build_fails_on_an_empty_lake(tmp_path, capsys):
    assert cli.main(["--local-root", str(tmp_path / "empty"), "iowa-gold", "build"]) == 1
    assert "no Silver years found" in capsys.readouterr().out


def test_iowa_demo_refuses_a_directory_that_already_has_files(tmp_path, capsys):
    lake = tmp_path / "lake"
    (lake / "bronze").mkdir(parents=True)
    (lake / "bronze" / "x.json").write_text("{}")

    assert cli.main(["iowa-demo", "--out", str(lake), "--stores", "6"]) == 1
    assert "not empty" in capsys.readouterr().err
    assert not (lake / "gold").exists()
