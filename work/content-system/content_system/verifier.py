"""The Verifier: maps each draft to its evidence and blocks what the evidence does not support."""

import json
import re

from .db import utcnow

# Numbers that read as performance results. Shot timings and list numbers are not matched.
PERFORMANCE_PATTERNS = [
    (r"\b\d+(?:\.\d+)?\s?%", "percentage"),
    (r"\b\d+(?:\.\d+)?\s?(?:x|×)(?![A-Za-z0-9])", "multiplier"),
    (r"\b\d+(?:\.\d+)?\s+times\s+(?:faster|slower|better|worse|more|fewer|less)\b", "multiplier"),
    (r"\b\d+(?:\.\d+)?\s?(?:ms|milliseconds?)\b", "latency"),
    (r"\b(?:accuracy|precision|recall|latency|throughput|success rate)\b[^.]{0,30}?\b\d+(?:\.\d+)?\b", "metric value"),
]
SKIP_KEYS = {"demo_label"}


def _strings(obj, path=""):
    if isinstance(obj, str):
        yield path, obj
    elif isinstance(obj, dict):
        for key, value in obj.items():
            if key not in SKIP_KEYS:
                yield from _strings(value, f"{path}.{key}" if path else key)
    elif isinstance(obj, list):
        for i, value in enumerate(obj):
            yield from _strings(value, f"{path}[{i}]")


def verify(conn, vrow) -> dict:
    copy = json.loads(vrow["copy"])
    brief = conn.execute("SELECT * FROM briefs WHERE brief_id=%s", (vrow["brief_id"],)).fetchone()
    source_ids = json.loads(brief["source_ids"])
    sources = [conn.execute("SELECT * FROM sources WHERE source_id=%s", (s,)).fetchone() for s in source_ids]
    sources = [s for s in sources if s is not None]
    measured = any(s["benchmark_run"] and s["status"] == "active" for s in sources)
    fictional = any(s["fictional"] for s in sources)
    style = conn.execute("SELECT profile FROM style_profiles WHERE active=1").fetchone()
    avoid = json.loads(style["profile"]).get("phrases_to_avoid", []) if style else []

    blocking, warnings, seen = [], [], set()
    evidence_note = ", ".join(
        f"{s['source_id']} ({'fictional fixture, ' if s['fictional'] else ''}benchmark_run={bool(s['benchmark_run'])})"
        for s in sources
    )
    for path, text in _strings(copy):
        if not measured and not brief["allow_numbers"]:
            for pattern, kind in PERFORMANCE_PATTERNS:
                for m in re.finditer(pattern, text, re.I):
                    if (path, m.group(0)) in seen:
                        continue
                    seen.add((path, m.group(0)))
                    blocking.append({
                        "code": "unsupported_number",
                        "where": path,
                        "text": m.group(0),
                        "message": f"'{m.group(0)}' ({kind}) at {path} has no supporting evidence",
                        "missing_evidence": (
                            "No benchmark or experiment row backs this number. The brief's evidence is "
                            f"{evidence_note}. Remove the number, or attach a source with a measured result "
                            "and a claim that points to the exact row."
                        ),
                    })
        if fictional and re.search(r"\bASMOS\b", text, re.I):
            blocking.append({
                "code": "fixture_as_result",
                "where": path,
                "text": "ASMOS",
                "message": "The fictional router fixture must never be presented as a measured ASMOS result",
                "missing_evidence": "A real ASMOS run with recorded results.",
            })
        for phrase in avoid:
            if phrase.lower() in text.lower():
                warnings.append({"code": "style", "where": path, "message": f"style profile says avoid '{phrase}'"})

    for claim_id in json.loads(vrow["claim_ids"]):
        claim = conn.execute("SELECT * FROM claims WHERE claim_id=%s", (claim_id,)).fetchone()
        if claim is None or claim["status"] != "active":
            blocking.append({
                "code": "claim_unavailable",
                "where": "claim_ids",
                "text": claim_id,
                "message": f"claim {claim_id} is missing or withdrawn",
                "missing_evidence": "An active source for this statement.",
            })

    platform = vrow["platform"]
    if platform == "linkedin":
        closing = copy.get("closing_question", "")
        if not (closing.endswith("?") and "fall" in closing.lower()):
            warnings.append({"code": "shape", "where": "closing_question",
                             "message": "should end with a question about fallback behaviour"})
    elif platform == "instagram":
        shots = copy.get("shots", [])
        if len(shots) != 4 or not all(s.get("subtitle") for s in shots):
            warnings.append({"code": "shape", "where": "shots", "message": "expected four shots, each with subtitle text"})
        if not copy.get("checks", {}).get("works_without_audio"):
            warnings.append({"code": "shape", "where": "checks", "message": "story must work without audio"})
    elif platform == "youtube":
        stamped = [c["title"] for c in copy.get("chapters", []) if c.get("timestamp")]
        if stamped:
            blocking.append({
                "code": "timestamps_without_edit",
                "where": "chapters",
                "text": ", ".join(stamped),
                "message": "chapter timestamps must come from a finished edit; none exists yet",
                "missing_evidence": "A finished edit to read the timestamps from.",
            })

    return {
        "blocking": blocking,
        "warnings": warnings,
        "checked_at": utcnow(),
        "evidence": {"benchmark_run": measured, "fictional_fixture": fictional, "sources": source_ids},
    }
