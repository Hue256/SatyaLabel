from __future__ import annotations

import json
import random
from datetime import datetime, timedelta, timezone

try:
    from backend.db import get_connection, init_db
except ModuleNotFoundError:
    from db import get_connection, init_db


STORES = [
    {
        "id": "seed-store-surampalem",
        "name": "Surampalem Fresh Mart",
        "district": "Kakinada",
        "lat": 17.0883,
        "lng": 82.0645,
        "violation_rate": 0.12,
    },
    {
        "id": "seed-store-kakinada",
        "name": "Kakinada Coastal Grocers",
        "district": "Kakinada",
        "lat": 16.9891,
        "lng": 82.2475,
        "violation_rate": 0.34,
    },
    {
        "id": "seed-store-rajahmundry",
        "name": "Rajahmundry Godavari Foods",
        "district": "East Godavari",
        "lat": 17.0005,
        "lng": 81.8040,
        "violation_rate": 0.56,
    },
    {
        "id": "seed-store-vijayawada",
        "name": "Vijayawada One Town Market",
        "district": "NTR",
        "lat": 16.5062,
        "lng": 80.6480,
        "violation_rate": 0.72,
    },
    {
        "id": "seed-store-visakhapatnam",
        "name": "Visakhapatnam Beach Road Mart",
        "district": "Visakhapatnam",
        "lat": 17.6868,
        "lng": 83.2185,
        "violation_rate": 0.43,
    },
]

BRANDS = [
    "Amul",
    "Britannia",
    "Dabur",
    "ITC",
    "Parle",
    "Tata Consumer",
]

PRODUCTS_BY_BRAND = {
    "Amul": [
        ("UHT milk 500 ml", "MISSING_EXPIRY"),
        ("Butter 100 g", "MISSING_MRP"),
        ("Milk powder 200 g", "MISSING_NET_QTY"),
    ],
    "Britannia": [
        ("Butter biscuits 150 g", "MISSING_MRP"),
        ("Packaged bread 400 g", "MISSING_NET_QTY"),
        ("Cheese slices 200 g", "MISSING_CUSTOMER_CARE"),
    ],
    "Dabur": [
        ("Mango drink 200 ml", "MISSING_EXPIRY"),
        ("Mixed fruit jam 200 g", "MISSING_CUSTOMER_CARE"),
        ("Packaged honey 250 g", "INVALID_FSSAI"),
    ],
    "ITC": [
        ("Salted potato chips 52 g", "MISSING_NET_QTY"),
        ("Sunfeast biscuits 100 g", "MISSING_MRP"),
        ("Instant noodles 70 g", "EXPIRED_PRODUCT"),
    ],
    "Parle": [
        ("Glucose biscuits 100 g", "MISSING_MRP"),
        ("Cream biscuits 200 g", "EXPIRED_PRODUCT"),
        ("Packaged water 1 L", "UNIT_PRICE_MISMATCH"),
    ],
    "Tata Consumer": [
        ("Packaged salt 1 kg", "MISSING_NET_QTY"),
        ("Tea 250 g", "MISSING_MRP"),
        ("Packaged water 1 L", "UNIT_PRICE_MISMATCH"),
    ],
}

VIOLATION_DETAILS = {
    "EXPIRED_PRODUCT": (
        "Expired product",
        "Food Safety and Standards (Labelling and Display) Regulations, 2020",
        "Product Safety",
    ),
    "UNIT_PRICE_MISMATCH": (
        "Unit sale price mismatch",
        "Legal Metrology (Packaged Commodities) Rules, 2011",
        "Legal Metrology",
    ),
    "MISSING_MRP": (
        "Maximum retail price missing",
        "Legal Metrology (Packaged Commodities) Rules, 2011",
        "Legal Metrology",
    ),
    "MISSING_NET_QTY": (
        "Net quantity declaration missing",
        "Legal Metrology (Packaged Commodities) Rules, 2011",
        "Legal Metrology",
    ),
    "MISSING_EXPIRY": (
        "Expiry or best-before date missing",
        "Food Safety and Standards (Labelling and Display) Regulations, 2020",
        "FSSAI",
    ),
    "MISSING_CUSTOMER_CARE": (
        "Consumer care details missing",
        "Food Safety and Standards (Labelling and Display) Regulations, 2020",
        "FSSAI",
    ),
    "INVALID_FSSAI": (
        "Invalid FSSAI license number",
        "Food Safety and Standards (Labelling and Display) Regulations, 2020",
        "FSSAI",
    ),
}

