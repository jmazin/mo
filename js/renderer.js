/* ---------- Preparing the data ---------- */
// The diagram's listing: src with indents halved and any abbreviations applied, so lines fit.
function listing(d) {
  return d.src.split("\n").map((line) => {
    line = line.replace(/^ +/, (m) => " ".repeat(m.length / 2));
    (d.abbrev || []).forEach(([from, to]) => {
      line = line.replace(from, to);
    });
    return line;
  });
}

// Expand each step into the full state it shows, filling in what carries over.
const PC_FIELDS = ["pc", "pcAddr", "where", "note"];
function resolve(d) {
  let prev = { pc: null, pcAddr: null, where: null, note: null, sp: null, frames: [], stat: [], arrow: null, out: [] };
  return d.steps.map((st) => {
    const s = Object.assign({}, prev, { r3: ["—", ""], exit: undefined, cap: st.cap });
    if ("pc" in st) {
      PC_FIELDS.forEach((k) => {
        s[k] = st[k] ?? null;
      });
      if (s.pc && s.pcAddr == null && d.codeAddr) s.pcAddr = d.codeAddr[s.pc - 1];
    } else {
      PC_FIELDS.forEach((k) => {
        if (k in st) s[k] = st[k];
      });
    }
    ["sp", "frames", "stat", "arrow"].forEach((k) => {
      if (k in st) s[k] = st[k];
    });
    if ("r3" in st) s.r3 = Array.isArray(st.r3) ? st.r3 : [st.r3, ""];
    if (st.print) s.out = prev.out.concat(st.print);
    if ("exit" in st) s.exit = st.exit;
    return (prev = s);
  });
}

// Check that the made-up addresses agree with each other. Warnings go to the console.
function validate(d) {
  const warn = (k, msg) => console.warn(`[stack-frame] ${d.id}, step ${k + 1}: ${msg}`);
  const addrsIn = (text) => (text.match(/0x[0-9a-fA-F]{4,}/g) || []).map(Number);
  const known = new Set((d.codeAddr || []).filter((a) => a != null));
  const slots = [];
  d.states.forEach((s) => {
    if (s.pcAddr != null) known.add(s.pcAddr);
    if (s.sp && typeof s.sp[1] === "number") known.add(s.sp[1]);
    s.frames
      .map((f) => f.rows)
      .concat([s.stat])
      .forEach((rows) =>
        rows.forEach(([a, label]) => {
          slots.push(a);
          addrsIn(label).forEach((x) => known.add(x));
        }),
      );
  });
  const isKnown = (a) => known.has(a) || slots.some((b) => a >= b && a < b + 8);
  const pcAddrs = new Set(d.states.map((s) => s.pcAddr));
  const rows = rulerRows(d);

  d.states.forEach((s, k) => {
    if (s.pc != null && !(d.code[s.pc - 1] || "").trim()) warn(k, `pc ${s.pc} is not a line of code`);
    if (s.pc != null && d.codeAddr && d.codeAddr[s.pc - 1] == null) warn(k, `line ${s.pc} has no code address`);
    s.frames.forEach((f, j) => {
      const as = f.rows.map((r) => r[0]);
      if (as.some((a, m) => m && a >= as[m - 1])) warn(k, `${f.n}: rows are not in descending address order`);
      const below = s.frames[j + 1];
      if (below && below.rows.length && as[as.length - 1] <= below.rows[0][0]) warn(k, `${f.n} overlaps ${below.n}`);
      if (as.some((a) => a > RULER_TOP || (RULER_TOP - a) % 8 || (RULER_TOP - a) / 8 >= rows))
        warn(k, `${f.n}: an address is not on the ruler`);
      f.rows.forEach(([, label]) => {
        const m = label.match(/^return to: (0x[0-9a-f]+)/);
        if (m && !pcAddrs.has(Number(m[1]))) warn(k, `${f.n} returns to ${m[1]}, but no step has the PC there`);
      });
    });
    if (s.arrow) {
      const liveSlots = s.frames
        .filter((f) => f.kind !== "ghost")
        .flatMap((f) => f.rows.map((r) => r[0]))
        .concat(s.stat.map(([a]) => a));
      s.arrow.forEach((a) => liveSlots.includes(a) || warn(k, `the arrow ends at ${hex(a)}, which isn't a slot of a live frame`));
    }
    const live = s.frames.filter((f) => f.kind !== "ghost"),
      top = live[live.length - 1];
    if (top && top.kind !== "lib" && s.sp && typeof s.sp[1] === "number" && s.sp[1] !== top.rows[top.rows.length - 1][0])
      warn(k, `SP ${hex(s.sp[1])} is not at the bottom of ${top.n}`);
    addrsIn(s.cap).forEach((a) => isKnown(a) || warn(k, `the caption mentions ${hex(a)}, which isn't in this demo's data`));
  });
}

