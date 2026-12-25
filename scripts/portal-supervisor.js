// Internal entrypoint. The only process we may signal is the child we spawn.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { HOST, parsePort, nextArgs, portalEnv } = require('./portal-launch.js');
const { sign, validProof } = require('./portal-control.js');

const home = path.join(os.homedir(), '.journey');
const controlFile = path.join(home, 'portal-control.json');
const token = randomBytes(32).toString('hex');
let child, server, fd, state, closing = false, stopSocket;
let forceTimer;
const sockets = new Set();

function notify(message) {
  if (process.connected) process.send(message);
}

function removeOwnControl() {
  if (fd === undefined) return;
  try {
    const current = fs.lstatSync(controlFile);
    const owned = fs.fstatSync(fd);
    if (!current.isSymbolicLink() && current.dev === owned.dev && current.ino === owned.ino) fs.unlinkSync(controlFile);
  } catch {}
  fs.closeSync(fd);
  fd = undefined;
}

function shutdown() {
  clearTimeout(forceTimer);
  removeOwnControl();
  if (server) server.close();
  for (const socket of sockets) {
    if (socket === stopSocket && socket.writable) continue;
    socket.destroy();
  }
  if (process.connected) process.disconnect();
}

function requestStop() {
  if (closing) return;
  closing = true;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGTERM');
  forceTimer = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  }, 3000);
}

function accept(socket) {
  if (sockets.size >= 16) return socket.destroy();
  sockets.add(socket);
  socket.setTimeout(2000, () => socket.destroy());
  socket.on('close', () => sockets.delete(socket));
  socket.on('error', () => {});
  let buffer = '', handled = false;
  socket.on('data', chunk => {
    if (handled) return;
    buffer += chunk.toString('utf8');
    if (buffer.length > 1024) return socket.destroy();
    if (!buffer.includes('\n')) return;
    handled = true;
    try {
      const { command, nonce, proof } = JSON.parse(buffer);
      if (!['status', 'stop'].includes(command) || typeof nonce !== 'string' || !/^[a-f0-9]{32}$/.test(nonce) ||
        !validProof(proof, sign(token, command + ':' + nonce)) || closing || !child) return socket.destroy();
      if (command === 'status') {
        socket.end(JSON.stringify({ result: 'running', proof: sign(token, 'reply:' + nonce + ':running') }) + '\n');
      } else {
        stopSocket = socket;
        socket.setTimeout(0);
        socket.stopNonce = nonce;
        requestStop();
      }
    } catch { socket.destroy(); }
  });
}

async function run() {
  if (!process.connected) throw new Error('Internal supervisor requires a launcher connection.');
  const port = parsePort(process.argv[2]);
  const args = nextArgs('start', port);
  // Reserve the single instance using exclusive creation; no stale state is auto-deleted.
  fd = fs.openSync(controlFile, 'wx', 0o600);
  server = net.createServer(accept);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, HOST, resolve);
  });
  state = { version: 1, port: server.address().port, token };
  fs.writeFileSync(fd, JSON.stringify(state) + '\n');
  fs.fsyncSync(fd);
  child = spawn(process.execPath, args, {
    cwd: path.join(__dirname, '..'), stdio: ['ignore', 'inherit', 'inherit'], env: portalEnv()
  });
  child.once('spawn', () => notify({ started: true, pid: child.pid }));
  child.once('error', () => { notify({ started: false }); shutdown(); });
  child.once('close', () => {
    if (stopSocket && stopSocket.writable) {
      const nonce = stopSocket.stopNonce;
      removeOwnControl();
      stopSocket.end(JSON.stringify({ result: 'stopped', proof: sign(token, 'reply:' + nonce + ':stopped') }) + '\n');
    }
    shutdown();
  });
  process.on('SIGTERM', requestStop);
  process.on('SIGINT', requestStop);
}

run().catch(() => { notify({ started: false }); shutdown(); process.exitCode = 1; });
