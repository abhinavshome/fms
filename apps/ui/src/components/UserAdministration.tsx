import { useEffect, useMemo, useState } from 'react';

type ManagedUser = { id: number; name: string; email: string; role_id: number | null; role_name: string | null; is_admin: boolean | null; created_at: string };
type ManagedRole = { id: number; name: string; description: string | null; permissions: string[]; is_admin: boolean; assigned_users: number };

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
const accessModules = [
  { id: 'dashboard', label: 'Operations dashboard', detail: 'Plant KPIs, alerts and overview' },
  { id: 'batches', label: 'Batch management', detail: 'Batch status and traceability' },
  { id: 'rm-requests', label: 'Material requests', detail: 'Request and issue raw materials' },
  { id: 'formulations', label: 'Products & formulations', detail: 'Product and formula records' },
  { id: 'sops', label: 'SOP library', detail: 'Procedures and responsibilities' },
  { id: 'inventory', label: 'Inventory', detail: 'Materials and stock movement' },
  { id: 'quality', label: 'Quality & CAPA', detail: 'Deviations, investigations and corrective actions' },
  { id: 'maintenance', label: 'Equipment & maintenance', detail: 'Equipment register and maintenance schedule' },
  { id: 'audit', label: 'Audit trail & reports', detail: 'Operational reports and history' },
  { id: 'settings', label: 'Settings', detail: 'Workspace configuration' }
];

type RoleDraft = { name: string; description: string; permissions: string[] };
const blankRole: RoleDraft = { name: '', description: '', permissions: [] };

async function readResponse(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? 'The request could not be completed.');
  return body;
}

