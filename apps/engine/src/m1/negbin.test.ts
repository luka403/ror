import { test } from "node:test";
import assert from "node:assert/strict";
import { NegBin } from "./negbin.ts";

test("pmf sums to 1 and matches the requested mean/variance", () => {
  const d = new NegBin(29, 38.2);
  let s = 0, m = 0, m2 = 0;
  for (let k = 0; k < 400; k++) { const p = d.pmf(k); s += p; m += k * p; m2 += k * k * p; }
  assert.ok(Math.abs(s - 1) < 1e-9);
  assert.ok(Math.abs(m - 29) < 1e-6);
  assert.ok(Math.abs(m2 - m * m - 38.2) < 1e-4);
});

test("median line and P0 are consistent", () => {
  const d = new NegBin(29, 38.2);
  const med = d.quantile(0.5);
  assert.ok(d.cdf(med) >= 0.5 && d.cdf(med - 1) < 0.5);
  const p0 = 1 - d.cdf(med);
  assert.ok(p0 > 0.4 && p0 <= 0.5, `p0=${p0}`);
});
