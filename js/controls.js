/* ---------- Controls ---------- */
DEMOS.forEach((d) => {
  d.code = listing(d);
  d.states = resolve(d);
  d.hasStatic = d.steps.some((st) => "stat" in st);
  d.kinds = new Set(d.states.flatMap((s) => s.frames.map((f) => f.kind)));
  if (d.hasStatic) d.kinds.add("static");
  validate(d);
});
setLayout();
narrowQuery.addEventListener("change", () => {
  setLayout();
  go(i);
});

let d,
  i = 0;
const $ = (id) => document.getElementById(id);

function go(n) {
  i = Math.max(0, Math.min(d.states.length - 1, n));
  const s = d.states[i];
  drawVisualization(d, s);
  setCaption(s.cap);
  const term = $("term");
  term.textContent = "";
  s.out.forEach((l) => term.appendChild(document.createTextNode(l + "\n")));
  const dim = (text) => {
    const sp = document.createElement("span");
    sp.className = "dim";
    sp.textContent = text;
    term.appendChild(sp);
  };
  if (s.exit !== undefined) dim("[process exited with status " + s.exit + "]");
  else if (!s.out.length) dim("(no output yet)");
  // A program that never prints gets no terminal until it exits
  term.hidden = s.exit === undefined && !d.states.some((x) => x.out.length);
  $("ctr").textContent = i + 1 + " / " + d.states.length;
  $("prev").disabled = i === 0;
  $("next").disabled = i === d.states.length - 1;
}

// Caption text, with `backticked` parts shown as code.
function setCaption(text) {
  const cap = $("cap");
  cap.textContent = "";
  text.split("`").forEach((part, k) => {
    if (k % 2) {
      const c = document.createElement("code");
      c.textContent = part;
      cap.appendChild(c);
    } else cap.appendChild(document.createTextNode(part));
  });
}

function pick(id) {
  d = DEMOS.find((x) => x.id === id);
  document.querySelectorAll("#tabs .nb").forEach((b) => {
    b.classList.toggle("on", b.dataset.id === id);
    if (b.dataset.id === id) b.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  $("srcTitle").textContent = "The code: " + d.title;
  $("src").textContent = d.src;
  $("build").textContent = d.build;
  const ol = $("sess");
  ol.textContent = "";
  d.lldb.forEach(([cmd, does, expect]) => {
    const li = document.createElement("li");
    const pre = document.createElement("pre");
    pre.textContent = cmd;
    li.appendChild(pre);
    const p1 = document.createElement("div");
    p1.innerHTML = '<span class="lbl">Does:</span> ';
    p1.appendChild(document.createTextNode(does));
    li.appendChild(p1);
    const p2 = document.createElement("div");
    p2.innerHTML = '<span class="lbl">Expect:</span> ';
    p2.appendChild(document.createTextNode(expect));
    li.appendChild(p2);
    ol.appendChild(li);
  });
  $("sessNote").textContent = d.sessNote;
  try {
    history.replaceState(null, "", "#" + id);
  } catch (e) {}
  go(0);
}

DEMOS.forEach((x, k) => {
  const b = document.createElement("button");
  b.className = "nb";
  b.dataset.id = x.id;
  b.textContent = k + 1 + ". " + x.tab;
  b.onclick = () => pick(x.id);
  $("tabs").appendChild(b);
});
$("prev").onclick = () => go(i - 1);
$("next").onclick = () => go(i + 1);
document.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") go(i + 1);
  if (e.key === "ArrowLeft") go(i - 1);
});
const fromHash = location.hash.slice(1);
pick(DEMOS.some((x) => x.id === fromHash) ? fromHash : "run");
