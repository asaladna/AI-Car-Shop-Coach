const fs = require('fs');
const path = require('path');

const PLAYBOOK_PATH = path.join(__dirname, 'config', 'autoshop-playbook.json');

let cached = null;

function loadPlaybook() {
  if (cached) return cached;
  try {
    const raw = fs.readFileSync(PLAYBOOK_PATH, 'utf8');
    cached = JSON.parse(raw);
  } catch {
    cached = {
      _loadFailed: true,
      rules: { authority: [], global_style: {}, great_news_rule: {} },
      call_frameworks: {},
      objections: {},
      injectors: {},
      friction_to_objection: {},
    };
  }
  return cached;
}

/**
 * Compact block appended to transcript analysis prompt (AutoShopAIX alignment).
 */
function buildAnalysisPlaybookBrief() {
  const pb = loadPlaybook();
  if (pb._loadFailed) {
    return '';
  }

  const auth = (pb.rules?.authority || []).join(' ');
  const gs = pb.rules?.global_style || {};
  const gn = pb.rules?.great_news_rule || {};
  const upsides = (gn.acceptable_upsides || []).slice(0, 4).join(' | ');

  const iso = (pb.call_frameworks?.ISO?.required_checkpoints_in_order || [])
    .slice(0, 5)
    .map((s, i) => `${i + 1}. ${s}`)
    .join('\n');
  const pmi = (pb.call_frameworks?.PMI?.required_checkpoints_in_order || [])
    .slice(0, 4)
    .map((s, i) => `${i + 1}. ${s}`)
    .join('\n');
  const maint = (pb.call_frameworks?.MAINTENANCE?.required_checkpoints_in_order || [])
    .slice(0, 5)
    .map((s, i) => `${i + 1}. ${s}`)
    .join('\n');

  return `

---

AUTOSHOPAIX / COACHING PLAYBOOK (ALIGN ALL FEEDBACK)

Source discipline:
- ${auth}
- In say_instead, next_play_line, and weekly_coaching_priorities: use advisor-only dialogue the advisor can read on the phone.
- Prefer the word "${gs.pricing_word || 'investment'}" over "price," "damage," or casual cost phrasing unless the transcript already locked different language.
- Never suggest the phrase "${(gs.forbidden_phrases || ['bad news'])[0]}" or close variants.
- Do not invent specific warranty dollar amounts, third-party program tiers, or coverage limits not evidenced in the transcript; use general approved shop language ("our warranty," "what we stand behind") unless the caller and advisor discussed specifics.

Great-news habit (when prescribing dialogue):
- ${gn.description || 'Pair concerns and investment with a short true upside immediately after.'}
- Example upside angles (paraphrase naturally; only if truthful to the situation): ${upsides}

Call-shape awareness (mention in scoring_notes when clearly applicable):
- ISO-style (first diagnostic contact): early media check, positives before concern, investment, warranty, assume visit, callback.
- PMI-style (mid-repair additional finding): progress update, inspection story, sell rest of vehicle, same-visit value.
- Maintenance / fluids: simple explanation default, tech-level check, no invented program facts.

ISO checkpoint reminders (for scoring_notes / fixes when fit):
${iso || '(n/a)'}

PMI reminders:
${pmi || '(n/a)'}

Maintenance reminders:
${maint || '(n/a)'}
`;
}

function normalizePlaybookHints(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x) => typeof x === 'string' && x.trim())
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter((x) => x.length > 0)
    .map((x) => (x.length > 220 ? `${x.slice(0, 217)}…` : x))
    .slice(0, 4);
}

function objectionKeyForFrictionTag(tag) {
  if (!tag || typeof tag !== 'string') return null;
  const pb = loadPlaybook();
  const map = pb.friction_to_objection || {};
  return map[tag] || null;
}

function getObjectionPlaybook(key) {
  const pb = loadPlaybook();
  const o = pb.objections?.[key];
  if (!o) return null;
  return {
    key,
    label: o.label || key.replace(/_/g, ' '),
    core_points: Array.isArray(o.core_points) ? o.core_points : [],
    optional_questions: Array.isArray(o.optional_questions)
      ? o.optional_questions
      : [],
    value_stack: Array.isArray(o.value_stack) ? o.value_stack : [],
  };
}

/** Panels + injectors for Coaching Corner UI */
function getPlaybookStaticPanels() {
  const pb = loadPlaybook();
  const fw = pb.call_frameworks || {};
  const gn = pb.rules?.great_news_rule || {};

  return {
    playbookName: pb.playbook_name || 'Playbook',
    playbookVersion: pb.version || '',
    greatNewsRule: gn.description || '',
    greatNewsSamples: (gn.acceptable_upsides || []).slice(0, 6),
    engagementSamples: (pb.rules?.engagement_rules?.sample_questions || []).slice(
      0,
      4
    ),
    isoCheckpoints: (fw.ISO?.required_checkpoints_in_order || []).slice(0, 10),
    pmiCheckpoints: (fw.PMI?.required_checkpoints_in_order || []).slice(0, 10),
    maintenanceCheckpoints: (fw.MAINTENANCE?.required_checkpoints_in_order || []).slice(
      0,
      10
    ),
  };
}

module.exports = {
  loadPlaybook,
  buildAnalysisPlaybookBrief,
  normalizePlaybookHints,
  objectionKeyForFrictionTag,
  getObjectionPlaybook,
  getPlaybookStaticPanels,
};
