"""Real credentials (app secret, access tokens) live here, encrypted, never in the database or logs.

Each file holds one JSON object encrypted with Windows DPAPI for the signed-in Windows user, so a
copied file, a backup or another user's account cannot read it. Every secret field read or written
(SECRET_FIELDS) is registered with the vault, so it is redacted from logs and stored error text.

The agents never read these files; only the provider code does, inside its own process.
"""

import ctypes
import json
import os
import sys
from pathlib import Path

from .vault import register

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DIR = ROOT / "secrets"
_ENTROPY = b"content-system/secretstore/v1"


class SecretStoreError(RuntimeError):
    pass


if sys.platform == "win32":
    from ctypes import wintypes

    class _Blob(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    _crypt32 = ctypes.WinDLL("crypt32", use_last_error=True)
    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    for _name in ("CryptProtectData", "CryptUnprotectData"):
        _fn = getattr(_crypt32, _name)
        _fn.argtypes = [ctypes.POINTER(_Blob), ctypes.c_void_p, ctypes.POINTER(_Blob), ctypes.c_void_p,
                        ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_Blob)]
        _fn.restype = wintypes.BOOL
    _kernel32.LocalFree.argtypes = [ctypes.c_void_p]
    _kernel32.LocalFree.restype = ctypes.c_void_p
    _UI_FORBIDDEN = 0x1

    def _in_blob(data: bytes):
        buf = ctypes.create_string_buffer(data, len(data))
        return _Blob(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char))), buf

    def _dpapi(fn, data: bytes) -> bytes:
        blob_in, keep_in = _in_blob(data)
        blob_entropy, keep_entropy = _in_blob(_ENTROPY)
        blob_out = _Blob()
        if not fn(ctypes.byref(blob_in), None, ctypes.byref(blob_entropy), None, None, _UI_FORBIDDEN,
                  ctypes.byref(blob_out)):
            raise SecretStoreError(f"Windows DPAPI call failed (error {ctypes.get_last_error()})")
        try:
            return ctypes.string_at(blob_out.pbData, blob_out.cbData)
        finally:
            _kernel32.LocalFree(ctypes.cast(blob_out.pbData, ctypes.c_void_p))

    def protect(data: bytes) -> bytes:
        return _dpapi(_crypt32.CryptProtectData, data)

    def unprotect(data: bytes) -> bytes:
        return _dpapi(_crypt32.CryptUnprotectData, data)

else:  # pragma: no cover - the laptop is Windows; refuse rather than store plaintext
    def protect(data: bytes) -> bytes:
        raise SecretStoreError("encrypted secret storage is only implemented for Windows (DPAPI)")

    unprotect = protect


# Fields whose values are redacted everywhere. Times, scopes and the (public) client ID are not.
SECRET_FIELDS = {"client_secret", "access_token", "refresh_token", "id_token"}


def _register_values(data: dict) -> None:
    register(*(data.get(k) for k in SECRET_FIELDS))


class SecretStore:
    """One encrypted JSON object per name, e.g. secrets/linkedin.dpapi."""

    def __init__(self, directory=None):
        self.dir = Path(directory or os.environ.get("CONTENT_SECRETS_DIR") or DEFAULT_DIR)

    def path(self, name: str) -> Path:
        if not name.replace("-", "").isalnum():
            raise ValueError(f"unsafe secret name {name!r}")
        return self.dir / f"{name}.dpapi"

    def load(self, name: str) -> dict:
        path = self.path(name)
        if not path.exists():
            return {}
        try:
            data = json.loads(unprotect(path.read_bytes()).decode("utf-8"))
        except SecretStoreError:
            raise
        except Exception as e:  # corrupted file or a different Windows user
            raise SecretStoreError(f"{path.name} could not be decrypted for this Windows user") from e
        _register_values(data)
        return data

    def save(self, name: str, data: dict) -> Path:
        _register_values(data)
        self.dir.mkdir(parents=True, exist_ok=True)
        path = self.path(name)
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(protect(json.dumps(data).encode("utf-8")))
        os.replace(tmp, path)
        return path

    def update(self, name: str, **changes) -> dict:
        data = self.load(name)
        data.update(changes)
        self.save(name, data)
        return data

    def delete(self, name: str) -> bool:
        path = self.path(name)
        if path.exists():
            path.unlink()
            return True
        return False
