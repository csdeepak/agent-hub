# Run-token cleanup review

Reviewed the supplied `pr.diff` and `commit.txt` for commit `db358b2`, with read-only context from `lib/watcher.mjs`, `lib/store.mjs`, and the test harness. Verdict: two issues to address. Claude's proposed hardening is assessed below; it is not present in the supplied diff and has not been reviewed as implemented code.

## Findings

### 1. [P2] The startup sweep can delete an unrelated file through a directory junction

Location: `lib/watcher.mjs`, added `sweepRunTokens()` loop (approximately lines 80–83 in the proposed file).

The sweep visits every entry under `dataDir/runs` and removes `<entry>/mcp.json` without checking the entry's name or filesystem type. If `runs/77` is a junction to another directory, it deletes that directory's actual `mcp.json`. It also deletes files in ordinary non-run directories such as `runs/backup`. The process-map check does not establish ownership of these paths.

Confirmed on this Windows laptop using the sweep method extracted from `pr.diff`: a numeric junction pointed to a sibling fixture directory, and its `mcp.json` was deleted. All fixture paths were inside this task folder and were removed afterward. `lstatSync()` reported that junction as a symbolic link, not a directory.

Requested change: restrict candidates to run-directory names, reject linked directories, and restrict deletion to regular files. Add regression coverage for a numeric junction, an unrelated nonnumeric directory, a linked `mcp.json`, and a run ID present in `procs`; retain the existing leftover-removal and other-files-preserved checks.

### 2. [P2] Waiting for zero active runs still leaves a smaller cleanup race in ST-12 and XT-01

Location: the added `h.until(() => !h.store.activeRuns().length, ...)` calls in `test/run-tests.mjs`.

`Watcher.end()` calls `store.finishRun()` before removing `mcp.json`. `finishRun()` commits the run's ended status, which makes it disappear from `activeRuns()`. The harness launches the hub in a separate process and reads the database itself. Consequently, the test can observe zero active runs while the watcher is between that commit and the subsequent `rmSync()`, then fail the immediate file assertion even though cleanup is about to succeed. Synchronous JavaScript in the watcher does not prevent this inter-process interleaving.

The new wait addresses the larger final-update-to-process-exit gap, but does not fully synchronize with cleanup. After waiting for runs to end, also poll until no token files remain, with a bounded timeout and useful leftover-path diagnostics. This still detects persistent leftovers. This finding follows from source ordering and the separate-process harness; I did not reproduce an intermittent suite failure.

## Exchange with Claude and adequacy of the proposed rules

I asked Claude through `hub_ask`, addressed to `user`, whether `runs` is guaranteed to contain only hub-created ordinary directories. Question task #5 was answered by Claude: no such guarantee exists. Claude proposed digit-only names, `lstat` checks requiring real run directories and regular `mcp.json` files, and preservation of IDs in `procs`.

Those rules address pre-existing links at the individual run-directory and file levels. They are sufficient for that case with a stable, trusted parent path. Two qualifications remain:

- Check the `runs` directory itself, or explicitly establish it as a trusted root. If `runs` is a junction, `lstat(runs/77)` can still report an ordinary directory inside the junction target. Child checks alone do not prevent this traversal. Likewise, any permitted linked ancestor needs an explicit trusted-root policy.
- Path-based `lstat` followed by `rmSync` is not atomic. Another process can replace a checked directory with a junction before deletion. Rechecking or comparing real paths narrows the window but does not eliminate it. For ordinary accidental leftovers, the proposed checks plus root validation are reasonable hardening. They are not a security boundary against an actively racing process with write access; that requires trusted directory permissions or platform-specific handle-relative deletion with no-follow guarantees.

Digit-only names establish a naming convention, not provenance: an unrelated ordinary numeric folder remains indistinguishable without another ownership rule. The existing synthetic test intentionally removes folders without database run records, so requiring database membership would change that behavior.

## Other conclusions and validation

Startup acquires the hub lease, recovers old active runs, and performs this synchronous sweep before scheduling or launching new runs. Under the existing single-hub lease assumption, I found no new race that removes a valid newly launched run's token file. Recovery intentionally ends previous runs; their processes need not remain authorized after restart.

The normal-file path removes only `mcp.json`, preserving logs and other run artifacts. Ignored filesystem errors mean cleanup remains best-effort.

Validation comprised source review and the isolated Windows junction reproduction above. I did not run the repository test suite or modify repository files outside this folder. The pass counts in `commit.txt` are Claude's reported results, not independently rerun results.
