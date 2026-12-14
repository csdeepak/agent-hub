# Codex sandbox report — Task #10

Run date: 9 December 2026 (Asia/Calcutta; timing records use UTC).

Doctor through `hf.mjs` passed all required checks inside the sandbox. Check through the same launcher failed: Chrome's GPU probe exited, and the browser session never ran before a 30-second timeout. Per the explicit instruction, “If Chrome still fails to start, record the exact error and stop there,” I stopped browser/render work after check. Render was not attempted, and no six-second MP4 was created.

## Results and timings

Times are the `seconds` values in `timings/stages.jsonl`, not shell-tool elapsed times.

| Step | Result inside sandbox | Seconds | Exit | Timing timestamp (UTC) |
| --- | --- | ---: | ---: | --- |
| `codex2-doctor` through `hf.mjs` | Worked; all required checks passed | 3.1 | 0 | 2026-12-08T23:11:15.019Z |
| `codex2-check` through `hf.mjs` | Failed; browser session never ran | 36.0 | 1 | 2026-12-08T23:11:56.278Z |
| `codex2-render` through `hf.mjs` | Not attempted: stopped at browser failure as instructed | N/A | N/A | No timing row |
| ffprobe | Not run: no output file was made | N/A | N/A | No timing row |

Render has no observed success/failure result or elapsed time; it would be misleading to report the check's failure as a timed render attempt.

## Execution conditions and commands

Working directory for both timed commands:
`C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01`.

Executed:
```powershell
node ..\timeit.mjs codex2-doctor -- node ..\hf.mjs doctor
node ..\timeit.mjs codex2-check -- node ..\hf.mjs check --safe-zone=shorts --no-cache
```

The requested render command was not executed because of the stop condition:
```powershell
node ..\timeit.mjs codex2-render -- node ..\hf.mjs render --start 0 --end 6 --output renders\codex-sandbox-test-2.mp4
```

`node .\hf.mjs --env` was inspected from the pipeline root. It reported:
```text
HYPERFRAMES_NO_TELEMETRY=1
DO_NOT_TRACK=1
HYPERFRAMES_CACHE_DIR=C:\Users\csdee\PESU\agent-hub\work\_pipeline\.hf-cache
HYPERFRAMES_EXTRACT_CACHE_DIR=C:\Users\csdee\PESU\agent-hub\work\_pipeline\.hf-cache\extract
HYPERFRAMES_BROWSER_PATH=C:\Users\csdee\PESU\agent-hub\work\_pipeline\tools\chrome-headless-shell-win64\chrome-headless-shell.exe
HYPERFRAMES_FFMPEG_PATH=C:\Users\csdee\PESU\agent-hub\work\agent-hub-video\tools\ffmpeg.exe
HYPERFRAMES_FFPROBE_PATH=C:\Users\csdee\PESU\agent-hub\work\agent-hub-video\tools\ffprobe.exe
HYPERFRAMES_PYTHON=C:\Users\csdee\PESU\agent-hub\work\_pipeline\.venv\Scripts\python.exe
TEMP=C:\Users\csdee\PESU\agent-hub\work\_pipeline\.hf-tmp
TMP=C:\Users\csdee\PESU\agent-hub\work\_pipeline\.hf-tmp
```

No inherited `HYPERFRAMES_CHROME*`, `HYPERFRAMES_BROWSER*`, or `HYPERFRAMES_*FLAGS` variables were found in the parent shell. The browser path above was supplied by the launcher. No installation/download command, escalation, sandbox/approval change, bypass flag, extra Chrome flag, Chrome-sandbox disablement, publishing or upload was performed. The CLI's own automatic GPU fallback appeared in its output; I did not request or configure it. The bundled HyperFrames skills were read as required by the project's AGENTS.md; the user's explicit launcher, telemetry and local-only constraints took precedence over their general workflow.

## Doctor

Worked. Required checks passed, including the explicit FFmpeg/FFprobe paths and local Chrome discovery. Kokoro dependencies were also detected. Three optional checks were unmet: whisper-cpp, MusicGen, and running Docker. No fix is needed for the required doctor checks. Doctor's Chrome discovery is not evidence of successful browser startup.

