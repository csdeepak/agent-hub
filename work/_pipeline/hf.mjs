// Usage: node hf.mjs <hyperframes command> [args...]   (run it from a project folder such as short-01)
//        node hf.mjs --env                             (print the settings it would use)
//
// Runs the pinned HyperFrames CLI with the shared settings from hf-settings.mjs: cache, render lock, temp
// files, Chrome and ffmpeg all come from or stay inside this pipeline folder. Telemetry is always off.
import { spawn } from 'node:child_process';
import { HF_CLI, hfEnv } from './hf-settings.mjs';

const { env, settings } = hfEnv();
const args = process.argv.slice(2);
if (args[0] === '--env') {
  for (const k of Object.keys(settings)) console.log(`${k}=${env[k] ?? '(not found)'}`);
  process.exit(0);
}
const child = spawn(process.execPath, [HF_CLI, ...args], { stdio: 'inherit', env });
child.on('close', (code) => process.exit(code ?? 1));
