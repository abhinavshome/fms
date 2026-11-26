import { useEffect, useState } from 'react';
import { kpis as demoKpis, type Kpi } from '../data/dashboardData';

type LiveKpis = {
  batches_in_progress: number;
  batches_released_today: number;
  batches_this_month: number;
  open_rm_requests: number;
  low_stock_items: number;
  rm_requests_rejected_this_week: number;
  open_deviations: number;
  overdue_maintenance: number;
};

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

function formatKpis(values: LiveKpis): Kpi[] {
  return [
    { id: 'active-batches', label: 'Batches in progress', value: String(values.batches_in_progress), detail: 'Current production workload', trend: 'Live database count', tone: 'info' },
    { id: 'released-today', label: 'Batches released today', value: String(values.batches_released_today), detail: 'Released since local day start', trend: 'Live database count', tone: 'approved' },
    { id: 'month-batches', label: 'Active batches this month', value: String(values.batches_this_month), detail: 'Planned, active, held, review or released', trend: 'Live database count', tone: 'info' },
    { id: 'open-requests', label: 'Open material requests', value: String(values.open_rm_requests), detail: 'Waiting for warehouse processing', trend: 'Live database count', tone: values.open_rm_requests ? 'pending' : 'approved' },
    { id: 'low-stock', label: 'Low-stock materials', value: String(values.low_stock_items), detail: 'Approved stock below reorder level', trend: 'Live database count', tone: values.low_stock_items ? 'pending' : 'approved' },
    { id: 'rejected-requests', label: 'Rejected requests this week', value: String(values.rm_requests_rejected_this_week), detail: 'Rejected material requests in the last 7 days', trend: 'Live database count', tone: values.rm_requests_rejected_this_week ? 'critical' : 'approved' },
    { id: 'open-deviations', label: 'Open deviations', value: String(values.open_deviations), detail: 'Quality records not yet closed', trend: 'Live database count', tone: values.open_deviations ? 'critical' : 'approved' },
    { id: 'overdue-maintenance', label: 'Overdue maintenance', value: String(values.overdue_maintenance), detail: 'Calibration and PM tasks past due', trend: 'Live database count', tone: values.overdue_maintenance ? 'critical' : 'approved' }
  ];
}

export function KpiGrid() {
  const [items, setItems] = useState<Kpi[]>(demoKpis);
  const [source, setSource] = useState<'demo' | 'live'>('demo');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    fetch(`${api}/api/dashboard/kpis`, { credentials: 'include' })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? 'Dashboard data unavailable.');
        if (!ignore) {
          setItems(formatKpis(body.kpis));
          setSource('live');
        }
      })
      .catch(() => { if (!ignore) setSource('demo'); })
      .finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, []);

  return (
    <section className="kpi-section" aria-label="Key Operational Performance Indicators">
      <div className="section-title-row">
        <div><h2 className="section-title">Plant Key Performance Indicators</h2><p className="section-subtitle">Operational counts from the database. Demo figures are shown when the API is unavailable.</p></div>
        <div className={`data-source-badge ${source === 'live' ? 'is-live' : ''}`} aria-live="polite">{loading ? 'Loading data…' : source === 'live' ? 'Live database' : 'Demo data'}</div>
      </div>
      <div className="kpi-grid">
        {items.map((kpi) => <article key={kpi.id} className={`kpi-card tone-${kpi.tone}`} aria-labelledby={`kpi-title-${kpi.id}`}>
          <div className="kpi-card-header"><span id={`kpi-title-${kpi.id}`} className="kpi-label">{kpi.label}</span><span className={`kpi-tone-badge tone-${kpi.tone}`}>{kpi.tone === 'critical' ? 'Critical' : kpi.tone === 'pending' ? 'Attention' : kpi.tone === 'approved' ? 'Normal' : 'Active'}</span></div>
          <div className="kpi-main-val"><span className="kpi-value">{kpi.value}</span>{kpi.unit && <span className="kpi-unit">{kpi.unit}</span>}</div>
          <p className="kpi-detail">{kpi.detail}</p>
          <div className="kpi-footer"><span className="kpi-trend">{kpi.trend}</span></div>
        </article>)}
      </div>
    </section>
  );
}
