import argparse
import datetime as dt
import json
import logging
import os
import sys
import tempfile
from collections.abc import Sequence
from importlib.metadata import version
from pathlib import Path

from demandpulse.app.export import export_snapshot
from demandpulse.app.snapshot import DEFAULT_APP_DIR
from demandpulse.config import Settings
from demandpulse.demo import MIN_WEEKS, render_benchmark, render_timings, run_demo
from demandpulse.forecasting.panel import ORIGINS, build_panel
from demandpulse.forecasting.runner import (
    ALL_MODELS,
    combine_run,
    load_inputs,
    prepare_subset,
    run_model,
    save_inputs,
    save_run,
    write_report,
)
from demandpulse.ingest.bronze import ingest_years
from demandpulse.ingest.hub import rows_url
from demandpulse.ingest.registry import DEFAULT_REGISTRY, load_registry, missing_current_year
from demandpulse.ingest.silver import build_silver_years
from demandpulse.ingest.synthetic import write_synthetic_lake
from demandpulse.iowa_gold.build import build_iowa_gold
from demandpulse.logging_setup import FORMAT_ENV, LEVEL_ENV, LOG_FORMATS, configure_logging, timed
from demandpulse.quality import run_quality
from demandpulse.risk.runner import PRIMARY_MODEL, TOP_K, load_store_weeks, run_risk
from demandpulse.storage import LocalStore, open_store
from demandpulse.tableau import DEFAULT_TABLEAU_DIR, export_tableau
from demandpulse.warehouse.build import STEPS, GoldConfig, build_gold
from demandpulse.warehouse.checks import CheckOutcome, run_checks
from demandpulse.web_export import DEFAULT_WEB_DATA_DIR, export_web

logger = logging.getLogger("demandpulse.cli")


def _sizes(value: str) -> list[int]:
    sizes = [int(part) for part in value.split(",") if part.strip()]
    if not sizes or min(sizes) < 1:
        raise argparse.ArgumentTypeError("need one or more positive store counts")
    return sizes


