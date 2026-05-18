import React, { useState } from 'react';
import CallDetail from './CallDetail';
import { locationLabel } from '../locations';

const PRIORITY_COLORS = {
  urgent: '#b71c1c',
  high: '#f57c00',
  normal: '#1976d2',
  /** Strong advisor (perf ≥80); “low” review priority because little coaching needed */
  good: '#2e7d32',
  /** Weak lead / low opportunity; still “low” review queue priority */
  low: '#757575',
};

const SECTION_ORDER = ['urgent', 'high', 'normal', 'good', 'low'];

const SECTION_TITLES = {
  urgent: 'Urgent — weak performance, strong opportunity',
  high: 'High priority',
  normal: 'Normal',
  good: 'Good — advisor nailed it (high performance, low coaching need)',
  low: 'Low intent — weak lead or light follow-up',
};

function isExcludedCall(call) {
  if (call.should_score === false) return true;
  return (
    String(call.review_priority || '').toLowerCase().trim() === 'exclude'
  );
}

function listBucket(call) {
  if (isExcludedCall(call)) return 'normal';
  const p = (call.review_priority || 'normal').toLowerCase().trim();
  if (p === 'low') {
    const perf = Number(call.performance_score) || 0;
    if (perf >= 80) return 'good';
    return 'low';
  }
  if (['urgent', 'high', 'normal'].includes(p)) return p;
  return 'normal';
}

function rowBadgeLabel(bucket, call) {
  if (bucket === 'good') return 'Good';
  if (bucket === 'low') return 'Low priority';
  const p = (call.review_priority || 'normal').toLowerCase().trim();
  if (p === 'urgent') return 'Urgent';
  if (p === 'high') return 'High';
  if (p === 'normal') return 'Normal';
  return (call.review_priority || 'normal').replace(/^\w/, (c) => c.toUpperCase());
}

export default function CallList({
  calls,
  onDeleteCall,
  emptyMessage,
  showLocationBadge = false,
}) {
  const [expandedKey, setExpandedKey] = useState(null);

  const visibleCalls = calls.filter((c) => !isExcludedCall(c));

  const bySection = SECTION_ORDER.reduce((acc, key) => {
    acc[key] = visibleCalls.filter((c) => listBucket(c) === key);
    return acc;
  }, {});

  const renderCallRow = (call) => {
    const bucket = listBucket(call);
    const color = PRIORITY_COLORS[bucket] || PRIORITY_COLORS.normal;
    const badge = rowBadgeLabel(bucket, call);

    const rowKey = String(call.id);

    return (
      <div
        key={rowKey}
        className="call-row"
        style={{ borderLeft: `4px solid ${color}` }}
        onClick={() =>
          setExpandedKey(expandedKey === rowKey ? null : rowKey)
        }
      >
        <div className="call-summary">
          <strong
            className="call-title-main"
            title={call.filename ? `File: ${call.filename}` : undefined}
          >
            {(call.short_title && String(call.short_title).trim()) ||
              call.filename}
          </strong>
          {showLocationBadge && (
            <span className="location-pill" title="Shop">
              {locationLabel(call.location)}
            </span>
          )}
          <span
            className="tier-badge"
            style={{ backgroundColor: color }}
            title={
              bucket === 'good'
                ? 'High advisor performance (80+). Low review priority — coaching need is minimal.'
                : bucket === 'low'
                  ? 'Low review priority: weaker opportunity or not the “crushed it” performance band.'
                  : undefined
            }
          >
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

        {expandedKey === rowKey && (
          <CallDetail call={call} onDeleteCall={onDeleteCall} />
        )}
      </div>
    );
  };

  if (!visibleCalls.length) {
    return (
      <div className="call-list">
        <p className="call-list-empty">
          {emptyMessage ||
            'No saved calls yet. Upload a .wav file to score and store it here.'}
        </p>
      </div>
    );
  }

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
