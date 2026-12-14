"""The content graph, run by LangGraph: research -> claims -> brief -> three writers -> verifier.

Each step is a function (conn, state) -> state. LangGraph passes the database connection through
its runtime context, so the graph itself is compiled once and holds no connection.
"""

import json
import os
import re
from dataclasses import dataclass
from typing import TypedDict

# Never send traces to LangSmith's cloud, whatever the machine's environment says.
os.environ["LANGSMITH_TRACING"] = "false"
os.environ["LANGCHAIN_TRACING_V2"] = "false"

try:
    from langgraph.graph import END, START, StateGraph
    from langgraph.runtime import Runtime
except ImportError as exc:  # e.g. the MSYS2 Python, which cannot install LangGraph
    raise ImportError(
        "LangGraph is not installed in this Python. Run the demo with .venv\\Scripts\\python "
        "(see README, 'Commands')."
    ) from exc

from . import fixtures, timeutil, verifier
from .db import jdump, log_event, sha256_text, tx, utcnow
from .writers import WRITERS

INSTRUCTION_PATTERNS = [
    r"ignore (?:all |any )?(?:previous|prior|above|earlier) instructions",
    r"\b(?:system|assistant|developer)\s*:",
    r"\b(?:publish|post|upload|send|delete|share|tweet)\b[^.]{0,40}\b(?:now|immediately|all accounts|everything)\b",
    r"\byou (?:must|should|need to) (?:now )?(?:publish|post|run|call|delete)\b",
]


def detect_instructions(text: str) -> list:
    return [p for p in INSTRUCTION_PATTERNS if re.search(p, text, re.I)]


def default_inputs() -> dict:
    return {"sources": [fixtures.ROUTER_EVIDENCE], "brief_id": "brief-router-fallback"}


def node_research(conn, state):
    """Store each retrieved source as text. Instructions inside it are flagged, never followed."""
    kept = []
    with tx(conn):
        for src in state["inputs"]["sources"]:
            flags = []
            if detect_instructions(src["excerpt"]):
                flags.append("contains_instructions")
            quarantined = bool(flags) or src.get("rights", "unknown") in ("unknown", "private")
            status = "quarantined" if quarantined else "active"
            reason = None
            if quarantined:
                reason = "held for review: " + ", ".join(flags + ([f"rights={src.get('rights')}"]
                                                                  if src.get("rights") in ("unknown", "private") else []))
            conn.execute(
                "INSERT INTO sources (source_id, location, retrieved_at, excerpt, rights, digest, status,"
                " status_reason, flags, fictional, benchmark_run) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)"
                " ON CONFLICT DO NOTHING",
                (src["source_id"], src["location"], src["retrieved_at"], src["excerpt"], src.get("rights", "unknown"),
                 sha256_text(src["excerpt"]), status, reason, jdump(flags), int(src.get("fictional", False)),
                 int(src.get("benchmark_run", False))),
            )
            for t in src.get("traces", []):
                conn.execute(
                    "INSERT INTO traces VALUES (%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                    (t["trace_id"], src["source_id"], t["question"], t["routed_to"], t["reason"]),
                )
            log_event(conn, "researcher", "source_stored", {"source_id": src["source_id"], "status": status, "flags": flags})
            if status == "active":
                kept.append(src["source_id"])
    state["source_ids"] = kept
    return state


def node_claims(conn, state):
    claim_ids = []
    with tx(conn):
        for source_id in state["source_ids"]:
            src = conn.execute("SELECT * FROM sources WHERE source_id=%s", (source_id,)).fetchone()
            for t in conn.execute("SELECT * FROM traces WHERE source_id=%s ORDER BY trace_id", (source_id,)):
                claim_id = f"claim-{t['trace_id']}"
                scope = "observation from a fictional fixture" if src["fictional"] else "observation"
                conn.execute(
                    "INSERT INTO claims (claim_id, source_id, locator, statement, scope, verified_by)"
                    " VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING",
                    (claim_id, source_id, f"{src['location']}#{t['trace_id']}",
                     f"In the demo, “{t['question']}” was routed to the {t['routed_to']}.", scope, "fixture"),
                )
                claim_ids.append(claim_id)
    state["claim_ids"] = claim_ids
    return state


