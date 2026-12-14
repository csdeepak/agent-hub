// Shared settings for running HyperFrames from this pipeline folder (used by hf.mjs and render-step.mjs).
// Everything HyperFrames needs or writes lives inside this folder instead of ~/.cache, %TEMP% or WinGet links
// under AppData, so it works the same for Claude, Codex and the hub's render worker. Telemetry is always off.
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PIPELINE_DIR = dirname(fileURLToPath(import.meta.url));
export const HF_CLI = join(PIPELINE_DIR, 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');
const first = (...paths) => paths.find((p) => existsSync(p));

/** The settings, before the environment's own values are applied. */
export function hfSettings() {
  const here = PIPELINE_DIR;
  const cache = join(here, '.hf-cache');
  const tmp = join(here, '.hf-tmp');
  mkdirSync(cache, { recursive: true });
  mkdirSync(tmp, { recursive: true });
  return {
    HYPERFRAMES_NO_TELEMETRY: '1',
    DO_NOT_TRACK: '1',
    // Cache, render lock, check history and font cache all follow this one folder.
    HYPERFRAMES_CACHE_DIR: cache,
    HYPERFRAMES_EXTRACT_CACHE_DIR: join(cache, 'extract'),
    HYPERFRAMES_BROWSER_PATH: first(join(here, 'tools', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')),
    HYPERFRAMES_FFMPEG_PATH: first(join(here, 'tools', 'ffmpeg.exe'), resolve(here, '..', 'agent-hub-video', 'tools', 'ffmpeg.exe')),
    HYPERFRAMES_FFPROBE_PATH: first(join(here, 'tools', 'ffprobe.exe'), resolve(here, '..', 'agent-hub-video', 'tools', 'ffprobe.exe')),
    HYPERFRAMES_PYTHON: first(join(here, '.venv', 'Scripts', 'python.exe')),
    // Chrome's profile and other temporary files stay in the pipeline folder too.
    TEMP: tmp,
    TMP: tmp,
  };
}

/** process.env with the settings applied. Values already in the environment win, except TEMP and TMP,
 *  which Windows always sets and which must point here. */
export function hfEnv(base = process.env) {
  const settings = hfSettings();
  const env = { ...base };
  const forced = new Set(['TEMP', 'TMP']);
  for (const [k, v] of Object.entries(settings)) if (v && (forced.has(k) || !base[k])) env[k] = v;
  return { env, settings };
}
