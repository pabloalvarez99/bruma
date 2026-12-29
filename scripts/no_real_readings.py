#!/usr/bin/env python3 -I
"""Fails if the repository, or a commit message, carries real SINCA readings.

SINCA readings have no open licence: they may be used on the bench, never
published. The files downloaded by `scripts/fetch-data.sh` are the reference.
Three kinds of copy are looked for, in every tracked or new text file and in every
commit message of every branch:

 1. a run of 3 or 4 values that appears in one station's series and says enough
    to point at a single moment (it occurs once and its values add up to at
    least BITS bits). The numbers of a file are read in the order they appear,
    and also every 2nd to 12th one (the comma read as decimal and as separator, the series also newest first), so that units, hour labels, table
    columns, keys, JSON objects and timestamps between the values do not hide
    them;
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

Two checks need no readings and run everywhere, GitHub included:

 - binary files: a file that is not UTF-8 text must be listed, with its SHA-256,
   in `scripts/allowed-binaries.txt`; any other is a failure. A compressed,
   image, tile or UTF-16 copy of readings would otherwise go unread;
 - the name of the Coquimbo network CEAZA must not appear in the repository
   (path or content), except in the two files that explain the rule: no file of
   that network has a licence to be published, and there are no reference files
   to compare against, so the name is all there is to look for.

What does NOT run on GitHub is the comparison with the readings. The GitHub
result says so, and does not replace `--before-main`, which every entry to main
needs: reference files present, no skipping, working tree and the whole history.

    scripts/no_real_readings.py [CACHE_SINCA_DIR]
    scripts/no_real_readings.py --before-main       # reference files + history + binaries; no skipping
    scripts/no_real_readings.py --history           # also every line any commit ever added
    scripts/no_real_readings.py --list-binaries     # lines for allowed-binaries.txt
    scripts/no_real_readings.py --self-test
"""
import glob
import gzip
import hashlib
import math
import os
import re
import subprocess
import sys
import tempfile
from collections import Counter

BITS = {3: 18.0, 4: 20.0}  # per window length; short, round values say too little
WINDOWS = (3, 4)
STRIDES = tuple(range(1, 13))
ALLOWED = "scripts/allowed-binaries.txt"
COINCIDENCES = "scripts/readings-coincidences.txt"
# The name is built so that this file does not carry it.
NETWORK = "cea" + "za"
EXPLAINS = ("scripts/no_real_readings.py", "docs/before-main.md")
REFERENCE = [f"{station}_pm25_{year}w.csv" for station in (901, 902, 905) for year in range(2021, 2026)]
NUMBER = re.compile(r"(?<![\w.])\d+(?:[.,]\d+)?")
NUMBER_DOT = re.compile(r"(?<![\w.\-])\d+(?:\.\d+)?")  # the comma only separates; a minus is no reading (coordinates, offsets)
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


def may_skip(environ, before_main=False):
    """Only where nothing is published from, and only when no directory was named.
    Never for an entry to main."""
    if before_main:
        return False
    return environ.get("BRUMA_WITHOUT_READINGS") == "1" or environ.get("RUNNER_ENVIRONMENT") == "github-hosted"


def index(series):
    count = {k: Counter() for k in WINDOWS}
    for values in series:
        for k in WINDOWS:
            for i in range(len(values) - k + 1):
                window = tuple(values[i : i + k])
                count[k][window] += 1
                count[k][window[::-1]] += 1  # newest first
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
    text = text.replace("_", " ")  # a name or a key may glue values with underscores
    for pattern, how in ((NUMBER, "comma as decimal"), (NUMBER_DOT, "comma as separator")):
        kept = pattern.sub(lambda m: " " if dropped(m.group()) else m.group(), text)
        values = [number(m.group()) for m in pattern.finditer(kept)]
        for stride in STRIDES:
            for first in range(stride):
                picked = values[first::stride]
                for k in WINDOWS:
                    for i in range(len(picked) - k + 1):
                        window = tuple(picked[i : i + k])
                        if (
                            count[k].get(window) == 1
                            and bits(window) >= BITS[k]
                            and len(set(window)) >= 3
                            and len({b - a for a, b in zip(window, window[1:])}) > 1
                        ):
                            where = "consecutive" if stride == 1 else f"every {stride}th number"
                            found.append(f"{label}: {k} values ({where}, {how}) that occur once in a station series")
                            break
    return list(dict.fromkeys(found))


