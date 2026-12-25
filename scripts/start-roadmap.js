#!/usr/bin/env node

const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { HOST, parsePort, nextArgs, portalEnv } = require('./portal-launch.js');

try {
  const projectRoot = path.join(__dirname, '..');
  const port = parsePort(process.env.PORT ?? '6161');
  if (!fs.existsSync(path.join(projectRoot, '.next'))) {
    throw new Error('No build found. Run npm run build first.');
  }
  // The launcher must not initialize, modify or copy user data.
  const child = spawn(process.execPath, nextArgs('start', port), {
    cwd: projectRoot,
    stdio: 'inherit',
    env: portalEnv()
  });
  console.log(`Starting Journey portal on http://${HOST}:${port}...`);
  child.on('error', err => {
    console.error('Failed to start Next.js:', err.message);
    process.exitCode = 1;
  });
  child.on('close', code => { process.exitCode = code ?? 1; });
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
