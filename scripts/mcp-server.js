#!/usr/bin/env node

const fs = require('fs');
const fsp = require('fs').promises;
const path = require('path');
const readline = require('readline');

const os = require('os');
const { randomUUID } = require('crypto');

// Never use the bundled starter as writable storage.
const PACKAGE_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(process.env.JOURNEY_DATA_PATH || path.join(os.homedir(), '.journey', 'data'));
const TEMPLATE_PATH = path.join(PACKAGE_ROOT, 'data', 'roadmap.json');
const ROADMAP_PATH = path.join(DATA_DIR, 'roadmap.json');
const PROGRESS_HISTORY_PATH = path.join(DATA_DIR, 'progress_history.json');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

function inside(parent, target) {
  const relative = path.relative(parent, target);
  return relative === '' || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep));
}

// Resolve existing parents before creating absent directories, including
// symlink aliases into the installed package.
async function prospectiveRealPath(target) {
  const missing = [];
  let current = target;
  for (;;) {
    try {
      return path.join(await fsp.realpath(current), ...missing.reverse());
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      const parent = path.dirname(current);
      if (parent === current) throw err;
      missing.push(path.basename(current));
      current = parent;
    }
  }
}

async function ensureUserDataDir() {
  const packageReal = await fsp.realpath(PACKAGE_ROOT);
  if (inside(PACKAGE_ROOT, DATA_DIR) || inside(packageReal, await prospectiveRealPath(DATA_DIR))) {
    throw new Error('JOURNEY_DATA_PATH must be outside the installed package');
  }
  await fsp.mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  if (inside(packageReal, await fsp.realpath(DATA_DIR))) throw new Error('Unsafe user data directory');
}

async function readRegularJson(file) {
  const stat = await fsp.lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Expected regular user file: ${path.basename(file)}`);
  return JSON.parse(await fsp.readFile(file, 'utf8'));
}

function assertRoadmap(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.layers) || !Array.isArray(data.milestones)) {
    throw new Error('Invalid roadmap JSON: expected layers and milestones arrays');
  }
  return data;
}

async function stageJson(file, data) {
  const tmp = path.join(DATA_DIR, `.${path.basename(file)}.${randomUUID()}.tmp`);
  let handle;
  let created = false;
  try {
    handle = await fsp.open(tmp, 'wx', 0o600);
    created = true;
    await handle.writeFile(JSON.stringify(data, null, 2) + '\n', 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
    return tmp;
  } catch (err) {
    if (handle) await handle.close().catch(() => {});
    if (created) await fsp.unlink(tmp).catch(() => {});
    throw err;
  }
}

async function initializeRoadmap() {
  await ensureUserDataDir();
  try {
    return assertRoadmap(await readRegularJson(ROADMAP_PATH));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const template = assertRoadmap(await readRegularJson(TEMPLATE_PATH));
  const tmp = await stageJson(ROADMAP_PATH, template);
  try {
    // Atomic, exclusive initial publication: another initializer wins if the
    // target exists. Never truncate an existing user file on first startup.
    try {
      await fsp.link(tmp, ROADMAP_PATH);
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
  } finally {
    await fsp.unlink(tmp);
  }
  return assertRoadmap(await readRegularJson(ROADMAP_PATH));
}

async function writeJsonAtomic(file, data) {
  const tmp = await stageJson(file, data);
  try {
    // Refuse symlinks/directories. Atomic same-directory replacement only.
    try {
      const stat = await fsp.lstat(file);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Expected regular user file: ${path.basename(file)}`);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    await fsp.rename(tmp, file);
  } finally {
    await fsp.unlink(tmp).catch(err => { if (err.code !== 'ENOENT') throw err; });
  }
}

async function readRoadmap() {
  return initializeRoadmap();
}

