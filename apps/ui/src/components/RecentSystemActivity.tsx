import { useCallback, useEffect, useState } from 'react';

type ActivityItem = {
  id: number;
  entity: string;
  entity_id: number | null;
  action: string;
  reason: string | null;
  created_at: string;
  performed_by: string | null;
  performed_by_email: string | null;
};

const api = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export function RecentSystemActivity() {
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch(`${api}/api/dashboard/activity`, { credentials: 'include' });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? 'Activity is unavailable.');
      setActivity(body.activity);
      setError('');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Activity is unavailable.');
    } finally { setRefreshing(false); }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return (
    <section className="system-activity-panel" aria-labelledby="system-activity-title">
      <div className="system-activity-heading">
        <div><span className="user-admin-eyebrow">ADMINISTRATOR VIEW</span><h2 id="system-activity-title">Recent system activity</h2><p>Latest successful changes · refreshes every 30 seconds</p></div>
        <button className="role-cancel-btn" type="button" onClick={() => void refresh()} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
        <span className="system-activity-count">{activity.length} recent</span>
      </div>
      {error ? <p className="system-activity-empty" role="status">{error}</p> : activity.length === 0 ? <p className="system-activity-empty">No recorded changes yet. New successful changes will appear here.</p> : (
        <ol className="system-activity-list">
          {activity.map((item) => (
            <li key={item.id}>
              <span className="system-activity-marker" aria-hidden="true" />
              <div className="system-activity-detail">
                <strong>{item.performed_by || item.performed_by_email || 'Former user'}</strong>
                <span>{item.action} · {item.entity}{item.entity_id ? ` #${item.entity_id}` : ''}</span>
              </div>
              <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
