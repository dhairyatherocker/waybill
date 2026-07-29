import { useState } from 'react';
import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
} from 'chart.js';
import { postForecast } from '../api.js';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

const GRID_COLOR = '#26374A';
const AXIS_OPTS = {
  ticks: { color: '#8496AA', font: { family: 'IBM Plex Mono', size: 10 } },
  grid: { color: GRID_COLOR },
};
const commonOptions = {
  responsive: true,
  plugins: { legend: { display: false } },
  scales: { x: AXIS_OPTS, y: { ...AXIS_OPTS, beginAtZero: true } },
};

export default function ForecastTab() {
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  async function runForecast(n) {
    setLoading(true);
    setError(null);
    try {
      const result = await postForecast(n);
      setData(result);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const labels = data ? data.dates.map((d) => d.slice(5)) : [];
  const shipChartData = {
    labels,
    datasets: [{ data: data?.shipments ?? [], borderColor: '#F5A623', backgroundColor: '#F5A62322', fill: true, tension: 0.35, pointRadius: 2 }],
  };
  const weightChartData = {
    labels,
    datasets: [{ data: data?.weights ?? [], borderColor: '#3FA9A0', backgroundColor: '#3FA9A022', fill: true, tension: 0.35, pointRadius: 2 }],
  };

  return (
    <section className="tab-panel">
      <div className="panel">
        <div className="panel-head">
          <div>
            <div className="panel-title"><span className="n">01</span>Demand Forecast</div>
            <div className="panel-desc">
              Predict incoming shipment volume and total package weight for the next N days, so the depot can
              staff and stage capacity ahead of time.
            </div>
          </div>
        </div>

        <label className="field-label">Forecast horizon (days)</label>
        <div className="day-select">
          <input
            type="number" min="1" max="90" value={days}
            onChange={(e) => setDays(Math.max(1, Math.min(90, Number(e.target.value) || 1)))}
          />
          <input
            type="range" min="1" max="60" value={Math.min(days, 60)}
            onChange={(e) => setDays(Number(e.target.value))}
          />
          <button className="btn" disabled={loading} onClick={() => runForecast(days)}>
            {loading ? 'Running…' : 'Run Forecast'}
          </button>
        </div>

        {error && <div className="alert-box">Forecast failed: {error}</div>}

        <div className="grid-2">
          <div className="chart-wrap">
            <div className="chart-title">Predicted shipments / day</div>
            <Line data={shipChartData} options={commonOptions} />
          </div>
          <div className="chart-wrap">
            <div className="chart-title">Predicted package weight (kg) / day</div>
            <Line data={weightChartData} options={commonOptions} />
          </div>
        </div>

        <table className="manifest">
          <thead>
            <tr><th>Date</th><th>Day</th><th>Predicted Shipments</th><th>Predicted Weight (kg)</th></tr>
          </thead>
          <tbody>
            {data?.dates.map((d, i) => (
              <tr key={d}>
                <td>{d}</td>
                <td>{new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</td>
                <td>{data.shipments[i]}</td>
                <td>{data.weights[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
