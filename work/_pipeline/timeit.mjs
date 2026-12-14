// Usage: node timeit.mjs <label> -- <command> [args...]
// Runs the command, prints its output, and appends one JSON line to timings/stages.jsonl:
// wall seconds, exit code, and how far free system memory dropped below where it started
// (a rough stand-in for the peak memory of the whole process tree).
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { freemem, totalmem } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sep = process.argv.indexOf('--');
const label = process.argv[2];
if (!label || sep < 0 || sep + 1 >= process.argv.length) {
  console.error('usage: node timeit.mjs <label> -- <command> [args...]');
  process.exit(2);
}
const [cmd, ...args] = process.argv.slice(sep + 1);

const baseFree = freemem();
let minFree = baseFree;
const sampler = setInterval(() => { minFree = Math.min(minFree, freemem()); }, 250);
const t0 = process.hrtime.bigint();
const child = spawn(cmd, args, { stdio: 'inherit', shell: false });
child.on('error', (e) => { console.error(e.message); });
child.on('close', (code) => {
  clearInterval(sampler);
  const seconds = Number(process.hrtime.bigint() - t0) / 1e9;
  const gb = (b) => Math.round((b / 2 ** 30) * 100) / 100;
  const row = {
    stage: label,
    seconds: Math.round(seconds * 10) / 10,
    exit: code,
    freeAtStartGB: gb(baseFree),
    lowestFreeGB: gb(minFree),
    extraUsedGB: gb(baseFree - minFree),
    totalGB: gb(totalmem()),
    at: new Date().toISOString(),
  };
  mkdirSync(join(here, 'timings'), { recursive: true });
  appendFileSync(join(here, 'timings', 'stages.jsonl'), JSON.stringify(row) + '\n');
  console.log(`[timeit] ${JSON.stringify(row)}`);
  process.exit(code ?? 1);
});
