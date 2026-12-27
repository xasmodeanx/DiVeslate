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


def partial_bounds(p0, p1, k, dt, fraction, dry0, dry1):
    """Enclose a single gas with tangents from both ends, independently of the JS curvature test."""
    speed0 = (fraction * dry0 - p0) * k * dt
    speed1 = (fraction * dry1 - p1) * k * dt
    # The derivative is monotone on a linear exposure. Use the smaller
    # and larger end slopes separately, integrating forwards and backwards.
    least = min(0, speed0, speed1)
    most = max(0, speed0, speed1)
    pad = 1e-11 * (1 + k * dt)
    low = max(0, max(p0 + least, p1 - most) - pad)
    high = min(p0 + most, p1 - least) + pad
    if not low <= min(p0, p1) <= max(p0, p1) <= high:
        raise ArithmeticError("Reference enclosure missed an endpoint")
    return low, high


def enclosed(m, gas, left, right, dt, allowance):
    """Bound total tension, coefficient ratios, ambient pressure and GF separately."""
    a, g0, before = left
    b, g1, after = right
    floor = min(a, b) + allowance
    gf = min(g0, g1)
    dry = (a - m.water_vapour_pressure, b - m.water_vapour_pressure)
    for i, ((n0, h0), (n1, h1)) in enumerate(zip(before.tissues, after.tissues, strict=True)):
        nlo, nhi = partial_bounds(n0, n1, m.n2_k_const[i], dt, gas.n2 / 100, *dry)
        hlo, hhi = partial_bounds(h0, h1, m.he_k_const[i], dt, gas.he / 100, *dry)
        if nhi + hhi < floor - 1e-10:
            continue
        f_lo = hlo / (hlo + nhi) if hlo + nhi else 0.0
        f_hi = hhi / (hhi + nlo) if hhi + nlo else 1.0
        small_a = min((1 - f) * m.N2_A[i] + f * m.HE_A[i] for f in (f_lo, f_hi))
        large_b = max((1 - f) * m.N2_B[i] + f * m.HE_B[i] for f in (f_lo, f_hi))
        # All quantities here increase allowable tension except b.
        if not floor * (1 - gf + gf / large_b) + gf * small_a > nhi + hhi + 1e-10:
            return False
    return True


def protect(m, gas, start, end, minutes, allowance=TOLERANCE):
    """Independently subdivide reference legs, stopping on a bad or inconclusive comparison."""
    stack = [(start, end, minutes, 0)]
    count = 0
    while stack:
        left, right, dt, depth = stack.pop()
        count += 1
        if enclosed(m, gas, left, right, dt, allowance):
            continue
        if depth >= 30 or count >= 8192:
            raise ArithmeticError("Reference could not bound the full interval")
        bar, gf, before = left
        half = dt / 2
        state = m.load(bar, half, gas, (right[0] - bar) / dt, before)
        middle = (0.5 * (bar + right[0]), 0.5 * (gf + right[1]), state)
        stack.extend(((left, middle, half, depth + 1), (middle, right, half, depth + 1)))
    return count


def legs(engine, steps):
    """Keep explicit piecewise pressures, GF, gas and time from the independent schedule."""
    segments = []
    count = 0
    for start, end in itertools.pairwise(steps):
        if end.phase not in ("ascent", "deco_stop"):
            continue
        if end.time <= start.time:
            raise ArithmeticError("Non-positive duration")
        # Direct ascent uses the high GF throughout. The low GF at the
        # preceding hold changes instantaneously at departure.
        arrival = end.data.gf
        departure = arrival if not engine.deco_table and start.phase == "const" else start.data.gf
        segments.append(
            [start.time, end.time, start.abs_p, end.abs_p, departure, arrival, end.gas.o2, end.gas.he]
        )
        count += protect(
            engine.model,
            end.gas,
            (start.abs_p, departure, start.data),
            (end.abs_p, arrival, end.data),
            end.time - start.time,
        )
    return segments, count


