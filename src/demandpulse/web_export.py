"""Page-ready JSON for the web dashboard, built from the dashboard snapshot only.

The site is static: it filters, sorts and runs the scenario arithmetic, nothing else, so every
number it shows is shaped here by the same view functions that back the snapshot tests. This reads
the snapshot folder (never the lake) and holds no credentials. Row sets are written as
{"columns": [...], "rows": [[...]]}, which is about half the size of one object per row; floats are
rounded and NaN becomes null so browsers can parse the result. The manifest is written last, so a
folder without one is an unfinished export.
"""

import json
import logging
import math
import re
import shutil
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import polars as pl

from demandpulse.app import forecast_views, risk_views, views
from demandpulse.app.snapshot import Snapshot

logger = logging.getLogger(__name__)

SCHEMA_VERSION = 1
DEFAULT_WEB_DATA_DIR = Path("web/public/data")
MANIFEST = "manifest.json"
STORES_DIR = "stores"
FLOAT_DECIMALS = 6
PAGE_BUDGET_BYTES = 2_500_000
STORE_BUDGET_BYTES = 100_000
SAFE_NAME = re.compile(r"[A-Za-z0-9_-]+")
CLASSIFIERS = (
    ("store", "risk_classifier_store"),
    ("store_category", "risk_classifier_store_category"),
)
RECOMMENDATION_COLUMNS = (
    "model", "origin", "target_def", "rank", "store_code", "store_region", "store_format",
    "forecast_gap", "p_shortfall", "dominant_driver", "evidence",
)  # fmt: skip


def table(frame: pl.DataFrame) -> dict[str, Any]:
    """Columnar form of a frame: dates as ISO strings, floats rounded, NaN as null."""
    out = frame.with_columns(
        [
            pl.when(pl.col(name).is_finite())
            .then(pl.col(name).round(FLOAT_DECIMALS))
            .otherwise(None)
            .alias(name)
            for name, dtype in frame.schema.items()
            if dtype.is_float()
        ]
        + [
            pl.col(name).cast(pl.String)
            for name, dtype in frame.schema.items()
            if dtype.is_temporal()
        ]
    )
    return {"columns": out.columns, "rows": [list(row) for row in out.iter_rows()]}


def _clean(value: Any) -> Any:
    if isinstance(value, dict):
        return {key: _clean(item) for key, item in value.items()}
    if isinstance(value, float):
        return None if not math.isfinite(value) else round(value, FLOAT_DECIMALS)
    return value


def _write(path: Path, payload: Any) -> int:
    text = json.dumps(payload, separators=(",", ":"), allow_nan=False)
    path.write_text(text)
    return len(text.encode())


def _labels(ids: list[str], labels: dict[str, str]) -> list[dict[str, str]]:
    return [{"id": i, "label": labels.get(i, i)} for i in ids]


def _comparisons(snap: Snapshot) -> list[str]:
    present = set(snap.table("dim_comparison")["comparison"])
    return [c for c in views.COMPARISON_LABELS if c in present]


def _runs(snap: Snapshot) -> list[str]:
    return sorted(snap.table("forecast_full_pooled")["run"].unique().to_list())


def _by_store(frame: pl.DataFrame) -> dict[str, pl.DataFrame]:
    parts = frame.partition_by("store_code", as_dict=True)
    return {(key[0] if isinstance(key, tuple) else key): part for key, part in parts.items()}


def risk_scope(snap: Snapshot) -> dict[str, Any]:
    """Targets, models and the origins that have shortfall probabilities (the first two do not)."""
    windows = snap.table("risk_windows_store")
    primary = snap.json("risk_summary").get("primary", "ensemble")
    with_probability = windows.filter(pl.col("model") == primary).drop_nulls("p_shortfall")
    origins = sorted(with_probability["origin"].unique().to_list()) or sorted(
        windows["origin"].unique().to_list()
    )
    return {
        "primary_model": primary,
        "targets": _labels(
            sorted(windows["target_def"].unique().to_list()), risk_views.TARGET_LABELS
        ),
        "origins": origins,
        "models": _labels(sorted(windows["model"].unique().to_list()), risk_views.MODEL_LABELS),
    }


