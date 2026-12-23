#!/usr/bin/env node
/**
 * Phase 1 unified security & regression runner.
 *
 *   npm run test:phase1                 (from the repository root)
 *   node scripts/phase1/run-phase1-tests.js [--bail] [--skip=id,id] [--ml-python=PATH] [--no-start-mongo]
 *
 * Safety:
 *   - Only local MongoDB (127.0.0.1 / localhost) is accepted. If the throwaway
 *     replica set (27999, rs0) and standalone server (27998) are not running,
 *     temporary instances are started in a temp directory and removed afterwards.
 *   - Every variable named in backend/.env is blanked for child processes, so no
 *     real database URI, SMTP or OAuth credential from .env can be used. Only
 *     synthetic test secrets are set. Values are never printed.
 *   - Migration scripts are only exercised by the test suites (dry-run checks and
 *     --apply against the throwaway test databases created by those tests).
 *
 * Exit code: 0 = every step passed; 1 = a step failed; 2 = nothing failed but a
 * step was skipped with --skip (the run is incomplete).
 */
'use strict';

const fs = require('fs');
const os = require('os');
const net = require('net');
const path = require('path');
const http = require('http');
const vm = require('vm');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const BACKEND = path.join(ROOT, 'backend');
const FRONTEND = path.join(ROOT, 'frontend');
const ML = path.join(ROOT, 'ml-service');
const IS_WIN = process.platform === 'win32';

/* ----------------------------- arguments ----------------------------- */
const argv = process.argv.slice(2);
const argValue = (name) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : undefined;
};
const OPTS = {
  bail: argv.includes('--bail'),
  skip: new Set((argValue('skip') || '').split(',').filter(Boolean)),
  mlPython: argValue('ml-python') || process.env.PHASE1_ML_PYTHON,
  startMongo: !argv.includes('--no-start-mongo')
};

const RUN_ID = `${Date.now()}`;
const LOG_DIR = process.env.PHASE1_LOG_DIR || path.join(os.tmpdir(), `svp-phase1-${RUN_ID}`);
fs.mkdirSync(LOG_DIR, { recursive: true });

const RS_URI = process.env.PHASE1_MONGO_URI || 'mongodb://127.0.0.1:27999/?replicaSet=rs0';
const SA_URI = process.env.PHASE1_STANDALONE_URI || 'mongodb://127.0.0.1:27998/';
const INTEGRATION_DB = `svp_phase1_test_integration_${RUN_ID}`;
const ML_PORT = 5001;

/* ----------------------------- helpers ------------------------------- */
const children = new Set();
const tempDirs = [];

const assertLocal = (uri) => {
  const host = new URL(uri).hostname;
  if (!['127.0.0.1', 'localhost'].includes(host)) {
    throw new Error(`Refusing non-local MongoDB host "${host}" for tests`);
  }
};
const withDb = (base, db) => {
  const u = new URL(base);
  u.pathname = `/${db}`;
  return u.toString();
};

/** Names of variables in backend/.env (values are never read into output). */
const dotenvKeys = () => {
  const file = path.join(BACKEND, '.env');
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .map((l) => /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(l))
    .filter(Boolean).map((m) => m[1]);
};

const TEST_ML_TOKEN = require(path.join(BACKEND, 'test', 'phase1', 'helpers.js')).TEST_ML_TOKEN;

const testEnv = (extra = {}) => {
  const env = { ...process.env };
  // dotenv never overrides an existing variable, so blanking keeps .env inert.
  for (const k of dotenvKeys()) env[k] = '';
  for (const k of Object.keys(env)) {
    if (/^(MONGO|MIGRATION_|EMAIL_|SMTP|GOOGLE_|AWS_|REDIS_URL)/.test(k)) env[k] = '';
  }
  const integrationUri = withDb(RS_URI, INTEGRATION_DB);
  return Object.assign(env, {
    NODE_ENV: 'test',
    CI: env.CI || 'true',
    MONGO_URI: integrationUri,
    MONGO_TEST_URI: integrationUri,
    MIGRATION_MONGO_URI: '',
    PHASE1_MONGO_URI: RS_URI,
    PHASE1_STANDALONE_URI: SA_URI,
    JWT_SECRET: 'phase1-runner-jwt-secret-' + 'j'.repeat(40),
    SESSION_SECRET: 'phase1-runner-session-secret-' + 's'.repeat(40),
    FACE_ENCODING_ENCRYPTION_KEY: '3f'.repeat(32),
    ML_SERVICE_TOKEN: TEST_ML_TOKEN,
    ML_SERVICE_URL: '',
    COMMISSIONER_EMAIL_ALLOWLIST: 'allowed-commissioner@example.test',
    CLIENT_URL: 'http://localhost:3000',
    CORS_ALLOWED_ORIGINS: '',
    TRUST_PROXY: '',
    TRUST_PROXY_CLOUDFRONT_RANGES_FILE: '',
    REDIS_ENABLED: 'false',
    MONGOOSE_DEBUG: 'false',
    FACE_RECOGNITION_API_URL: 'http://127.0.0.1:59999',
    FACE_VERIFICATION_REQUIRED: 'false'
  }, extra);
};

