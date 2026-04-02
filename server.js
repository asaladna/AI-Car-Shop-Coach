const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');
const { OpenAI } = require('openai');
require('dotenv').config();

const callsStore = require('./storage/callsStore');

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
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

function unlinkSafe(filePath) {
  if (filePath) fs.unlink(filePath, () => {});
}

function stripJsonMarkdown(s) {
  let t = s.trim();
  if (t.startsWith('```')) {
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  }
  return t.trim();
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

const ANALYSIS_PROMPT = `You are a service advisor call scoring engine for an auto repair shop. You will be given a transcript of a phone call. Your job is to analyze it and return a structured JSON score.

---

STEP 1 — GATE CHECK

Classify the call into one of these categories:
- customer_opportunity: a real customer calling with a service need, question, or inquiry
- vendor: a parts supplier, vendor rep, or B2B caller
- spam: robocall or irrelevant solicitation
- other: internal, misdial, or non-scorable

If the call is NOT customer_opportunity, return:
{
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

OUTPUT FORMAT

Return ONLY valid JSON. No commentary, no markdown, no explanation outside the JSON.

For customer_opportunity calls, use exactly this structure (single values for enums, arrays for friction_tags and trust_signals):

{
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
  "lost_revenue_risk": "high",
  "scoring_notes": "2–3 sentence plain-English summary of why this call scored the way it did. Be specific. Name the exact moment(s) that helped or hurt."
}

TRANSCRIPT:
`;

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
  try {
    const transcript = await openai.audio.transcriptions.create({
      file: fs.createReadStream(req.file.path),
      model: 'whisper-1',
    });
    res.json({ transcript: transcript.text, file: req.file.filename });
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
      (await claudeComplete(`${ANALYSIS_PROMPT}${transcript}`, 8192)) || '{}';
    let data;
    try {
      data = JSON.parse(stripJsonMarkdown(rawText));
    } catch {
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
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/calls/:id', (req, res) => {
  try {
    callsStore.remove(req.params.id);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server on :${PORT}`));
