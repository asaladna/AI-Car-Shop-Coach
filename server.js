const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');
const { OpenAI } = require('openai');
require('dotenv').config();

const callsStore = require('./storage/callsStore');
const { computeCoachingCorner } = require('./coachingCorner');
const {
  validateAudioForTranscription,
  transcriptLooksEmpty,
} = require('./audioPreflight');
const {
  buildAnalysisPlaybookBrief,
  normalizePlaybookHints,
} = require('./playbookContext');
const practiceCoach = require('./practiceCoach');

const uploadDir = path.join(__dirname, 'uploads');
const audioArchiveDir = path.join(__dirname, 'data', 'audio');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
if (!fs.existsSync(audioArchiveDir)) {
  fs.mkdirSync(audioArchiveDir, { recursive: true });
}

const app = express();
app.use(express.json());

function uploadExtension(originalname, mimetype) {
  let ext = path.extname(originalname || '').toLowerCase();
  if (ext && /^\.[a-z0-9]+$/.test(ext)) return ext;
  const mt = (mimetype || '').toLowerCase();
  if (mt.includes('wav')) return '.wav';
  if (mt.includes('mp3') || mt.includes('mpeg')) return '.mp3';
  if (mt.includes('mp4') || mt.includes('m4a')) return '.m4a';
  if (mt.includes('webm')) return '.webm';
  if (mt.includes('ogg') || mt.includes('oga')) return '.ogg';
  if (mt.includes('flac')) return '.flac';
  return '.wav';
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = uploadExtension(file.originalname, file.mimetype);
    const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}${ext}`;
    cb(null, unique);
  },
});
const upload = multer({ storage });

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

/** Claude Sonnet 4.6 — override with ANTHROPIC_MODEL if needed */
const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';

function anthropicText(message) {
  const blocks = message?.content || [];
  return blocks
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');
}

async function claudeComplete(prompt, maxTokens) {
  const msg = await anthropic.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: maxTokens,
    messages: [{ role: 'user', content: prompt }],
  });
  return anthropicText(msg);
}

/** Multi-turn chat with system prompt (Practice Coach roleplay). */
async function claudeChat(systemPrompt, messages, maxTokens) {
  const msg = await anthropic.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: maxTokens,
    system: systemPrompt,
    messages,
  });
  return anthropicText(msg);
}

const PRACTICE_TURN_MAX = Math.min(4096, Number(process.env.PRACTICE_TURN_MAX_TOKENS) || 900);
const PRACTICE_DEBRIEF_MAX = Math.min(8192, Number(process.env.PRACTICE_DEBRIEF_MAX_TOKENS) || 2048);

const PRACTICE_CATEGORIES = new Set([
  'phone_calls',
  'objections',
  'new_customer_visit',
]);
const PRACTICE_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

const OPENAI_TTS_VOICES = new Set([
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'fable',
  'onyx',
  'nova',
  'sage',
  'shimmer',
  'verse',
  'marin',
  'cedar',
]);

const PRACTICE_TTS_MODEL =
  process.env.PRACTICE_TTS_MODEL || 'gpt-4o-mini-tts';

const PRACTICE_TTS_INSTRUCTIONS =
  process.env.PRACTICE_TTS_INSTRUCTIONS ||
  'Speak as a real customer at an independent auto repair shop: natural, conversational US English, calm pace, not theatrical or robotic.';

function normalizePracticeDebrief(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const clamp = (n) => Math.min(100, Math.max(0, Number(n) || 0));
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) : []);
  return {
    overall_score: clamp(raw.overall_score),
    built_trust: clamp(raw.built_trust),
    controlled_conversation: clamp(raw.controlled_conversation),
    avoided_jargon: clamp(raw.avoided_jargon),
    sold_the_visit_or_next_step: clamp(raw.sold_the_visit_or_next_step),
    handled_objection_calmly: clamp(
      raw.handled_objection_calmly ?? raw.handled_objection_calmy
    ),
    asked_for_commitment: clamp(raw.asked_for_commitment),
    strengths: arr(raw.strengths).slice(0, 5),
    misses: arr(raw.misses).slice(0, 5),
    one_better_line:
      typeof raw.one_better_line === 'string' ? raw.one_better_line.trim() : '',
    summary: typeof raw.summary === 'string' ? raw.summary.trim() : '',
  };
}

function unlinkSafe(filePath) {
  if (filePath) fs.unlink(filePath, () => {});
}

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
  const full = path.join(audioArchiveDir, audioKey);
  const resolved = path.resolve(full);
  const root = path.resolve(audioArchiveDir);
  if (!resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

function unlinkArchivedAudio(audioKey) {
  const p = resolvedAudioPath(audioKey);
  if (p && fs.existsSync(p)) fs.unlink(p, () => {});
}

function stripJsonMarkdown(s) {
  let t = s.trim();
  if (t.startsWith('```')) {
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  return t.trim();
}

