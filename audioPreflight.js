const fs = require('fs');

/** Real shop calls are rarely under this; blocks accidental 1s silent clips */
const MIN_DURATION_SEC = Number(process.env.AUDIO_MIN_DURATION_SEC) || 3;

/** μ-law / A-law silence bytes (typical) */
const MULAW_SILENCE_BYTE = 0xff;
const ALAW_SILENCE_BYTE = 0xd5;

/**
 * Walk RIFF WAVE chunks; return fmt + first `data` chunk.
 * @returns {{ fmt: object, dataOffset: number, dataSize: number } | { error: string }}
 */
function readWavChunks(buf) {
  if (buf.length < 24) {
    return { error: 'Audio file is too small to be a valid recording.' };
  }
  if (buf.toString('ascii', 0, 4) !== 'RIFF') {
    return { error: 'Not a RIFF/WAVE audio file.' };
  }
  if (buf.toString('ascii', 8, 12) !== 'WAVE') {
    return { error: 'Not a WAVE file (missing WAVE id).' };
  }

  let offset = 12;
  let fmt = null;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const payloadStart = offset + 8;
    offset += 8 + chunkSize + (chunkSize % 2);

    if (chunkId === 'fmt ') {
      if (chunkSize < 16) {
        return { error: 'Invalid WAVE format chunk.' };
      }
      fmt = {
        audioFormat: buf.readUInt16LE(payloadStart),
        numChannels: buf.readUInt16LE(payloadStart + 2),
        sampleRate: buf.readUInt32LE(payloadStart + 4),
        byteRate: buf.readUInt32LE(payloadStart + 8),
        blockAlign: buf.readUInt16LE(payloadStart + 12),
        bitsPerSample: buf.readUInt16LE(payloadStart + 14),
      };
    } else if (chunkId === 'data') {
      if (!fmt) {
        return { error: 'WAVE file is missing format information before audio data.' };
      }
      return {
        fmt,
        dataOffset: payloadStart,
        dataSize: chunkSize,
      };
    }
  }

  return { error: 'WAVE file has no audio data chunk.' };
}

function fractionOfBytes(buf, from, len, predicate) {
  if (len <= 0) return 1;
  let n = 0;
  const end = Math.min(from + len, buf.length);
  const cap = end - from;
  for (let i = from; i < end; i++) {
    if (predicate(buf[i])) n += 1;
  }
  return n / cap;
}

function isPcm16Silent(buf, dataOffset, dataSize) {
  const sampleCount = Math.floor(dataSize / 2);
  if (sampleCount <= 0) return true;
  let peak = 0;
  const end = Math.min(dataOffset + dataSize, buf.length);
  for (let i = dataOffset; i + 1 < end; i += 2) {
    const s = Math.abs(buf.readInt16LE(i));
    if (s > peak) peak = s;
  }
  return peak < 280;
}

function isPcm8Silent(buf, dataOffset, dataSize) {
  let maxDev = 0;
  const end = Math.min(dataOffset + dataSize, buf.length);
  for (let i = dataOffset; i < end; i++) {
    const dev = Math.abs(buf[i] - 128);
    if (dev > maxDev) maxDev = dev;
  }
  return maxDev < 12;
}

/** ITU-T G.711 μ-law: silence is overwhelmingly 0xFF in telephony exports */
function isMulawSilent(buf, dataOffset, dataSize) {
  return (
    fractionOfBytes(buf, dataOffset, dataSize, (b) => b === MULAW_SILENCE_BYTE) >=
    0.92
  );
}

/** A-law nominal silence is ~0xD5 */
function isAlawSilent(buf, dataOffset, dataSize) {
  return (
    fractionOfBytes(buf, dataOffset, dataSize, (b) => b === ALAW_SILENCE_BYTE) >=
    0.92
  );
}

/**
 * @param {string} filePath
 * @param {string} [originalname]
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
function validateAudioForTranscription(filePath, originalname = '') {
  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch {
    return { ok: false, message: 'Could not read uploaded audio file.' };
  }

  const lower = (originalname || '').toLowerCase();
  const looksLikeWav =
    lower.endsWith('.wav') ||
    (buf.length >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WAVE');

  if (!looksLikeWav) {
    return { ok: true };
  }

  const chunks = readWavChunks(buf);
  if (chunks.error) {
    return { ok: false, message: chunks.error };
  }

  const { fmt, dataOffset, dataSize } = chunks;
  if (!fmt.sampleRate || fmt.sampleRate < 4000 || fmt.sampleRate > 192000) {
    return { ok: false, message: 'Unusual or invalid sample rate in WAVE file.' };
  }
  if (!fmt.blockAlign || fmt.blockAlign < 1) {
    return { ok: false, message: 'Invalid WAVE block alignment.' };
  }

  const frameCount = Math.floor(dataSize / fmt.blockAlign);
  const durationSec = frameCount / fmt.sampleRate;

  if (durationSec < MIN_DURATION_SEC) {
    return {
      ok: false,
      message: `Recording is too short (${durationSec.toFixed(1)}s). Minimum length is ${MIN_DURATION_SEC}s for scoring — this often happens with silent or mis-exported clips.`,
    };
  }

  let silent = false;
  if (fmt.audioFormat === 7) {
    silent = isMulawSilent(buf, dataOffset, dataSize);
  } else if (fmt.audioFormat === 6) {
    silent = isAlawSilent(buf, dataOffset, dataSize);
  } else if (fmt.audioFormat === 1 && fmt.bitsPerSample === 16) {
    silent = isPcm16Silent(buf, dataOffset, dataSize);
  } else if (fmt.audioFormat === 1 && fmt.bitsPerSample === 8) {
    silent = isPcm8Silent(buf, dataOffset, dataSize);
  }

  if (silent) {
    return {
      ok: false,
      message:
        'This clip looks like silence (no usable speech). Upload a normal call recording with voices.',
    };
  }

  return { ok: true };
}

const MIN_TRANSCRIPT_CHARS = Number(process.env.AUDIO_MIN_TRANSCRIPT_CHARS) || 4;

function transcriptLooksEmpty(text) {
  const raw = String(text || '').trim();
  const t = raw.toLowerCase();
  if (t.length < MIN_TRANSCRIPT_CHARS) return true;
  if (/^[\s.…\-_]+$/.test(t)) return true;
  if (
    /^(silence|no speech|inaudible|music only|\[ silence \]|\(silence\))\.?$/i.test(
      raw
    )
  ) {
    return true;
  }
  return false;
}

module.exports = {
  validateAudioForTranscription,
  transcriptLooksEmpty,
  MIN_DURATION_SEC,
  MIN_TRANSCRIPT_CHARS,
};
