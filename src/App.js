import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Uploader from './components/Uploader';
import CallList from './components/CallList';
import CoachingCorner from './components/CoachingCorner';
import PracticeCoach from './components/PracticeCoach';
import Sidebar from './components/Sidebar';
import {
  LOCATION_FILTER_ALL,
  filterCallsByLocation,
  loadStoredLocationFilter,
  loadStoredUploadLocation,
  persistLocationFilter,
  persistUploadLocation,
  locationLabel,
} from './locations';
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

function isExcludedCallRecord(call) {
  if (!call || call.should_score === false) return true;
  return (
    String(call.review_priority || '').toLowerCase().trim() === 'exclude'
  );
}

function App() {
  const [calls, setCalls] = useState([]);
  const [sessionRecentIds, setSessionRecentIds] = useState([]);
  const [activeView, setActiveView] = useState('upload');
  const [locationFilter, setLocationFilter] = useState(loadStoredLocationFilter);
  const [uploadLocation, setUploadLocation] = useState(loadStoredUploadLocation);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [jobStatus, setJobStatus] = useState(initialJobStatus);

  useEffect(() => {
    persistLocationFilter(locationFilter);
  }, [locationFilter]);

  useEffect(() => {
    persistUploadLocation(uploadLocation);
  }, [uploadLocation]);

  const effectiveUploadLocation =
    locationFilter === LOCATION_FILTER_ALL
      ? uploadLocation
      : locationFilter;

  const filteredLibraryCalls = useMemo(
    () => filterCallsByLocation(calls, locationFilter),
    [calls, locationFilter]
  );

  const recentCalls = useMemo(
    () =>
      filterCallsByLocation(
        callsBySessionOrder(calls, sessionRecentIds),
        locationFilter
      ),
    [calls, sessionRecentIds, locationFilter]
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
              if (isExcludedCallRecord(c)) return;
              if (!byId.has(String(c.id))) byId.set(String(c.id), c);
            });
            return Array.from(byId.values())
              .filter((c) => !isExcludedCallRecord(c))
              .sort(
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

    const skipped = [];
    let savedCount = 0;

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
      let transcribeBody = {};
      try {
        transcribeBody = await transcribeRes.json();
      } catch {
        transcribeBody = {};
      }

      if (!transcribeRes.ok) {
        const msg = transcribeBody.error || 'Transcription failed';
        if (transcribeRes.status === 400) {
          skipped.push(`${audioFile.name} — ${msg}`);
          continue;
        }
        setError(msg);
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
      let analysis = {};
      try {
        analysis = await analyzeRes.json();
      } catch {
        analysis = {};
      }

      if (!analyzeRes.ok) {
        const msg = analysis.error || 'Analysis failed';
        if (analyzeRes.status === 400) {
          skipped.push(`${audioFile.name} — ${msg}`);
          continue;
        }
        setError(msg);
        setJobStatus(initialJobStatus);
        return;
      }

      const excluded =
        analysis.should_score === false ||
        String(analysis.review_priority || '')
          .toLowerCase()
          .trim() === 'exclude';

      if (excluded) {
        const reason =
          analysis.exclusion_reason ||
          'Not a scorable customer call (vendor, spam, or other).';
        skipped.push(`${audioFile.name} — ${reason}`);
        continue;
      }

      const id = newCallId();
      const uploadedAt = new Date().toLocaleString();
      const savedAt = new Date().toISOString();
      const record = {
        id,
        filename: audioFile.name,
        location: effectiveUploadLocation,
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

      savedCount += 1;
      setCalls((prev) => [
        record,
        ...prev.filter((c) => String(c.id) !== String(id)),
      ]);
      setSessionRecentIds((prev) => [id, ...prev]);
    }

    setJobStatus(initialJobStatus);

    if (skipped.length && savedCount > 0) {
      setError(
        `Saved ${savedCount} · skipped ${skipped.length}: ${skipped.join(' · ')}`
      );
    } else if (skipped.length) {
      setError(`Skipped ${skipped.length} file(s): ${skipped.join(' · ')}`);
    } else {
      setError(null);
    }
  };

  const progressPct = jobStatus.busy
    ? jobProgressPercent(jobStatus)
    : 0;

  return (
    <div className="app-shell">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        locationFilter={locationFilter}
        onLocationFilterChange={setLocationFilter}
      />

      <div className="app-main">
        {error && <div className="app-error">{error}</div>}
        {!historyLoaded && activeView !== 'practice' && (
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

            {locationFilter === LOCATION_FILTER_ALL && (
              <div className="upload-location-bar">
                <label htmlFor="upload-location-select">
                  Tag new uploads as
                </label>
                <select
                  id="upload-location-select"
                  className="upload-location-select"
                  value={uploadLocation}
                  onChange={(e) => setUploadLocation(e.target.value)}
                >
                  <option value="alpharetta">Alpharetta</option>
                  <option value="sandy_springs">Sandy Springs</option>
                </select>
              </div>
            )}

            {locationFilter !== LOCATION_FILTER_ALL && (
              <p className="upload-location-fixed">
                New uploads are tagged{' '}
                <strong>{locationLabel(locationFilter)}</strong>.
              </p>
            )}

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
                  {locationFilter !== LOCATION_FILTER_ALL &&
                    ` Filtered: ${locationLabel(locationFilter)}.`}
                </p>
                <CallList
                  calls={recentCalls}
                  onDeleteCall={handleDeleteCall}
                  showLocationBadge={locationFilter === LOCATION_FILTER_ALL}
                  emptyMessage={
                    locationFilter === LOCATION_FILTER_ALL
                      ? 'No uploads in this session yet. Add a .wav above — results appear here and in Call Library.'
                      : `No uploads in this session for ${locationLabel(locationFilter)}. Switch location or upload a .wav.`
                  }
                />
              </section>
            )}
          </>
        )}

        {activeView === 'coaching' && (
          <CoachingCorner locationFilter={locationFilter} />
        )}

        {activeView === 'practice' && <PracticeCoach />}

        {activeView === 'library' && (
          <>
            <header className="page-header">
              <h1>Call Library</h1>
              <p>
                Every scored call stored on this machine. Use this list for
                review and historical context.
                {locationFilter === LOCATION_FILTER_ALL
                  ? ' Unassigned (legacy) calls only appear when viewing All locations.'
                  : ` Showing ${locationLabel(locationFilter)} only.`}
              </p>
            </header>
            {!historyLoaded ? (
              <div className="app-loading">Loading call library…</div>
            ) : (
              <CallList
                calls={filteredLibraryCalls}
                onDeleteCall={handleDeleteCall}
                showLocationBadge={locationFilter === LOCATION_FILTER_ALL}
                emptyMessage={
                  locationFilter === LOCATION_FILTER_ALL
                    ? 'No calls saved yet. Upload audio from the Upload page.'
                    : `No calls saved for ${locationLabel(locationFilter)}. Switch to All or upload with this location selected.`
                }
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default App;