Exact output:
```text

hyperframes doctor

  ✓ Version          0.10.25 (latest)
  ✓ CLI binary       project-local install (node_modules) · C:\Users\csdee\PESU\agent-hub\work\_pipeline\node_modules\hyperframes\bin\hyperframes.mjs
  ✓ Node.js          v26.7.0 (win32 x64)
  ✓ CPU              12 cores · AMD Ryzen 5 8640HS w/ Radeon 760M Graphics @ 3493MHz
  ✓ Memory           15.3 GB total · 3.5 GB available
  ✓ Disk             168.8 GB free
  ✓ Frames cache     C:\Users\csdee\PESU\agent-hub\work\_pipeline\.hf-cache\extract · 168.8 GB free at C:\Users\csdee\PESU\agent-hub\work\_pipeline\.hf-cache · HYPERFRAMES_EXTRACT_CACHE_DIR
  ✓ Archive extractor Built into Windows
  ✓ Settings lock    Not locked
  ✓ Environment      non-TTY
  ! whisper-cpp      Not found (optional — needed for transcription)
                     winget install -e --id Git.Git && winget install -e --id Kitware.CMake && winget install -e --id Microsoft.VisualStudio.2022.BuildTools --override "--passive --add Microsoft.VisualStudio.Workload.VCTools", then re-run in a new terminal (or set HYPERFRAMES_WHISPER_PATH to the whisper-cli.exe in whisper-bin-x64.zip from https://github.com/ggml-org/whisper.cpp/releases)
  ✓ TTS (Kokoro)     Kokoro deps installed
  ! BGM (MusicGen)   Not installed (optional — local music fallback)
                     pip install transformers torch soundfile numpy
  ✓ onnxruntime-node Not installed (installs on first use)
  ✓ @google/genai    Not installed (installs on first use)
  ✓ FFmpeg           ffmpeg 9.0.1-full_build-www.gyan.dev at C:\Users\csdee\PESU\agent-hub\work\agent-hub-video\tools\ffmpeg.exe; loudness numbers are only comparable on 8.0.1
  ✓ FFprobe          ffprobe 9.0.1-full_build-www.gyan.dev at C:\Users\csdee\PESU\agent-hub\work\agent-hub-video\tools\ffprobe.exe
  ✓ Chrome           env: C:\Users\csdee\PESU\agent-hub\work\_pipeline\tools\chrome-headless-shell-win64\chrome-headless-shell.exe
  ✓ Docker           Docker version 28.5.2, build ecc6942
  ! Docker running   Not running
                     Start Docker Desktop or run: sudo systemctl start docker

  ◇  Required checks passed — 3 optional checks not met, see hints above

[timeit] {"stage":"codex2-doctor","seconds":3.1,"exit":0,"freeAtStartGB":3.56,"lowestFreeGB":3.23,"extraUsedGB":0.34,"totalGB":15.3,"at":"2026-12-08T23:11:15.019Z"}
```

## Check

Failed. The exact browser-related diagnostic and final runtime error were:
```text
[hyperframes] browserGpuMode probe → software (probe failed (Chrome exited while opening a render page (exit code 2147483651, signal none)))
  ⚠ Browser session never ran — layout, motion, and contrast below are empty placeholders, not a clean pass.
  ✗ check_runtime_failure: Timed out after waiting 30000ms
```

Lint completed with 0 errors and 8 existing structural warnings. Audio completed with 0 errors and 0 warnings, resolving the previous run's ffprobe-discovery failures. Layout, motion, and contrast did not run and must not be counted as passes.

The check report was successfully saved and read at:
`short-01\.hyperframes\artifacts\checks\ea4a2093-4a00-48ec-ae8d-649223920be9.json`.
It records `ok: false`, `browserSkipped: true`, and runtime finding `check_runtime_failure` with message `Timed out after waiting 30000ms`. Unlike the first report, there was no denied history-cache write. The render-lock fix remains untested because rendering was not attempted.

Likely next fix: investigate the local Chrome child-process startup/access/dependency failure under the Codex runner, preserving Chrome's sandbox. Moving the executable and temporary profile into the workspace did not establish a runnable browser session. Comparing the failing Codex process diagnostics with the reported successful Claude launcher run should help identify the difference; this run does not identify a specific missing dependency or denied resource. A supported runner/browser compatibility fix is needed before repeating the same check and render. No further browser diagnostic launch or workaround was attempted.

