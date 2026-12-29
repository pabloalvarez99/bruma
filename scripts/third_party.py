#!/usr/bin/env python3
"""Writes THIRD_PARTY.md from the lock files and DATA.md.

    python3 scripts/third_party.py          # rewrite THIRD_PARTY.md
    python3 scripts/third_party.py --check  # fail if it is out of date

Also fails if a committed data file has no row in DATA.md.
"""

import fnmatch
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Crates compiled into the WebAssembly module that the page serves.
WASM_ROOTS = ["bruma-bindings"]
WASM_TARGET = "wasm32-unknown-unknown"
DATA_SUFFIXES = {".bin", ".gz", ".json", ".csv", ".tif", ".sha256", ".geojson", ".png"}
# Build configuration, not data.
NOT_DATA = {"package.json", "package-lock.json", "tsconfig.json",
            "gate-exceptions.json", "gate-files.json", "gate-minimums.json"}


def run(*args):
    return subprocess.run(args, cwd=ROOT, check=True, capture_output=True, encoding="utf-8").stdout


def linked(*selection):
    """(name, version) of every package cargo would build for `selection`."""
    lines = run("cargo", "tree", "--locked", "--prefix", "none", "--format", "{p}", *selection).splitlines()
    return {(w[0], w[1].lstrip("v")) for w in (line.split() for line in lines) if len(w) > 1}


def external(meta, keys):
    found = [p for p in meta["packages"] if (p["name"], p["version"]) in keys and p["source"]]
    return sorted(found, key=lambda p: (p["name"], p["version"]))


def licence_of(package):
    return package.get("license") or "see " + (package.get("license_file") or "the crate")


def crate_table(packages):
    if not packages:
        return ["None."]
    rows = ["| Crate | Version | Licence |", "|---|---|---|"]
    for p in packages:
        url = f"https://crates.io/crates/{p['name']}/{p['version']}"
        rows.append(f"| [{p['name']}]({url}) | {p['version']} | {licence_of(p)} |")
    return rows


def licence_texts(packages):
    out = []
    for p in packages:
        directory = Path(p["manifest_path"]).parent
        # By name, byte for byte: Windows would otherwise order paths ignoring case.
        files = sorted(
            (f for f in directory.iterdir()
             if f.is_file() and f.name.upper().startswith(("LICENSE", "LICENCE", "COPYING", "COPYRIGHT", "NOTICE"))),
            key=lambda f: f.name,
        )
        if not files:
            sys.exit(f"{p['name']} {p['version']} is in the WebAssembly module and ships no licence file")
        for f in files:
            text = f.read_text(encoding="utf-8").strip()
            out += [f"### {p['name']} {p['version']}: {f.name}", "", "````text", text, "````", ""]
    return out


def data_md():
    path = ROOT / "DATA.md"
    return path.read_text(encoding="utf-8") if path.exists() else ""


def section(text, title):
    """The body of the `## title` section of DATA.md."""
    match = re.search(rf"^## {re.escape(title)}\n(.*?)(?=^## |\Z)", text, re.M | re.S)
    return match.group(1).strip().splitlines() if match else []


def check_data_rows(text):
    patterns = []
    for line in section(text, "Files in this repository"):
        if line.startswith("| `"):
            patterns.append(line.split("`")[1])
    missing = [
        f for f in run("git", "ls-files", "--cached", "--others", "--exclude-standard").splitlines()
        if Path(f).suffix in DATA_SUFFIXES and Path(f).name not in NOT_DATA
        and not any(fnmatch.fnmatch(f, p) for p in patterns)
    ]
    if missing:
        sys.exit("data files without a row in DATA.md:\n  " + "\n  ".join(missing))


def npm_table():
    lock = ROOT / "web" / "package-lock.json"
    if not lock.exists():
        return []
    packages = json.loads(lock.read_text(encoding="utf-8"))["packages"]
    shipped = sorted(k for k, v in packages.items() if k and not v.get("dev"))
    rows = ["## Web page", ""]
    if shipped:
        rows.append("Packages shipped in the built page:")
    else:
        rows.append("The page has no runtime npm dependency. Vite may add small loader helpers of its own (MIT).")
    rows += ["", "Build and test tools, not shipped (platform binaries of the same release are folded together):", ""]
    tools = {}
    for key, value in packages.items():
        if not key:
            continue
        name = key.rsplit("node_modules/", 1)[1]
        if value.get("optional"):
            name = re.sub(
                r"-(aix|android|darwin|freebsd|linux|netbsd|openbsd|openharmony|sunos|wasm32|win32)\b.*$",
                " (per platform)", name)
        tools[(name, value["version"])] = value.get("license") or "not declared"
    rows += ["| Package | Version | Licence |", "|---|---|---|"]
    rows += [f"| {n} | {v} | {licence} |" for (n, v), licence in sorted(tools.items())]
    return rows + [""]


def render():
    text = data_md()
    check_data_rows(text)

    meta = json.loads(run("cargo", "metadata", "--locked", "--format-version", "1"))
    roots = [arg for name in WASM_ROOTS for arg in ("--package", name)]
    in_wasm = linked(*roots, "--target", WASM_TARGET, "--edges", "normal,no-proc-macro")
    built = linked("--workspace", "--target", "all", "--edges", "normal,build")
    tested = linked("--workspace", "--target", "all", "--edges", "normal,build,dev")
    wasm = external(meta, in_wasm)
    native = external(meta, built - in_wasm)
    tests_only = external(meta, tested - built)

    out = [
        "# Third-party software and data",
        "",
        "Generated by `scripts/third_party.py`. Do not edit by hand.",
        "",
        "## Inside the WebAssembly module",
        "",
        *crate_table(wasm),
        "",
        "The module also contains parts of the Rust standard library (`core`, `alloc`,",
        "`std`, its allocator `dlmalloc`; MIT OR Apache-2.0) and `compiler-builtins`",
        "(MIT AND Apache-2.0 WITH LLVM-exception): <https://github.com/rust-lang/rust>.",
        "",
        "## Native tools and build time only",
        "",
        *crate_table(native),
        "",
        "## Tests only",
        "",
        *crate_table(tests_only),
        "",
        *npm_table(),
    ]
    for title, heading in [
        ("Files in this repository", "Data files in this repository"),
        ("External sources (downloaded, not committed)", "External data sources"),
        ("Copernicus DEM notices", "Copernicus DEM notices"),
    ]:
        body = section(text, title)
        if body:
            out += [f"## {heading}", "", *body, ""]
    out += ["## Licence texts of the crates inside the WebAssembly module", "", *licence_texts(wasm)]
    return "\n".join(out).rstrip() + "\n"


def main():
    target = ROOT / "THIRD_PARTY.md"
    new = render()
    if "--check" in sys.argv[1:]:
        if not target.exists() or target.read_text(encoding="utf-8") != new:
            sys.exit("THIRD_PARTY.md is out of date: run python3 scripts/third_party.py")
    else:
        target.write_text(new, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
