"""Private file storage abstraction. Local filesystem now, S3-compatible later (same interface)."""
from __future__ import annotations

import os
from pathlib import Path
from typing import BinaryIO

from django.conf import settings
from django.utils.module_loading import import_string


class StorageError(Exception):
    pass


class PrivateStorage:
    """Interface: keys are server generated relative paths, never user input."""

    def save(self, key: str, data: bytes) -> None:
        raise NotImplementedError

    def read(self, key: str) -> bytes:
        raise NotImplementedError

    def open(self, key: str) -> BinaryIO:
        raise NotImplementedError

    def delete(self, key: str) -> None:
        raise NotImplementedError

    def exists(self, key: str) -> bool:
        raise NotImplementedError


class LocalFileStorage(PrivateStorage):
    """Stores files under PRIVATE_STORAGE_ROOT, outside any web root, with path traversal protection."""

    def __init__(self, root: Path | None = None):
        self.root = Path(root or settings.PRIVATE_STORAGE_ROOT).resolve()

    def _path(self, key: str) -> Path:
        path = (self.root / key).resolve()
        if self.root != path and self.root not in path.parents:
            raise StorageError("invalid storage key")
        return path

    def save(self, key: str, data: bytes) -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_bytes(data)
        os.replace(tmp, path)

    def read(self, key: str) -> bytes:
        return self._path(key).read_bytes()

    def open(self, key: str) -> BinaryIO:
        return open(self._path(key), "rb")

    def delete(self, key: str) -> None:
        try:
            self._path(key).unlink()
        except FileNotFoundError:
            pass

    def exists(self, key: str) -> bool:
        return self._path(key).exists()


class S3Storage(PrivateStorage):
    """S3-compatible storage (boto3 imported lazily). Configure bucket/credentials before use; not exercised by the tests."""

    def __init__(self):
        import boto3  # noqa: PLC0415

        self.bucket = os.environ["S3_BUCKET"]
        self.client = boto3.client("s3", endpoint_url=os.environ.get("S3_ENDPOINT_URL") or None)

    def save(self, key: str, data: bytes) -> None:
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ServerSideEncryption="AES256")

    def read(self, key: str) -> bytes:
        return self.client.get_object(Bucket=self.bucket, Key=key)["Body"].read()

    def open(self, key: str) -> BinaryIO:
        return self.client.get_object(Bucket=self.bucket, Key=key)["Body"]

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def exists(self, key: str) -> bool:
        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
            return True
        except Exception:
            return False


def get_storage() -> PrivateStorage:
    """Local storage unless an S3-compatible integration is enabled in the Integrations hub."""
    try:
        from integrations.services import active_config, context_for

        cfg = active_config("storage", "s3")
        if cfg is not None:
            return get_storage_for("s3", context_for(cfg))
    except Exception:  # database not ready (migrations) or missing dependency: fall back to local files
        pass
    return import_string(settings.PRIVATE_STORAGE_BACKEND)()


def get_storage_for(provider: str, ctx) -> PrivateStorage:
    """Storage instance for a given integration provider (used by the Integrations hub tests and runtime selection)."""
    if provider == "s3":
        storage = S3Storage.__new__(S3Storage)
        import boto3  # noqa: PLC0415

        storage.bucket = ctx.pub("bucket")
        storage.client = boto3.client("s3", endpoint_url=ctx.pub("endpoint_url") or None, region_name=ctx.pub("region") or None,
                                      aws_access_key_id=ctx.sec("access_key"), aws_secret_access_key=ctx.sec("secret_key"))
        return storage
    return LocalFileStorage()
