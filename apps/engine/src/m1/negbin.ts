// Negative binomial with a given mean and variance (Var > mean), PLAN §4 M1.
// Parameterised as r = μ² / (Var − μ), p = r / (r + μ); pmf(k) = Γ(k+r)/(Γ(r) k!) p^r (1−p)^k.

function logGamma(x: number): number {
  // Lanczos approximation (g = 7, n = 9); accurate to ~1e-15 for x > 0.
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  x -= 1;
  let a = c[0]!;
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i]! / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

export class NegBin {
  readonly r: number;
  readonly p: number;
  private cdfCache: number[] = [];

  constructor(public readonly mean: number, public readonly variance: number) {
    if (!(mean > 0)) throw new Error(`NegBin mean must be > 0 (got ${mean})`);
    if (!(variance > mean)) throw new Error(`NegBin variance must exceed the mean (got ${variance} <= ${mean})`);
    this.r = (mean * mean) / (variance - mean);
    this.p = this.r / (this.r + mean);
  }

  logPmf(k: number): number {
    return logGamma(k + this.r) - logGamma(this.r) - logGamma(k + 1) + this.r * Math.log(this.p) + k * Math.log1p(-this.p);
  }

  pmf(k: number): number {
    return k < 0 ? 0 : Math.exp(this.logPmf(k));
  }

  /** P(G ≤ k). */
  cdf(k: number): number {
    if (k < 0) return 0;
    for (let i = this.cdfCache.length; i <= k; i++) this.cdfCache[i] = (this.cdfCache[i - 1] ?? 0) + this.pmf(i);
    return Math.min(1, this.cdfCache[k]!);
  }

  /** Smallest k with P(G ≤ k) ≥ q. */
  quantile(q: number): number {
    let k = 0;
    while (this.cdf(k) < q) k++;
    return k;
  }

  sd() {
    return Math.sqrt(this.variance);
  }
}
