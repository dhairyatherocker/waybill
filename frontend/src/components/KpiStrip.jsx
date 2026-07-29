import { useCountUp, fmtINR } from '../useCountUp.js';

export default function KpiStrip({ kpis }) {
  const deliveries = useCountUp(kpis?.totalDeliveries ?? 0);
  const onTime = useCountUp(kpis?.onTimeRate ?? 0);
  const cost = useCountUp(kpis?.totalCost ?? 0);

  if (!kpis) {
    return (
      <div className="kpi-strip">
        <div className="kpi"><div className="label">Total Deliveries</div><div className="value">—</div></div>
        <div className="kpi"><div className="label">On-Time Rate</div><div className="value teal">—</div></div>
        <div className="kpi"><div className="label">Avg Rating</div><div className="value">—</div></div>
        <div className="kpi"><div className="label">Fleet Spend (Total)</div><div className="value amber">—</div></div>
      </div>
    );
  }

  return (
    <div className="kpi-strip">
      <div className="kpi">
        <div className="label">Total Deliveries</div>
        <div className="value">{Math.round(deliveries).toLocaleString()}</div>
      </div>
      <div className="kpi">
        <div className="label">On-Time Rate</div>
        <div className="value teal">{onTime.toFixed(1)}%</div>
      </div>
      <div className="kpi">
        <div className="label">Avg Rating</div>
        <div className="value">{kpis.avgRating.toFixed(2)} / 5</div>
      </div>
      <div className="kpi">
        <div className="label">Fleet Spend (Total)</div>
        <div className="value amber">{fmtINR(cost)}</div>
      </div>
    </div>
  );
}
