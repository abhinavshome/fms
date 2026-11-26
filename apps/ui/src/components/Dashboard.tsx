import { useState } from 'react';
import { TopBar } from './TopBar';
import { LeftNavigation } from './LeftNavigation';
import { KpiGrid } from './KpiGrid';
import { ChartsGrid } from './ChartsGrid';
import { RecentBatchesTable } from './RecentBatchesTable';
import { AlertsPanel } from './AlertsPanel';
import { PendingApprovals } from './PendingApprovals';
import { MaintenanceSchedule } from './MaintenanceSchedule';
import { SopManagement } from './SopManagement';
import { UserAdministration } from './UserAdministration';
import { RecentSystemActivity } from './RecentSystemActivity';
import { InventoryPage } from './InventoryPage';
import { OperationsModule } from './OperationsModule';
import { ProductFormulationModule } from './ProductFormulationModule';
import { QualityPage } from './QualityPage';
import { MaintenancePage } from './MaintenancePage';
import { AuditTrailPage } from './AuditTrailPage';
import { SettingsPage } from './SettingsPage';
import { menuItems } from '../data/dashboardData';

type User = {
  id: number;
  name?: string;
  email: string;
  roleId: number | null;
  roleName: string | null;
  isAdmin: boolean;
  permissions: string[];
};

type DashboardProps = {
  user: User;
  online: boolean;
  onLogout: () => void;
  onUserUpdate: (user: User) => void;
};

