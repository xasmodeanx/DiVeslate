// DS-REQ-070/071. Additional numerical check for a constant mix and linear ambient pressure and GF.
// For research only. See docs/MODEL.md for the derivation, numerical allowance and limitations.
const DiveIntervals = ((model, nitrogen) => {
  'use strict';
  if (!model || !nitrogen) return null;
  const { helium, vaporBar, advance, ceiling, validate, bounded, fractions } = model;
  const limit = 32768;
  const pad = 1e-10; // absolute bar, separate from the schedule's 1e-8 bar comparison tolerance
  const { abs, max, min } = Math;

  // Local coordinate u in [0,1]. Each gas satisfies p' = q (I-p), q=k times span.
  // I is affine, so p'' decays exponentially without changing sign. Its largest
  // magnitude is at the left, and the extrema of p' occur at the endpoints.
  function gasBounds(p0, p1, fraction, half, span, a0, a1) {
    const q = (Math.LN2 * span) / half;
    const i0 = (a0 - vaporBar) * fraction,
      i1 = (a1 - vaporBar) * fraction;
    const left = q * (i0 - p0),
      right = q * (i1 - p1);
    const speed = max(abs(left), abs(right)) + q * pad;
    const curvature = q * (abs(i1 - i0 - left) + (2 + q) * pad);
    // A linear interpolant errs by at most max |p''| / 8 on the unit interval.
    // The initial and inspired pressures supply a second independent enclosure.
    const lower = max(0, max(min(p0, i0, i1), min(p0, p1) - curvature / 8) - pad);
    return { speed, curvature, lower };
  }
  function covered(left, right, span, mix, allowance) {
    const A0 = left.bar,
      A1 = right.bar;
    const lo = min(A0, A1),
      high = max(A0, A1) + allowance;
    const g = max(left.gf, right.gf),
      dg = abs(left.gf - right.gf),
      da = abs(A1 - A0);
    const dryMax = max(A0, A1) - vaporBar;
    for (let i = 0; i < 16; i++) {
      const t = left.info.tissues[i],
        v = right.info.tissues[i];
      // Total inert pressure below ambient throughout is sufficient, even at zero inert gas.
      if (lo + allowance > max(t.nitrogenBar, mix.n2 * dryMax) + max(t.heliumBar, mix.he * dryMax) + pad)
        continue;
      const n = gasBounds(t.nitrogenBar, v.nitrogenBar, mix.n2, nitrogen.halves[i], span, A0, A1);
      const h = gasBounds(t.heliumBar, v.heliumBar, mix.he, helium.halves[i], span, A0, A1);
      const total2 = n.curvature + h.curvature;
      if (lo + allowance > max(t.totalBar, v.totalBar) + total2 / 8 + 2 * pad) continue;
      const floor = n.lower + h.lower;
      if (!(floor > pad)) return false;
      // f=He/(N+He). Differentiate f (N+He)=He twice. Both terms
      // (1-f) He' - f N' and (1-f) He'' - f N'' are convex combinations.
      const f1 = max(n.speed, h.speed) / floor;
      const f2 = (max(n.curvature, h.curvature) + 2 * f1 * (n.speed + h.speed)) / floor;
      const deltaA = abs(helium.a[i] - nitrogen.a[i]),
        deltaB = abs(helium.b[i] - nitrogen.b[i]);
      const b = min(helium.b[i], nitrogen.b[i]);
      const D = 1 / b - 1;
      const d1 = (deltaB * f1) / (b * b);
      const d2 = (deltaB * f2) / (b * b) + (2 * (deltaB * f1) ** 2) / (b * b * b);

      // R=(A+allowance)(1+GF*D)+GF*a-N-He where D=1/b(f)-1.
      // R=(margin+allowance)(1+GF*D). The multiplier is at least one.
      // A positive endpoint margin is a lower bound on the endpoint residual.
      const second =
        total2 +
        2 * dg * (da * D + high * d1 + deltaA * f1) +
        g * (2 * da * d1 + high * d2 + deltaA * f2);
      const endpoints = min(t.marginBar, v.marginBar) + allowance;
      if (!Number.isFinite(second) || !(endpoints > pad + ((1 + 1e-10) * second) / 8)) return false;
    }
    return true;
  }
  /** One work allowance per full schedule or NDL search. A depleted check never counts as a crossing. */
  function session(maxIntervals = limit) {
    if (!Number.isInteger(maxIntervals) || maxIntervals < 1 || maxIntervals > limit)
      throw RangeError('Invalid check budget.');
    let remaining = maxIntervals;
    function check({ from, toBar, minutes, mix, startGF, endGF }, allowanceBar = 0) {
      const start = validate(from),
        gas = fractions(mix);
      bounded(minutes, 0, 1440, 'Unsupported time span.');
      bounded(startGF, 0, 1, 'Invalid starting gradient factor.');
      bounded(endGF, 0, 1, 'Invalid ending gradient factor.');
      bounded(allowanceBar, 0, 1e-8, 'Invalid comparison tolerance.');
      const final = advance(start, toBar, minutes, mix);
      function sample(r) {
        const bar = r === 1 ? toBar : start.ambientBar + (toBar - start.ambientBar) * r;
        const gf = r === 1 ? endGF : startGF + (endGF - startGF) * r;
        const state = r === 0 ? start : r === 1 ? final : advance(start, bar, minutes * r, mix);
        return { r, bar, gf, info: ceiling(state, gf, true) };
      }
      function uncertain(why) {
        return { status: 'unresolved', why };
      }
      function crossing(p) {
        const { marginBar, compartment } = p.info;
        if (!Number.isFinite(marginBar)) return uncertain('numeric');
        if (marginBar + allowanceBar < -pad)
          return { status: 'crossing', marginBar, compartment, afterMin: p.r * minutes };
        return null;
      }
      // Evaluate every midpoint from the initial state, independent of the recursion path.
      // Only positive bounds can prune an interval. A negative bound by itself proves nothing.
      function scan(l, r, depth) {
        if (!remaining) return uncertain('budget');
        remaining--;
        const span = minutes * (r.r - l.r);
        if (covered(l, r, span, gas, allowanceBar)) return null;
        if (depth >= 32 || span <= 1e-11) return uncertain('resolution');
        const mid = sample((l.r + r.r) / 2);
        const hit = crossing(mid);
        if (hit) return hit;
        const first = scan(l, mid, depth + 1);
        if (first?.status === 'crossing' || !remaining) return first || uncertain('budget');
        const second = scan(mid, r, depth + 1);
        return second || first;
      }
      if (!remaining) return uncertain('budget');
      const a = sample(0),
        z = sample(1);
      const witness = crossing(a) || crossing(z);
      if (witness) return witness;
      if (minutes === 0) {
        // At a gas or GF switch both states are instantaneous. No exposure lies between them.
        remaining--;
        if (!(min(a.info.marginBar, z.info.marginBar) + allowanceBar > pad))
          return uncertain('resolution');
      } else {
        const result = scan(a, z, 0);
        if (result) return result;
      }
      return { status: 'bounded', allowanceBar };
    }
    return Object.freeze({
      check,
      get used() {
        return maxIntervals - remaining;
      },
    });
  }
  return Object.freeze({ version: 1, session });
})(
  typeof module !== 'undefined'
    ? require('./exposure.js')
    : typeof DiveExposure === 'undefined'
      ? null
      : DiveExposure,
  typeof module !== 'undefined'
    ? require('./nitrogen.js')
    : typeof Nitrogen === 'undefined'
      ? null
      : Nitrogen,
);
if (typeof module !== 'undefined') module.exports = DiveIntervals;
