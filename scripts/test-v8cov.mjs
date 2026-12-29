import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseNodeCoverage, pct } from './lib/v8cov.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v8cov-'));
fs.copyFileSync(new URL('./fixtures/v8-cov-sample.json', import.meta.url), path.join(tmp, '1.json'));
const cov = parseNodeCoverage(tmp);
let ok = true;
const get = (needle) => [...cov.entries()].find(([f]) => f.includes(needle))?.[1];
const mg = get('mg-styles-15/harness/render.mjs');
const imp = get('impeccable/cli/bin/cli.js');
const check = (label, cond, detail) => { console.log((cond ? 'OK   ' : 'FALLA') + ' ' + label + ' — ' + detail); if (!cond) ok = false; };
check('mg cuenta 3 funciones, 2 ejecutadas', mg && mg.total === 3 && mg.executed === 2, mg ? `${mg.executed}/${mg.total} (${pct(mg.executed, mg.total)}%)` : 'no encontrado');
check('mg ignora funciones con count 0', mg && !mg.names.has('nunca'), mg ? [...mg.names].join(',') : '');
check('impeccable cuenta 1/1', imp && imp.total === 1 && imp.executed === 1, imp ? `${imp.executed}/${imp.total}` : 'no encontrado');
check('ignora node: internos', cov.size === 2, 'archivos: ' + cov.size);
process.exit(ok ? 0 : 1);