def build_overview(snap: Snapshot) -> dict[str, Any]:
    region = snap.table("mart_region_benchmark")
    variance = snap.table("mart_revenue_variance_region")
    categories = snap.table("mart_category_benchmark")
    mix = snap.table("mart_region_category_mix")
    comparisons = {
        cid: {
            "kpis": _clean(views.network_kpis(region, cid)),
            "bridge": table(views.revenue_bridge(variance, cid)),
            "regions": table(views.region_table(region, cid)),
            "categories": table(views.category_contribution(categories, cid)),
            "mix": table(
                mix.filter(pl.col("comparison") == cid)
                .select("store_region", "prod_code_30", "mix_index")
                .sort("store_region", "prod_code_30")
            ),
        }
        for cid in _comparisons(snap)
    }
    # Summed by region and format so the site can apply those filters without per-store rows.
    weekly = (
        snap.table("store_week")
        .group_by("week_idx", "week_start", "store_region", "store_format")
        .agg(
            pl.col("revenue").sum(),
            pl.col("baskets").sum(),
            pl.col("store_code").n_unique().alias("stores"),
        )
        .sort("week_idx", "store_region", "store_format")
    )
    trading = (
        snap.table("mart_trading_pattern")
        .select("store_format", "shop_weekday", "shop_hour", "revenue_share_of_format")
        .sort("store_format", "shop_weekday", "shop_hour")
    )
    missions = (
        snap.table("mart_basket_mix")
        .group_by("store_format", "basket_dominant_mission", "basket_type")
        .agg(pl.col("revenue").sum())
        .sort("store_format", "basket_dominant_mission", "basket_type")
    )
    return {
        "comparisons": comparisons,
        "weekly": table(weekly),
        "trading": table(trading),
        "missions": table(missions),
    }


def build_stores(snap: Snapshot) -> dict[str, Any]:
    card = snap.table("mart_store_scorecard")
    return {"comparisons": {cid: table(views.scorecard(card, cid)) for cid in _comparisons(snap)}}


def _of_run(snap: Snapshot, run: str, name: str, *columns: str) -> dict[str, Any]:
    frame = snap.table(name).filter(pl.col("run") == run).select("model", *columns)
    return table(frame.sort("model", *columns[:1]))


def build_forecasts(snap: Snapshot) -> dict[str, Any]:
    levels = {name: snap.table(name) for _, name in risk_views.LEVELS if snap.has(name)}
    store_weeks = snap.table("forecast_store_weeks")
    runs = {}
    for run in _runs(snap):
        in_run = store_weeks.filter(pl.col("run") == run)
        ranks = [
            forecast_views.wape_by_store(store_weeks, run, origin, model).select(
                pl.lit(origin, dtype=pl.Int64).alias("origin"),
                pl.lit(model).alias("model"),
                "store_code",
                "wape",
                "bias",
            )
            for origin in sorted(in_run["origin"].unique().to_list())
            for model in sorted(in_run["model"].unique().to_list())
        ]
        runs[run] = {
            "leaderboard": table(
                risk_views.model_leaderboard(snap.table("forecast_full_pooled"), run)
            ),
            "levels": table(risk_views.accuracy_by_level(levels, run)),
            "horizon": _of_run(
                snap, run, "forecast_full_by_horizon", "horizon_bucket", "wape", "bias"
            ),
            "format": _of_run(snap, run, "forecast_full_by_format", "store_format", "wape", "bias"),
            "origin": _of_run(snap, run, "forecast_full_by_origin", "origin", "wape", "bias"),
            "vs_baseline": _of_run(
                snap,
                run,
                "forecast_full_vs_baseline",
                "baseline",
                "improvement",
                "ci_low",
                "ci_high",
                "win_rate",
                "distinguishable",
            ),  # fmt: skip
            "network": table(
                snap.table("forecast_network_weeks")
                .filter(pl.col("run") == run)
                .select("model", "origin", "week_idx", "week_start", "actual", "forecast")
                .sort("model", "origin", "week_idx")
            ),
            "store_ranks": table(pl.concat(ranks)),
        }
    return {"runs": runs}


