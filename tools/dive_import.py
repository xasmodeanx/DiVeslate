"""DS-REQ-050/051/052. Import an authorized Shearwater portable-v1 recovery offline."""

import argparse
import csv
import gzip
import hashlib
import io
import json
import math
import sys
from pathlib import Path
from zipfile import BadZipFile, ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / ".agents/skills/ssi-oracle/scripts"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import private_store as store
from readability import check_readable

COLUMNS = [
    "dive_number",
    "sample_index",
    "record_index",
    "nominal_offset_s",
    "depth_ft",
    "depth_m",
    "temperature_f",
    "temperature_c",
    "o2_pct",
    "he_pct",
    "tank0_psi",
    "tank1_psi",
    "tank0_word",
    "tank1_word",
    "sac_word",
    "stop_depth_ft",
    "ndl_or_stop_min",
    "tts_min",
    "ceiling_ft",
    "gf99_word",
    "cns_word",
    "status_word",
]
CLOCKS = {"device_wall_clock", "app_start_as_stored"}
TITLES = {"mode", "site_name", "country", "region"}
FIELDS = set(
    [
        "dive_number",
        "interval_ms",
        "samples",
        "duration_sec",
        "max_ft_device",
        "max_ft_sampled",
        "min_f_sampled",
        "max_f_sampled",
        "last_sample_s",
        "density_setting_kg_m3",
        "atmosphere_mbar",
        "gf_low",
        "gf_high",
        "tank0_readings",
        "tank1_readings",
        "sac_nonzero_candidate_count",
        "tissue_sets",
        "event_records",
        "tagged_pueblo",
        "possible_pueblo",
    ]
)
EXCLUDE = {
    "id",
    "table_version",
    "created_at",
    "updated_at",
    "date_timestamp",
    "legacy_migration",
    "dive_computer_serial",
    "serial_number",
    "dive_number",
    "dive_location",
    "dive_buddy_ids",
    "gear_items",
    "shared_id",
    "ref_id",
    "geohash",
}


def require(condition):
    """Abort before replacing any earlier snapshot on a structural or calibration mismatch."""
    if not condition:
        raise ValueError("Unsupported or inconsistent dive export. Earlier history remains in place.")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def numeric(value):
    """Translate blanks to missing and reject nonfinite, imprecisely large or malformed values."""
    if value == "":
        return None
    n = float(value)
    require(math.isfinite(n) and abs(n) < 2**53)
    return int(n) if n.is_integer() else n


def rows(data):
    """Require distinct headers and a stable number of cells, including quoted place names."""
    source = csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline=""))
    require(source.fieldnames and len(set(source.fieldnames)) == len(source.fieldnames))
    result = []
    for row in source:
        require(None not in row and None not in row.values())
        result.append(row)
    return result


def decoded(raw):
    if isinstance(raw, str) and raw.startswith(("[", "{")):
        return json.loads(raw)
    return raw


def records(zipped, kind):
    """Join by the recovery's internal key without exporting sync or account identifiers."""
    table = {}
    for line in zipped.read("tables/" + kind + ".jsonl").splitlines():
        row = json.loads(line)
        require(row["id"] not in table)
        table[row["id"]] = row
    return table


def descriptive(record):
    return {
        key: decoded(value)
        for key, value in record.items()
        if key not in EXCLUDE
        and not key.startswith("_")
        and value not in (None, "", "null", "[]", "{}")
    }


def related(details, calculated, sites, gear, buddies):
    """Preserve owner notes, actual surface fixes, entered gear and logs without inferring underwater positions."""
    data = {"logbook": descriptive(details), "summary": descriptive(calculated)}
    if details.get("dive_location"):
        data["site"] = descriptive(sites[details["dive_location"]])
    for key, ids, lookup in (
        ("equipment", "gear_items", gear),
        ("buddies", "dive_buddy_ids", buddies),
    ):
        if details.get(ids):
            data[key] = [
                descriptive(lookup[id_]) if id_ in lookup else {"label": "Reference unavailable"}
                for id_ in decoded(details[ids])
            ]
    return data