const runLogged = (id, cmd, args, { cwd, env, timeoutMs = 20 * 60 * 1000 } = {}) => new Promise((resolve) => {
  const logFile = path.join(LOG_DIR, `${id}.log`);
  const out = fs.openSync(logFile, 'w');
  const child = spawn(cmd, args, { cwd, env, stdio: ['ignore', out, out], windowsHide: true });
  children.add(child);
  const timer = setTimeout(() => child.kill(), timeoutMs);
  const done = (code) => {
    clearTimeout(timer);
    children.delete(child);
    fs.closeSync(out);
    resolve({ code, logFile });
  };
  child.on('error', () => done(127));
  child.on('exit', (code) => done(code === null ? 1 : code));
});

const tail = (file, n = 60) => {
  try { return fs.readFileSync(file, 'utf8').split(/\r?\n/).slice(-n).join('\n'); } catch { return ''; }
};

const portOpen = (port, host = '127.0.0.1') => new Promise((resolve) => {
  const s = net.connect({ port, host });
  s.setTimeout(1000);
  s.on('connect', () => { s.destroy(); resolve(true); });
  s.on('timeout', () => { s.destroy(); resolve(false); });
  s.on('error', () => resolve(false));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const getJson = (url) => new Promise((resolve) => {
  http.get(url, { timeout: 3000 }, (res) => {
    let s = '';
    res.on('data', (d) => { s += d; });
    res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(s) }); } catch { resolve({ status: res.statusCode, body: null }); } });
  }).on('error', () => resolve(null)).on('timeout', function onTimeout() { this.destroy(); });
});

/* ----------------------------- MongoDB ------------------------------- */
const mongodb = () => require(path.join(BACKEND, 'node_modules', 'mongodb'));

const probeMongo = async (uri, { needReplSet }) => {
  const { MongoClient } = mongodb();
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 2500, directConnection: !needReplSet });
  try {
    await client.connect();
    const hello = await client.db('admin').command({ hello: 1 });
    if (needReplSet) return Boolean(hello.setName && hello.isWritablePrimary);
    return !hello.setName;
  } catch { return false; } finally { await client.close().catch(() => {}); }
};

const findMongod = () => {
  if (process.env.MONGOD_PATH) return process.env.MONGOD_PATH;
  const which = spawnSync(IS_WIN ? 'where' : 'which', ['mongod'], { encoding: 'utf8' });
  if (which.status === 0 && which.stdout.trim()) return which.stdout.trim().split(/\r?\n/)[0];
  if (IS_WIN) {
    const base = 'C:\\Program Files\\MongoDB\\Server';
    if (fs.existsSync(base)) {
      const versions = fs.readdirSync(base).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      for (const v of versions) {
        const exe = path.join(base, v, 'bin', 'mongod.exe');
        if (fs.existsSync(exe)) return exe;
      }
    }
  }
  return null;
};