/* ---------- Rendering ---------- */
const NS = "http://www.w3.org/2000/svg";
const svg = document.getElementById("dia");
let root = svg; // where el() puts elements that don't name a parent
function el(tag, attrs, text, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  (parent || root).appendChild(e);
  return e;
}
function group(cls, parent, extra) {
  return el("g", Object.assign({ class: cls }, extra || {}), null, parent);
}

// How each kind of block looks: group colour class, rect class, fade. Shared by the diagram and the legend.
const KIND = {
  active: { g: "c-purple" },
  caller: { g: "", rect: "box" },
  lib: { g: "c-gray" },
  static: { g: "c-teal" },
  ghost: { g: "", rect: "ghost", opacity: 0.45 },
};
function kindGroup(kind) {
  const k = KIND[kind];
  return group(k.g, null, k.opacity ? { opacity: k.opacity } : {});
}
function kindRect(kind, attrs, parent) {
  const k = KIND[kind];
  if (k.rect) attrs.class = k.rect;
  attrs["stroke-width"] = kind === "ghost" ? 1 : 0.5;
  return el("rect", attrs, null, parent);
}

function drawProcessor(d, s, x, w) {
  const regs = [
    [s.pc ? "line " + s.pc : s.where || "", s.pcAddr != null ? hex(s.pcAddr) : ""],
    s.sp ? [s.sp[0], typeof s.sp[1] === "number" ? hex(s.sp[1]) : s.sp[1]] : ["—", ""],
    s.r3,
  ];
  const g = group("c-blue");
  // Narrow: one strip, title above three registers side by side. Wide: a column of three.
  const bw = narrow ? (w - 28) / 3 : w - 16;
  el("rect", { x, y: 50, width: w, height: narrow ? 74 : 180, rx: 12, "stroke-width": 0.5 }, null, g);
  el(
    "text",
    { class: "th", x: x + w / 2, y: narrow ? 63 : 68, "text-anchor": "middle", "dominant-baseline": "central" },
    "processor",
    g,
  );
  ["PC (rip)", "SP (rsp)", d.r3].forEach((label, k) => {
    const bx = narrow ? x + 8 + k * (bw + 6) : x + 8,
      y = narrow ? 76 : 84 + k * 46;
    el("rect", { class: "box", x: bx, y, width: bw, height: 40, rx: 4, "stroke-width": 0.5 });
    const name = el("text", { class: "ts", x: bx + 8, y: y + 12, "dominant-baseline": "central" }, label);
    const side = el(
      "text",
      { class: "ts mono", x: bx + bw - 8, y: y + 12, "text-anchor": "end", "dominant-baseline": "central" },
      regs[k][1],
    );
    // Drop the small label when the box is too narrow for both, rather than overlap them
    if (name.getComputedTextLength() + side.getComputedTextLength() + 22 > bw) side.remove();
    el(
      "text",
      { class: "t mono", x: bx + 8, y: y + 29, "dominant-baseline": "central", style: `font-size:${narrow ? 12 : 13}px` },
      regs[k][0],
    );
  });
}

function drawLegend(d) {
  // Only the kinds this demo actually draws
  const items = [
    ["active", "active frame"],
    ["caller", "caller frame"],
    ["lib", "library frame"],
    ["static", d.regionName || "static data"],
    ["ghost", "popped", "(bytes remain)"],
  ].filter(([kind]) => d.kinds.has(kind));
  if (narrow) {
    // Side by side on one line, wrapping when the next item doesn't fit
    let x = 24,
      y = 132;
    items.forEach(([kind, ...lines]) => {
      const t = el("text", { class: "ts", x: x + 22, y: y + 7, "dominant-baseline": "central" }, lines.join(" "));
      const w = 22 + t.getComputedTextLength();
      if (x > 24 && x + w > VIEW_NARROW - 20) {
        x = 24;
        y += 20;
        t.setAttribute("x", x + 22);
        t.setAttribute("y", y + 7);
      }
      kindRect(kind, { x, y, width: 16, height: 14, rx: 3 }, group(KIND[kind].g));
      x += w + 16;
    });
    return y + 24;
  }
  items.forEach(([kind, ...lines], k) => {
    const y = 262 + k * 24;
    kindRect(kind, { x: 24, y, width: 16, height: 14, rx: 3 }, group(KIND[kind].g)); // not faded, so it stays visible
    lines.forEach((t, m) => el("text", { class: "ts", x: 48, y: y + 7 + m * 15, "dominant-baseline": "central" }, t));
  });
}

