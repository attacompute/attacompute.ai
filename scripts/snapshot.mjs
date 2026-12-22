#!/usr/bin/env node
// Writes data/snapshot.json, the fallback for the track record (totals and daily chart).
// It holds no models, prices or model counts: the site reads those live only.
// Usage: node scripts/snapshot.mjs
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { loadStats } from "../assets/atta/data.js";

const outFile = fileURLToPath(new URL("../data/snapshot.json", import.meta.url));

const bundle = await loadStats(async (url) => {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
});
if (!bundle.days.length) throw new Error("Empty response; snapshot not written");

fs.writeFileSync(outFile, JSON.stringify(bundle) + "\n");
console.log(
  `Wrote data/snapshot.json: $${(bundle.totals.micro / 1e6).toFixed(2)} gross, ` +
    `${bundle.days.length} days`
);
