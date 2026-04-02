const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data', 'calls.json');
const AUDIO_DIR = path.join(__dirname, '..', 'data', 'audio');

function isSafeAudioKey(key) {
  return (
    typeof key === 'string' &&
    key.length > 0 &&
    key.length < 200 &&
    /^[a-zA-Z0-9._-]+$/.test(key) &&
    key === path.basename(key)
  );
}

function resolvedAudioPath(audioKey) {
  if (!isSafeAudioKey(audioKey)) return null;
  const full = path.join(AUDIO_DIR, audioKey);
  const resolved = path.resolve(full);
  const root = path.resolve(AUDIO_DIR);
  if (!resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

function unlinkArchivedAudioSync(audioKey) {
  const p = resolvedAudioPath(audioKey);
  if (p && fs.existsSync(p)) {
    try {
      fs.unlinkSync(p);
    } catch {
      /* ignore */
    }
  }
}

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

function isExcludedCall(call) {
  if (!call || typeof call !== 'object') return false;
  if (call.should_score === false) return true;
  const p = String(call.review_priority || '')
    .toLowerCase()
    .trim();
  return p === 'exclude';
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
  if (isExcludedCall(call)) {
    throw new Error('Excluded calls are not stored');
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
  const all = readAll();
  const kept = all.filter((c) => !isExcludedCall(c));
  if (kept.length < all.length) {
    for (const c of all) {
      if (isExcludedCall(c) && c.audioKey) {
        unlinkArchivedAudioSync(c.audioKey);
      }
    }
    writeAll(kept);
  }
  return kept.sort((a, b) => {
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
  isExcludedCall,
};
