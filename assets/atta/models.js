// Searchable, filterable, sortable price list. Rows, counts and maker chips all come from the live response.
import { PEER } from "./data.js";

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const LIMIT = 12;

const MAKERS = [
  [/claude/, "Anthropic"],
  [/gpt|openai/, "OpenAI"],
  [/gemini|nano-banana/, "Google"],
  [/grok/, "xAI"],
  [/deepseek/, "DeepSeek"],
  [/kimi/, "Kimi"],
  [/glm/, "GLM"],
  [/minimax/, "MiniMax"],
  [/qwen/, "Qwen"],
  [/mimo/, "MiMo"],
  [/ergo/, "Ergo"]
];
// A maker this list does not know yet still gets its own chip, named after the model.
const makerOf = (m) => MAKERS.find(([re]) => re.test(m.id.toLowerCase()))?.[1] || m.name.split(/[\s-]/)[0] || "Other";

export function price(v, free) {
  if (free) return "Free";
  if (v == null) return "–";
  if (v === 0) return "$0";
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toFixed(4).replace(/0+$/, "").replace(/\.(\d)$/, ".$10").replace(/\.$/, "")}`;
}

function lead(m) {
  if (m.image != null) return [m.image, " / image"];
  if (m.video_second != null) return [m.video_second, " / second"];
  if (m.video != null) return [m.video, " / video"];
  if (m.input == null && m.request != null) return [m.request, " / request"];
  return [m.input, ""];
}

const SORTS = {
  popular: (m) => m.requests,
  name: (m) => m.name,
  input: (m) => (m.free ? 0 : lead(m)[0]),
  cached: (m) => (m.free ? 0 : m.cached),
  output: (m) => (m.free ? 0 : m.output),
  save: (m) => (m.free ? 100 : m.save_pct)
};

const make = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

export function createModels(root) {
  const body = root.querySelector("tbody");
  const search = root.querySelector("input[type=search]");
  const chips = root.querySelector("[data-makers]");
  const select = root.querySelector("select");
  const more = root.querySelector("[data-more]");
  const status = root.querySelector("[data-models-status]");
  const heads = [...root.querySelectorAll("th[data-sort]")];
  const rowTemplate = root.querySelector("template");
  let models = [];
  let signature = "";
  let maker = "All";
  let expanded = false;
  let sort = { key: "popular", dir: -1 };

  function row(m) {
    const tr = rowTemplate.content.firstElementChild.cloneNode(true);
    const f = (n) => tr.querySelector(`[data-f="${n}"]`);
    const [value, unit] = lead(m);
    f("name").textContent = m.name;
    f("id").textContent = m.id;
    f("input").textContent = price(value, m.free) + (m.free ? "" : unit);
    f("cached").textContent = price(m.cached, m.free);
    f("output").textContent = price(m.output, m.free);
    f("save").textContent = m.free ? "" : m.save_pct > 0 ? `${Math.round(m.save_pct)}% below` : "–";
    f("check").hidden = m.check !== "SAME";
    if (m.free) tr.classList.add("is-free");
    const btn = f("copy");
    btn.dataset.copyValue = `${PEER}@${m.id}`;
    btn.setAttribute("aria-label", `Copy pinned ID for ${m.name}`);
    return tr;
  }

  function render({ announce = false } = {}) {
    if (!models.length) return; // still loading, or unavailable
    const q = search.value.trim().toLowerCase();
    const get = SORTS[sort.key];
    const list = models
      .filter((m) => (maker === "All" || (maker === "Free" ? m.free : makerOf(m) === maker)))
      .filter((m) => !q || `${m.name} ${m.id} ${makerOf(m)} ${m.free ? "free" : ""}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const x = get(a);
        const y = get(b);
        if (x == null || y == null) return (x == null) - (y == null); // unknown prices last, both ways
        return sort.dir * (typeof x === "string" ? collator.compare(x, y) : x - y) || collator.compare(a.name, b.name);
      });
    const narrowed = q || maker !== "All";
    const visible = expanded || narrowed ? list : list.slice(0, LIMIT);

    if (visible.length) body.replaceChildren(...visible.map(row));
    else {
      const td = make("td", "empty", "No model here matches that. Try a shorter search.");
      td.colSpan = 6;
      const tr = make("tr");
      tr.append(td);
      body.replaceChildren(tr);
    }
    root.querySelector(".prices").classList.toggle("is-open", Boolean(expanded || narrowed)); // phones start with six rows
    more.hidden = visible.length === list.length;
    more.textContent = `Show all ${list.length} models`;
    for (const th of heads) {
      if (th.dataset.sort === sort.key) th.setAttribute("aria-sort", sort.dir > 0 ? "ascending" : "descending");
      else th.removeAttribute("aria-sort");
    }
    const option = `${sort.key}:${sort.dir}`;
    select.value = [...select.options].some((o) => o.value === option) ? option : "";
    if (announce) status.textContent = `${visible.length} of ${models.length} models shown`;
  }

  function renderChips() {
    const present = [...new Set(models.map(makerOf))];
    const known = MAKERS.map((m) => m[1]);
    const order = ["All", "Free", ...known, ...present.filter((n) => !known.includes(n)).sort(collator.compare)];
    const names = order.filter((n) => n === "All" || (n === "Free" ? models.some((m) => m.free) : present.includes(n)));
    if (!names.includes(maker)) maker = "All";
    chips.replaceChildren(
      ...names.map((n) => {
        const b = make("button", "chip", n);
        b.type = "button";
        b.dataset.maker = n;
        b.setAttribute("aria-pressed", String(n === maker));
        return b;
      })
    );
  }

  let timer;
  search.addEventListener("input", () => {
    render();
    clearTimeout(timer);
    timer = setTimeout(() => (status.textContent = `${body.querySelectorAll("th").length} models match`), 500);
  });
  chips.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    maker = b.dataset.maker;
    for (const c of chips.children) c.setAttribute("aria-pressed", String(c === b));
    render({ announce: true });
  });
  select.addEventListener("change", () => {
    const [key, dir] = select.value.split(":");
    sort = { key, dir: Number(dir) };
    render({ announce: true });
  });
  for (const th of heads) {
    th.querySelector("button").addEventListener("click", () => {
      const key = th.dataset.sort;
      const first = key === "save" ? -1 : 1;
      sort = { key, dir: sort.key === key ? -sort.dir : first };
      render({ announce: true });
    });
  }
  more.addEventListener("click", () => {
    const from = [...body.children].filter((r) => r.offsetHeight).length;
    expanded = true;
    render({ announce: true });
    body.children[from]?.querySelector("button")?.focus({ preventScroll: true });
  });

  function setState(state) {
    root.dataset.state = state;
    root.querySelector(".prices").setAttribute("aria-busy", String(state === "loading"));
    root.querySelector("[data-models-off]").hidden = state !== "unavailable";
  }

  return {
    unavailable() {
      models = [];
      signature = "";
      body.replaceChildren();
      setState("unavailable");
      status.textContent = "Live model list is unavailable right now";
    },
    update(list) {
      setState("ready");
      const next = JSON.stringify(list);
      if (next === signature || (signature && body.contains(document.activeElement))) return;
      signature = next;
      models = list;
      renderChips();
      render();
    }
  };
}
