import React from 'react';
import {
  LOCATIONS,
  LOCATION_FILTER_ALL,
  locationLabel,
} from '../locations';

export default function Sidebar({
  activeView,
  onNavigate,
  locationFilter,
  onLocationFilterChange,
}) {
  return (
    <aside className="app-sidebar" aria-label="Main navigation">
      <div className="sidebar-brand">
        <span className="sidebar-logo">◆</span>
        <div>
          <div className="sidebar-title">Call Triage</div>
          <div className="sidebar-sub">Service advisor scoring</div>
        </div>
      </div>

      <div className="sidebar-location">
        <div className="sidebar-location-label">Location</div>
        <div
          className="location-segmented"
          role="group"
          aria-label="Filter by shop"
        >
          <button
            type="button"
            className={`location-seg ${locationFilter === LOCATION_FILTER_ALL ? 'active' : ''}`}
            onClick={() => onLocationFilterChange(LOCATION_FILTER_ALL)}
          >
            All
          </button>
          {LOCATIONS.map((loc) => (
            <button
              key={loc.id}
              type="button"
              className={`location-seg ${locationFilter === loc.id ? 'active' : ''}`}
              onClick={() => onLocationFilterChange(loc.id)}
              title={loc.label}
            >
              {loc.label}
            </button>
          ))}
        </div>
        <p className="sidebar-location-hint">
          {locationFilter === LOCATION_FILTER_ALL
            ? 'Showing every shop. Tag uploads below.'
            : `Showing ${locationLabel(locationFilter)} only.`}
        </p>
      </div>

      <nav className="sidebar-nav">
        <button
          type="button"
          className={`sidebar-link ${activeView === 'upload' ? 'active' : ''}`}
          onClick={() => onNavigate('upload')}
        >
          <span className="sidebar-link-icon" aria-hidden>
            ↑
          </span>
          Upload
        </button>
        <button
          type="button"
          className={`sidebar-link ${activeView === 'library' ? 'active' : ''}`}
          onClick={() => onNavigate('library')}
        >
          <span className="sidebar-link-icon" aria-hidden>
            ☰
          </span>
          Call Library
        </button>
        <button
          type="button"
          className={`sidebar-link ${activeView === 'coaching' ? 'active' : ''}`}
          onClick={() => onNavigate('coaching')}
        >
          <span className="sidebar-link-icon" aria-hidden>
            ⚡
          </span>
          Coaching Corner
        </button>
        <button
          type="button"
          className={`sidebar-link ${activeView === 'practice' ? 'active' : ''}`}
          onClick={() => onNavigate('practice')}
        >
          <span className="sidebar-link-icon" aria-hidden>
            ◎
          </span>
          Practice Coach
        </button>
      </nav>
    </aside>
  );
}
