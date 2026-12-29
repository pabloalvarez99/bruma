# The sealed test winter

The 2026 files are listed by SHA-256 in `data/sealed-2026.sha256`. The tools
refuse to read them without `--unseal-2026 "reason"`, which adds a line to
`docs/unsealing.log`. Commit that line.

**What this proves.** The files scored at the end are the ones sealed on
2026-12-28, and every run of these tools that read them is in the log, as long
as nobody edits the log or the code (git history shows both).

**What it does not prove.** That nobody looked. Before the split was set up,
`datos` did look at 2026 while picking an episode to reconstruct:

- valid, preliminary and missing hour counts, and the maximum, of each SINCA
  file;
- the mean of every night, and the hourly values with the weather of the night
  of 18 May 2026;
- null counts of the meteorology and CAMS files.

No setting of the model was chosen from them. The test is reported with and
without the night of 18 May 2026.