/* Address-ruler layout: every 8-byte stack slot from 0xfff8 down gets a row, and frames sit on the rows they
occupy. Static data is far below the stack, so it gets its own rows at the bottom, after a gap. */
const RULER_TOP = 0xfff8,
  ROW_H = 20,
  ROW_Y0 = 102,
  STATIC_Y0 = 344;
const rulerRows = (d) => (d.hasStatic ? 10 : 16);
const WX = 186,
  WW = 350; // working data box: left edge, width
const PX = WX + WW + 20; // stored program box: left edge
// Wide screens: processor, working data and stored program side by side, each 380 tall. Narrow screens: one
// column, so the text scales up, with every box only as tall as what it holds: a processor strip and the legend,
// then working data (only the stack rows the demo uses), then the stored program.
const narrowQuery = window.matchMedia("(max-width: 640px)");
const VIEW_NARROW = 420; // narrow: wide enough for the longest code line
let narrow = false,
  PW = 384; // stored program box: width
function setLayout() {
  narrow = narrowQuery.matches;
  PW = narrow ? VIEW_NARROW - 40 : 384;
}

// Narrow: how many stack rows a demo needs (its deepest frame, plus room for the "free stack space" label), and
// the most static rows any step shows, so the boxes keep one size while stepping through a demo.
function narrowRows(d) {
  let deepest = RULER_TOP,
    stat = 0;
  d.states.forEach((s) => {
    s.frames.forEach((f) => (deepest = Math.min(deepest, f.rows[f.rows.length - 1][0])));
    if (typeof (s.sp && s.sp[1]) === "number") deepest = Math.min(deepest, s.sp[1]);
    stat = Math.max(stat, s.stat.length);
  });
  return { rows: Math.min(rulerRows(d), Math.max(7, (RULER_TOP - deepest) / 8 + 4)), stat };
}

// A frame or the static data: a box over its rows, a label in each row, and a bracket with the name beside it.
// items: [y, label] per row, top first.
function drawBlock(name, kind, items, sub) {
  const top = items[0][0],
    bottom = items[items.length - 1][0] + ROW_H;
  const fg = kindGroup(kind);
  kindRect(kind, { x: WX + 90, y: top + 1, width: 140, height: bottom - top - 2, rx: 4 }, fg);
  items.forEach(([y, label], k) => {
    if (k)
      el(
        "line",
        { x1: WX + 96, x2: WX + 224, y1: y, y2: y, style: "stroke:currentColor;stroke-width:0.5;opacity:.25" },
        null,
        fg,
      );
    el("text", { class: "ts", x: WX + 98, y: y + ROW_H / 2, "dominant-baseline": "central" }, label, fg);
  });
  const line = (x1, x2, y1, y2) => el("line", { x1, x2, y1, y2, style: "stroke:var(--muted);stroke-width:1" }, null, fg);
  line(WX + 238, WX + 238, top + 3, bottom - 3);
  line(WX + 234, WX + 238, top + 3, top + 3);
  line(WX + 234, WX + 238, bottom - 3, bottom - 3);
  el("text", { class: "th", x: WX + 244, y: top + ROW_H / 2, "dominant-baseline": "central", style: "font-size:12px" }, name, fg);
  (sub || []).forEach((t, k) =>
    el(
      "text",
      {
        class: "ts",
        x: WX + 244,
        y: top + ROW_H / 2 + 16 + k * 14,
        "dominant-baseline": "central",
        style: "font-size:11px",
      },
      t,
      fg,
    ),
  );
}

// A pointer: from the right of the pointer's row, up the right edge of the boxes, into the row it points at.
// Where a slot's label ends, so the pointer arrow can start and end just past the text instead of crossing it
function labelEnd(label) {
  const t = el("text", { class: "ts", x: WX + 98, y: -100 }, label);
  const end = WX + 98 + t.getComputedTextLength();
  t.remove();
  return end;
}

function drawPointer(y1, y2, fromLabel, toLabel) {
  const g = group(""),
    x1 = labelEnd(fromLabel) + 4,
    x2 = labelEnd(toLabel) + 4,
    xr = Math.min(WX + 228, Math.max(WX + 222, x1 + 8, x2 + 14)),
    dir = y2 < y1 ? -1 : 1;
  el(
    "path",
    {
      d: `M ${x1} ${y1} H ${xr - 4} Q ${xr} ${y1} ${xr} ${y1 + 4 * dir} V ${y2 - 4 * dir} Q ${xr} ${y2} ${xr - 4} ${y2} H ${x2 + 6}`,
      style: "fill:none;stroke:var(--ptr);stroke-width:1.5",
    },
    null,
    g,
  );
  el("path", { d: `M ${x2} ${y2} l 7 -4 v 8 z`, style: "fill:var(--ptr);stroke:none" }, null, g);
}