export function Dashboard({ user, online, onLogout, onUserUpdate }: DashboardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const firstModule = user.isAdmin || user.permissions.includes('dashboard') ? 'dashboard' : user.permissions[0] ?? 'dashboard';
  const [activeModuleId, setActiveModuleId] = useState<string>(firstModule);
  const [globalSearch, setGlobalSearch] = useState('');

  const displayName = user.name || user.email.split('@')[0];
  const userRole = user.roleName || (user.isAdmin ? 'System Administrator' : 'Unassigned');
  const canAccess = (moduleId: string) => user.isAdmin || user.permissions.includes(moduleId);
  const activeModuleLabel = menuItems.find((item) => item.id === activeModuleId)?.label ?? 'Plant Operations';

  return (
    <div className="fms-app-shell">
      {/* 1. Top Bar with Hamburger Menu on the LEFT */}
      <TopBar
        displayName={displayName}
        email={user.email}
        userRole={userRole}
        online={online}
        onLogout={onLogout}
        onMenuToggle={() => setMenuOpen((prev) => !prev)}
        menuOpen={menuOpen}
        searchQuery={globalSearch}
        onSearchChange={setGlobalSearch}
      />

      {/* 2. Left-Hand Collapsible Navigation Drawer */}
      <LeftNavigation
        isOpen={menuOpen}
        activeModuleId={activeModuleId}
        onSelectModule={(moduleId) => {
          setActiveModuleId(moduleId);
          setMenuOpen(false);
        }}
        onClose={() => setMenuOpen(false)}
        allowedModuleIds={user.permissions}
        isAdmin={user.isAdmin}
      />

      {/* 3. Main Workspace Area */}
      <main className="dashboard-content-area" role="main">
        {/* Module Switcher Breadcrumb Bar */}
        <div className="workspace-module-bar">
          <div className="module-breadcrumb">
            <span className="breadcrumb-root">Plant Management</span>
            <span className="breadcrumb-separator">/</span>
            <span className="breadcrumb-current">
              {activeModuleLabel}
            </span>
          </div>

          <div className="module-quick-tabs">
            {canAccess('dashboard') && <button
              type="button"
              className={`module-tab-btn ${activeModuleId === 'dashboard' ? 'is-active' : ''}`}
              onClick={() => setActiveModuleId('dashboard')}
            >Overview Dashboard</button>}
            {canAccess('sops') && <button
              type="button"
              className={`module-tab-btn ${activeModuleId === 'sops' ? 'is-active' : ''}`}
              onClick={() => setActiveModuleId('sops')}
            >SOP Management<span className="tab-pill-badge">Live API</span></button>}
            {user.isAdmin && <button
              type="button"
              className={`module-tab-btn ${activeModuleId === 'users' ? 'is-active' : ''}`}
              onClick={() => setActiveModuleId('users')}
            >Users &amp; Roles</button>}
          </div>
        </div>

        {/* Conditional Component Rendering Based on Navigation */}
        {activeModuleId === 'batches' || activeModuleId === 'rm-requests' ? (
          <OperationsModule moduleId={activeModuleId} userId={user.id} canReviewQuality={user.isAdmin || /(quality|\bqa\b|\bqc\b)/i.test(user.roleName ?? '')} />
        ) : activeModuleId === 'formulations' ? (
          <ProductFormulationModule userId={user.id} />
        ) : activeModuleId === 'quality' ? (
          <QualityPage canReviewQuality={user.isAdmin || /(quality|\bqa\b|\bqc\b)/i.test(user.roleName ?? '')} />
        ) : activeModuleId === 'maintenance' ? (
          <MaintenancePage />
        ) : activeModuleId === 'audit' ? (
          <AuditTrailPage />
        ) : activeModuleId === 'settings' ? (
          <SettingsPage user={user} onSaved={onUserUpdate} />
        ) : activeModuleId === 'inventory' ? (
          <InventoryPage online={online} canReviewLots={user.isAdmin || /(quality|\bqa\b|\bqc\b)/i.test(user.roleName ?? '')} />
        ) : activeModuleId === 'sops' ? (
          <SopManagement online={online} />
        ) : activeModuleId === 'users' && user.isAdmin ? (
          <UserAdministration />
        ) : activeModuleId === 'dashboard' && canAccess('dashboard') ? (
          /* Main Plant Operations Dashboard */
          <>
            {/* Plant Operations Overview Banner */}
            <section className="plant-hero-banner" aria-label="Plant Operations Overview">
              <div className="hero-text-content">
                <div className="hero-badge-row">
                  <span className="hero-eyebrow">GMP Factory Operations</span>
                  <span className="hero-audit-status">
                    <span className="audit-live-dot" aria-hidden="true" />
                    Demo workspace Â· validation required
                  </span>
                </div>
                <h1 className="hero-heading">Plant Operations Dashboard</h1>
                <p className="hero-description">
                  Live batch, inventory and material-request activity with illustrative sample analytics for manufacturing and quality teams.
                </p>
              </div>

              <div className="hero-meta-card" aria-label="Workspace Information">
                <div className="meta-row">
                  <span className="meta-label">Workspace scope</span>
                  <strong className="meta-value">Current database</strong>
                  <small className="meta-sub">All records in this workspace</small>
                </div>
                <div className="meta-divider" />
                <div className="meta-row">
                  <span className="meta-label">Dashboard status</span>
                  <strong className="meta-value">Live operational counts</strong>
                  <small className="meta-sub">Counts queried from PostgreSQL</small>
                </div>
              </div>
            </section>

            {/* 4. KPI Cards Grid (6 cards) */}
            <KpiGrid />

            {/* 5. Production & Quality Charts (4 charts with weekly/monthly toggle) */}
            <ChartsGrid />

            {user.isAdmin && <RecentSystemActivity />}

            {/* 6. Operations Grid: Recent Batches Table & Alerts Panel */}
            <section className="operations-two-column-grid" aria-label="Batch Operations & Alerts">
              <RecentBatchesTable searchQuery={globalSearch} />
              <AlertsPanel />
            </section>

            {/* 7. Compliance & Maintenance Tables Grid: Pending Approvals & Maintenance Schedule */}
            <section className="compliance-two-column-grid" aria-label="Pending Approvals and Equipment Maintenance">
              <PendingApprovals />
              <MaintenanceSchedule />
            </section>
          </>
        ) : canAccess(activeModuleId) ? (
          <section className="module-access-placeholder"><span className="user-admin-eyebrow">AUTHORIZED MODULE</span><h1>{activeModuleLabel}</h1><p>Your role grants access to this module. Its workspace view is not included in this dashboard release.</p></section>
        ) : (
          <section className="module-access-placeholder"><h1>Access restricted</h1><p>Your administrator has not granted access to this module.</p></section>
        )}
      </main>

      {/* Footer Audit Bar */}
      <footer className="fms-footer-bar">
        <span>Pharma Factory Management System (PharmaFMS) Â· Release v2.4 Enterprise</span>
        <span>Validation and site procedures are required before regulated use</span>
      </footer>
    </div>
  );
}