SEVERITY_POINTS = {
    "EXPIRED_PRODUCT": 35,
    "UNIT_PRICE_MISMATCH": 22,
    "MISSING_MRP": 24,
    "MISSING_NET_QTY": 18,
    "MISSING_EXPIRY": 20,
    "MISSING_CUSTOMER_CARE": 12,
    "INVALID_FSSAI": 28,
}


def _new_audit(rng: random.Random, created_at: str, audit_number: int, store: dict) -> tuple:
    brand = rng.choice(BRANDS)
    product_name, primary_code = rng.choice(PRODUCTS_BY_BRAND[brand])
    if rng.random() >= store["violation_rate"]:
        codes = []
    else:
        codes = [primary_code]
        for code in rng.sample(list(VIOLATION_DETAILS), k=2):
            if code != primary_code and rng.random() < 0.18:
                codes.append(code)

    violations = [
        {
            "code": code,
            "title": VIOLATION_DETAILS[code][0],
            "citation": VIOLATION_DETAILS[code][1],
            "rule_type": VIOLATION_DETAILS[code][2],
        }
        for code in codes
    ]
    score = max(25, 100 - sum(SEVERITY_POINTS[code] for code in codes))
    risk_level = "GREEN" if score >= 85 else "AMBER" if score >= 60 else "RED"
    session_id = f"seed-session-{audit_number:04d}"
    item_id = f"seed-item-{audit_number:04d}"
    return (
        (session_id, store["name"], store["district"], created_at),
        (
            item_id,
            session_id,
            None,
            product_name,
            brand,
            None,
            f"LOT-{audit_number:05d}",
            None,
            None,
            None,
            score,
            risk_level,
            "violation" if codes else "compliant",
            json.dumps(violations, ensure_ascii=False),
            0,
            None,
            created_at,
        ),
    )


def seed_database() -> int:
    init_db()
    rng = random.Random(20261219)
    now = datetime.now(timezone.utc)
    sessions = []
    items = []

    with get_connection() as connection:
        connection.executemany(
            "INSERT OR REPLACE INTO stores (id, name, district, lat, lng) VALUES (?, ?, ?, ?, ?)",
            [
                (store["id"], store["name"], store["district"], store["lat"], store["lng"])
                for store in STORES
            ],
        )
        for audit_number in range(1, 501):
            store = STORES[(audit_number - 1) % len(STORES)]
            created_at = (
                now
                - timedelta(days=rng.randrange(90), seconds=rng.randrange(24 * 60 * 60))
            ).isoformat()
            session, item = _new_audit(rng, created_at, audit_number, store)
            sessions.append(session)
            items.append(item)

        connection.executemany(
            """
            INSERT OR REPLACE INTO audit_sessions (id, store_name, district, created_at)
            VALUES (?, ?, ?, ?)
            """,
            sessions,
        )
        connection.executemany(
            """
            INSERT OR REPLACE INTO audit_items (
                id, session_id, barcode, product_name, brand, mrp, batch_no, net_qty,
                exp_date, fssai_no, compliance_score, risk_level, status,
                violation_codes, is_duplicate, photo_path, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            items,
        )

    return len(items)


if __name__ == "__main__":
    count = seed_database()
    print(f"Seeded {count} synthetic audits across {len(STORES)} Andhra Pradesh stores.")
