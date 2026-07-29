const TRUCK_COLORS = ['#F5A623', '#3FA9A0', '#E4573D', '#7FB2F0', '#C77DFF', '#7FD858', '#F080B0', '#FFD36E'];
const W = 900, H = 520, PAD = 40;

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function project(lat, lon, bounds) {
  const x = PAD + ((lon - bounds.lonMin) / (bounds.lonMax - bounds.lonMin)) * (W - PAD * 2);
  const y = PAD + ((bounds.latMax - lat) / (bounds.latMax - bounds.latMin)) * (H - PAD * 2);
  return [x, y];
}

export default function RouteMap({ cityCoords, warehouse, trucks }) {
  const entries = Object.entries(cityCoords || {});
  if (!entries.length) {
    return <svg className="route-map" viewBox={`0 0 ${W} ${H}`} />;
  }
  const lats = entries.map(([, c]) => c[0]);
  const lons = entries.map(([, c]) => c[1]);
  const bounds = {
    latMin: Math.min(...lats), latMax: Math.max(...lats),
    lonMin: Math.min(...lons), lonMax: Math.max(...lons),
  };
  const whName = (warehouse?.name || 'Kanpur').toLowerCase();

  return (
    <svg className="route-map" viewBox={`0 0 ${W} ${H}`}>
      {Array.from({ length: 7 }).map((_, i) => {
        const y = PAD + (i / 6) * (H - PAD * 2);
        return <line key={i} x1={PAD} y1={y} x2={W - PAD} y2={y} stroke="#1c2735" strokeWidth="1" />;
      })}

      {entries.map(([name, [lat, lon]]) => {
        const [x, y] = project(lat, lon, bounds);
        const isWarehouse = name === whName;
        return (
          <g key={name}>
            <circle cx={x} cy={y} r={isWarehouse ? 6 : 3} className={isWarehouse ? 'warehouse-dot' : 'city-dot'} />
            <text x={x + 7} y={y + 3} className="city-label">{cap(name)}</text>
          </g>
        );
      })}

      {(trucks || []).map((t, i) => {
        const color = TRUCK_COLORS[i % TRUCK_COLORS.length];
        const points = (t.route || [])
          .map((city) => cityCoords[city.toLowerCase()])
          .filter(Boolean)
          .map(([lat, lon]) => project(lat, lon, bounds));
        return (
          <g key={t.truck_id}>
            {points.slice(0, -1).map(([x1, y1], k) => {
              const [x2, y2] = points[k + 1];
              return (
                <line
                  key={k} x1={x1} y1={y1} x2={x2} y2={y2}
                  className="route-line animated" stroke={color}
                />
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

export { TRUCK_COLORS };