const startMongod = async (bin, port, replSet) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `svp-phase1-mongo-${port}-`));
  tempDirs.push(dir);
  const args = ['--port', String(port), '--bind_ip', '127.0.0.1', '--dbpath', dir, '--logpath', path.join(dir, 'mongod.log')];
  if (replSet) args.push('--replSet', replSet);
  const child = spawn(bin, args, { stdio: 'ignore', windowsHide: true });
  children.add(child);
  child.on('exit', () => children.delete(child));
  for (let i = 0; i < 60 && !(await portOpen(port)); i++) await sleep(500);
  if (!(await portOpen(port))) throw new Error(`mongod did not start on port ${port}`);
  if (replSet) {
    const { MongoClient } = mongodb();
    const client = new MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`, { serverSelectionTimeoutMS: 5000 });
    await client.connect();
    await client.db('admin').command({ replSetInitiate: { _id: replSet, members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
    for (let i = 0; i < 60; i++) {
      const hello = await client.db('admin').command({ hello: 1 });
      if (hello.isWritablePrimary) break;
      await sleep(500);
    }
    await client.close();
  }
};

const ensureMongo = async () => {
  assertLocal(RS_URI);
  assertLocal(SA_URI);
  const needs = [
    { uri: RS_URI, needReplSet: true, label: 'replica set' },
    { uri: SA_URI, needReplSet: false, label: 'standalone' }
  ];
  const notes = [];
  for (const n of needs) {
    if (await probeMongo(n.uri, n)) { notes.push(`${n.label}: existing ${new URL(n.uri).host}`); continue; }
    if (!OPTS.startMongo) throw new Error(`${n.label} MongoDB not reachable at ${new URL(n.uri).host} (and --no-start-mongo given)`);
    const bin = findMongod();
    if (!bin) throw new Error('mongod not found: install MongoDB Server or set MONGOD_PATH');
    const port = Number(new URL(n.uri).port || 27017);
    if (await portOpen(port)) throw new Error(`port ${port} is in use by something that is not the expected ${n.label} MongoDB`);
    const replSet = n.needReplSet ? (new URL(n.uri).searchParams.get('replicaSet') || 'rs0') : null;
    await startMongod(bin, port, replSet);
    if (!(await probeMongo(n.uri, n))) throw new Error(`temporary ${n.label} MongoDB did not become ready`);
    notes.push(`${n.label}: started temporary mongod on ${port}`);
  }
  return notes.join('; ');
};

const dropIntegrationDb = async () => {
  const { MongoClient } = mongodb();
  const client = new MongoClient(RS_URI, { serverSelectionTimeoutMS: 2500 });
  try {
    await client.connect();
    if (INTEGRATION_DB.startsWith('svp_phase1_test_')) await client.db(INTEGRATION_DB).dropDatabase();
  } catch { /* best effort */ } finally { await client.close().catch(() => {}); }
};

/* ------------------------------ ML python ---------------------------- */
const resolveMlPython = () => {
  const candidates = [
    OPTS.mlPython,
    path.join(ML, '.venv', IS_WIN ? 'Scripts\\python.exe' : 'bin/python')
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
};
const ML_PY_HELP = 'create it once: python -m venv ml-service/.venv, then install ml-service/requirements.txt and pytest into it '
  + '(or pass --ml-python=PATH / PHASE1_ML_PYTHON)';

/* ------------------------------ steps -------------------------------- */
const JEST = path.join(BACKEND, 'node_modules', 'jest', 'bin', 'jest.js');

const jestStep = async (id, paths, { extraArgs = [], env = testEnv() } = {}) => {
  const json = path.join(LOG_DIR, `${id}.json`);
  // Paths first: array options such as --testPathIgnorePatterns would swallow them.
  // 30 s per test/hook absorbs cold MongoDB starts; it does not change any assertion.
  const args = [JEST, ...paths, '--runInBand', '--forceExit', '--ci', '--testTimeout=30000', '--json', `--outputFile=${json}`, ...extraArgs];
  const { code, logFile } = await runLogged(id, process.execPath, args, { cwd: BACKEND, env });
  let r = null;
  try { r = JSON.parse(fs.readFileSync(json, 'utf8')); } catch { /* reported below */ }
  if (!r) return { ok: false, logFile, note: 'no Jest result file (crash or timeout)' };
  const counts = {
    passed: r.numPassedTests,
    failed: r.numFailedTests + (r.numRuntimeErrorTestSuites || 0),
    skipped: (r.numPendingTests || 0) + (r.numTodoTests || 0)
  };
  const total = counts.passed + counts.failed + counts.skipped;
  let note = `${r.numTotalTestSuites} suite(s)`;
  if (total === 0) note += '; NO TESTS RAN';
  if (counts.skipped) note += '; skipped tests are not allowed';
  return { ok: code === 0 && r.success && counts.failed === 0 && counts.skipped === 0 && total > 0, logFile, note, ...counts };
};

const syntaxStep = async () => {
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'coverage', 'uploads', 'reports', 'logs'].includes(e.name) || e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) files.push(p);
    }
  };
  walk(BACKEND);
  files.push(__filename);
  const errors = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8').replace(/^#!.*/, '');
    try {
      new vm.Script(`(function (exports, require, module, __filename, __dirname) {${src}\n})`, { filename: f });
    } catch (e) { errors.push(`${path.relative(ROOT, f)}: ${e.message}`); }
  }
  const logFile = path.join(LOG_DIR, 'syntax.log');
  const py = resolveMlPython();
  let pyNote = '';
  if (!py) {
    errors.push(`ML Python not found for py_compile; ${ML_PY_HELP}`);
  } else {
    const pyFiles = fs.readdirSync(ML).filter((f) => f.endsWith('.py'))
      .concat(fs.readdirSync(path.join(ML, 'tests')).filter((f) => f.endsWith('.py')).map((f) => path.join('tests', f)));
    const res = spawnSync(py, ['-m', 'py_compile', ...pyFiles], { cwd: ML, encoding: 'utf8' });
    if (res.status !== 0) errors.push(`py_compile: ${(res.stderr || '').trim()}`);
    pyNote = `, ${pyFiles.length} Python files`;
  }
  fs.writeFileSync(logFile, errors.join('\n') || 'OK');
  return { ok: errors.length === 0, logFile, passed: files.length, failed: errors.length, skipped: 0, note: `${files.length} backend JS files${pyNote}` };
};

const pytestStep = async () => {
  const py = resolveMlPython();
  if (!py) return { ok: false, note: `ML Python not found; ${ML_PY_HELP}` };
  const xml = path.join(LOG_DIR, 'ml-pytest.xml');
  const env = testEnv({ PYTHONDONTWRITEBYTECODE: '1', ML_SERVICE_TOKEN: '' });
  const { code, logFile } = await runLogged('ml-pytest', py, ['-m', 'pytest', 'tests', '-q', '-p', 'no:cacheprovider', `--junitxml=${xml}`], { cwd: ML, env });
  let attrs = null;
  try {
    const m = /<testsuite\b([^>]*)>/.exec(fs.readFileSync(xml, 'utf8'));
    attrs = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((x) => [x[1], x[2]]));
  } catch { /* reported below */ }
  if (!attrs) return { ok: false, logFile, note: 'no pytest result file' };
  const tests = Number(attrs.tests);
  const failed = Number(attrs.failures) + Number(attrs.errors);
  const skipped = Number(attrs.skipped);
  const passed = tests - failed - skipped;
  return { ok: code === 0 && failed === 0 && skipped === 0 && tests > 0, logFile, passed, failed, skipped, note: skipped ? 'skipped tests are not allowed' : '' };
};

const mlLiveStep = async () => {
  const py = resolveMlPython();
  if (!py) return { ok: false, note: `ML Python not found; ${ML_PY_HELP}` };
  if (await portOpen(ML_PORT)) return { ok: false, note: `port ${ML_PORT} already in use; stop the other ML service first` };
  const logFile = path.join(LOG_DIR, 'ml-service.log');
  const out = fs.openSync(logFile, 'w');
  const svc = spawn(py, ['face_api.py'], {
    cwd: ML,
    env: testEnv({ ML_SERVICE_TOKEN: TEST_ML_TOKEN, ML_BIND_HOST: '127.0.0.1', PYTHONDONTWRITEBYTECODE: '1' }),
    stdio: ['ignore', out, out],
    windowsHide: true
  });
  children.add(svc);
  try {
    let health = null;
    for (let i = 0; i < 120 && !health; i++) {
      await sleep(1000);
      if (svc.exitCode !== null) break;
      const h = await getJson(`http://127.0.0.1:${ML_PORT}/health`);
      if (h && h.status === 200) health = h.body;
    }
    if (!health) return { ok: false, logFile, note: 'ML service did not become healthy' };
    if (health.liveness_ready !== true) return { ok: false, logFile, note: 'ML /health reports liveness_ready != true' };
    const r = await jestStep('ml-live', ['test/phase1/ml-roundtrip.test.js'], { env: testEnv({ ML_SERVICE_URL: `http://127.0.0.1:${ML_PORT}` }) });
    return { ...r, note: `liveness_ready=true; ${r.note || ''}` };
  } finally {
    svc.kill();
    children.delete(svc);
    try { fs.closeSync(out); } catch { /* already closed */ }
  }
};

