"""Opt-in tests against the real Iowa Data Hub. Run with: uv run pytest -m integration

The year test downloads about 0.5 GB into a temporary local lake.
"""

import pytest

from demandpulse.ingest.bronze import ingest_year
from demandpulse.ingest.hub import fetch_info
from demandpulse.ingest.registry import load_registry
from demandpulse.ingest.silver import build_silver_year
from demandpulse.quality import check_year
from demandpulse.storage import LocalStore

pytestmark = pytest.mark.integration


def test_hub_metadata_is_reachable_and_licensed_cc_by():
    info = fetch_info(load_registry().get(2026).dataset_id)
    assert info.num_rows > 1_000_000
    assert "CC BY" in info.license


def test_the_newest_year_flows_through_bronze_silver_and_quality(tmp_path):
    store = LocalStore(tmp_path / "lake")
    source = load_registry().years[-1]

    manifest = ingest_year(source, store)
    built = build_silver_year(source.year, store)
    result = check_year(store, source.year)

    assert manifest.num_rows == built.rows
    assert [c.name for c in result.checks if c.status == "fail"] == []
