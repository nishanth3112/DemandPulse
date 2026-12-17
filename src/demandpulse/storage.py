"""Key/value byte storage with local-disk and S3 backends.

Pipeline code only talks to `Store`, so tests and offline work run against a local directory
while real runs write to the private S3 bucket.
"""

import io
import shutil
from pathlib import Path, PurePosixPath
from typing import Any, BinaryIO, Protocol

import boto3
from botocore.exceptions import ClientError

from demandpulse.config import Settings

# The S3 DeleteObjects API accepts at most 1000 keys per request.
S3_DELETE_BATCH = 1000
# Copy and read in 8 MB blocks: big enough to keep S3 round trips few, small enough for memory.
IO_BLOCK = 8 * 1024 * 1024


class Store(Protocol):
    def exists(self, key: str) -> bool: ...
    def read_bytes(self, key: str) -> bytes: ...
    def write_bytes(self, key: str, data: bytes) -> None: ...
    def write_fileobj(self, key: str, fileobj: BinaryIO) -> None: ...
    def open_binary(self, key: str) -> BinaryIO: ...
    def list_keys(self, prefix: str = "") -> list[str]: ...
    def delete_prefix(self, prefix: str) -> int: ...


def _validate_key(key: str) -> str:
    path = PurePosixPath(key)
    if not key or path.is_absolute() or ".." in path.parts:
        raise ValueError(f"Invalid storage key: {key!r}")
    return key


class LocalStore:
    def __init__(self, root: Path) -> None:
        self.root = Path(root)

    def _path(self, key: str) -> Path:
        return self.root / _validate_key(key)

    def exists(self, key: str) -> bool:
        return self._path(key).is_file()

    def read_bytes(self, key: str) -> bytes:
        return self._path(key).read_bytes()

    def write_bytes(self, key: str, data: bytes) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        # Write-then-rename so an interrupted run never leaves a half-written object.
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_bytes(data)
        tmp.replace(path)

    def write_fileobj(self, key: str, fileobj: BinaryIO) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(path.name + ".tmp")
        with tmp.open("wb") as out:
            shutil.copyfileobj(fileobj, out, IO_BLOCK)
        tmp.replace(path)

    def open_binary(self, key: str) -> BinaryIO:
        return self._path(key).open("rb")

    def list_keys(self, prefix: str = "") -> list[str]:
        if not self.root.exists():
            return []
        keys = (p.relative_to(self.root).as_posix() for p in self.root.rglob("*") if p.is_file())
        return sorted(k for k in keys if k.startswith(prefix) and not k.endswith(".tmp"))

    def delete_prefix(self, prefix: str) -> int:
        removed = 0
        for key in self.list_keys(prefix):
            self._path(key).unlink()
            removed += 1
        return removed


class _S3RangeReader(io.RawIOBase):
    """A seekable read-only view of one S3 object, fetched with ranged GETs."""

    def __init__(self, client: Any, bucket: str, key: str, size: int) -> None:
        self.client, self.bucket, self.key, self.size = client, bucket, key, size
        self.pos = 0

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.pos

    def seek(self, offset: int, whence: int = io.SEEK_SET) -> int:
        base = {io.SEEK_SET: 0, io.SEEK_CUR: self.pos, io.SEEK_END: self.size}[whence]
        self.pos = max(0, base + offset)
        return self.pos

    def readinto(self, buffer: Any) -> int:
        if self.pos >= self.size or len(buffer) == 0:
            return 0
        end = min(self.pos + len(buffer), self.size) - 1
        response = self.client.get_object(
            Bucket=self.bucket, Key=self.key, Range=f"bytes={self.pos}-{end}"
        )
        data = response["Body"].read()
        buffer[: len(data)] = data
        self.pos += len(data)
        return len(data)


class S3Store:
    def __init__(self, bucket: str, client: Any) -> None:
        self.bucket = bucket
        self.client = client

    def exists(self, key: str) -> bool:
        try:
            self.client.head_object(Bucket=self.bucket, Key=_validate_key(key))
        except ClientError as err:
            if err.response["Error"]["Code"] in {"404", "NoSuchKey", "NotFound"}:
                return False
            raise
        return True

    def read_bytes(self, key: str) -> bytes:
        response = self.client.get_object(Bucket=self.bucket, Key=_validate_key(key))
        return response["Body"].read()

    def write_bytes(self, key: str, data: bytes) -> None:
        # S3 puts are atomic: readers see the whole object or none of it.
        self.client.put_object(Bucket=self.bucket, Key=_validate_key(key), Body=data)

    def write_fileobj(self, key: str, fileobj: BinaryIO) -> None:
        # upload_fileobj sends multipart chunks as it reads, so the object never sits in memory.
        self.client.upload_fileobj(fileobj, self.bucket, _validate_key(key))

    def open_binary(self, key: str) -> BinaryIO:
        size = self.client.head_object(Bucket=self.bucket, Key=_validate_key(key))["ContentLength"]
        reader = _S3RangeReader(self.client, self.bucket, key, size)
        return io.BufferedReader(reader, buffer_size=IO_BLOCK)

    def list_keys(self, prefix: str = "") -> list[str]:
        paginator = self.client.get_paginator("list_objects_v2")
        keys: list[str] = []
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            keys.extend(item["Key"] for item in page.get("Contents", []))
        return sorted(keys)

    def delete_prefix(self, prefix: str) -> int:
        keys = self.list_keys(prefix)
        for start in range(0, len(keys), S3_DELETE_BATCH):
            batch = [{"Key": key} for key in keys[start : start + S3_DELETE_BATCH]]
            self.client.delete_objects(Bucket=self.bucket, Delete={"Objects": batch, "Quiet": True})
        return len(keys)


def open_store(settings: Settings) -> Store:
    if settings.s3_bucket:
        session = boto3.Session(profile_name=settings.aws_profile, region_name=settings.aws_region)
        return S3Store(settings.s3_bucket, session.client("s3"))
    if settings.local_data_root:
        return LocalStore(settings.local_data_root)
    raise ValueError(
        "No storage configured: set DEMANDPULSE_S3_BUCKET or DEMANDPULSE_LOCAL_DATA_ROOT"
    )