const viteStep = async () => {
  const vite = path.join(FRONTEND, 'node_modules', 'vite', 'bin', 'vite.js');
  const env = { ...process.env, NODE_ENV: 'production' };
  const { code, logFile } = await runLogged('frontend-build', process.execPath, [vite, 'build'], { cwd: FRONTEND, env });
  return { ok: code === 0, logFile, passed: code === 0 ? 1 : 0, failed: code === 0 ? 0 : 1, skipped: 0 };
};

const lintStep = async () => {
  const eslint = path.join(FRONTEND, 'node_modules', 'eslint', 'bin', 'eslint.js');
  const json = path.join(LOG_DIR, 'frontend-lint.json');
  const { logFile } = await runLogged('frontend-lint', process.execPath, [eslint, '.', '--ext', 'js,jsx', '-f', 'json', '-o', json], { cwd: FRONTEND, env: process.env });
  let results;
  try { results = JSON.parse(fs.readFileSync(json, 'utf8')); } catch { return { ok: false, logFile, note: 'ESLint did not produce results' }; }
  const baseline = JSON.parse(fs.readFileSync(path.join(__dirname, 'eslint-baseline.json'), 'utf8')).files;
  const regressions = [];
  let errors = 0;
  let warnings = 0;
  for (const f of results) {
    errors += f.errorCount;
    warnings += f.warningCount;
    const rel = path.relative(FRONTEND, f.filePath).split(path.sep).join('/');
    const b = baseline[rel] || { errors: 0, warnings: 0 };
    if (f.errorCount > b.errors || f.warningCount > b.warnings) {
      regressions.push(`${rel}: ${f.errorCount} error(s)/${f.warningCount} warning(s) > baseline ${b.errors}/${b.warnings}`);
    }
  }
  fs.appendFileSync(logFile, `\n${regressions.join('\n') || 'No regressions against baseline.'}\n`);
  return {
    ok: regressions.length === 0,
    logFile,
    passed: results.length - regressions.length,
    failed: regressions.length,
    skipped: 0,
    note: `${errors} pre-existing error(s), ${warnings} warning(s) within baseline${regressions.length ? '; NEW problems found' : ''}`
  };
};

