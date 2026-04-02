import React, { useState } from 'react';
import { locationLabel } from '../locations';

function humanizeTag(tag) {
  const t = String(tag || '').replace(/_/g, ' ').trim();
  if (!t) return '';
  return t.replace(/\b\w/g, (m) => m.toUpperCase());
}

export default function CallDetail({ call, onDeleteCall }) {
  const excluded = call.should_score === false || call.review_priority === 'exclude';
  const [showMoreInfo, setShowMoreInfo] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const audioSrc = call.audioKey
    ? `/api/audio/${encodeURIComponent(call.audioKey)}`
    : null;

  return (
    <div className="call-detail">
      <p>
        <strong>Call type:</strong> {call.call_type}
      </p>
      <p>
        <strong>Location:</strong> {locationLabel(call.location)}
      </p>
      {call.short_title && String(call.short_title).trim() ? (
        <p>
          <strong>Title:</strong> {call.short_title}
        </p>
      ) : null}
      <p className="call-original-filename">
        <strong>Original file:</strong> {call.filename}
      </p>

      {audioSrc && (
        <div className="call-audio-block">
          <p className="call-audio-label">Recording</p>
          <audio
            className="call-audio-player"
            controls
            preload="metadata"
            src={audioSrc}
          >
            Your browser does not support audio playback.
          </audio>
        </div>
      )}

      {excluded ? (
        <p>
          <strong>Exclusion reason:</strong>{' '}
          {call.exclusion_reason || 'Not a scorable customer call.'}
        </p>
      ) : (
        <>
          {call.weekly_coaching_priorities?.length > 0 && (
            <div className="weekly-priorities">
              <h3 className="weekly-priorities-title">This week on the whiteboard</h3>
              <ul className="weekly-priorities-list">
                {call.weekly_coaching_priorities.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          {call.playbook_hints?.length > 0 && (
            <div className="playbook-hints">
              <h3 className="playbook-hints-title">AutoShopAIX playbook habits</h3>
              <p className="playbook-hints-intro">
                Concrete habits for the next call — aligned with your shop coaching
                playbook (not legal warranty copy).
              </p>
              <ul className="playbook-hints-list">
                {call.playbook_hints.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          {(call.script_fixes?.length > 0 || call.next_play_line) && (
            <div className="script-prescription">
              <h3 className="script-prescription-title">Next play — exact scripts</h3>
              <p className="script-prescription-intro">
                Memorize these lines for the next similar call. This is the
                prescription, not just the diagnosis.
              </p>
              {call.next_play_line ? (
                <div className="next-play-line">
                  <span className="next-play-label">Your next-call line</span>
                  <blockquote>{call.next_play_line}</blockquote>
                </div>
              ) : null}
              {call.script_fixes?.map((fix, i) => (
                <div key={i} className="script-fix-card">
                  <div className="script-fix-tag">
                    <span className="tag-chip tag-chip-friction">
                      {humanizeTag(fix.friction_tag)}
                    </span>
                  </div>
                  {fix.what_went_wrong ? (
                    <p className="script-fix-why">
                      <strong>What went wrong:</strong> {fix.what_went_wrong}
                    </p>
                  ) : null}
                  {fix.what_you_said ? (
                    <>
                      <p className="script-fix-label script-fix-label-muted">
                        What you said
                      </p>
                      <blockquote className="script-fix-what-you-said">
                        {fix.what_you_said}
                      </blockquote>
                    </>
                  ) : null}
                  <p className="script-fix-label">You should have said</p>
                  <blockquote className="script-fix-quote">
                    {fix.say_instead}
                  </blockquote>
                </div>
              ))}
            </div>
          )}

          <div className="transcript-header more-info-header">
            <p className="transcript-label">More info</p>
            <button
              type="button"
              className="transcript-toggle-btn"
              onClick={(e) => {
                e.stopPropagation();
                setShowMoreInfo((v) => !v);
              }}
              aria-expanded={showMoreInfo}
            >
              {showMoreInfo ? 'Hide' : 'Expand'}
            </button>
          </div>
          {showMoreInfo ? (
            <div className="more-info-body">
              {call.scoring_notes && (
                <p className="more-info-scoring-notes">
                  <strong>Scoring notes:</strong> {call.scoring_notes}
                </p>
              )}
              <p className="detail-scores-line">
                <strong>Performance:</strong> {call.performance_score ?? '—'}/95 ·{' '}
                <strong>Opportunity value:</strong> {call.opportunity_value ?? '—'}
                /100 · <strong>Review priority:</strong>{' '}
                {call.review_priority || '—'} ·{' '}
                <strong>Outcome:</strong> {call.call_outcome || '—'} ·{' '}
                <strong>Lost revenue risk:</strong> {call.lost_revenue_risk || '—'}
              </p>
              <p className="detail-flags">
                <strong>Appointment attempted:</strong>{' '}
                {call.appointment_attempted ? 'Yes' : 'No'} ·{' '}
                <strong>Committed:</strong> {call.appointment_committed ? 'Yes' : 'No'}{' '}
                · <strong>Callback path:</strong>{' '}
                {call.callback_path_exists ? 'Yes' : 'No'}
              </p>
              <div className="scores">
                <div>
                  Lead capture:{' '}
                  {call.performance_breakdown?.lead_capture ?? '—'}/25
                </div>
                <div>
                  Visit conversion:{' '}
                  {call.performance_breakdown?.visit_conversion ?? '—'}/30
                </div>
                <div>
                  Trust building:{' '}
                  {call.performance_breakdown?.trust_building ?? '—'}/20
                </div>
                <div>
                  Friction mgmt:{' '}
                  {call.performance_breakdown?.friction_management ?? '—'}/20
                </div>
              </div>
              {call.friction_tags?.length > 0 && (
                <div className="coaching friction-tags">
                  <strong>Friction Tags</strong>
                  <ul className="tag-cloud">
                    {call.friction_tags.map((tag, i) => (
                      <li key={i} className="tag-cloud-item">
                        <span className="tag-chip tag-chip-friction">
                          {humanizeTag(tag)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {call.trust_signals?.length > 0 && (
                <div className="coaching trust-signals">
                  <strong>Trust Signals</strong>
                  <ul className="tag-cloud">
                    {call.trust_signals.map((sig, i) => (
                      <li key={i} className="tag-cloud-item">
                        <span className="tag-chip tag-chip-trust">
                          {humanizeTag(sig)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : null}
        </>
      )}

      <div className="transcript-header">
        <p className="transcript-label">Transcript</p>
        <button
          type="button"
          className="transcript-toggle-btn"
          onClick={(e) => {
            e.stopPropagation();
            setShowTranscript((v) => !v);
          }}
          aria-expanded={showTranscript}
        >
          {showTranscript ? 'Hide' : 'Expand'}
        </button>
      </div>
      {showTranscript ? <p className="transcript">{call.transcript}</p> : null}

      {typeof onDeleteCall === 'function' && (
        <button
          type="button"
          className="btn-remove-call"
          onClick={(e) => {
            e.stopPropagation();
            if (
              window.confirm(
                'Remove this call from saved history on the server?'
              )
            ) {
              onDeleteCall(call.id);
            }
          }}
        >
          Remove from saved history
        </button>
      )}
    </div>
  );
}
