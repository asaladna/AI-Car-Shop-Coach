import React, { useEffect, useState } from 'react';
import { LOCATION_FILTER_ALL, locationLabel } from '../locations';
import {
  FULL_ANYTIME_PRESENTATION_SCRIPT,
  INTERRUPT_CONTROL_SCRIPT,
  INTERRUPT_PLAYBOOK_STEPS,
  LEVEL_TWO_PUSH_LINE,
  MUST_MASTER_LINES,
  NON_NEGOTIABLE_RULES,
  POST_CALL_SCORECARD,
  SALES_FLOW_BEATS,
  STATIC_DAILY_REPS,
  WHY_IT_WORKS_BLURBS,
} from '../coachingNinjaSkim';
import {
  ISO_CHEAT_FLOW,
  ISO_CHEAT_RULES,
  ISO_CHEAT_SECTIONS,
  ISO_CHEAT_SUBTITLE,
  ISO_CHEAT_TITLE,
} from '../isoCheatSheet';
import SalesTrainingGuidePanel from './SalesTrainingGuidePanel';

function IsoCheatSheetCard() {
  return (
    <section
      className="coaching-iso-cheat"
      aria-labelledby="iso-cheat-heading"
    >
      <header className="coaching-iso-cheat-head">
        <div className="coaching-iso-cheat-brand" aria-hidden>
          ISO
        </div>
        <div>
          <p className="coaching-iso-cheat-kicker">One-card cheat sheet</p>
          <h2 id="iso-cheat-heading" className="coaching-iso-cheat-title">
            {ISO_CHEAT_TITLE}
          </h2>
          <p className="coaching-iso-cheat-sub">{ISO_CHEAT_SUBTITLE}</p>
        </div>
      </header>

      <div className="coaching-iso-cheat-body">
        {ISO_CHEAT_SECTIONS.map((block, i) => (
          <div key={block.id} className="coaching-iso-block">
            <div className="coaching-iso-block-head">
              <span className="coaching-iso-step">{i + 1}</span>
              <span className="coaching-iso-icon" aria-hidden>
                {block.icon}
              </span>
              <h3 className="coaching-iso-block-title">{block.title}</h3>
            </div>
            <div className="coaching-iso-lines">
              {block.lines.map((line) => (
                <p key={line} className="coaching-iso-line">
                  {line}
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>

      <footer className="coaching-iso-remember">
        <h3 className="coaching-iso-remember-title">Remember this</h3>
        <p className="coaching-iso-flow">
          <strong>Flow:</strong> {ISO_CHEAT_FLOW}
        </p>
        <p className="coaching-iso-rules-label">
          <strong>Rules</strong>
        </p>
        <ul className="coaching-iso-rules">
          {ISO_CHEAT_RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </footer>
    </section>
  );
}

function SalesNinjaSkim() {
  return (
    <section className="coaching-ninja-skim" aria-labelledby="ninja-skim-heading">
      <div className="coaching-ninja-skim-head">
        <p className="coaching-ninja-kicker">Skim this first</p>
        <h2 id="ninja-skim-heading" className="coaching-ninja-title">
          Same fight every time — easy to run
        </h2>
        <p className="coaching-ninja-lede">
          Control &quot;what is it?&quot; and &quot;how much?&quot; with a fixed order. Memorize the
          two lines below — then use the flow on every presentation.
        </p>
      </div>

      <div className="coaching-ninja-master-lines">
        {MUST_MASTER_LINES.map((item) => (
          <div key={item.label} className="coaching-ninja-line-card">
            <span className="coaching-ninja-line-label">{item.label}</span>
            <p className="coaching-ninja-line-text">{item.line}</p>
          </div>
        ))}
      </div>

      <div className="coaching-ninja-two-col">
        <div className="coaching-ninja-col">
          <h3 className="coaching-ninja-h3">Sales flow (memorize the map)</h3>
          <ol className="coaching-ninja-ol">
            {SALES_FLOW_BEATS.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ol>
        </div>
        <div className="coaching-ninja-col">
          <h3 className="coaching-ninja-h3">Non-negotiable rules</h3>
          <ul className="coaching-ninja-ul">
            {NON_NEGOTIABLE_RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="coaching-ninja-why">
        <h3 className="coaching-ninja-h3">What they&apos;re really asking</h3>
        <div className="coaching-ninja-why-grid">
          <div>
            <strong className="coaching-ninja-why-q">“What is it?”</strong>
            <p>{WHY_IT_WORKS_BLURBS.whatIsIt}</p>
          </div>
          <div>
            <strong className="coaching-ninja-why-q">“How much?”</strong>
            <p>{WHY_IT_WORKS_BLURBS.howMuch}</p>
          </div>
        </div>
      </div>

      <div className="coaching-ninja-interrupt">
        <h3 className="coaching-ninja-h3">If they interrupt with “how much?”</h3>
        <ol className="coaching-ninja-ol coaching-ninja-ol-tight">
          {INTERRUPT_PLAYBOOK_STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="coaching-ninja-level2">
          <span className="coaching-ninja-level2-tag">If they push again</span>
          {LEVEL_TWO_PUSH_LINE}
        </p>
      </div>

      <div className="coaching-ninja-reps">
        <h3 className="coaching-ninja-h3">Daily rep (say out loud 5×)</h3>
        <ul className="coaching-ninja-ul">
          {STATIC_DAILY_REPS.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>

      <div className="coaching-ninja-scorecard">
        <h3 className="coaching-ninja-h3">Post-call score (yes / no)</h3>
        <ul className="coaching-ninja-score-list">
          {POST_CALL_SCORECARD.map((q) => (
            <li key={q}>
              <label className="coaching-ninja-score-label">
                <input type="checkbox" name="coaching-score" />
                <span>{q}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>

      <details className="coaching-ninja-details">
        <summary>Full anytime presentation (ISO script)</summary>
        <pre className="coaching-ninja-script">{FULL_ANYTIME_PRESENTATION_SCRIPT}</pre>
        <p className="coaching-ninja-script-note">
          Use your shop&apos;s exact warranty and program wording where it differs.
        </p>
      </details>

      <details className="coaching-ninja-details">
        <summary>Interrupt-control version (full script)</summary>
        <pre className="coaching-ninja-script">{INTERRUPT_CONTROL_SCRIPT}</pre>
        <p className="coaching-ninja-script-note">
          Use your shop&apos;s exact warranty and program wording where it differs.
        </p>
      </details>
    </section>
  );
}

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
          Skim the flow + ISO card below, then today&apos;s weapon. Scoped:{' '}
          <strong>{locNote}</strong>.
        </p>
      </header>

      <SalesNinjaSkim />
      <IsoCheatSheetCard />
      <SalesTrainingGuidePanel />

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
              <span className="coaching-war-kicker">This week&apos;s weapon</span>
              <span className="coaching-war-fire" aria-hidden>
                🔥
              </span>
            </div>
            <p className="coaching-war-tagline">
              The single biggest thing you can improve — one focus, one script.
            </p>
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
              <h3 className="coaching-drill-title">Daily rep · from your calls</h3>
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
                Objection kill shot · {data.objectionFocus.label}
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
            <section className="coaching-playbook-frames" aria-label="Study resources">
              <h3 className="coaching-frames-title">Study resources</h3>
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
