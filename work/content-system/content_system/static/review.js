"use strict";
// All text from the server is inserted with textContent, never as HTML.

const $ = (id) => document.getElementById(id);

function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 4500);
}

async function post(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Demo-Client": "review-screen" },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

async function act(path, body, done) {
  try {
    const data = await post(path, body);
    toast(done || "Done");
    await load();
    return data;
  } catch (e) {
    toast(e.message);
  }
}

function fill(node, ...children) { node.replaceChildren(...children.flat().filter((c) => c != null)); }

function state(s) { return el("span", { class: "state " + s, text: s.replace(/_/g, " ") }); }

function linkedinCopy(c) {
  return el("div", { class: "copy" },
    el("p", { class: "q", text: c.opening }),
    c.body.map((p) => el("p", { text: p })),
    el("p", { class: "q", text: c.closing_question }),
    el("p", { class: "meta", text: "Alternative opening: " + c.alt_opening }),
    el("p", { class: "meta", text: c.visual_suggestion }));
}

function instagramCopy(c) {
  const rows = c.shots.map((s) => el("tr", {},
    el("td", { text: s.n }), el("td", { text: "~" + s.est_seconds + " s" }),
    el("td", { text: s.visual }), el("td", { text: s.subtitle })));
  return el("div", { class: "copy" },
    el("p", { class: "q", text: "Cover: " + c.cover_line }),
    el("p", { text: "Hook: " + c.hook }),
    el("table", {}, el("tr", {}, ["#", "Time", "Visual", "Subtitle"].map((h) => el("th", { text: h }))), rows),
    el("p", { class: "meta", text: "Estimated total: ~" + c.est_total_seconds + " s" }),
    el("p", { text: "Caption: " + c.caption }),
    el("p", { class: "meta", text: "Carousel alternative: " + c.carousel_alternative.join(" | ") }),
    el("p", { class: "meta", text: "Works without audio: " + (c.checks.works_without_audio ? "yes" : "no") + ". " + c.checks.legibility }));
}

function youtubeCopy(c) {
  return el("div", { class: "copy" },
    el("p", { class: "q", text: "Titles: " + c.title_options.join("  /  ") }),
    el("p", { class: "meta", text: "Thumbnail: " + c.thumbnail_concept }),
    el("table", {}, el("tr", {}, ["Time", "Chapter", "Notes"].map((h) => el("th", { text: h }))),
      c.chapters.map((ch) => el("tr", {}, el("td", { text: ch.timestamp || "(empty)" }), el("td", { text: ch.title }), el("td", { text: ch.notes })))),
    el("p", { text: c.description }),
    el("p", { class: "meta", text: "Limitations: " + c.limitations.join(" ") }),
    el("p", { class: "meta", text: c.short_version }));
}

const RENDER = { linkedin: linkedinCopy, instagram: instagramCopy, youtube: youtubeCopy };

function variantCard(v) {
  const issues = [
    ...v.verification.blocking.map((i) => el("li", { class: "blocking", text: "Blocked: " + i.message + (i.missing_evidence ? " Missing: " + i.missing_evidence : "") })),
    ...v.verification.warnings.map((i) => el("li", { class: "warning", text: "Check: " + i.message })),
    ...v.adapter_issues.map((i) => el("li", { class: "warning", text: "Adapter: " + i })),
  ];
  const editor = el("textarea", { class: "hidden" });
  editor.value = JSON.stringify(v.copy, null, 2);
  const save = el("button", { class: "hidden", text: "Save edit (new revision)", onclick: async () => {
    let copy;
    try { copy = JSON.parse(editor.value); } catch (e) { return toast("Not valid JSON: " + e.message); }
    await act(`/api/variants/${v.variant_id}/edit`, { copy }, "Saved as a new revision; earlier approval cleared");
  } });
  const preview = v.preview ? (v.preview.current ? "matches this version" : "out of date") : "none yet";
  return el("article", { class: "card" },
    el("h2", {}, el("span", { text: `${v.platform} · ${v.format.replace("_", " ")}` }), state(v.state)),
    el("div", { class: "meta" },
      el("div", {}, "Account: ", el("b", { text: v.account.display_name }), ` (${v.account.kind})`),
      el("div", {}, "Visibility: ", el("b", { text: v.visibility }), " · Due: ", el("b", { text: v.due_local }), ` (${v.due_utc})`),
      el("div", { text: `Revision ${v.revision} · digest ${v.digest.slice(0, 12)} · preview ${preview}` }),
      v.media.length ? el("div", { text: "Media: " + v.media.map((m) => `${m.asset_id} ${m.size} ${m.duration_s}s sha ${m.checksum}${m.placeholder ? " (placeholder)" : ""}`).join("; ") }) : null,
      v.note ? el("div", { text: "Note: " + v.note }) : null),
    el("div", { class: "label", text: v.copy.demo_label }),
    RENDER[v.platform](v.copy),
    issues.length ? el("ul", { class: "issues" }, issues) : null,
    el("div", { class: "actions" },
      el("button", { text: "Preview", onclick: () => act(`/api/variants/${v.variant_id}/preview`, {}, "Preview recorded for this exact version") }),
      el("button", { class: "primary", text: "Approve this exact version", onclick: () => act(`/api/variants/${v.variant_id}/approve`, {}, "Approved and queued for simulated delivery") }),
      el("button", { text: "Edit", onclick: () => { editor.classList.toggle("hidden"); save.classList.toggle("hidden"); } }),
      el("button", { text: "Defer", onclick: () => act(`/api/variants/${v.variant_id}/defer`, {}, "Deferred") }),
      el("button", { class: "danger", text: "Reject", onclick: () => act(`/api/variants/${v.variant_id}/reject`, {}, "Rejected") })),
    editor, save);
}

function render(s) {
  $("banner").textContent = s.label;
  $("clock").textContent = s.simulated_clock;
  const ev = $("evidence");
  fill(ev, 
    el("h2", { text: "Evidence (fictional fixture)" }),
    s.sources.map((src) => el("div", { class: "meta" },
      el("b", { text: src.source_id }), ` · ${src.status}` + (src.status_reason ? ` (${src.status_reason})` : "") +
      ` · rights ${src.rights} · benchmark run: ${src.benchmark_run ? "yes" : "no"}`,
      el("div", { text: src.excerpt }))),
    el("table", {}, el("tr", {}, ["Trace", "Question", "Routed to", "Why"].map((h) => el("th", { text: h }))),
      s.traces.map((t) => el("tr", {}, el("td", { text: t.trace_id }), el("td", { text: t.question }), el("td", { text: t.routed_to }), el("td", { text: t.reason })))));
  $("variants").replaceChildren(...s.variants.map(variantCard));
  $("provider").textContent = `fake provider: ${s.fake_provider.submits} submit call(s), ${s.fake_provider.posts} post(s)`;
  fill($("deliveries"), 
    s.deliveries.length ? el("table", {},
      el("tr", {}, ["Delivery", "Variant", "Account", "State", "Simulated remote ID", "Flags", "Last message"].map((h) => el("th", { text: h }))),
      s.deliveries.map((d) => el("tr", {},
        el("td", { text: d.delivery_id }), el("td", { text: `${d.variant_id} r${d.revision}` }), el("td", { text: d.account_id }),
        el("td", {}, state(d.state)), el("td", { text: d.remote_id || "(none)" }), el("td", { text: d.flags.join(", ") }),
        el("td", { text: d.last_error || "" }))))
      : el("p", { class: "meta", text: "No deliveries yet. Approve a draft, then run the worker." }),
    el("p", { class: "meta", text: `${s.receipts.length} receipt(s). ${s.receipt_label}.` }));
  fill($("capabilities"), 
    el("h2", { text: "Capabilities per account" }),
    s.capabilities.accounts.map((a) => el("details", {},
      el("summary", { text: a.account + (a.writes_paused ? " (writes paused)" : "") }),
      el("div", { class: "meta", text: a.version }),
      el("div", {}, el("b", { text: "Supported (simulated): " }), a.supported_simulated.join(", ")),
      el("div", {}, el("b", { text: "Manual: " }), a.manual.join(", ")),
      el("div", {}, el("b", { text: "Blocked: " }), a.blocked.join("; ")))));
  fill($("events"), 
    el("h2", { text: "Audit log (latest 30)" }),
    el("table", {}, s.events.map((e) => el("tr", {}, el("td", { class: "meta", text: e.at }), el("td", { text: e.actor }), el("td", { text: e.kind })))));
}

async function load() {
  const res = await fetch("/api/state");
  render(await res.json());
}

document.querySelectorAll("button[data-op]").forEach((b) =>
  b.addEventListener("click", () => {
    if (b.dataset.op === "/api/demo/reset" && !confirm("Delete the demo's data and rebuild the three drafts?")) return;
    act(b.dataset.op, {}, "Done: see the delivery table");
  }));

load().catch((e) => toast("Could not load: " + e.message));
