import React from 'react';

export default function Sidebar({ activeView, onNavigate }) {
  return (
    <aside className="app-sidebar" aria-label="Main navigation">
      <div className="sidebar-brand">
        <span className="sidebar-logo">◆</span>
        <div>
          <div className="sidebar-title">Call Triage</div>
          <div className="sidebar-sub">Service advisor scoring</div>
        </div>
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
      </nav>
    </aside>
  );
}
