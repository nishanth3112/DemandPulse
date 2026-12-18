"""Iowa Data Hub client: dataset metadata and the yearly bulk zip download.

The Hub serves each year as one zip of CSV parts. It sends no length or ETag and ignores Range,
so a file is only ever read whole, as a stream.
"""

import http.client
import json
import logging
import urllib.request
from collections.abc import Callable
from datetime import date, datetime
from typing import BinaryIO

from pydantic import BaseModel, ConfigDict

logger = logging.getLogger(__name__)

HUB_API = "https://idh-be.iowa.gov/api/v1/datasets"
# Cloudflare in front of the Hub answers Python's default user agent with 403.
USER_AGENT = "demandpulse/0.1"
TIMEOUT_SECONDS = 300
MAX_ATTEMPTS = 3
RETRY_BASE_DELAY_SECONDS = 2.0
# IncompleteRead (a chunked body cut off mid-stream) is an HTTPException, not an OSError.
RETRYABLE = (OSError, http.client.HTTPException)

Opener = Callable[[str], BinaryIO]


def metadata_url(dataset_id: int) -> str:
    return f"{HUB_API}/{dataset_id}/"


def rows_url(dataset_id: int) -> str:
    return f"{HUB_API}/{dataset_id}/rows.csv"


def http_open(url: str) -> BinaryIO:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    return urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS)


class DatasetInfo(BaseModel):
    model_config = ConfigDict(frozen=True)

    dataset_id: int
    title: str
    num_rows: int
    coverage_end: date
    last_updated: datetime
    license: str


def fetch_info(dataset_id: int, opener: Opener | None = None) -> DatasetInfo:
    with (opener or http_open)(metadata_url(dataset_id)) as response:
        data = json.load(response)["data"]
    return DatasetInfo(
        dataset_id=data["id"],
        title=data["title"],
        num_rows=data["numRows"],
        coverage_end=datetime.fromisoformat(data["latestDataCoverageDate"]).date(),
        last_updated=datetime.fromisoformat(data["lastUpdated"]),
        license=(data.get("metadata") or {}).get("metadatafield15", ""),
    )


def with_retries[T](fn: Callable[[], T], what: str, sleep: Callable[[float], None]) -> T:
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            return fn()
        except RETRYABLE as err:
            if attempt == MAX_ATTEMPTS:
                raise
            delay = RETRY_BASE_DELAY_SECONDS * 2 ** (attempt - 1)
            logger.warning(
                "%s failed (%s); retry %d/%d in %.0fs", what, err, attempt, MAX_ATTEMPTS, delay
            )
            sleep(delay)
    raise AssertionError("unreachable")
