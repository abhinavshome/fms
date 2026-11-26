import { useState, useMemo } from 'react';
import {
  productionOutputWeekly,
  productionOutputMonthly,
  batchYield,
  qualityTrend,
  equipmentUtilization,
  type ChartDataPoint
} from '../data/dashboardData';

export function ChartsGrid() {
  const [productionPeriod, setProductionPeriod] = useState<'weekly' | 'monthly'>('weekly');

  const productionData = productionPeriod === 'weekly' ? productionOutputWeekly : productionOutputMonthly;
  const maxProduction = useMemo(() => Math.max(...productionData.map((d) => d.value)), [productionData]);

  return (
    <section className="charts-section" aria-label="Operational Analytics & Trends">
      <div className="section-title-row">
        <div>
          <h2 className="section-title">Production & Quality Analytics</h2>
          <p className="section-subtitle">Illustrative sample analytics. These charts will switch to measured data as those records are added.</p>
        </div>
        <span className="data-source-badge">Sample analytics</span>
      </div>

      <div className="charts-grid">
        {/* 1. Production Output (Weekly / Monthly Toggle) */}
        <article className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Production Output</h3>
              <p className="chart-subtitle">Packed units in thousands (k)</p>
            </div>
            <div className="period-toggle-group" role="group" aria-label="Production output period">
              <button
                type="button"
                className={`toggle-btn ${productionPeriod === 'weekly' ? 'is-active' : ''}`}
                onClick={() => setProductionPeriod('weekly')}
              >
                Weekly
              </button>
              <button
                type="button"
                className={`toggle-btn ${productionPeriod === 'monthly' ? 'is-active' : ''}`}
                onClick={() => setProductionPeriod('monthly')}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="bar-chart-container" role="img" aria-label={`Production output (${productionPeriod})`}>
            <div className="bar-chart-track">
              {productionData.map((item: ChartDataPoint) => {
                const barHeight = Math.max((item.value / maxProduction) * 100, 10);
                return (
                  <div key={item.label} className="bar-item">
                    <span className="bar-value-label">{item.value}k</span>
                    <div className="bar-column-wrap">
                      <div
                        className="bar-fill"
                        style={{ height: `${barHeight}%` }}
                        title={`${item.label}: ${item.value}k units`}
                      />
                    </div>
                    <span className="bar-x-label">{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="chart-card-footer">
            <span className="chart-stat-note">
              Total period throughput: <strong>{productionData.reduce((acc, curr) => acc + curr.value, 0)}k units</strong>
            </span>
          </div>
        </article>

        {/* 2. Batch Yield % */}
        <article className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Batch Yield %</h3>
              <p className="chart-subtitle">Average recovery yield by manufacturing line</p>
            </div>
            <span className="benchmark-pill" title="Target threshold">Target: ≥95%</span>
          </div>

          <div className="yield-chart-list">
            {batchYield.map((line: ChartDataPoint) => {
              const meetsBenchmark = line.value >= (line.benchmark ?? 95);
              return (
                <div key={line.label} className="yield-row">
                  <div className="yield-label-group">
                    <span className="yield-line-name">{line.label}</span>
                    <strong className={`yield-val ${meetsBenchmark ? 'is-good' : 'is-warn'}`}>
                      {line.value}%
                    </strong>
                  </div>
                  <div className="yield-bar-track">
                    <div
                      className={`yield-bar-fill ${meetsBenchmark ? 'good-fill' : 'warn-fill'}`}
                      style={{ width: `${line.value}%` }}
                    />
                    <div
                      className="benchmark-marker"
                      style={{ left: `${line.benchmark ?? 95}%` }}
                      title="95% Target Line"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="chart-card-footer">
            <span className="chart-stat-note">Plant average yield: <strong>94.5%</strong> across all oral dosage forms</span>
          </div>
        </article>

        {/* 3. Quality Pass/Fail Trend */}
        <article className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Quality Pass / Fail Trend</h3>
              <p className="chart-subtitle">Analytical release rate vs out-of-spec lots</p>
            </div>
            <div className="trend-legend" aria-hidden="true">
              <span className="legend-marker pass">Pass</span>
              <span className="legend-marker fail">Deviation / OOS</span>
            </div>
          </div>

          <div className="trend-chart-list">
            {qualityTrend.map((period: ChartDataPoint) => (
              <div key={period.label} className="trend-row">
                <span className="trend-period-label">{period.label}</span>
                <div className="trend-stacked-track" title={`${period.label}: ${period.value}% Passed, ${period.secondaryValue}% Failed`}>
                  <div className="stacked-pass" style={{ width: `${period.value}%` }} />
                  <div className="stacked-fail" style={{ width: `${period.secondaryValue ?? 0}%` }} />
                </div>
                <div className="trend-val-group">
                  <span className="pass-text">{period.value}%</span>
                  <span className="fail-text">{period.secondaryValue}% OOS</span>
                </div>
              </div>
            ))}
          </div>
          <div className="chart-card-footer">
            <span className="chart-stat-note">Quality release target: <strong>95.0% pass on first assay</strong></span>
          </div>
        </article>

        {/* 4. Equipment Utilization */}
        <article className="chart-card">
          <div className="chart-card-header">
            <div>
              <h3 className="chart-title">Equipment Utilization</h3>
              <p className="chart-subtitle">Operational runtime across process suites</p>
            </div>
            <span className="benchmark-pill">Target: ≥80%</span>
          </div>

          <div className="utilization-chart-list">
            {equipmentUtilization.map((suite: ChartDataPoint) => {
              const onTarget = suite.value >= (suite.benchmark ?? 80);
              return (
                <div key={suite.label} className="util-row">
                  <div className="util-label-group">
                    <span className="util-suite-name">{suite.label}</span>
                    <strong className={`util-val ${onTarget ? 'is-good' : 'is-warn'}`}>{suite.value}%</strong>
                  </div>
                  <div className="util-bar-track">
                    <div
                      className={`util-bar-fill ${onTarget ? 'teal-fill' : 'warn-fill'}`}
                      style={{ width: `${suite.value}%` }}
                    />
                    <div className="benchmark-marker" style={{ left: '80%' }} title="80% Standard Uptime" />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="chart-card-footer">
            <span className="chart-stat-note">Coating pan scheduled for filter PM to restore utilization</span>
          </div>
        </article>
      </div>
    </section>
  );
}

