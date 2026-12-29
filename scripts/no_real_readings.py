#!/usr/bin/env python3 -I
"""Fails if the repository, or a commit message, carries real SINCA readings.

SINCA readings have no open licence: they may be used on the bench, never
published. The files downloaded by `scripts/fetch-data.sh` are the reference.
Two kinds of copy are looked for, in every tracked or new text file and in every
commit message of every branch:

 1. a run of 3 or 4 consecutive hourly values that appears in one station's
    series and says enough to point at a single moment (it occurs once and its
    values add up to at least BITS bits);
 2. a row in the SINCA layout, `YYMMDD;HHMM;validated;preliminary;unvalidated`,
    whose date and hour exist in a station file with the same value in the
    same column.

2026 files are never opened. The files are looked for in CACHE_SINCA_DIR, or in
`$BRUMA_CACHE/sinca`. Every station file of 2021 to 2025 must be there with
values in it, or the check fails: the machine that decides what gets published
must not pass without having looked. Where the readings cannot be (a
contributor's machine), BRUMA_WITHOUT_READINGS=1 runs the self-test alone and
says the scan was skipped; so does a GitHub-hosted runner, but not a self-hosted
one. A directory that was named and is incomplete fails everywhere.

    scripts/no_real_readings.py [CACHE_SINCA_DIR]
    scripts/no_real_readings.py --history           # also every line any commit ever added
    scripts/no_real_readings.py --self-test
"""
import glob
import math
import os
import re
import subprocess
import sys
import tempfile
from collections import Counter

BITS = 18.0
WINDOWS = (3, 4)
REFERENCE = [f"{station}_pm25_{year}w.csv" for station in (901, 902, 905) for year in range(2021, 2026)]
NUMBER = re.compile(r"(?<![\w.])\d+(?:[.,]\d+)?")
GLUE = re.compile(r"[\s,;|\[\]()]*")
ROW = re.compile(r"(?<!\d)(\d{6});(\d{4});([^;\n]*);([^;\n]*);([^;\n]*)")


def number(text):
    return float(text.replace(",", "."))


def dropped(text):
    """Dates and hours of the SINCA layout are not values."""
    return bool(re.fullmatch(r"\d{6,}|(?:[01]\d|2[0-3])00", text))


def load(directory):
    """Series per station file (never 2026) and rows keyed by date and hour."""
    series, rows = [], {}
    for path in sorted(glob.glob(os.path.join(directory, "*_pm25_20[0-9][0-9]w.csv"))):
        if "2026" in os.path.basename(path):
            continue
        preferred = []
        for line in open(path, encoding="latin-1").read().splitlines()[1:]:
            part = line.split(";")
            if len(part) < 5:
                continue
            cells = [part[i].strip() for i in (2, 3, 4)]
            for column, cell in enumerate(cells):
                if cell:
                    rows.setdefault((part[0], part[1], column), set()).add(number(cell))
            first = next((number(c) for c in cells if c), None)
            if first is not None:
                preferred.append(first)
        series.append(preferred)
    return series, rows


def missing(directory):
    """Reference files that are absent or hold no reading."""
    absent = []
    for name in REFERENCE:
        try:
            lines = open(os.path.join(directory, name), encoding="latin-1").read().splitlines()[1:]
        except OSError:
            lines = []
        if not any(c.strip() for line in lines if line.count(";") >= 4 for c in line.split(";")[2:5]):
            absent.append(name)
    return absent


def may_skip(environ):
    """Only where nothing is published from, and only when no directory was named."""
    return environ.get("BRUMA_WITHOUT_READINGS") == "1" or environ.get("RUNNER_ENVIRONMENT") == "github-hosted"


def index(series):
    count = {k: Counter() for k in WINDOWS}
    for values in series:
        for k in WINDOWS:
            for i in range(len(values) - k + 1):
                count[k][tuple(values[i : i + k])] += 1
    return count


def bits(window):
    return sum(math.log2(1 + v) for v in window)


def look(label, text, count, rows):
    """What in `text` copies real readings. Returns messages with no values in them."""
    found = []
    for m in ROW.finditer(text):
        for column, cell in enumerate(m.groups()[2:]):
            if re.fullmatch(r"\d+(?:[.,]\d+)?", cell.strip()) and number(cell) in rows.get((m.group(1), m.group(2), column), ()):
                found.append(f"{label}: a row in the SINCA layout for {m.group(1)} {m.group(2)}")
                break
    kept = NUMBER.sub(lambda m: " " if dropped(m.group()) else m.group(), text)
    marks = list(NUMBER.finditer(kept))
    values = [number(m.group()) for m in marks]
    joined = [bool(GLUE.fullmatch(kept[a.end() : b.start()])) for a, b in zip(marks, marks[1:])]
    for k in WINDOWS:
        for i in range(len(values) - k + 1):
            window = tuple(values[i : i + k])
            if (
                all(joined[i : i + k - 1])
                and count[k].get(window) == 1
                and bits(window) >= BITS
                and len(set(window)) >= 3
                and len({b - a for a, b in zip(window, window[1:])}) > 1
            ):
                found.append(f"{label}: {k} consecutive values that occur once in a station series")
                break
    return list(dict.fromkeys(found))