def _years(value: str) -> set[int]:
    return {int(part) for part in value.split(",") if part.strip()}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="demandpulse")
    parser.add_argument(
        "--version", action="version", version=f"demandpulse {version('demandpulse')}"
    )
    parser.add_argument("--local-root", type=Path, help="write to this directory instead of S3")
    parser.add_argument("--sources-file", type=Path, default=DEFAULT_REGISTRY)
    parser.add_argument("--log-level", default=os.environ.get(LEVEL_ENV, "INFO"))
    parser.add_argument(
        "--log-format",
        choices=LOG_FORMATS,
        default=os.environ.get(FORMAT_ENV, "text"),
        help="text, or one JSON object per line on stderr",
    )
    parser.add_argument(
        "--allow-known-issue",
        action="store_true",
        help="process a source the registry marks as defective",
    )
    commands = parser.add_subparsers(dest="command", required=True)

    commands.add_parser("sources", help="list the Iowa Liquor Sales datasets by year")
    ingest = commands.add_parser(
        "ingest", help="copy each year's Iowa zip from the Hub into Bronze when Iowa changed it"
    )
    ingest.add_argument("--years", type=_years, help="comma-separated years (default: all)")
    ingest.add_argument(
        "--full-refresh", action="store_true", help="download even if Iowa reports no change"
    )

    silver = commands.add_parser("silver", help="build Silver Parquet from each year's Bronze zip")
    silver.add_argument("--years", type=_years, help="comma-separated years (default: all)")
    silver.add_argument("--force", action="store_true", help="rebuild even if Bronze is unchanged")
    quality = commands.add_parser("quality", help="check each Silver year against Iowa's row count")
    quality.add_argument("--years", type=_years, help="comma-separated years (default: all)")
    run = commands.add_parser("run", help="ingest, build Silver and check quality")
    run.add_argument("--years", type=_years, help="comma-separated years (default: all)")
    run.add_argument(
        "--full-refresh", action="store_true", help="download even if Iowa reports no change"
    )

    gold = commands.add_parser("gold", help="build or validate the Gold analytics marts")
    gold_commands = gold.add_subparsers(dest="gold_command", required=True)
    for name, help_text in {
        "build": "build Gold marts with DuckDB, then validate them",
        "validate": "run validation checks against the built Gold marts",
    }.items():
        sub = gold_commands.add_parser(name, help=help_text)
        sub.add_argument("--source-glob", default="full-part-*", help="Silver sources to read")
        sub.add_argument("--window-weeks", type=int, default=13)
        sub.add_argument("--year-weeks", type=int, default=52)
        sub.add_argument("--work-dir", type=Path, default=Path("data/work"))
        sub.add_argument("--memory-limit", default="8GB")
        sub.add_argument("--threads", type=int, default=8)
        if name == "build":
            sub.add_argument("--resume", action="store_true", help="reuse tables in the scratch DB")
            sub.add_argument(
                "--only", help=f"comma-separated steps: {', '.join(s.name for s in STEPS)}"
            )
            sub.add_argument("--no-validate", action="store_true")

    forecast = commands.add_parser("forecast", help="forecasting panel, backtests and reports")
    forecast_commands = forecast.add_subparsers(dest="forecast_command", required=True)
    prepare = forecast_commands.add_parser(
        "prepare", help="build the weekly panel and representative subset from Gold"
    )
    prepare.add_argument("--source-glob", default="full-part-*")
    prepare.add_argument("--work-dir", type=Path, default=Path("data/work"))
    backtest = forecast_commands.add_parser("backtest", help="run models over the shared backtest")
    backtest.add_argument(
        "models", nargs="+", help=f"model names or 'all': {', '.join(ALL_MODELS)}"
    )
    backtest.add_argument("--run", default="default")
    backtest.add_argument(
        "--origins", help=f"comma-separated, default {','.join(map(str, ORIGINS))}"
    )
    backtest.add_argument("--workers", type=int, default=8)
    backtest.add_argument("--options", default="{}", help="JSON options for neuralprophet/greykite")
    combine = forecast_commands.add_parser(
        "combine", help="save an equal-weight average of models already in a run"
    )
    combine.add_argument("name")
    combine.add_argument("components", nargs="+")
    combine.add_argument("--run", default="default")
    combine.add_argument("--note", default="")
    report = forecast_commands.add_parser("report", help="write the model comparison report")
    report.add_argument("--run", default="default")
    report.add_argument(
        "--origins", help=f"origins in the run, default {','.join(map(str, ORIGINS))}"
    )

    demo = commands.add_parser(
        "demo", help="build a synthetic lake, run every stage and a dashboard snapshot, no AWS"
    )
    demo.add_argument("--out", type=Path, default=Path("data/demo"))
    demo.add_argument("--stores", type=int, default=40)
    demo.add_argument("--seed", type=int, default=7)
    bench = commands.add_parser("benchmark", help="time every pipeline stage on synthetic data")
    bench.add_argument(
        "--stores", type=_sizes, default=[20, 40, 80], help="comma-separated store counts"
    )
    bench.add_argument("--seed", type=int, default=7)

    app = commands.add_parser("app", help="dashboard data snapshot")
    app_commands = app.add_subparsers(dest="app_command", required=True)
    export = app_commands.add_parser(
        "export", help="copy the small marts and risk outputs the dashboard reads out of the lake"
    )
    export.add_argument("--out", type=Path, default=DEFAULT_APP_DIR)

    tableau = commands.add_parser("tableau", help="CSV files for a Tableau Public workbook")
    tableau_commands = tableau.add_subparsers(dest="tableau_command", required=True)
    tableau_export = tableau_commands.add_parser(
        "export", help="write tidy CSVs and a data dictionary from the dashboard snapshot"
    )
    tableau_export.add_argument("--snapshot", type=Path, default=DEFAULT_APP_DIR)
    tableau_export.add_argument("--out", type=Path, default=DEFAULT_TABLEAU_DIR)
    web = commands.add_parser("web", help="JSON data for the web dashboard")
    web_commands = web.add_subparsers(dest="web_command", required=True)
    web_export_parser = web_commands.add_parser(
        "export", help="write page-ready JSON for the web dashboard from the dashboard snapshot"
    )
    web_export_parser.add_argument("--snapshot", type=Path, default=DEFAULT_APP_DIR)
    web_export_parser.add_argument("--out", type=Path, default=DEFAULT_WEB_DATA_DIR)

    risk = commands.add_parser("risk", help="revenue-risk ranking, classifier and report")
    risk_commands = risk.add_subparsers(dest="risk_command", required=True)
    risk_run = risk_commands.add_parser(
        "run", help="score forecasts against targets and write the risk outputs and report"
    )
    risk_run.add_argument(
        "--forecast-run",
        action="append",
        dest="forecast_runs",
        help="forecast run to read, repeatable (default: main and robustness)",
    )
    risk_run.add_argument("--primary-model", default=PRIMARY_MODEL)
    risk_run.add_argument("--top-k", type=int, default=TOP_K)
    risk_run.add_argument("--source-glob", default="full-part-*")
    risk_run.add_argument("--work-dir", type=Path, default=Path("data/work"))
    iowa_gold = commands.add_parser("iowa-gold", help="Iowa Gold marts built from Silver")
    iowa_gold_commands = iowa_gold.add_subparsers(dest="iowa_gold_command", required=True)
    iowa_build = iowa_gold_commands.add_parser(
        "build", help="build, check and publish Iowa Gold when Silver changed"
    )
    iowa_build.add_argument(
        "--force", action="store_true", help="rebuild even if Silver is unchanged"
    )
    iowa_demo = commands.add_parser(
        "iowa-demo",
        help="write a synthetic Iowa lake and build its Gold (no network, no real data)",
    )
    iowa_demo.add_argument("--out", type=Path, required=True)
    iowa_demo.add_argument("--stores", type=int, default=30)
    return parser


