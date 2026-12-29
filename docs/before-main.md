# Before anything enters main

SINCA readings have no open licence and no file of the Coquimbo network
(CEAZA) has one either. Neither may be published. `./ci.sh` and the GitHub
self-test cannot prove that, so every entry to main needs the steps below, in
this order, and a line in `REVISION-<role>.md` that says who ran them and on
which commit.

1. The 15 reference files (`{901,902,905}_pm25_{2021..2025}w.csv`) are in
   `$BRUMA_CACHE/sinca` (fetch them with `scripts/fetch-data.sh`).
2. `BRUMA_CACHE=<cache> python3 -I scripts/no_real_readings.py --before-main`
   prints `no copy of real readings found`. It cannot be skipped, and it reads:
   - every tracked or new text file and every line any commit of any branch
     ever added (merge commits included), every commit message, every tag
     message and every file name;
   - the numbers of a file in order and also every 2nd to 12th one, with the comma read both as decimal and as separator, newest first as well, so units,
     labels, tables, keys and timestamps between the values do not hide them;
   - every binary file version ever added, against `scripts/allowed-binaries.txt`
     (path and SHA-256);
   - the name of the Coquimbo network, in paths and contents.
3. A new binary file is added to `scripts/allowed-binaries.txt` only after
   saying what it is and where it comes from (`--list-binaries --history`
   prints the lines). Nothing derived from readings is ever listed.
4. `./ci.sh` passes (through the shared quota on the shared machine).
   A match that a person looked at and found to be chance goes to
   `scripts/readings-coincidences.txt` (hash of the exact text, path, why).
5. Then the change goes to the merge queue.

What the GitHub self-test does: the binary list and the network-name rule, which
need no readings. It does NOT compare with readings (they are not there) and
does NOT replace step 2. Its output says so.

What this does not see: readings changed beyond rounding to 1, 2, 5 or 10 or
mixed with other numbers, scaled or combined; the check is a net, not a proof.
Short-window hash fingerprints were rejected: with so few values they can be
guessed by brute force.
