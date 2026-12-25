const path = require('node:path');
const os = require('node:os');

const HOST = '127.0.0.1';

function parsePort(value) {
  if (typeof value !== 'string' || !/^[0-9]{1,5}$/.test(value)) {
    throw new Error('PORT must be an integer from 1 to 65535.');
  }
  const port = Number(value);
  if (port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
  return port;
}

function nextArgs(mode, port) {
  // Resolve the project's installed dependency. Never download a missing CLI via npx.
  return [require.resolve('next/dist/bin/next'), mode, '-H', HOST, '-p', String(port)];
}

function portalEnv() {
  return {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: '1',
    JOURNEY_DATA_PATH: process.env.JOURNEY_DATA_PATH || path.join(os.homedir(), '.journey', 'data')
  };
}

module.exports = { HOST, parsePort, nextArgs, portalEnv };