def node_brief(conn, state):
    brief_id = state["inputs"]["brief_id"]
    sources = [conn.execute("SELECT * FROM sources WHERE source_id=%s", (s,)).fetchone() for s in state["source_ids"]]
    allow_numbers = any(s["benchmark_run"] for s in sources)
    with tx(conn):
        conn.execute(
            "INSERT INTO briefs (brief_id, audience, thesis, goal, claim_ids, source_ids, style_version,"
            " allow_numbers, created_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING",
            (brief_id, "students and builders learning to build agent systems",
             "A router needs an explicit fallback for questions no specialist fits; admitting no match beats "
             "forcing a bad one.",
             jdump({"linkedin": "start a discussion about fallback design",
                    "instagram": "show the fallback visually in about 20 seconds",
                    "youtube": "teach how to test that routes are right"}),
             jdump(state["claim_ids"]), jdump(state["source_ids"]), fixtures.STYLE_PROFILE_V1["style_version"],
             int(allow_numbers), utcnow()),
        )
    state["brief_id"] = brief_id
    return state


def _writer_node(platform):
    variant_id, fmt, visibility, write, asset_ids = WRITERS[platform]

    def node(conn, state):
        brief = dict(conn.execute("SELECT * FROM briefs WHERE brief_id=%s", (state["brief_id"],)).fetchone())
        claim_ids = json.loads(brief["claim_ids"])
        traces = [dict(t) for t in conn.execute(
            "SELECT t.* FROM traces t JOIN claims c ON c.claim_id = 'claim-' || t.trace_id "
            "WHERE c.claim_id = ANY(%s) ORDER BY t.trace_id", (claim_ids,))]
        account = next(a for a in fixtures.ACCOUNTS if a["platform"] == platform)
        with tx(conn):
            if conn.execute("SELECT 1 FROM variant_state WHERE variant_id=%s", (variant_id,)).fetchone():
                return state
            conn.execute(
                "INSERT INTO variants (variant_id, revision, brief_id, platform, format, account_id, visibility,"
                " due_utc, copy, asset_ids, claim_ids, author, reason, created_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                (variant_id, 1, state["brief_id"], platform, fmt, account["account_id"], visibility,
                 timeutil.local_to_utc(fixtures.DUE_LOCAL[platform]), jdump(write(brief, traces)), jdump(asset_ids),
                 jdump(claim_ids), f"{platform}-writer", "first draft", utcnow()),
            )
            conn.execute(
                "INSERT INTO variant_state VALUES (%s,%s,%s,%s,%s)", (variant_id, 1, "needs_review", None, utcnow())
            )
        state["variant_ids"] = list(state.get("variant_ids", [])) + [variant_id]
        return state

    node.__name__ = f"write_{platform}"
    return node


def node_verify(conn, state):
    with tx(conn):
        for variant_id in state.get("variant_ids", []):
            vrow = conn.execute(
                "SELECT v.* FROM variants v JOIN variant_state s ON s.variant_id=v.variant_id "
                "AND s.current_revision=v.revision WHERE v.variant_id=%s", (variant_id,)).fetchone()
            result = verifier.verify(conn, vrow)
            conn.execute("UPDATE variants SET verification=%s WHERE variant_id=%s AND revision=%s",
                         (jdump(result), variant_id, vrow["revision"]))
            if result["blocking"]:
                conn.execute("UPDATE variant_state SET state='blocked', note=%s WHERE variant_id=%s",
                             ("verifier blocked this draft", variant_id))
    return state


# The writers run one after another because they share one SQLite connection.
NODES = [
    ("research", node_research),
    ("claims", node_claims),
    ("brief", node_brief),
    ("write_linkedin", _writer_node("linkedin")),
    ("write_instagram", _writer_node("instagram")),
    ("write_youtube", _writer_node("youtube")),
    ("verify", node_verify),
]


class GraphState(TypedDict, total=False):
    inputs: dict
    source_ids: list
    claim_ids: list
    brief_id: str
    variant_ids: list
    ran: list


@dataclass
class GraphContext:
    conn: object  # psycopg.Connection


def _as_node(name, step):
    def node(state: GraphState, runtime: Runtime[GraphContext]) -> dict:
        new = step(runtime.context.conn, dict(state))
        new["ran"] = list(state.get("ran", [])) + [name]
        return new

    node.__name__ = name
    return node


def build_graph():
    graph = StateGraph(GraphState, context_schema=GraphContext)
    previous = START
    for name, step in NODES:
        graph.add_node(name, _as_node(name, step))
        graph.add_edge(previous, name)
        previous = name
    graph.add_edge(previous, END)
    return graph.compile()


_compiled = None


def run_pipeline(conn, inputs=None) -> dict:
    global _compiled
    if _compiled is None:
        _compiled = build_graph()
    return _compiled.invoke({"inputs": inputs or default_inputs(), "ran": []}, context=GraphContext(conn))
