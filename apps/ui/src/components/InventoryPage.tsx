import { useState, useEffect, useCallback } from 'react';

const API = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

type Material = {
  id: number;
  name: string;
  code: string;
  category: string;
  display_unit: string;
  specification?: string;
  reorder_level: number;
  current_stock: number;
  quarantined_stock: number;
  created_at: string;
};
type InventoryLot = { id: number; material_id: number; material_name: string; material_code: string; lot_number: string; quantity: number; unit: string; expiry_date: string | null; status: string; created_at: string };

type ModalState = 'none' | 'add-item' | 'item-in' | 'item-out';

export function InventoryPage({ online, canReviewLots }: { online: boolean; canReviewLots: boolean }) {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [lots, setLots] = useState<InventoryLot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<ModalState>('none');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Add Item form state
  const [addForm, setAddForm] = useState({
    name: '',
    code: '',
    category: 'excipient',
    display_unit: 'kg',
    specification: '',
    reorder_level: '0'
  });

  // Item In form state
  const [inForm, setInForm] = useState({
    material_id: '',
    lot_number: '',
    quantity: '',
    unit: 'kg',
    supplier: '',
    invoice_ref: '',
    expiry_date: ''
  });

  // Item Out form state
  const [outForm, setOutForm] = useState({
    material_id: '',
    quantity: '',
    reason: ''
  });

  const fetchMaterials = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [materialsResponse, lotsResponse] = await Promise.all([
        fetch(`${API}/api/materials`, { credentials: 'include' }),
        fetch(`${API}/api/materials/lots`, { credentials: 'include' })
      ]);
      const [body, lotBody] = await Promise.all([materialsResponse.json(), lotsResponse.json()]);
      if (!materialsResponse.ok) throw new Error(body.error ?? 'Failed to load inventory');
      if (!lotsResponse.ok) throw new Error(lotBody.error ?? 'Failed to load lots');
      setMaterials(body.materials);
      setLots(lotBody.lots);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMaterials();
  }, [fetchMaterials]);

  const filtered = materials.filter(
    m =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.code.toLowerCase().includes(search.toLowerCase())
  );

  async function reviewLot(lot: InventoryLot, status: 'approved' | 'rejected') {
    const action = status === 'approved' ? 'release this lot for use' : 'reject this lot';
    if (!window.confirm(`Quality review: ${action} ${lot.lot_number} (${lot.material_name})?`)) return;
    setSubmitting(true); setFormError('');
    try {
      const response = await fetch(`${API}/api/materials/lots/${lot.id}/status`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? 'Unable to update lot status.');
      await fetchMaterials();
    } catch (reviewError) { setFormError(reviewError instanceof Error ? reviewError.message : 'Unable to review lot.'); }
    finally { setSubmitting(false); }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError('');
    try {
      const r = await fetch(`${API}/api/materials`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...addForm,
          reorder_level: parseFloat(addForm.reorder_level) || 0
        })
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? 'Failed to create item');
      setModal('none');
      setAddForm({ name: '', code: '', category: 'excipient', display_unit: 'kg', specification: '', reorder_level: '0' });
      fetchMaterials();
    } catch (e: any) {
      setFormError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleItemIn(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError('');
    try {
      const payload: any = {
        material_id: parseInt(inForm.material_id, 10),
        lot_number: inForm.lot_number,
        quantity: parseFloat(inForm.quantity),
        unit: inForm.unit,
        supplier: inForm.supplier || undefined,
        invoice_ref: inForm.invoice_ref || undefined,
        expiry_date: inForm.expiry_date || undefined
      };
      const r = await fetch(`${API}/api/materials/item-in`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? 'Failed to record receipt');
      setModal('none');
      setInForm({ material_id: '', lot_number: '', quantity: '', unit: 'kg', supplier: '', invoice_ref: '', expiry_date: '' });
      fetchMaterials();
    } catch (e: any) {
      setFormError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleItemOut(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError('');
    try {
      const r = await fetch(`${API}/api/materials/item-out`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          material_id: parseInt(outForm.material_id, 10),
          quantity: parseFloat(outForm.quantity),
          reason: outForm.reason
        })
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? 'Failed to issue material');
      setModal('none');
      setOutForm({ material_id: '', quantity: '', reason: '' });
      fetchMaterials();
    } catch (e: any) {
      setFormError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  const categoryLabel: Record<string, string> = {
    api: 'API',
    excipient: 'Excipient',
    packing: 'Packaging',
    other: 'Other'
  };

  return (
    <div className="module-page">
      <div className="module-page-header">
        <div>
          <h1 className="module-page-title">Inventory</h1>
          <p className="module-page-subtitle">Material master, quarantined receipts, quality review, and FEFO-controlled issue</p>
        </div>
        <div className="module-page-actions">
          <button className="btn btn-secondary" onClick={() => { setFormError(''); setModal('item-out'); }}>Item Out</button>
          <button className="btn btn-secondary" onClick={() => { setFormError(''); setModal('item-in'); }}>Item In</button>
          <button className="btn btn-primary" onClick={() => { setFormError(''); setModal('add-item'); }}>+ Add Item</button>
        </div>
      </div>

      <div className="module-toolbar">
        <input
          type="search"
          placeholder="Search by material name or code..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="module-search-input"
        />
        {!online && <span className="offline-badge">Offline – connecting...</span>}
      </div>

      {error && (
        <div className="page-error-banner">
          {error} <button onClick={fetchMaterials}>Retry</button>
        </div>
      )}

      {loading ? (
        <div className="page-loading">Loading inventory data...</div>
      ) : (
        <div className="data-table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Item ID</th>
                <th>Item Name</th>
                <th>Category</th>
                <th>Released Stock</th>
                <th>Quarantined</th>
                <th>Unit</th>
                <th>Reorder Level</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="table-empty">
                    No materials found. Use "+ Add Item" to register your first material.
                  </td>
                </tr>
              )}
              {filtered.map(m => {
                const stockNum = parseFloat(m.current_stock as any) || 0;
                const reorderNum = parseFloat(m.reorder_level as any) || 0;
                const isLow = reorderNum > 0 && stockNum < reorderNum;

                return (
                  <tr key={m.id} className={isLow ? 'row-warning' : ''}>
                    <td className="id-cell">{m.id}</td>
                    <td className="name-cell">
                      <strong>{m.name}</strong>
                      <span className="code-text" style={{fontSize: '11px', color: 'var(--text-muted)'}}>{m.code}</span>
                      {m.specification && <small className="spec-note">{m.specification}</small>}
                    </td>
                    <td>{categoryLabel[m.category] ?? m.category}</td>
                    <td className={isLow ? 'stock-low' : 'stock-ok'}>
                      {stockNum.toFixed(2)}
                    </td>
                    <td>{(parseFloat(m.quarantined_stock as any) || 0).toFixed(2)}</td>
                    <td>{m.display_unit}</td>
                    <td>{reorderNum}</td>
                    <td>
                      {isLow ? (
                        <span className="status-badge status-critical">Low Stock</span>
                      ) : (
                        <span className="status-badge status-ok">In Stock</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <section className="inventory-quarantine-section" aria-labelledby="quarantine-heading">
        <div><h2 id="quarantine-heading">Received lots awaiting quality review</h2><p>New receipts remain unavailable for issue until a Quality role reviews the lot.</p></div>
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <div className="data-table-wrapper"><table className="data-table"><thead><tr><th>Material / code</th><th>Lot number</th><th>Quantity</th><th>Expiry</th><th>Status</th>{canReviewLots && <th>Quality action</th>}</tr></thead><tbody>
          {lots.filter((lot) => lot.status === 'quarantined').length === 0 ? <tr><td colSpan={canReviewLots ? 6 : 5} className="table-empty">No lots are awaiting review.</td></tr> : lots.filter((lot) => lot.status === 'quarantined').map((lot) => <tr key={lot.id}><td>{lot.material_name}<small className="spec-note">{lot.material_code}</small></td><td>{lot.lot_number}</td><td>{Number(lot.quantity).toFixed(3)} {lot.unit}</td><td>{lot.expiry_date ? new Date(lot.expiry_date).toLocaleDateString() : '—'}</td><td><span className="status-badge status-critical">Quarantined</span></td>{canReviewLots && <td><div className="admin-row-actions"><button className="admin-save-btn" disabled={submitting} onClick={() => void reviewLot(lot, 'approved')}>Release</button><button className="admin-delete-btn" disabled={submitting} onClick={() => void reviewLot(lot, 'rejected')}>Reject</button></div></td>}</tr>)}
        </tbody></table></div>
        {!canReviewLots && <p className="inventory-review-note">Only a user assigned a QA/QC/Quality role or the System Administrator can review lots.</p>}
      </section>

      {/* Modals */}
      {modal !== 'none' && (
        <div className="modal-overlay" onClick={() => setModal('none')} role="dialog" aria-modal="true">
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            {/* Modal: Add Item */}
            {modal === 'add-item' && (
              <form onSubmit={handleAddItem}>
                <div className="modal-header">
                  <h2>Add Master Item</h2>
                  <button type="button" className="modal-close" onClick={() => setModal('none')}>✕</button>
                </div>
                <div className="modal-body">
                  <div className="form-grid-2">
                    <label className="form-label">
                      Item Name *
                      <input className="form-input" required value={addForm.name} onChange={e => setAddForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Paracetamol IP" />
                    </label>
                    <label className="form-label">
                      Item Code *
                      <input className="form-input" required value={addForm.code} onChange={e => setAddForm(p => ({ ...p, code: e.target.value }))} placeholder="e.g. RM-PARA-001" />
                    </label>
                    <label className="form-label">
                      Category
                      <select className="form-input" value={addForm.category} onChange={e => setAddForm(p => ({ ...p, category: e.target.value }))}>
                        <option value="api">API</option>
                        <option value="excipient">Excipient</option>
                        <option value="packing">Packaging</option>
                        <option value="other">Other</option>
                      </select>
                    </label>
                    <label className="form-label">
                      Display Unit *
                      <input className="form-input" required value={addForm.display_unit} onChange={e => setAddForm(p => ({ ...p, display_unit: e.target.value }))} placeholder="kg, L, g, units" />
                    </label>
                    <label className="form-label">
                      Specification
                      <input className="form-input" value={addForm.specification} onChange={e => setAddForm(p => ({ ...p, specification: e.target.value }))} placeholder="IP / BP / USP / IH" />
                    </label>
                    <label className="form-label">
                      Reorder Level
                      <input className="form-input" type="number" min="0" step="0.01" value={addForm.reorder_level} onChange={e => setAddForm(p => ({ ...p, reorder_level: e.target.value }))} />
                    </label>
                  </div>
                  {formError && <p className="form-error">{formError}</p>}
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setModal('none')}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : 'Add Item'}</button>
                </div>
              </form>
            )}

            {/* Modal: Item In */}
            {modal === 'item-in' && (
              <form onSubmit={handleItemIn}>
                <div className="modal-header">
                  <h2>Item In — Record Receipt</h2>
                  <button type="button" className="modal-close" onClick={() => setModal('none')}>✕</button>
                </div>
                <div className="modal-body">
                  <div className="form-grid-2">
                    <label className="form-label" style={{ gridColumn: '1 / -1' }}>
                      Material *
                      <select
                        className="form-input"
                        required
                        value={inForm.material_id}
                        onChange={e => {
                          const idVal = e.target.value;
                          const mat = materials.find(m => m.id === parseInt(idVal, 10));
                          setInForm(p => ({
                            ...p,
                            material_id: idVal,
                            unit: mat?.display_unit || 'kg'
                          }));
                        }}
                      >
                        <option value="">Select material to receive...</option>
                        {materials.map(m => (
                          <option key={m.id} value={m.id}>{m.name} ({m.code})</option>
                        ))}
                      </select>
                    </label>
                    <label className="form-label">
                      Lot / Batch Number *
                      <input className="form-input" required value={inForm.lot_number} onChange={e => setInForm(p => ({ ...p, lot_number: e.target.value }))} placeholder="e.g. LOT-2026-09" />
                    </label>
                    <label className="form-label">
                      Quantity *
                      <input className="form-input" type="number" required min="0.001" step="0.001" value={inForm.quantity} onChange={e => setInForm(p => ({ ...p, quantity: e.target.value }))} />
                    </label>
                    <label className="form-label">
                      Unit
                      <input className="form-input" value={inForm.unit} onChange={e => setInForm(p => ({ ...p, unit: e.target.value }))} />
                    </label>
                    <label className="form-label">
                      Supplier Name
                      <input className="form-input" value={inForm.supplier} onChange={e => setInForm(p => ({ ...p, supplier: e.target.value }))} placeholder="Supplier / Vendor" />
                    </label>
                    <label className="form-label">
                      Invoice / GRN Ref
                      <input className="form-input" value={inForm.invoice_ref} onChange={e => setInForm(p => ({ ...p, invoice_ref: e.target.value }))} placeholder="GRN-2026-042" />
                    </label>
                    <label className="form-label">
                      Expiry Date
                      <input className="form-input" type="date" value={inForm.expiry_date} onChange={e => setInForm(p => ({ ...p, expiry_date: e.target.value }))} />
                    </label>
                  </div>
                  {formError && <p className="form-error">{formError}</p>}
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setModal('none')}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? 'Recording...' : 'Record Receipt'}</button>
                </div>
              </form>
            )}

            {/* Modal: Item Out */}
            {modal === 'item-out' && (
              <form onSubmit={handleItemOut}>
                <div className="modal-header">
                  <h2>Item Out — Record Stock Issue</h2>
                  <button type="button" className="modal-close" onClick={() => setModal('none')}>✕</button>
                </div>
                <div className="modal-body">
                  <div className="form-grid-2">
                    <label className="form-label" style={{ gridColumn: '1 / -1' }}>
                      Material *
                      <select className="form-input" required value={outForm.material_id} onChange={e => setOutForm(p => ({ ...p, material_id: e.target.value }))}>
                        <option value="">Select material to issue...</option>
                        {materials.map(m => (
                          <option key={m.id} value={m.id}>
                            {m.name} — Available: {parseFloat(m.current_stock as any).toFixed(2)} {m.display_unit}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="form-label">
                      Quantity to Issue *
                      <input className="form-input" type="number" required min="0.001" step="0.001" value={outForm.quantity} onChange={e => setOutForm(p => ({ ...p, quantity: e.target.value }))} />
                    </label>
                    <label className="form-label" style={{ gridColumn: '1 / -1' }}>
                      Reason / Dispensation Note *
                      <input className="form-input" required value={outForm.reason} onChange={e => setOutForm(p => ({ ...p, reason: e.target.value }))} placeholder="e.g. Sampling, Batch Dispensing, Wastage" />
                    </label>
                  </div>
                  {formError && <p className="form-error">{formError}</p>}
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setModal('none')}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? 'Issuing...' : 'Confirm Issue'}</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

