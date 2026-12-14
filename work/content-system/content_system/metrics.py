"""Metric import. Raw counts are kept apart from rates; missing numbers stay unknown (NULL with a
reason) and a measured zero stays zero.

The demo reads a CSV. LinkedIn's personal export is an .xlsx file; add a reader for its real sheet
layout once there is a sample export to check against.
"""

import csv
from pathlib import Path

from .db import log_event, tx, utcnow

COUNT_COLUMNS = {
    "impressions": ("impressions",),
    "reactions": ("reactions", "likes"),
    "comments": ("comments",),
    "reposts": ("reposts", "shares"),
    "clicks": ("clicks",),
}
ID_COLUMNS = ("post id", "post url", "url")


class OwnershipError(ValueError):
    pass


def import_linkedin_export(conn, path, account_id, window="lifetime at export") -> dict:
    path = Path(path)
    if path.suffix.lower() != ".csv":
        raise ValueError("the demo importer reads CSV; the .xlsx reader waits for a sample export")
    account = conn.execute("SELECT * FROM accounts WHERE account_id=%s", (account_id,)).fetchone()
    if account is None or account["platform"] != "linkedin":
        raise OwnershipError(f"{account_id} is not a known LinkedIn account")
    with path.open(newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        headers = {h.strip().lower(): h for h in (reader.fieldnames or [])}
        rows = list(reader)
    id_col = next((headers[c] for c in ID_COLUMNS if c in headers), None)
    if id_col is None:
        raise ValueError("the export has no post ID or URL column")
    account_col = headers.get("account")
    origin = f"linkedin_export_csv:{path.name}"
    now = utcnow()
    summary = {"posts": 0, "known": 0, "unknown": 0, "rates": 0}
    with tx(conn):
        for row in rows:
            if account_col and row[account_col].strip() != account_id:
                raise OwnershipError(f"row for {row[account_col]!r} does not belong to {account_id}")
            remote_id = row[id_col].strip()
            values = {}
            for metric, aliases in COUNT_COLUMNS.items():
                col = next((headers[a] for a in aliases if a in headers), None)
                if col is None:
                    value, reason = None, "not in this export"
                else:
                    raw = (row[col] or "").strip().replace(",", "")
                    value, reason = (None, "blank cell in the export") if raw == "" else (float(raw), None)
                values[metric] = value
                summary["unknown" if value is None else "known"] += 1
                conn.execute(
                    "INSERT INTO metrics (remote_id, platform, metric, value, unit, metric_window, collected_at, origin,"
                    " kind, unavailable_reason) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                    (remote_id, "linkedin", metric, value, "count", window, now, origin, "count", reason))
            engaged = [values["reactions"], values["comments"], values["reposts"]]
            impressions = values["impressions"]
            if impressions is not None and impressions > 0 and all(v is not None for v in engaged):
                conn.execute(
                    "INSERT INTO metrics (remote_id, platform, metric, value, unit, metric_window, collected_at, origin,"
                    " kind) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                    (remote_id, "linkedin", "engagement_rate", sum(engaged) / impressions, "ratio", window, now,
                     origin, "rate"))
                summary["rates"] += 1
            summary["posts"] += 1
        log_event(conn, "analyst", "metrics_import", {"origin": origin, **summary})
    return summary
