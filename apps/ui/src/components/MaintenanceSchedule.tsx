import { maintenanceSchedule, type MaintenanceItem } from '../data/dashboardData';

export function MaintenanceSchedule() {
  return (
    <article className="table-card maintenance-card" aria-labelledby="maintenance-heading">
      <div className="table-card-header">
        <div>
          <h3 id="maintenance-heading" className="card-title">Maintenance & Calibration Schedule</h3>
          <p className="card-subtitle">Preventive maintenance (PM), qualification, and instrument calibration tracking</p>
        </div>
        <span className="data-source-badge">Sample schedule</span>
      </div>

      <div className="table-responsive-wrapper">
        <table className="enterprise-table" aria-label="Equipment maintenance schedule">
          <thead>
            <tr>
              <th scope="col">Equipment / Tag</th>
              <th scope="col">Activity & Scope</th>
              <th scope="col">Assigned Team / Owner</th>
              <th scope="col">Status</th>
              <th scope="col">Due Date</th>
            </tr>
          </thead>
          <tbody>
            {maintenanceSchedule.map((item: MaintenanceItem) => {
              const statusTone =
                item.status === 'Overdue'
                  ? 'critical'
                  : item.status === 'Due soon'
                  ? 'pending'
                  : 'approved';

              return (
                <tr key={item.id} className="table-row">
                  <td className="equipment-cell">
                    <strong className="equipment-name">{item.equipment}</strong>
                  </td>
                  <td className="activity-cell">
                    <span>{item.activity}</span>
                  </td>
                  <td className="owner-cell">
                    <span className="owner-text">{item.owner}</span>
                  </td>
                  <td className="status-cell">
                    <span className={`status-pill tone-${statusTone}`}>
                      <span className="status-dot" aria-hidden="true" />
                      {item.status}
                    </span>
                  </td>
                  <td className="due-cell">
                    <time className="due-date-text">{item.due}</time>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="table-card-footer">
        <span className="footer-summary-note">
          Instruments in 'Overdue' status are automatically tagged OUT OF SERVICE in the electronic batch system.
        </span>
      </div>
    </article>
  );
}