def build_risk(snap: Snapshot, scope: dict[str, Any]) -> dict[str, Any]:
    windows = snap.table("risk_windows_store")
    stores = snap.table("dim_store")
    targets: dict[str, Any] = {}
    for target in (t["id"] for t in scope["targets"]):
        origins: dict[str, Any] = {}
        for origin in scope["origins"]:
            models: dict[str, Any] = {}
            for model in (m["id"] for m in scope["models"]):
                ranked = risk_views.risk_table(windows, stores, model, origin, target)
                if ranked.height:
                    models[model] = {
                        "headline": _clean(risk_views.risk_headline(ranked)),
                        "stores": table(ranked),
                    }
            origins[str(origin)] = {"models": models}
        targets[target] = {"origins": origins}

    summaries = [
        snap.table("risk_ranking_summary_store").with_columns(pl.lit("store").alias("grain"))
    ]
    if snap.has("risk_ranking_summary_store_category"):
        summaries.append(
            snap.table("risk_ranking_summary_store_category").with_columns(
                pl.lit("store x category").alias("grain")
            )
        )
    ranking = (
        pl.concat(summaries, how="diagonal_relaxed")
        .filter(pl.col("precision").is_not_null())
        .with_columns(
            pl.col("model").replace(risk_views.MODEL_LABELS).alias("model_label"),
            pl.col("score").replace(risk_views.SCORE_LABELS).alias("score_label"),
        )
        .sort("grain", "target_def", "k_fraction", "model", "score")
    )

    classifier: dict[str, Any] = {}
    for grain, name in CLASSIFIERS:
        try:
            document = snap.json(name)
        except KeyError:
            continue
        if "skipped" in document:
            classifier[grain] = {"skipped": document["skipped"]}
            continue
        classifier[grain] = {}
        for target in (t["id"] for t in scope["targets"]):
            if target in document:
                metrics = risk_views.classifier_metrics(document, target)
                classifier[grain][target] = {
                    "metrics": _clean(metrics),
                    "verdict": risk_views.classifier_verdict(metrics),
                }

    recommendations = (
        table(
            snap.table("risk_recommendations")
            .select(RECOMMENDATION_COLUMNS)
            .sort("target_def", "rank")
        )
        if snap.has("risk_recommendations")
        else None
    )
    return {
        "targets": targets,
        "ranking": table(ranking),
        "classifier": classifier,
        "recommendations": recommendations,
    }


def retention_table(cohort: pl.DataFrame) -> pl.DataFrame:
    """Retention by cohort and full period; a full period nobody came back in reads 0, not n/a."""
    # The last period is cut short by the end of the data, which makes its retention look low.
    full = cohort.filter(pl.col("weeks_in_period") == cohort["weeks_in_period"].max())
    keys = ["cohort_period", "periods_since_first"]
    grid = (
        cohort.select("cohort_period", "cohort_customers", "is_baseline_cohort")
        .unique()
        .join(full.select("period_idx").unique(), how="cross")
        .filter(pl.col("period_idx") >= pl.col("cohort_period"))
        .with_columns((pl.col("period_idx") - pl.col("cohort_period")).alias("periods_since_first"))
    )
    return (
        grid.join(full.select(*keys, "retention_rate"), on=keys, how="left")
        .with_columns(pl.col("retention_rate").fill_null(0.0))
        .select(*keys, "retention_rate", "cohort_customers", "is_baseline_cohort")
        .sort(keys)
    )


def build_customers(snap: Snapshot) -> dict[str, Any]:
    return {
        "segments": table(views.segment_table(snap.table("mart_rfm_segment_summary"))),
        "retention": table(retention_table(snap.table("mart_customer_cohort"))),
        "coverage": _clean(views.loyalty_coverage(snap.table("store_week"))),
    }


def build_store_files(snap: Snapshot) -> dict[str, dict[str, Any]]:
    weekly = snap.table("store_week").select(
        "store_code", "week_idx", "week_start", "revenue", "baskets", "units"
    )
    card = snap.table("mart_store_scorecard")
    drivers = snap.table("mart_revenue_variance_store").select(
        "store_code", "comparison", "base_revenue", "current_revenue",
        *[column for column, _ in views.BRIDGE_STEPS],
    )  # fmt: skip
    forecasts = snap.table("forecast_store_weeks").select(
        "store_code", "run", "model", "origin", "week_idx", "week_start", "actual", "forecast"
    )
    risk = snap.table("risk_windows_store").select(
        "store_code", "model", "origin", "target_def", "target", "forecast", "forecast_shortfall",
        "relative_gap", "p_shortfall", "realised_miss",
    )  # fmt: skip
    sort_keys = {
        "weekly": ["week_idx"],
        "scorecard": ["comparison"],
        "drivers": ["comparison"],
        "forecasts": ["run", "model", "origin", "week_idx"],
        "risk": ["model", "origin", "target_def"],
    }
    frames = {
        "weekly": weekly,
        "scorecard": card,
        "drivers": drivers,
        "forecasts": forecasts,
        "risk": risk,
    }
    parts = {name: (frame, _by_store(frame)) for name, frame in frames.items()}
    files = {}
    for profile in snap.table("dim_store").to_dicts():
        code = profile["store_code"]
        if not SAFE_NAME.fullmatch(code):
            raise ValueError(f"Store code {code!r} is not safe to use as a file name")
        files[code] = {"profile": _clean(profile)}
        for name, (frame, by_store) in parts.items():
            part = by_store.get(code, frame.clear())
            files[code][name] = table(part.drop("store_code").sort(sort_keys[name]))
    return files


