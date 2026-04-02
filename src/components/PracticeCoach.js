import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';

const CATEGORIES = [
  { id: 'phone_calls', label: 'Phone Calls' },
  { id: 'objections', label: 'Objections' },
  { id: 'new_customer_visit', label: 'New Customer Visit' },
];

const DIFFICULTIES = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

const WINNING_BLURBS = {
  phone_calls: [
    'Get the vehicle in for inspection — don’t “fix” the car over the phone.',
    'Gather name, number, and a clear next step (time choice).',
    'Build trust before deep technical or price rabbit holes.',
  ],
  objections: [
    'Empathize first; uncover price vs. value vs. timing.',
    'Reframe with what’s included (quality, warranty, process).',
    'Move toward a decision: appointment, callback window, or spouse loop-in.',
  ],
  new_customer_visit: [
    'First impression + trust: who you are, how you work.',
    'Explain benefits, inspection, and communication expectations.',
    'Make them feel taken care of — no jargon overload.',
  ],
};

const emptyScenarios = {
  phone_calls: [],
  objections: [],
  new_customer_visit: [],
};

export default function PracticeCoach() {
  const [scenariosByCat, setScenariosByCat] = useState(emptyScenarios);
  const [configError, setConfigError] = useState(null);

  const [category, setCategory] = useState('phone_calls');
  const [difficulty, setDifficulty] = useState('medium');
  const [scenarioChoice, setScenarioChoice] = useState('random');

  const [phase, setPhase] = useState('setup');
  const [scenario, setScenario] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [turnLoading, setTurnLoading] = useState(false);
  const [debriefLoading, setDebriefLoading] = useState(false);
  const [debrief, setDebrief] = useState(null);
  const [error, setError] = useState(null);

  const messagesRef = useRef(messages);
  const scenarioRef = useRef(scenario);
  messagesRef.current = messages;
  scenarioRef.current = scenario;

  useEffect(() => {
    let cancelled = false;
    fetch('/api/practice/config')
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.scenarios && typeof data.scenarios === 'object') {
          setScenariosByCat({
            ...emptyScenarios,
            ...data.scenarios,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setConfigError('Could not load practice scenarios.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const scenarioList = useMemo(
    () => scenariosByCat[category] || [],
    [scenariosByCat, category]
  );

  const advisorUserTurns = useMemo(
    () => messages.filter((m) => m.role === 'user').length,
    [messages]
  );

  const pickScenario = useCallback(() => {
    const list = scenariosByCat[category] || [];
    if (!list.length) return null;
    if (scenarioChoice === 'random') {
      return list[Math.floor(Math.random() * list.length)];
    }
    return list.find((s) => s.id === scenarioChoice) || list[0];
  }, [scenariosByCat, category, scenarioChoice]);

  const startScenario = useCallback(() => {
    setError(null);
    setDebrief(null);
    const sc = pickScenario();
    if (!sc) {
      setError('No scenarios yet.');
      return;
    }
    setScenario(sc);
    setMessages([
      {
        role: 'user',
        content: '(The phone rings — the customer speaks first.)',
      },
      { role: 'assistant', content: sc.opening },
    ]);
    setPhase('live');
    setInput('');
  }, [pickScenario]);

  const sendAdvisor = useCallback(async () => {
    const text = input.trim();
    if (!text || !scenario || turnLoading) return;
    setError(null);
    const prev = messages;
    const next = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setInput('');
    setTurnLoading(true);
    try {
      const res = await fetch('/api/practice/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          difficulty,
          scenario: { id: scenario.id },
          messages: next,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Turn failed');
      }
      const reply = body.reply || '';
      if (!reply) throw new Error('Empty reply');
      setMessages([...next, { role: 'assistant', content: reply }]);
    } catch (e) {
      setError(e.message || 'Request failed');
      setMessages(prev);
    } finally {
      setTurnLoading(false);
    }
  }, [input, scenario, messages, category, difficulty, turnLoading]);

  const endSession = useCallback(async () => {
    if (debriefLoading) return;
    const msgs = messagesRef.current;
    const scen = scenarioRef.current;
    const advisorTurns = msgs.filter((m) => m.role === 'user').length;
    if (!scen) {
      setError('No active scenario.');
      return;
    }
    if (advisorTurns < 2) {
      setError(
        'Send at least one reply as the advisor before ending the session.'
      );
      return;
    }
    setError(null);
    setDebriefLoading(true);
    try {
      const res = await fetch('/api/practice/debrief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          difficulty,
          scenario: { id: scen.id },
          messages: msgs,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Debrief failed');
      }
      const d = body.debrief;
      if (!d || typeof d !== 'object') {
        throw new Error('Empty or invalid debrief from server');
      }
      setDebrief(d);
      setPhase('debrief');
    } catch (e) {
      setError(e.message || 'Debrief failed');
    } finally {
      setDebriefLoading(false);
    }
  }, [category, difficulty, debriefLoading]);

  const resetAll = useCallback(() => {
    setPhase('setup');
    setScenario(null);
    setMessages([]);
    setDebrief(null);
    setInput('');
    setError(null);
  }, []);

  const handleHarder = useCallback(() => {
    setDifficulty((d) => (d === 'easy' ? 'medium' : 'hard'));
  }, []);

  return (
    <div className="practice-coach">
      <header className="practice-coach-header">
        <p className="practice-coach-eyebrow">Practice Coach</p>
        <h1 className="practice-coach-title">Training weapon · reps</h1>
        <p className="practice-coach-sub">
          AI plays the customer only. You play the advisor. End session for a
          scored debrief — no coaching during roleplay.
        </p>
      </header>

      {configError && (
        <div className="practice-coach-banner practice-coach-banner-warn">
          {configError}
        </div>
      )}
      {error && (
        <div className="practice-coach-banner practice-coach-banner-err">
          {error}
        </div>
      )}

      <div className="practice-coach-grid">
        <aside className="practice-coach-left">
          <h2 className="practice-coach-panel-title">Setup</h2>
          <label className="practice-coach-field">
            <span>Category</span>
            <select
              className="practice-coach-select"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setScenarioChoice('random');
              }}
              disabled={phase === 'live'}
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="practice-coach-field">
            <span>Difficulty</span>
            <select
              className="practice-coach-select"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              disabled={phase === 'live'}
            >
              {DIFFICULTIES.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="practice-coach-field">
            <span>Scenario</span>
            <select
              className="practice-coach-select"
              value={scenarioChoice}
              onChange={(e) => setScenarioChoice(e.target.value)}
              disabled={phase === 'live'}
            >
              <option value="random">Random (recommended)</option>
              {scenarioList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="practice-coach-primary"
            onClick={startScenario}
            disabled={phase === 'live'}
          >
            Start scenario
          </button>
          {phase === 'live' && (
            <>
              <button
                type="button"
                className="practice-coach-secondary"
                onClick={endSession}
                disabled={
                  debriefLoading || turnLoading || advisorUserTurns < 2
                }
                title={
                  advisorUserTurns < 2
                    ? 'Send at least one advisor reply first'
                    : turnLoading
                      ? 'Wait for the customer reply'
                      : undefined
                }
              >
                {debriefLoading ? 'Ending…' : 'End session & debrief'}
              </button>
              <button
                type="button"
                className="practice-coach-ghost"
                onClick={handleHarder}
                disabled={difficulty === 'hard'}
              >
                Make it harder (next replies)
              </button>
            </>
          )}
          {(phase === 'debrief' || debrief) && (
            <button
              type="button"
              className="practice-coach-secondary"
              onClick={resetAll}
            >
              Start over
            </button>
          )}
        </aside>

        <section className="practice-coach-center" aria-label="Roleplay">
          {phase === 'setup' && !scenario && (
            <div className="practice-coach-placeholder">
              Choose category, difficulty, and hit <strong>Start scenario</strong>{' '}
              — first customer line appears instantly (no API call).
            </div>
          )}
          {(phase === 'live' || phase === 'debrief') && scenario && (
            <>
              <div className="practice-coach-scenario-bar">
                <strong>{scenario.title}</strong>
                <span className="practice-coach-meta">
                  {CATEGORIES.find((c) => c.id === category)?.label} ·{' '}
                  {DIFFICULTIES.find((d) => d.id === difficulty)?.label}
                </span>
              </div>
              <div className="practice-coach-thread">
                {messages.map((m, i) => (
                  <div
                    key={i}
                    className={`practice-coach-msg chat-${m.role}`}
                  >
                    <span className="practice-coach-msg-label">
                      {m.role === 'user' ? 'You (advisor)' : 'Customer'}
                    </span>
                    <p className="practice-coach-msg-text">{m.content}</p>
                  </div>
                ))}
                {turnLoading && (
                  <div className="practice-coach-typing">Customer typing…</div>
                )}
              </div>
              {phase === 'live' && (
                <div className="practice-coach-compose">
                  <textarea
                    className="practice-coach-input"
                    rows={3}
                    placeholder="Type your reply as the advisor…"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendAdvisor();
                      }
                    }}
                    disabled={turnLoading}
                  />
                  <button
                    type="button"
                    className="practice-coach-primary"
                    onClick={sendAdvisor}
                    disabled={turnLoading || !input.trim()}
                  >
                    Send
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <aside className="practice-coach-right">
          <h2 className="practice-coach-panel-title">What winning looks like</h2>
          <ul className="practice-coach-win-list">
            {(WINNING_BLURBS[category] || []).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {scenario && (
            <div className="practice-coach-win-card">
              <div className="practice-coach-win-card-title">Win condition</div>
              <p>{scenario.win_condition}</p>
              <div className="practice-coach-win-card-title">Persona</div>
              <p>{scenario.persona}</p>
            </div>
          )}
        </aside>
      </div>

      {phase === 'debrief' && debrief && (
        <section className="practice-debrief" aria-label="Debrief">
          <h2 className="practice-debrief-title">Debrief</h2>
          <p className="practice-debrief-score">
            Overall <strong>{debrief.overall_score}</strong>/100
          </p>
          <div className="practice-debrief-subscores">
            {[
              ['Trust', debrief.built_trust],
              ['Control', debrief.controlled_conversation],
              ['Plain language', debrief.avoided_jargon],
              ['Sell visit / next step', debrief.sold_the_visit_or_next_step],
              ['Objections calm', debrief.handled_objection_calmly],
              ['Commitment', debrief.asked_for_commitment],
            ].map(([label, val]) => (
              <div key={label} className="practice-debrief-pill">
                <span>{label}</span>
                <strong>{val}</strong>
              </div>
            ))}
          </div>
          {debrief.summary ? (
            <p className="practice-debrief-summary">{debrief.summary}</p>
          ) : null}
          <div className="practice-debrief-columns">
            <div>
              <h3>Strengths</h3>
              <ul>
                {(debrief.strengths || []).map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3>Misses</h3>
              <ul>
                {(debrief.misses || []).map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
          {debrief.one_better_line ? (
            <blockquote className="practice-debrief-better">
              <strong>Better line</strong>
              <p>{debrief.one_better_line}</p>
            </blockquote>
          ) : null}
        </section>
      )}
    </div>
  );
}
