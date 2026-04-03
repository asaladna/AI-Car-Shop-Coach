import React, { useCallback, useMemo, useState } from 'react';

const GUIDE_URL = `${process.env.PUBLIC_URL || ''}/guides/autoshop-sales-training-guide.md`;

function splitIntoSections(markdown) {
  const text = String(markdown || '').trim();
  if (!text) return [];
  const parts = text.split(/\n(?=## )/);
  return parts.map((raw, i) => {
    const block = raw.trim();
    const lines = block.split('\n');
    const first = lines[0] || '';
    const title = first.replace(/^#+\s*/, '').trim() || `Section ${i + 1}`;
    const body = lines.slice(1).join('\n').trim();
    return {
      id: `${i}-${title.slice(0, 24).replace(/\s+/g, '-')}`,
      title,
      body,
    };
  });
}

export default function SalesTrainingGuidePanel() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [raw, setRaw] = useState(null);

  const sections = useMemo(() => splitIntoSections(raw), [raw]);

  const loadGuide = useCallback(() => {
    if (raw != null) return;
    setLoading(true);
    setError(null);
    fetch(GUIDE_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`Could not load guide (${r.status})`);
        return r.text();
      })
      .then((t) => setRaw(t))
      .catch((e) => setError(e.message || 'Failed to load'))
      .finally(() => setLoading(false));
  }, [raw]);

  const openViewer = () => {
    setOpen(true);
    loadGuide();
  };

  const closeViewer = () => setOpen(false);

  return (
    <>
      <section
        className="coaching-sales-guide-card"
        aria-labelledby="sales-guide-heading"
      >
        <div className="coaching-sales-guide-inner">
          <div>
            <p className="coaching-sales-guide-kicker">Auto Shop Answers</p>
            <h2 id="sales-guide-heading" className="coaching-sales-guide-title">
              Sales training guide
            </h2>
            <p className="coaching-sales-guide-desc">
              Full ISO / PMI / maintenance scripts, objections, and manager
              callbacks — interactive sections or download the markdown file.
            </p>
            <p className="coaching-sales-guide-legal">
              Proprietary &amp; confidential — for internal training use only.
            </p>
          </div>
          <div className="coaching-sales-guide-actions">
            <button
              type="button"
              className="coaching-sales-guide-btn coaching-sales-guide-btn-primary"
              onClick={openViewer}
            >
              Open interactive viewer
            </button>
            <a
              className="coaching-sales-guide-btn coaching-sales-guide-btn-secondary"
              href={GUIDE_URL}
              download="autoshop-sales-training-guide.md"
            >
              Download .md
            </a>
          </div>
        </div>
      </section>

      {open && (
        <div
          className="coaching-sales-guide-modal-root"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sales-guide-modal-title"
        >
          <button
            type="button"
            className="coaching-sales-guide-modal-backdrop"
            aria-label="Close guide"
            onClick={closeViewer}
          />
          <div className="coaching-sales-guide-modal">
            <header className="coaching-sales-guide-modal-head">
              <div>
                <h2 id="sales-guide-modal-title">Sales training guide</h2>
                <p className="coaching-sales-guide-modal-sub">
                  Expand a section — scroll to read. Same content as the download.
                </p>
              </div>
              <div className="coaching-sales-guide-modal-head-actions">
                <a
                  className="coaching-sales-guide-btn coaching-sales-guide-btn-secondary coaching-sales-guide-btn-small"
                  href={GUIDE_URL}
                  download="autoshop-sales-training-guide.md"
                >
                  Download
                </a>
                <button
                  type="button"
                  className="coaching-sales-guide-btn coaching-sales-guide-btn-ghost coaching-sales-guide-btn-small"
                  onClick={closeViewer}
                >
                  Close
                </button>
              </div>
            </header>
            <div className="coaching-sales-guide-modal-body">
              {loading && (
                <p className="coaching-sales-guide-modal-status">Loading…</p>
              )}
              {error && (
                <p className="coaching-sales-guide-modal-error" role="alert">
                  {error}
                </p>
              )}
              {!loading && !error && sections.length > 0 && (
                <div className="coaching-sales-guide-accordions">
                  {sections.map((s) => (
                    <details
                      key={s.id}
                      className="coaching-sales-guide-details"
                    >
                      <summary className="coaching-sales-guide-summary">
                        {s.title}
                      </summary>
                      <pre className="coaching-sales-guide-pre">{s.body}</pre>
                    </details>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
