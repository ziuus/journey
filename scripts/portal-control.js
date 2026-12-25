const fs = require('node:fs');
const net = require('node:net');
const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const { HOST } = require('./portal-launch.js');

function sign(token, message) {
  return createHmac('sha256', token).update(message).digest('hex');
}

function validProof(value, expected) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) &&
    timingSafeEqual(Buffer.from(value, 'hex'), Buffer.from(expected, 'hex'));
}

function readControl(file) {
  let fd;
  try {
    const before = fs.lstatSync(file);
    if (!before.isFile() || before.isSymbolicLink() || before.size > 1024) throw new Error('Unsafe portal control file.');
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > 1024 || stat.ino !== before.ino || stat.dev !== before.dev ||
      (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) throw new Error('Unsafe portal control file.');
    const data = JSON.parse(fs.readFileSync(fd, 'utf8'));
    if (data.version !== 1 || !Number.isInteger(data.port) || data.port < 1 || data.port > 65535 ||
      typeof data.token !== 'string' || !/^[a-f0-9]{64}$/.test(data.token)) throw new Error('Invalid portal control file.');
    return data;
  } catch (err) {
    if (err.code === 'ENOENT' && fd === undefined) return null;
    throw err;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function exchange(state, command) {
  return new Promise((resolve, reject) => {
    const nonce = randomBytes(16).toString('hex');
    const proof = sign(state.token, command + ':' + nonce);
    const socket = net.createConnection({ host: HOST, port: state.port });
    let buffer = '';
    let completed = false;
    function finish(err, value) {
      if (completed) return;
      completed = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err); else resolve(value);
    }
    const timer = setTimeout(() => finish(new Error('Portal control timed out.')), 8000);
    socket.on('error', () => finish(new Error('Portal control is unavailable.')));
    socket.on('connect', () => socket.write(JSON.stringify({ command, nonce, proof }) + '\n'));
    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      if (buffer.length > 1024) return finish(new Error('Invalid portal response.'));
      if (!buffer.includes('\n')) return;
      try {
        const reply = JSON.parse(buffer);
        if (reply.result !== (command === 'stop' ? 'stopped' : 'running') ||
          !validProof(reply.proof, sign(state.token, 'reply:' + nonce + ':' + reply.result))) throw new Error('Invalid portal proof.');
        finish(null, reply.result);
      } catch { finish(new Error('Portal control could not be authenticated.')); }
    });
    socket.on('end', () => finish(new Error('Portal control closed before confirmation.')));
  });
}

module.exports = { readControl, exchange, sign, validProof };
