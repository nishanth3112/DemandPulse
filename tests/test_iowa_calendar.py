from datetime import date

from demandpulse.iowa_gold.calendar import comparison_windows, full_weeks

REAL_YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026]


def window(frame, name):
    row = frame.filter(frame["comparison"] == name).row(0, named=True)
    return row["current_start"], row["current_end"], row["previous_start"], row["previous_end"]


def test_the_real_coverage_gives_two_rolling_windows_and_five_calendar_years():
    # Real data: 2020-01-02 to 2026-11-30 (a Monday, so the last full week ends 2026-11-29).
    frame = comparison_windows(REAL_YEARS, date(2020, 1, 2), date(2026, 11, 30))

    assert frame["comparison"].to_list() == [
        "last_13w", "last_52w", "year_2021", "year_2022", "year_2023", "year_2024", "year_2025",
    ]  # fmt: skip
    assert window(frame, "last_13w") == (
        date(2026, 8, 31),
        date(2026, 11, 29),
        date(2025, 9, 1),
        date(2025, 11, 30),
    )
    assert window(frame, "last_52w") == (
        date(2025, 12, 1),
        date(2026, 11, 29),
        date(2024, 12, 2),
        date(2025, 11, 30),
    )
    assert window(frame, "year_2025") == (
        date(2025, 1, 1),
        date(2025, 12, 31),
        date(2024, 1, 1),
        date(2024, 12, 31),
    )
    assert set(frame["kind"]) == {"rolling", "calendar"}


def test_a_window_without_a_full_previous_period_is_left_out():
    frame = comparison_windows([2025, 2026], date(2025, 3, 5), date(2026, 6, 30))
    assert frame["comparison"].to_list() == ["last_13w"]


def test_full_weeks_drop_the_partial_first_and_last_weeks():
    weeks = full_weeks(date(2020, 1, 2), date(2026, 11, 30))

    assert weeks["week_start"].min() == date(2020, 1, 6)
    assert weeks["week_start"].max() == date(2026, 11, 23)
    assert weeks.height == (date(2026, 11, 23) - date(2020, 1, 6)).days // 7 + 1
    assert weeks.row(0) == (date(2020, 1, 6), 2020, 2)
