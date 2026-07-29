"""

  - Demand forecasting (shipments/day, weight/day) via XGBoost,
    trained on Delivery_Logistics.csv at startup.
  - Scenario planning (extra trucks needed under a demand bump).
  - Truck allocation (greedy, heaviest-first) + route optimization
    (nearest-neighbour over haversine distance), same algorithm as
    ship_allocation_route.py.

Run locally:
    uvicorn main:app --reload --port 8000


"""

import math
from datetime import date, timedelta
from pathlib import Path
from typing import List, Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from xgboost import XGBRegressor

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "Delivery_Logistics.csv"


SEED = 42


# City coordinates 

CITY_COORDS_BY_REGION = {
    "north": [
        ("Delhi", 28.6139, 77.2090),
        ("Lucknow", 26.8467, 80.9462),
        ("Jaipur", 26.9124, 75.7873),
        ("Chandigarh", 30.7333, 76.7794),
        ("Agra", 27.1767, 78.0081),
    ],
    "south": [
        ("Chennai", 13.0827, 80.2707),
        ("Bangalore", 12.9716, 77.5946),
        ("Hyderabad", 17.3850, 78.4867),
        ("Kochi", 9.9312, 76.2673),
        ("Coimbatore", 11.0168, 76.9558),
    ],
    "east": [
        ("Kolkata", 22.5726, 88.3639),
        ("Bhubaneswar", 20.2961, 85.8245),
        ("Patna", 25.5941, 85.1376),
        ("Guwahati", 26.1445, 91.7362),
        ("Ranchi", 23.3441, 85.3096),
    ],
    "west": [
        ("Mumbai", 19.0760, 72.8777),
        ("Pune", 18.5204, 73.8567),
        ("Ahmedabad", 23.0225, 72.5714),
        ("Surat", 21.1702, 72.8311),
        ("Nagpur", 21.1458, 79.0882),
    ],
    "central": [
        ("Bhopal", 23.2599, 77.4126),
        ("Indore", 22.7196, 75.8577),
        ("Jabalpur", 23.1815, 79.9864),
        ("Gwalior", 26.2183, 78.1828),
        ("Raipur", 21.2514, 81.6296),
    ],
}
WAREHOUSE_NAME = "Kanpur"
WAREHOUSE_LATLON = (26.4499, 80.3319)

CITY_LOCATIONS = {WAREHOUSE_NAME.lower(): WAREHOUSE_LATLON}
for region_cities in CITY_COORDS_BY_REGION.values():
    for city, lat, lon in region_cities:
        CITY_LOCATIONS[city.lower()] = (lat, lon)


def haversine(city1: str, city2: str) -> float:
    lat1, lon1 = CITY_LOCATIONS[city1.lower()]
    lat2, lon2 = CITY_LOCATIONS[city2.lower()]
    R = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return R * c


# Data loading + feature engineering (mirrors logistics.py)

def load_and_prepare():
    rng = np.random.RandomState(SEED)
    df = pd.read_csv(DATA_PATH)

    def assign_city(region):
        cities = CITY_COORDS_BY_REGION.get(region, [("Unknown", 0.0, 0.0)])
        choice = cities[rng.randint(len(cities))]
        return pd.Series({"city": choice[0], "latitude": choice[1], "longitude": choice[2]})

    df[["city", "latitude", "longitude"]] = df["region"].apply(assign_city)

    date_range = pd.date_range(start="2024-05-30", end="2027-06-30", freq="D")
    df["order_date"] = rng.choice(date_range, size=len(df))

    expected_days = rng.randint(1, 6, size=len(df))
    df["expected_delivery_date"] = df["order_date"] + pd.to_timedelta(expected_days, unit="D")
    df["delivery_date"] = df["expected_delivery_date"]
    delay_mask = df["delayed"].str.lower() == "yes"
    additional_delay = rng.randint(1, 4, size=int(delay_mask.sum()))
    df.loc[delay_mask, "delivery_date"] = df.loc[delay_mask, "expected_delivery_date"] + pd.to_timedelta(
        additional_delay, unit="D"
    )

    df["month"] = df["order_date"].dt.month
    df["day_of_week"] = df["order_date"].dt.dayofweek
    df["week_of_year"] = df["order_date"].dt.isocalendar().week.astype(int)
    df["quarter"] = df["order_date"].dt.quarter
    df["is_weekend"] = (df["order_date"].dt.dayofweek >= 5).astype(int)
    df["is_month_start"] = df["order_date"].dt.is_month_start.astype(int)
    df["is_month_end"] = df["order_date"].dt.is_month_end.astype(int)

    daily_weight = df.groupby("order_date")["package_weight_kg"].sum()
    df["total_weight"] = df["order_date"].map(daily_weight)

    return df


