/* MATH 2534 final study guide: progress, navigation, filters, mock final, truth tables. */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- math rendering ---------- */
function renderMath(root) {
  if (!window.renderMathInElement) return;
  renderMathInElement(root || document.body, {
    delimiters: [
      { left: "$$", right: "$$", display: true },
      { left: "\\[", right: "\\]", display: true },
      { left: "$", right: "$", display: false },
      { left: "\\(", right: "\\)", display: false }
    ],
    throwOnError: false,
    ignoredClasses: ["no-math"]
  });
}

/* ---------- storage ---------- */
const STORE = "dm-final-progress-v1";
const PREFS = "dm-final-prefs-v1";
function load(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } }
function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} }

/* ---------- "I can do this cold" ---------- */
const chapterProblems = () => $$(".chapter .problem[id]");
function setupProgress() {
  const progress = load(STORE);
  chapterProblems().forEach((el) => {
    const row = $(".reveal", el);
    const label = document.createElement("label");
    label.className = "gotit";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !!progress[el.id];
    el.classList.toggle("done", box.checked);
    box.addEventListener("change", () => {
      const p = load(STORE);
      if (box.checked) p[el.id] = 1; else delete p[el.id];
      save(STORE, p);
      el.classList.toggle("done", box.checked);
      updateCounts();
    });
    label.append(box, document.createTextNode("I can do this cold"));
    row.append(label);
  });
  updateCounts();
}
function updateCounts() {
  const p = load(STORE);
  const all = chapterProblems();
  const inCh = (ch) => all.filter((el) => el.dataset.ch === String(ch));
  const done = (list) => list.filter((el) => p[el.id]).length;
  $$("[data-progress]").forEach((bar) => {
    const scope = bar.dataset.progress;
    const items = scope === "all" ? all : inCh(scope.replace("ch", ""));
    const d = done(items);
    const pct = items.length ? Math.round((100 * d) / items.length) : 0;
    $(".progress > div", bar).style.width = pct + "%";
    $(".ptext", bar).textContent = scope === "all"
      ? `${d} of ${items.length} problems checked off`
      : `${d} of ${items.length} checked off`;
  });
  $$("[data-count]").forEach((el) => {
    const items = inCh(el.dataset.count);
    el.textContent = `${done(items)}/${items.length}`;
    el.setAttribute("aria-label", `${done(items)} of ${items.length} problems checked off`);
  });
  $$("[data-total]").forEach((el) => { el.textContent = inCh(el.dataset.total).length; });
}

/* ---------- hide checked-off problems ---------- */
function setupHideDone() {
  const box = $("#hide-done");
  const prefs = load(PREFS);
  box.checked = !!prefs.hideDone;
  document.body.classList.toggle("hide-done", box.checked);
  box.addEventListener("change", () => {
    const pr = load(PREFS); pr.hideDone = box.checked; save(PREFS, pr);
    document.body.classList.toggle("hide-done", box.checked);
  });
}

/* ---------- source filters in each practice list ---------- */
const KIND_LABEL = { cw: "Practice final", mock: "Mock Test 2", ps: "Problem sets", new: "New" };
function setupFilters() {
  $$(".pf-bar").forEach((bar) => {
    const list = $$(".problem", bar.parentElement);
    const kinds = Object.keys(KIND_LABEL).filter((k) => list.some((el) => el.dataset.src === k));
    const make = (kind, text) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.kind = kind;
      b.setAttribute("aria-pressed", kind === "all" ? "true" : "false");
      const n = kind === "all" ? list.length : list.filter((el) => el.dataset.src === kind).length;
      b.innerHTML = `${text} <span class="chip-n">${n}</span>`;
      b.addEventListener("click", () => applyFilter(bar, kind));
      return b;
    };
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Show problems from");
    bar.append(make("all", "All"), ...kinds.map((k) => make(k, KIND_LABEL[k])));
  });
}
function applyFilter(bar, kind) {
  $$(".chip", bar).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kind === kind)));
  $$(".problem", bar.parentElement).forEach((el) => {
    el.classList.toggle("filtered-out", kind !== "all" && el.dataset.src !== kind);
  });
}
// Make sure a linked problem is visible even if a filter or "hide checked off" would hide it.
function revealTarget() {
  const id = decodeURIComponent(location.hash.slice(1));
  const el = id && document.getElementById(id);
  if (!el || !el.classList.contains("problem")) return;
  if (el.classList.contains("filtered-out")) {
    const bar = $(".pf-bar", el.closest(".practice"));
    if (bar) applyFilter(bar, "all");
  }
  $$(".problem.force-show").forEach((p) => p.classList.remove("force-show"));
  el.classList.add("force-show");
  requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
}

