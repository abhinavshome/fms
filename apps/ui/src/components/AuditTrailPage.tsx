import { useEffect, useMemo, useState } from 'react';

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
type Entry = { id: number; entity: string; entity_id: number | null; action: string; reason: string | null; old_value: unknown; new_value: unknown; created_at: string; performed_by: string | null; performed_by_email: string | null };

export function AuditTrailPage() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => !query || `${entry.entity} ${entry.action} ${entry.performed_by ?? ''} ${entry.performed_by_email ?? ''} ${entry.reason ?? ''}`.toLowerCase().includes(query));
  }, [entries, search]);

  useEffect(() => {
    fetch(`${api}/api/audit?limit=250`, { credentials: 'include' })
      .then(async (response) => { const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error ?? 'Unable to load the audit trail.'); setEntries(body.entries ?? []); })
      .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Unable to load the audit trail.'))
      .finally(() => setLoading(false));
  }, []);

  return <section className="module-page"><header className="module-page-header"><div><h1 className="module-page-title">Audit Trail &amp; Reports</h1><p className="module-page-subtitle">Recent successful operations with actor, endpoint, timestamp and recorded disposition reason.</p></div><span className="data-source-badge is-live">Live records · 250 max</span></header>
    <div className="module-toolbar"><input type="search" className="module-search-input" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search entity, action, user or reason" /><span className="data-source-badge">{filtered.length} entries</span></div>
    {error && <div className="page-error-banner" role="alert">{error}</div>}
    <div className="data-table-wrapper"><table className="data-table"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Record</th><th>Reason / details</th></tr></thead><tbody>{loading ? <tr><td colSpan={5} className="table-empty">Loading audit records…</td></tr> : filtered.length === 0 ? <tr><td colSpan={5} className="table-empty">No matching records. Successful changes will appear here.</td></tr> : filtered.map((entry) => <tr key={entry.id}><td>{new Date(entry.created_at).toLocaleString()}</td><td>{entry.performed_by ?? entry.performed_by_email ?? 'Former user'}</td><td><span className="status-pill">{entry.action}</span></td><td>{entry.entity}{entry.entity_id ? ` #${entry.entity_id}` : ''}</td><td>{entry.reason ?? (entry.new_value ? JSON.stringify(entry.new_value) : '—')}</td></tr>)}</tbody></table></div>
    <p className="batch-record-notice">This application’s audit log is an operational activity record; it is not a validated, cryptographically protected Part 11 audit trail.</p>
  </section>;
}