def over_budget(
    page_sizes: dict[str, int],
    store_sizes: dict[str, int],
    page_budget: int = PAGE_BUDGET_BYTES,
    store_budget: int = STORE_BUDGET_BYTES,
) -> list[str]:
    problems = [
        f"{name} is {size} bytes (budget {page_budget})"
        for name, size in page_sizes.items()
        if size > page_budget
    ]
    problems += [
        f"stores/{code}.json is {size} bytes (budget {store_budget})"
        for code, size in store_sizes.items()
        if size > store_budget
    ]
    return problems


def build_manifest(
    snap: Snapshot, scope: dict[str, Any], page_sizes: dict[str, int], store_count: int
) -> dict[str, Any]:
    dates = snap.table("dim_date")
    stores = snap.table("dim_store")
    windows = snap.table("dim_comparison")
    network = snap.table("forecast_network_weeks")
    return {
        "schema_version": SCHEMA_VERSION,
        "snapshot_created_at": snap.manifest["created_at"],
        "exported_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "synthetic": bool(snap.manifest.get("synthetic", False)),
        "weeks": {
            "count": dates.height,
            "first": str(dates["week_start"].min()),
            "last": str(dates["week_start"].max()),
        },
        "stores": table(
            stores.select("store_code", "store_region", "store_format", "lifecycle").sort(
                "store_code"
            )
        ),
        "regions": sorted(stores["store_region"].unique().to_list()),
        "formats": sorted(stores["store_format"].unique().to_list()),
        "comparisons": [
            {"id": cid, "label": views.COMPARISON_LABELS[cid]}
            | windows.filter(pl.col("comparison") == cid)
            .select("current_from", "current_to", "base_from", "base_to")
            .row(0, named=True)
            for cid in _comparisons(snap)
        ],
        "runs": [
            {
                "id": run,
                "origins": sorted(
                    network.filter(pl.col("run") == run)["origin"].unique().to_list()
                ),
            }
            for run in _runs(snap)
        ],
        "models": _labels(
            sorted(snap.table("forecast_full_pooled")["model"].unique().to_list()),
            risk_views.MODEL_LABELS,
        ),
        "risk": scope,
        "files": page_sizes,
        "store_files": store_count,
    }


def export_web(snapshot_dir: Path, out_dir: Path) -> dict[str, Any]:
    """Write every page file, one file per store and, last, the manifest; return the manifest."""
    snap = Snapshot(snapshot_dir)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / MANIFEST).unlink(missing_ok=True)
    # A folder used for a real-data export must not leak those store files into a demo export.
    shutil.rmtree(out_dir / STORES_DIR, ignore_errors=True)
    scope = risk_scope(snap)
    pages = {
        "overview": build_overview(snap),
        "stores": build_stores(snap),
        "forecasts": build_forecasts(snap),
        "risk": build_risk(snap, scope),
        "customers": build_customers(snap),
    }
    page_sizes = {
        f"{name}.json": _write(out_dir / f"{name}.json", payload) for name, payload in pages.items()
    }
    (out_dir / STORES_DIR).mkdir()
    store_sizes = {
        code: _write(out_dir / STORES_DIR / f"{code}.json", payload)
        for code, payload in build_store_files(snap).items()
    }
    for problem in over_budget(page_sizes, store_sizes):
        logger.warning("web export over budget: %s", problem)
    manifest = build_manifest(snap, scope, page_sizes, len(store_sizes))
    _write(out_dir / MANIFEST, manifest)
    return manifest