const preflight = async () => {
  const missing = [];
  if (!fs.existsSync(JEST)) missing.push('backend dependencies (cd backend && npm ci)');
  if (!fs.existsSync(path.join(FRONTEND, 'node_modules', 'vite'))) missing.push('frontend dependencies (cd frontend && npm ci)');
  if (missing.length) return { ok: false, note: `missing ${missing.join(', ')}` };
  const notes = [`node ${process.version}`];
  notes.push(await ensureMongo());
  const py = resolveMlPython();
  if (!py) {
    notes.push(`ML Python NOT FOUND (${ML_PY_HELP})`);
  } else {
    const r = spawnSync(py, ['-c', 'import sys, google.protobuf as p, mediapipe, flask, pytest; print(sys.version.split()[0], p.__version__)'], { encoding: 'utf8' });
    notes.push(r.status === 0 ? `ML python ${r.stdout.trim().replace(' ', ', protobuf ')}` : 'ML python is missing required packages');
  }
  return { ok: true, note: notes.join('; ') };
};

const STEPS = [
  { id: 'preflight', name: 'Preflight (deps, MongoDB, ML Python)', fn: preflight, required: true },
  { id: 'syntax', name: 'Syntax: backend JS + ML Python', fn: syntaxStep },
  { id: 'unit', name: 'Backend unit tests', fn: () => jestStep('unit', ['test/unit']) },
  { id: 'integration', name: 'Backend integration tests', fn: () => jestStep('integration', ['test/integration']) },
  { id: 'security', name: 'Security + security-hardening tests', fn: () => jestStep('security', ['test/security\\.test\\.js$', 'test/security-hardening\\.test\\.js$']) },
  {
    id: 'phase1',
    name: 'Phase 1 regression suite',
    fn: () => jestStep('phase1', ['test/phase1'], { extraArgs: ['--testPathIgnorePatterns=(proxy-ip|ml-roundtrip)\\.test\\.js$'] })
  },
  { id: 'proxy', name: 'Proxy / CloudFront client-IP tests', fn: () => jestStep('proxy', ['test/phase1/proxy-ip\\.test\\.js$']) },
  { id: 'ml-pytest', name: 'ML service pytest', fn: pytestStep },
  { id: 'ml-live', name: 'Backend <-> live ML service round trip', fn: mlLiveStep },
  { id: 'frontend-build', name: 'Frontend production build', fn: viteStep },
  { id: 'frontend-lint', name: 'Frontend ESLint (no new problems vs baseline)', fn: lintStep }
];

