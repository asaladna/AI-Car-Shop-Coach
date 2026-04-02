import React from 'react';

export default function CallDetail({ call, onDeleteCall }) {
  const excluded = call.should_score === false || call.review_priority === 'exclude';

  return (
    <div className="call-detail">
      <p>
        <strong>Call type:</strong> {call.call_type}
      </p>

      {excluded ? (
        <p>
          <strong>Exclusion reason:</strong>{' '}
          {call.exclusion_reason || 'Not a scorable customer call.'}
        </p>
      ) : (
        <>
          {call.scoring_notes && (
            <p>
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
              <strong>Friction tags:</strong>
              <ul>
                {call.friction_tags.map((tag, i) => (
                  <li key={i}>
                    <code>{tag}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {call.trust_signals?.length > 0 && (
            <div className="coaching trust-signals">
              <strong>Trust signals:</strong>
              <ul>
                {call.trust_signals.map((sig, i) => (
                  <li key={i}>
                    <code>{sig}</code>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <p className="transcript-label">Transcript:</p>
      <p className="transcript">{call.transcript}</p>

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
