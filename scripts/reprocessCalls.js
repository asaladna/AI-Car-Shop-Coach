#!/usr/bin/env node
/**
 * Re-run Claude analysis for all saved scorable calls (same transcript, fresh scores + playbook fields).
 * Requires: `npm run server` (or REPROCESS_API_URL) and ANTHROPIC_API_KEY on the server.
 *
 * Usage: node scripts/reprocessCalls.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const callsStore = require('../storage/callsStore');

const BASE = (process.env.REPROCESS_API_URL || 'http://127.0.0.1:3001').replace(
  /\/$/,
  ''
);
const DELAY_MS = Math.max(0, Number(process.env.REPROCESS_DELAY_MS) || 400);

function isExcludedCall(call) {
  if (!call || call.should_score === false) return true;
  return (
    String(call.review_priority || '').toLowerCase().trim() === 'exclude'
  );
}

async function analyzeTranscript(transcript) {
  const res = await fetch(`${BASE}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript }),
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body };
}

async function main() {
  const calls = callsStore.readAll();
  let ok = 0;
  let fail = 0;
  let skip = 0;
  let excludedNow = 0;

  for (const call of calls) {
    if (!call.transcript || typeof call.transcript !== 'string') {
      skip += 1;
      continue;
    }
    if (isExcludedCall(call)) {
      skip += 1;
      continue;
    }

    const { ok: resOk, status, body } = await analyzeTranscript(call.transcript);
    if (!resOk) {
      console.error(
        `[fail] ${call.id} (${call.filename || 'no name'}) HTTP ${status}:`,
        body.error || body
      );
      fail += 1;
      continue;
    }

    if (body.should_score === false) {
      console.warn(
        `[excluded-now] ${call.id} — model classified as non-customer; leaving saved record unchanged.`
      );
      excludedNow += 1;
      continue;
    }

    const updated = {
      ...call,
      ...body,
      id: call.id,
      filename: call.filename,
      location: call.location,
      transcript: call.transcript,
      ...(call.audioKey ? { audioKey: call.audioKey } : {}),
      uploadedAt: call.uploadedAt,
      savedAt: new Date().toISOString(),
    };

    try {
      callsStore.upsert(updated);
      ok += 1;
      console.log(`[ok] ${call.id} ${call.filename || ''}`);
    } catch (e) {
      console.error(`[upsert] ${call.id}`, e.message);
      fail += 1;
    }

    if (DELAY_MS) await new Promise((r) => setTimeout(r, DELAY_MS));
  }

  console.log(
    `\nDone. updated=${ok} failed=${fail} skipped=${skip} excludedOnReanalyze=${excludedNow} totalInFile=${calls.length}`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
