/**
 * Trend-based "Script of the week" from stored call scores (war room, not analytics).
 */

const { isExcludedCall } = require('./storage/callsStore');
const {
  objectionKeyForFrictionTag,
  getObjectionPlaybook,
  getPlaybookStaticPanels,
} = require('./playbookContext');

const DEFAULT_SCRIPT =
  "Let's go ahead and get you in today — what works better, morning or afternoon?";

const ALT_DEFAULT =
  "I'll have answers for you by 2pm — is this the best number to reach you?";

/** Curated lines when we have a top friction tag but no say_instead saved on calls */
const PLAYBOOK_BY_TAG = {
  no_clear_next_step: DEFAULT_SCRIPT,
  quoted_price_too_early:
    "Before I throw a number at you, I'd love to get eyes on the car — can we get you in this morning or this afternoon?",
  technical_jargon_too_early:
    "I'll put it in plain English: first we verify on the lift what's going on. Can I get you on the schedule — morning or afternoon?",
  argued_with_customer:
    "I hear you. Here's the simple next step so we fix this right — let's get you in today.",
  failed_to_answer_yes_first:
    "Yes, we can help with that. Here's how we move forward — I can hold a time for you this morning or this afternoon.",
  excessive_vehicle_questions_before_trust:
    "I'll grab the rest when you're here — let's lock a time so you're not waiting. What works better today, morning or afternoon?",
  failed_to_control_call:
    "I'm going to steer this so we get you fixed fast — best time to drop it off today?",
  created_confusion_or_anxiety:
    "Let me make this simple — here's exactly what happens next. First step is getting you on the schedule.",
  made_customer_do_the_work:
    "I'll take the next step from here — you just bring the vehicle in. What time works today?",
  did_not_follow_up_on_hot_lead: ALT_DEFAULT,
  missed_opportunity: DEFAULT_SCRIPT,
};

const THEME_BY_TAG = {
  no_clear_next_step: 'Book the visit — always end with time choice',
  quoted_price_too_early: 'Diagnose first, price second',
  technical_jargon_too_early: 'Plain English before parts talk',
  argued_with_customer: 'De-escalate, then lead',
  failed_to_answer_yes_first: 'Yes-first, then path',
  excessive_vehicle_questions_before_trust: 'Trust, then details',
  failed_to_control_call: 'Own the lane on the phone',
  created_confusion_or_anxiety: 'Simplify the next step',
  made_customer_do_the_work: 'You drive the process',
  did_not_follow_up_on_hot_lead: 'Lock the callback',
  missed_opportunity: 'Sell the visit, not the explanation',
};

function themeForTag(tag) {
  if (!tag) return 'Sell the visit, not the explanation';
  return THEME_BY_TAG[tag] || 'What to fix today';
}

/**
 * @param {object[]} calls - from calls store
 * @param {{ locationFilter: string | null }} opts - null / omit = all locations
 */
function computeCoachingCorner(calls, opts = {}) {
  const { locationFilter } = opts;

  let list = (calls || []).filter((c) => !isExcludedCall(c));
  if (locationFilter && locationFilter !== 'all') {
    list = list.filter((c) => (c.location || '') === locationFilter);
  }

  const tagCounts = {};
  const scriptsByTag = {};

  for (const c of list) {
    const tags = Array.isArray(c.friction_tags) ? c.friction_tags : [];
    const fixes = Array.isArray(c.script_fixes) ? c.script_fixes : [];
    for (const tag of tags) {
      if (!tag || typeof tag !== 'string') continue;
      tagCounts[tag] = (tagCounts[tag] || 0) + 1;
      if (!scriptsByTag[tag]) scriptsByTag[tag] = [];
      const fix = fixes.find(
        (f) =>
          f &&
          f.friction_tag === tag &&
          typeof f.say_instead === 'string' &&
          f.say_instead.trim()
      );
      if (fix) scriptsByTag[tag].push(fix.say_instead.trim());
    }
  }

  const ranked = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]);
  const topTag = ranked[0]?.[0] || null;
  const secondTag = ranked[1]?.[0] || null;

  let scriptOfTheWeek = DEFAULT_SCRIPT;
  let scriptSource = 'default';

  if (topTag) {
    const pool = scriptsByTag[topTag] || [];
    if (pool.length > 0) {
      scriptOfTheWeek = pool[pool.length - 1];
      scriptSource = 'from_your_calls';
    } else {
      scriptOfTheWeek = PLAYBOOK_BY_TAG[topTag] || DEFAULT_SCRIPT;
      scriptSource = 'playbook';
    }
  }

  let alternateScript = ALT_DEFAULT;
  if (secondTag) {
    const p2 = scriptsByTag[secondTag] || [];
    alternateScript =
      p2.length > 0
        ? p2[p2.length - 1]
        : PLAYBOOK_BY_TAG[secondTag] || ALT_DEFAULT;
  }

  const sortedByTime = [...list].sort(
    (a, b) =>
      (Date.parse(b.savedAt || b.uploadedAt || 0) || 0) -
      (Date.parse(a.savedAt || a.uploadedAt || 0) || 0)
  );
  const lastNextPlayLine =
    sortedByTime
      .map((c) =>
        typeof c.next_play_line === 'string' ? c.next_play_line.trim() : ''
      )
      .find(Boolean) || null;

  const weeklyLines = [];
  for (const c of list.slice(0, 80)) {
    const w = c.weekly_coaching_priorities;
    if (Array.isArray(w)) {
      for (const line of w) {
        if (typeof line === 'string' && line.trim()) weeklyLines.push(line.trim());
      }
    }
  }
  const drillLine =
    weeklyLines.length > 0
      ? weeklyLines[Math.floor(Math.random() * weeklyLines.length)]
      : null;

  const playbookPanels = getPlaybookStaticPanels();
  let objectionFocus = null;
  if (topTag) {
    const ok = objectionKeyForFrictionTag(topTag);
    if (ok) objectionFocus = getObjectionPlaybook(ok);
  }

  const hintPool = [];
  const seenHints = new Set();
  for (const c of sortedByTime.slice(0, 25)) {
    const h = c.playbook_hints;
    if (Array.isArray(h)) {
      for (const line of h) {
        const t = typeof line === 'string' ? line.trim() : '';
        if (t && !seenHints.has(t)) {
          seenHints.add(t);
          hintPool.push(t);
        }
      }
    }
  }
  const playbookHintSpotlight =
    hintPool.length > 0
      ? hintPool[Math.floor(Math.random() * hintPool.length)]
      : null;

  const baseReinforcement = [
    'Sell the visit, not the explanation',
    'Lock the time before you hang up',
    'Binary choices beat vague “let me know”',
    'Use “investment” language; never “bad news” — pair concerns with a true upside',
  ];

  return {
    scriptOfTheWeek,
    alternateScript,
    lastNextPlayLine,
    drillLine,
    theme: themeForTag(topTag),
    headline: topTag
      ? `Biggest thing to improve: “${topTag.replace(/_/g, ' ')}”`
      : 'Upload scored calls — we’ll pinpoint your single biggest improvement',
    topFrictionTag: topTag,
    topFrictionCount: topTag ? tagCounts[topTag] : 0,
    secondFrictionTag: secondTag,
    scoredCallCount: list.length,
    scriptSource,
    reinforcement: baseReinforcement,
    playbookHintSpotlight,
    playbookPanels,
    objectionFocus,
  };
}

module.exports = { computeCoachingCorner };