export function UserAdministration() {
  const [tab, setTab] = useState<'users' | 'roles'>('users');
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<ManagedRole[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [editingRole, setEditingRole] = useState<ManagedRole | null>(null);
  const [roleDraft, setRoleDraft] = useState<RoleDraft>(blankRole);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [userData, roleData] = await Promise.all([
        fetch(`${api}/api/users/admin/users`, { credentials: 'include' }).then(readResponse),
        fetch(`${api}/api/users/admin/roles`, { credentials: 'include' }).then(readResponse)
      ]);
      setUsers(userData.users);
      setRoles(roleData.roles);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load user administration.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadData(); }, []);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => !query || `${user.name} ${user.email} ${user.role_name ?? ''}`.toLowerCase().includes(query));
  }, [search, users]);

  async function updateUser(user: ManagedUser, form: HTMLFormElement) {
    const formData = new FormData(form);
    setSaving(true); setError(''); setNotice('');
    try {
      await readResponse(await fetch(`${api}/api/users/admin/users/${user.id}`, {
        method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.get('name'),
          email: formData.get('email'),
          roleId: formData.get('roleId') ? Number(formData.get('roleId')) : null
        })
      }));
      setNotice(`Updated ${String(formData.get('name'))}.`);
      await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to update user.');
    } finally { setSaving(false); }
  }

  async function createUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setSaving(true); setError(''); setNotice('');
    try {
      await readResponse(await fetch(`${api}/api/users/admin/users`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: formData.get('name'), email: formData.get('email'), password: formData.get('password'), roleId: formData.get('roleId') ? Number(formData.get('roleId')) : null })
      }));
      setNotice('User account created.');
      setShowCreateUser(false);
      await loadData();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Unable to create user.');
    } finally { setSaving(false); }
  }

  async function deleteUser(user: ManagedUser) {
    if (!window.confirm(`Delete ${user.name} (${user.email})? This cannot be undone.`)) return;
    setError(''); setNotice('');
    try {
      await readResponse(await fetch(`${api}/api/users/admin/users/${user.id}`, { method: 'DELETE', credentials: 'include' }));
      setNotice(`Deleted ${user.name}.`);
      await loadData();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete user.');
    }
  }

  function beginCreateRole() { setEditingRole(null); setRoleDraft(blankRole); setError(''); }
  function beginEditRole(role: ManagedRole) {
    setEditingRole(role);
    setRoleDraft({ name: role.name, description: role.description ?? '', permissions: role.permissions ?? [] });
    setError('');
  }

  async function saveRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    const isEditing = editingRole !== null;
    try {
      const response = await fetch(`${api}/api/users/admin/roles${isEditing ? `/${editingRole.id}` : ''}`, {
        method: isEditing ? 'PATCH' : 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(roleDraft)
      });
      await readResponse(response);
      setNotice(isEditing ? 'Role permissions updated.' : 'Role created.');
      setEditingRole(null); setRoleDraft(blankRole);
      await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save role.');
    } finally { setSaving(false); }
  }

  async function deleteRole(role: ManagedRole) {
    if (!window.confirm(`Delete the ${role.name} role?`)) return;
    setError(''); setNotice('');
    try {
      await readResponse(await fetch(`${api}/api/users/admin/roles/${role.id}`, { method: 'DELETE', credentials: 'include' }));
      setNotice(`${role.name} role deleted.`);
      await loadData();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete role.');
    }
  }

  return (
    <section className="user-admin-page" aria-labelledby="user-admin-title">
      <div className="user-admin-heading">
        <div><span className="user-admin-eyebrow">ACCESS GOVERNANCE</span><h1 id="user-admin-title">Users &amp; roles</h1><p>Manage workspace accounts and define what each role can access.</p></div>
        <div className="user-admin-summary"><span className="admin-summary-icon">◎</span><span><strong>{users.length}</strong><small>registered users</small></span><i /><span><strong>{roles.length}</strong><small>access roles</small></span></div>
      </div>

      <div className="user-admin-tabs" role="tablist" aria-label="User administration sections">
        <button role="tab" aria-selected={tab === 'users'} className={tab === 'users' ? 'is-selected' : ''} onClick={() => setTab('users')}>User accounts <span>{users.length}</span></button>
        <button role="tab" aria-selected={tab === 'roles'} className={tab === 'roles' ? 'is-selected' : ''} onClick={() => setTab('roles')}>Roles &amp; permissions <span>{roles.length}</span></button>
      </div>

      {error && <div className="user-admin-alert is-error" role="alert">{error}</div>}
      {notice && <div className="user-admin-alert is-notice" role="status">{notice}</div>}

      {tab === 'users' ? <>
        <div className="user-admin-toolbar"><div><h2>Account directory</h2><p>Assign a role to grant access. Unassigned accounts cannot open operational modules.</p></div><label className="user-admin-search"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or role" /></label><button className="admin-create-btn" onClick={() => setShowCreateUser((visible) => !visible)}>{showCreateUser ? 'Cancel' : '+ Add user'}</button></div>
        {showCreateUser && <form className="admin-create-user-form" onSubmit={(event) => void createUser(event)}>
          <label>Full name<input name="name" required maxLength={120} autoComplete="name" placeholder="User name" /></label>
          <label>Email address<input name="email" type="email" required autoComplete="email" placeholder="name@company.com" /></label>
          <label>Temporary password<input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" /></label>
          <label>Assign role<select name="roleId" defaultValue=""><option value="">Unassigned</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
          <button type="submit" className="admin-create-btn" disabled={saving}>{saving ? 'Creating…' : 'Create account'}</button>
        </form>}
        <div className="user-admin-table-wrap"><table className="user-admin-table"><thead><tr><th>USER</th><th>EMAIL</th><th>ASSIGNED ROLE</th><th>ACCESS</th><th className="admin-actions-heading">ACTIONS</th></tr></thead>
          <tbody>{loading ? <tr><td colSpan={5} className="admin-table-empty">Loading accounts…</td></tr> : filteredUsers.length === 0 ? <tr><td colSpan={5} className="admin-table-empty">No users match this search.</td></tr> : filteredUsers.map((user) => <tr key={user.id}>
            <td><div className="admin-user-identity"><span className="admin-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span><strong>{user.name}</strong><small>Added {new Date(user.created_at).toLocaleDateString()}</small></span></div></td>
            <td><form className="admin-user-row-form" id={`admin-user-${user.id}`} onSubmit={(event) => { event.preventDefault(); void updateUser(user, event.currentTarget); }}><input aria-label={`Name for ${user.email}`} name="name" defaultValue={user.name} required maxLength={120} /><input aria-label={`Email for ${user.name}`} name="email" type="email" defaultValue={user.email} required /></form></td>
            <td><select form={`admin-user-${user.id}`} name="roleId" defaultValue={user.role_id?.toString() ?? ''} aria-label={`Role for ${user.name}`}><option value="">Unassigned</option>{roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}</select></td>
            <td><span className={`admin-access-badge ${user.role_id ? 'has-role' : 'no-role'}`}><i />{user.role_id ? user.role_name : 'Pending access'}</span></td>
            <td><div className="admin-row-actions"><button className="admin-save-btn" type="submit" form={`admin-user-${user.id}`} disabled={saving}>Save</button><button className="admin-delete-btn" onClick={() => void deleteUser(user)} aria-label={`Delete ${user.name}`} title="Delete user">Delete</button></div></td>
          </tr>)}</tbody>
        </table></div>
      </> : <div className="role-admin-layout">
        <section className="role-list-panel"><div className="user-admin-toolbar role-list-heading"><div><h2>Access roles</h2><p>Choose which FMS modules are available to each role.</p></div><button className="admin-create-btn" onClick={beginCreateRole}>+ New role</button></div>
          {loading ? <p className="admin-table-empty">Loading roles…</p> : roles.map((role) => <article className="role-list-item" key={role.id}><div className="role-list-main"><span className={`role-avatar ${role.is_admin ? 'is-admin' : ''}`}>{role.is_admin ? '★' : role.name.slice(0, 1)}</span><span><strong>{role.name}</strong><small>{role.description || 'No description'}</small></span></div><div className="role-list-meta"><span>{role.is_admin ? 'All modules' : `${role.permissions.length} modules`}</span><span>{role.assigned_users} users</span></div><div className="role-list-actions"><button disabled={role.is_admin} onClick={() => beginEditRole(role)}>{role.is_admin ? 'Protected' : 'Edit'}</button>{!role.is_admin && <button className="admin-delete-btn" onClick={() => void deleteRole(role)}>Delete</button>}</div></article>)}
        </section>
        <form className="role-editor-panel" onSubmit={saveRole}>
          <div className="role-editor-heading"><span className="user-admin-eyebrow">ROLE CONFIGURATION</span><h2>{editingRole ? `Edit ${editingRole.name}` : 'Create a role'}</h2><p>Access changes apply the next time a user opens a module.</p></div>
          <label>Role name<input value={roleDraft.name} onChange={(event) => setRoleDraft({ ...roleDraft, name: event.target.value })} required maxLength={80} placeholder="e.g. QA Reviewer" /></label>
          <label>Description<input value={roleDraft.description} onChange={(event) => setRoleDraft({ ...roleDraft, description: event.target.value })} maxLength={500} placeholder="What this role is responsible for" /></label>
          <fieldset className="module-permission-list"><legend>Module permissions</legend>{accessModules.map((module) => <label className="module-permission-row" key={module.id}><input type="checkbox" checked={roleDraft.permissions.includes(module.id)} onChange={(event) => setRoleDraft({ ...roleDraft, permissions: event.target.checked ? [...roleDraft.permissions, module.id] : roleDraft.permissions.filter((permission) => permission !== module.id) })} /><span><strong>{module.label}</strong><small>{module.detail}</small></span></label>)}</fieldset>
          <div className="role-editor-actions"><button type="button" className="role-cancel-btn" onClick={() => { setEditingRole(null); setRoleDraft(blankRole); }}>Clear</button><button type="submit" className="admin-create-btn" disabled={saving}>{saving ? 'Saving…' : editingRole ? 'Save role' : 'Create role'}</button></div>
        </form>
      </div>}
    </section>
  );
}
