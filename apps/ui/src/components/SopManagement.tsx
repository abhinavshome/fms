import { useState, useEffect } from 'react';
import { initialSops, roleOptions as sampleRoleOptions, type SopRecord, type SopSection } from '../data/dashboardData';

const apiUrl = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

type SopManagementProps = {
  online: boolean;
};

export function SopManagement({ online }: SopManagementProps) {
  const [sops, setSops] = useState<SopRecord[]>(initialSops);
  const [roles, setRoles] = useState(sampleRoleOptions);
  const [usingSampleData, setUsingSampleData] = useState(true);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedSop, setSelectedSop] = useState<SopRecord | null>(null);

  // Form State
  const [formName, setFormName] = useState('');
  const [formObjective, setFormObjective] = useState('');
  const [formScope, setFormScope] = useState('');
  const [formAccountabilityRole, setFormAccountabilityRole] = useState<number>(2); // Default QA Manager
  const [formResponsibilities, setFormResponsibilities] = useState<number[]>([1]);
  const [formSections, setFormSections] = useState<SopSection[]>([
    { label: 'Preparation & Setup', steps: ['Verify area line clearance and sanitize surfaces'] }
  ]);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Fetch SOPs from backend
  useEffect(() => {
    let ignore = false;
    setLoading(true);

    Promise.all([
      fetch(`${apiUrl}/api/sops`, { credentials: 'include' }).then(async (response) => { if (!response.ok) throw new Error('Failed to load SOPs.'); return response.json(); }),
      fetch(`${apiUrl}/api/sops/roles`, { credentials: 'include' }).then(async (response) => { if (!response.ok) throw new Error('Failed to load SOP roles.'); return response.json(); })
    ])
      .then(([data, roleData]: [SopRecord[], { roles: Array<{ id: number; name: string }> }]) => {
        if (ignore) return;
        if (roleData.roles.length) {
          setRoles(roleData.roles);
          setFormAccountabilityRole(roleData.roles[0].id);
          setFormResponsibilities([roleData.roles[0].id]);
        }
        setSops(data);
        setUsingSampleData(false);
      })
      .catch(() => {
        if (!ignore) { setSops(initialSops); setRoles(sampleRoleOptions); setUsingSampleData(true); }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  // Section & Step Handlers
  function addSection() {
    setFormSections([
      ...formSections,
      { label: `Section ${formSections.length + 1}`, steps: ['Enter actionable step instruction'] }
    ]);
  }

  function removeSection(index: number) {
    if (formSections.length <= 1) return;
    setFormSections(formSections.filter((_, i) => i !== index));
  }

  function updateSectionLabel(index: number, label: string) {
    const updated = [...formSections];
    updated[index].label = label;
    setFormSections(updated);
  }

  function addStep(sectionIndex: number) {
    const updated = [...formSections];
    updated[sectionIndex].steps.push('');
    setFormSections(updated);
  }

  function updateStep(sectionIndex: number, stepIndex: number, text: string) {
    const updated = [...formSections];
    updated[sectionIndex].steps[stepIndex] = text;
    setFormSections(updated);
  }

  function removeStep(sectionIndex: number, stepIndex: number) {
    const updated = [...formSections];
    if (updated[sectionIndex].steps.length <= 1) return;
    updated[sectionIndex].steps.splice(stepIndex, 1);
    setFormSections(updated);
  }

  function toggleResponsibility(roleId: number) {
    if (formResponsibilities.includes(roleId)) {
      setFormResponsibilities(formResponsibilities.filter((id) => id !== roleId));
    } else {
      setFormResponsibilities([...formResponsibilities, roleId]);
    }
  }

  // Handle Form Submission to Backend /api/sops
  async function handleSubmitSop(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    setFormSubmitting(true);

    const payload = {
      name: formName.trim(),
      objective: formObjective.trim(),
      scope: formScope.trim(),
      accountabilityRoleId: Number(formAccountabilityRole),
      responsibilityIds: formResponsibilities,
      sections: formSections.map((sec) => ({
        label: sec.label.trim(),
        steps: sec.steps.map((s) => s.trim()).filter(Boolean)
      }))
    };

    if (!payload.name || !payload.objective || !payload.scope || !payload.accountabilityRoleId) {
      setFormError('Please fill all required fields: Name, Objective, Scope, and Accountability Role.');
      setFormSubmitting(false);
      return;
    }

    if (payload.sections.some((s) => !s.label || s.steps.length === 0)) {
      setFormError('Each section must include a title label and at least one step.');
      setFormSubmitting(false);
      return;
    }

    try {
      let createdSop: SopRecord;
      const response = await fetch(`${apiUrl}/api/sops`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (response.ok) {
        const body = await response.json();
        const role = roles.find((r) => r.id === payload.accountabilityRoleId)?.name;
        createdSop = {
          id: body.id,
          name: body.name ?? payload.name,
          objective: payload.objective,
          scope: payload.scope,
          accountability_role_id: payload.accountabilityRoleId,
          accountabilityRoleName: role,
          created_at: new Date().toISOString(),
          sections: payload.sections
        };
      } else {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? 'Unable to save SOP to the database.');
      }

      setSops([createdSop, ...sops]);
      setSuccessMessage(`SOP "${createdSop.name}" successfully created and logged to audit trail!`);
      setShowCreateModal(false);

      // Reset form
      setFormName('');
      setFormObjective('');
      setFormScope('');
      setFormSections([{ label: 'Preparation & Setup', steps: ['Verify area line clearance and sanitize surfaces'] }]);
      setTimeout(() => setSuccessMessage(''), 6000);
    } catch {
      setFormError('Network error communicating with API.');
    } finally {
      setFormSubmitting(false);
    }
  }

  const filteredSops = sops.filter((s) => {
    const q = searchQuery.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.scope.toLowerCase().includes(q) ||
      s.objective.toLowerCase().includes(q)
    );
  });

  return (
    <section className="sop-management-container" aria-label="SOP Management System">
      {/* Page Header */}
      <div className="sop-page-header">
        <div>
          <div className="sop-badge-row">
            <span className="sop-eyebrow">GMP Document Governance</span>
            <span className={`sop-status-pill ${!usingSampleData && online ? 'is-live' : 'is-local'}`}>
              {usingSampleData ? 'Sample SOP data' : 'Live PostgreSQL records'}
            </span>
          </div>
          <h1 className="sop-main-title">Standard Operating Procedures (SOP) Library</h1>
          <p className="sop-main-desc">
            Manage procedure records, responsibilities and instructions for your site.
            Manage authoring, process stage sections, actionable step verifications, and role responsibilities.
          </p>
        </div>

        <button
          type="button"
          className="create-sop-action-btn"
          onClick={() => setShowCreateModal(true)}
        >
          <svg viewBox="0 0 20 20" fill="currentColor" width="18" height="18" aria-hidden="true">
            <path fillRule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clipRule="evenodd" />
          </svg>
          Author New SOP
        </button>
      </div>

      {/* Success Notification */}
      {successMessage && (
        <div className="sop-alert-banner success" role="alert">
          <svg viewBox="0 0 20 20" fill="currentColor" width="20" height="20" aria-hidden="true">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
          </svg>
          <span>{successMessage}</span>
        </div>
      )}

      {/* Search & Statistics Bar */}
      <div className="sop-toolbar-row">
        <div className="sop-search-box">
          <svg className="search-icon" viewBox="0 0 20 20" fill="currentColor" width="16" height="16" aria-hidden="true">
            <path fillRule="evenodd" d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z" clipRule="evenodd" />
          </svg>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by SOP name, scope, or objective..."
            className="sop-search-input"
            aria-label="Filter SOP documents"
          />
        </div>

        <div className="sop-stats-group">
          <span className="sop-stat-badge">
            Total Active SOPs: <strong>{sops.length}</strong>
          </span>
          <span className="sop-stat-badge">
            Deployment status: <strong>Site validation required</strong>
          </span>
        </div>
      </div>

      {/* SOPs Data Table */}
      <div className="sop-table-card">
        <div className="table-responsive-wrapper">
          <table className="enterprise-table" aria-label="SOP Library Table">
            <thead>
              <tr>
                <th scope="col">SOP Ref</th>
                <th scope="col">Document Title</th>
                <th scope="col">Objective</th>
                <th scope="col">Operational Scope</th>
                <th scope="col">Accountability Role</th>
                <th scope="col">Sections / Steps</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="table-empty-cell">
                    Loading SOPs from backend database...
                  </td>
                </tr>
              ) : filteredSops.length === 0 ? (
                <tr>
                  <td colSpan={7} className="table-empty-cell">
                    No SOP documents matched your search criteria.
                  </td>
                </tr>
              ) : (
                filteredSops.map((sop) => {
                  const roleName =
                    sop.accountabilityRoleName ??
                    roles.find((r) => r.id === sop.accountability_role_id)?.name ??
                    'QA Lead';
                  const sectionsCount = sop.sections?.length ?? 1;
                  const totalSteps = sop.sections?.reduce((acc, curr) => acc + curr.steps.length, 0) ?? 2;

                  return (
                    <tr key={sop.id} className="table-row">
                      <td className="batch-number-cell">
                        <span className="batch-code-badge">SOP-{String(sop.id).padStart(4, '0')}</span>
                      </td>
                      <td className="product-name-cell">
                        <strong>{sop.name}</strong>
                      </td>
                      <td className="activity-cell">
                        <span>{sop.objective}</span>
                      </td>
                      <td className="stage-cell">
                        <span className="stage-tag">{sop.scope}</span>
                      </td>
                      <td className="status-cell">
                        <span className="status-pill tone-info">
                          <span className="status-dot" aria-hidden="true" />
                          {roleName}
                        </span>
                      </td>
                      <td className="date-cell">
                        <span className="sop-steps-count">
                          {sectionsCount} {sectionsCount === 1 ? 'section' : 'sections'} · {totalSteps} steps
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="view-sop-btn"
                          onClick={() => setSelectedSop(sop)}
                        >
                          Inspect SOP
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SOP Details Inspector Modal */}
      {selectedSop && (
        <div className="drawer-backdrop" onClick={() => setSelectedSop(null)}>
          <div className="sop-inspect-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="inspect-title">
            <div className="inspect-header">
              <div>
                <span className="drawer-eyebrow">SOP Specification Detail</span>
                <h2 id="inspect-title" className="inspect-title">{selectedSop.name}</h2>
                <span className="inspect-ref">Ref: SOP-{String(selectedSop.id).padStart(4, '0')}</span>
              </div>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={() => setSelectedSop(null)}
                aria-label="Close detail modal"
              >
                ✕
              </button>
            </div>

            <div className="inspect-body">
              <div className="inspect-meta-grid">
                <div>
                  <strong>Objective</strong>
                  <p>{selectedSop.objective}</p>
                </div>
                <div>
                  <strong>Scope</strong>
                  <p>{selectedSop.scope}</p>
                </div>
                <div>
                  <strong>Accountability Role</strong>
                  <span className="status-pill tone-approved">
                    {selectedSop.accountabilityRoleName ?? 'QA Lead'}
                  </span>
                </div>
              </div>

              <div className="inspect-sections-area">
                <h3>Sections & Step-Level Instructions</h3>
                {selectedSop.sections && selectedSop.sections.length > 0 ? (
                  selectedSop.sections.map((section, sIdx) => (
                    <div key={sIdx} className="inspect-section-card">
                      <h4>
                        Section {sIdx + 1}: {section.label}
                      </h4>
                      <ol className="inspect-steps-list">
                        {section.steps.map((step, stIdx) => (
                          <li key={stIdx}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  ))
                ) : (
                  <p className="no-steps-note">No procedural steps documented for this SOP.</p>
                )}
              </div>
            </div>

            <div className="inspect-footer">
              <span className="audit-note-text">
                Procedure content must be reviewed and approved under your site quality system before use.
              </span>
              <button
                type="button"
                className="primary-action"
                onClick={() => setSelectedSop(null)}
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SOP Authoring Creation Modal */}
      {showCreateModal && (
        <div className="drawer-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="sop-create-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="create-sop-title">
            <div className="inspect-header">
              <div>
                <span className="drawer-eyebrow">Authoring Workflow</span>
                <h2 id="create-sop-title" className="inspect-title">Create Standard Operating Procedure</h2>
                <span className="inspect-ref">Direct persistence to Express API /api/sops</span>
              </div>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={() => setShowCreateModal(false)}
                aria-label="Cancel creation"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitSop} className="sop-form-container">
              {formError && (
                <div className="form-error" role="alert">
                  {formError}
                </div>
              )}

              <div className="form-field-group">
                <label>
                  SOP Document Title *
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Granulation Endpoint Determination by Power Consumption"
                    required
                  />
                </label>
              </div>

              <div className="form-two-col">
                <label>
                  Objective *
                  <textarea
                    rows={3}
                    value={formObjective}
                    onChange={(e) => setFormObjective(e.target.value)}
                    placeholder="Describe target quality output and GMP compliance rationale..."
                    required
                  />
                </label>

                <label>
                  Operational Scope *
                  <textarea
                    rows={3}
                    value={formScope}
                    onChange={(e) => setFormScope(e.target.value)}
                    placeholder="Define facility, specific manufacturing suites, or processing lines..."
                    required
                  />
                </label>
              </div>

              <div className="form-two-col">
                <label>
                  Accountability Role *
                  <select
                    value={formAccountabilityRole}
                    onChange={(e) => setFormAccountabilityRole(Number(e.target.value))}
                    required
                  >
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <span className="field-label-text">Assigned Responsibility Roles</span>
                  <div className="checkbox-roles-row">
                    {roles.map((role) => (
                      <label key={role.id} className="role-checkbox-label">
                        <input
                          type="checkbox"
                          checked={formResponsibilities.includes(role.id)}
                          onChange={() => toggleResponsibility(role.id)}
                        />
                        <span>{role.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Dynamic Sections & Steps Builder */}
              <div className="form-sections-builder">
                <div className="builder-header">
                  <div>
                    <h3>Sections & Step-by-Step Procedure</h3>
                    <p>Add structured sequence sections and actionable execution instructions.</p>
                  </div>
                  <button
                    type="button"
                    className="add-section-btn"
                    onClick={addSection}
                  >
                    + Add Section
                  </button>
                </div>

                {formSections.map((sec, sIndex) => (
                  <div key={sIndex} className="builder-section-block">
                    <div className="section-block-title-row">
                      <span className="section-tag-num">Section {sIndex + 1}</span>
                      <input
                        type="text"
                        value={sec.label}
                        onChange={(e) => updateSectionLabel(sIndex, e.target.value)}
                        placeholder="Section Title (e.g. In-process Moisture Check)"
                        className="section-label-input"
                        required
                      />
                      {formSections.length > 1 && (
                        <button
                          type="button"
                          className="delete-btn"
                          onClick={() => removeSection(sIndex)}
                          title="Remove this section"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <div className="steps-container">
                      {sec.steps.map((step, stIndex) => (
                        <div key={stIndex} className="step-input-row">
                          <span className="step-num">{stIndex + 1}.</span>
                          <input
                            type="text"
                            value={step}
                            onChange={(e) => updateStep(sIndex, stIndex, e.target.value)}
                            placeholder="Describe instruction step..."
                            required
                          />
                          {sec.steps.length > 1 && (
                            <button
                              type="button"
                              className="step-remove-btn"
                              onClick={() => removeStep(sIndex, stIndex)}
                              title="Remove step"
                            >
                              -
                            </button>
                          )}
                        </div>
                      ))}

                      <button
                        type="button"
                        className="add-step-link-btn"
                        onClick={() => addStep(sIndex)}
                      >
                        + Add Step to Section {sIndex + 1}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="modal-actions-footer">
                <button
                  type="button"
                  className="secondary-action"
                  onClick={() => setShowCreateModal(false)}
                  disabled={formSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-action"
                  disabled={formSubmitting}
                >
                  {formSubmitting ? 'Saving to Database...' : 'Commit & Authorize SOP'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

