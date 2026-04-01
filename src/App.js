import React, { useState } from 'react';
import Uploader from './components/Uploader';
import CallList from './components/CallList';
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

function App() {
  const [calls, setCalls] = useState([]);
  const [error, setError] = useState(null);
  const [jobStatus, setJobStatus] = useState(initialJobStatus);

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

      setCalls((prev) => [
        {
          id: Date.now() + i,
          filename: audioFile.name,
          transcript,
          ...analysis,
          uploadedAt: new Date().toLocaleString(),
        },
        ...prev,
      ]);
    }

    setJobStatus(initialJobStatus);
  };

  const progressPct = jobStatus.busy
    ? jobProgressPercent(jobStatus)
    : 0;

  return (
    <div className="App">
      <header>
        <h1>Call Triage System</h1>
        <p>Upload .wav files. Score automatically. Focus on Tier 1.</p>
      </header>
      {error && <div className="app-error">{error}</div>}
      <Uploader onProcessFiles={processFiles} jobStatus={jobStatus} />
      {jobStatus.busy && (
        <div className="processing-panel" aria-live="polite">
          <div className="processing-meta">
            <span className="processing-count">
              File {jobStatus.fileIndex} of {jobStatus.totalFiles}
            </span>
            {jobStatus.fileName && (
              <span className="processing-filename" title={jobStatus.fileName}>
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
      <CallList calls={calls} />
    </div>
  );
}

export default App;
