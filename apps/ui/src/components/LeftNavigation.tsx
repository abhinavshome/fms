import { useEffect, useRef } from 'react';
import { menuItems } from '../data/dashboardData';

type LeftNavigationProps = {
  isOpen: boolean;
  activeModuleId: string;
  onSelectModule: (id: string) => void;
  onClose: () => void;
  allowedModuleIds: string[];
  isAdmin: boolean;
};

export function LeftNavigation({
  isOpen,
  activeModuleId,
  onSelectModule,
  onClose,
  allowedModuleIds,
  isAdmin
}: LeftNavigationProps) {
  const drawerRef = useRef<HTMLElement>(null);

  // Close on Escape key press
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && isOpen) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Trap focus / prevent background scrolling when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  return (
    <>
      {/* Backdrop overlay */}
      {isOpen && (
        <div
          className="drawer-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Slide-out drawer on the LEFT */}
      <aside
        ref={drawerRef}
        className={`left-nav-drawer ${isOpen ? 'is-open' : ''}`}
        aria-label="Factory Modules Navigation"
        aria-hidden={!isOpen}
        role="dialog"
      >
        <div className="drawer-header">
          <div className="drawer-title-group">
            <span className="drawer-eyebrow">Enterprise Navigation</span>
            <h2 className="drawer-title">Factory Modules</h2>
            <span className="drawer-compliance-note">GMP Operations & Workflows</span>
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            aria-label="Close navigation drawer"
          >
            <svg viewBox="0 0 20 20" fill="currentColor" width="20" height="20" aria-hidden="true">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>

        <div className="drawer-body">
          <p className="drawer-instruction">
            Select a module to view operational dashboards, create SOPs, or execute GMP workflows:
          </p>

          <nav className="drawer-nav-list" aria-label="System Modules">
            {menuItems.filter((item) => (isAdmin || allowedModuleIds.includes(item.id)) && (item.id !== 'users' || isAdmin)).map((item, index) => {
              const isActive = item.id === activeModuleId;
              const formattedIndex = String(index + 1).padStart(2, '0');

              return (
                <button
                  key={item.id}
                  type="button"
                  className={`drawer-nav-item ${isActive ? 'is-active' : ''}`}
                  onClick={() => {
                    onSelectModule(item.id);
                    onClose();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <span className="nav-item-num" aria-hidden="true">{formattedIndex}</span>
                  <span className="nav-item-label">{item.label}</span>
                  {item.badge && (
                    <span className="nav-item-new-badge">{item.badge}</span>
                  )}
                  {isActive && <span className="nav-item-indicator" title="Current view" />}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="drawer-footer">
          <div className="audit-system-status">
            <span className="audit-icon" aria-hidden="true">🔒</span>
            <div>
              <strong>Activity logging</strong>
              <small>Successful API changes are attributed to signed-in users</small>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

