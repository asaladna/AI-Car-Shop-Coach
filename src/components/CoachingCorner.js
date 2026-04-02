import React, { useEffect, useState } from 'react';
import { LOCATION_FILTER_ALL, locationLabel } from '../locations';

const emptyPayload = {
  scriptOfTheWeek: '',
  alternateScript: '',
  lastNextPlayLine: null,
  drillLine: null,
  theme: '',
  headline: '',
  topFrictionTag: null,
  topFrictionCount: 0,
  scoredCallCount: 0,
  scriptSource: 'default',
  reinforcement: [],
};

export default function CoachingCorner({ locationFilter }) {
  const [data, setData] = useState(emptyPayload);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const q =
      locationFilter === LOCATION_FILTER_ALL
        ? ''
        : `?location=${encodeURIComponent(locationFilter)}`;
    setLoading(true);
    setFetchError(null);
    fetch(`/api/coaching-corner${q}`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (json && typeof json === 'object' && !json.error) {
          setData({ ...emptyPayload, ...json });
        } else {
          setFetchError(json?.error || 'Could not load coaching corner');
        }
      })
      .catch(() => {
        if (!cancelled) setFetchError('Could not load coaching corner');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locationFilter]);

  const locNote =
    locationFilter === LOCATION_FILTER_ALL
      ? 'All locations'
      : locationLabel(locationFilter);

  return (
    <div className="coaching-corner">
      <header className="coaching-corner-header">
        <p className="coaching-corner-eyebrow">Coaching corner</p>
        <h1 className="coaching-corner-title">War room · today&apos;s huddle</h1>
        <p className="coaching-corner-sub">
          Here&apos;s what to fix and say — not a spreadsheet. Scoped:{' '}
          <strong>{locNote}</strong>.
        </p>
      </header>

      {fetchError && (
        <div className="coaching-corner-error" role="alert">
          {fetchError}
        </div>
      )}

      {loading && !fetchError && (
        <div className="coaching-corner-loading">Building your game plan…</div>
      )}

      {!loading && !fetchError && (
        <>
          <section className="coaching-war-panel" aria-labelledby="script-week-heading">
            <div className="coaching-war-banner">
              <span className="coaching-war-kicker">Script of the week</span>
              <span className="coaching-war-fire" aria-hidden>
                🔥
              </span>
            </div>
            <h2 id="script-week-heading" className="coaching-war-headline">
              {data.headline}
            </h2>
            <p className="coaching-war-theme">{data.theme}</p>
            <blockquote className="coaching-script-quote">
              “{data.scriptOfTheWeek}”
            </blockquote>
            <p className="coaching-war-meta">
              {data.scoredCallCount === 0
                ? 'No scored calls in this filter yet — default script until you upload.'
                : data.topFrictionTag
                  ? `Trend: “${data.topFrictionTag.replace(/_/g, ' ')}” on ${data.topFrictionCount} call${data.topFrictionCount === 1 ? '' : 's'}.`
                  : `Based on ${data.scoredCallCount} scored call${data.scoredCallCount === 1 ? '' : 's'}.`}
              {data.scriptSource === 'from_your_calls' && (
                <span className="coaching-source-pill">From your call fixes</span>
              )}
              {data.scriptSource === 'playbook' && (
                <span className="coaching-source-pill">Playbook line</span>
              )}
            </p>
          </section>

          {(data.alternateScript || data.lastNextPlayLine) && (
            <section className="coaching-alt-grid" aria-label="More lines to run">
              {data.alternateScript && (
                <div className="coaching-alt-card">
                  <h3 className="coaching-alt-title">Also rotate this</h3>
                  <p className="coaching-alt-body">“{data.alternateScript}”</p>
                </div>
              )}
              {data.lastNextPlayLine &&
                data.lastNextPlayLine !== data.scriptOfTheWeek &&
                data.lastNextPlayLine !== data.alternateScript && (
                  <div className="coaching-alt-card coaching-alt-card-fresh">
                    <h3 className="coaching-alt-title">Fresh from last call</h3>
                    <p className="coaching-alt-body">
                      “{data.lastNextPlayLine}”
                    </p>
                  </div>
                )}
            </section>
          )}

          {data.drillLine && (
            <section className="coaching-drill" aria-label="Drill line">
              <h3 className="coaching-drill-title">One drill for the floor</h3>
              <p className="coaching-drill-line">{data.drillLine}</p>
            </section>
          )}

          <section className="coaching-reinforce" aria-label="Principles">
            <h3 className="coaching-reinforce-title">This reinforces</h3>
            <ul className="coaching-reinforce-list">
              {(data.reinforcement || []).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>

          <footer className="coaching-corner-foot">
            {data.scoredCallCount > 0
              ? `Powered by ${data.scoredCallCount} scored call${data.scoredCallCount === 1 ? '' : 's'} in this filter.`
              : 'Upload and score calls — this board fills from real friction trends.'}
          </footer>
        </>
      )}
    </div>
  );
}