def build_shipment_frame(df: pd.DataFrame) -> pd.DataFrame:
    cols = ["order_date", "month", "week_of_year", "quarter", "is_weekend", "is_month_start", "is_month_end"]
    d = df[cols].copy()
    daily_counts = df.groupby("order_date").size()
    d["number_of_shipments"] = d["order_date"].map(daily_counts)
    d = d.drop_duplicates(keep="first").sort_values("order_date").reset_index(drop=True)
    return add_lag_features(d, "number_of_shipments")


def build_weight_frame(df: pd.DataFrame) -> pd.DataFrame:
    cols = ["order_date", "total_weight", "month", "week_of_year", "quarter", "is_weekend", "is_month_start", "is_month_end"]
    d = df[cols].copy()
    d = d.drop_duplicates(keep="first").sort_values("order_date").reset_index(drop=True)
    return add_lag_features(d, "total_weight")


def add_lag_features(d: pd.DataFrame, target_col: str) -> pd.DataFrame:
    target = d[target_col]
    d["lag_1"] = target.shift(1)
    d["lag_7"] = target.shift(7)
    d["lag_14"] = target.shift(14)
    d["lag_28"] = target.shift(28)
    d["rolling_mean_7"] = target.shift(1).rolling(7).mean()
    d["rolling_mean_14"] = target.shift(1).rolling(14).mean()
    d["rolling_mean_28"] = target.shift(1).rolling(28).mean()
    d["rolling_std_7"] = target.shift(1).rolling(7).std()
    d["ewm_7"] = target.shift(1).ewm(span=7, adjust=False).mean()
    d = d.fillna(0)
    return d


FEATURE_COLS = [
    "month", "week_of_year", "quarter", "is_weekend", "is_month_start", "is_month_end",
    "lag_1", "lag_7", "lag_14", "lag_28",
    "rolling_mean_7", "rolling_mean_14", "rolling_mean_28", "rolling_std_7", "ewm_7",
]


def train_xgb(frame: pd.DataFrame, target_col: str) -> XGBRegressor:
    model = XGBRegressor(
        n_estimators=200, learning_rate=0.05, max_depth=5,
        subsample=0.8, colsample_bytree=0.8, random_state=SEED,
    )
    model.fit(frame[FEATURE_COLS], frame[target_col])
    return model


def forecast_series(model: XGBRegressor, history: pd.DataFrame, target_col: str, n_days: int, anchor: pd.Timestamp) -> pd.DataFrame:
    """Generic port of forecast_shipments / forecast_weight."""
    history = history.sort_values("order_date").copy()
    start_date = anchor - pd.Timedelta(days=30)
    history = history[(history["order_date"] >= start_date) & (history["order_date"] <= anchor)]
    if len(history) < 28:
        # not enough recent history in the demo window — fall back to the tail of the full series
        history = history.tail(60) if len(history) else history

    recent_date = anchor
    forecasts = []
    for _ in range(n_days):
        next_date = recent_date + pd.Timedelta(days=1)
        month = next_date.month
        week_of_year = next_date.isocalendar().week
        quarter = next_date.quarter
        is_weekend = int(next_date.dayofweek >= 5)
        is_month_start = int(next_date.is_month_start)
        is_month_end = int(next_date.is_month_end)

        lag_1 = history.iloc[-1][target_col]
        lag_7 = history.iloc[-7][target_col]
        lag_14 = history.iloc[-14][target_col]
        lag_28 = history.iloc[-28][target_col]
        rolling_mean_7 = history.tail(7)[target_col].mean()
        rolling_mean_14 = history.tail(14)[target_col].mean()
        rolling_mean_28 = history.tail(28)[target_col].mean()
        rolling_std_7 = history.tail(7)[target_col].std()
        ewm_7 = history[target_col].ewm(span=7, adjust=False).mean().iloc[-1]

        X_future = pd.DataFrame([{
            "month": month, "week_of_year": week_of_year, "quarter": quarter,
            "is_weekend": is_weekend, "is_month_start": is_month_start, "is_month_end": is_month_end,
            "lag_1": lag_1, "lag_7": lag_7, "lag_14": lag_14, "lag_28": lag_28,
            "rolling_mean_7": rolling_mean_7, "rolling_mean_14": rolling_mean_14, "rolling_mean_28": rolling_mean_28,
            "rolling_std_7": rolling_std_7, "ewm_7": ewm_7,
        }])[FEATURE_COLS]

        prediction = max(0.0, float(model.predict(X_future)[0]))
        forecasts.append({"forecast_date": next_date, target_col: prediction})

        new_row = {"order_date": next_date, "month": month, "week_of_year": week_of_year, "quarter": quarter,
                   "is_weekend": is_weekend, "is_month_start": is_month_start, "is_month_end": is_month_end,
                   target_col: prediction, "lag_1": lag_1, "lag_7": lag_7, "lag_14": lag_14, "lag_28": lag_28,
                   "rolling_mean_7": rolling_mean_7, "rolling_mean_14": rolling_mean_14,
                   "rolling_mean_28": rolling_mean_28, "rolling_std_7": rolling_std_7, "ewm_7": ewm_7}
        history = pd.concat([history, pd.DataFrame([new_row])], ignore_index=True)
        recent_date = next_date

    return pd.DataFrame(forecasts)


