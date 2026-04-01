import React, { useRef } from 'react';

function wavOnly(fileList) {
  return Array.from(fileList || []).filter((f) =>
    f.name.toLowerCase().endsWith('.wav')
  );
}

export default function Uploader({ onProcessFiles, jobStatus }) {
  const inputRef = useRef(null);
  const busy = jobStatus?.busy;

  const runFiles = (fileList) => {
    const wav = wavOnly(fileList);
    if (!wav.length || busy) return;
    void onProcessFiles(wav);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    runFiles(e.dataTransfer.files);
  };

  return (
    <div
      className={`uploader ${busy ? 'uploader-busy' : ''}`}
      onClick={() => !busy && inputRef.current?.click()}
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
      role="button"
      tabIndex={busy ? -1 : 0}
      aria-busy={busy}
      onKeyDown={(e) => {
        if (busy) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
    >
      <p>
        {busy
          ? 'Processing… (see status below)'
          : 'Drag & drop .wav files here (or click to choose)'}
      </p>
      {!busy && (
        <p className="uploader-hint">You can select or drop multiple files</p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept=".wav,audio/wav"
        multiple
        disabled={busy}
        onChange={(e) => {
          runFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
