const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'journey-launch-test-'));
  const f = {};
  t.after(async () => {
    if (f.cleanup) await f.cleanup();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const home = path.join(root, 'home');
  const pkg = path.join(root, 'pkg');
  const userData = path.join(root, 'selected data');
  const capture = path.join(root, 'capture.json');
  fs.mkdirSync(home);
  fs.mkdirSync(path.join(pkg, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(pkg, '.next'));
  fs.writeFileSync(path.join(pkg, '.next', 'BUILD_ID'), 'synthetic-build');
  fs.mkdirSync(path.join(pkg, 'data'));
  fs.writeFileSync(path.join(pkg, 'data', 'roadmap.json'), '{"synthetic":"starter"}');
  fs.mkdirSync(path.join(pkg, 'node_modules', 'next', 'dist', 'bin'), { recursive: true });
  for (const name of ['journey-cli.js', 'start-roadmap.js', 'portal-launch.js', 'portal-control.js', 'portal-supervisor.js']) {
    fs.copyFileSync(path.join(__dirname, '..', 'scripts', name), path.join(pkg, 'scripts', name));
  }
  fs.writeFileSync(path.join(pkg, 'node_modules', 'next', 'dist', 'bin', 'next'), `
    require('node:fs').writeFileSync(process.env.SYNTHETIC_CAPTURE, JSON.stringify({
      args: process.argv.slice(2), selected: process.env.JOURNEY_DATA_PATH,
      telemetry: process.env.NEXT_TELEMETRY_DISABLED
    }));
    if (process.env.KEEP_ALIVE === '1') {
      setTimeout(() => process.exit(0), 15000);
      process.on('SIGTERM', () => setTimeout(() => process.exit(0), 100));
    }
  `);
  const env = { HOME: home, USERPROFILE: home, PATH: process.env.PATH, SYNTHETIC_CAPTURE: capture, JOURNEY_DATA_PATH: userData };
  return Object.assign(f, { root, home, pkg, userData, capture, env });
}

function launch(f, script, args = [], extra = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(f.pkg, 'scripts', script), ...args], {
      env: { ...f.env, ...extra }, cwd: f.pkg, stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    child.stdout.on('data', d => output += d);
    child.stderr.on('data', d => output += d);
    const timer = setTimeout(() => { child.kill(); reject(new Error('synthetic launcher timeout')); }, 10000);
    child.on('error', err => { clearTimeout(timer); reject(err); });
    child.on('close', code => { clearTimeout(timer); resolve({ code, output }); });
  });
}

async function capture(f) {
  for (let i = 0; i < 100; i++) {
    try { return JSON.parse(fs.readFileSync(f.capture, 'utf8')); } catch {}
    await new Promise(r => setTimeout(r, 20));
  }
  throw new Error('synthetic Next CLI was never invoked');
}

function noWrites(f) {
  assert.equal(fs.existsSync(f.userData), false);
  assert.equal(fs.existsSync(path.join(f.home, '.journey', 'data')), false);
  assert.equal(fs.readFileSync(path.join(f.pkg, 'data', 'roadmap.json'), 'utf8'), '{"synthetic":"starter"}');
}

test('legacy foreground entry uses loopback, exact port, selected data without writing', async t => {
  const f = fixture(t);
  const result = await launch(f, 'start-roadmap.js', [], { PORT: '6241' });
  assert.equal(result.code, 0);
  assert.deepEqual(await capture(f), { args: ['start', '-H', '127.0.0.1', '-p', '6241'], selected: f.userData, telemetry: '1' });
  noWrites(f);
});

test('actual dev entry uses loopback and preserves explicit directory', async t => {
  const f = fixture(t);
  assert.equal((await launch(f, 'journey-cli.js', ['dev'], { PORT: '6242' })).code, 0);
  assert.deepEqual(await capture(f), { args: ['dev', '-H', '127.0.0.1', '-p', '6242'], selected: f.userData, telemetry: '1' });
  noWrites(f);
});

test('actual detached entry uses loopback, no automatic browser, preserves directory', async t => {
  const f = fixture(t);
  const listener = net.createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = String(listener.address().port);
  await new Promise(resolve => listener.close(resolve));
  const result = await launch(f, 'journey-cli.js', ['start'], { PORT: port });
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /Check logs for readiness/);
  assert.ok(result.output.includes('127.0.0.1:' + port));
  assert.deepEqual(await capture(f), { args: ['start', '-H', '127.0.0.1', '-p', port], selected: f.userData, telemetry: '1' });
  noWrites(f);
});

