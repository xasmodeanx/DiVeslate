"""DS-REQ-070/071/072. Compare the production engine with independent DecoTengu 0.14.1.

All profiles are computer-generated studies. Agreement is numerical evidence only.
No personal logs, proposed dives, travel plans or qualified operational judgments.
"""

import argparse
import itertools
import json
import math
import random
import subprocess
from collections import Counter
from importlib.metadata import version
from pathlib import Path

from decotengu.engine import Engine, GasMix
from decotengu.model import ZH_L16C_GF

ROOT = Path(__file__).resolve().parents[1]
TOLERANCE = 1e-8
SEED = 731604
DENSITY = 0.09985 * 100000 / 9.80665


def matrix(full):
    """Generate predeclared boundary cases and a reproducible comparison grid."""
    gases = [(0, 21, 0), (0, 32, 0), (0, 18, 45), (0, 21, 35)]
    switches = [(21, 50, 0), (6, 100, 0)]
    for d, t, o, h, s in [
        (35, 40, 21, 0, False),
        (35, 11, 21, 0, False),
        (35, 12, 21, 0, False),
        (45, 30, 21, 35, True),
        (60, 26, 18, 45, True),
        (20, 38, 32, 0, False),
    ]:
        yield d, t, [(0, o, h)] + (switches if s else []), 30, 85, 1.01325, DENSITY, 20, 10, 3
    # Fixed product comparison across gas, grid policy, site altitude, water and slope.
    pressure = [1.01325, 0.85, 0.81] if full else [1.01325, 0.81]
    times = [8, 17, 33, 54, 80] if full else [15, 37]
    factors = [(30, 85), (45, 80), (80, 80), (50, 95)] if full else [(30, 85)]
    environments = [(1000, 15, 9), (1025, 20, 10), (DENSITY, 20, 10)] if full else [(1000, 15, 9)]
    for p, t, (low, high), (rho, down, up), item in itertools.product(
        pressure,
        times,
        factors,
        environments,
        [
            (12, 0, False),
            (20, 1, False),
            (24, 0, False),
            (27, 1, True),
            (32, 0, True),
            (35, 0, False),
            (42, 3, False),
            (45, 3, True),
            (52, 2, True),
            (60, 2, True),
        ],
    ):
        depth, num, switch = item
        yield depth, t, [gases[num]] + (switches if switch else []), low, high, p, rho, down, up, 3
    # Alternate final stops on selected multi-gas studies.
    for depth, t in [(45, 30), (60, 35)]:
        for p in pressure:
            yield depth, t, [gases[2], *switches], 30, 85, p, 1025, 18, 9, 6


def sample(model, bar, state, gf):
    n, h = zip(*state.tissues, strict=True)
    return [bar, *n, *h, *model.gf_limit(gf, state)]


def reference(case):
    """Read a fresh independently generated schedule and all 32 tensions and 16 limits at its events."""
    d, t, mixes, lo, hi, p, rho, down, up, last = case
    e = Engine()
    e.model = ZH_L16C_GF()
    e.model.gf_low = lo / 100
    e.model.gf_high = hi / 100
    e.surface_pressure = p
    e._meter_to_bar = rho * 9.80665 / 100000
    e._p3m = e._meter_to_bar * 3
    e.ascent_rate = up
    e.descent_rate = down
    e.last_stop_6m = last == 6
    for m, o, h in mixes:
        e.add_gas(m, o, h)
    steps = list(e.calculate(d, t))
    request = {
        "history": "equilibrium",
        "depthM": d,
        "bottomMin": t,
        "mix": {"o2": mixes[0][1], "he": mixes[0][2]},
        "switches": [{"depthM": m, "o2": o, "he": h} for m, o, h in mixes[1:]],
        "gfLow": lo,
        "gfHigh": hi,
        "stationBar": p,
        "density": rho,
        "downMMin": down,
        "upMMin": up,
        "lastStopM": last,
        "rmvLMin": 18,
        "times": [step.time for step in steps],
    }
    return request, {
        "stops": [[round(stop.depth, 7), stop.time] for stop in e.deco_table],
        "factors": [step.data.gf for step in steps],
        "runtimeMin": steps[-1].time,
        "samples": [sample(e.model, s.abs_p, s.data, s.data.gf) for s in steps],
    }


