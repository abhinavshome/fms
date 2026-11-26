import { useEffect, useState } from 'react';
import { pendingApprovals as demoApprovals, type PendingApproval } from '../data/dashboardData';

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export function PendingApprovals() {
  const [items, setItems] = useState<PendingApproval[]>(demoApprovals);
  const [source, setSource] = useState<'demo' | 'live'>('demo');
  useEffect(() => {
    let ignore = false;
    fetch(`${api}/api/dashboard/approvals`, { credentials: 'include' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? 'Review queue unavailable.');
        if (!ignore) { setItems(body.approvals ?? []); setSource('live'); }
      })
      .catch(() => { if (!ignore) { setItems(demoApprovals); setSource('demo'); } });
    return () => { ignore = true; };
  }, []);

  return <article className="table-card pending-approvals-card" aria-labelledby="approvals-heading">
    <div className="table-card-header"><div><h3 id="approvals-heading" className="card-title">Review Queue</h3><p className="card-subtitle">QA review batches and material requests awaiting action</p></div><span className={`data-source-badge ${source === 'live' ? 'is-live' : ''}`}>{source === 'live' ? `${items.length} live` : 'Demo'}</span></div>
    <div className="approvals-list-container">{items.length === 0 ? <p className="system-activity-empty">No pending review items.</p> : items.map((item) => <div key={item.id} className={`approval-row-item tone-${item.tone}`}>
      <div className="approval-info"><div className="approval-title-line"><strong className="approval-item-name">{item.item}</strong><span className={`approval-due-badge tone-${item.tone}`}>{item.due}</span></div>
        <div className="approval-metadata"><span className="approval-type-pill">{item.type}</span><span className="approval-role-target">Queue: <strong>{item.role}</strong></span></div>
        <div className="approval-signature-meta"><span>Requested by: <strong>{item.requestedBy}</strong></span><time className="approval-time">{item.requestedAt}</time></div>
      </div><span className="approval-sign-btn is-disabled">Review in module</span>
    </div>)}</div>
    <div className="table-card-footer"><span className="footer-summary-note">Queue status is live. This dashboard does not perform electronic signatures.</span></div>
  </article>;
}