/* ------------------------------ main --------------------------------- */
const cleanup = async () => {
  for (const c of children) { try { c.kill(); } catch { /* gone */ } }
  await sleep(children.size ? 1500 : 0);
  for (const d of tempDirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* locked; leave */ } }
};
process.on('SIGINT', () => { cleanup().finally(() => process.exit(130)); });

const fmtMs = (ms) => (ms >= 60000 ? `${Math.floor(ms / 60000)}m${String(Math.round((ms % 60000) / 1000)).padStart(2, '0')}s` : `${(ms / 1000).toFixed(1)}s`);

(async () => {
  const started = Date.now();
  const results = [];
  let stop = false;
  console.log(`Phase 1 automated tests — logs: ${LOG_DIR}\n`);
  for (const step of STEPS) {
    if (stop) { results.push({ ...step, status: 'NOT RUN' }); continue; }
    if (OPTS.skip.has(step.id) && !step.required) {
      results.push({ ...step, status: 'SKIPPED', note: 'skipped by --skip (run is incomplete)' });
      console.log(`SKIP  ${step.name}`);
      continue;
    }
    process.stdout.write(`....  ${step.name}\r`);
    const t0 = Date.now();
    let r;
    try { r = await step.fn(); } catch (e) { r = { ok: false, note: e.message }; }
    const status = r.ok ? 'PASS' : 'FAIL';
    results.push({ ...step, ...r, status, ms: Date.now() - t0 });
    console.log(`${status.padEnd(5)} ${step.name} (${fmtMs(Date.now() - t0)})${r.note ? ` — ${r.note}` : ''}`);
    if (!r.ok) {
      if (r.logFile) console.log(`----- last lines of ${r.logFile} -----\n${tail(r.logFile)}\n-----`);
      if (step.required || OPTS.bail) stop = true;
    }
  }
  if (results.some((r) => r.id === 'integration' && r.status !== 'NOT RUN')) await dropIntegrationDb();
  await cleanup();

  const total = { passed: 0, failed: 0, skipped: 0 };
  console.log('\n================ Phase 1 summary ================');
  console.log('STATUS   PASSED FAILED SKIPPED  TIME     STEP');
  for (const r of results) {
    for (const k of Object.keys(total)) total[k] += r[k] || 0;
    const n = (v) => String(v === undefined ? '-' : v).padStart(6);
    console.log(`${r.status.padEnd(8)} ${n(r.passed)} ${n(r.failed)} ${n(r.skipped)}  ${(r.ms ? fmtMs(r.ms) : '-').padEnd(8)} ${r.name}`);
  }
  const failed = results.filter((r) => r.status === 'FAIL' || r.status === 'NOT RUN');
  const skipped = results.filter((r) => r.status === 'SKIPPED');
  console.log('-------------------------------------------------');
  console.log(`Tests/checks: ${total.passed} passed, ${total.failed} failed, ${total.skipped} skipped. Time: ${fmtMs(Date.now() - started)}`);
  console.log('Manual verification still required: real-camera liveness (docs/security/liveness-real-camera-validation.md), '
    + 'nginx real-IP config on the target host, production secrets/CORS, migrations (dry run, then --apply only with approval).');
  if (failed.length) {
    console.log(`RESULT: FAIL (${failed.map((r) => r.id).join(', ')})`);
    process.exit(1);
  }
  if (skipped.length) {
    console.log(`RESULT: INCOMPLETE (skipped: ${skipped.map((r) => r.id).join(', ')})`);
    process.exit(2);
  }
  console.log('RESULT: PASS');
  process.exit(0);
})().catch(async (e) => {
  console.error(`Runner error: ${e.message}`);
  await cleanup();
  process.exit(1);
});
