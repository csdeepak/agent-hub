"""Deterministic writers for the offline demo. A local model or ChatGPT would replace these later;
each takes the brief and its traces and returns the same copy structure."""

DEMO_NOTE = "These are illustrative traces from a fictional demo, not measurements. No benchmark was run."


def linkedin_post(brief: dict, traces: list) -> dict:
    t1, t2 = traces
    return {
        "demo_label": "DEMO DRAFT: fictional router fixture",
        "opening": "What should a router do when none of its specialists fits?",
        "body": [
            "I've been sketching how an agent router picks a specialist, and the interesting case "
            "isn't the match. It's the miss.",
            "Two traces from a small demo:",
            f"1. “{t1['question']}” went to the {t1['routed_to']}. {t1['reason']}",
            f"2. “{t2['question']}” matched no specialist, so the router fell back to the "
            f"{t2['routed_to']} instead of forcing the closest specialist.",
            "The tradeoff: a forced match sounds confident and is often wrong. A fallback is less "
            "impressive, but it is honest about what the system knows.",
            DEMO_NOTE,
        ],
        "closing_question": "When none of your specialists fits, what does your router fall back to: "
                            "a generalist, a clarifying question, or a refusal?",
        "alt_opening": "The most important path in my router is the one where nothing matches.",
        "visual_suggestion": "Optional PDF visual: one slide with both traces side by side, arrows to "
                             "'storage specialist' and 'generalist (fallback)'.",
        "attribution": "Solo sketch; no team work to credit.",
        "native_features": [],
    }


def instagram_reel(brief: dict, traces: list) -> dict:
    t1, t2 = traces
    return {
        "demo_label": "PLAN: storyboard only, placeholder media, no real footage yet",
        "hook": "Your router gets a question none of its specialists can answer. Now what?",
        "shots": [
            {"n": 1, "est_seconds": 3,
             "visual": f"Chat box; the question types itself: “{t1['question']}”",
             "on_screen_text": "A caching question", "subtitle": "A question comes in about caching."},
            {"n": 2, "est_seconds": 5,
             "visual": "Router diagram; the arrow lights up to STORAGE SPECIALIST",
             "on_screen_text": "→ storage specialist",
             "subtitle": "The router sends it to the storage specialist."},
            {"n": 3, "est_seconds": 5,
             "visual": f"New question: “{t2['question']}”. The specialists grey out one by one",
             "on_screen_text": "No specialist fits", "subtitle": "Now a topic none of the specialists covers."},
            {"n": 4, "est_seconds": 7,
             "visual": "The arrow swings to GENERALIST (FALLBACK)",
             "on_screen_text": "Fallback → generalist",
             "subtitle": "No match, so it falls back to the generalist instead of guessing."},
        ],
        "est_total_seconds": 20,
        "caption": "A router is only as good as its plan for questions it can't place. Here a caching "
                   "question goes to the storage specialist, and everything else falls back to a "
                   "generalist. Illustrative demo, not a benchmark. How would you handle the miss?",
        "cover_line": "When no specialist fits",
        "carousel_alternative": [
            "Slide 1: the caching question",
            "Slide 2: match → storage specialist",
            "Slide 3: an unknown topic",
            "Slide 4: fallback → generalist",
        ],
        "checks": {
            "works_without_audio": True,
            "legibility": "At most five on-screen words per shot, large type, inside the 4:5 safe area.",
        },
        "native_features": [],
    }


def youtube_outline(brief: dict, traces: list) -> dict:
    t1, t2 = traces
    return {
        "demo_label": "OUTLINE: placeholder video; timestamps stay empty until a finished edit exists",
        "title_options": [
            "How an agent router handles unfamiliar questions",
            "What my agent router does when nothing matches",
        ],
        "thumbnail_concept": "A router box in the middle: a green arrow to 'Storage', an orange arrow "
                             "to 'Generalist?'. Large text: 'NO MATCH?'",
        "chapters": [
            {"title": "The question no specialist covers", "timestamp": "",
             "notes": "Set up the router and its specialists."},
            {"title": "A successful match: caching → storage specialist", "timestamp": "",
             "notes": f"Trace 1: “{t1['question']}”."},
            {"title": "The fallback: unknown topic → generalist", "timestamp": "",
             "notes": f"Trace 2: “{t2['question']}”."},
            {"title": "A test that would expose a wrong route", "timestamp": "",
             "notes": "Ask “Which store sells good running shoes?”. It shares the word "
                      "'store' with storage, so a keyword router would misroute it. The test "
                      "asserts it reaches the generalist."},
            {"title": "Limitations", "timestamp": "",
             "notes": "Fictional traces, no benchmark, and the routing rule is only a sketch."},
        ],
        "limitations": [
            "Both traces are fictional.",
            "No benchmark was run, so the video makes no performance claims.",
        ],
        "description": "How should an agent router behave when a question fits none of its "
                       "specialists? This walkthrough uses two fictional traces: a caching question "
                       "routed to a storage specialist, and an unrelated question that falls back to "
                       "a generalist, plus a test that would catch a wrong route. Illustrative only; "
                       "no benchmark was run.\n\nLinks: [add the repository link when it is public]",
        "short_version": "A separate Short: chapters 2 and 3 cut to about 20 seconds (reuses the "
                         "Instagram storyboard).",
        "native_features": [],
    }


WRITERS = {
    "linkedin": ("linkedin-post", "text_post", "public", linkedin_post, []),
    "instagram": ("instagram-reel", "reel", "public", instagram_reel, ["asset-reel-placeholder"]),
    "youtube": ("youtube-outline", "video", "unlisted", youtube_outline, ["asset-yt-placeholder"]),
}