test('default data selected but never initialized by launchers', async t => {
  const f = fixture(t);
  assert.equal((await launch(f, 'start-roadmap.js', [], { JOURNEY_DATA_PATH: '' })).code, 0);
  assert.deepEqual(await capture(f), { args: ['start', '-H', '127.0.0.1', '-p', '6161'], selected: path.join(f.home, '.journey', 'data'), telemetry: '1' });
  noWrites(f);
});

test('malformed port fails before invoking local Next or shell', async t => {
  const f = fixture(t);
  for (const script of ['start-roadmap.js', 'journey-cli.js']) {
    for (const port of ['0', '65536', '-1', '123abc', '123;echo UNSAFE', '']) {
      const result = await launch(f, script, [], { PORT: port });
      assert.notEqual(result.code, 0);
      assert.match(result.output, /PORT must/);
    }
  }
  assert.equal(fs.existsSync(f.capture), false);
  noWrites(f);
});

test('missing installed Next fails closed, without network or fallback', async t => {
  const f = fixture(t);
  fs.rmSync(path.join(f.pkg, 'node_modules'), { recursive: true });
  const result = await launch(f, 'start-roadmap.js');
  assert.notEqual(result.code, 0);
  assert.match(result.output, /Cannot find module/);
  assert.equal(fs.existsSync(f.capture), false);
  noWrites(f);
});

test('explicit occupied loopback port fails before launch', async t => {
  const f = fixture(t);
  const listener = net.createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => listener.close());
  const result = await launch(f, 'journey-cli.js', [], { PORT: String(listener.address().port) });
  assert.notEqual(result.code, 0);
  assert.match(result.output, /already in use/);
  assert.equal(fs.existsSync(f.capture), false);
  noWrites(f);
});

test('npm start/dev default commands include explicit loopback', () => {
  const { scripts } = require('../package.json');
  assert.equal(scripts.dev, 'next dev -H 127.0.0.1');
  assert.equal(scripts.start, 'next start -H 127.0.0.1');
});

test('legacy PID referencing an owned harmless child is never signaled or deleted', async t => {
  const f = fixture(t);
  const victim = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 15000)'], { stdio: 'ignore' });
  t.after(() => victim.kill());
  const home = path.join(f.home, '.journey');
  fs.mkdirSync(home);
  const pid = path.join(home, 'journey.pid');
  for (const value of [String(victim.pid), '-' + victim.pid, '0', '1', 'invalid']) {
    fs.writeFileSync(pid, value);
    for (const command of ['status', 'stop', 'restart', 'start']) {
      const result = await launch(f, 'journey-cli.js', [command]);
      assert.notEqual(result.code, 0);
      assert.match(result.output, /No process was signaled/);
      assert.equal(fs.readFileSync(pid, 'utf8'), value);
      assert.equal(victim.exitCode, null);
      assert.equal(victim.signalCode, null);
    }
  }
  assert.equal(fs.existsSync(f.capture), false);
});

test('owned detached supervisor authenticates status and stops actual synthetic child', async t => {
  const f = fixture(t);
  const listener = net.createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = String(listener.address().port);
  await new Promise(resolve => listener.close(resolve));
  const first = await launch(f, 'journey-cli.js', ['start'], { PORT: port, KEEP_ALIVE: '1' });
  assert.equal(first.code, 0, first.output);
  f.cleanup = async () => { await launch(f, 'journey-cli.js', ['stop']); };
  assert.deepEqual(await capture(f), { args: ['start', '-H', '127.0.0.1', '-p', port], selected: f.userData, telemetry: '1' });
  const controlPath = path.join(f.home, '.journey', 'portal-control.json');
  const state = JSON.parse(fs.readFileSync(controlPath, 'utf8'));
  if (process.platform !== 'win32') assert.equal(fs.statSync(controlPath).mode & 0o077, 0);
  assert.equal(fs.existsSync(path.join(f.home, '.journey', 'journey.pid')), false);
  // Malformed stop requests without the capability cannot stop the child.
  await new Promise((resolve, reject) => {
    const s = net.createConnection({ host: '127.0.0.1', port: state.port });
    s.on('error', reject);
    s.on('connect', () => s.write(JSON.stringify({ command: 'stop', nonce: 'a'.repeat(32), proof: 'b'.repeat(64) }) + '\n'));
    s.on('close', resolve);
    s.setTimeout(2000, () => { s.destroy(); reject(new Error('unauthenticated response timed out')); });
  });
  const status = await launch(f, 'journey-cli.js', ['status']);
  assert.equal(status.code, 0, status.output);
  assert.match(status.output, /supervisor is running/);
  const duplicate = await launch(f, 'journey-cli.js', ['start'], { PORT: port, KEEP_ALIVE: '1' });
  assert.equal(duplicate.code, 0);
  assert.match(duplicate.output, /already running/);
  const stop = await launch(f, 'journey-cli.js', ['stop']);
  assert.equal(stop.code, 0, stop.output);
  assert.match(stop.output, /Journey stopped/);
  assert.equal(fs.existsSync(controlPath), false);
  assert.match((await launch(f, 'journey-cli.js', ['status'])).output, /not running/);
  noWrites(f);
});

