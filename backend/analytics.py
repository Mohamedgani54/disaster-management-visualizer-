"""Population and resource requirement analysis using Pandas and NumPy.

Implements Section 5.1-5.4 of the Group 8 project report.
"""

from typing import Any, Dict, List

import numpy as np
import pandas as pd

from models import AffectedLocation, ResourceStock


def build_locations_dataframe(locations: List[AffectedLocation]) -> pd.DataFrame:
    """Organize affected-location records into a Pandas DataFrame with quality filtering."""
    rows = []
    for loc in locations:
        # Section 5.4: ensure numeric, non-negative values
        pop = max(0, int(loc.population_affected))
        food = max(0, int(loc.food_required))
        water = max(0, int(loc.water_required))
        med = max(0, int(loc.medicines_required))
        alloc = max(0, int(loc.allocated_total))
        total_req = food + water + med
        remaining = max(0, total_req - alloc)
        rows.append(
            {
                "location_code": loc.location_code,
                "name": loc.name,
                "population_affected": pop,
                "food_required": food,
                "water_required": water,
                "medicines_required": med,
                "allocated_total": alloc,
                "remaining_requirement": remaining,
                "location_status": loc.location_status,
            }
        )
    return pd.DataFrame(rows)


def compute_numpy_summary(
    locations: List[AffectedLocation],
    stock_map: Dict[str, ResourceStock],
) -> Dict[str, Any]:
    """Compute aggregate population, requirements, stock comparisons, and shortages via NumPy."""
    df = build_locations_dataframe(locations)

    if df.empty:
        return {
            "dataframe_rows": [],
            "total_affected_population": 0,
            "total_food_required": 0,
            "total_water_required": 0,
            "total_medicines_required": 0,
            "total_material_need": 0,
            "shortages": {"Food": 0, "Water": 0, "Medicines": 0},
            "category_comparison": [],
        }

    pop_arr = df["population_affected"].to_numpy(dtype=np.int64)
    food_arr = df["food_required"].to_numpy(dtype=np.int64)
    water_arr = df["water_required"].to_numpy(dtype=np.int64)
    med_arr = df["medicines_required"].to_numpy(dtype=np.int64)

    total_pop = int(np.sum(pop_arr))
    total_food = int(np.sum(food_arr))
    total_water = int(np.sum(water_arr))
    total_med = int(np.sum(med_arr))

    required_vec = np.array([total_food, total_water, total_med], dtype=np.int64)
    available_vec = np.array(
        [
            stock_map["Food"].available_quantity,
            stock_map["Water"].available_quantity,
            stock_map["Medicines"].available_quantity,
        ],
        dtype=np.int64,
    )
    shortage_vec = np.maximum(0, required_vec - available_vec)

    categories = ["Food", "Water", "Medicines"]
    comparison = [
        {
            "category": cat,
            "required": int(required_vec[i]),
            "available": int(available_vec[i]),
            "shortage": int(shortage_vec[i]),
        }
        for i, cat in enumerate(categories)
    ]

    return {
        "dataframe_rows": df.to_dict(orient="records"),
        "total_affected_population": total_pop,
        "total_food_required": total_food,
        "total_water_required": total_water,
        "total_medicines_required": total_med,
        "total_material_need": int(np.sum(required_vec)),
        "shortages": {
            "Food": int(shortage_vec[0]),
            "Water": int(shortage_vec[1]),
            "Medicines": int(shortage_vec[2]),
        },
        "category_comparison": comparison,
    }