def git(*args, binary=False):
    return subprocess.run(["git", "-c", "core.quotepath=false", *args], capture_output=True, check=True).stdout


def tree():
    """Every tracked or new file of the working tree: (path, bytes)."""
    names = git("ls-files", "--cached", "--others", "--exclude-standard").decode().split("\n")
    for name in filter(None, names):
        try:
            yield name, open(name, "rb").read()
        except (FileNotFoundError, IsADirectoryError):
            continue


def decoded(data):
    """The text of a file, or None if it is not UTF-8 text (a NUL byte makes it binary)."""
    if b"\0" in data:
        return None
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return None


def texts():
    for name, data in tree():
        text = decoded(data)
        if text is not None:
            yield name, text, name
    log = git("log", "--all", "--format=%H%x00%B%x01").decode(errors="replace")
    for entry in filter(None, log.split("\x01")):
        sha, _, body = entry.strip().partition("\x00")
        yield f"commit {sha[:10]}", body, None
    for line in git("for-each-ref", "refs/tags", "--format=%(refname)%00%(contents)%01").decode(errors="replace").split("\x01"):
        ref, _, body = line.strip().partition("\x00")
        if ref:
            yield f"tag {ref}", ref + "\n" + body, None
    names = git("log", "--all", "-m", "--name-only", "--format=").decode(errors="replace").split("\n")
    for name in dict.fromkeys(filter(None, names)):
        yield f"file name (sha256 {hashlib.sha256(name.encode()).hexdigest()[:12]})", name, None


def history():
    """Lines added by any commit of any branch, per commit and file."""
    out = git("log", "--all", "-m", "-p", "--format=commit %h", "--no-color").decode(errors="replace")
    chunks, commit, name = {}, "", ""
    for line in out.splitlines():
        if line.startswith("commit "):
            commit = line[7:]
        elif line.startswith("+++ "):
            name = line[6:]
        elif line.startswith("+"):
            chunks.setdefault((commit, name), []).append(line[1:])
    for (commit, name), lines in chunks.items():
        yield f"{commit} {name}", "\n".join(lines), name


def history_blobs():
    """Every file version any commit of any branch added or changed: (label, path, bytes)."""
    out = git("log", "--all", "-m", "--no-renames", "--diff-filter=AM", "--raw", "--no-abbrev", "--format=commit %h").decode(errors="replace")
    commit, seen = "", {}
    for line in out.splitlines():
        if line.startswith("commit "):
            commit = line[7:]
        elif line.startswith(":"):
            meta, _, path = line.partition("\t")
            blob = meta.split()[3]
            if set(blob) != {"0"}:
                seen.setdefault((path, blob), commit)
    for (path, blob), commit in seen.items():
        yield f"{commit} {path}", path, git("cat-file", "blob", blob)


def read_allowed():
    """The (path, sha256) pairs of scripts/allowed-binaries.txt: `sha256  path  # what it is`."""
    allowed = set()
    try:
        lines = open(ALLOWED, encoding="utf-8").read().splitlines()
    except OSError:
        return allowed
    for line in lines:
        part = line.split("#")[0].split(None, 1)
        if len(part) == 2:
            allowed.add((part[1].strip(), part[0]))
    return allowed


def read_coincidences():
    """`sha256  path  # why`: a text (whole file, or what one commit added to it) that was looked
    at by a person and holds numbers that match a series by chance."""
    try:
        lines = open(COINCIDENCES, encoding="utf-8").read().splitlines()
    except OSError:
        return set()
    return {(p[0], p[1].strip()) for p in (l.split("#")[0].split(None, 1) for l in lines) if len(p) == 2}


