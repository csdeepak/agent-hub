"""Times are stored in UTC and shown in Asia/Kolkata (IST)."""

import datetime as dt

# IST has been UTC+05:30 with no daylight saving since 1945, so the fixed offset is exact.
IST_FIXED = dt.timezone(dt.timedelta(hours=5, minutes=30), "IST")
try:
    from zoneinfo import ZoneInfo

    IST = ZoneInfo("Asia/Kolkata")
except Exception:  # Windows Python without the tzdata package
    IST = IST_FIXED

UTC_FORMAT = "%Y-%m-%dT%H:%M:%SZ"


def local_to_utc(local: str, tz=IST) -> str:
    """'2026-12-14 00:15' in IST -> '2026-12-13T18:45:00Z'."""
    naive = dt.datetime.strptime(local.strip(), "%Y-%m-%d %H:%M")
    return naive.replace(tzinfo=tz).astimezone(dt.timezone.utc).strftime(UTC_FORMAT)


def parse_utc(value: str) -> dt.datetime:
    return dt.datetime.strptime(value, UTC_FORMAT).replace(tzinfo=dt.timezone.utc)


def utc_to_local(value: str, tz=IST) -> str:
    return parse_utc(value).astimezone(tz).strftime("%d %b %Y, %H:%M IST")
