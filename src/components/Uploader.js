import React, { useRef } from 'react';

function wavOnly(fileList) {
  return Array.from(fileList || []).filter((f) =>
    f.name.toLowerCase().endsWith('.wav')
  );
}

export default function Uploader({ onProcessFiles, jobStatus, ready = true }) {
  const inputRef = useRef(null);
  const busy = jobStatus?.busy;
  const canUse = ready && !busy;

  const runFiles = (fileList) => {
    const wav = wavOnly(fileList);
    if (!wav.length || !canUse) return;
    void onProcessFiles(wav);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    runFiles(e.dataTransfer.files);
  };

  return (
    <div
      className={`uploader ${busy || !ready ? 'uploader-busy' : ''}`}
      onClick={() => canUse && inputRef.current?.click()}
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
      role="button"
      tabIndex={canUse ? 0 : -1}
      aria-busy={busy}
      onKeyDown={(e) => {
        if (!canUse) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
    >
      <p>
        {!ready
          ? 'Loading saved library…'
          : busy
            ? 'Processing… (see status below)'
            : 'Drag & drop .wav files here (or click to choose)'}
      </p>
      {ready && !busy && (
        <p className="uploader-hint">You can select or drop multiple files</p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept=".wav,audio/wav"
        multiple
        disabled={!canUse}
        onChange={(e) => {
          runFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
