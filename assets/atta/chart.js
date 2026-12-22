// Daily settled USDC, one bar per UTC day, coloured by which attacompute address was active.
// Built with createElementNS + textContent only.
import { utcDay } from "./data.js";

const NS = "http://www.w3.org/2000/svg";
const DAY = 86400000;
const usd = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (iso, opts = { month: "short", day: "numeric" }) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });

function el(tag, attrs, text) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

/** Days with no settlements are absent from the API; show them as real zeros. */
function fillGaps(days) {
  if (!days.length) return [];
  const known = new Map(days.map((d) => [d.day, d]));
  const out = [];
  const end = Date.parse(days.at(-1).day);
  for (let t = Date.parse(days[0].day); t <= end; t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    out.push(known.get(day) || { day, micro: 0, settles: 0, buyers: 0 });
  }
  return out;
}

function niceMax(v) {
  const step = 10 ** Math.floor(Math.log10(v || 1));
  return [1, 2, 4, 5, 10].map((m) => m * step).find((m) => m >= v);
}

export function createChart(root) {
  const plot = root.querySelector("[data-plot]");
  const tip = root.querySelector("[data-tip]");
  const table = root.querySelector("[data-table]");
  const ranges = [...root.querySelectorAll("[data-range]")];
  let all = [];
  let switchDay = null;
  let shown = [];
  let geo = null;
  let active = -1;
  let range = matchMedia("(width < 700px)").matches ? "90" : "all";

  function draw() {
    const width = Math.round(plot.clientWidth);
    if (!width || !all.length) return;
    shown = range === "all" ? all : all.slice(-Number(range));
    for (const b of ranges) b.setAttribute("aria-pressed", String(b.dataset.range === range));

    const height = Math.round(plot.clientHeight);
    const pad = { l: 44, r: 2, t: 34, b: 28 };
    const w = width - pad.l - pad.r;
    const h = height - pad.t - pad.b;
    const max = niceMax(Math.max(...shown.map((d) => d.micro / 1e6)));
    const slot = w / shown.length;
    const gap = slot > 7 ? 2 : slot > 3 ? 1 : 0.4;
    const y = (v) => pad.t + h - (v / max) * h;
    const svg = el("svg", { width, height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" });

    for (const v of [0, max / 2, max]) {
      svg.append(el("line", { class: v ? "grid" : "base", x1: pad.l, x2: width - pad.r, y1: y(v), y2: y(v) }));
      svg.append(el("text", { class: "tick", x: pad.l - 8, y: y(v) + 4, "text-anchor": "end" }, `$${v}`));
    }

    const bars = el("g");
    shown.forEach((d, i) => {
      const bh = d.micro ? Math.max(1.5, (d.micro / 1e6 / max) * h) : 0;
      const bw = slot - gap;
      const r = Math.min(bw / 2, bh, 3);
      const x = pad.l + i * slot + gap / 2;
      const top = pad.t + h - bh;
      bars.append(
        el("path", {
          class: switchDay && d.day >= switchDay ? "bar bar--now" : "bar",
          d: bh ? `M${x} ${pad.t + h}V${top + r}q0-${r} ${r}-${r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${pad.t + h}z` : ""
        })
      );
    });
    svg.append(bars);

    const si = shown.findIndex((d) => d.day === switchDay);
    if (si > 0) {
      const x = pad.l + si * slot;
      svg.append(el("line", { class: "switch", x1: x, x2: x, y1: 6, y2: pad.t + h }));
      svg.append(el("text", { class: "note", x: x - 8, y: 16, "text-anchor": "end" }, "Original address"));
      const roomy = width - x > 118;
      svg.append(el("text", { class: "note", x: x + 8, y: 16 }, roomy ? "Current address" : "Current"));
    }

    const every = Math.max(1, Math.ceil(shown.length / (width < 600 ? 4 : 8)));
    for (let i = 0; i < shown.length; i += every) {
      const x = pad.l + i * slot;
      if (width - x > 44) svg.append(el("text", { class: "tick", x, y: height - 6 }, date(shown[i].day)));
    }

    plot.replaceChildren(svg);
    geo = { pad, slot, bars, y };
    active = -1;
    tip.hidden = true;
  }

  function show(i) {
    if (!geo || !shown.length) return;
    i = Math.max(0, Math.min(shown.length - 1, i));
    if (i === active) return;
    geo.bars.children[active]?.classList.remove("is-on");
    active = i;
    geo.bars.children[i].classList.add("is-on");
    const d = shown[i];
    const today = d.day === new Date().toISOString().slice(0, 10);
    const strong = document.createElement("strong");
    strong.textContent = usd(d.micro / 1e6);
    const when = document.createElement("span");
    when.textContent = `${date(d.day, { weekday: "short", month: "short", day: "numeric" })}${today ? ", so far" : ""}`;
    const more = document.createElement("span");
    const parts = [`${d.settles} ${d.settles === 1 ? "settlement" : "settlements"}`];
    if (d.buyers != null) parts.push(`${d.buyers} ${d.buyers === 1 ? "buyer" : "buyers"}`);
    more.textContent = parts.join(", ");
    tip.replaceChildren(strong, when, more);
    tip.hidden = false;
    const x = geo.pad.l + (i + 0.5) * geo.slot;
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.max(half, Math.min(plot.clientWidth - half, x))}px`;
    tip.style.top = `${geo.y(d.micro / 1e6)}px`;
  }

  function hide() {
    geo?.bars.children[active]?.classList.remove("is-on");
    active = -1;
    tip.hidden = true;
  }

  function fillTable() {
    const months = new Map();
    for (const d of all) {
      const key = d.day.slice(0, 7);
      const m = months.get(key) || { micro: 0, settles: 0 };
      m.micro += d.micro;
      m.settles += d.settles;
      months.set(key, m);
    }
    table.replaceChildren(
      ...[...months].reverse().map(([key, m]) => {
        const tr = document.createElement("tr");
        const th = document.createElement("th");
        th.scope = "row";
        th.textContent = date(`${key}-01`, { month: "long", year: "numeric" });
        const a = document.createElement("td");
        a.textContent = usd(m.micro / 1e6);
        const b = document.createElement("td");
        b.textContent = m.settles.toLocaleString("en-US");
        tr.append(th, a, b);
        return tr;
      })
    );
  }

  plot.addEventListener("pointermove", (e) => {
    if (!geo) return;
    const x = e.clientX - plot.getBoundingClientRect().left - geo.pad.l;
    show(Math.floor(x / geo.slot));
  });
  plot.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") hide();
  });
  plot.addEventListener("focus", () => {
    if (plot.matches(":focus-visible")) show(shown.length - 1);
  });
  plot.addEventListener("blur", hide);
  plot.addEventListener("keydown", (e) => {
    const from = active < 0 ? shown.length - 1 : active;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: shown.length - 1 }[e.key];
    if (e.key === "Escape") hide();
    if (to === undefined) return;
    e.preventDefault();
    show(to);
  });
  for (const b of ranges) {
    b.addEventListener("click", () => {
      range = b.dataset.range;
      draw();
    });
  }

  let lastWidth = 0;
  new ResizeObserver(() => {
    if (plot.clientWidth === lastWidth) return;
    lastWidth = plot.clientWidth;
    draw();
  }).observe(plot);

  return {
    update(bundle) {
      all = fillGaps(bundle.days);
      const key = bundle.keys.find((k) => k.current && k.first_settle_ts);
      switchDay = bundle.keys.length > 1 && key ? utcDay(key.first_settle_ts) : null;
      draw();
      fillTable();
    }
  };
}
