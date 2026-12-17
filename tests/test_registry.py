from datetime import date

import pytest

from demandpulse.ingest.registry import DEFAULT_REGISTRY, load_registry, missing_current_year


def write(tmp_path, body):
    path = tmp_path / "sources.yaml"
    path.write_text(body)
    return path


BODY = """license: CC BY 4.0
attribution: "Iowa Department of Revenue"
years:
  - {year: 2026, dataset_id: 1263}
  - {year: 2025, dataset_id: 1262, known_issue: "truncated"}
"""


def test_the_repo_registry_lists_2020_to_2026_with_attribution():
    registry = load_registry(DEFAULT_REGISTRY)
    assert [s.year for s in registry.years] == list(range(2020, 2027))
    assert registry.get(2026).dataset_id == 1263
    assert registry.license == "CC BY 4.0"
    assert "Iowa Department of Revenue" in registry.attribution


def test_select_sorts_and_rejects_unknown_years(tmp_path):
    registry = load_registry(write(tmp_path, BODY))
    assert [s.year for s in registry.select(None)] == [2025, 2026]
    assert registry.select({2025})[0].known_issue == "truncated"
    with pytest.raises(KeyError, match="Unknown year 2019. Available: 2025, 2026"):
        registry.select({2019})


def test_duplicate_years_are_refused(tmp_path):
    body = BODY.replace("{year: 2025, dataset_id: 1262", "{year: 2026, dataset_id: 1262")
    with pytest.raises(ValueError, match="Duplicate years"):
        load_registry(write(tmp_path, body))


def test_missing_current_year_is_reported_except_in_january(tmp_path):
    registry = load_registry(write(tmp_path, BODY))
    assert missing_current_year(registry, date(2026, 12, 17)) is None
    assert missing_current_year(registry, date(2027, 1, 10)) is None
    assert "no dataset for 2027" in missing_current_year(registry, date(2027, 2, 10))