def texts():
    names = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard"],
        capture_output=True, text=True, check=True,
    ).stdout.split("\n")
    for name in filter(None, names):
        try:
            yield name, open(name, encoding="utf-8").read()
        except (UnicodeDecodeError, FileNotFoundError, IsADirectoryError):
            continue
    log = subprocess.run(
        ["git", "log", "--all", "--format=%H%x00%B%x01"],
        capture_output=True, text=True, check=True,
    ).stdout
    for entry in filter(None, log.split("\x01")):
        sha, _, body = entry.strip().partition("\x00")
        yield f"commit {sha[:10]}", body


def history():
    """Lines added by any commit of any branch, per commit and file."""
    out = subprocess.run(
        ["git", "log", "--all", "-p", "--format=commit %h", "--no-color"],
        capture_output=True, text=True, errors="replace", check=True,
    ).stdout
    chunks, commit, name = {}, "", ""
    for line in out.splitlines():
        if line.startswith("commit "):
            commit = line[7:]
        elif line.startswith("+++ "):
            name = line[6:]
        elif line.startswith("+"):
            chunks.setdefault((commit, name), []).append(line[1:])
    for (commit, name), lines in chunks.items():
        yield f"{commit} {name}", "\n".join(lines)


def self_test():
    """Fake files with invented 'readings': the check must catch a copy of them and
    leave alone a text that is not."""
    with tempfile.TemporaryDirectory() as tmp:
        rows = [
            f"2501{d:02d};{h:02d}00;{((d * 24 + h) ** 2 * 7 + (d * 24 + h) * 13) % 197 + 3};;"
            for d in range(1, 8)
            for h in range(24)
        ]
        # one hour with a decimal in the preliminary column
        rows[40] = rows[40].split(";")[0] + ";" + rows[40].split(";")[1] + ";;77,5;"
        with open(os.path.join(tmp, "901_pm25_2024w.csv"), "w", encoding="latin-1") as f:
            f.write("header\n" + "\n".join(rows) + "\n")
        with open(os.path.join(tmp, "901_pm25_2026w.csv"), "w", encoding="latin-1") as f:
            f.write("header\n260101;0100;999;;\n")
        series, table = load(tmp)
        count = index(series)
        values = [number(r.split(";")[2]) for r in rows[:30] if r.split(";")[2]]
        copy_list = ", ".join(f"{v:g}" for v in values[5:9])
        mistakes = []
        if not look("list", f"measured {copy_list} that night", count, table):
            mistakes.append("a list of 4 real values was not caught")
        if not look("row", f"let csv = \"h\\n{rows[10]}\\n\";", count, table):
            mistakes.append("a row of the SINCA layout was not caught")
        decimal = rows[40]
        if not look("decimal", f"x = \"{decimal}\"", count, table):
            mistakes.append("a row with a decimal value was not caught")
        invented = "let v = [12.0, 14.0, 20.0, 31.0];\nlet csv = \"h\\n250703;1200;999;;\\n\";"
        if look("invented", invented, count, table):
            mistakes.append("invented values were reported")
        if look("short", "it said 5 and then 9", count, table):
            mistakes.append("two small numbers were reported")
        if any(t == 999.0 for s in series for t in s):
            mistakes.append("a 2026 file was read")
        if len(missing(tmp)) != len(REFERENCE) - 1:
            mistakes.append("an incomplete set of reference files was accepted")
        for name in REFERENCE:
            with open(os.path.join(tmp, name), "w", encoding="latin-1") as f:
                f.write("header\n250101;0100;7;;\n")
        if missing(tmp):
            mistakes.append("a complete set of reference files was refused")
        with open(os.path.join(tmp, REFERENCE[0]), "w", encoding="latin-1") as f:
            f.write("<html>error</html>\n")
        if missing(tmp) != REFERENCE[:1]:
            mistakes.append("a reference file without readings was accepted")
        if may_skip({}) or may_skip({"GITHUB_ACTIONS": "true", "RUNNER_ENVIRONMENT": "self-hosted"}):
            mistakes.append("the scan could be skipped where it must run")
        if not may_skip({"RUNNER_ENVIRONMENT": "github-hosted"}):
            mistakes.append("a GitHub-hosted runner could not skip the scan")
        return mistakes


def main():
    if "--self-test" in sys.argv:
        mistakes = self_test()
        print("\n".join(mistakes) if mistakes else "no_real_readings self-test: ok")
        return 1 if mistakes else 0
    mistakes = self_test()
    if mistakes:
        print("\n".join(mistakes))
        return 1
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    cache = os.environ.get("BRUMA_CACHE")
    directory = args[0] if args else cache and os.path.join(cache, "sinca")
    if not directory and may_skip(os.environ):
        print("no_real_readings: self-test ok; SKIPPED the scan, there are no readings here")
        return 0
    if not directory:
        print(
            "no_real_readings: FAILED, the scan did not run. Set BRUMA_CACHE to the cache of "
            "scripts/fetch-data.sh, or BRUMA_WITHOUT_READINGS=1 on a machine that publishes nothing."
        )
        return 1
    absent = missing(directory)
    if absent:
        print(f"no_real_readings: FAILED, missing or empty in {directory}: {', '.join(absent)}")
        return 1
    series, rows = load(directory)
    count = index(series)
    source = history() if "--history" in sys.argv else texts()
    found = [f for label, text in source for f in look(label, text, count, rows)]
    print("\n".join(found) if found else "no_real_readings: no copy of real readings found")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
