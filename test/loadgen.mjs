// Load generator worker (ST-01, CT-03, CT-09): one process writing to the hub database as fast as it can.
// usage: node loadgen.mjs <mode> <dataDir> <configFile> <writerId> <count> [arg]
import { Store } from '../lib/store.mjs';
import { loadConfig } from '../lib/config.mjs';

const [mode, dataDir, configFile, writerId, countArg, extra] = process.argv.slice(2);
const store = new Store(dataDir, loadConfig(configFile));
const count = Number(countArg);
const out = { ids: [], lat: [], errors: [] };

if (mode === 'create') {
  for (let i = 0; i < count; i++) {
    const t0 = performance.now();
    try { out.ids.push(store.createTask({ title: `w${writerId} #${i}`, assignee: 'user', clientKey: `w${writerId}-${i}` }, 'user').id); } catch (e) { out.errors.push(e.message); }
    out.lat.push(performance.now() - t0);
  }
} else if (mode === 'done') {
  // finish the listed user tasks at a shared start time
  const ids = extra.split(',').map(Number);
  const at = Number(countArg);
  while (Date.now() < at) { /* spin until the shared moment */ }
  for (const id of ids) { try { store.userDone(id, `done by writer ${writerId}`); } catch (e) { out.errors.push(e.message); } }
} else if (mode === 'message') {
  const task = Number(extra);
  for (let i = 0; i < count; i++) { try { store.userMessage(task, `writer ${writerId} message ${i}`); } catch (e) { out.errors.push(e.message); } }
}
store.close();
process.stdout.write(JSON.stringify(out));
