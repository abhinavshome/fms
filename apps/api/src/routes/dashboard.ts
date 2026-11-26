import { Router } from 'express';
import { db } from '../db.js';
import { requireAdmin } from '../middleware/access.js';

export const dashboardRouter = Router();

dashboardRouter.get('/activity', requireAdmin, async (_request, response) => {
  try {
    const activity = await db.manyOrNone(
      `SELECT a.id, a.entity, a.entity_id, a.action, a.reason, a.created_at,
              u.name AS performed_by, u.email AS performed_by_email
       FROM audit_log a LEFT JOIN users u ON u.id = a.performed_by_user_id
       ORDER BY a.created_at DESC, a.id DESC LIMIT 50`
    );
    response.json({ activity });
  } catch (error) {
    console.error('Unable to load dashboard activity:', error);
    response.status(503).json({ error: 'Unable to load recent system activity.' });
  }
});

// GET /api/dashboard/kpis — live KPI figures computed directly from database
dashboardRouter.get('/kpis', async (_req, res) => {
  try {
    const [batches, openRm, lowStock, rejectedRm, deviations, overdueMaintenance] = await Promise.all([
      db.one(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'in_progress') AS in_progress,
          COUNT(*) FILTER (WHERE status = 'released' AND updated_at >= date_trunc('day', now())) AS released_today,
          COUNT(*) FILTER (WHERE status IN ('planned','in_progress','qc_hold','qa_review','released') AND created_at >= date_trunc('month', now())) AS this_month
        FROM batches
      `),
      db.one(`SELECT COUNT(*) AS open FROM rm_requests WHERE status = 'pending'`),
      db.one(`
        SELECT COUNT(DISTINCT m.id) AS low_stock
        FROM materials m
        WHERE m.reorder_level > 0
        AND COALESCE((SELECT SUM(ii.quantity) FROM inventory_items ii WHERE ii.material_id = m.id AND ii.status = 'approved'), 0) < m.reorder_level
      `),
      db.one(`SELECT COUNT(*) AS rejected FROM rm_requests WHERE status = 'rejected' AND updated_at >= now() - interval '7 days'`),
      db.one(`SELECT count(*) AS open FROM deviations WHERE status != 'closed'`),
      db.one(`SELECT count(*) AS overdue FROM maintenance_tasks WHERE status IN ('scheduled','in_progress') AND due_date < CURRENT_DATE`)
    ]);

    res.json({
      kpis: {
        batches_in_progress: parseInt(batches.in_progress, 10),
        batches_released_today: parseInt(batches.released_today, 10),
        batches_this_month: parseInt(batches.this_month, 10),
        open_rm_requests: parseInt(openRm.open, 10),
        low_stock_items: parseInt(lowStock.low_stock, 10),
        rm_requests_rejected_this_week: parseInt(rejectedRm.rejected, 10),
        open_deviations: parseInt(deviations.open, 10),
        overdue_maintenance: parseInt(overdueMaintenance.overdue, 10)
      }
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch dashboard KPIs' });
  }
});

// GET /api/dashboard/recent-batches — live list for dashboard
dashboardRouter.get('/recent-batches', async (_req, res) => {
  try {
    const rows = await db.any(`
      SELECT b.id, b.batch_number, b.status, b.created_at, b.updated_at,
             p.name AS product_name, u.name AS owner_name,
             (SELECT bs.name FROM batch_steps bs WHERE bs.batch_id = b.id ORDER BY bs.serial_num DESC LIMIT 1) AS stage_name
      FROM batches b
      LEFT JOIN products p ON p.id = b.product_id
      LEFT JOIN users u ON u.id = b.created_by_user_id
      WHERE b.status != 'cancelled'
      ORDER BY b.created_at DESC
      LIMIT 10
    `);
    res.json({ batches: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to fetch recent batches' });
  }
});

dashboardRouter.get('/alerts', async (_request, response) => {
  try {
    const [stockAlerts, heldBatches, openRequests, openDeviations, overdueTasks] = await Promise.all([
      db.any(`
        SELECT m.id, m.name, m.code, m.display_unit, m.reorder_level,
               COALESCE(SUM(ii.quantity), 0) AS current_stock
        FROM materials m LEFT JOIN inventory_items ii ON ii.material_id = m.id AND ii.status = 'approved'
        WHERE m.reorder_level > 0 GROUP BY m.id
        HAVING COALESCE(SUM(ii.quantity), 0) < m.reorder_level ORDER BY m.name LIMIT 20
      `),
      db.any(`SELECT id, batch_number, status, updated_at FROM batches WHERE status IN ('qc_hold','rejected') ORDER BY updated_at DESC LIMIT 20`),
      db.any(`SELECT r.id, r.request_number, r.created_at, b.batch_number FROM rm_requests r JOIN batches b ON b.id = r.batch_id WHERE r.status = 'pending' ORDER BY r.created_at ASC LIMIT 20`),
      db.any(`SELECT id, deviation_number, title, severity, created_at FROM deviations WHERE status != 'closed' ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, created_at DESC LIMIT 20`),
      db.any(`SELECT t.id, t.activity, t.due_date, e.equipment_tag, e.name AS equipment_name FROM maintenance_tasks t JOIN equipment e ON e.id = t.equipment_id WHERE t.status IN ('scheduled','in_progress') AND t.due_date < CURRENT_DATE ORDER BY t.due_date LIMIT 20`)
    ]);
    const alerts = [
      ...stockAlerts.map((item: any) => ({ id: `stock-${item.id}`, category: 'Low stock', title: item.name, description: `${item.current_stock} available; reorder level is ${item.reorder_level} ${item.display_unit ?? ''}`.trim(), owner: item.code, timestamp: 'Current', tone: 'pending' })),
      ...heldBatches.map((batch: any) => ({ id: `batch-${batch.id}`, category: batch.status === 'rejected' ? 'Rejected batch' : 'Quality hold', title: batch.batch_number, description: `Batch status is ${batch.status.replace('_', ' ')}. Review and document disposition.`, owner: 'Production / Quality', timestamp: new Date(batch.updated_at).toLocaleString(), tone: 'critical' })),
      ...openRequests.map((item: any) => ({ id: `request-${item.id}`, category: 'Material request', title: item.request_number, description: `Pending issue for batch ${item.batch_number}.`, owner: 'Warehouse', timestamp: new Date(item.created_at).toLocaleString(), tone: 'pending' })),
      ...openDeviations.map((item: any) => ({ id: `deviation-${item.id}`, category: 'Open deviation', title: `${item.deviation_number} · ${item.title}`, description: `Severity ${item.severity}; investigation is still open.`, owner: 'Quality', timestamp: new Date(item.created_at).toLocaleString(), tone: ['critical', 'high'].includes(item.severity) ? 'critical' : 'pending' })),
      ...overdueTasks.map((item: any) => ({ id: `maintenance-${item.id}`, category: 'Overdue maintenance', title: `${item.equipment_tag} · ${item.equipment_name}`, description: item.activity, owner: 'Maintenance', timestamp: `Due ${new Date(item.due_date).toLocaleDateString()}`, tone: 'critical' }))
    ];
    response.json({ alerts });
  } catch (error) {
    console.error('Unable to load dashboard alerts:', error);
    response.status(503).json({ error: 'Unable to load plant alerts.' });
  }
});

dashboardRouter.get('/approvals', async (_request, response) => {
  try {
    const [batches, requests] = await Promise.all([
      db.any(`SELECT b.id, b.batch_number, b.status, b.updated_at, p.name AS product_name FROM batches b LEFT JOIN products p ON p.id = b.product_id WHERE b.status = 'qa_review' ORDER BY b.updated_at ASC LIMIT 25`),
      db.any(`SELECT r.id, r.request_number, r.created_at, b.batch_number, u.name AS requested_by FROM rm_requests r JOIN batches b ON b.id = r.batch_id LEFT JOIN users u ON u.id = r.requested_by_user_id WHERE r.status = 'pending' ORDER BY r.created_at ASC LIMIT 25`)
    ]);
    response.json({ approvals: [
      ...batches.map((batch: any) => ({ id: `batch-${batch.id}`, item: `${batch.batch_number} · ${batch.product_name ?? 'Batch'}`, type: 'QA review', role: 'Quality assurance', requestedBy: 'Production', requestedAt: new Date(batch.updated_at).toLocaleString(), due: 'Awaiting review', tone: 'pending' })),
      ...requests.map((request: any) => ({ id: `request-${request.id}`, item: `${request.request_number} · ${request.batch_number}`, type: 'Material issue', role: 'Warehouse', requestedBy: request.requested_by ?? 'User', requestedAt: new Date(request.created_at).toLocaleString(), due: 'Awaiting issue', tone: 'info' }))
    ] });
  } catch (error) {
    console.error('Unable to load dashboard review queue:', error);
    response.status(503).json({ error: 'Unable to load the review queue.' });
  }
});