def scenario_demand(weight_model, weight_frame, per, total_trucks, average_weight_cap, anchor):
    month_start = anchor.replace(day=1)
    month_end = anchor + pd.offsets.MonthEnd(0)
    days_left = month_end.day - anchor.day

    total_pred_weight = 0.0
    if days_left > 0:
        fc = forecast_series(weight_model, weight_frame, "total_weight", days_left, anchor)
        total_pred_weight = float(fc["total_weight"].sum())

    prev = weight_frame[(weight_frame["order_date"] >= month_start) & (weight_frame["order_date"] <= anchor)]
    total_prev_weight = float(prev["total_weight"].sum())

    over_all_weight = (total_pred_weight + total_prev_weight) / 30
    over_all_weight = over_all_weight + (over_all_weight * (per / 100))

    capacity = average_weight_cap * total_trucks
    if over_all_weight <= capacity:
        extra_trucks = 0
    else:
        extra_trucks = int(np.ceil((over_all_weight - capacity) / average_weight_cap))
    return extra_trucks, over_all_weight, capacity



# Allocation + routing

def allocate_orders(trucks, orders):
    for truck in trucks:
        used_capacity = sum(o["weight"] for o in truck["existing_orders"])
        truck["remaining_capacity"] = truck["capacity"] - used_capacity
        truck["assigned_orders"] = []

    orders_sorted = sorted(orders, key=lambda x: x["weight"], reverse=True)
    unallocated_orders = []
    for order in orders_sorted:
        allocated = False
        for truck in trucks:
            if truck["remaining_capacity"] >= order["weight"]:
                truck["assigned_orders"].append(order)
                truck["remaining_capacity"] -= order["weight"]
                allocated = True
                break
        if not allocated:
            unallocated_orders.append(order)
    return trucks, unallocated_orders


def optimize_routes(trucks, start_city="kanpur"):
    truck_routes = {}
    for truck in trucks:
        route = [start_city.title()]
        existing_destinations = [o["destination"].lower() for o in truck.get("existing_orders", [])]
        route.extend([c.title() for c in existing_destinations])
        current_city = existing_destinations[-1] if existing_destinations else start_city

        remaining_destinations = [o["destination"].lower() for o in truck.get("assigned_orders", [])]
        while remaining_destinations:
            nearest_city = min(remaining_destinations, key=lambda city: haversine(current_city, city))
            route.append(nearest_city.title())
            remaining_destinations.remove(nearest_city)
            current_city = nearest_city

        route.append(start_city.title())
        truck_routes[truck["truck_id"]] = route
    return truck_routes


#  load data + train models 
app = FastAPI(title="Waybill Ops Console API")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)

STATE = {}


