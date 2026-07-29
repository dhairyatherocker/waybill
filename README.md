# Waybill — Ops Console

A logistics ops console with three tools, ported from your two notebooks
(`logistics.py` and `ship_allocation_route.py`):

1. **Demand Forecast** — predicts shipments/day and total package weight/day
   for the next N days, using real XGBoost models trained on
   `Delivery_Logistics.csv`.
2. **Allocate & Route** — greedy heaviest-first truck allocation, then
   nearest-neighbour route optimization (haversine distance) from the
   Kanpur hub, exactly like `ship_allocation_route.py`.
3. **Scenario Planner** — given a % demand increase, tells you how many
   extra trucks the depot needs this month.

## Project structure

```
waybill/
├── backend/              FastAPI service (Python)
│   ├── main.py            All model training + API routes live here
│   ├── requirements.txt
│   ├── Procfile           For Render/Railway process detection
│   └── data/
│       └── Delivery_Logistics.csv
├── frontend/              React app (Vite)
│   ├── src/
│   │   ├── App.jsx
│   │   ├── api.js          Fetch wrapper around the backend API
│   │   ├── components/
│   │   │   ├── Header.jsx
│   │   │   ├── KpiStrip.jsx
│   │   │   ├── ForecastTab.jsx
│   │   │   ├── AllocateTab.jsx
│   │   │   ├── ScenarioTab.jsx
│   │   │   └── RouteMap.jsx
│   │   └── index.css       All styling (design tokens, layout, components)
│   ├── package.json
│   └── vite.config.js
├── render.yaml            Optional one-click Render Blueprint
└── README.md
```

## How it works

- On startup, the backend loads the CSV, reproduces the same feature
  engineering as your notebook (random city assignment + random order
  dates, seeded for reproducibility, then calendar + lag + rolling-window
  features), and trains two `XGBRegressor` models — one for shipment
  counts, one for total weight.
- `POST /api/forecast` walks forward day-by-day exactly like your
  `forecast_shipments` / `forecast_weight` functions: predict a day, append
  it to history, recompute lag/rolling features, predict the next day.
- `POST /api/allocate` and the route logic are a straight line-for-line
  port of `allocate_orders` and `optimize_routes` from
  `ship_allocation_route.py`.
- `POST /api/scenario` ports `scenario_demand` (remaining-days forecast +
  month-to-date actuals, averaged over 30, scaled by your % increase).
- The React frontend just renders forms and charts around these three
  endpoints — no ML logic lives in the browser.

**Note on realism:** the notebook assigns order dates *randomly* across
2024–2027 rather than using real timestamped orders, so daily volume is
close to noise. The forecasts will look flat / regress-to-the-mean until
you plug in real time-stamped order data — the model and pipeline are
real, but the demo data limits what patterns there are to learn.

## Running locally

### 1. Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Check it's alive: open http://127.0.0.1:8000/api/meta — you should see
JSON with `kpis`, `cities`, etc. Interactive API docs are at
http://127.0.0.1:8000/docs.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```