/**
 * Claude sometimes wraps JSON in prose or truncates; extract the outermost object
 * with string-aware `{` / `}` matching so braces inside quoted dialogue don't break us.
 */
function extractJsonObjectSlice(text) {
  if (typeof text !== 'string') return null;
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (inString) {
      if (ch === '\\') {
        escape = true;
        continue;
      }
      if (ch === '"') {
        inString = false;
        continue;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function parseAnalysisJson(rawText) {
  const trimmed = stripJsonMarkdown(String(rawText || '').trim());
  if (!trimmed) {
    throw new Error('Empty analysis response');
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    const slice = extractJsonObjectSlice(trimmed);
    if (slice) {
      return JSON.parse(slice);
    }
  }
  try {
    const slice = extractJsonObjectSlice(String(rawText || ''));
    if (slice) {
      return JSON.parse(stripJsonMarkdown(slice));
    }
  } catch {
    /* fall through */
  }
  throw new Error('Failed to parse analysis response');
}

function normalizeCallType(raw) {
  const t = (raw || '').toLowerCase().trim();
  if (t.includes('customer_opportunity')) return 'customer_opportunity';
  if (t.includes('vendor')) return 'vendor';
  if (t.includes('spam')) return 'spam';
  if (t.includes('other')) return 'other';
  const cleaned = t.replace(/[^a-z_]/g, '');
  if (['customer_opportunity', 'vendor', 'spam', 'other'].includes(cleaned))
    return cleaned;
  return 'other';
}

const ANALYSIS_PROMPT_CORE = `You are a service advisor call scoring engine for an auto repair shop. You will be given a transcript of a phone call. Your job is to analyze it and return a structured JSON score.

---

TITLE (EVERY RESPONSE)

Always include "short_title": a scannable list title (4–12 words) derived ONLY from the transcript topic — not from filenames or .wav names.
- Use Title Case or natural sentence case.
- Describe what the call was about (vehicle issue, vendor topic, spam type, etc.).
- Do NOT include full customer names, phone numbers, or street addresses.
- Examples: "Brake Grinding, Visit Not Booked", "NAPA Parts Delivery Question", "Extended Warranty Robocall", "Check Engine Light — Tow Request"

---

STEP 1 — GATE CHECK

Classify the call into one of these categories:
- customer_opportunity: a real customer calling with a service need, question, or inquiry
- vendor: a parts supplier, vendor rep, or B2B caller
- spam: robocall or irrelevant solicitation
- other: internal, misdial, or non-scorable

If the call is NOT customer_opportunity, return:
{
  "short_title": "Brief topic title from transcript",
  "call_type": "vendor",
  "performance_score": 0,
  "opportunity_value": 0,
  "review_priority": "exclude",
  "exclusion_reason": "brief explanation"
}

Use call_type exactly: vendor, spam, or other (not customer_opportunity). Do not score excluded calls further.

---

STEP 2 — PERFORMANCE SCORE (0–95 pts)

Score the advisor on four dimensions. This reflects what the ADVISOR controlled.

## Dimension 1: Lead Capture (max 25 pts)
- Phone number captured: +15
- Customer name captured: +10
- Neither: 0

## Dimension 2: Visit Conversion (max 30 pts)
Award ONE of the following:
- 30 pts: Strong close — directly asked for the visit or appointment AND offered a concrete next step (specific time, "bring it by today," assume-the-appointment language)
- 15 pts: Weak close — made some move toward getting the car in, but vague or hesitant
- 5 pts: Implied only — visit was loosely mentioned but never pushed
- 0 pts: No move toward visit whatsoever

## Dimension 3: Trust Building (max 20 pts)
Award ONE of the following:
- 20 pts: Strong — advisor demonstrated at least two of: warm/confident greeting, reassurance language, mentions of convenience or benefits (loaners, pickup/drop-off, hours, transparency, warranty), calmed customer anxiety, made customer feel taken care of
- 10 pts: Neutral — professional but transactional, no meaningful rapport or trust signals
- 0 pts: Poor — cold, confusing, dismissive, or created more anxiety than it resolved

## Dimension 4: Friction Management (max 20 pts)
Award ONE of the following:
- 20 pts: No friction — call flowed cleanly, advisor controlled the conversation, no jargon, no arguing, no confusion, no excessive questions before establishing trust
- 10 pts: Minor friction — one or two small friction moments but did not kill the call
- 0 pts: Major friction — one or more call-killing behaviors present

If score is 10 or 0, you MUST list friction_tags from this list (include all that apply):
  technical_jargon_too_early
  quoted_price_too_early
  argued_with_customer
  failed_to_answer_yes_first
  excessive_vehicle_questions_before_trust
  failed_to_control_call
  created_confusion_or_anxiety
  no_clear_next_step
  made_customer_do_the_work
  did_not_follow_up_on_hot_lead

Total performance_score = sum of all four dimensions (max 95).

---

STEP 3 — OPPORTUNITY VALUE (0–100 pts)

Score how valuable this call was regardless of how the advisor handled it. This is about the CALLER's intent and need.

Award points as follows:
- Urgency signals present (any of: "today," "right now," "stranded," "can't drive it," "on my way," "warning light," "won't start"): +40
- High repair value potential (safety issue, multi-system complaint, new customer, fleet or commercial vehicle): +35
- Medium intent (booked tentatively, considering coming in, comparison shopping but engaged): +15
- Low intent (tire kicker, price-only inquiry, vague curiosity): +5
- Urgency + high value together: cap at 100

Do not penalize opportunity score based on advisor behavior. If a hot lead got mishandled, the opportunity value should still reflect what the caller brought to the call.

---

STEP 4 — REVIEW PRIORITY

Use this logic:
- "urgent": performance_score < 50 AND opportunity_value >= 60
- "high": performance_score < 70 AND opportunity_value >= 40
- "normal": all other scored calls
- "low": performance_score >= 80 OR opportunity_value < 20

For excluded calls only, use review_priority: "exclude".

---

STEP 5 — CALL OUTCOME

Classify the call's final state:
- "booked": appointment or firm commitment made
- "likely_to_book": strong signals of intent, callback path exists, warm close
- "unclear": ambiguous outcome
- "lost": no next step, customer likely gone

---

STEP 6 — TRUST SIGNALS (list observed)

List any trust-building behaviors the advisor used. Use these labels where applicable:
  warm_greeting
  used_customer_name
  expressed_empathy
  mentioned_transparency
  mentioned_convenience_feature
  offered_reassurance
  assumed_appointment
  promised_follow_up
  mentioned_warranty_or_guarantee
  reduced_anxiety

---

STEP 7 — SCRIPT FIXES (PRESCRIBE THE WIN — NOT JUST DIAGNOSIS)

You are a head coach training a service advisor to WIN the next call. Do NOT stop at labels like "no_clear_next_step" — that is film study without a playbook.

REQUIRED for customer_opportunity calls:
1. For EVERY friction_tag you listed, you MUST output one matching object in script_fixes with the SAME friction_tag string and a verbatim script.
2. If friction_tags is empty BUT performance_score is below 90 OR visit_conversion is below 30 OR lead_capture is below 25, you MUST still output at least 1–3 script_fixes targeting the biggest missed opportunity (use friction_tag "missed_opportunity" for those).
3. Each script_fix MUST include:
   - friction_tag: string (from the friction list, or "missed_opportunity")
   - what_went_wrong: one sharp sentence — what happened on THIS call (quote or paraphrase the moment)
   - what_you_said: The ADVISOR's actual words from THIS transcript that triggered this friction — quote verbatim from the transcript when possible (short snippet, one beat of dialogue). If multiple lines, pick the single most damaging moment. If those exact words are not in the transcript, use the closest paraphrase grounded in the transcript; use empty string only if impossible.
   - say_instead: EXACT words the advisor should say on the NEXT similar call — 1–3 sentences, natural spoken English, ready to memorize. Use assume-the-appointment language, binary choices ("morning or afternoon"), reassurance, or clear next step as appropriate. Prefer "investment" over casual "price" talk; never use the phrase "bad news." When the moment involves bad vehicle news, include an immediate short "great news" upside in the SAME suggested dialogue when it can be truthful. NO vague advice like "be more confident" — only DIALOGUE they can repeat.

BAD example (too vague): "Work on closing."
GOOD example for no_clear_next_step: "Let's go ahead and get you in today—what works better, morning or afternoon?"

4. Optional one-liner: next_play_line — the single highest-leverage sentence for the advisor's very next call (string, or empty if not needed).

---

STEP 8 — WEEKLY COACHING PRIORITIES (DAILY TRAINING, NOT DIAGNOSTIC CODES)

Turn friction into what the advisor DRILLS this week. The friction_tags are for the scorecard; weekly_coaching_priorities are for the huddle.

REQUIRED for customer_opportunity calls:
- Output weekly_coaching_priorities: EXACTLY 3 strings.
- Each is a short, imperative coaching headline (about 5–14 words) that a manager could put on a whiteboard for Monday's team meeting.
- Start with strong verbs: Stop, Always, Never, Lead with, Close with, Confirm, Lock in, etc.
- Written for humans — NO snake_case, NO underscores, NO internal codes like "technical_jargon_too_early". If you would write a tag like that, translate it into plain English action.

BAD: "technical_jargon_too_early"
GOOD: "Stop explaining parts before you've confirmed what's wrong with their car"

BAD: "no_clear_next_step"
GOOD: "Always close with two specific time options for the appointment"

If the call was strong, still give 3 items — they should be "next 5%" refinements or habits to lock in, not empty praise.

These 3 lines must be DISTINCT (not three versions of the same idea).

---

STEP 9 — PLAYBOOK HINTS (AUTOSHOPAIX / SHOP COACHING ALIGNMENT)

REQUIRED for customer_opportunity calls:
- Output playbook_hints as an array of EXACTLY 2–4 short strings (each under 200 characters).
- Each string is ONE concrete floor habit tied to THIS transcript: e.g. early media check, second media check after showing failure, pair concern with immediate "great news" upside, use "investment" language in prescribed dialogue, re-engagement question instead of monologue, assume-the-visit close, prep for price or callback objection.
- Plain English only — NO snake_case, NO friction tag codes, NO JSON keys.
- If the call was already strong, give "next 5%" playbook habits still aligned with ISO / PMI / maintenance structure.

---

OUTPUT FORMAT

Return ONLY valid JSON. No commentary, no markdown, no explanation outside the JSON.

For customer_opportunity calls, use exactly this structure (single values for enums, arrays for friction_tags, trust_signals, script_fixes, weekly_coaching_priorities, and playbook_hints):

{
  "short_title": "Brief topic title from transcript",
  "call_type": "customer_opportunity",
  "performance_score": 0,
  "performance_breakdown": {
    "lead_capture": 0,
    "visit_conversion": 0,
    "trust_building": 0,
    "friction_management": 0
  },
  "opportunity_value": 0,
  "review_priority": "urgent",
  "call_outcome": "booked",
  "appointment_attempted": true,
  "appointment_committed": true,
  "callback_path_exists": true,
  "friction_tags": [],
  "trust_signals": [],
  "script_fixes": [
    {
      "friction_tag": "no_clear_next_step",
      "what_went_wrong": "You wrapped without offering concrete times.",
      "what_you_said": "Okay, thanks for calling, we'll talk soon.",
      "say_instead": "Let's get you on the schedule—are you free this morning or this afternoon?"
    }
  ],
  "next_play_line": "One memorizable line for the advisor's next call, or empty string",
  "weekly_coaching_priorities": [
    "Always close with two specific time options for the appointment",
    "Lead with empathy before you quote price",
    "Confirm the best callback number before you hang up"
  ],
  "playbook_hints": [
    "After you show the failure, pause and confirm they saw that spot in the video",
    "State the total investment once, then immediately give one true upside"
  ],
  "lost_revenue_risk": "high",
  "scoring_notes": "2–3 sentence plain-English summary of why this call scored the way it did. Be specific. Name the exact moment(s) that helped or hurt. Note if the call resembled an ISO, PMI, or maintenance conversation when obvious."
}
`;

const ANALYSIS_PROMPT =
  ANALYSIS_PROMPT_CORE + buildAnalysisPlaybookBrief() + '\nTRANSCRIPT:\n';

app.post('/api/transcribe', upload.single('audio'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No audio file uploaded' });
  }
  if (!process.env.OPENAI_API_KEY) {
    unlinkSafe(req.file.path);
    return res
      .status(500)
      .json({ error: 'Missing OPENAI_API_KEY (required for Whisper)' });
  }

  const preflight = validateAudioForTranscription(
    req.file.path,
    req.file.originalname
  );
  if (!preflight.ok) {
    unlinkSafe(req.file.path);
    return res.status(400).json({ error: preflight.message });
  }

  try {
    const transcript = await openai.audio.transcriptions.create({
      file: fs.createReadStream(req.file.path),
      model: 'whisper-1',
    });

    if (transcriptLooksEmpty(transcript.text)) {
      unlinkSafe(req.file.path);
      return res.status(400).json({
        error:
          'No speech detected in this recording. The file may be silent, too quiet, or not a voice call.',
      });
    }

    const audioKey = req.file.filename;
    if (isSafeAudioKey(audioKey)) {
      const dest = path.join(audioArchiveDir, audioKey);
      fs.copyFileSync(req.file.path, dest);
    }
    res.json({
      transcript: transcript.text,
      file: req.file.filename,
      audioKey: isSafeAudioKey(audioKey) ? audioKey : null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  } finally {
    unlinkSafe(req.file.path);
  }
});

function ensureArray(v) {
  if (Array.isArray(v)) return v;
  return [];
}

function normalizeShortTitle(raw) {
  if (typeof raw !== 'string') return '';
  const t = raw.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return t.length > 140 ? `${t.slice(0, 137)}…` : t;
}

function normalizeScriptFixes(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x) => x && typeof x === 'object')
    .map((x) => ({
      friction_tag: String(
        x.friction_tag || x.tag || x.issue_code || 'coaching'
      ),
      what_went_wrong: String(
        x.what_went_wrong || x.what_happened || x.diagnosis || ''
      ),
      what_you_said: String(
        x.what_you_said ||
          x.what_you_said_quote ||
          x.advisor_quote ||
          x.actual_quote ||
          ''
      ).trim(),
      say_instead: String(
        x.say_instead || x.say_this_instead || x.script || ''
      ),
    }))
    .filter((x) => x.say_instead.trim().length > 0);
}

function normalizeWeeklyPriorities(raw) {
  if (!Array.isArray(raw)) return [];
  const lines = raw
    .filter((x) => typeof x === 'string' && x.trim())
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .slice(0, 3);
  return lines;
}

app.post('/api/analyze', async (req, res) => {
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      return res
        .status(500)
        .json({ error: 'Missing ANTHROPIC_API_KEY (required for Claude scoring)' });
    }

    const { transcript } = req.body;
    if (!transcript || typeof transcript !== 'string') {
      return res.status(400).json({ error: 'transcript required' });
    }

    const rawText =
      (await claudeComplete(`${ANALYSIS_PROMPT}${transcript}`, 16384)) ||
      '{}';
    let data;
    try {
      data = parseAnalysisJson(rawText);
    } catch {
      if (process.env.ANALYSIS_PARSE_DEBUG === '1') {
        console.error(
          '[analyze] Unparseable model output (first 800 chars):\n',
          String(rawText).slice(0, 800)
        );
      }
      return res.status(400).json({ error: 'Failed to parse analysis response' });
    }

    const callType = normalizeCallType(data.call_type);
    const reviewPri = (data.review_priority || '').toLowerCase().trim();
    const excluded =
      reviewPri === 'exclude' ||
      callType === 'vendor' ||
      callType === 'spam' ||
      callType === 'other';

    if (excluded) {
      return res.json({
        should_score: false,
        short_title:
          normalizeShortTitle(data.short_title) ||
          (callType === 'vendor'
            ? 'Vendor / B2B call'
            : callType === 'spam'
              ? 'Spam or solicitation'
              : 'Non-customer call'),
        call_type: callType === 'customer_opportunity' ? 'other' : callType,
        performance_score: 0,
        opportunity_value: 0,
        review_priority: 'exclude',
        exclusion_reason:
          data.exclusion_reason ||
          `Classified as ${callType === 'customer_opportunity' ? 'non-scorable' : callType}.`,
        friction_tags: [],
        trust_signals: [],
      });
    }

    const perf = Math.min(95, Math.max(0, Number(data.performance_score) || 0));
    const opp = Math.min(
      100,
      Math.max(0, Number(data.opportunity_value) || 0)
    );
    const bd = data.performance_breakdown || {};
    const breakdown = {
      lead_capture: Math.min(25, Math.max(0, Number(bd.lead_capture) || 0)),
      visit_conversion: Math.min(30, Math.max(0, Number(bd.visit_conversion) || 0)),
      trust_building: Math.min(20, Math.max(0, Number(bd.trust_building) || 0)),
      friction_management: Math.min(
        20,
        Math.max(0, Number(bd.friction_management) || 0)
      ),
    };

    let priority = reviewPri;
    if (!['urgent', 'high', 'normal', 'low'].includes(priority)) {
      if (perf < 50 && opp >= 60) priority = 'urgent';
      else if (perf < 70 && opp >= 40) priority = 'high';
      else if (perf >= 80 || opp < 20) priority = 'low';
      else priority = 'normal';
    }

    res.json({
      should_score: true,
      short_title:
        normalizeShortTitle(data.short_title) || 'Customer service call',
      call_type: 'customer_opportunity',
      performance_score: perf,
      performance_breakdown: breakdown,
      opportunity_value: opp,
      review_priority: priority,
      call_outcome: data.call_outcome || 'unclear',
      appointment_attempted: Boolean(data.appointment_attempted),
      appointment_committed: Boolean(data.appointment_committed),
      callback_path_exists: Boolean(data.callback_path_exists),
      friction_tags: ensureArray(data.friction_tags),
      trust_signals: ensureArray(data.trust_signals),
      script_fixes: normalizeScriptFixes(data.script_fixes),
      next_play_line:
        typeof data.next_play_line === 'string'
          ? data.next_play_line.trim()
          : '',
      weekly_coaching_priorities: normalizeWeeklyPriorities(
        data.weekly_coaching_priorities
      ),
      playbook_hints: normalizePlaybookHints(data.playbook_hints),
      lost_revenue_risk: data.lost_revenue_risk || 'medium',
      scoring_notes: data.scoring_notes || '',
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/calls', (_req, res) => {
  try {
    res.json(callsStore.listSorted());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/coaching-corner', (req, res) => {
  try {
    const loc = req.query.location;
    const locationFilter =
      !loc || String(loc) === 'all' ? null : String(loc);
    const payload = computeCoachingCorner(callsStore.listSorted(), {
      locationFilter,
    });
    res.json(payload);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/calls', (req, res) => {
  try {
    const call = req.body;
    if (!call || typeof call !== 'object') {
      return res.status(400).json({ error: 'Invalid body' });
    }
    if (call.id == null || call.id === '') {
      return res.status(400).json({ error: 'Call id required' });
    }
    callsStore.upsert(call);
    res.json({ ok: true });
  } catch (error) {
    const msg = error.message || 'Save failed';
    const status =
      msg === 'Excluded calls are not stored' ? 400 : 500;
    res.status(status).json({ error: msg });
  }
});

app.delete('/api/calls/:id', (req, res) => {
  try {
    const calls = callsStore.readAll();
    const found = calls.find(
      (c) => String(c.id) === String(req.params.id)
    );
    if (found?.audioKey) {
      unlinkArchivedAudio(found.audioKey);
    }
    callsStore.remove(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/audio/:audioKey', (req, res) => {
  try {
    const audioKey = decodeURIComponent(req.params.audioKey);
    const filePath = resolvedAudioPath(audioKey);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Audio not found' });
    }
    res.setHeader('Content-Type', 'audio/wav');
    res.sendFile(filePath);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/practice/config', (_req, res) => {
  try {
    const hasOpenAiKey = !!String(process.env.OPENAI_API_KEY || '').trim();
    res.json({
      scenarios: practiceCoach.loadScenarios(),
      openaiTts: hasOpenAiKey,
      practiceTtsModel: hasOpenAiKey ? PRACTICE_TTS_MODEL : null,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/practice/tts', async (req, res) => {
  try {
    if (!String(process.env.OPENAI_API_KEY || '').trim()) {
      return res
        .status(503)
        .json({ error: 'OpenAI TTS not configured (set OPENAI_API_KEY)' });
    }
    const text = String(req.body?.text || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'text required' });
    }
    if (text.length > 4096) {
      return res.status(400).json({ error: 'text too long (max 4096 chars)' });
    }
    const requested = String(req.body?.voice || 'coral').toLowerCase();
    const voice = OPENAI_TTS_VOICES.has(requested) ? requested : 'coral';

    const params = {
      model: PRACTICE_TTS_MODEL,
      voice,
      input: text,
      response_format: 'mp3',
    };
    if (String(PRACTICE_TTS_MODEL).includes('gpt-4o-mini-tts')) {
      params.instructions = PRACTICE_TTS_INSTRUCTIONS;
    }

    const response = await openai.audio.speech.create(params);
    const buf = Buffer.from(await response.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buf);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/practice/turn', async (req, res) => {
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      return res
        .status(500)
        .json({ error: 'Missing ANTHROPIC_API_KEY' });
    }
    const { category, difficulty, scenario: scenarioBody, messages } = req.body || {};
    if (!PRACTICE_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }
    if (!PRACTICE_DIFFICULTIES.has(difficulty)) {
      return res.status(400).json({ error: 'Invalid difficulty' });
    }
    const sid = scenarioBody && scenarioBody.id;
    const scenario = practiceCoach.getScenarioById(category, sid);
    if (!scenario) {
      return res.status(400).json({ error: 'Invalid scenario id for category' });
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages required' });
    }
    const clean = messages
      .filter(
        (m) =>
          m &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string'
      )
      .map((m) => ({ role: m.role, content: m.content.trim() }))
      .filter((m) => m.content.length > 0);
    if (clean.length === 0) {
      return res.status(400).json({ error: 'No valid messages' });
    }
    const trimmed = practiceCoach.trimMessages(clean, 8);
    const system = practiceCoach.buildRoleplaySystemPrompt({
      category,
      difficulty,
      scenario,
    });
    const reply = await claudeChat(system, trimmed, PRACTICE_TURN_MAX);
    const text = (reply || '').trim();
    if (!text) {
      return res.status(500).json({ error: 'Empty model response' });
    }
    res.json({ reply: text });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/practice/debrief', async (req, res) => {
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      return res
        .status(500)
        .json({ error: 'Missing ANTHROPIC_API_KEY' });
    }
    const { category, difficulty, scenario: scenarioBody, messages } = req.body || {};
    if (!PRACTICE_CATEGORIES.has(category)) {
      return res.status(400).json({ error: 'Invalid category' });
    }
    if (!PRACTICE_DIFFICULTIES.has(difficulty)) {
      return res.status(400).json({ error: 'Invalid difficulty' });
    }
    const scenario = practiceCoach.getScenarioById(
      category,
      scenarioBody && scenarioBody.id
    );
    if (!scenario) {
      return res.status(400).json({ error: 'Invalid scenario' });
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages required' });
    }
    const lines = messages
      .filter(
        (m) =>
          m &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string'
      )
      .map((m) => {
        const who = m.role === 'user' ? 'Advisor' : 'Customer';
        return `${who}: ${m.content.trim()}`;
      });
    const transcript = lines.join('\n');
    const prompt = practiceCoach.buildDebriefPrompt({
      category,
      difficulty,
      scenario,
      transcript,
    });
    const rawText =
      (await claudeComplete(prompt, PRACTICE_DEBRIEF_MAX)) || '{}';
    let data;
    try {
      data = parseAnalysisJson(rawText);
    } catch {
      return res.status(400).json({ error: 'Failed to parse debrief response' });
    }
    const debrief = normalizePracticeDebrief(data);
    if (!debrief) {
      return res.status(500).json({ error: 'Invalid debrief shape' });
    }
    res.json({ debrief });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server on :${PORT}`));
