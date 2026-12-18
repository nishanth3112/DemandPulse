import http.client
from datetime import date

import pytest

from demandpulse.ingest import hub
from iowa_factory import FakeHub, standard_year


def test_urls_use_the_hub_api():
    assert hub.metadata_url(1263) == "https://idh-be.iowa.gov/api/v1/datasets/1263/"
    assert hub.rows_url(1263) == "https://idh-be.iowa.gov/api/v1/datasets/1263/rows.csv"


def test_fetch_info_reads_row_count_coverage_and_licence():
    fake = FakeHub()
    fake.publish(standard_year())
    info = hub.fetch_info(1263, fake)
    assert info.num_rows == 4
    assert info.coverage_end == date(2026, 11, 30)
    assert info.title == "Iowa Liquor Sales, 2026"
    assert "CC BY" in info.license


def test_http_open_sends_a_user_agent(monkeypatch):
    seen = {}

    def fake_urlopen(request, timeout):
        seen["agent"] = request.get_header("User-agent")
        seen["timeout"] = timeout
        return "response"

    monkeypatch.setattr(hub.urllib.request, "urlopen", fake_urlopen)
    assert hub.http_open("https://example.invalid/x") == "response"
    assert seen == {"agent": hub.USER_AGENT, "timeout": hub.TIMEOUT_SECONDS}


def test_with_retries_retries_then_gives_up():
    attempts, sleeps = [], []

    def flaky():
        attempts.append(1)
        raise OSError("reset")

    with pytest.raises(OSError, match="reset"):
        hub.with_retries(flaky, "x", sleeps.append)
    assert len(attempts) == hub.MAX_ATTEMPTS
    assert sleeps == [2.0, 4.0]


def test_with_retries_retries_a_truncated_download():
    calls, sleeps = [], []

    def truncated_once():
        calls.append(1)
        if len(calls) == 1:
            raise http.client.IncompleteRead(b"")
        return "ok"

    assert hub.with_retries(truncated_once, "x", sleeps.append) == "ok"
    assert sleeps == [2.0]
