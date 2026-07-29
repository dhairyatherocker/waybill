import { useState } from 'react';
import { postAllocate } from '../api.js';
import RouteMap, { TRUCK_COLORS } from './RouteMap.jsx';

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

let uid = 0;
function nextId() { return uid++; }

function defaultTrucks(cities) {
  const pick = (name) => (cities.includes(name) ? name : cities[0]);
  return [
    { id: nextId(), truckId: 'T1', capacity: 500, hasExisting: true, existing: [{ id: nextId(), orderId: 'X1', weight: 120, destination: pick('delhi') }] },
    { id: nextId(), truckId: 'T2', capacity: 800, hasExisting: false, existing: [] },
  ];
}
function defaultOrders(cities) {
  const pick = (name) => (cities.includes(name) ? name : cities[0]);
  return [
    { id: nextId(), orderId: 'O1', weight: 220, destination: pick('jaipur') },
    { id: nextId(), orderId: 'O2', weight: 160, destination: pick('agra') },
    { id: nextId(), orderId: 'O3', weight: 650, destination: pick('mumbai') },
    { id: nextId(), orderId: 'O4', weight: 70, destination: pick('lucknow') },
  ];
}

export default function AllocateTab({ cities, cityCoords, warehouse }) {
  const [trucks, setTrucks] = useState(() => defaultTrucks(cities));
  const [orders, setOrders] = useState(() => defaultOrders(cities));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  function updateTruck(id, patch) {
    setTrucks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }
  function updateExisting(truckId, exId, patch) {
    setTrucks((ts) => ts.map((t) => t.id !== truckId ? t : {
      ...t, existing: t.existing.map((e) => (e.id === exId ? { ...e, ...patch } : e)),
    }));
  }
  function addExisting(truckId) {
    setTrucks((ts) => ts.map((t) => t.id !== truckId ? t : {
      ...t, existing: [...t.existing, { id: nextId(), orderId: 'X' + (t.existing.length + 1), weight: 50, destination: cities[0] }],
    }));
  }
  function removeExisting(truckId, exId) {
    setTrucks((ts) => ts.map((t) => t.id !== truckId ? t : { ...t, existing: t.existing.filter((e) => e.id !== exId) }));
  }
  function addTruck() {
    setTrucks((ts) => [...ts, { id: nextId(), truckId: 'T' + (ts.length + 1), capacity: 500, hasExisting: false, existing: [] }]);
  }
  function removeTruck(id) {
    setTrucks((ts) => ts.filter((t) => t.id !== id));
  }
  function updateOrder(id, patch) {
    setOrders((os) => os.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  }
  function addOrder() {
    setOrders((os) => [...os, { id: nextId(), orderId: 'O' + (os.length + 1), weight: 100, destination: cities[os.length % cities.length] }]);
  }
  function removeOrder(id) {
    setOrders((os) => os.filter((o) => o.id !== id));
  }

  async function runAllocate() {
    setLoading(true);
    setError(null);
    try {
      const payload = {
        trucks: trucks.map((t) => ({
          truck_id: t.truckId,
          capacity: Number(t.capacity) || 0,
          existing_orders: t.hasExisting
            ? t.existing.map((e) => ({ order_id: e.orderId, weight: Number(e.weight) || 0, destination: e.destination }))
            : [],
        })),
        orders: orders.map((o) => ({ order_id: o.orderId, weight: Number(o.weight) || 0, destination: o.destination })),
      };
      const data = await postAllocate(payload.trucks, payload.orders);
      setResult(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="tab-panel">
      <div className="grid-2">
        <div className="panel">
          <div className="panel-head">
            <div>
              <div className="panel-title"><span className="n">02a</span>Fleet on hand</div>
              <div className="panel-desc">Trucks available today, their capacity, and any loads already on board.</div>
            </div>
          </div>
          {trucks.map((t) => (
            <div className="entity-card" key={t.id}>
              <div className="top-row">
                <div>
                  <label className="field-label">Truck ID</label>
                  <input type="text" value={t.truckId} onChange={(e) => updateTruck(t.id, { truckId: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Capacity (kg)</label>
                  <input type="number" min="1" value={t.capacity} onChange={(e) => updateTruck(t.id, { capacity: e.target.value })} />
                </div>
                <button className="btn ghost danger btn-remove" onClick={() => removeTruck(t.id)}>Remove</button>
              </div>
              <label className="toggle-row">
                <input type="checkbox" checked={t.hasExisting} onChange={(e) => updateTruck(t.id, { hasExisting: e.target.checked })} />
                Already carrying load
              </label>
              {t.hasExisting && (
                <div className="existing-orders">
                  <div className="existing-rows">
                    {t.existing.map((e) => (
                      <div className="existing-order-row" key={e.id}>
                        <div>
                          <label className="field-label">Order ID</label>
                          <input type="text" value={e.orderId} onChange={(ev) => updateExisting(t.id, e.id, { orderId: ev.target.value })} />
                        </div>
                        <div>
                          <label className="field-label">Weight (kg)</label>
                          <input type="number" min="0" value={e.weight} onChange={(ev) => updateExisting(t.id, e.id, { weight: ev.target.value })} />
                        </div>
                        <div>
                          <label className="field-label">Destination</label>
                          <select value={e.destination} onChange={(ev) => updateExisting(t.id, e.id, { destination: ev.target.value })}>
                            {cities.map((c) => <option key={c} value={c}>{cap(c)}</option>)}
                          </select>
                        </div>
                        <button className="btn ghost danger btn-remove" onClick={() => removeExisting(t.id, e.id)}>×</button>
                      </div>
                    ))}
                  </div>
                  <button className="btn ghost add-existing-btn" onClick={() => addExisting(t.id)}>+ Add loaded order</button>
                </div>
              )}
            </div>
          ))}
          <button className="btn ghost" onClick={addTruck}>+ Add truck</button>
        </div>

        <div className="panel">
          <div className="panel-head">
            <div>
              <div className="panel-title"><span className="n">02b</span>Incoming orders</div>
              <div className="panel-desc">New orders waiting to be loaded and routed.</div>
            </div>
          </div>
          {orders.map((o) => (
            <div className="entity-card" key={o.id}>
              <div className="top-row">
                <div>
                  <label className="field-label">Order ID</label>
                  <input type="text" value={o.orderId} onChange={(e) => updateOrder(o.id, { orderId: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Weight (kg)</label>
                  <input type="number" min="0" value={o.weight} onChange={(e) => updateOrder(o.id, { weight: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Destination</label>
                  <select value={o.destination} onChange={(e) => updateOrder(o.id, { destination: e.target.value })}>
                    {cities.map((c) => <option key={c} value={c}>{cap(c)}</option>)}
                  </select>
                </div>
                <button className="btn ghost danger btn-remove" onClick={() => removeOrder(o.id)}>Remove</button>
              </div>
            </div>
          ))}
          <button className="btn ghost" onClick={addOrder}>+ Add order</button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <div className="panel-title"><span className="n">02c</span>Allocation &amp; route plan</div>
            <div className="panel-desc">Heaviest orders load first; each truck's stops are then sequenced by nearest next city from the warehouse.</div>
          </div>
          <button className="btn" disabled={loading || !trucks.length} onClick={runAllocate}>
            {loading ? 'Running…' : 'Allocate & Optimize'}
          </button>
        </div>

        {error && <div className="alert-box">Allocation failed: {error}</div>}
        {result && result.unallocated.length > 0 && (
          <div className="alert-box">
            {result.unallocated.length} order(s) could not be placed — no truck has enough remaining capacity:{' '}
            {result.unallocated.map((o) => `${o.order_id} (${o.weight}kg → ${cap(o.destination)})`).join(', ')}.
          </div>
        )}

        <div>
          {(result?.trucks ?? []).map((t, i) => {
            const used = t.capacity - t.remaining_capacity;
            const pct = Math.min(100, (used / t.capacity) * 100);
            const color = TRUCK_COLORS[i % TRUCK_COLORS.length];
            return (
              <div className="truck-result" key={t.truck_id} style={{ '--truck-color': color }}>
                <div className="th-row">
                  <div className="truck-id">{t.truck_id}</div>
                  <div className="cap-label">{used.toFixed(0)} / {t.capacity} kg loaded</div>
                </div>
                <div className="cap-bar-outer"><div className="cap-bar-inner" style={{ width: `${pct}%` }} /></div>
                <div className="order-list">
                  {t.existing_orders.map((o) => (
                    <div key={o.order_id}>{o.order_id} · <span>{o.weight}kg</span> → {cap(o.destination)} <em style={{ color: 'var(--muted)' }}>(pre-loaded)</em></div>
                  ))}
                  {t.assigned_orders.map((o) => (
                    <div key={o.order_id}>{o.order_id} · <span>{o.weight}kg</span> → {cap(o.destination)}</div>
                  ))}
                  {!t.existing_orders.length && !t.assigned_orders.length && <div>No orders assigned.</div>}
                </div>
                <div className="route-chips">
                  {t.route.map((city, idx) => (
                    <span key={idx}>
                      <span className="chip">{city}</span>
                      {idx < t.route.length - 1 && <span className="chip arrow">→</span>}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="map-wrap">
          <div className="chart-title">Route map — {warehouse?.name || 'Kanpur'} hub</div>
          <RouteMap
            cityCoords={result?.city_coords ?? cityCoords}
            warehouse={result?.warehouse ?? warehouse}
            trucks={result?.trucks ?? []}
          />
        </div>
      </div>
    </section>
  );
}
