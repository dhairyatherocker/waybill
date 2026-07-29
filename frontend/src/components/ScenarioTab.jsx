import { useState } from 'react';
import { postScenario } from '../api.js';

export default function ScenarioTab() {
  const [pct, setPct] = useState(12);
  const [totalTrucks, setTotalTrucks] = useState(20);
  const [avgCap, setAvgCap] = useState(100);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  async function runScenario() {
    setLoading(true);
    setError(null);
    try {
      const data = await postScenario(Number(pct), Number(totalTrucks), Number(avgCap));
      setResult(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const overAll = result?.projected_daily_load_kg ?? 0;
  const capacity = result?.fleet_capacity_kg ?? 0;
  const maxScale = Math.max(overAll, capacity, 1) * 1.15;
  const sufficient = result && result.extra_trucks <= 0;

  return (
    <section className="tab-panel">
      <div className="panel">
        <div className="panel-head">
          <div>
            <div className="panel-title"><span className="n">03</span>Scenario planner</div>
            <div className="panel-desc">
              Stress-test the current fleet: if demand jumps by a given percentage this month, how many extra
              trucks does the depot need?
            </div>
          </div>
        </div>

        <div className="grid-2">
          <div>
            <label className="field-label">Demand increase (%)</label>
            <input type="number" min="-100" max="500" value={pct} onChange={(e) => setPct(e.target.value)} />
          </div>
          <div>
            <label className="field-label">Trucks currently available</label>
            <input type="number" min="1" value={totalTrucks} onChange={(e) => setTotalTrucks(e.target.value)} />
          </div>
        </div>
        <div style={{ marginTop: 14, maxWidth: 280 }}>
          <label className="field-label">Average capacity per truck (kg)</label>
          <input type="number" min="1" value={avgCap} onChange={(e) => setAvgCap(e.target.value)} />
        </div>

        <div className="row-flex" style={{ marginTop: 16 }}>
          <button className="btn" disabled={loading} onClick={runScenario}>
            {loading ? 'Running…' : 'Run scenario'}
          </button>
        </div>

        {error && <div className="alert-box">Scenario failed: {error}</div>}

        {result && (
          <div className="scenario-result">
            <div className={`big-verdict ${sufficient ? 'ok' : 'warn'}`}>
              <div className="chart-title">Verdict</div>
              <div className="verdict-value">
                {sufficient ? 'Fleet sufficient' : `+${result.extra_trucks} truck${result.extra_trucks > 1 ? 's' : ''} needed`}
              </div>
              <div className="panel-desc">
                {sufficient
                  ? `Current ${totalTrucks} trucks can absorb a ${pct}% demand increase with room to spare.`
                  : `At a ${pct}% demand increase, the depot needs ${result.extra_trucks} more truck(s) beyond the current ${totalTrucks} to keep up.`}
              </div>
            </div>
            <div className="cap-compare">
              <div className="bar-row">
                <div className="bar-label"><span>Projected daily load needed</span><span>{overAll.toFixed(0)} kg/day</span></div>
                <div className="bar-outer"><div className="bar-inner need" style={{ width: `${Math.min(100, (overAll / maxScale) * 100)}%` }} /></div>
              </div>
              <div className="bar-row">
                <div className="bar-label"><span>Current fleet capacity</span><span>{capacity.toFixed(0)} kg/day</span></div>
                <div className="bar-outer"><div className="bar-inner have" style={{ width: `${Math.min(100, (capacity / maxScale) * 100)}%` }} /></div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
