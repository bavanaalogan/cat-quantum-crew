"""Static reference data: the 19-category Caterpillar-class equipment
taxonomy and the 10 simulated dealer sites. Kept separate from generate.py
so the "what exists" data is easy to scan independently of "how rentals/
telemetry get simulated."
"""

from datetime import time

# name -> (typical_idle_ratio_max, fuel_tank_capacity_l, operating_weight_kg,
#          hourly_rental_rate_inr, service_interval_hours, cat_model_hint,
#          max_plausible_speed_kmh, phase)
# phase groups a category into where it sits in a construction project
# timeline (earthmoving -> compaction/grading -> finishing) or flags it as
# a mining-specialized category that isn't phase-driven.
EQUIPMENT_TYPES = [
    ("Articulated Trucks", 0.35, 300.0, 30000.0, 2200.0, 500, "Cat 730", 45, "EARTHMOVING"),
    ("Asphalt Pavers", 0.40, 400.0, 18000.0, 1800.0, 250, "Cat AP1000", 12, "FINISHING"),
    ("Backhoe Loaders", 0.45, 150.0, 8500.0, 900.0, 250, "Cat 420", 30, "EARTHMOVING"),
    ("Compactors", 0.30, 210.0, 13000.0, 1100.0, 250, "Cat CS64", 18, "COMPACTION_GRADING"),
    ("Dozers", 0.30, 380.0, 21000.0, 1900.0, 250, "Cat D6", 12, "EARTHMOVING"),
    ("Draglines", 0.25, 2000.0, 500000.0, 8000.0, 500, "Cat-class Dragline", 3, "MINING_SPECIALIZED"),
    ("Drills", 0.35, 900.0, 60000.0, 3500.0, 250, "Cat MD6250", 10, "MINING_SPECIALIZED"),
    ("Electric Rope Shovels", 0.25, 50.0, 980000.0, 9000.0, 500, "Cat 7495", 3, "MINING_SPECIALIZED"),
    ("Excavators", 0.40, 345.0, 22500.0, 1500.0, 250, "Cat 320", 15, "EARTHMOVING"),
    ("Hydraulic Mining Shovels", 0.25, 1800.0, 150000.0, 7000.0, 500, "Cat 6015", 5, "MINING_SPECIALIZED"),
    ("Motor Graders", 0.35, 378.0, 16700.0, 1600.0, 250, "Cat 140", 40, "COMPACTION_GRADING"),
    ("Off-Highway Trucks", 0.30, 1400.0, 70000.0, 3000.0, 500, "Cat 777", 60, "EARTHMOVING"),
    ("Pipelayers", 0.35, 550.0, 40000.0, 2000.0, 250, "Cat PL61", 10, "FINISHING"),
    ("Road Reclaimers", 0.40, 500.0, 24000.0, 1700.0, 250, "Cat RM500", 15, "FINISHING"),
    ("Skid Steer & Compact Track Loaders", 0.50, 95.0, 3600.0, 500.0, 250, "Cat 259D", 20, "FINISHING"),
    ("Track Loaders", 0.40, 400.0, 24000.0, 1400.0, 250, "Cat 963", 15, "COMPACTION_GRADING"),
    ("Underground Hard Rock", 0.30, 400.0, 30000.0, 2500.0, 250, "Cat R1700", 25, "MINING_SPECIALIZED"),
    ("Wheel Loaders", 0.40, 300.0, 18000.0, 1300.0, 250, "Cat 950", 40, "EARTHMOVING"),
    ("Wheel Tractor-Scrapers", 0.35, 570.0, 34000.0, 2100.0, 500, "Cat 623", 50, "COMPACTION_GRADING"),
]

# roughly proportional to real-world fleet mix: common civil-earthmoving
# categories get many units, large mining-specialized categories get few.
EQUIPMENT_TYPE_COUNTS = {
    "Excavators": 28,
    "Dozers": 20,
    "Wheel Loaders": 20,
    "Off-Highway Trucks": 14,
    "Motor Graders": 12,
    "Backhoe Loaders": 16,
    "Compactors": 12,
    "Articulated Trucks": 10,
    "Skid Steer & Compact Track Loaders": 16,
    "Track Loaders": 10,
    "Pipelayers": 8,
    "Road Reclaimers": 6,
    "Asphalt Pavers": 6,
    "Wheel Tractor-Scrapers": 6,
    "Drills": 5,
    "Underground Hard Rock": 4,
    "Hydraulic Mining Shovels": 3,
    "Draglines": 2,
    "Electric Rope Shovels": 2,
}

# id, name, region, lat, lon, geofence_radius_m, hours_start, hours_end, is_mining, trend
# trend in {"growing", "winding_down", "stable"} — used to bias rental
# frequency over the simulated 15-month window so forecasting has a real
# signal to pick up on.
SITES = [
    ("S001", "Nagpur Metro Corridor", "Central India", 21.1458, 79.0882, 450, time(6, 0), time(18, 0), False, "growing"),
    ("S002", "Pune Ring Road", "West India", 18.5204, 73.8567, 400, time(6, 30), time(18, 30), False, "stable"),
    ("S003", "Bhubaneswar Bypass", "East India", 20.2961, 85.8245, 500, time(6, 0), time(19, 0), False, "growing"),
    ("S004", "Dhanbad Coal Block", "East India", 23.7957, 86.4304, 2500, time(0, 0), time(23, 59), True, "stable"),
    ("S005", "Bellary Iron Ore Mine", "South India", 15.1394, 76.9214, 3000, time(0, 0), time(23, 59), True, "winding_down"),
    ("S006", "Chennai Port Expansion", "South India", 13.0827, 80.2707, 600, time(7, 0), time(19, 0), False, "stable"),
    ("S007", "Ahmedabad Industrial Park", "West India", 23.0225, 72.5714, 400, time(6, 0), time(18, 0), False, "winding_down"),
    ("S008", "Surat Highway Extension", "West India", 21.1702, 72.8311, 450, time(6, 30), time(18, 0), False, "growing"),
    ("S009", "Jaipur Township", "North India", 26.9124, 75.7873, 380, time(7, 0), time(18, 0), False, "stable"),
    ("S010", "Kolkata Coal Siding", "East India", 22.5726, 88.3639, 2200, time(0, 0), time(23, 59), True, "stable"),
]

PHASE_ORDER = ["EARTHMOVING", "COMPACTION_GRADING", "FINISHING"]