/* ---------- hint / solution labels ---------- */
function setupReveals(root = document) {
  $$("details.hint, details.solution", root).forEach((d) => {
    const s = $("summary", d);
    const closed = d.classList.contains("hint") ? "Hint" : "Show solution";
    const open = d.classList.contains("hint") ? "Hide hint" : "Hide solution";
    const sync = () => { s.textContent = d.open ? open : closed; };
    d.addEventListener("toggle", sync);
    sync();
  });
}

/* ---------- definition cards ---------- */
function setupCards() {
  $$("[data-cards]").forEach((b) =>
    b.addEventListener("click", () => {
      const open = b.dataset.cards === "open";
      $$("#defs details.card").forEach((d) => { d.open = open; });
    })
  );
}

/* ---------- navigation ---------- */
function setupNav() {
  const side = $(".sidebar");
  const btn = $(".menu-btn");
  const scrim = $(".scrim");
  const links = $$(".sidebar nav a[href^='#']");
  const targets = links
    .map((a) => ({ a, el: document.getElementById(a.getAttribute("href").slice(1)) }))
    .filter((t) => t.el);

  let ticking = false;
  const update = () => {
    ticking = false;
    const line = window.innerHeight * 0.25;
    let current = targets[0];
    for (const t of targets) if (t.el.getBoundingClientRect().top <= line) current = t;
    // prefer the deepest section that contains the reading line
    links.forEach((a) => a.classList.remove("active"));
    $$(".navchap").forEach((c) => c.classList.remove("open", "current"));
    if (!current) return;
    current.a.classList.add("active");
    const chap = current.a.closest(".navchap");
    if (chap) chap.classList.add("open", "current");
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();

  const setOpen = (open) => {
    side.classList.toggle("open", open);
    scrim.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    document.body.classList.toggle("menu-open", open);
  };
  btn.addEventListener("click", () => setOpen(!side.classList.contains("open")));
  scrim.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && side.classList.contains("open")) { setOpen(false); btn.focus(); }
  });
  links.forEach((a) => a.addEventListener("click", () => setOpen(false)));
}

/* ---------- countdown to the exam ---------- */
const EXAM = new Date("2026-12-15T07:45:00-05:00");
function setupCountdown() {
  const tick = () => {
    const ms = EXAM - Date.now();
    const long = $("[data-countdown-long]");
    const side = $("[data-countdown]");
    const short = $("[data-countdown-short]");
    if (ms <= 0) {
      if (long) long.textContent = "Exam day. Good luck.";
      if (side) side.textContent = "Tue Dec 15, 7:45 AM, USLB 110";
      if (short) short.textContent = "";
      return;
    }
    const h = Math.floor(ms / 3.6e6);
    const d = Math.floor(h / 24), hr = h % 24, min = Math.floor((ms % 3.6e6) / 6e4);
    const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
    const span = d > 0 ? `${plural(d, "day")}, ${plural(hr, "hour")}` : h > 0 ? `${plural(hr, "hour")}, ${plural(min, "minute")}` : plural(min, "minute");
    if (long) long.innerHTML = `<strong>${span}</strong> to go`;
    if (side) side.textContent = `Final in ${span} · Tue Dec 15, 7:45 AM, USLB 110`;
    if (short) short.textContent = d > 0 ? `Final in ${d}d ${hr}h` : `Final in ${hr}h ${min}m`;
  };
  tick();
  setInterval(tick, 30000);
}