def _gold_config(args: argparse.Namespace, settings: Settings) -> GoldConfig:
    return GoldConfig(
        lake_root=settings.storage_root,
        source_glob=args.source_glob,
        window_weeks=getattr(args, "window_weeks", 13),
        year_weeks=getattr(args, "year_weeks", 52),
        aws_profile=settings.aws_profile if settings.s3_bucket else None,
        aws_region=settings.aws_region,
        work_dir=args.work_dir,
        memory_limit=getattr(args, "memory_limit", "8GB"),
        threads=getattr(args, "threads", 8),
        resume=getattr(args, "resume", False),
    )


def _print_outcomes(outcomes: list[CheckOutcome]) -> bool:
    for outcome in outcomes:
        status = "PASS" if outcome.passed else "FAIL"
        detail = f"  {outcome.error}" if outcome.error else ""
        print(f"{status}  {outcome.name}  violations={outcome.violations}{detail}")
    passed = sum(o.passed for o in outcomes)
    print(f"{passed}/{len(outcomes)} checks passed")
    return passed == len(outcomes)


def _run_lake(args: argparse.Namespace) -> int:
    registry = load_registry(args.sources_file)
    sources = registry.select(args.years)
    blocked = [s for s in sources if s.known_issue]
    if blocked and not args.allow_known_issue:
        for source in blocked:
            print(f"Refusing {source.year}: {source.known_issue}", file=sys.stderr)
        return 2
    store = open_store(_settings(args))
    ok = True
    if args.command in {"ingest", "run"}:
        if message := missing_current_year(registry, dt.date.today()):
            print(message, file=sys.stderr)
            return 2
        report = ingest_years(sources, store, full_refresh=args.full_refresh)
        logger.info(
            "bronze: %d downloaded, %d unchanged, %d failed",
            len(report.downloaded),
            len(report.unchanged),
            len(report.failed),
        )
        ok &= report.ok
    if args.command in {"silver", "run"}:
        built = build_silver_years(
            [s.year for s in sources], store, force=getattr(args, "force", False)
        )
        logger.info(
            "silver: %d built, %d unchanged, %d failed",
            len(built.built),
            len(built.unchanged),
            len(built.failed),
        )
        ok &= built.ok
    if args.command in {"quality", "run"}:
        quality = run_quality([s.year for s in sources], store)
        print(quality.to_markdown())
        ok &= quality.ok
    return 0 if ok else 1


def _run_gold(args: argparse.Namespace) -> int:
    config = _gold_config(args, _settings(args))
    ok = True
    if args.gold_command == "build":
        only = set(args.only.split(",")) if args.only else None
        result = build_gold(config, only=only)
        for table, rows in result.tables.items():
            logger.info("gold table %s: %s rows", table, f"{rows:,}")
        if args.no_validate:
            return 0
    ok &= _print_outcomes(run_checks(config))
    return 0 if ok else 1


def _run_forecast(args: argparse.Namespace) -> int:
    settings = _settings(args)
    store = open_store(settings)
    if args.forecast_command == "prepare":
        panel = build_panel(_gold_config(args, settings))
        subset = prepare_subset(panel)
        save_inputs(store, panel, subset)
        logger.info(
            "saved panel (%d rows) and subset (%d series)", panel.height, subset.series.height
        )
        return 0

    panel, subset = load_inputs(store)
    if args.forecast_command == "backtest":
        names = list(ALL_MODELS) if args.models == ["all"] else args.models
        origins = tuple(int(o) for o in args.origins.split(",")) if args.origins else None
        for name in names:
            model_run = run_model(
                name,
                panel,
                subset,
                origins=origins,
                workers=args.workers,
                options=json.loads(args.options),
            )
            save_run(store, args.run, model_run)
            logger.info("saved %s (%s scope) to run %s", name, model_run.scope, args.run)
        return 0

    if args.forecast_command == "combine":
        combined = combine_run(store, args.run, args.name, args.components, args.note)
        save_run(store, args.run, combined)
        logger.info("saved %s (average of %s)", args.name, ", ".join(args.components))
        return 0

    origins = tuple(int(o) for o in args.origins.split(",")) if args.origins else ORIGINS
    text, _ = write_report(store, args.run, panel, subset, origins)
    print(text)
    return 0


