#!/usr/bin/env node
// Writes data/snapshot.json, the fallback the site shows when AntSeedStats is unreachable.
// Usage: node scripts/snapshot.mjs
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { loadBundle } from "../assets/atta/data.js";

const outFile = fileURLToPath(new URL("../data/snapshot.json", import.meta.url));

const bundle = await loadBundle(async (url) => {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
});
if (!bundle.models.length || !bundle.days.length) throw new Error("Empty response; snapshot not written");

fs.writeFileSync(outFile, JSON.stringify(bundle) + "\n");
console.log(
  `Wrote data/snapshot.json: $${(bundle.totals.micro / 1e6).toFixed(2)} gross, ` +
    `${bundle.days.length} days, ${bundle.models.length} models`
);
