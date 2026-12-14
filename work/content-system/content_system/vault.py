"""Access tokens live here, in their own file, never in the database, the drafts or the logs.

The demo tokens are fake strings. Every token value the vault has seen is redacted from log
records and stored error text.
"""

import json
import logging
import re
import secrets as _stdlib_secrets
from pathlib import Path

LOGGER_NAME = "content_system"
SECRETS_FILE = "demo-secrets.json"

_known = set()


def register(*values) -> None:
    _known.update(v for v in values if isinstance(v, str) and len(v) >= 8)


def redact(text):
    if text is None:
        return None
    out = str(text)
    for value in sorted(_known, key=len, reverse=True):
        out = out.replace(value, "[REDACTED]")
    return re.sub(r"(?i)(bearer\s+)[A-Za-z0-9._\-]+", r"\1[REDACTED]", out)


class RedactFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.msg = redact(record.getMessage())
        record.args = None
        return True


def get_logger() -> logging.Logger:
    logger = logging.getLogger(LOGGER_NAME)
    if not any(isinstance(f, RedactFilter) for f in logger.filters):
        logger.addFilter(RedactFilter())
    return logger


class Vault:
    def __init__(self, path):
        self.path = Path(path)

    def _load(self) -> dict:
        if not self.path.exists():
            return {}
        data = json.loads(self.path.read_text(encoding="utf-8"))
        register(*data.values())
        return data

    def get(self, account_id):
        return self._load().get(account_id)

    def seed_demo(self, account_ids) -> None:
        data = self._load()
        for account_id in account_ids:
            data.setdefault(account_id, f"demo-fake-token-{account_id}-{_stdlib_secrets.token_hex(8)}")
        self.path.write_text(json.dumps(data, indent=2), encoding="utf-8")
        register(*data.values())
