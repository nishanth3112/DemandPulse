import io
import zipfile

import pytest
from botocore.exceptions import ClientError

from demandpulse import storage
from demandpulse.config import Settings
from demandpulse.storage import LocalStore, S3Store, open_store


class FakeS3Client:
    """In-memory stand-in implementing the boto3 calls S3Store uses."""

    def __init__(self) -> None:
        self.objects: dict[str, bytes] = {}
        self.range_reads = 0

    def head_object(self, Bucket, Key):
        if Key not in self.objects:
            raise ClientError({"Error": {"Code": "404", "Message": "Not Found"}}, "HeadObject")
        return {"ContentLength": len(self.objects[Key])}

    def put_object(self, Bucket, Key, Body):
        self.objects[Key] = Body

    def get_object(self, Bucket, Key, Range=None):
        data = self.objects[Key]
        if Range is not None:
            start, end = (int(part) for part in Range.removeprefix("bytes=").split("-"))
            self.range_reads += 1
            data = data[start : end + 1]
        return {"Body": io.BytesIO(data)}

    def upload_fileobj(self, Fileobj, Bucket, Key):
        self.objects[Key] = Fileobj.read()

    def delete_objects(self, Bucket, Delete):
        for item in Delete["Objects"]:
            self.objects.pop(item["Key"], None)

    def get_paginator(self, name):
        assert name == "list_objects_v2"
        client = self

        class Paginator:
            def paginate(self, Bucket, Prefix):
                contents = [{"Key": k} for k in client.objects if k.startswith(Prefix)]
                return [{"Contents": contents}] if contents else [{}]

        return Paginator()


@pytest.fixture(params=["local", "s3"])
def store(request, tmp_path):
    if request.param == "local":
        return LocalStore(tmp_path)
    return S3Store("bucket", FakeS3Client())


def test_write_read_exists_round_trip(store):
    assert not store.exists("a/b.bin")
    store.write_bytes("a/b.bin", b"hello")
    assert store.exists("a/b.bin")
    assert store.read_bytes("a/b.bin") == b"hello"


def test_overwrite_replaces_content(store):
    store.write_bytes("k", b"one")
    store.write_bytes("k", b"two")
    assert store.read_bytes("k") == b"two"


def test_list_keys_filters_by_prefix_and_is_sorted(store):
    for key in ["bronze/b", "bronze/a", "silver/x"]:
        store.write_bytes(key, b"1")
    assert store.list_keys("bronze/") == ["bronze/a", "bronze/b"]
    assert store.list_keys("missing/") == []


@pytest.mark.parametrize("key", ["", "/abs", "../escape", "a/../../b"])
def test_invalid_keys_are_rejected(store, key):
    with pytest.raises(ValueError, match="Invalid storage key"):
        store.exists(key)


def test_local_store_leaves_no_tmp_files(tmp_path):
    local = LocalStore(tmp_path)
    local.write_bytes("x/y", b"data")
    assert [p.name for p in tmp_path.rglob("*") if p.is_file()] == ["y"]


def test_open_store_prefers_configured_backend(tmp_path):
    assert isinstance(open_store(Settings(local_data_root=tmp_path)), LocalStore)
    with pytest.raises(ValueError, match="No storage configured"):
        open_store(Settings())


def test_delete_prefix_removes_only_that_prefix(store):
    for key in ["gold/t/a", "gold/t/sub/b", "gold/other/c", "gold/t2/d"]:
        store.write_bytes(key, b"1")

    assert store.delete_prefix("gold/t/") == 2

    assert store.list_keys("gold/") == ["gold/other/c", "gold/t2/d"]
    assert store.delete_prefix("gold/t/") == 0


def test_s3_delete_prefix_batches_large_deletions():
    client = FakeS3Client()
    s3 = S3Store("bucket", client)
    for i in range(2500):
        client.objects[f"p/{i:05d}"] = b"x"
    calls = []
    original = client.delete_objects
    client.delete_objects = lambda **kw: (
        calls.append(len(kw["Delete"]["Objects"])),
        original(**kw),
    )[1]

    assert s3.delete_prefix("p/") == 2500
    assert calls == [1000, 1000, 500]
    assert client.objects == {}


def test_write_fileobj_streams_and_open_binary_seeks(store):
    payload = bytes(range(256)) * 1000
    store.write_fileobj("big/blob.bin", io.BytesIO(payload))

    with store.open_binary("big/blob.bin") as handle:
        assert handle.read(10) == payload[:10]
        handle.seek(-5, io.SEEK_END)
        assert handle.read() == payload[-5:]
        handle.seek(1000)
        assert handle.read(3) == payload[1000:1003]
    assert store.list_keys("big/") == ["big/blob.bin"]


def test_open_binary_reads_a_zip_member(store):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as zf:
        zf.writestr("a.csv", "x,y\n1,2\n")
    store.write_bytes("z.zip", buffer.getvalue())

    with store.open_binary("z.zip") as handle, zipfile.ZipFile(handle) as zf:
        assert zf.read("a.csv") == b"x,y\n1,2\n"


def test_s3_open_binary_reads_by_range_not_whole_object():
    client = FakeS3Client()
    store = S3Store("bucket", client)
    store.write_bytes("k", b"0123456789")

    with store.open_binary("k") as handle:
        handle.seek(7)
        assert handle.read(2) == b"78"
    assert client.range_reads >= 1


def test_open_store_without_a_profile_uses_the_default_credential_chain(monkeypatch):
    calls = []

    class FakeSession:
        def __init__(self, **kwargs):
            calls.append(kwargs)

        def client(self, name):
            return object()

    monkeypatch.setattr(storage.boto3, "Session", FakeSession)
    store = open_store(Settings.from_env({"DEMANDPULSE_S3_BUCKET": "bucket"}))

    assert isinstance(store, S3Store)
    assert calls == [{"profile_name": None, "region_name": "us-east-1"}]
