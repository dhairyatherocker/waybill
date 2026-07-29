import { useEffect, useState } from 'react';
import Header from './components/Header.jsx';
import KpiStrip from './components/KpiStrip.jsx';
import ForecastTab from './components/ForecastTab.jsx';
import AllocateTab from './components/AllocateTab.jsx';
import ScenarioTab from './components/ScenarioTab.jsx';
import { getMeta } from './api.js';

export default function App() {
  const [activeTab, setActiveTab] = useState('forecast');
  const [meta, setMeta] = useState(null);
  const [metaError, setMetaError] = useState(null);

  useEffect(() => {
    getMeta().then(setMeta).catch((e) => setMetaError(e.message));
  }, []);

  return (
    <div className="shell">
      <Header activeTab={activeTab} onChangeTab={setActiveTab} />
      <KpiStrip kpis={meta?.kpis} />

      {metaError && (
        <div className="alert-box">
          Couldn't reach the backend API ({metaError}). Make sure the FastAPI server is running
          (see backend/README or the project README) and, in dev, that Vite's proxy is pointed at it.
        </div>
      )}

      {activeTab === 'forecast' && <ForecastTab />}
      {activeTab === 'allocate' && (
        meta
          ? <AllocateTab cities={meta.cities} cityCoords={meta.city_coords} warehouse={meta.warehouse} />
          : <div className="panel">Loading fleet data…</div>
      )}
      {activeTab === 'scenario' && <ScenarioTab />}

      <footer className="note">
       
      </footer>
    </div>
  );
}
