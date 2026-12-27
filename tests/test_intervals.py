"""DS-F38. Reproduce three interior signs independently with 65-digit compartment-one arithmetic."""

import json
import subprocess
import unittest
from decimal import Decimal as D
from decimal import localcontext
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Tuple order in this test is nitrogen then helium. All examples are artificial.
AIR = (D(".79"), D(0))
BLEND = (D(".37"), D(".45"))


def ramp(initial, p0, p1, minutes, fractions):
    # Closed solution written as a particular solution plus decaying homogeneous term.
    result = []
    for p, f, half in zip(initial, fractions, (D(4), D("1.51")), strict=True):
        k = D(2).ln() / half
        left = f * (p0 - D(".0627"))
        right = f * (p1 - D(".0627"))
        shift = (right - left) / (k * minutes)
        result.append((right - shift) + (p - left + shift) * (-k * minutes).exp())
    return tuple(result)


def pressure_margin(n, h):
    # Both fixtures have a 2 bar hold, GF 10%. Scale by ten before dividing.
    total = n + h
    a = (D("1.2599") * n + D("1.7424") * h) / total
    b = (D(".505") * n + D(".4245") * h) / total
    return 2 - (10 * total - a) / (9 + 1 / b)


def checkpoint(start, t):
    if t == 0:
        return pressure_margin(*start)
    return pressure_margin(*ramp(start, D(2), D(2), t, BLEND))


class Reference(unittest.TestCase):
    """An independent pressure calculation and a public CLI result must both agree on rejection."""

    def rejects(self, query):
        result = subprocess.run(
            ["node", "tools/calculate.cjs", "plan"],
            input=json.dumps(query),
            cwd=ROOT,
            text=True,
            capture_output=True,
            timeout=10,
            check=False,
        )
        self.assertEqual(result.returncode, 1)
        out = json.loads(result.stdout)
        self.assertFalse(out["ok"])
        self.assertEqual(out["code"], "interval-crossing")
        self.assertNotIn("result", out)
        self.assertIn("stop", out["error"])
        self.assertNotIn("nitrogenBar", result.stdout + result.stderr)

    def test_post_switch_early_crossing(self):
        with localcontext() as ctx:
            ctx.prec = 65
            start = (D(".58261446"), D(0))
            bottom = ramp(start, D(".8"), D("3.2"), D("1.2"), AIR)
            leaves = ramp(bottom, D("3.2"), D("3.2"), D("13.428199402101503"), AIR)
            switch = ramp(leaves, D("3.2"), D(2), D(1), AIR)
            self.assertLess(abs(switch[0] - D("2.2603978496336553")), D("1e-14"))
            readings = [checkpoint(switch, D(i) / 20) for i in range(61)]
            self.assertEqual(readings.index(min(readings)), 25)
            self.assertLess(abs(min(readings) - D("5.0975058323e-6")), D("1e-10"))
            self.assertLess(abs(checkpoint(switch, D("1.23528")) + D("9.999999818e-7")), D("1e-10"))
            # Opposite signs in the gaps around the witness, well outside the tolerance.
            for seconds, side in [("73.7", 1), ("73.9", -1), ("74.3", -1), ("74.6", 1)]:
                self.assertGreater(side * checkpoint(switch, D(seconds) / 60), D("1e-8"))
        self.rejects(
            dict(
                stationBar=0.8,
                density=1019.7162129779283,
                depthM=24,
                downMMin=20,
                upMMin=12,
                gfLow=10,
                gfHigh=50,
                mix=dict(o2=21, he=0),
                bottomMin=14.628199402101503,
                rmvLMin=18,
                history="equilibrium",
                switches=[dict(depthM=12, o2=18, he=45)],
            )
        )

    def test_direct_ascent_interior(self):
        with localcontext() as ctx:
            ctx.prec = 65
            initial = D("6.205793044554456"), D(0)
            bar_per_m = D(".0980665")
            bottom = D(".8") + 30 * bar_per_m
            time = D(".9375")
            here = bottom - time * bar_per_m
            n, h = ramp(initial, bottom, here, time, (D(".10"), D(".70")))
            total = n + h
            a = (D("1.2599") * n + D("1.7424") * h) / total
            b = (D(".505") * n + D(".4245") * h) / total
            margin = here - (2 * total - a) / (1 + 1 / b)
            self.assertLess(abs(margin + D(".0203143937886671")), D("1e-14"))

    def test_first_stop_before_upward_transit(self):
        with localcontext() as ctx:
            ctx.prec = 65
            start = (D("2.2978218387867657"), D(0))
            at_bottom = ramp(start, D(".8"), D(2), D(".3"), BLEND)
            hold = ramp(at_bottom, D(2), D(2), D(".21"), BLEND)
            grid = min(checkpoint(hold, D(i) / 20) for i in range(21))
            self.assertLess(abs(grid - D("1.0912722702e-5")), D("1e-10"))
            self.assertLess(abs(checkpoint(hold, D(".8203125")) + D("9.990276061e-7")), D("1e-10"))
        history = dict(
            ambientBar=0.8,
            heliumBar=[0] * 16,
            nitrogenBar=[2.2978218387867657] + [0.58261446] * 14 + [1.0614478990987257],
        )
        self.rejects(
            dict(
                stationBar=0.8,
                density=1019.7162129779283,
                depthM=12,
                downMMin=40,
                upMMin=12,
                gfLow=10,
                gfHigh=100,
                mix=dict(o2=18, he=45),
                bottomMin=0.51,
                rmvLMin=18,
                history=history,
                switches=[],
            )
        )
