import React, { useState } from 'react';
import CallDetail from './CallDetail';

const PRIORITY_COLORS = {
  urgent: '#b71c1c',
  high: '#f57c00',
  normal: '#1976d2',
  low: '#757575',
  exclude: '#bdbdbd',
};

const SECTION_ORDER = ['urgent', 'high', 'normal', 'low', 'exclude'];

const SECTION_TITLES = {
  urgent: 'Urgent — weak performance, strong opportunity',
  high: 'High priority',
  normal: 'Normal',
  low: 'Low priority',
  exclude: 'Excluded (vendor / spam / other)',
};

function listBucket(call) {
  if (call.should_score === false || call.review_priority === 'exclude') {
    return 'exclude';
  }
  const p = (call.review_priority || 'normal').toLowerCase().trim();
  if (SECTION_ORDER.includes(p) && p !== 'exclude') return p;
  return 'normal';
}

export default function CallList({ calls }) {
  const [expandedId, setExpandedId] = useState(null);

  const bySection = SECTION_ORDER.reduce((acc, key) => {
    acc[key] = calls.filter((c) => listBucket(c) === key);
    return acc;
  }, {});

  const renderCallRow = (call) => {
    const bucket = listBucket(call);
    const color = PRIORITY_COLORS[bucket] || PRIORITY_COLORS.normal;
    const badge =
      bucket === 'exclude'
        ? 'Excluded'
        : (call.review_priority || 'normal').replace(/^\w/, (c) =>
            c.toUpperCase()
          );

    return (
      <div
        key={call.id}
        className="call-row"
        style={{ borderLeft: `4px solid ${color}` }}
        onClick={() => setExpandedId(expandedId === call.id ? null : call.id)}
      >
        <div className="call-summary">
          <strong>{call.filename}</strong>
          <span className="tier-badge" style={{ backgroundColor: color }}>
            {badge}
          </span>
          {call.should_score !== false ? (
            <span className="score">
              Perf {call.performance_score ?? '—'}/95 · Opp{' '}
              {call.opportunity_value ?? '—'}/100
            </span>
          ) : (
            <span className="score muted">—</span>
          )}
          <span className="date">{call.uploadedAt}</span>
        </div>

        {expandedId === call.id && <CallDetail call={call} />}
      </div>
    );
  };

  return (
    <div className="call-list">
      {SECTION_ORDER.map((key) => {
        const rows = bySection[key];
        if (!rows.length) return null;
        return (
          <section key={key}>
            <h2>{SECTION_TITLES[key]}</h2>
            {rows.map(renderCallRow)}
          </section>
        );
      })}
    </div>
  );
}
