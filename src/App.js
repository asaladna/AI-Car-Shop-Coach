import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Uploader from './components/Uploader';
import CallList from './components/CallList';
import Sidebar from './components/Sidebar';
import './App.css';

const initialJobStatus = {
  busy: false,
  fileIndex: 0,
  totalFiles: 0,
  fileName: '',
  stage: null,
};

function jobProgressPercent({ fileIndex, totalFiles, stage }) {
  if (!totalFiles || !stage) return 0;
  const withinFile = stage === 'transcribe' ? 0.4 : 0.85;
  return Math.min(
    100,
    Math.round(((fileIndex - 1 + withinFile) / totalFiles) * 100)
  );
}

function newCallId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function persistCall(call) {
  const res = await fetch('/api/calls', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(call),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || 'Failed to save call');
  }
}

function callsBySessionOrder(calls, sessionRecentIds) {
  const map = new Map(calls.map((c) => [String(c.id), c]));
  return sessionRecentIds
    .map((id) => map.get(String(id)))
    .filter(Boolean);
}

function App() {
  const [calls, setCalls] = useState([]);
  const [sessionRecentIds, setSessionRecentIds] = useState([]);
  const [activeView, setActiveView] = useState('upload');
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [jobStatus, setJobStatus] = useState(initialJobStatus);

  const recentCalls = useMemo(
    () => callsBySessionOrder(calls, sessionRecentIds),
    [calls, sessionRecentIds]
  );

  useEffect(() => {
    let cancelled = false;
    fetch('/api/calls')
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setCalls((prev) => {
            const byId = new Map();
            data.forEach((c) => byId.set(String(c.id), c));
            prev.forEach((c) => {
              if (!byId.has(String(c.id))) byId.set(String(c.id), c);
            });
            return Array.from(byId.values()).sort(
              (a, b) =>
                (Date.parse(b.savedAt || b.uploadedAt || 0) || 0) -
                (Date.parse(a.savedAt || a.uploadedAt || 0) || 0)
            );
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load saved calls. Is the server running?');
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDeleteCall = useCallback(async (id) => {
    try {
      const res = await fetch(
        `/api/calls/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) throw new Error();
      setCalls((prev) =>
        prev.filter((c) => String(c.id) !== String(id))
      );
      setSessionRecentIds((prev) =>
        prev.filter((rid) => String(rid) !== String(id))
      );
    } catch {
      setError('Could not remove call from saved history');
    }
  }, []);

  const processFiles = async (wavFiles) => {
    if (!wavFiles.length) return;
    setError(null);

    for (let i = 0; i < wavFiles.length; i++) {
      const audioFile = wavFiles[i];
      setJobStatus({
        busy: true,
        fileIndex: i + 1,
        totalFiles: wavFiles.length,
        fileName: audioFile.name,
        stage: 'transcribe',
      });

      const formData = new FormData();
      formData.append('audio', audioFile);

      const transcribeRes = await fetch('/api/transcribe', {
        method: 'POST',
        body: formData,
      });
      const transcribeBody = await transcribeRes.json();
      if (!transcribeRes.ok) {
        setError(transcribeBody.error || 'Transcription failed');
        setJobStatus(initialJobStatus);
        return;
      }
      const { transcript } = transcribeBody;
      const storedAudioKey = transcribeBody.audioKey || null;

      setJobStatus((s) => ({
        ...s,
        stage: 'analyze',
      }));

      const analyzeRes = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript }),
      });
      const analysis = await analyzeRes.json();
      if (!analyzeRes.ok) {
        setError(analysis.error || 'Analysis failed');
        setJobStatus(initialJobStatus);
        return;
      }

      const id = newCallId();
      const uploadedAt = new Date().toLocaleString();
      const savedAt = new Date().toISOString();
      const record = {
        id,
        filename: audioFile.name,
        transcript,
        ...(storedAudioKey ? { audioKey: storedAudioKey } : {}),
        ...analysis,
        uploadedAt,
        savedAt,
      };

      try {
        await persistCall(record);
      } catch (e) {
        setError(e.message || 'Could not save call to history');
        setJobStatus(initialJobStatus);
        return;
      }

      setCalls((prev) => [
        record,
        ...prev.filter((c) => String(c.id) !== String(id)),
      ]);
      setSessionRecentIds((prev) => [id, ...prev]);
    }

    setJobStatus(initialJobStatus);
  };

  const progressPct = jobStatus.busy
    ? jobProgressPercent(jobStatus)
    : 0;

  return (
    <div className="app-shell">
      <Sidebar activeView={activeView} onNavigate={setActiveView} />

      <div className="app-main">
        {error && <div className="app-error">{error}</div>}
        {!historyLoaded && (
          <div className="app-loading">Loading call library…</div>
        )}

        {activeView === 'upload' && (
          <>
            <header className="page-header">
              <h1>Upload</h1>
              <p>
                Upload .wav files. Score automatically with Whisper and Claude.
                Each call is saved — browse everything in{' '}
                <button
                  type="button"
                  className="inline-link"
                  onClick={() => setActiveView('library')}
                >
                  Call Library
                </button>
                .
              </p>
            </header>

            <Uploader
              onProcessFiles={processFiles}
              jobStatus={jobStatus}
              ready={historyLoaded}
            />

            {jobStatus.busy && (
              <div className="processing-panel" aria-live="polite">
                <div className="processing-meta">
                  <span className="processing-count">
                    File {jobStatus.fileIndex} of {jobStatus.totalFiles}
                  </span>
                  {jobStatus.fileName && (
                    <span
                      className="processing-filename"
                      title={jobStatus.fileName}
                    >
                      {jobStatus.fileName}
                    </span>
                  )}
                </div>
                <div className="stage-steps">
                  <span
                    className={`stage-pill ${jobStatus.stage === 'transcribe' ? 'active' : ''} ${jobStatus.stage === 'analyze' ? 'done' : ''}`}
                  >
                    1 · Whisper
                  </span>
                  <span className="stage-arrow">→</span>
                  <span
                    className={`stage-pill ${jobStatus.stage === 'analyze' ? 'active' : ''}`}
                  >
                    2 · Claude
                  </span>
                </div>
                <p className="stage-label">
                  {jobStatus.stage === 'transcribe'
                    ? 'Transcribing audio…'
                    : 'Classifying & scoring call…'}
                </p>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="progress-pct">{progressPct}%</p>
              </div>
            )}

            {historyLoaded && (
              <section className="panel-section">
                <h2 className="panel-section-title">Recently uploaded</h2>
                <p className="panel-section-hint">
                  Calls from this browser session only. Full history lives in
                  Call Library.
                </p>
                <CallList
                  calls={recentCalls}
                  onDeleteCall={handleDeleteCall}
                  emptyMessage="No uploads in this session yet. Add a .wav above — results appear here and in Call Library."
                />
              </section>
            )}
          </>
        )}

        {activeView === 'library' && (
          <>
            <header className="page-header">
              <h1>Call Library</h1>
              <p>
                Every scored call stored on this machine. Use this list for
                review and historical context.
              </p>
            </header>
            {!historyLoaded ? (
              <div className="app-loading">Loading call library…</div>
            ) : (
              <CallList
                calls={calls}
                onDeleteCall={handleDeleteCall}
                emptyMessage="No calls saved yet. Upload audio from the Upload page."
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default App;
