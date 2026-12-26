#!/usr/bin/env node

const { spawn, execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const { HOST, parsePort, nextArgs, hasProductionBuild, portalEnv } = require('./portal-launch.js');
const { readControl, exchange } = require('./portal-control.js');

const projectRoot = path.join(__dirname, '..');
const JOURNEY_HOME = path.join(os.homedir(), '.journey');
const LEGACY_PID_FILE = path.join(JOURNEY_HOME, 'journey.pid');
const CONTROL_FILE = path.join(JOURNEY_HOME, 'portal-control.json');
const LOG_FILE = path.join(JOURNEY_HOME, 'out.log');

const help = `Usage: journey [command]

Commands:
  start     Start the portal in background (default)
  stop      Stop the background portal
  status    Check if the portal is running
  restart   Restart the background portal
  logs      Show recent logs
  build     Build the Next.js app
  dev       Start the development server (foreground)
  help      Show this message

Environment:
  PORT      Loopback port (start: 6161, dev: 3000)
`;

async function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, HOST);
  });
}

async function control(command) {
  if (fs.existsSync(LEGACY_PID_FILE)) throw new Error('Legacy PID file exists. Verify and stop the old Journey manually before removing its PID file. No process was signaled.');
  const state = readControl(CONTROL_FILE);
  if (!state) return null;
  try {
    return await exchange(state, command);
  } catch (err) {
    throw new Error(err.message + ' No unverified process was signaled. Verify and stop any old portal manually before removing its stale control file.');
  }
}

async function run() {
  const cmd = process.argv[2] || 'start';

  if (!fs.existsSync(JOURNEY_HOME)) {
    fs.mkdirSync(JOURNEY_HOME, { recursive: true });
  }

  if (cmd === 'help') {
    console.log(help);
    process.exit(0);
  }

  if (cmd === 'status' || cmd === 'stop') {
    const result = await control(cmd);
    console.log(result === 'running' ? 'Journey supervisor is running. Check logs for portal readiness.' :
      result === 'stopped' ? 'Journey stopped.' : 'Journey is not running.');
    return;
  }

  if (cmd === 'restart') {
    parsePort(process.env.PORT ?? '6161');
    await control('stop');
  } else if (cmd === 'logs') {
    if (fs.existsSync(LOG_FILE)) {
        console.log(`Showing last 50 lines of ${LOG_FILE}:`);
        console.log(fs.readFileSync(LOG_FILE, 'utf8').split('\n').slice(-50).join('\n'));
    } else {
        console.log("No log file found.");
    }
    process.exit(0);
  } else if (cmd === 'build') {
    console.log(`Building Journey...`);
    execSync('npm run build', { cwd: projectRoot, stdio: 'inherit', env: portalEnv() });
    process.exit(0);
  } else if (cmd === 'dev') {
    console.log(`\x1b[36mJourney Dev Mode\x1b[0m`);
    const port = parsePort(process.env.PORT ?? '3000');
    const dev = spawn(process.execPath, nextArgs('dev', port), {
      cwd: projectRoot, 
      stdio: 'inherit',
      env: portalEnv()
    });
    dev.on('error', (err) => { console.error(err); process.exit(1); });
    dev.on('close', code => { process.exitCode = code ?? 1; });
    return;
  }

  // Only an authenticated controller can confirm a running instance.
  if (cmd !== 'start' && cmd !== 'restart') throw new Error('Unknown Journey command.');
  if (await control('status')) {
    console.log('Journey supervisor is already running. Use journey stop or restart.');
    return;
  }

  let port = parsePort(process.env.PORT ?? '6161');
  if (!(await isPortAvailable(port))) {
    if (process.env.PORT) {
        console.error(`\x1b[31mError: Port ${port} is already in use.\x1b[0m`);
        process.exit(1);
    }
    // Auto-find next port
    port = port + 1;
    while (port <= 65535 && !(await isPortAvailable(port))) { port++; }
    if (port > 65535) throw new Error('No available loopback port.');
  }

  nextArgs('start', port);
  console.log(`\x1b[36mJourney Portal\x1b[0m`);
  
  if (!hasProductionBuild(projectRoot)) {
    console.log(`Initial build required...`);
    try {
      execSync('npm run build', { cwd: projectRoot, stdio: 'inherit', env: portalEnv() });
    } catch (err) {
      process.exit(1);
    }
    if (!hasProductionBuild(projectRoot)) {
      throw new Error('Build did not produce .next/BUILD_ID. No portal was launched.');
    }
  }

  console.log(`Starting Journey on http://${HOST}:${port} in background...`);

  const out = fs.openSync(LOG_FILE, 'a', 0o600);
  const child = spawn(process.execPath, [path.join(__dirname, 'portal-supervisor.js'), String(port)], {
    cwd: projectRoot, detached: true, stdio: ['ignore', out, out, 'ipc'], env: portalEnv()
  });
  fs.closeSync(out);
  await new Promise((resolve, reject) => {
    let done = false;
    const finish = (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (child.connected) child.disconnect();
      child.unref();
      if (err) reject(err); else resolve();
    };
    const timer = setTimeout(() => finish(new Error('Supervisor startup not confirmed; check logs and control status.')), 8000);
    child.once('error', () => finish(new Error('Failed to launch supervisor.')));
    child.once('exit', () => finish(new Error('Supervisor exited before confirmation.')));
    child.once('message', msg => {
      if (!msg.started) return finish(new Error('Supervisor could not start; check for an existing or stale control file.'));
      console.log(`Journey launch requested (PID: ${msg.pid}). Check logs for readiness.`);
      console.log(`Open http://${HOST}:${port} after startup. Logs: ${LOG_FILE}`);
      finish();
    });
  });
}

run().catch(err => {
  console.error(err.message);
  process.exitCode = 1;
});