function addrLabel(a, y) {
  el(
    "text",
    {
      class: "ts mono",
      x: WX + 84,
      y: y + ROW_H / 2,
      "text-anchor": "end",
      "dominant-baseline": "central",
      style: "font-size:11px",
    },
    hex(a),
  );
}

function drawVisualization(d, s) {
  svg.textContent = "";
  root = svg;
  drawProcessor(d, s, 20, narrow ? VIEW_NARROW - 40 : 150);
  const legendEnd = drawLegend(d);

  // Working data box size. Narrow: just the rows used, static data right under them, then the box ends.
  const nr = narrow && narrowRows(d),
    rows = narrow ? nr.rows : rulerRows(d),
    rulerEnd = ROW_Y0 + rows * ROW_H,
    staticY0 = narrow ? rulerEnd + 30 : STATIC_Y0,
    workH = narrow ? (d.hasStatic ? staticY0 + Math.max(nr.stat * ROW_H, 46) + 8 : rulerEnd + 12) - 50 : 380,
    workDY = narrow ? legendEnd - 50 : 0;
  if (narrow) root = group("", svg, { transform: `translate(${20 - WX} ${workDY})` });

  // Working data as a column of addresses
  let g = group("c-coral");
  const ww = narrow ? PW : WW; // narrow: as wide as the stored program row below it
  el("rect", { x: WX, y: 50, width: ww, height: workH, rx: 12, "stroke-width": 0.5 }, null, g);
  el(
    "text",
    { class: "th", x: WX + ww / 2, y: 66, "text-anchor": "middle", "dominant-baseline": "central" },
    "p1 working data",
    g,
  );
  el(
    "text",
    { class: "ts", x: WX + ww / 2, y: 84, "text-anchor": "middle", "dominant-baseline": "central" },
    "stack: high addresses at the top",
    g,
  );
  const rowY = (a) => ROW_Y0 + ((RULER_TOP - a) / 8) * ROW_H;
  for (let k = 0; k < rows; k++) {
    const a = RULER_TOP - k * 8,
      y = rowY(a);
    addrLabel(a, y);
    el("rect", {
      x: WX + 90,
      y: y + 1,
      width: 140,
      height: ROW_H - 2,
      rx: 3,
      style: "fill:none;stroke:var(--border);stroke-width:0.5;opacity:.7",
    });
  }
  let lowest = RULER_TOP + 8;
  s.frames.forEach((f) => {
    drawBlock(
      f.n,
      f.kind,
      f.rows.map(([a, label]) => [rowY(a), label]),
    );
    lowest = Math.min(lowest, f.rows[f.rows.length - 1][0]);
  });
  // The SP arrow only when SP is on the ruler, not up in the startup code's frames.
  const sp = s.sp && s.sp[1];
  if (typeof sp === "number" && sp <= RULER_TOP)
    el(
      "text",
      { class: "th", x: WX + 10, y: rowY(sp) + ROW_H / 2, "dominant-baseline": "central", style: "font-size:12px" },
      "SP ▸",
    );
  const freeRow = Math.max(rowY(lowest) + ROW_H * 3, ROW_Y0 + ROW_H * 6);
  if (freeRow < rulerEnd)
    el(
      "text",
      { class: "ts", x: WX + 160, y: freeRow + ROW_H / 2, "text-anchor": "middle", "dominant-baseline": "central" },
      "free stack space",
    );

  // Static data, far below the stack
  if (d.hasStatic) {
    el(
      "text",
      { class: "ts", x: WX + 160, y: (rulerEnd + staticY0) / 2, "text-anchor": "middle", "dominant-baseline": "central" },
      "⋮",
    );
    s.stat.forEach(([a], k) => addrLabel(a, staticY0 + k * ROW_H));
    if (s.stat.length) {
      drawBlock(
        d.regionName || "static data",
        "static",
        s.stat.map(([, label], k) => [staticY0 + k * ROW_H, label]),
        d.statScope && [d.statScope, "can use it"],
      );
    } else if (d.regionName) {
      el(
        "text",
        { class: "ts", x: WX + 98, y: staticY0 + ROW_H / 2, "dominant-baseline": "central" },
        "heap: nothing allocated",
      );
    }
  }

  // Drawn last, so the heap and static blocks don't cover it
  if (s.arrow) {
    const targetIndex = s.stat.findIndex(([a]) => a === s.arrow[1]);
    const targetY = targetIndex < 0 ? rowY(s.arrow[1]) : staticY0 + targetIndex * ROW_H;
    const labelAt = (addr) => {
      const row = s.frames
        .filter((f) => f.kind !== "ghost")
        .flatMap((f) => f.rows)
        .concat(s.stat)
        .find(([a]) => a === addr);
      return row ? row[1] : "";
    };
    drawPointer(rowY(s.arrow[0]) + ROW_H / 2, targetY + ROW_H / 2, labelAt(s.arrow[0]), labelAt(s.arrow[1]));
  }

  // Stored program with an address column. Long listings get tighter line spacing so they fit.
  root = svg;
  const Y0 = narrow ? 100 : 112,
    STEP = Math.min(narrow ? 16 : 20, Math.floor(284 / Math.max(1, d.code.length - 1))),
    lastY = Y0 + (d.code.length - 1) * STEP,
    noteY = narrow ? lastY + STEP / 2 + 14 : 414,
    progDY = narrow ? workDY + workH + 8 : 0,
    // Narrow: room for a note under the code only if some step of this demo has one
    progH = narrow ? (d.states.some((x) => x.note) ? noteY + 14 : lastY + STEP / 2 + 8) - 50 : 380;
  g = group("c-amber", null, narrow ? { transform: `translate(${20 - PX} ${progDY})` } : {});
  el("rect", { x: PX, y: 50, width: PW, height: progH, rx: 12, "stroke-width": 0.5 }, null, g);
  if (s.pc)
    el(
      "rect",
      {
        x: PX + 6,
        y: Y0 + (s.pc - 1) * STEP - STEP / 2,
        width: PW - 12,
        height: STEP,
        rx: 3,
        style: "fill:#EF9F27;opacity:.38;stroke:none",
      },
      null,
      g,
    );
  el(
    "text",
    { class: "th", x: PX + PW / 2, y: narrow ? 63 : 66, "text-anchor": "middle", "dominant-baseline": "central" },
    "stored program",
    g,
  );
  el(
    "text",
    {
      class: "ts",
      x: PX + 46,
      y: narrow ? 80 : 88,
      "text-anchor": "end",
      "dominant-baseline": "central",
      style: "font-size:11px",
    },
    "address",
    g,
  );
  el(
    "text",
    { class: "ts", x: PX + 74, y: narrow ? 80 : 88, "dominant-baseline": "central", style: "font-size:11px" },
    "line · code",
    g,
  );
  d.code.forEach((line, k) => {
    const ly = Y0 + k * STEP,
      a = d.codeAddr && d.codeAddr[k];
    el(
      "text",
      {
        class: "ts mono",
        x: PX + 46,
        y: ly,
        "text-anchor": "end",
        "dominant-baseline": "central",
        style: "font-size:11px",
      },
      a != null ? hex(a) : "",
      g,
    );
    el(
      "text",
      {
        class: "ts mono",
        x: PX + 66,
        y: ly,
        "text-anchor": "end",
        "dominant-baseline": "central",
        style: "font-size:11px;opacity:.7",
      },
      String(k + 1),
      g,
    );
    const codeText = el(
      "text",
      { class: "ts mono", x: PX + 74, y: ly, "dominant-baseline": "central", style: "font-size:11px;white-space:pre" },
      line,
      g,
    );
    // Keep long lines inside the box without truncating the code.
    const codeWidth = PW - 82;
    if (codeText.getComputedTextLength() > codeWidth) {
      codeText.setAttribute("textLength", codeWidth);
      codeText.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
    // The instructions a line compiled to, when the demo names them (e.g. the { and } of a function)
    if (d.asm && d.asm[k + 1])
      el(
        "text",
        {
          class: "th mono",
          x: PX + 74 + (line.length + 3) * 6.6,
          y: ly,
          "dominant-baseline": "central",
          style: "font-size:11px",
        },
        "→ " + d.asm[k + 1],
        g,
      );
  });
  if (s.note)
    el(
      "text",
      {
        class: "th",
        x: PX + PW / 2,
        y: noteY,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        style: "font-size:12px",
      },
      s.note,
      g,
    );
  svg.setAttribute("viewBox", narrow ? `0 40 ${VIEW_NARROW} ${progDY + progH + 20}` : `0 40 ${PX + PW + 20} 400`);
}
