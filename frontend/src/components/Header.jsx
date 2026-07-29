const TABS = [
  { id: 'forecast', label: '01 · Forecast' },
  { id: 'allocate', label: '02 · Allocate & Route' },
  { id: 'scenario', label: '03 · Scenario' },
];

export default function Header({ activeTab, onChangeTab }) {
  return (
    <header className="top">
      <div className="brand-block">
        <div>
          <div className="eyebrow">Ops Console</div>
          <div className="brand"><span className="mark">W</span>Waybill</div>
          <div className="sub">Demand forecasting &amp; fleet dispatch — Kanpur distribution hub</div>
        </div>
      </div>
      <nav className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tag-btn${activeTab === t.id ? ' active' : ''}`}
            onClick={() => onChangeTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </header>
  );
}
