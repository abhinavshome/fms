import { useEffect, useMemo, useState } from 'react';
import { recentBatches as demoBatches, type RecentBatch } from '../data/dashboardData';

type ApiBatch = { batch_number: string; status: string; created_at: string; updated_at: string; product_name: string | null; owner_name: string | null; stage_name: string | null };
const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

function displayStatus(status: string): RecentBatch['status'] {
  const labels: Record<string, RecentBatch['status']> = { in_progress: 'In process', planned: 'In process', released: 'Released', qc_hold: 'QC hold', qa_review: 'QA review', rejected: 'Rejected' };
  return labels[status] ?? 'In process';
}

export function RecentBatchesTable({ searchQuery }: { searchQuery?: string }) {
  const [filterStage, setFilterStage] = useState('all');
  const [batches, setBatches] = useState<RecentBatch[]>(demoBatches);
  const [source, setSource] = useState<'demo' | 'live'>('demo');

  useEffect(() => {
    let ignore = false;
    fetch(`${api}/api/dashboard/recent-batches`, { credentials: 'include' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? 'Unable to load batches.');
        const rows: ApiBatch[] = body.batches ?? [];
        if (ignore) return;
        if (rows.length) {
          setBatches(rows.map((batch) => ({
            batchNo: batch.batch_number,
            product: batch.product_name ?? 'Product not assigned',
            stage: batch.stage_name ?? displayStatus(batch.status),
            status: displayStatus(batch.status),
            date: new Date(batch.created_at).toLocaleDateString(),
            owner: batch.owner_name ?? 'Unassigned',
            role: 'Assigned team',
            updatedAt: new Date(batch.updated_at).toLocaleString()
          })));
          setSource('live');
        } else {
          setBatches(demoBatches);
          setSource('demo');
        }
      })
      .catch(() => { if (!ignore) { setBatches(demoBatches); setSource('demo'); } });
    return () => { ignore = true; };
  }, []);

  const filteredBatches = useMemo(() => batches.filter((batch) => {
    const query = searchQuery?.toLowerCase() ?? '';
    const matchesSearch = !query || `${batch.batchNo} ${batch.product} ${batch.owner}`.toLowerCase().includes(query);
    const matchesStage = filterStage === 'all' || batch.stage.toLowerCase().includes(filterStage.toLowerCase());
    return matchesSearch && matchesStage;
  }), [batches, filterStage, searchQuery]);

  return (
    <article className="table-card recent-batches-card">
      <div className="table-card-header"><div><h3 className="card-title">Recent Batches</h3><p className="card-subtitle">Latest manufacturing records and current disposition</p></div>
        <div className="table-action-filters"><span className={`data-source-badge ${source === 'live' ? 'is-live' : ''}`}>{source === 'live' ? 'Live' : 'Demo'}</span><label htmlFor="stage-filter" className="sr-only">Filter by stage</label><select id="stage-filter" value={filterStage} onChange={(event) => setFilterStage(event.target.value)} className="table-stage-select" aria-label="Filter batches by process stage"><option value="all">All Process Stages</option><option value="Compression">Compression</option><option value="QC">QC</option><option value="QA">QA</option><option value="Finished">Finished Goods</option></select></div>
      </div>
      <div className="table-responsive-wrapper"><table className="enterprise-table" aria-label="Recent manufacturing batches"><thead><tr><th>Batch No.</th><th>Product</th><th>Stage</th><th>Status</th><th>Date</th><th>Who / When</th></tr></thead><tbody>
        {filteredBatches.length === 0 ? <tr><td colSpan={6} className="table-empty-cell">No matching batches found.</td></tr> : filteredBatches.map((batch) => {
          const tone = batch.status === 'Released' ? 'approved' : batch.status === 'QC hold' || batch.status === 'Rejected' ? 'critical' : batch.status === 'QA review' ? 'pending' : 'info';
          return <tr key={batch.batchNo} className="table-row"><td className="batch-number-cell"><span className="batch-code-badge">{batch.batchNo}</span></td><td className="product-name-cell"><strong>{batch.product}</strong></td><td className="stage-cell"><span className="stage-tag">{batch.stage}</span></td><td className="status-cell"><span className={`status-pill tone-${tone}`}><span className="status-dot" aria-hidden="true" />{batch.status}</span></td><td className="date-cell">{batch.date}</td><td className="audit-who-when-cell"><div className="audit-signature-box"><span className="audit-owner">{batch.owner}</span><span className="audit-role-tag">{batch.role}</span><time className="audit-timestamp">{batch.updatedAt}</time></div></td></tr>;
        })}
      </tbody></table></div>
      <div className="table-card-footer"><span className="footer-summary-note">Showing <strong>{filteredBatches.length}</strong> {source === 'live' ? 'database' : 'sample'} batches</span></div>
    </article>
  );
}
