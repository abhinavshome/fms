import { useEffect, useState } from 'react';
import { alerts as demoAlerts, type AlertItem } from '../data/dashboardData';

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export function AlertsPanel() {
  const [items, setItems] = useState<AlertItem[]>(demoAlerts);
  const [source, setSource] = useState<'demo' | 'live'>('demo');
  useEffect(() => {
    let ignore = false;
    fetch(`${api}/api/dashboard/alerts`, { credentials: 'include' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? 'Alerts unavailable.');
        if (ignore) return;
        if (body.alerts?.length) {
          setItems(body.alerts.map((item: AlertItem) => ({ ...item, tone: item.tone === 'critical' ? 'critical' : 'pending' })));
          setSource('live');
        } else {
          setItems([]);
          setSource('live');
        }
      })
      .catch(() => { if (!ignore) { setItems(demoAlerts); setSource('demo'); } });
    return () => { ignore = true; };
  }, []);

  return <aside className="table-card alerts-panel-card" aria-labelledby="alerts-panel-heading">
    <div className="table-card-header"><div><h3 id="alerts-panel-heading" className="card-title">Plant Alerts</h3><p className="card-subtitle">Low stock, quality holds, rejected batches and open requests</p></div><span className={`data-source-badge ${source === 'live' ? 'is-live' : ''}`}>{source === 'live' ? `${items.length} live` : 'Demo'}</span></div>
    <div className="alerts-container">{items.length === 0 ? <p className="system-activity-empty">No active database alerts.</p> : items.map((alert) => <article key={alert.id} className={`alert-card-item tone-${alert.tone}`}>
      <div className="alert-badge-row"><span className={`alert-category-pill tone-${alert.tone}`}>{alert.category}</span><span className="alert-priority-tag">{alert.tone === 'critical' ? 'High priority' : 'Attention'}</span></div>
      <h4 className="alert-item-title">{alert.title}</h4><p className="alert-item-desc">{alert.description}</p>
      <div className="alert-item-footer"><span className="alert-owner-meta">{alert.owner}</span><time className="alert-time-meta">{alert.timestamp}</time></div>
    </article>)}</div>
    <div className="table-card-footer"><span className="footer-summary-note">Live alerts are derived from inventory, batch and material request records.</span></div>
  </aside>;
}
