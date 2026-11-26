import { useCallback, useEffect, useState } from 'react';

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
type CapaAction = { id: number; description: string; status: string; due_date: string | null; owner_name: string | null };
type Deviation = { id: number; deviation_number: string; title: string; description: string; severity: string; status: string; batch_number: string | null; investigation: string | null; root_cause: string | null; resolution: string | null; reported_by: string | null; due_date: string | null; created_at: string; capa_actions: CapaAction[] };
type BatchOption = { id: number; batch_number: string };

async function parseResponse(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'The request could not be completed.');
  return body;
}

export function QualityPage({ canReviewQuality }: { canReviewQuality: boolean }) {
  const [deviations, setDeviations] = useState<Deviation[]>([]);
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [deviationData, catalogData] = await Promise.all([
        fetch(`${api}/api/quality/deviations`, { credentials: 'include' }).then(parseResponse),
        fetch(`${api}/api/quality/catalog`, { credentials: 'include' }).then(parseResponse)
      ]);
      setDeviations(deviationData.deviations); setBatches(catalogData.batches);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Unable to load quality records.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  const selected = deviations.find((item) => item.id === selectedId) ?? null;

  async function createDeviation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/quality/deviations`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: form.get('title'), description: form.get('description'), severity: form.get('severity'), batch_id: form.get('batch_id') ? Number(form.get('batch_id')) : null, due_date: form.get('due_date') || null }) }));
      setNotice('Deviation recorded and assigned to the reporter.'); formElement.reset(); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to record deviation.'); }
    finally { setSaving(false); }
  }

  async function updateDeviation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return;
    const form = new FormData(event.currentTarget); setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/quality/deviations/${selected.id}`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: form.get('status'), investigation: form.get('investigation'), root_cause: form.get('root_cause'), resolution: form.get('resolution') }) }));
      setNotice('Investigation record updated.'); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to update deviation.'); }
    finally { setSaving(false); }
  }

  async function createCapa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return;
    const formElement = event.currentTarget; const form = new FormData(formElement); setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/quality/deviations/${selected.id}/capa`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ description: form.get('description'), due_date: form.get('due_date') || null }) }));
      setNotice('Corrective action added.'); formElement.reset(); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to add corrective action.'); }
    finally { setSaving(false); }
  }

  async function updateCapa(action: CapaAction, status: string) {
    if (!selected) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/quality/deviations/${selected.id}/capa/${action.id}`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) }));
      await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to update corrective action.'); }
    finally { setSaving(false); }
  }

  return <section className="module-page">
    <header className="module-page-header"><div><h1 className="module-page-title">Quality &amp; CAPA</h1><p className="module-page-subtitle">Record deviations, document investigations, and track corrective actions through Quality verification.</p></div><span className="data-source-badge is-live">Live quality records</span></header>
    {error && <div className="page-error-banner" role="alert">{error}<button onClick={() => void load()}>Retry</button></div>}{notice && <div className="user-admin-alert is-notice" role="status">{notice}</div>}
    <form className="operations-create-form quality-create-form" onSubmit={(event) => void createDeviation(event)}><h2>Report a deviation</h2><label>Title<input name="title" required minLength={3} maxLength={180} /></label><label>Severity<select name="severity" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label><label>Related batch<select name="batch_id" defaultValue=""><option value="">Not batch-related</option>{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.batch_number}</option>)}</select></label><label>Target date<input type="date" name="due_date" /></label><label className="quality-description-field">Description<textarea name="description" required minLength={10} maxLength={5000} rows={3} placeholder="Describe what happened, where it was detected, and immediate containment." /></label><button className="admin-create-btn" disabled={saving}>{saving ? 'Saving…' : 'Record deviation'}</button></form>
    <div className="quality-layout"><section className="quality-deviation-list"><header><h2>Deviation register</h2><span>{deviations.length} records</span></header>{loading ? <p className="system-activity-empty">Loading quality records…</p> : deviations.length === 0 ? <p className="system-activity-empty">No deviations recorded.</p> : deviations.map((item) => <button type="button" key={item.id} className={`quality-deviation-item ${selectedId === item.id ? 'is-selected' : ''}`} onClick={() => setSelectedId(item.id)}><span><strong>{item.deviation_number}</strong><small>{item.title}</small><small>{item.batch_number ? `Batch ${item.batch_number} · ` : ''}{item.reported_by ?? 'User'} · {new Date(item.created_at).toLocaleDateString()}</small></span><span className={`quality-severity severity-${item.severity}`}>{item.severity}</span><span className="quality-status">{item.status.replace('_', ' ')}</span></button>)}</section>
      {selected ? <section className="quality-detail"><header><div><span className="user-admin-eyebrow">INVESTIGATION RECORD</span><h2>{selected.deviation_number}</h2><p>{selected.title}</p></div><span className={`quality-severity severity-${selected.severity}`}>{selected.severity}</span></header><p className="quality-description">{selected.description}</p>
        <form className="quality-investigation-form" onSubmit={(event) => void updateDeviation(event)}><label>Status<select name="status" defaultValue={selected.status}><option value="open">Open</option><option value="investigating">Investigating</option><option value="capa_open">CAPA open</option>{canReviewQuality && <option value="closed">Closed</option>}</select></label><label>Investigation<textarea name="investigation" rows={3} defaultValue={selected.investigation ?? ''} placeholder="Document the investigation steps and evidence." /></label><label>Root cause<textarea name="root_cause" rows={2} defaultValue={selected.root_cause ?? ''} placeholder="Document the determined root cause." /></label><label>Resolution<textarea name="resolution" rows={2} defaultValue={selected.resolution ?? ''} placeholder="Document the resolution and effectiveness review." /></label><button className="admin-create-btn" disabled={saving}>Save investigation</button></form>
        <div className="capa-list"><h3>Corrective and preventive actions</h3>{selected.capa_actions.map((action) => <article key={action.id}><span><strong>{action.description}</strong><small>{action.status.replace('_', ' ')} · {action.owner_name ?? 'Unassigned'} · Due {action.due_date ? new Date(action.due_date).toLocaleDateString() : 'not set'}</small></span>{action.status === 'open' && <button className="admin-save-btn" disabled={saving} onClick={() => void updateCapa(action, 'in_progress')}>Start</button>}{action.status === 'in_progress' && <button className="admin-save-btn" disabled={saving} onClick={() => void updateCapa(action, 'completed')}>Complete</button>}{action.status === 'completed' && canReviewQuality && <button className="admin-create-btn" disabled={saving} onClick={() => void updateCapa(action, 'verified')}>Verify</button>}</article>)}
          <form className="capa-create-form" onSubmit={(event) => void createCapa(event)}><label>New corrective action<input name="description" required minLength={5} maxLength={3000} placeholder="Action and expected outcome" /></label><label>Due date<input name="due_date" type="date" /></label><button className="admin-create-btn" disabled={saving}>Add action</button></form>
        </div><p className="batch-record-notice">Quality records are operational workflow support. This application does not provide validated electronic signatures or replace site investigation procedures.</p>
      </section> : <div className="quality-detail quality-empty-state"><h2>Select a deviation</h2><p>Choose a record to document its investigation, root cause, resolution and CAPA actions.</p></div>}
    </div>
  </section>;
}