test('stale and malformed control files fail closed and are preserved', async t => {
  const f = fixture(t);
  const home = path.join(f.home, '.journey');
  fs.mkdirSync(home);
  const controlPath = path.join(home, 'portal-control.json');
  const listener = net.createServer(s => {
    s.on('data', bytes => {
      const command = JSON.parse(bytes.toString()).command;
      s.end(JSON.stringify({ result: command === 'stop' ? 'stopped' : 'running', proof: 'b'.repeat(64) }) + '\n');
    });
  });
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => listener.close());
  for (const contents of ['corrupt', JSON.stringify({ version: 1, port: listener.address().port, token: 'a'.repeat(64) })]) {
    fs.writeFileSync(controlPath, contents, { mode: 0o600 });
    for (const command of ['status', 'stop', 'start', 'restart']) {
      const result = await launch(f, 'journey-cli.js', [command]);
      assert.notEqual(result.code, 0, result.output);
      assert.equal(fs.readFileSync(controlPath, 'utf8'), contents);
    }
  }
  assert.equal(fs.existsSync(f.capture), false);
});


test('foreground rejects absent, empty and nonfile production markers without invoking Next', async t => {
  const f = fixture(t);
  const marker = path.join(f.pkg, '.next', 'BUILD_ID');
  fs.unlinkSync(marker);
  for (const mode of ['absent', 'empty', 'directory']) {
    if (mode === 'empty') fs.writeFileSync(marker, '');
    if (mode === 'directory') { fs.unlinkSync(marker); fs.mkdirSync(marker); }
    const result = await launch(f, 'start-roadmap.js', [], { PORT: '6260' });
    assert.notEqual(result.code, 0);
    assert.match(result.output, /No build found/);
    assert.equal(fs.existsSync(f.capture), false);
  }
  noWrites(f);
});

test('background rebuilds interrupted output before spawning Next', async t => {
  const f = fixture(t);
  const marker = path.join(f.pkg, '.next', 'BUILD_ID');
  fs.unlinkSync(marker);
  fs.writeFileSync(path.join(f.pkg, 'package.json'), JSON.stringify({ scripts: { build: 'node build-fixture.cjs' } }));
  fs.writeFileSync(path.join(f.pkg, 'build-fixture.cjs'), "require('node:fs').writeFileSync('.next/BUILD_ID', 'new-synthetic-build');");
  const result = await launch(f, 'journey-cli.js', ['start'], { PORT: '6261' });
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /Initial build required/);
  assert.match(result.output, /launch requested/);
  assert.equal(fs.readFileSync(marker, 'utf8'), 'new-synthetic-build');
  assert.equal((await capture(f)).args[0], 'start');
  noWrites(f);
});

test('background refuses nominally successful build that produced no marker', async t => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.pkg, '.next', 'BUILD_ID'));
  fs.writeFileSync(path.join(f.pkg, 'package.json'), JSON.stringify({ scripts: { build: 'node -e "process.exit(0)"' } }));
  const result = await launch(f, 'journey-cli.js', ['start'], { PORT: '6262' });
  assert.notEqual(result.code, 0);
  assert.match(result.output, /Build did not produce \.next\/BUILD_ID/);
  assert.doesNotMatch(result.output, /launch requested/);
  assert.equal(fs.existsSync(f.capture), false);
  noWrites(f);
});
