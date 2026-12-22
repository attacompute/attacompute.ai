// Public AntSeedStats data for attacompute (CC BY 4.0).
// loadStats() is shared by the site (browser) and scripts/snapshot.mjs (Node).
// loadModels() is only ever called by the browser: models, prices and counts are always read live
// and are never written into the HTML or data/snapshot.json.
//
// AntSeedStats joins both attacompute addresses into ONE seller record: asking for either
// address returns the same lifetime totals. Never add the two responses together.
// loadStats() only sums them if the API ever returns two separate records again.

export const API_BASE = "https://antseedstats.com/api/v1";
export const PEER = "6c8044f5e6fb2ad70dd31fd7a20fae05a73fa139";
export const CURRENT = `0x${PEER}`;
export const ORIGINAL = "0xd5e7d5950b6cc71c095da4ace0c0cb8495667be0";
export const STATS_VERSION = 3;
export const MODELS_VERSION = 1;

const FIRST_DAY = "2026-05-01";
const num = (v) => Number(v || 0);
const orNull = (v) => (v == null ? null : Number(v));
export const utcDay = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);

function toKey(k) {
  return {
    address: k.address,
    current: Boolean(k.current),
    first_settle_ts: k.first_settle_ts ?? null,
    last_settle_ts: k.last_settle_ts ?? null,
    revenue_micro: num(k.revenue_micro)
  };
}

function toModels(data) {
  const sold = new Map((data?.sold || []).map((s) => [s.model, num(s.requests)]));
  return (data?.advertised || []).map((m) => ({
    id: m.advertised_as || m.model || "",
    name: m.model_display || m.advertised_as || m.model || "",
    modality: (m.modality || "text").toLowerCase(),
    free: Boolean(m.free),
    input: orNull(m.input_usd_per_m),
    cached: orNull(m.cached_input_usd_per_m),
    output: orNull(m.output_usd_per_m),
    image: orNull(m.image_usd),
    video_second: orNull(m.video_usd_per_second),
    video: orNull(m.video_usd_per_video),
    request: orNull(m.usd_per_request),
    save_pct: orNull(m.save_pct),
    check: m.model_check ?? null,
    health: m.health ?? null,
    requests: sold.get(m.model) || 0
  }));
}

const toDay = (d) => ({
  day: d.day,
  micro: num(d.settled_micro),
  settles: num(d.settles),
  buyers: num(d.buyers)
});

function mergeDays(a, b) {
  const days = new Map(a.map((d) => [d.day, { ...d }]));
  for (const d of b) {
    const prev = days.get(d.day);
    if (!prev) days.set(d.day, { ...d });
    else {
      prev.micro += d.micro;
      prev.settles += d.settles;
      prev.buyers = null; // the same buyer may appear under both addresses
    }
  }
  return [...days.values()].sort((x, y) => x.day.localeCompare(y.day));
}

/** @param {(url: string) => Promise<any>} getJson */
export async function loadModels(getJson) {
  const data = (await getJson(`${API_BASE}/sellers/${CURRENT}/models`))?.data;
  if (!Array.isArray(data?.advertised)) throw new Error("Unexpected models response");
  return {
    v: MODELS_VERSION,
    fetched_at: new Date().toISOString(),
    checks: { same: num(data.model_checks?.same), diff: num(data.model_checks?.diff) },
    models: toModels(data)
  };
}

/** @param {(url: string) => Promise<any>} getJson */
export async function loadStats(getJson) {
  const today = new Date().toISOString().slice(0, 10);
  const daily = (a) => `${API_BASE}/sellers/${a}/daily?from=${FIRST_DAY}&to=${today}`;
  const [seller, series] = await Promise.all([
    getJson(`${API_BASE}/sellers/${CURRENT}`),
    getJson(daily(CURRENT))
  ]);
  const s = seller?.data;
  if (!s?.address) throw new Error("Unexpected seller response");

  const totals = {
    micro: num(s.revenue_micro),
    settles: num(s.settles),
    requests: num(s.requests),
    tokens: num(s.tokens),
    buyers: orNull(s.buyers)
  };
  let days = (series?.data?.days || []).map(toDay);
  let keys = (s.keys || []).map(toKey);

  if (!keys.some((k) => k.address === ORIGINAL)) {
    const [old, oldSeries] = await Promise.all([
      getJson(`${API_BASE}/sellers/${ORIGINAL}`),
      getJson(daily(ORIGINAL))
    ]);
    const o = old?.data;
    if (o?.address === ORIGINAL) {
      totals.micro += num(o.revenue_micro);
      totals.settles += num(o.settles);
      totals.requests += num(o.requests);
      totals.tokens += num(o.tokens);
      totals.buyers = null;
      days = mergeDays(days, (oldSeries?.data?.days || []).map(toDay));
      keys = [toKey({ ...s, address: CURRENT, current: true }), toKey({ ...o, current: false })];
    }
  }

  return {
    v: STATS_VERSION,
    generated_at: new Date().toISOString(),
    attribution: "Data: AntSeedStats (antseedstats.com), CC BY 4.0",
    totals,
    rank: s.rank ?? null,
    tee_advertised: Boolean(s.tee_advertised),
    verification: (s.verification || [])
      .filter((v) => v.verified)
      .map((v) => ({ kind: v.kind, target: v.target })),
    keys,
    days
  };
}
