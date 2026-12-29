// Lee un directorio NODE_V8_COVERAGE y agrega por archivo: funciones ejecutadas / totales.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function parseNodeCoverage(dir) {
  const out = new Map();               // file -> { executed, total, names:Set }
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
    for (const script of data.result || []) {
      if (!script.url || !script.url.startsWith('file://')) continue;
      const file = fileURLToPath(script.url);
      const cur = out.get(file) || { executed: 0, total: 0, names: new Set() };
      for (const fn of script.functions || []) {
        const count = (fn.ranges || []).reduce((a, r) => a + r.count, 0);
        cur.total += 1;
        if (count > 0) { cur.executed += 1; if (fn.functionName) cur.names.add(fn.functionName); }
      }
      out.set(file, cur);
    }
  }
  return out;
}

export function pct(executed, total) { return total ? +(100 * executed / total).toFixed(1) : 0; }
