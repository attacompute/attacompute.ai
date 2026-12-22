import { MODELS_VERSION, STATS_VERSION, loadModels, loadStats } from "./data.js";
import { initCopyButtons } from "./copy.js";
import { createChart } from "./chart.js";
import { createModels } from "./models.js";

const STATS_KEY = "attacompute_antseedstats_v2";
const MODELS_KEY = "attacompute_models_v1";
const MODELS_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const REFRESH_MS = 5 * 60 * 1000;
const $$ = (s) => document.querySelectorAll(s);

/* ---------- Live data ---------- */

const chartRoot = document.querySelector("[data-chart]");
const modelsRoot = document.querySelector("[data-models]");
const chart = chartRoot && createChart(chartRoot);
const models = modelsRoot && createModels(modelsRoot);

const stats = { at: null, live: false };
const list = { at: null, live: false };

function setText(name, value) {
  for (const n of $$(`[data-live="${name}"]`)) if (value != null) n.textContent = value;
}
const count = (n) => Number(n).toLocaleString("en-US");
const money = (micro) =>
  `$${(micro / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function compact(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} billion`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  return count(n);
}
const monthDay = (ts) =>
  new Date(ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function ago(iso) {
  const min = Math.floor(Math.max(0, Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.floor(min / 60)} h ago`;
  const days = Math.floor(min / 1440);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}
function stamp() {
  if (stats.at) setText("updated", stats.live ? `Live, updated ${ago(stats.at)}` : `Saved copy from ${ago(stats.at)}`);
  if (list.at) {
    setText("models-updated", list.live ? `Live, updated ${ago(list.at)}` : `Last live list, from ${ago(list.at)}`);
  }
}

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the page still works */
  }
}

/* Track record: live, then the last saved copy, then data/snapshot.json. */

const goodStats = (b) => b?.v === STATS_VERSION && b.days?.length;

function renderStats(b, live) {
  stats.at = b.generated_at;
  stats.live = live;
  setText("usdc", money(b.totals.micro));
  setText("settles", count(b.totals.settles));
  setText("requests", count(b.totals.requests));
  setText("tokens", compact(b.totals.tokens));
  if (b.totals.buyers != null) setText("buyers", count(b.totals.buyers));
  for (const n of $$("[data-needs-tee]")) n.hidden = !b.tee_advertised;
  for (const k of b.keys) {
    const name = k.current ? "now" : "old";
    setText(`${name}-usdc`, money(k.revenue_micro));
    if (k.first_settle_ts) {
      const end = k.current ? "today" : monthDay(k.last_settle_ts);
      setText(`${name}-span`, `${monthDay(k.first_settle_ts)} to ${end}`);
    }
  }
  chart?.update(b);
  stamp();
}

async function refreshStats() {
  try {
    const b = await loadStats(getJson);
    if (!goodStats(b)) return;
    renderStats(b, true);
    save(STATS_KEY, b);
  } catch {
    stats.live = false; // keep the last good numbers, say they are saved
    stamp();
  }
}

async function startStats() {
  if (!chart) return;
  const cached = read(STATS_KEY);
  if (goodStats(cached)) renderStats(cached, false);
  else {
    try {
      const snap = await (await fetch("/data/snapshot.json")).json();
      if (goodStats(snap)) renderStats(snap, false);
    } catch {
      /* the HTML already carries a readable copy */
    }
  }
  await refreshStats();
}

/* Models: live, or the last list this browser fetched live. There is no built-in list to fall back to. */

const goodModels = (b) =>
  b?.v === MODELS_VERSION && b.models?.length && Date.now() - Date.parse(b.fetched_at) < MODELS_MAX_AGE;

function renderModels(b, live) {
  list.at = b.fetched_at;
  list.live = live;
  const n = b.models.length;
  setText("model-count", `${n} ${n === 1 ? "model" : "models"}`);

  const checked = b.checks.same + b.checks.diff;
  setText("checks", checked ? `${b.checks.same} of ${checked} checked models matched the real thing` : null);
  const passed = b.models.filter((m) => m.check === "SAME").map((m) => m.name);
  setText("checked-names", passed.length ? ` Ours that matched: ${passed.join(", ")}.` : "");

  const free = b.models.filter((m) => m.free);
  setText("free-names", free.length ? ` Ours right now: ${free.map((m) => m.name).join(", ")}.` : "");
  setText("free-id", free[0]?.id ?? "MODEL_ID");
  for (const el of $$("[data-with-free]")) el.hidden = !free.length;
  for (const el of $$("[data-without-free]")) el.hidden = free.length > 0;

  models?.update(b.models);
  stamp();
}

async function refreshModels() {
  try {
    const b = await loadModels(getJson);
    if (!b.models.length) throw new Error("No models advertised");
    renderModels(b, true);
    save(MODELS_KEY, b);
  } catch {
    list.live = false;
    if (list.at) stamp();
    else models?.unavailable();
  }
}

async function startModels() {
  const cached = read(MODELS_KEY);
  if (goodModels(cached)) renderModels(cached, false);
  await refreshModels();
}

/* Start both, then keep them fresh while the page is visible. */

function startData() {
  if (!$$("[data-live]").length) return;
  try {
    localStorage.removeItem("attacompute_antseedstats_v1");
  } catch {
    /* storage blocked */
  }
  startStats();
  startModels();
  let last = Date.now();
  const refresh = () => {
    if (document.hidden || Date.now() - last < REFRESH_MS) return;
    last = Date.now();
    if (chart) refreshStats();
    refreshModels();
  };
  setInterval(() => {
    stamp();
    refresh();
  }, 30000);
  document.addEventListener("visibilitychange", refresh);
}

/* ---------- Desktop download for this computer ---------- */

const NAMES = {
  "mac-arm64": "Mac (Apple silicon)",
  "mac-x64": "Mac (Intel)",
  "win-x64": "Windows",
  "linux-x64": "Linux (x64)",
  "linux-arm64": "Linux (ARM)"
};

async function platformKey() {
  const ua = navigator.userAgent.toLowerCase();
  if (/android|iphone|ipad|mobile/.test(ua) || (ua.includes("mac") && navigator.maxTouchPoints > 1)) return null;
  let arch = "";
  try {
    arch = (await navigator.userAgentData?.getHighEntropyValues(["architecture"]))?.architecture || "";
  } catch {
    /* not offered by this browser */
  }
  if (ua.includes("windows")) return "win-x64";
  if (ua.includes("mac")) return arch === "x86" ? "mac-x64" : "mac-arm64";
  if (ua.includes("linux")) return arch === "arm" || /aarch64|arm64/.test(ua) ? "linux-arm64" : "linux-x64";
  return null;
}

async function startDownload() {
  const btn = document.querySelector("[data-download]");
  if (!btn) return;
  const key = await platformKey();
  if (!key) {
    if (/android|iphone|ipad|mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1) {
      document.querySelector("[data-download-note]").textContent =
        "AntSeed Desktop runs on Mac, Windows and Linux. Open attacompute.ai on your computer to install it.";
    }
    return;
  }
  btn.href = `https://download.antseed.com/vpr/${key}`;
  btn.textContent = `Download for ${NAMES[key]}`;
  document.querySelector(`[data-os="${key}"]`)?.setAttribute("data-detected", "");
}

/* ---------- Boot ---------- */

initCopyButtons();
startDownload();
startData();

const menu = document.getElementById("site-menu");
menu?.addEventListener("click", (e) => {
  if (e.target.closest("a") && menu.matches(":popover-open")) menu.hidePopover();
});