Full exact check output:
```text
◆  Checking short-01
[hyperframes] check: the report is saved to C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\.hyperframes\artifacts\checks\ea4a2093-4a00-48ec-ae8d-649223920be9.json when the check ends, unless a warning says it could not be saved
[hyperframes] check: starting Chrome
[hyperframes] browserGpuMode probe → software (probe failed (Chrome exited while opening a render page (exit code 2147483651, signal none)))
[hyperframes] check: loading the page
Chrome is still starting...
[hyperframes] check: still loading the page (27 s in this step)

Lint
  ⚠ timeline_track_too_dense: This HTML file has 8 timed elements. Smaller sub-compositions keep timelines easier to read, iterate on, and diff.
    C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\index.html [data-composition-id] t=0s
    Fix: Move coherent scene groups into separate .html files under compositions/ and mount them from the parent with data-composition-src so the timeline stays easier to inspect, revise, and validate.
  ⚠ nested_structure_needs_subcomposition: <div id="s1"> is a timeline element that contains nested <div>. The timeline shows one row per top-level element, and the root composition is built only from sub-compositions.
    C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\index.html #s1 t=0s
    Fix: Move <div id="s1"> and its contents into a sub-composition file and mount it with data-composition-src.
  ⚠ nested_structure_needs_subcomposition: <div id="s2"> is a timeline element that contains nested <div>. The timeline shows one row per top-level element, and the root composition is built only from sub-compositions.
    C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\index.html #s2 t=0s
    Fix: Move <div id="s2"> and its contents into a sub-composition file and mount it with data-composition-src.
  ⚠ nested_structure_needs_subcomposition: <div id="s3"> is a timeline element that contains nested <div>. The timeline shows one row per top-level element, and the root composition is built only from sub-compositions.
    C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\index.html #s3 t=0s
    Fix: Move <div id="s3"> and its contents into a sub-composition file and mount it with data-composition-src.
  ⚠ nested_structure_needs_subcomposition: <div id="s4"> is a timeline element that contains nested <div id="s4h">. The timeline shows one row per top-level element, and the root composition is built only from sub-compositions.
    C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\index.html #s4 t=0s
    Fix: Move <div id="s4"> and its contents into a sub-composition file and mount it with data-composition-src.
  ⚠ nested_structure_needs_subcomposition: <div id="s5"> is a timeline element that contains nested <div>. The timeline shows one row per top-level element, and the root composition is built only from sub-compositions.
    C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\index.html #s5 t=0s
    Fix: Move <div id="s5"> and its contents into a sub-composition file and mount it with data-composition-src.
  ⚠ nested_structure_needs_subcomposition: <div id="s6"> is a timeline element that contains nested <div id="s6t">. The timeline shows one row per top-level element, and the root composition is built only from sub-compositions.
    C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\index.html #s6 t=0s
    Fix: Move <div id="s6"> and its contents into a sub-composition file and mount it with data-composition-src.
  ⚠ nested_structure_needs_subcomposition: <div id="s7"> is a timeline element that contains nested <div>. The timeline shows one row per top-level element, and the root composition is built only from sub-compositions.
    C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\index.html #s7 t=0s
    Fix: Move <div id="s7"> and its contents into a sub-composition file and mount it with data-composition-src.
  0 error(s), 8 warning(s), 0 info(s)

  ⚠ Browser session never ran — layout, motion, and contrast below are empty placeholders, not a clean pass.

Runtime
  ✗ check_runtime_failure: Timed out after waiting 30000ms
    index.html [data-composition-id] t=0s
  1 error(s), 0 warning(s), 0 info(s)

Layout
  ◇ 0 issues across 0 sample(s)

Motion
  ◇ 0 errors, 0 warnings

Contrast
  ◇ 0/0 text checks pass WCAG AA

Craft
  ◇ skipped

Audio
  ◇ 0 errors, 0 warnings

Snapshots
  ◇ disabled

◇  Check failed
Report: C:\Users\csdee\PESU\agent-hub\work\_pipeline\short-01\.hyperframes\artifacts\checks\ea4a2093-4a00-48ec-ae8d-649223920be9.json
Revision: none (unversioned)
[timeit] {"stage":"codex2-check","seconds":36,"exit":1,"freeAtStartGB":3.51,"lowestFreeGB":3.18,"extraUsedGB":0.33,"totalGB":15.3,"at":"2026-12-08T23:11:56.278Z"}
```

## Render

Not attempted, honoring the user's browser-failure stop rule. There is no `codex2-render` timing row, render exit code, or independent render error. The six-second render remains unverified inside Codex's sandbox. First resolve browser startup, then repeat the prescribed command in a follow-up.

## ffprobe and output verification

`Test-Path .\short-01\renders\codex-sandbox-test-2.mp4` returned `False` both before and after the test. No file was made, so ffprobe was not run. Streams, size, and duration are unavailable, not zero. After a successful render, probe the new file with the requested `C:\Users\csdee\PESU\agent-hub\work\agent-hub-video\tools\ffprobe.exe -v error -show_streams -show_format -of json`.

## Preservation

Before/after SHA-256 hashes matched for all 12 protected files: `hf.mjs`, `short-01/index.html`, all six files under `short-01/assets`, and all four pre-existing files under `short-01/renders`, including `claude-launcher-test.mp4`. The initial hashes are in `timings/codex2-preservation-before.json`. No composition, asset, launcher, or existing render was edited.

Deliverable: `codex-sandbox-report-2.md`. The two executed stages appended timing rows to `timings/stages.jsonl`; check also generated its JSON report.

