"""The Iowa Liquor Sales datasets the pipeline reads, one per year (config/sources.yaml)."""

from datetime import date
from pathlib import Path

import yaml
from pydantic import BaseModel, ConfigDict

DEFAULT_REGISTRY = Path(__file__).resolve().parents[3] / "config" / "sources.yaml"


class YearSource(BaseModel):
    model_config = ConfigDict(frozen=True)

    year: int
    dataset_id: int
    known_issue: str | None = None


class Registry(BaseModel):
    model_config = ConfigDict(frozen=True)

    license: str
    attribution: str
    years: tuple[YearSource, ...]

    def get(self, year: int) -> YearSource:
        return self.select({year})[0]

    def select(self, years: set[int] | None) -> list[YearSource]:
        by_year = {source.year: source for source in self.years}
        unknown = sorted((years or set()) - set(by_year))
        if unknown:
            available = ", ".join(str(y) for y in sorted(by_year))
            raise KeyError(f"Unknown year {unknown[0]}. Available: {available}")
        wanted = sorted(by_year) if years is None else sorted(years)
        return [by_year[year] for year in wanted]


def load_registry(path: Path = DEFAULT_REGISTRY) -> Registry:
    registry = Registry.model_validate(yaml.safe_load(path.read_text()))
    years = [source.year for source in registry.years]
    if len(set(years)) != len(years):
        raise ValueError(f"Duplicate years in {path}")
    return registry


def missing_current_year(registry: Registry, today: date) -> str | None:
    """Say so when this year's dataset is not registered. January is exempt: Iowa may not have
    published the new year yet, and December's orders are still landing in last year's dataset."""
    if today.month == 1 or any(source.year == today.year for source in registry.years):
        return None
    return (
        f"config/sources.yaml has no dataset for {today.year}; add its Iowa Data Hub dataset ID "
        "(the number in data.iowa.gov/catalog/dataset/<id>)"
    )