async function readProgressHistory() {
  try {
    const history = await readRegularJson(PROGRESS_HISTORY_PATH);
    if (!Array.isArray(history)) throw new Error('Invalid progress history JSON: expected array');
    return history;
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

async function persistChange(data, action, details) {
  // Validate history first: corrupted history must not be silently reset or
  // cause an apparently successful roadmap mutation.
  const history = await readProgressHistory();
  history.push({ timestamp: new Date().toISOString(), action, details });
  // Each replacement is atomic, not a cross-file transaction.
  await writeJsonAtomic(ROADMAP_PATH, data);
  try {
    await writeJsonAtomic(PROGRESS_HISTORY_PATH, history);
  } catch (err) {
    throw new Error(`Roadmap change persisted, but progress history write failed: ${err.message}`);
  }
}

// Imported roadmaps can have sparse or duplicate IDs. Never silently choose
// one of several matching records when a user requests a mutation.
function findUniqueById(records, id, kind) {
  const matches = records.filter(record => record.id === id);
  if (matches.length > 1) throw new Error(`Ambiguous ${kind} ID: ${id}`);
  return matches[0];
}

function newGoalId(layer, title) {
  const base = `item_${layer.id}_${layer.items.length + 1}_${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;
  const usedIds = new Set(layer.items.map(item => item.id));
  let id = base;
  let suffix = 2;
  while (usedIds.has(id)) id = `${base}_${suffix++}`;
  return id;
}

const tools = {
  get_roadmap: async () => {
    return await readRoadmap();
  },
  update_item_status: async ({ type, itemId, status, layerId }) => {
    if (!['milestone', 'layer'].includes(type) || typeof itemId !== 'string' || !['pending', 'done'].includes(status)) {
      throw new Error('Invalid item type, ID or status');
    }
    const data = await readRoadmap();
    let found = false;
    let itemTitle = '';

    if (type === 'milestone') {
      const milestone = findUniqueById(data.milestones, itemId, 'milestone');
      if (milestone) {
        milestone.status = status;
        itemTitle = milestone.title;
        found = true;
      }
    } else if (type === 'layer' && layerId) {
      const layer = findUniqueById(data.layers, layerId, 'layer');
      if (layer) {
        const item = findUniqueById(layer.items, itemId, 'item');
        if (item) {
          item.status = status;
          itemTitle = item.title;
          found = true;
        }
      }
    }

    if (!found) {
      return { error: `Item ${itemId} not found` };
    }

    await persistChange(data, 'update_status', { type, itemId, title: itemTitle, status, layerId });
    return { success: true, message: `Updated ${itemId} to ${status}` };
  },
  add_goal: async ({ layerId, title, goal }) => {
    if (typeof layerId !== 'string' || typeof title !== 'string' || !title.trim() ||
        (goal !== undefined && typeof goal !== 'string')) throw new Error('Invalid goal arguments');
    const data = await readRoadmap();
    const layer = findUniqueById(data.layers, layerId, 'layer');

    if (!layer) {
      return { error: `Layer ${layerId} not found` };
    }

    const newItem = {
      id: newGoalId(layer, title),
      title: title.trim(),
      status: 'pending',
      goal: goal || undefined,
    };

    layer.items.push(newItem);
    await persistChange(data, 'add_goal', { layerId, itemId: newItem.id, title: newItem.title, status: newItem.status, goal: newItem.goal });

    return { success: true, item: newItem };
  }
};

async function handleLine(line) {
  let request;
  try {
    request = JSON.parse(line);

    // Basic MCP/JSON-RPC handling
    if (request.method === 'initialize') {
      console.log(JSON.stringify({
        jsonrpc: '2.0',
        id: request.id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'journey-mcp', version: '0.1.0' }
        }
      }));
    } else if (request.method === 'tools/list') {
      console.log(JSON.stringify({
        jsonrpc: '2.0',
        id: request.id,
        result: {
          tools: [
            {
              name: 'get_roadmap',
              description: 'Get the current Journey roadmap data',
              inputSchema: { type: 'object', properties: {} }
            },
            {
              name: 'update_item_status',
              description: 'Update status of an item (done/pending)',
              inputSchema: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['layer', 'milestone'] },
                  itemId: { type: 'string' },
                  status: { type: 'string', enum: ['pending', 'done'] },
                  layerId: { type: 'string' }
                },
                required: ['type', 'itemId', 'status']
              }
            },
            {
              name: 'add_goal',
              description: 'Add a new goal to a layer',
              inputSchema: {
                type: 'object',
                properties: {
                  layerId: { type: 'string' },
                  title: { type: 'string' },
                  goal: { type: 'string' }
                },
                required: ['layerId', 'title']
              }
            }
          ]
        }
      }));
    } else if (request.method === 'tools/call') {
      const { name, arguments: args } = request.params;
      if (tools[name]) {
        const result = await tools[name](args);
        console.log(JSON.stringify({
          jsonrpc: '2.0',
          id: request.id,
          result: { content: [{ type: 'text', text: JSON.stringify(result) }] }
        }));
      } else {
        console.log(JSON.stringify({
          jsonrpc: '2.0',
          id: request.id,
          error: { code: -32601, message: 'Method not found' }
        }));
      }
    }
  } catch (err) {
    // Respond to method calls with error so the client doesn't hang
    if (request && Object.prototype.hasOwnProperty.call(request, 'id')) {
      console.log(JSON.stringify({
        jsonrpc: '2.0',
        id: request.id,
        error: { code: -32603, message: err.message || 'Internal error' }
      }));
    }
  }
}

// Process incoming requests sequentially so concurrent lines in one stdio
// process cannot perform overlapping read-modify-write operations. This does
// not claim transaction isolation across distinct MCP processes or the web UI.
let pending = Promise.resolve();
rl.on('line', (line) => {
  pending = pending.then(() => handleLine(line));
});