def _run_demo(args: argparse.Namespace) -> int:
    if args.out.exists() and any(args.out.iterdir()):
        print(
            f"{args.out} already has files. Pick a new --out directory, or delete it first.",
            file=sys.stderr,
        )
        return 2
    result = run_demo(args.out, stores=args.stores, seed=args.seed)
    print(render_timings(result))
    print(f"\nOpen the web dashboard on this synthetic data:\n{_web_steps(result.app_dir)}")
    return 0


def _web_steps(app_dir: Path) -> str:
    return (
        f"  uv run demandpulse web export --snapshot {app_dir} --out web/public/data\n"
        "  cd web && npm ci && npm run dev"
    )


def _run_benchmark(args: argparse.Namespace) -> int:
    results = []
    for stores in args.stores:
        with tempfile.TemporaryDirectory(prefix="demandpulse-bench-") as scratch:
            results.append(run_demo(Path(scratch), stores=stores, seed=args.seed))
    print(render_benchmark(results))
    print(
        f"\nSynthetic data, {MIN_WEEKS} weeks, one machine, one run each. These are timings of "
        "this code on invented data, not of the real 307M-row dataset."
    )
    return 0


def _run_app(args: argparse.Namespace) -> int:
    manifest = export_snapshot(open_store(_settings(args)), args.out)
    rows = sum(manifest["tables"].values())
    logger.info(
        "exported %d tables (%s rows) to %s", len(manifest["tables"]), f"{rows:,}", args.out
    )
    return 0


def _run_tableau(args: argparse.Namespace) -> int:
    manifest = export_tableau(args.snapshot, args.out)
    rows = sum(manifest["tables"].values())
    logger.info(
        "exported %d tables (%s rows) to %s", len(manifest["tables"]), f"{rows:,}", args.out
    )
    return 0


def _run_web(args: argparse.Namespace) -> int:
    manifest = export_web(args.snapshot, args.out)
    logger.info(
        "exported %d page files and %d store files to %s",
        len(manifest["files"]),
        manifest["store_files"],
        args.out,
    )
    return 0


def _run_risk(args: argparse.Namespace) -> int:
    settings = _settings(args)
    store = open_store(settings)
    panel, _ = load_inputs(store)
    store_weeks = load_store_weeks(_gold_config(args, settings))
    text, _ = run_risk(
        store,
        panel,
        store_weeks,
        runs=args.forecast_runs or ["main", "robustness"],
        primary=args.primary_model,
        top_k=args.top_k,
    )
    print(text)
    return 0


def _settings(args: argparse.Namespace) -> Settings:
    settings = Settings.from_env()
    if args.local_root:
        # An explicit flag beats the environment, so drop any bucket from env.
        return Settings(
            aws_profile=settings.aws_profile,
            aws_region=settings.aws_region,
            local_data_root=args.local_root,
        )
    return settings


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    configure_logging(args.log_level.upper(), args.log_format)
    with timed(logger, f"command {args.command}"):
        return _dispatch(args)


def _dispatch(args: argparse.Namespace) -> int:
    if args.command == "sources":
        registry = load_registry(args.sources_file)
        print(f"{registry.attribution} ({registry.license})")
        for source in registry.years:
            flag = f"  [KNOWN ISSUE] {source.known_issue}" if source.known_issue else ""
            url = rows_url(source.dataset_id)
            print(f"{source.year}  dataset {source.dataset_id}  {url}{flag}")
        return 0
    if args.command in {"ingest", "silver", "quality", "run"}:
        return _run_lake(args)
    if args.command == "gold":
        return _run_gold(args)
    if args.command == "forecast":
        return _run_forecast(args)
    if args.command == "risk":
        return _run_risk(args)
    if args.command == "app":
        return _run_app(args)
    if args.command == "tableau":
        return _run_tableau(args)
    if args.command == "web":
        return _run_web(args)
    if args.command == "demo":
        return _run_demo(args)
    if args.command == "benchmark":
        return _run_benchmark(args)
    if args.command == "iowa-gold":
        settings = _settings(args)
        report = build_iowa_gold(settings, open_store(settings), force=args.force)
        print(report.to_markdown())
        return 0 if report.ok else 1
    if args.command == "iowa-demo":
        # Writing into a real lake would mix invented years with real Bronze and Silver.
        if args.out.exists() and any(args.out.iterdir()):
            print(
                f"{args.out} is not empty; iowa-demo writes invented data and only into an "
                "empty or new directory",
                file=sys.stderr,
            )
            return 1
        store = LocalStore(args.out)
        if not write_synthetic_lake(store, stores=args.stores).ok:
            return 1
        report = build_iowa_gold(Settings(local_data_root=args.out), store)
        print(report.to_markdown())
        return 0 if report.ok else 1

    raise AssertionError(f"unhandled command {args.command}")


if __name__ == "__main__":
    sys.exit(main())