/* ---------- timed mock final ---------- */
const MOCK_MIX = { 10: { 6: 3, 7: 3, 4: 2, 5: 2 }, 5: { 6: 2, 7: 1, 4: 1, 5: 1 } };
const CH_NAME = { 4: "Number theory and proof", 5: "Sequences and induction", 6: "Set theory", 7: "Functions" };
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function setupMock() {
  const sec = $("#mock");
  if (!sec) return;
  const list = $(".mock-list", sec);
  const bar = $(".mock-bar", sec);
  const timeEl = $(".mock-time", sec);
  const pauseBtn = $("#mock-pause");
  let left = 0, total = 0, timer = null, paused = false;

  const fmt = (s) => {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
  };
  const stop = () => { clearInterval(timer); timer = null; };
  const run = () => {
    stop();
    timer = setInterval(() => {
      if (paused) return;
      left = Math.max(0, left - 1);
      timeEl.textContent = fmt(left);
      if (left === 0) { stop(); timeEl.textContent = "Time is up"; sec.classList.add("time-up"); }
    }, 1000);
  };

  $("#mock-build").addEventListener("click", () => {
    const n = Number($("input[name=mock-len]:checked", sec).value);
    const fresh = $("#mock-fresh").checked;
    const progress = load(STORE);
    const picked = [];
    Object.entries(MOCK_MIX[n]).forEach(([ch, count]) => {
      // Problem-set entries are short summaries, so the mock final draws from full exam-style statements only.
      let pool = shuffle(chapterProblems().filter((el) => el.dataset.ch === ch && el.dataset.src !== "ps"));
      if (fresh) pool = [...pool.filter((el) => !progress[el.id]), ...pool.filter((el) => progress[el.id])];
      picked.push(...pool.slice(0, count));
    });
    list.innerHTML = "";
    picked.forEach((el, i) => {
      const li = document.createElement("li");
      li.className = "mock-item";
      const title = $(".ptitle h4", el).innerHTML;
      li.innerHTML = `
        <div class="mock-head"><h4>Question ${i + 1}</h4><span class="src">Chapter ${el.dataset.ch} · ${CH_NAME[el.dataset.ch]}</span></div>
        <div class="stmt">${$(".stmt", el).innerHTML}</div>
        <div class="mock-after">
          <details class="solution"><summary>Show solution</summary><div class="sol">${$(".sol", el).innerHTML}</div></details>
          <a class="mock-src" href="#${el.id}">${title} · open in chapter ${el.dataset.ch}</a>
        </div>`;
      list.append(li);
    });
    setupReveals(list);
    total = left = n * 12 * 60;
    paused = false;
    pauseBtn.textContent = "Pause";
    timeEl.textContent = fmt(left);
    sec.classList.remove("finished", "time-up");
    sec.classList.add("running");
    bar.hidden = false;
    run();
    list.scrollIntoView({ block: "start" });
  });

  pauseBtn.addEventListener("click", () => {
    paused = !paused;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    sec.classList.toggle("paused", paused);
  });
  $("#mock-finish").addEventListener("click", () => {
    stop();
    const used = total - left;
    sec.classList.remove("running", "paused");
    sec.classList.add("finished");
    timeEl.textContent = `Finished in ${fmt(used)}`;
    list.scrollIntoView({ block: "start" });
  });
}

