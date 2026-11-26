import { useState, useRef, useEffect } from 'react';
type TopBarProps = {
  displayName: string;
  email: string;
  userRole?: string;
  online: boolean;
  onLogout: () => void;
  onMenuToggle: () => void;
  menuOpen: boolean;
  searchQuery: string;
  onSearchChange: (query: string) => void;
};

export function TopBar({
  displayName,
  email,
  userRole = 'Plant Head',
  online,
  onLogout,
  onMenuToggle,
  menuOpen,
  searchQuery,
  onSearchChange
}: TopBarProps) {
  const [showNotifications, setShowNotifications] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // Close notifications popover when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    }
    if (showNotifications) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showNotifications]);

  return (
    <header className="topbar" role="banner">
      {/* Brand lockup */}
      <div className="topbar-left-group">
        {/* Left-side hamburger navigation toggle */}
        <button
          className={`hamburger-toggle-button ${menuOpen ? 'is-active' : ''}`}
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          onClick={onMenuToggle}
        >
          <span className="hamburger-bar" />
          <span className="hamburger-bar" />
          <span className="hamburger-bar" />
        </button>
        <div className="brand-lockup" aria-label="Pharma Factory Management System Home">
          <div className="brand-logo-mark" aria-hidden="true">
            <span>FMS</span>
          </div>
          <div className="brand-text">
            <span className="brand-app-name">PharmaFMS</span>
            <span className="brand-subtext">Enterprise Manufacturing System</span>
          </div>
        </div>
      </div>


      {/* Global Search with keyboard hint */}
      <div className="global-search-container">
        <div className="search-input-wrapper">
          <svg className="search-icon" viewBox="0 0 20 20" fill="currentColor" width="16" height="16" aria-hidden="true">
            <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
          </svg>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search recent batches..."
            className="search-input"
            aria-label="Search recent batches"
          />
          <kbd className="search-shortcut-hint" title="Global search shortcut">⌘K</kbd>
        </div>
      </div>

      {/* Top Bar Actions & User Profile */}
      <div className="topbar-actions">
        {/* API / Connectivity status */}
        <div className={`connection-pill ${online ? 'is-online' : 'is-offline'}`} title={online ? 'PostgreSQL API connected' : 'API disconnected'}>
          <span className="pulse-dot" aria-hidden="true" />
          <span className="connection-label">{online ? 'System Live' : 'Offline'}</span>
        </div>

        {/* Notifications Popover */}
        <div className="notif-wrapper" ref={notifRef}>
          <button
            type="button"
            className={`icon-button ${showNotifications ? 'is-active' : ''}`}
            aria-label="Sample system notifications (3)"
            aria-expanded={showNotifications}
            onClick={() => setShowNotifications(!showNotifications)}
          >
            <svg viewBox="0 0 20 20" fill="currentColor" width="18" height="18" aria-hidden="true">
              <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-3-3h6a3 3 0 01-3 3z" />
            </svg>
            <span className="notif-badge" aria-hidden="true">3</span>
          </button>

          {showNotifications && (
            <div className="notif-popover" role="dialog" aria-label="Notifications Panel">
              <div className="notif-header">
                <strong>Sample Notifications</strong>
                <span className="notif-tag">3 New</span>
              </div>
              <ul className="notif-list">
                <li className="notif-entry unread critical">
                  <span className="notif-dot" />
                  <div>
                    <p className="notif-title">OOS Investigation LAB-OOS-045</p>
                    <span className="notif-time">14 Oct, 08:42 AM · QC Head Action</span>
                  </div>
                </li>
                <li className="notif-entry unread pending">
                  <span className="notif-dot" />
                  <div>
                    <p className="notif-title">Raw Material Quarantined (Lot MP-204)</p>
                    <span className="notif-time">14 Oct, 10:22 AM · Store 2</span>
                  </div>
                </li>
                <li className="notif-entry unread info">
                  <span className="notif-dot" />
                  <div>
                    <p className="notif-title">Batch BCH-2409-015 Ready for QA Signature</p>
                    <span className="notif-time">13 Oct, 03:05 PM · eBR Closed</span>
                  </div>
                </li>
              </ul>
            </div>
          )}
        </div>

        {/* Signed-in user profile */}
        <div className="user-profile-chip" title={`Authenticated as ${displayName} (${userRole})`}>
          <div className="avatar-circle" aria-hidden="true">
            {displayName.slice(0, 2).toUpperCase()}
          </div>
          <div className="user-details">
            <span className="user-name">{displayName}</span>
            <span className="user-role-badge">{userRole}</span>
          </div>
        </div>

        {/* Logout action */}
        <button
          className="logout-button"
          type="button"
          onClick={onLogout}
          title="Sign out of plant session"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16" aria-hidden="true">
            <path fillRule="evenodd" d="M3 3a1 1 0 00-1 1v12a1 1 0 102 0V4a1 1 0 00-1-1zm10.293 9.293a1 1 0 001.414 1.414l3-3a1 1 0 000-1.414l-3-3a1 1 0 10-1.414 1.414L14.586 9H7a1 1 0 100 2h7.586l-1.293 1.293z" clipRule="evenodd" />
          </svg>
          <span className="logout-text">Logout</span>
        </button>

        {/* Right-Hand Hamburger Navigation Toggle (PRD §7) */}
      </div>
    </header>
  );
}