def histories(full):
    """Deterministic independent ramps, holds, gas changes, surface intervals and barometric changes."""
    rng = random.Random(SEED)
    for _ in range(240 if full else 12):
        model = ZH_L16C_GF()
        p = rng.uniform(0.70, 1.04)
        gf = rng.uniform(0.1, 1)
        state = model.init(p)
        inputs = {"stationBar": p, "legs": [], "gf": gf}
        reference_samples = [sample(model, p, state, gf)]
        for _ in range(4):
            pressure = p + rng.uniform(0.4, 8)
            o, h = rng.choice([(18, 45), (21, 35), (21, 0), (32, 0), (15, 55)])
            for end, dt, o2, he in [
                (pressure, rng.uniform(1, 7), o, h),
                (pressure, rng.uniform(5, 80), o, h),
                (p + 0.6, rng.uniform(2, 20), o, h),
                (p + 0.6, rng.uniform(1, 45), 50, 0),
                (p, 1.1, 50, 0),
                (p, rng.uniform(0.2, 800), 21, 0),
                (rng.uniform(0.6, 1.04), rng.uniform(15, 200), 21, 0),
            ]:
                mix = GasMix(0, o2, 100 - o2 - he, he)
                inputs["legs"].append({"toBar": end, "minutes": dt, "mix": {"o2": o2, "he": he}})
                state = model.load(p, dt, mix, (end - p) / dt, state)
                p = end
                reference_samples.append(sample(model, p, state, gf))
        yield inputs, {"samples": reference_samples}


def run(full):
    if version("decotengu") != "0.14.1":
        raise ValueError("Install the pinned reference edition")
    stats = Counter()
    failures = []
    maximum = 0

    def compare(engine, case, request, correct):
        nonlocal maximum
        engine.stdin.write(json.dumps(request) + "\n")
        engine.stdin.flush()
        got = json.loads(engine.stdout.readline())
        if got.get("failure"):
            failures.append([case, got["failure"]])
            return
        if "stops" in correct:
            if got["stops"] != correct["stops"] or not math.isclose(
                got["runtimeMin"], correct["runtimeMin"], abs_tol=TOLERANCE, rel_tol=0
            ):
                failures.append([case, "schedule", got["stops"], correct["stops"]])
                return
            if got["minimum"] < -TOLERANCE:
                failures.append([case, "interior limit", got["minimum"]])
                return
            for at, ours, theirs in zip(
                request["times"], got["factors"], correct["factors"], strict=True
            ):
                if not math.isclose(ours, theirs, abs_tol=1e-10, rel_tol=0):
                    failures.append([case, "active gradient factor", at, ours, theirs])
                    return
                stats["factorChecks"] += 1
            stats["ascentReplayPoints"] += got["checked"]
            stats["schedules"] += 1
        else:
            stats["histories"] += 1
        for ours, theirs in zip(got["samples"], correct["samples"], strict=True):
            if len(ours) != 49:
                raise ValueError("Incomplete state")
            delta = max(abs(a - b) for a, b in zip(ours, theirs, strict=True))
            maximum = max(maximum, delta)
            stats["stations"] += 1
            stats["tensions"] += 32
            stats["compartmentLimits"] += 16
            if not math.isfinite(delta) or delta > TOLERANCE:
                failures.append([case, "tension or limit", delta])
                return

    with subprocess.Popen(
        ["node", "tests/model-comparison.cjs"],
        cwd=ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    ) as engine:
        try:
            for i, example in enumerate(matrix(full)):
                stats["scheduled"] += 1
                compare(engine, [i, example], *reference(example))
            for n, (req, truth) in enumerate(histories(full)):
                compare(engine, ["history", n], req, truth)
        finally:
            engine.stdin.close()
    summary = {
        "reference": "DecoTengu 0.14.1 · ZH-L16C",
        "seed": SEED,
        "mode": "full" if full else "small",
        "maxAbsBar": maximum,
        "toleranceBar": TOLERANCE,
        "totals": stats,
        "differences": len(failures),
        "examples": failures[:10],
        "childStatus": engine.returncode,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 1 if failures or engine.returncode or stats["schedules"] != stats["scheduled"] else 0


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--full", action="store_true")
    raise SystemExit(run(cli.parse_args().full))
