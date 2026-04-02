const fs = require('fs');
const path = require('path');

const SCENARIOS_PATH = path.join(__dirname, 'config', 'practice-scenarios.json');

let cachedScenarios = null;

function loadScenarios() {
  if (cachedScenarios) return cachedScenarios;
  try {
    const raw = fs.readFileSync(SCENARIOS_PATH, 'utf8');
    cachedScenarios = JSON.parse(raw);
  } catch {
    cachedScenarios = { phone_calls: [], objections: [], new_customer_visit: [] };
  }
  return cachedScenarios;
}

const CATEGORY_LABEL = {
  phone_calls: 'Phone Calls',
  objections: 'Objections',
  new_customer_visit: 'New Customer Visit',
};

const DIFFICULTY_RULES = {
  easy:
    'Easy: cooperative tone, answers questions, low resistance, willing to book when treated well.',
  medium:
    'Medium: realistic hesitation, follow-up questions, mild skepticism, needs reassurance before committing.',
  hard:
    'Hard: skeptical, price-focused, may interrupt, may resist booking, may push for diagnosis/pricing over the phone, lower trust — stay realistic, not abusive.',
};

const CATEGORY_FOCUS = {
  phone_calls:
    'This is a PHONE CALL. Push for bringing the vehicle in, gathering name/number, and clear next steps. Resist long technical diagnosis or loose price quotes without seeing the car.',
  objections:
    'This is OBJECTION HANDLING. The customer is resisting price, timing, or commitment. Stay calm, empathize, reframe value, ask clarifying questions, move toward a decision without being robotic.',
  new_customer_visit:
    'This is an IN-SHOP NEW CUSTOMER moment. Focus on first impression, trust, explaining how your shop works, benefits, inspection/repair process, and making them feel taken care of.',
};

/** Keep last N conversation pairs (advisor=user, customer=assistant) — max ~16 messages = 8 rounds */
function trimMessages(messages, maxPairs = 8) {
  if (!Array.isArray(messages)) return [];
  const cap = maxPairs * 2;
  if (messages.length <= cap) return messages;
  return messages.slice(-cap);
}

function buildRoleplaySystemPrompt({ category, difficulty, scenario }) {
  const catLabel = CATEGORY_LABEL[category] || category;
  const diffRule = DIFFICULTY_RULES[difficulty] || DIFFICULTY_RULES.medium;
  const focus = CATEGORY_FOCUS[category] || CATEGORY_FOCUS.phone_calls;

  return `You are roleplaying as ONE customer at an independent auto repair shop. The user is the service advisor (employee). Stay fully in character as the customer.

RULES (strict):
- Output ONLY the customer's next spoken lines. No coaching, no meta, no "as an AI", no bullet lists.
- Do not solve the advisor's job for them. Do not agree to everything instantly unless Easy mode fits.
- Keep replies concise: usually 1–4 sentences, natural speech.
- Never be abusive, slurs, or threatening. You can be frustrated or skeptical within reason.

MODE: Roleplay only (not debrief).

Category: ${catLabel}
${focus}

Difficulty behavior:
${diffRule}

Scenario title: ${scenario.title}
Persona: ${scenario.persona}
Situation: ${scenario.situation}
Win condition for the advisor (you don't say this aloud — it's for context): ${scenario.win_condition}

Speak as the customer would on the phone or at the counter. If the advisor asks a question, answer like a real person (may be incomplete, wrong, or emotional).`;
}

function buildDebriefPrompt({ category, difficulty, scenario, transcript }) {
  const catLabel = CATEGORY_LABEL[category] || category;
  return `You are a sales and service advisor coach. Review this ROLEPLAY transcript. The "Advisor" lines are the user practicing; the "Customer" lines are simulated.

Category practiced: ${catLabel}
Difficulty: ${difficulty}
Scenario: ${scenario.title} — ${scenario.situation}

TRANSCRIPT (Advisor / Customer turns):
${transcript}

Return ONLY valid JSON (no markdown):
{
  "overall_score": <number 0-100>,
  "built_trust": <number 0-100>,
  "controlled_conversation": <number 0-100>,
  "avoided_jargon": <number 0-100>,
  "sold_the_visit_or_next_step": <number 0-100>,
  "handled_objection_calmly": <number 0-100>,
  "asked_for_commitment": <number 0-100>,
  "strengths": ["...", "...", "..."],
  "misses": ["...", "...", "..."],
  "one_better_line": "One exact sentence they could use next time in a similar moment.",
  "summary": "2-4 sentences max."
}

Score honestly against the scenario win condition: ${scenario.win_condition}
Penalize: getting lost in technical diagnosis on the phone, loose price quotes without moving toward appointment, losing control, sounding robotic, no clear next step or commitment.`;
}

function getScenarioById(category, scenarioId) {
  const all = loadScenarios();
  const list = all[category] || [];
  return list.find((s) => s.id === scenarioId) || null;
}

function getRandomScenario(category) {
  const all = loadScenarios();
  const list = all[category] || [];
  if (!list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}

module.exports = {
  loadScenarios,
  trimMessages,
  buildRoleplaySystemPrompt,
  buildDebriefPrompt,
  getScenarioById,
  getRandomScenario,
  CATEGORY_LABEL,
};