/* ---------- truth table tool ---------- */
// Grammar (lowest to highest precedence):
//   iff  := imp ( "<->" imp )*
//   imp  := or ( "->" imp )?          (right-associative)
//   or   := and ( ("v" | "|" | "xor") and )*
//   and  := not ( ("^" | "&") not )*
//   not  := "~" not | "(" iff ")" | variable
function tokenize(src) {
  const s = src
    .replace(/¬|!/g, "~")
    .replace(/∧|&&|\^|&/g, " & ")
    .replace(/∨|\|\|/g, " | ")
    .replace(/⊕/g, " xor ")
    .replace(/↔|⇔|<=>|<->/g, " ⇔ ")
    .replace(/→|⇒|=>|->/g, " ⇒ ");
  const toks = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "⇔") { toks.push("<->"); i++; continue; }
    if (c === "⇒") { toks.push("->"); i++; continue; }
    if (s.startsWith("xor", i) && !/[a-z]/i.test(s[i + 3] || "")) { toks.push("xor"); i += 3; continue; }
    if ("~&|()".includes(c)) { toks.push(c); i++; continue; }
    if (c === "v" && !/[a-z]/i.test(s[i + 1] || "")) { toks.push("|"); i++; continue; }
    if (c === "+") { toks.push("xor"); i++; continue; }
    if (/[a-zA-Z]/.test(c)) { toks.push({ v: c }); i++; continue; }
    throw new Error(`I don't understand "${c}"`);
  }
  return toks;
}
function parse(src) {
  const t = tokenize(src);
  let i = 0;
  const peek = () => t[i];
  const eat = (x) => { if (t[i] === x) { i++; return true; } return false; };
  function iff() { let l = imp(); while (eat("<->")) l = { op: "<->", a: l, b: imp() }; return l; }
  function imp() { const l = or(); if (eat("->")) return { op: "->", a: l, b: imp() }; return l; }
  function or() {
    let l = and();
    for (;;) {
      if (eat("|")) l = { op: "|", a: l, b: and() };
      else if (eat("xor")) l = { op: "xor", a: l, b: and() };
      else return l;
    }
  }
  function and() { let l = not(); while (eat("&")) l = { op: "&", a: l, b: not() }; return l; }
  function not() {
    if (eat("~")) return { op: "~", a: not() };
    if (eat("(")) { const e = iff(); if (!eat(")")) throw new Error("Missing )"); return e; }
    const tok = peek();
    if (tok && tok.v) { i++; return { v: tok.v }; }
    throw new Error("Expected a letter, ~ or (");
  }
  const tree = iff();
  if (i !== t.length) throw new Error("Extra symbols at the end");
  return tree;
}
const SYM = { "&": "∧", "|": "∨", "->": "→", "<->": "↔", xor: "⊕" };
function show(n, top = true) {
  if (n.v) return n.v;
  if (n.op === "~") return "~" + show(n.a, false);
  const s = `${show(n.a, false)} ${SYM[n.op]} ${show(n.b, false)}`;
  return top ? s : `(${s})`;
}
function evaluate(n, env) {
  if (n.v) return env[n.v];
  const a = evaluate(n.a, env);
  if (n.op === "~") return !a;
  const b = evaluate(n.b, env);
  switch (n.op) {
    case "&": return a && b;
    case "|": return a || b;
    case "xor": return a !== b;
    case "->": return !a || b;
    case "<->": return a === b;
  }
}
function vars(n, set = new Set()) {
  if (n.v) set.add(n.v); else { vars(n.a, set); if (n.b) vars(n.b, set); }
  return set;
}
function subformulas(n, list = []) {
  if (n.v) return list;
  subformulas(n.a, list);
  if (n.b) subformulas(n.b, list);
  const key = show(n);
  if (!list.some((x) => show(x) === key)) list.push(n);
  return list;
}
function buildTable() {
  const out = document.getElementById("tt-out");
  const s1 = document.getElementById("tt-a").value.trim();
  const s2 = document.getElementById("tt-b").value.trim();
  out.innerHTML = "";
  try {
    if (!s1) throw new Error("Type a statement form first.");
    const A = parse(s1);
    const B = s2 ? parse(s2) : null;
    const vs = [...vars(A, B ? vars(B) : new Set())].sort();
    if (vs.length > 6) throw new Error("Six variables at most, please.");
    const cols = subformulas(A);
    if (B) subformulas(B).forEach((c) => { if (!cols.some((x) => show(x) === show(c))) cols.push(c); });
    const keyA = show(A), keyB = B ? show(B) : null;
    let html = '<div class="table-wrap"><table><tr>';
    vs.forEach((v) => (html += `<th>${v}</th>`));
    cols.forEach((c) => {
      const k = show(c);
      html += `<th class="${k === keyA || k === keyB ? "hl" : ""}">${k}</th>`;
    });
    html += "</tr>";
    let allA = true, noneA = true, same = true;
    const rows = 1 << vs.length;
    for (let r = 0; r < rows; r++) {
      const env = {};
      vs.forEach((v, j) => (env[v] = !((r >> (vs.length - 1 - j)) & 1)));
      html += "<tr>";
      vs.forEach((v) => (html += `<td>${env[v] ? "T" : "F"}</td>`));
      cols.forEach((c) => {
        const k = show(c);
        const val = evaluate(c, env);
        html += `<td class="${k === keyA || k === keyB ? "hl" : ""}">${val ? "T" : "F"}</td>`;
      });
      html += "</tr>";
      const a = evaluate(A, env);
      if (a) noneA = false; else allA = false;
      if (B && a !== evaluate(B, env)) same = false;
    }
    html += "</table></div>";
    let verdict = `<p class="verdict">${keyA} is ${allA ? "a tautology (always T)." : noneA ? "a contradiction (always F)." : "neither a tautology nor a contradiction."}</p>`;
    if (B) verdict += `<p class="verdict">${same ? `Equivalent: ${keyA} ⇔ ${keyB}. The two columns match in every row.` : `Not equivalent: ${keyA} and ${keyB} differ in at least one row.`}</p>`;
    out.innerHTML = html + verdict;
  } catch (e) {
    out.innerHTML = `<p class="err">${e.message}</p>`;
  }
}
function setupTool() {
  const btn = document.getElementById("tt-go");
  if (!btn) return;
  btn.addEventListener("click", buildTable);
  ["tt-a", "tt-b"].forEach((id) =>
    document.getElementById(id).addEventListener("keydown", (e) => { if (e.key === "Enter") buildTable(); })
  );
}


/* ---------- start ---------- */
document.addEventListener("DOMContentLoaded", () => {
  renderMath();
  setupProgress();
  setupHideDone();
  setupFilters();
  setupReveals();
  setupCards();
  setupNav();
  setupCountdown();
  setupMock();
  setupTool();
  window.addEventListener("hashchange", revealTarget);
  if (location.hash) revealTarget();
});
