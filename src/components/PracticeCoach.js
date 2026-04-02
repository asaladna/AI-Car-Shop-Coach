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

function getSpeechRecognitionConstructor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function pickDefaultTtsVoice(voices) {
  if (!voices || !voices.length) return null;
  const en = voices.filter((v) => /^en(-|$)/i.test(v.lang || ''));
  const pool = en.length ? en : voices;
  return pool[0];
}

function speakCustomerText(text, voice) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const t = String(text || '').trim();
  if (!t) return;
  stopBrowserSpeech();
  const u = new SpeechSynthesisUtterance(t);
  u.rate = 0.98;
  u.pitch = 1;
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
}

function stopBrowserSpeech() {
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

const OPENAI_TTS_VOICE_OPTIONS = [
  { id: 'coral', label: 'Coral — warm, natural' },
  { id: 'nova', label: 'Nova' },
  { id: 'sage', label: 'Sage' },
  { id: 'shimmer', label: 'Shimmer' },
  { id: 'alloy', label: 'Alloy' },
];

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

  const speechSupported = useMemo(
    () =>
      typeof window !== 'undefined' &&
      !!(window.SpeechRecognition || window.webkitSpeechRecognition),
    []
  );
  const ttsSupported = useMemo(
    () => typeof window !== 'undefined' && !!window.speechSynthesis,
    []
  );

  const [speakReplies, setSpeakReplies] = useState(true);
  const [autoSendVoice, setAutoSendVoice] = useState(true);
  const [listening, setListening] = useState(false);
  const [ttsVoices, setTtsVoices] = useState([]);
  const [ttsVoiceUri, setTtsVoiceUri] = useState('');
  const [openaiTtsAvailable, setOpenaiTtsAvailable] = useState(false);
  const [customerVoiceEngine, setCustomerVoiceEngine] = useState('browser');
  const [openaiTtsVoice, setOpenaiTtsVoice] = useState('coral');

  const messagesRef = useRef(messages);
  const scenarioRef = useRef(scenario);
  const phaseRef = useRef(phase);
  const turnLoadingRef = useRef(turnLoading);
  const inputRef = useRef(input);
  const recognitionRef = useRef(null);
  const recognitionBaseRef = useRef('');
  const voiceFinalBufferRef = useRef('');
  const sendAdvisorTextRef = useRef(null);
  const lastSpokenAssistantIndexRef = useRef(-1);
  const autoSendVoiceRef = useRef(autoSendVoice);
  const ttsAbortRef = useRef(null);
  const ttsAudioUrlRef = useRef(null);
  const ttsAudioElRef = useRef(null);
  const stopAllPlaybackRef = useRef(() => {});

  messagesRef.current = messages;
  scenarioRef.current = scenario;
  phaseRef.current = phase;
  turnLoadingRef.current = turnLoading;
  inputRef.current = input;
  autoSendVoiceRef.current = autoSendVoice;

  const selectedTtsVoice = useMemo(() => {
    if (!ttsVoices.length) return null;
    if (ttsVoiceUri) {
      const v = ttsVoices.find((x) => x.voiceURI === ttsVoiceUri);
      if (v) return v;
    }
    return pickDefaultTtsVoice(ttsVoices);
  }, [ttsVoices, ttsVoiceUri]);

  const stopAllPlayback = useCallback(() => {
    stopBrowserSpeech();
    try {
      ttsAbortRef.current?.abort();
    } catch {
      /* ignore */
    }
    ttsAbortRef.current = null;
    if (ttsAudioElRef.current) {
      ttsAudioElRef.current.pause();
      ttsAudioElRef.current.src = '';
      ttsAudioElRef.current = null;
    }
    if (ttsAudioUrlRef.current) {
      URL.revokeObjectURL(ttsAudioUrlRef.current);
      ttsAudioUrlRef.current = null;
    }
  }, []);

  stopAllPlaybackRef.current = stopAllPlayback;

  const playOpenAiTts = useCallback(async (text, signal) => {
    const t = String(text || '').trim();
    if (!t) return;
    const res = await fetch('/api/practice/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: t, voice: openaiTtsVoice }),
      signal,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'TTS request failed');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    ttsAudioUrlRef.current = url;
    const audio = new Audio(url);
    ttsAudioElRef.current = audio;
    try {
      await new Promise((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error('Audio playback failed'));
        audio.play().catch((err) => reject(err));
      });
    } finally {
      if (ttsAudioUrlRef.current === url) {
        URL.revokeObjectURL(url);
        ttsAudioUrlRef.current = null;
      }
      if (ttsAudioElRef.current === audio) {
        ttsAudioElRef.current = null;
      }
    }
  }, [openaiTtsVoice]);

  const speakCustomerLine = useCallback(
    async (text) => {
      const t = String(text || '').trim();
      if (!t) return;
      stopAllPlayback();
      const useOpenAi =
        openaiTtsAvailable && customerVoiceEngine === 'openai';
      if (useOpenAi) {
        const ac = new AbortController();
        ttsAbortRef.current = ac;
        try {
          await playOpenAiTts(t, ac.signal);
        } catch (e) {
          if (e?.name === 'AbortError' || ac.signal.aborted) return;
          if (ttsSupported) {
            speakCustomerText(t, selectedTtsVoice);
          }
        } finally {
          if (ttsAbortRef.current === ac) {
            ttsAbortRef.current = null;
          }
        }
      } else if (ttsSupported) {
        speakCustomerText(t, selectedTtsVoice);
      }
    },
    [
      stopAllPlayback,
      openaiTtsAvailable,
      customerVoiceEngine,
      playOpenAiTts,
      selectedTtsVoice,
      ttsSupported,
    ]
  );

  useEffect(() => {
    if (!ttsSupported) return;
    const sync = () => {
      const list = window.speechSynthesis.getVoices() || [];
      setTtsVoices(list);
    };
    sync();
    window.speechSynthesis.onvoiceschanged = sync;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [ttsSupported]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        /* ignore */
      }
      stopAllPlaybackRef.current();
    };
  }, []);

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
        if (data.openaiTts) {
          setOpenaiTtsAvailable(true);
          setCustomerVoiceEngine('openai');
        }
      })
      .catch(() => {
        if (!cancelled) setConfigError('Could not load practice scenarios.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (openaiTtsAvailable && !ttsSupported) {
      setCustomerVoiceEngine('openai');
    }
    if (!openaiTtsAvailable && ttsSupported) {
      setCustomerVoiceEngine('browser');
    }
  }, [openaiTtsAvailable, ttsSupported]);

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
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    setListening(false);
    stopAllPlayback();
    lastSpokenAssistantIndexRef.current = -1;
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
    inputRef.current = '';
  }, [pickScenario]);

  const sendAdvisorText = useCallback(
    async (raw) => {
      const text = String(raw || '').trim();
      if (!text || turnLoading) return;
      const scen = scenarioRef.current;
      if (!scen) return;
      try {
        recognitionRef.current?.stop();
      } catch {
        /* ignore */
      }
      setListening(false);
      stopAllPlayback();
      setError(null);
      const prev = messagesRef.current;
      const next = [...prev, { role: 'user', content: text }];
      setMessages(next);
      setInput('');
      inputRef.current = '';
      setTurnLoading(true);
      try {
        const res = await fetch('/api/practice/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category,
            difficulty,
            scenario: { id: scen.id },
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
    },
    [category, difficulty, turnLoading]
  );

  useEffect(() => {
    sendAdvisorTextRef.current = sendAdvisorText;
  }, [sendAdvisorText]);

  const sendAdvisor = useCallback(() => {
    sendAdvisorText(input.trim());
  }, [input, sendAdvisorText]);

  const toggleVoiceInput = useCallback(() => {
    const SR = getSpeechRecognitionConstructor();
    if (!SR || phaseRef.current !== 'live') return;
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        /* ignore */
      }
      return;
    }
    stopAllPlayback();
    recognitionBaseRef.current = inputRef.current;
    voiceFinalBufferRef.current = '';
    const rec = new SR();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i];
        if (chunk.isFinal) {
          voiceFinalBufferRef.current += chunk[0].transcript;
        } else {
          interim += chunk[0].transcript;
        }
      }
      const merged = (
        recognitionBaseRef.current +
        voiceFinalBufferRef.current +
        interim
      ).trimStart();
      inputRef.current = merged;
      setInput(merged);
    };
    rec.onerror = (ev) => {
      const msg =
        ev.error === 'not-allowed'
          ? 'Microphone blocked — allow the mic for this site in your browser.'
          : ev.error === 'no-speech'
            ? 'No speech detected. Try again or speak closer to the mic.'
            : `Voice input: ${ev.error}`;
      setError(msg);
      setListening(false);
      recognitionRef.current = null;
    };
    rec.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      const full = String(inputRef.current || '').trim();
      if (
        autoSendVoiceRef.current &&
        full &&
        !turnLoadingRef.current &&
        scenarioRef.current &&
        phaseRef.current === 'live'
      ) {
        sendAdvisorTextRef.current?.(full);
      }
    };
    try {
      rec.start();
      recognitionRef.current = rec;
      setListening(true);
      setError(null);
    } catch {
      setError('Could not start the microphone.');
    }
  }, [listening]);

  useEffect(() => {
    if (!speakReplies) return;
    if (customerVoiceEngine === 'browser' && !ttsSupported) return;
    if (customerVoiceEngine === 'openai' && !openaiTtsAvailable) return;
    const idx = messages.length - 1;
    const last = messages[idx];
    if (!last || last.role !== 'assistant') return;
    if (idx === lastSpokenAssistantIndexRef.current) return;
    lastSpokenAssistantIndexRef.current = idx;
    void speakCustomerLine(last.content);
  }, [
    messages,
    speakReplies,
    ttsSupported,
    customerVoiceEngine,
    openaiTtsAvailable,
    speakCustomerLine,
  ]);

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
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    setListening(false);
    stopAllPlayback();
    lastSpokenAssistantIndexRef.current = -1;
    setPhase('setup');
    setScenario(null);
    setMessages([]);
    setDebrief(null);
    setInput('');
    inputRef.current = '';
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
          AI plays the customer only (Claude — text). You play the advisor. End
          session for a scored debrief. Mic input uses your browser. Customer
          audio can use OpenAI text-to-speech (more natural, uses your existing{' '}
          <code className="practice-coach-code">OPENAI_API_KEY</code>) or free
          browser speech (more robotic).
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
          {(speechSupported || ttsSupported || openaiTtsAvailable) && (
            <div className="practice-coach-voice-card">
              <h3 className="practice-coach-voice-title">Voice</h3>
              <p className="practice-coach-voice-note">
                Roleplay lines are generated by Claude as text only. Spoken
                playback is separate: OpenAI TTS sounds human-like; browser TTS
                is free but robotic. Neither is “Claude’s voice.”
              </p>
              {!speechSupported && (
                <p className="practice-coach-voice-hint">
                  Speech-to-text needs a browser with the Web Speech API (try
                  Chrome or Edge).
                </p>
              )}
              {!openaiTtsAvailable && (
                <p className="practice-coach-voice-hint">
                  For natural customer speech, add{' '}
                  <code className="practice-coach-code">OPENAI_API_KEY</code> to{' '}
                  <code className="practice-coach-code">.env</code> and restart
                  the server — then pick OpenAI below.
                </p>
              )}
              {(ttsSupported || openaiTtsAvailable) && (
                <>
                  <label className="practice-coach-check">
                    <input
                      type="checkbox"
                      checked={speakReplies}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setSpeakReplies(on);
                        if (!on) stopAllPlayback();
                      }}
                    />
                    Hear customer (read replies aloud)
                  </label>
                  {openaiTtsAvailable && ttsSupported && (
                    <div className="practice-coach-field practice-coach-field-tight">
                      <span>Customer audio engine</span>
                      <div className="practice-coach-engine-row">
                        <label className="practice-coach-check practice-coach-check-inline">
                          <input
                            type="radio"
                            name="practice-coach-tts"
                            checked={customerVoiceEngine === 'openai'}
                            onChange={() => setCustomerVoiceEngine('openai')}
                          />
                          OpenAI (natural, billed)
                        </label>
                        <label className="practice-coach-check practice-coach-check-inline">
                          <input
                            type="radio"
                            name="practice-coach-tts"
                            checked={customerVoiceEngine === 'browser'}
                            onChange={() => setCustomerVoiceEngine('browser')}
                          />
                          Browser (free)
                        </label>
                      </div>
                    </div>
                  )}
                  {customerVoiceEngine === 'openai' && openaiTtsAvailable && (
                    <label className="practice-coach-field practice-coach-field-tight">
                      <span>OpenAI voice</span>
                      <select
                        className="practice-coach-select"
                        value={openaiTtsVoice}
                        onChange={(e) => setOpenaiTtsVoice(e.target.value)}
                      >
                        {OPENAI_TTS_VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {customerVoiceEngine === 'browser' && ttsSupported && (
                    <label className="practice-coach-field practice-coach-field-tight">
                      <span>Browser voice</span>
                      <select
                        className="practice-coach-select"
                        value={ttsVoiceUri}
                        onChange={(e) => setTtsVoiceUri(e.target.value)}
                      >
                        <option value="">Default (system)</option>
                        {[...ttsVoices]
                          .sort((a, b) =>
                            `${a.lang} ${a.name}`.localeCompare(
                              `${b.lang} ${b.name}`
                            )
                          )
                          .map((v) => {
                            const val = v.voiceURI || `${v.name}|${v.lang}`;
                            return (
                              <option key={val} value={val}>
                                {v.name} · {v.lang}
                              </option>
                            );
                          })}
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    className="practice-coach-ghost practice-coach-ghost-tight"
                    onClick={stopAllPlayback}
                  >
                    Stop playback
                  </button>
                </>
              )}
              {speechSupported && (
                <label className="practice-coach-check">
                  <input
                    type="checkbox"
                    checked={autoSendVoice}
                    onChange={(e) => setAutoSendVoice(e.target.checked)}
                  />
                  When I stop the mic, send my line automatically
                </label>
              )}
            </div>
          )}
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
                    <div className="practice-coach-msg-top">
                      <span className="practice-coach-msg-label">
                        {m.role === 'user' ? 'You (advisor)' : 'Customer'}
                      </span>
                      {m.role === 'assistant' &&
                      (ttsSupported || openaiTtsAvailable) ? (
                        <button
                          type="button"
                          className="practice-coach-replay"
                          onClick={() => void speakCustomerLine(m.content)}
                          aria-label="Play this line aloud"
                          title="Play aloud"
                        >
                          ▶
                        </button>
                      ) : null}
                    </div>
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
                    placeholder={
                      speechSupported
                        ? 'Type or use the mic as the advisor…'
                        : 'Type your reply as the advisor…'
                    }
                    value={input}
                    onChange={(e) => {
                      const v = e.target.value;
                      inputRef.current = v;
                      setInput(v);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        sendAdvisor();
                      }
                    }}
                    disabled={turnLoading || listening}
                  />
                  <div className="practice-coach-compose-actions">
                    {speechSupported ? (
                      <button
                        type="button"
                        className={`practice-coach-mic ${listening ? 'is-listening' : ''}`}
                        onClick={toggleVoiceInput}
                        disabled={turnLoading}
                        aria-pressed={listening}
                        aria-label={
                          listening
                            ? 'Stop microphone'
                            : 'Speak as advisor (microphone)'
                        }
                        title={
                          listening
                            ? 'Stop — listening…'
                            : 'Speak — click when done (or stops auto-send)'
                        }
                      >
                        {listening ? '● Stop' : 'Mic'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="practice-coach-primary"
                      onClick={sendAdvisor}
                      disabled={
                        turnLoading || listening || !input.trim()
                      }
                    >
                      Send
                    </button>
                  </div>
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
