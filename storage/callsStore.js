const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data', 'calls.json');

function ensureDir() {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readAll() {
  if (!fs.existsSync(DATA_FILE)) return [];
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(calls) {
  ensureDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(calls, null, 2), 'utf8');
}

function sameId(a, b) {
  return a === b || String(a) === String(b);
}

/**
 * Insert or replace a call by id (newest-first list on read).
 */
function upsert(call) {
  if (!call || typeof call !== 'object') {
    throw new Error('Invalid call');
  }
  if (call.id == null || call.id === '') {
    throw new Error('Call must include id');
  }
  const calls = readAll();
  const idx = calls.findIndex((c) => sameId(c.id, call.id));
  if (idx >= 0) {
    calls[idx] = call;
  } else {
    calls.unshift(call);
  }
  writeAll(calls);
  return call;
}

function remove(id) {
  const calls = readAll().filter((c) => !sameId(c.id, id));
  writeAll(calls);
}

function listSorted() {
  return readAll().sort((a, b) => {
    const ta = Date.parse(b.savedAt || b.uploadedAt || 0) || 0;
    const tb = Date.parse(a.savedAt || a.uploadedAt || 0) || 0;
    return ta - tb;
  });
}

module.exports = {
  upsert,
  remove,
  listSorted,
  readAll,
};