def same_segments(ours, theirs):
    """Check both ends of every common interval, allowing an extra split within a linear leg."""
    if not ours or not theirs:
        return False
    for phases in (ours, theirs):
        if any(abs(p[1] - q[0]) > TOLERANCE for p, q in itertools.pairwise(phases)):
            return False

    def at(row, t):
        factor = (t - row[0]) / (row[1] - row[0])
        return [row[k] + factor * (row[k + 1] - row[k]) for k in (2, 4)]

    i = j = 0
    t = ours[0][0]
    if abs(t - theirs[0][0]) > 1e-8:
        return False
    while i < len(ours) and j < len(theirs):
        a, b = ours[i], theirs[j]
        end = min(a[1], b[1])
        if a[6:] != b[6:] or end <= t or max(a[0], b[0]) > t + 1e-8 or a[1] <= a[0] or b[1] <= b[0]:
            return False
        for s in (t, end):
            (p, g), (q, h) = at(a, s), at(b, s)
            if not (abs(p - q) <= TOLERANCE and abs(g - h) <= 1e-10):
                return False
        i += a[1] <= end + 1e-8
        j += b[1] <= end + 1e-8
        t = end
    return i == len(ours) and j == len(theirs)


def calculate_reference(case):
    """Configure the reference model explicitly and generate a fresh schedule."""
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
    return e, list(e.calculate(d, t))


