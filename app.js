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

/* ---------- "I can do this" checkboxes ---------- */
const STORE = "dm-final-progress-v1";
function loadProgress() {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
}
function saveProgress(p) {
  try { localStorage.setItem(STORE, JSON.stringify(p)); } catch {}
}
function setupProgress() {
  const progress = loadProgress();
  const problems = document.querySelectorAll(".problem[id]");
  problems.forEach((el) => {
    const title = el.querySelector(".ptitle");
    if (!title) return;
    const label = document.createElement("label");
    label.className = "gotit";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !!progress[el.id];
    el.classList.toggle("done", box.checked);
    box.addEventListener("change", () => {
      const p = loadProgress();
      if (box.checked) p[el.id] = 1; else delete p[el.id];
      saveProgress(p);
      el.classList.toggle("done", box.checked);
      updateBars();
    });
    label.append(box, document.createTextNode("I can do this cold"));
    title.append(label);
  });
  updateBars();
}
function updateBars() {
  const p = loadProgress();
  document.querySelectorAll("[data-progress]").forEach((bar) => {
    const scope = bar.getAttribute("data-progress");
    const items = scope === "all"
      ? document.querySelectorAll(".problem[id]")
      : document.querySelectorAll(`#${scope} .problem[id]`);
    const done = [...items].filter((el) => p[el.id]).length;
    const pct = items.length ? Math.round((100 * done) / items.length) : 0;
    const fill = bar.querySelector(".progress > div");
    if (fill) fill.style.width = pct + "%";
    const text = bar.querySelector(".ptext");
    if (text) text.textContent = `${done} of ${items.length} problems marked "can do cold"`;
  });
}

/* ---------- nav highlight + mobile menu ---------- */
function setupNav() {
  const links = [...document.querySelectorAll(".sidebar nav a")];
  const map = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const sections = [...document.querySelectorAll("main section[id]")];
  const obs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        links.forEach((a) => a.classList.remove("active"));
        const a = map.get(e.target.id);
        if (a) a.classList.add("active");
      }
    });
  }, { rootMargin: "-20% 0px -70% 0px" });
  sections.forEach((s) => obs.observe(s));

  const btn = document.querySelector(".menu-btn");
  const side = document.querySelector(".sidebar");
  if (btn) btn.addEventListener("click", () => side.classList.toggle("open"));
  links.forEach((a) => a.addEventListener("click", () => side.classList.remove("open")));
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

/* ---------- "Show solution" / "Hide solution" ---------- */
function setupSolutions() {
  document.querySelectorAll(".problem details").forEach((d) => {
    const s = d.querySelector("summary");
    if (!s) return;
    d.addEventListener("toggle", () => {
      s.textContent = d.open ? "Hide solution" : "Show solution";
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  setupSolutions();
  renderMath(document.body);
  setupProgress();
  setupNav();
  setupTool();
});
