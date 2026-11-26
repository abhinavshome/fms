import { useState } from 'react';

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
type Profile = { id: number; name?: string; email: string; roleId: number | null; roleName: string | null; isAdmin: boolean; permissions: string[] };

export function SettingsPage({ user, onSaved }: { user: Profile; onSaved: (user: Profile) => void }) {
  const [name, setName] = useState(user.name ?? '');
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch(`${api}/api/users/me`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, ...(currentPassword || newPassword ? { currentPassword, newPassword } : {}) }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Unable to save account settings.');
      onSaved(body.user); setCurrentPassword(''); setNewPassword(''); setNotice('Account settings saved.');
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to save account settings.'); }
    finally { setSaving(false); }
  }

  return <section className="module-page"><header className="module-page-header"><div><h1 className="module-page-title">Account Settings</h1><p className="module-page-subtitle">Update your sign-in details and view the access granted to your account.</p></div></header>
    {error && <div className="page-error-banner" role="alert">{error}</div>}{notice && <div className="user-admin-alert is-notice" role="status">{notice}</div>}
    <div className="settings-layout"><form className="settings-form" onSubmit={(event) => void save(event)}><h2>Profile &amp; security</h2><label>Display name<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} autoComplete="name" /></label><label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" /></label><div className="settings-password-divider"><strong>Change password</strong><span>Leave both password fields blank to keep your current password.</span></div><label>Current password<input type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" /></label><label>New password<input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} autoComplete="new-password" /></label><button className="admin-create-btn" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button></form>
      <aside className="settings-access-card"><span className="user-admin-eyebrow">CURRENT ACCESS</span><h2>{user.roleName ?? 'Unassigned'}</h2><p>{user.isAdmin ? 'System Administrator · full application access' : 'Access is limited to the modules assigned to your role.'}</p><ul>{(user.isAdmin ? ['All application modules', 'User and role administration'] : user.permissions.map((permission) => permission.replace('-', ' '))).map((permission) => <li key={permission}>{permission}</li>)}</ul></aside>
    </div>
  </section>;
}