def reference(case):
    """Read all 32 tensions and 16 limits at the reference events."""
    d, t, mixes, lo, hi, p, rho, down, up, last = case
    e, steps = calculate_reference(case)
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
    segments, count = legs(e, steps)
    return request, {
        "intervals": segments,
        "bounds": count,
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


def direct_cases(full):
    """Time counts from descent. Include capped, immediate and whole-minute boundaries."""
    special = [
        (26, 21, 35, 85, 1.01325, 1000, 18, 9, 360),
        (12, 32, 0, 90, 1.01325, 1000, 18, 9, 60),
        (44, 21, 35, 10, 0.8, 1025, 3, 15, 60),
        (36, 21, 0, 65, 0.8, DENSITY, 20, 12, 80),
        (20, 18, 45, 60, 0.82, 1000, 5, 1, 180),
    ]
    if full:
        for d, (o, h), gf, (p, rho, down, up) in itertools.product(
            (9, 19, 30, 55, 90),
            ((21, 0), (32, 0), (18, 45), (21, 35)),
            (30, 60, 85, 100),
            ((0.75, 1000, 18, 9), (1.01325, 1025, 12, 6)),
        ):
            special.append((d, o, h, gf, p, rho, down, up, 360))
    for d, o, h, gf, p, rho, down, up, cap in special:
        yield {
            "depthM": d,
            "mix": {"o2": o, "he": h},
            "stationBar": p,
            "density": rho,
            "history": "equilibrium",
            "gfLow": min(gf, 30),
            "gfHigh": gf,
            "upMMin": up,
            "downMMin": down,
            "capMin": cap,
        }


def direct_comparison(query, reported, stats):
    """Enclose every preceding ascent without tolerance, then verify any reported witness."""
    m = ZH_L16C_GF()
    start = query["stationBar"]
    depth = query["depthM"]
    delta = query["density"] * 9.80665 / 100000 * depth
    at = start + delta
    down = depth / query["downMMin"]
    up = depth / query["upMMin"]
    gf = query["gfHigh"] / 100
    o, h = query["mix"]["o2"], query["mix"]["he"]
    gas = GasMix(0, o, 100 - o - h, h)
    base = m.load(start, down, gas, delta / down, m.init(start))
    if reported["gfHigh"] != query["gfHigh"] or not (
        math.isclose(reported["ascentMin"], up, abs_tol=1e-10, rel_tol=0)
        and math.isclose(reported["descentMin"], down, abs_tol=1e-10, rel_tol=0)
    ):
        raise ArithmeticError("Wrong ascent or descent duration or GF setting")
    cap = query["capMin"]
    last = None
    for minute in [down, *range(int(down) + 1, cap + 1)]:
        prefix = base if minute == down else m.load(at, minute - down, gas, 0, base)
        if minute == reported.get("firstFailMin"):
            status = "on arrival" if minute == down else "boundary"
            if (
                reported["status"] != status
                or reported["limitMin"] != last
                or (
                    last is not None
                    and not math.isclose(reported["levelMin"], last - down, rel_tol=0, abs_tol=1e-9)
                )
            ):
                raise ArithmeticError("Wrong preceding minute or failure status")
            witness = reported["witness"]
            t = witness["afterMin"]
            if not 0 <= t <= up + 1e-10 or witness["atSurface"] != math.isclose(
                t, up, abs_tol=1e-10, rel_tol=0
            ):
                raise ArithmeticError("Wrong location on the ascent")
            here = prefix if t == 0 else m.load(at, t, gas, -delta / up, prefix)
            limits = list(m.gf_limit(gf, here))
            tissue = witness["compartment"]
            if not 1 <= tissue <= 16 or tissue != reported["limitingCompartment"]:
                raise ArithmeticError("Invalid witness compartment")
            pressure = at - delta * t / up
            margin = pressure - limits[tissue - 1]
            if not (
                margin < 0
                and witness["marginBar"] < 0
                and abs(margin - witness["marginBar"]) <= TOLERANCE
                and max(limits) - limits[tissue - 1] <= TOLERANCE
            ):
                raise ArithmeticError("Failure point not corroborated")
            stats["directWitnesses"] += 1
            stats["arrivalFailures"] += int(minute == down)
            return
        end = m.load(at, up, gas, -delta / up, prefix)
        count = protect(m, gas, (at, gf, prefix), (start, gf, end), up, allowance=0)
        stats["directIntervals"] += count
        stats["directAscents"] += 1
        if minute != down:
            last = minute
    if (
        reported["status"] != "capped"
        or reported["throughMin"] != cap
        or reported["limitMin"] is not None
        or "witness" in reported
        or "firstFailMin" in reported
    ):
        raise ArithmeticError("Expected an unresolved search limit")
    stats["cappedSearches"] += 1


def repeat_returns():
    """DS-F45. Independently carry a first schedule through a surface interval and second ascent."""
    e, steps = calculate_reference((30, 25, [(0, 21, 0)], 30, 85, 0.8, 1000, 20, 10, 3))
    m = e.model
    air = GasMix(0, 21, 79, 0)
    history = m.load(0.8, 5, GasMix(0, 20.98, 79.02, 0), 0, steps[-1].data)
    n, h = zip(*history.tissues, strict=True)
    checked = 0
    for depth, bottom, switch in [
        (12, 10, None),
        (12, 10, 21),
        (12, 10, 19),
        (12, 10, 32),
        (1, 0.15, None),
    ]:
        at = 0.8 + depth * 0.0980665
        query = {
            "history": {"ambientBar": 0.8, "nitrogenBar": n, "heliumBar": h},
            "depthM": depth,
            "bottomMin": bottom,
            "downMMin": 20,
            "upMMin": 10,
            "stationBar": 0.8,
            "density": 1000,
            "gfLow": 30,
            "gfHigh": 85,
            "mix": {"o2": 21, "he": 0},
            "rmvLMin": 18,
        }
        start, p, dt = history, 0.8, depth / 20
        if switch is not None:
            query["travel"] = {"depthM": 1, "o2": switch, "he": 0}
            start = m.load(0.8, 0.05, GasMix(0, switch, 100 - switch, 0), 1.96133, history)
            p = 0.8 + 0.0980665
            dt -= 0.05
            if not p < max(m.gf_limit(0.30, start)):
                raise ArithmeticError("Fixture no longer separates the descent check")
        arrival = m.load(p, dt, air, 1.96133, start)
        before = m.load(at, bottom - depth / 20, air, 0, arrival)
        duration = depth / 10
        final = m.load(at, duration, air, -0.980665, before)
        protect(m, air, (at, 0.85, before), (0.8, 0.85, final), duration, allowance=0)
        # Include the high-GF departure and the entire return grid. Exclude
        # the low-GF endpoint of the preceding hold at the same instant.
        margins = [at - max(m.gf_limit(0.85, before))]
        for i in range(1, 2 * depth + 1):
            state = m.load(at, i / 20, air, -0.980665, before)
            margins.append(at - 0.980665 * i / 20 - max(m.gf_limit(0.85, state)))
        output = subprocess.run(
            ["node", "tools/calculate.cjs", "plan"],
            cwd=ROOT,
            input=json.dumps(query),
            capture_output=True,
            text=True,
            timeout=10,
            check=True,
        )
        result = json.loads(output.stdout)["result"]
        audit = result["audit"]
        if result["stops"] or not math.isclose(
            min(margins), audit["minAscentMarginBar"], rel_tol=0, abs_tol=TOLERANCE
        ):
            raise ArithmeticError("Wrong repeat ascent or sampled minimum")
        if not math.isclose(
            0.8 * min(switch or 21, 21) / 100 / 1.01325,
            audit["minPpO2Ata"],
            rel_tol=0,
            abs_tol=TOLERANCE,
        ):
            raise ArithmeticError("The oxygen comparison missed the descent")
        checked += 1
    return checked


def self_check():
    """An independent guard should separate a known crossing and a neighboring hold."""
    m = ZH_L16C_GF()
    air = GasMix(0, 21, 79, 0)
    blend = GasMix(12, 18, 37, 45)
    depth = m.load(0.8, 1.2, air, 2.0, m.init(0.8))
    checks = 0
    for offset in (-0.01, 0.0):
        bottom = m.load(3.2, 13.428199402101503 + offset, air, 0, depth)
        start = m.load(3.2, 1, air, -1.2, bottom)
        end = m.load(2, 3, blend, 0, start)
        witness = m.load(2, 1.23528, blend, 0, start)
        margin = 2 - max(m.gf_limit(0.1, witness))
        if offset == 0 and abs(margin + 1e-6) > 1e-10:
            raise ArithmeticError("Lost the independent interior witness")
        try:
            protect(m, blend, (2, 0.1, start), (2, 0.1, end), 3)
        except ArithmeticError as err:
            if offset or str(err) != "Reference could not bound the full interval":
                raise
        else:
            if not offset:
                raise ArithmeticError("The reference accepted the interval with a crossing")
        checks += 1
    return checks


def run(full):
    if version("decotengu") != "0.14.1":
        raise ValueError("Install the pinned reference edition")
    stats = Counter()
    stats["sensitivityChecks"] = self_check()
    stats["repeatReturns"] = repeat_returns()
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
        if "search" in request:
            try:
                direct_comparison(request["search"], got, stats)
                stats["directSearches"] += 1
            except (ArithmeticError, KeyError, TypeError, ValueError) as error:
                failures.append([case, str(error)])
            return
        if "stops" in correct:
            if got["stops"] != correct["stops"] or not math.isclose(
                got["runtimeMin"], correct["runtimeMin"], abs_tol=TOLERANCE, rel_tol=0
            ):
                failures.append([case, "schedule", got["stops"], correct["stops"]])
                return
            if not same_segments(got["intervals"], correct["intervals"]):
                failures.append(
                    [case, "return intervals", got["intervals"][:2], correct["intervals"][:2]]
                )
                return
            stats["coveredLegs"] += len(correct["intervals"])
            stats["referenceIntervals"] += correct["bounds"]
            stats["boundedCompartments"] += 16 * len(correct["intervals"])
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
            for n, candidate in enumerate(direct_cases(full)):
                compare(engine, ["direct", n, candidate], {"search": candidate}, None)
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
