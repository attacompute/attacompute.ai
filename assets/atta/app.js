import { BUNDLE_VERSION, loadBundle } from "./data.js";
import { initCopyButtons } from "./copy.js";
import { createChart } from "./chart.js";
import { createModels } from "./models.js";

const CACHE_KEY = "attacompute_antseedstats_v2";
const REFRESH_MS = 5 * 60 * 1000;
const $$ = (s) => document.querySelectorAll(s);

/* ---------- Live data ---------- */

const chartRoot = document.querySelector("[data-chart]");
const modelsRoot = document.querySelector("[data-models]");
const chart = chartRoot && createChart(chartRoot);
const models = modelsRoot && createModels(modelsRoot);

let shownAt = 0;
let source = "snapshot";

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
  if (!shownAt) return;
  setText("updated", source === "live" ? `Live, updated ${ago(shownAt)}` : `Saved copy from ${ago(shownAt)}`);
}

function render(b, from) {
  source = from;
  shownAt = b.generated_at;
  setText("usdc", money(b.totals.micro));
  setText("settles", count(b.totals.settles));
  setText("requests", count(b.totals.requests));
  setText("tokens", compact(b.totals.tokens));
  if (b.totals.buyers != null) setText("buyers", count(b.totals.buyers));
  setText("model-count", String(b.models.length));

  const checked = b.checks.same + b.checks.diff;
  if (checked) setText("checks", `${b.checks.same} of ${checked}`);
  const passed = b.models.filter((m) => m.check === "SAME").map((m) => m.name);
  if (passed.length) setText("checked-names", passed.join(", "));
  for (const n of $$("[data-needs-checks]")) n.hidden = !checked;
  for (const n of $$("[data-needs-tee]")) n.hidden = !b.tee_advertised;

  for (const k of b.keys) {
    const name = k.current ? "now" : "old";
    setText(`${name}-usdc`, money(k.revenue_micro));
    if (k.first_settle_ts) {
      const end = k.current ? "today" : monthDay(k.last_settle_ts);
      setText(`${name}-span`, `${monthDay(k.first_settle_ts)} to ${end}`);
    }
  }
  const free = b.models.find((m) => m.free);
  if (free) setText("free-id", free.id);
  if (free) setText("free-name", free.name);

  chart?.update(b);
  models?.update(b);
  stamp();
}

const usable = (b) => b?.v === BUNDLE_VERSION && b.models?.length && b.days?.length;

function readCache() {
  try {
    localStorage.removeItem("attacompute_antseedstats_v1");
    const b = JSON.parse(localStorage.getItem(CACHE_KEY));
    return usable(b) ? b : null;
  } catch {
    return null;
  }
}

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function refresh() {
  if (document.hidden) return;
  try {
    const b = await loadBundle(getJson);
    if (!usable(b)) return;
    render(b, "live");
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(b));
    } catch {
      /* storage full or blocked: the page still works */
    }
  } catch {
    if (source === "live") source = "saved"; // keep the last good numbers, say they are saved
    stamp();
  }
}

async function startData() {
  if (!document.querySelector("[data-live]")) return;
  const cached = readCache();
  if (cached) render(cached, "saved");
  else {
    try {
      const snap = await (await fetch("/data/snapshot.json")).json();
      if (usable(snap)) render(snap, "saved");
    } catch {
      /* the HTML already carries a readable copy */
    }
  }
  await refresh();
  setInterval(refresh, REFRESH_MS);
  setInterval(stamp, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - Date.parse(shownAt) > REFRESH_MS) refresh();
  });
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