def verify_record(summary, data, samples):
    """Compare every CSV value to the recovery's 32-byte imperial PNF records. Units match this format only."""
    number = int(summary["dive_number"])
    step = int(summary["interval_ms"])
    require(len(data) % 32 == 0 and digest(data) == summary["pnf_sha256"])
    require(len(samples) == int(summary["samples"]) > 0 and 0 < step <= 60000)
    require(list(samples[0]) == COLUMNS)
    by_type = {data[i]: data[i : i + 32] for i in range(0, len(data), 32)}

    def be(raw):
        return int.from_bytes(raw, "big")

    require(by_type[0x10][8] == 1 and be(by_type[0x15][23:25]) == step)
    require(be(by_type[0x20][6:9]) == int(summary["duration_sec"]))
    require(be(by_type[0x20][4:6]) / 10 == float(summary["max_ft_device"]))
    require(be(by_type[0x13][3:5]) == int(summary["density_setting_kg_m3"]))
    require(be(by_type[0x11][16:18]) == int(summary["atmosphere_mbar"]))
    require(list(by_type[0x10][4:6]) == [int(summary["gf_low"]), int(summary["gf_high"])])

    def psi(word):
        return None if word == 0 or word >= 0xFFF0 else (word & 4095) * 2

    profile = []
    extras = []
    stream = hashlib.sha256()
    for j in range(len(data) // 32):
        r = data[32 * j : 32 * j + 32]
        if r[0] != 1:
            # Event and tissue records retain record order, without attributing an invented time or units.
            if r[0] == 0x30 or 0x70 <= r[0] <= 0x75:
                extras.append([j, r.hex()])
            continue
        stream.update(r)
        i = len(profile)
        f = be(r[1:3]) / 10
        t = r[14]
        tank0 = be(r[28:30])
        tank1 = be(r[20:22])
        expected = [
            number,
            i,
            j,
            i * step / 1000,
            f,
            f * 0.3048,
            t,
            round((t - 32) * 5 / 9, 3),
            r[8],
            r[9],
            psi(tank0),
            psi(tank1),
            tank0,
            tank1,
            be(r[30:32]),
            be(r[3:5]),
            r[10],
            be(r[5:7]),
            r[24],
            r[25],
            r[23],
            r[12],
        ]
        row = [numeric(samples[i][k]) for k in COLUMNS]
        require(
            abs(row[5] - expected[5]) < 1e-9 and row[:5] == expected[:5] and row[6:] == expected[6:]
        )
        profile.append(row)
    require(len(profile) == len(samples) and stream.hexdigest() == summary["sample_bytes_sha256"])
    for channel in (0, 1):
        require(
            sum(r[10 + channel] is not None for r in profile) == int(summary[f"tank{channel}_readings"])
        )
    require(max(r[4] for r in profile) == float(summary["max_ft_sampled"]))
    require(min(r[6] for r in profile) == float(summary["min_f_sampled"]))
    require(max(r[6] for r in profile) == float(summary["max_f_sampled"]))
    require(sum(s.startswith("30") for _, s in extras) == int(summary["event_records"]))
    require(sum(s.startswith("70") for _, s in extras) == int(summary["tissue_sets"]))
    return profile, extras


def import_history(root, *, revisions=None):
    """Read, reconcile and return one self-contained history. Never open a device database or extract the ZIP."""
    root = Path(root).expanduser().absolute()

    def source(name, limit):
        data = store.read(root / name, limit, private=False)
        if revisions is not None:
            revisions[root / name] = (limit, digest(data))
        return data

    index = rows(source("index.csv", 16_000_000))
    payload = source("archive/Dive-History.zip", 128_000_000)
    require(0 < len(index) <= 4096)
    dives = []
    with ZipFile(io.BytesIO(payload)) as z:
        meta = z.infolist()
        require(len(meta) < 10000 and len(z.namelist()) == len(set(z.namelist())))
        require(sum(i.file_size for i in meta) <= 256_000_000)
        overview = rows(z.read("dives.csv"))
        require(len(index) == len(overview))
        details = records(z, "dive_details")
        calculated = records(z, "calculated_dive_log_samples")
        places = records(z, "geo_site")
        gear = records(z, "gear_item")
        buddies = records(z, "dive_buddy")
        # A portable recovery may include an unnumbered detail with no samples.
        # Detect collisions *before* assigning a dictionary entry, in either order.
        identifiers = {}
        for key, detail in details.items():
            raw = detail["dive_number"]
            if raw is None or raw == "":
                continue
            require(
                type(raw) in (int, float)
                or (isinstance(raw, str) and raw.isascii() and raw.isdecimal())
            )
            number = numeric(raw)
            require(isinstance(number, int) and number >= 0)
            if number == 0:
                continue
            require(number not in identifiers)
            identifiers[number] = key
        require(len(identifiers) == len(overview) and set(identifiers.values()) == set(calculated))
        seen = set()
        for item, record in zip(index, overview, strict=True):
            number = int(item["dive_number"])
            require(
                number > 0
                and number not in seen
                and number in identifiers
                and item["samples_path"] == f"samples/{number:03d}.csv"
            )
            seen.add(number)
            for k in item.keys() & record.keys():
                require(item[k] == record[k])
            samples = rows(source(item["samples_path"], 8_000_000))
            profile, extras = verify_record(record, z.read(f"pnf/{number:03d}.pnf"), samples)
            require(profile[-1][3] == float(item["last_sample_s"]))
            summary = {
                k: v if k in CLOCKS | TITLES else numeric(v)
                for k, v in {**item, **record}.items()
                if k in CLOCKS | TITLES | FIELDS
            }
            key = identifiers[number]
            log = related(details[key], calculated[key], places, gear, buddies)
            require(log["summary"]["duration_sec"] == summary["duration_sec"])
            dives.append({"meta": summary, "rows": profile, "records": extras, "details": log})
    return {"format": "diveslate-history-1", "columns": COLUMNS, "dives": dives}


def encode(history):
    return gzip.compress(
        json.dumps(history, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode(),
        compresslevel=6,
        mtime=0,
    )


def run(root, dest):
    """One writer at a time. Repeating the same import makes no extra data or revision."""
    with store.locked(dest) as folder:
        target = folder / "history.json.gz"
        prior = store.previous(target)
        revisions = {}
        history = import_history(root, revisions=revisions)
        result = encode(history)
        raw = gzip.decompress(result)
        require(len(raw) <= store.CAP)
        check_readable(b'{"format":"diveslate-vault-1","history":' + raw + b"}")

        def still_current():
            for path, (limit, seen) in revisions.items():
                require(digest(store.read(path, limit, private=False)) == seen)

        if prior != result:
            store.replace(target, result, expected=prior, before_commit=still_current)
        else:
            still_current()
        return {
            "dives": len(history["dives"]),
            "samples": sum(len(d["rows"]) for d in history["dives"]),
            "result": "verified" if prior == result else "saved",
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path)
    parser.add_argument("--inputs", type=Path, default=store.HOME / "inputs")
    args = parser.parse_args()
    try:
        print(json.dumps(run(args.export, args.inputs)))
    except (
        OSError,
        KeyError,
        IndexError,
        TypeError,
        ValueError,
        OverflowError,
        BadZipFile,
        RuntimeError,
        csv.Error,
    ):
        parser.exit(
            1,
            "Could not verify and save the recovery. Check input format, ownership, available space and other writers.\n",
        )
