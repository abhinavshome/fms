import { useCallback, useEffect, useState } from 'react';

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
type Batch = { id: number; batch_number: string; product_name: string; status?: string; batch_size?: number; unit?: string; created_at?: string };
type BatchDetail = Batch & { steps: Array<{ id: number; name: string; serial_num: number; status: string }> };
type Product = { id: number; name: string; code: string };
type Material = { id: number; name: string; code: string; display_unit: string };
type Request = { id: number; request_number: string; batch_number: string; status: string; created_at: string; requested_by_name: string; processed_by_name: string | null };

async function parseResponse(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'The request could not be completed.');
  return body;
}

export function OperationsModule({ moduleId, userId, canReviewQuality }: { moduleId: 'batches' | 'rm-requests'; userId: number; canReviewQuality: boolean }) {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [requests, setRequests] = useState<Request[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<BatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (moduleId === 'batches') {
        const [batchData, productData] = await Promise.all([
          fetch(`${api}/api/batches`, { credentials: 'include' }).then(parseResponse),
          fetch(`${api}/api/batches/catalog/products`, { credentials: 'include' }).then(parseResponse)
        ]);
        setBatches(batchData.batches); setProducts(productData.products);
      } else {
        const [requestData, catalogData] = await Promise.all([
          fetch(`${api}/api/rm-requests`, { credentials: 'include' }).then(parseResponse),
          fetch(`${api}/api/rm-requests/catalog`, { credentials: 'include' }).then(parseResponse)
        ]);
        setRequests(requestData.rm_requests); setBatches(catalogData.batches); setMaterials(catalogData.materials);
      }
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Unable to load records.'); }
    finally { setLoading(false); }
  }, [moduleId]);

  useEffect(() => { void load(); }, [load]);

  async function createBatch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/batches`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ batch_number: form.get('batch_number'), product_id: Number(form.get('product_id')), batch_size: Number(form.get('batch_size')), unit: form.get('unit'), manufacture_date: form.get('manufacture_date') || undefined, expiry_date: form.get('expiry_date') || undefined }) }));
      setNotice('Planned batch created with a standard manufacturing step checklist.'); formElement.reset(); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to create batch.'); }
    finally { setSaving(false); }
  }

  async function createRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    setSaving(true); setError(''); setNotice('');
    try {
      const material = materials.find((item) => item.id === Number(form.get('material_id')));
      if (!material) throw new Error('Select a material.');
      await parseResponse(await fetch(`${api}/api/rm-requests`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ batch_id: Number(form.get('batch_id')), requested_by_user_id: userId, items: [{ material_id: material.id, requested_quantity: Number(form.get('requested_quantity')), unit: material.display_unit }] }) }));
      setNotice('Material request submitted.'); formElement.reset(); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to submit request.'); }
    finally { setSaving(false); }
  }

  async function processRequest(request: Request, action: 'complete' | 'reject') {
    const reason = action === 'reject' ? window.prompt(`Reason for rejecting ${request.request_number}:`) : null;
    if (action === 'reject' && !reason?.trim()) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/rm-requests/${request.id}/${action}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ processed_by_user_id: userId, reason }) }));
      setNotice(action === 'complete' ? 'Request fulfilled and stock issued using FEFO.' : 'Request rejected with a recorded reason.'); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to process request.'); }
    finally { setSaving(false); }
  }

  async function openBatch(batch: Batch) {
    setError('');
    try {
      const body = await parseResponse(await fetch(`${api}/api/batches/${batch.id}`, { credentials: 'include' }));
      setSelectedBatch(body.batch);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Unable to load batch record.'); }
  }

  async function updateBatchStatus(batch: BatchDetail, status: string, reason?: string) {
    setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/batches/${batch.id}/status`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, reason }) }));
      setNotice(`Batch ${batch.batch_number} moved to ${status.replace('_', ' ')}.`);
      await load(); await openBatch(batch);
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to update batch status.'); }
    finally { setSaving(false); }
  }

  async function updateStep(batch: BatchDetail, stepId: number, status: string) {
    setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/batches/${batch.id}/steps/${stepId}`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) }));
      await openBatch(batch);
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to update batch step.'); }
    finally { setSaving(false); }
  }

  const title = moduleId === 'batches' ? 'Batch management' : 'Material requests';
  return <section className="module-page">
    <header className="module-page-header"><div><h1 className="module-page-title">{title}</h1><p className="module-page-subtitle">{moduleId === 'batches' ? 'Create and track planned manufacturing batches.' : 'Request raw materials for a batch and process warehouse issues.'}</p></div><span className="data-source-badge is-live">Live database</span></header>
    {error && <div className="page-error-banner" role="alert">{error}<button onClick={() => void load()}>Retry</button></div>}{notice && <div className="user-admin-alert is-notice" role="status">{notice}</div>}
    {moduleId === 'batches' ? <>
      <form className="operations-create-form" onSubmit={(event) => void createBatch(event)}><h2>Plan a batch</h2><label>Batch number<input name="batch_number" required maxLength={80} placeholder="e.g. BCH-2026-001" /></label><label>Product<select name="product_id" required defaultValue=""><option value="" disabled>Select product</option>{products.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></label><label>Batch size<input name="batch_size" type="number" min="0.001" step="0.001" required /></label><label>Unit<input name="unit" defaultValue="units" required /></label><label>Manufacture date<input name="manufacture_date" type="date" /></label><label>Expiry date<input name="expiry_date" type="date" /></label><button className="admin-create-btn" disabled={saving || products.length === 0}>{saving ? 'Saving…' : 'Create planned batch'}</button>{products.length === 0 && <small>Add a product through the Products module before planning a batch.</small>}</form>
      <div className="data-table-wrapper"><table className="data-table"><thead><tr><th>Batch</th><th>Product</th><th>Size</th><th>Status</th><th>Created</th><th>Record</th></tr></thead><tbody>{loading ? <tr><td colSpan={6} className="table-empty">Loading batches…</td></tr> : batches.length === 0 ? <tr><td colSpan={6} className="table-empty">No batches recorded.</td></tr> : batches.map((batch) => <tr key={batch.id}><td className="id-cell">{batch.batch_number}</td><td>{batch.product_name}</td><td>{batch.batch_size} {batch.unit}</td><td><span className="status-pill">{batch.status?.replace('_', ' ')}</span></td><td>{batch.created_at ? new Date(batch.created_at).toLocaleString() : '—'}</td><td><button className="admin-save-btn" onClick={() => void openBatch(batch)}>Open record</button></td></tr>)}</tbody></table></div>
      {selectedBatch && <section className="batch-record-panel"><header><div><span className="user-admin-eyebrow">BATCH RECORD</span><h2>{selectedBatch.batch_number} · {selectedBatch.product_name}</h2><p>Status: {selectedBatch.status?.replace('_', ' ')} · {selectedBatch.batch_size} {selectedBatch.unit}</p></div><button className="role-cancel-btn" onClick={() => setSelectedBatch(null)}>Close</button></header><p className="batch-record-notice">Step updates are attributed to the signed-in account. This workflow does not provide validated electronic signatures.</p>
        <ol>{selectedBatch.steps.map((step) => <li key={step.id}><span><strong>{step.serial_num}. {step.name}</strong><small>{step.status.replace('_', ' ')}</small></span>{selectedBatch.status === 'in_progress' && (step.status === 'pending' || step.status === 'hold' ? <button className="admin-save-btn" disabled={saving} onClick={() => void updateStep(selectedBatch, step.id, 'in_progress')}>Start step</button> : step.status === 'in_progress' ? <div className="admin-row-actions"><button className="admin-save-btn" disabled={saving} onClick={() => void updateStep(selectedBatch, step.id, 'completed')}>Complete</button>{canReviewQuality && <button className="admin-delete-btn" disabled={saving} onClick={() => void updateStep(selectedBatch, step.id, 'hold')}>Hold</button>}</div> : <span className="status-badge status-ok">Complete</span>)}</li>)}</ol>
        <div className="batch-record-actions">{selectedBatch.status === 'planned' && <button className="admin-create-btn" disabled={saving} onClick={() => void updateBatchStatus(selectedBatch, 'in_progress')}>Start batch</button>}{selectedBatch.status === 'qc_hold' && <button className="admin-create-btn" disabled={saving || !canReviewQuality} onClick={() => void updateBatchStatus(selectedBatch, 'in_progress')}>Resume batch</button>}{selectedBatch.status === 'in_progress' && selectedBatch.steps.every((step) => step.status === 'completed') && <button className="admin-create-btn" disabled={saving} onClick={() => void updateBatchStatus(selectedBatch, 'qa_review')}>Send to QA review</button>}{selectedBatch.status === 'in_progress' && canReviewQuality && <button className="admin-delete-btn" disabled={saving} onClick={() => { const reason = window.prompt('Reason for quality hold:'); if (reason?.trim()) void updateBatchStatus(selectedBatch, 'qc_hold', reason); }}>Place on quality hold</button>}{selectedBatch.status === 'qa_review' && canReviewQuality && <><button className="admin-save-btn" disabled={saving} onClick={() => void updateBatchStatus(selectedBatch, 'released')}>Release batch</button><button className="admin-delete-btn" disabled={saving} onClick={() => { const reason = window.prompt('Reason for rejecting the batch:'); if (reason?.trim()) void updateBatchStatus(selectedBatch, 'rejected', reason); }}>Reject batch</button></>}</div>
      </section>}
    </> : <>
      <form className="operations-create-form" onSubmit={(event) => void createRequest(event)}><h2>New material request</h2><label>Batch<select name="batch_id" required defaultValue=""><option value="" disabled>Select batch</option>{batches.map((item) => <option key={item.id} value={item.id}>{item.batch_number} · {item.product_name}</option>)}</select></label><label>Material<select name="material_id" required defaultValue=""><option value="" disabled>Select material</option>{materials.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.code})</option>)}</select></label><label>Quantity<input name="requested_quantity" type="number" min="0.001" step="0.001" required /></label><button className="admin-create-btn" disabled={saving || batches.length === 0 || materials.length === 0}>{saving ? 'Submitting…' : 'Submit request'}</button></form>
      <div className="data-table-wrapper"><table className="data-table"><thead><tr><th>Request</th><th>Batch</th><th>Requested by</th><th>Status</th><th>Actions</th><th>Submitted</th></tr></thead><tbody>{loading ? <tr><td colSpan={6} className="table-empty">Loading requests…</td></tr> : requests.length === 0 ? <tr><td colSpan={6} className="table-empty">No material requests recorded.</td></tr> : requests.map((request) => <tr key={request.id}><td className="id-cell">{request.request_number}</td><td>{request.batch_number}</td><td>{request.requested_by_name}</td><td>{request.status}</td><td>{request.status === 'pending' ? <div className="admin-row-actions"><button className="admin-save-btn" disabled={saving} onClick={() => void processRequest(request, 'complete')}>Issue stock</button><button className="admin-delete-btn" disabled={saving} onClick={() => void processRequest(request, 'reject')}>Reject</button></div> : request.processed_by_name ?? '—'}</td><td>{new Date(request.created_at).toLocaleString()}</td></tr>)}</tbody></table></div>
    </>}
  </section>;
}
