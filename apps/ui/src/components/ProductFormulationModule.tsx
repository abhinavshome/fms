import { useCallback, useEffect, useState } from 'react';

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
type Product = { id: number; name: string; code: string; strength: string | null; dosage_form: string | null };
type Material = { id: number; name: string; code: string; display_unit: string };
type Formulation = { id: number; name: string; product_name: string | null; version: string; created_at: string; created_by_name: string | null };
type FormulationItem = { material_id: string; quantity: string; unit: string; process_stage: string };

async function parseResponse(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'The request could not be completed.');
  return body;
}

export function ProductFormulationModule({ userId }: { userId: number }) {
  const [tab, setTab] = useState<'products' | 'formulations'>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [formulations, setFormulations] = useState<Formulation[]>([]);
  const [items, setItems] = useState<FormulationItem[]>([{ material_id: '', quantity: '', unit: '', process_stage: 'Manufacturing' }]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [productData, formulationData, catalogData] = await Promise.all([
        fetch(`${api}/api/products`, { credentials: 'include' }).then(parseResponse),
        fetch(`${api}/api/formulations`, { credentials: 'include' }).then(parseResponse),
        fetch(`${api}/api/formulations/catalog`, { credentials: 'include' }).then(parseResponse)
      ]);
      setProducts(productData.products); setFormulations(formulationData.formulations); setMaterials(catalogData.materials);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Unable to load master data.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function createProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/products`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: form.get('name'), code: form.get('code'), strength: form.get('strength') || undefined, dosage_form: form.get('dosage_form') || undefined }) }));
      setNotice('Product created.'); formElement.reset(); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to create product.'); }
    finally { setSaving(false); }
  }

  async function createFormulation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const formElement = event.currentTarget; const form = new FormData(formElement);
    const chosenItems = items.filter((item) => item.material_id && Number(item.quantity) > 0);
    if (!chosenItems.length) { setError('Add at least one material to the formulation.'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      await parseResponse(await fetch(`${api}/api/formulations`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: form.get('name'), product_id: Number(form.get('product_id')) || undefined, version: form.get('version'), created_by_user_id: userId, items: chosenItems.map((item, index) => ({ material_id: Number(item.material_id), process_stage: item.process_stage, quantity: Number(item.quantity), overage_percent: 0, unit: item.unit, serial_num: index + 1 })) }) }));
      setNotice('Formulation created.'); formElement.reset(); setItems([{ material_id: '', quantity: '', unit: '', process_stage: 'Manufacturing' }]); await load();
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'Unable to create formulation.'); }
    finally { setSaving(false); }
  }

  function updateItem(index: number, patch: Partial<FormulationItem>) {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  }

  return <section className="module-page">
    <header className="module-page-header"><div><h1 className="module-page-title">Products &amp; Formulations</h1><p className="module-page-subtitle">Maintain product master data and versioned material composition records.</p></div><span className="data-source-badge is-live">Live database</span></header>
    <div className="user-admin-tabs" role="tablist" aria-label="Product and formulation sections"><button role="tab" aria-selected={tab === 'products'} className={tab === 'products' ? 'is-selected' : ''} onClick={() => setTab('products')}>Products <span>{products.length}</span></button><button role="tab" aria-selected={tab === 'formulations'} className={tab === 'formulations' ? 'is-selected' : ''} onClick={() => setTab('formulations')}>Formulations <span>{formulations.length}</span></button></div>
    {error && <div className="page-error-banner" role="alert">{error}<button onClick={() => void load()}>Retry</button></div>}{notice && <div className="user-admin-alert is-notice" role="status">{notice}</div>}
    {tab === 'products' ? <>
      <form className="operations-create-form" onSubmit={(event) => void createProduct(event)}><h2>Add product</h2><label>Product name<input name="name" required maxLength={160} /></label><label>Product code<input name="code" required maxLength={80} /></label><label>Strength<input name="strength" placeholder="e.g. 500 mg" /></label><label>Dosage form<input name="dosage_form" placeholder="Tablet, capsule, liquid" /></label><button className="admin-create-btn" disabled={saving}>{saving ? 'Saving…' : 'Create product'}</button></form>
      <div className="data-table-wrapper"><table className="data-table"><thead><tr><th>Product</th><th>Code</th><th>Strength</th><th>Dosage form</th></tr></thead><tbody>{loading ? <tr><td colSpan={4} className="table-empty">Loading products…</td></tr> : products.length === 0 ? <tr><td colSpan={4} className="table-empty">No products recorded.</td></tr> : products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong></td><td>{product.code}</td><td>{product.strength ?? '—'}</td><td>{product.dosage_form ?? '—'}</td></tr>)}</tbody></table></div>
    </> : <>
      <form className="operations-create-form formulation-create-form" onSubmit={(event) => void createFormulation(event)}><h2>Create formulation version</h2><label>Formulation name<input name="name" required maxLength={160} /></label><label>Product<select name="product_id" defaultValue=""><option value="">Unlinked product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} ({product.code})</option>)}</select></label><label>Version<input name="version" required defaultValue="1.0" /></label>
        <fieldset className="formulation-item-editor"><legend>Composition items</legend>{items.map((item, index) => <div className="formulation-item-row" key={index}><label>Material<select value={item.material_id} required onChange={(event) => { const material = materials.find((entry) => entry.id === Number(event.target.value)); updateItem(index, { material_id: event.target.value, unit: material?.display_unit ?? '' }); }}><option value="">Select material</option>{materials.map((material) => <option key={material.id} value={material.id}>{material.name} ({material.code})</option>)}</select></label><label>Process stage<input value={item.process_stage} required onChange={(event) => updateItem(index, { process_stage: event.target.value })} /></label><label>Quantity per 100,000 units<input type="number" min="0.0001" step="0.0001" value={item.quantity} required onChange={(event) => updateItem(index, { quantity: event.target.value })} /></label><label>Unit<input value={item.unit} required onChange={(event) => updateItem(index, { unit: event.target.value })} /></label>{items.length > 1 && <button type="button" className="admin-delete-btn" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>}</div>)}<button type="button" className="role-cancel-btn" onClick={() => setItems((current) => [...current, { material_id: '', quantity: '', unit: '', process_stage: 'Manufacturing' }])}>+ Add composition item</button></fieldset>
        <button className="admin-create-btn" disabled={saving || materials.length === 0}>{saving ? 'Saving…' : 'Create formulation'}</button>{materials.length === 0 && <small>Create material records in Inventory before adding formulation composition.</small>}
      </form>
      <div className="data-table-wrapper"><table className="data-table"><thead><tr><th>Name</th><th>Product</th><th>Version</th><th>Created by</th><th>Created</th></tr></thead><tbody>{loading ? <tr><td colSpan={5} className="table-empty">Loading formulations…</td></tr> : formulations.length === 0 ? <tr><td colSpan={5} className="table-empty">No formulations recorded.</td></tr> : formulations.map((formulation) => <tr key={formulation.id}><td><strong>{formulation.name}</strong></td><td>{formulation.product_name ?? '—'}</td><td>{formulation.version}</td><td>{formulation.created_by_name ?? '—'}</td><td>{new Date(formulation.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div>
    </>}
  </section>;
}
