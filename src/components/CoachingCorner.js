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
  playbookHintSpotlight: null,
  playbookPanels: null,
  objectionFocus: null,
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

          {data.playbookHintSpotlight && (
            <section
              className="coaching-playbook-spotlight"
              aria-label="Playbook spotlight from your calls"
            >
              <h3 className="coaching-playbook-spotlight-title">
                Playbook spotlight
              </h3>
              <p className="coaching-playbook-spotlight-body">
                {data.playbookHintSpotlight}
              </p>
              <p className="coaching-playbook-spotlight-meta">
                Pulled from a recent scored call in this filter — refresh the page
                for another random hint.
              </p>
            </section>
          )}

          {data.objectionFocus && data.objectionFocus.core_points?.length > 0 && (
            <section
              className="coaching-objection-card"
              aria-label="Objection playbook"
            >
              <h3 className="coaching-objection-title">
                Objection lane · {data.objectionFocus.label}
              </h3>
              <p className="coaching-objection-sub">
                Mapped from your top friction trend. Run these on the floor.
              </p>
              <ul className="coaching-objection-bullets">
                {data.objectionFocus.core_points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
              {data.objectionFocus.optional_questions?.length > 0 && (
                <div className="coaching-objection-questions">
                  <span className="coaching-objection-qlabel">Try asking</span>
                  <ul>
                    {data.objectionFocus.optional_questions.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
              {data.objectionFocus.value_stack?.length > 0 && (
                <div className="coaching-value-stack">
                  <span className="coaching-objection-qlabel">Value stack</span>
                  <ul>
                    {data.objectionFocus.value_stack.map((v) => (
                      <li key={v}>{v}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {data.playbookPanels?.isoCheckpoints?.length > 0 && (
            <section className="coaching-playbook-frames" aria-label="ISO PMI Maintenance frames">
              <h3 className="coaching-frames-title">AutoShopAIX checkpoints</h3>
              <p className="coaching-frames-intro">
                {data.playbookPanels.playbookName}
                {data.playbookPanels.playbookVersion
                  ? ` · v${data.playbookPanels.playbookVersion}`
                  : ''}
                . Use as a huddle cheat sheet — not legal copy; follow Auto Shop
                Answers for exact warranty and program wording.
              </p>
              {data.playbookPanels.greatNewsRule ? (
                <div className="coaching-great-news-box">
                  <strong>Great news rule</strong>
                  <p>{data.playbookPanels.greatNewsRule}</p>
                </div>
              ) : null}
              <details className="coaching-frame-details">
                <summary>ISO · first base</summary>
                <ol>
                  {data.playbookPanels.isoCheckpoints.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ol>
              </details>
              <details className="coaching-frame-details">
                <summary>PMI · second base</summary>
                <ol>
                  {data.playbookPanels.pmiCheckpoints.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ol>
              </details>
              <details className="coaching-frame-details">
                <summary>Maintenance · third base</summary>
                <ol>
                  {data.playbookPanels.maintenanceCheckpoints.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ol>
              </details>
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