def chance(path, text, coincidences):
    return (hashlib.sha256(text.encode()).hexdigest(), path.strip() if path else "") in coincidences


def binary_problems(items, allowed):
    """Files that are not UTF-8 text and are not on the list. items: (label, path, bytes)."""
    return [
        f"{label}: a binary file that is not in {ALLOWED} (sha256 {hashlib.sha256(data).hexdigest()[:12]})"
        for label, path, data in items
        if decoded(data) is None and (path, hashlib.sha256(data).hexdigest()) not in allowed
    ]


def network_problems(items):
    """The name of the network in a path or content. items: (label, path, text); a commit
    message has no path and is not looked at, since a message about the rule has to say it."""
    return [
        f"{label}: names the network whose files have no licence to be published"
        for label, path, text in items
        if path is not None and path not in EXPLAINS and NETWORK in f"{path}\n{text}".lower()
    ]


def structural(with_history):
    """The checks that need no readings, so they run where the readings are not."""
    allowed = read_allowed()
    files = [(name, name, data) for name, data in tree()]
    found = binary_problems(files, allowed)
    found += network_problems((n, n, decoded(d) or "") for n, d in tree())
    if with_history:
        blobs = list(history_blobs())
        found += binary_problems(blobs, allowed)
        found += network_problems((label, path, decoded(data) or "") for label, path, data in blobs)
    return list(dict.fromkeys(found))