@app.on_event("startup")
def startup():
    df = load_and_prepare()
    ship_frame = build_shipment_frame(df)
    weight_frame = build_weight_frame(df)

    ship_model = train_xgb(ship_frame, "number_of_shipments")
    weight_model = train_xgb(weight_frame, "total_weight")

    STATE["ship_frame"] = ship_frame
    STATE["weight_frame"] = weight_frame
    STATE["ship_model"] = ship_model
    STATE["weight_model"] = weight_model

    STATE["kpis"] = {
        "totalDeliveries": int(df.shape[0]),
        "onTimeRate": round(float((df[df["delayed"] == "no"].shape[0] / df.shape[0]) * 100), 2),
        "avgRating": round(float(df["delivery_rating"].mean()), 2),
        "totalCost": round(float(df["delivery_cost"].sum()), 2),
    }
    STATE["cities"] = sorted(CITY_LOCATIONS.keys() - {WAREHOUSE_NAME.lower()})


@app.get("/")
def root():
    return {"status": "ok", "service": "Waybill Ops Console API", "docs": "/docs"}



# Schemas

class ForecastRequest(BaseModel):
    days: int = 7


class ExistingOrder(BaseModel):
    order_id: str
    weight: float
    destination: str


class TruckIn(BaseModel):
    truck_id: str
    capacity: float
    existing_orders: List[ExistingOrder] = []


class OrderIn(BaseModel):
    order_id: str
    weight: float
    destination: str


class AllocateRequest(BaseModel):
    trucks: List[TruckIn]
    orders: List[OrderIn]


class ScenarioRequest(BaseModel):
    percent_increase: float = 12
    total_trucks: int = 20
    average_capacity_kg: float = 100


# Endpoints

@app.get("/api/meta")
def meta():
    return {
        "kpis": STATE["kpis"],
        "cities": STATE["cities"],
        "warehouse": {"name": WAREHOUSE_NAME, "lat": WAREHOUSE_LATLON[0], "lon": WAREHOUSE_LATLON[1]},
        "city_coords": {c: CITY_LOCATIONS[c] for c in CITY_LOCATIONS},
    }


@app.post("/api/forecast")
def forecast(req: ForecastRequest):
    if req.days < 1 or req.days > 90:
        raise HTTPException(400, "days must be between 1 and 90")
    anchor = pd.Timestamp(date.today())

    ship_fc = forecast_series(STATE["ship_model"], STATE["ship_frame"], "number_of_shipments", req.days, anchor)
    weight_fc = forecast_series(STATE["weight_model"], STATE["weight_frame"], "total_weight", req.days, anchor)

    return {
        "dates": [d.strftime("%Y-%m-%d") for d in ship_fc["forecast_date"]],
        "shipments": [round(v) for v in ship_fc["number_of_shipments"]],
        "weights": [round(v) for v in weight_fc["total_weight"]],
    }


@app.post("/api/allocate")
def allocate(req: AllocateRequest):
    trucks = [t.dict() for t in req.trucks]
    orders = [o.dict() for o in req.orders]

    unknown = set()
    for t in trucks:
        for e in t["existing_orders"]:
            if e["destination"].lower() not in CITY_LOCATIONS:
                unknown.add(e["destination"])
    for o in orders:
        if o["destination"].lower() not in CITY_LOCATIONS:
            unknown.add(o["destination"])
    if unknown:
        raise HTTPException(400, f"Unknown destination city: {', '.join(unknown)}")

    allocated, unallocated = allocate_orders(trucks, orders)
    routes = optimize_routes(allocated)

    return {
        "trucks": [
            {
                "truck_id": t["truck_id"],
                "capacity": t["capacity"],
                "remaining_capacity": t["remaining_capacity"],
                "existing_orders": t["existing_orders"],
                "assigned_orders": t["assigned_orders"],
                "route": routes[t["truck_id"]],
            }
            for t in allocated
        ],
        "unallocated": unallocated,
        "city_coords": {c: CITY_LOCATIONS[c] for c in CITY_LOCATIONS},
        "warehouse": {"name": WAREHOUSE_NAME, "lat": WAREHOUSE_LATLON[0], "lon": WAREHOUSE_LATLON[1]},
    }


@app.post("/api/scenario")
def scenario(req: ScenarioRequest):
    anchor = pd.Timestamp(date.today())
    extra_trucks, projected_daily_load, fleet_capacity = scenario_demand(
        STATE["weight_model"], STATE["weight_frame"], req.percent_increase,
        req.total_trucks, req.average_capacity_kg, anchor,
    )
    return {
        "extra_trucks": extra_trucks,
        "projected_daily_load_kg": round(projected_daily_load, 1),
        "fleet_capacity_kg": round(fleet_capacity, 1),
    }
