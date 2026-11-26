import { useCallback, useEffect, useState } from 'react';

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
type Equipment = { id: number; equipment_tag: string; name: string; location: string | null; status: string };
type Task = { id: number; equipment_id: number; equipment_tag: string; equipment_name: string; location: string | null; activity: string; task_type: string; status: string; due_date: string; is_overdue: boolean; performed_by: string | null; completion_note: string | null };

async function parseResponse(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'The request could not be completed.');
  return body;
}

export function MaintenancePage() {
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [equipmentData, taskData] = await Promise.all([
        fetch(`${api}/api/maintenance/equipment`, { credentials: 'include' }).then(parseResponse),
        fetch(`${api}/api/maintenance/tasks`, { credentials: 'include' }).then(parseResponse)
      ]);
      setEquipment(equipmentData.equipment); setTasks(taskData.tasks);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Unable to load maintenance data.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function createEquipment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement); setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/maintenance/equipment`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ equipment_tag: form.get('equipment_tag'), name: form.get('name'), location: form.get('location') || null }) }));
      setNotice('Equipment added to the register.'); formElement.reset(); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to add equipment.'); }
    finally { setSaving(false); }
  }

  async function scheduleTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement); setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/maintenance/tasks`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ equipment_id: Number(form.get('equipment_id')), activity: form.get('activity'), task_type: form.get('task_type'), due_date: form.get('due_date') }) }));
      setNotice('Maintenance task scheduled.'); formElement.reset(); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to schedule maintenance.'); }
    finally { setSaving(false); }
  }

  async function updateTask(task: Task, status: 'in_progress' | 'completed') {
    const completion_note = status === 'completed' ? window.prompt('Record the maintenance or calibration work performed:') : null;
    if (status === 'completed' && !completion_note?.trim()) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/maintenance/tasks/${task.id}`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, completion_note }) }));
      setNotice(status === 'completed' ? 'Task completed with a recorded note.' : 'Task started.'); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to update task.'); }
    finally { setSaving(false); }
  }

  return <section className="module-page">
    <header className="module-page-header"><div><h1 className="module-page-title">Equipment &amp; Maintenance</h1><p className="module-page-subtitle">Equipment register, preventive maintenance, calibration, qualification and repair schedule.</p></div><span className="data-source-badge is-live">Live database</span></header>
    {error && <div className="page-error-banner" role="alert">{error}<button onClick={() => void load()}>Retry</button></div>}{notice && <div className="user-admin-alert is-notice" role="status">{notice}</div>}
    <form className="operations-create-form" onSubmit={(event) => void createEquipment(event)}><h2>Register equipment</h2><label>Equipment tag<input name="equipment_tag" required maxLength={80} placeholder="e.g. MIX-001" /></label><label>Equipment name<input name="name" required maxLength={180} placeholder="High-shear mixer" /></label><label>Location / suite<input name="location" maxLength={180} /></label><button className="admin-create-btn" disabled={saving}>{saving ? 'Saving…' : 'Add equipment'}</button></form>
    <form className="operations-create-form" onSubmit={(event) => void scheduleTask(event)}><h2>Schedule maintenance</h2><label>Equipment<select name="equipment_id" defaultValue="" required><option value="" disabled>Select equipment</option>{equipment.filter((item) => item.status !== 'retired').map((item) => <option key={item.id} value={item.id}>{item.equipment_tag} · {item.name}</option>)}</select></label><label>Task type<select name="task_type" defaultValue="preventive"><option value="preventive">Preventive maintenance</option><option value="calibration">Calibration</option><option value="qualification">Qualification</option><option value="repair">Repair</option></select></label><label>Activity<input name="activity" required minLength={5} maxLength={1000} placeholder="Describe the planned work" /></label><label>Due date<input name="due_date" type="date" required /></label><button className="admin-create-btn" disabled={saving || equipment.length === 0}>{saving ? 'Saving…' : 'Schedule task'}</button>{equipment.length === 0 && <small>Register equipment before scheduling tasks.</small>}</form>
    <div className="data-table-wrapper"><table className="data-table"><thead><tr><th>Equipment</th><th>Type / activity</th><th>Due date</th><th>Status</th><th>Completed by</th><th>Actions</th></tr></thead><tbody>{loading ? <tr><td colSpan={6} className="table-empty">Loading maintenance schedule…</td></tr> : tasks.length === 0 ? <tr><td colSpan={6} className="table-empty">No maintenance or calibration tasks recorded.</td></tr> : tasks.map((task) => <tr key={task.id} className={task.is_overdue ? 'row-warning' : ''}><td><strong>{task.equipment_tag} · {task.equipment_name}</strong><small className="spec-note">{task.location ?? 'Location not set'}</small></td><td><strong>{task.task_type}</strong><small className="spec-note">{task.activity}</small></td><td>{new Date(task.due_date).toLocaleDateString()}</td><td><span className={`status-badge ${task.is_overdue ? 'status-critical' : task.status === 'completed' ? 'status-ok' : 'status-pending'}`}>{task.is_overdue ? 'Overdue' : task.status.replace('_', ' ')}</span></td><td>{task.performed_by ?? '—'}{task.completion_note && <small className="spec-note">{task.completion_note}</small>}</td><td>{task.status === 'scheduled' ? <button className="admin-save-btn" disabled={saving} onClick={() => void updateTask(task, 'in_progress')}>Start</button> : task.status === 'in_progress' ? <button className="admin-create-btn" disabled={saving} onClick={() => void updateTask(task, 'completed')}>Complete</button> : '—'}</td></tr>)}</tbody></table></div>
    <div className="batch-record-notice">Maintenance records should be reviewed under site procedures. This application does not itself qualify or validate equipment.</div>
  </section>;
}