def self_test():
    """Fake files with invented 'readings': the check must catch a copy of them and
    leave alone a text that is not."""
    with tempfile.TemporaryDirectory() as tmp:
        rows = [
            f"2501{d:02d};{h:02d}00;{((d * 24 + h) ** 3 * 5 + (d * 24 + h) ** 2 * 7 + (d * 24 + h) * 13) % 197 + 3};;"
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
        # the same readings behind units, labels, tables, objects, keys and timestamps
        real = values[5:9]
        shapes = {
            "units": " ".join(f"{v:g} ug/m3" for v in real),
            "hour labels": ", ".join(f"{h:02d}:00 {v:g}" for h, v in zip(range(1, 5), real)),
            "a table": "\n".join(f"| 2025-01-01 | {h:02d}:00 | {v:g} |" for h, v in zip(range(1, 5), real)),
            "objects": ", ".join(f'{{"hour": {h}, "pm25": {v:g}}}' for h, v in zip(range(1, 5), real)),
            "key=value": " ".join(f"t={h} pm25={v:g}" for h, v in zip(range(1, 5), real)),
            "commas without spaces": ",".join(f"{v:g}" for v in real),
            "a wide row": "\n".join(f"2025,1,1,{h:02d}:00,-04:00,0,0,{v:g}" for h, v in zip(range(1, 5), real)),
            "underscores": "_".join(f"{v:g}" for v in real),
            "newest first": " ".join(f"{v:g}" for v in real[::-1]),
            "timestamps": "\n".join(f"2025-01-01T{h:02d}:00:00Z {v:g}" for h, v in zip(range(1, 5), real)),
        }
        for what, text in shapes.items():
            if not look(what, text, count, table):
                mistakes.append(f"real values behind {what} were not caught")
        invented_shapes = "\n".join(f"| 2025-01-01 | {h:02d}:00 | {v} ug/m3 |" for h, v in zip(range(1, 5), (12, 14, 20, 31)))
        if look("invented table", invented_shapes, count, table):
            mistakes.append("an invented table was reported")
        # binary files: only those listed, by path and content
        blobs = {
            "x.gz": gzip.compress(copy_list.encode()),
            "x.txt": "µg/m³ ñ".encode("latin-1"),
            "x.csv": "a;b".encode("utf-16"),
            "x.png": b"\x89PNG\r\n\x1a\n\0\0",
        }
        for path, data in blobs.items():
            if not binary_problems([("t", path, data)], set()):
                mistakes.append(f"an unlisted binary file ({path}) was accepted")
            sha = hashlib.sha256(data).hexdigest()
            if binary_problems([("t", path, data)], {(path, sha)}):
                mistakes.append(f"a listed binary file ({path}) was refused")
            if not binary_problems([("t", path, data + b"1")], {(path, sha)}):
                mistakes.append(f"a changed binary file ({path}) was accepted")
            if not binary_problems([("t", "other/" + path, data)], {(path, sha)}):
                mistakes.append(f"a listed binary file under another path ({path}) was accepted")
        if binary_problems([("t", "a.md", "ñ µ".encode())], set()):
            mistakes.append("a UTF-8 text file was taken for binary")
        # the name of the network, built here so this file does not carry it
        name = NETWORK.upper()
        for what, item in {
            "in a path": ("t", f"data/{name}.md", "x"),
            "in a text": ("t", "docs/a.md", f"readings from {name}"),
            "in lower case": ("t", "docs/a.md", f"{NETWORK} stations"),
        }.items():
            if not network_problems([item]):
                mistakes.append(f"the network name {what} was not caught")
        if network_problems([("t", "scripts/no_real_readings.py", NETWORK), ("t", "docs/before-main.md", NETWORK), ("commit x", None, NETWORK)]):
            mistakes.append("the network name was reported where it is explained")
        if network_problems([("t", "docs/a.md", "the weather")]):
            mistakes.append("a text without the network name was reported")
        known = {(hashlib.sha256(shapes["units"].encode()).hexdigest(), "docs/a.md")}
        if not chance("docs/a.md", shapes["units"], known) or chance("docs/b.md", shapes["units"], known) or chance("docs/a.md", shapes["units"] + " ", known):
            mistakes.append("the list of texts that match by chance does not work by path and content")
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
        if may_skip({"BRUMA_WITHOUT_READINGS": "1", "RUNNER_ENVIRONMENT": "github-hosted"}, True):
            mistakes.append("the scan could be skipped for an entry to main")
        if hashlib.sha256(NETWORK.encode()).hexdigest()[:16] != "cfaac39be394e26a":
            mistakes.append("the network name of the rule was changed")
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
    before = "--before-main" in sys.argv
    deep = before or "--history" in sys.argv
    if "--list-binaries" in sys.argv:
        items = [(n, n, d) for n, d in tree()] + (list(history_blobs()) if deep else [])
        for line in sorted({f"{hashlib.sha256(d).hexdigest()}  {p}  # {len(d)} bytes" for _, p, d in items if decoded(d) is None}):
            print(line)
        return 0
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    cache = os.environ.get("BRUMA_CACHE")
    directory = args[0] if args else cache and os.path.join(cache, "sinca")
    found = structural(deep)
    if not directory and may_skip(os.environ, before):
        found and print("\n".join(found))
        print(
            "no_real_readings: SKIPPED the comparison with real readings, there are none here. "
            "This result does NOT replace `scripts/no_real_readings.py --before-main`, which every entry to main needs. "
            + ("FAILED the checks that need no readings." if found else "The checks that need no readings passed.")
        )
        return 1 if found else 0
    if not directory:
        found and print("\n".join(found))
        print(
            "no_real_readings: FAILED, the scan did not run. Set BRUMA_CACHE to the cache of "
            "scripts/fetch-data.sh" + ("" if before else ", or BRUMA_WITHOUT_READINGS=1 on a machine that publishes nothing") + "."
        )
        return 1
    absent = missing(directory)
    if absent:
        found and print("\n".join(found))
        print(f"no_real_readings: FAILED, missing or empty in {directory}: {', '.join(absent)}")
        return 1
    series, rows = load(directory)
    count = index(series)
    source = list(history() if deep else []) + list(texts())
    coincidences = read_coincidences()
    found += [
        f"{f} (text sha256 {hashlib.sha256(text.encode()).hexdigest()})"
        for label, text, path in source
        if not chance(path, text, coincidences)
        for f in look(label, text, count, rows)
    ]
    print("\n".join(found) if found else "no_real_readings: no copy of real readings found" + (" (before-main: history, binaries and network name checked)" if before else ""))
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
