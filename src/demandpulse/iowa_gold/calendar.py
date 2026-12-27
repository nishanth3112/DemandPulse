"""Weeks and comparison windows for Iowa Gold.

Weeks run Monday to Sunday (Silver's week_start). Only full weeks are used: Iowa's data starts on
2 January 2020 (a Thursday) and the newest month can end mid-week. A rolling window is compared
with the same weeks 364 days earlier; a calendar year with the year before, when both are fully
published.
"""

from datetime import date, timedelta

import polars as pl

ROLLING = (("last_13w", 13), ("last_52w", 52))
YEAR_DAYS = 364  # 52 weeks, so a rolling window lines up with the same weekdays a year earlier
WINDOW_COLUMNS = ("comparison", "kind", "current_start", "current_end", "previous_start",
                  "previous_end")  # fmt: skip


def first_full_monday(first_day: date) -> date:
    return first_day + timedelta(days=(7 - first_day.weekday()) % 7)


def last_full_sunday(coverage_end: date) -> date:
    return coverage_end - timedelta(days=(coverage_end.weekday() + 1) % 7)


def full_weeks(first_day: date, coverage_end: date) -> pl.DataFrame:
    weeks = pl.date_range(
        first_full_monday(first_day),
        last_full_sunday(coverage_end) - timedelta(days=6),
        interval="1w",
        eager=True,
    ).alias("week_start")
    return pl.DataFrame(weeks).with_columns(
        pl.col("week_start").dt.iso_year().alias("iso_year"),
        pl.col("week_start").dt.week().alias("iso_week"),
    )


def comparison_windows(years: list[int], first_day: date, coverage_end: date) -> pl.DataFrame:
    end = last_full_sunday(coverage_end)
    rows: list[tuple] = []
    for name, weeks in ROLLING:
        start = end - timedelta(weeks=weeks) + timedelta(days=1)
        previous_start, previous_end = (
            start - timedelta(days=YEAR_DAYS),
            end - timedelta(days=YEAR_DAYS),
        )
        if previous_start >= first_day:
            rows.append((name, "rolling", start, end, previous_start, previous_end))
    for year in sorted(years):
        if year - 1 in years and date(year, 12, 31) <= coverage_end:
            rows.append((f"year_{year}", "calendar", date(year, 1, 1), date(year, 12, 31),
                         date(year - 1, 1, 1), date(year - 1, 12, 31)))  # fmt: skip
    schema = {"comparison": pl.String, "kind": pl.String}
    schema |= dict.fromkeys(WINDOW_COLUMNS[2:], pl.Date)
    return pl.DataFrame(rows, schema=schema, orient="row")
