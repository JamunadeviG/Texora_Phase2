
import frappe
import pandas as pd
import numpy as np

from pathlib import Path
from datetime import timedelta
from frappe.utils import getdate, today


TARGET_GROUPS = [
    "Kurti Sets",
    "Bottoms",
    "Dupattas"
]

BASE_DEMAND = {
    "DRS-SET": 12,
    "DRS-KURTI": 9,
    "BOTTOMS": 7,
    "DUPATTA": 5
}

DEFAULT_PRICES = {
    "DRS-SET": 1500,
    "DRS-KURTI": 900,
    "BOTTOMS": 450,
    "DUPATTA": 250
}

SIZE_FACTORS = {
    "XS": 0.85,
    "S": 1.10,
    "M": 1.40,
    "L": 1.25,
    "XL": 0.90,
    "XXL": 0.65
}

SEASONAL_FACTORS = {
    1: 1.30,
    2: 1.05,
    3: 0.90,
    4: 1.00,
    5: 1.10,
    6: 1.15,
    7: 0.90,
    8: 1.00,
    9: 1.15,
    10: 1.30,
    11: 1.25,
    12: 1.20
}

FESTIVALS = {
    "2024-10-31": "Diwali",
    "2025-01-14": "Pongal",
    "2025-10-20": "Diwali",
    "2026-01-14": "Pongal",
    "2026-11-08": "Diwali"
}


def get_forecastable_items():

    return frappe.get_all(
        "Item",
        filters={
            "disabled": 0,
            "is_sales_item": 1,
            "has_variants": 0,
            "item_group": ["in", TARGET_GROUPS]
        },
        fields=[
            "name",
            "item_name",
            "item_group",
            "stock_uom",
            "variant_of",
            "is_stock_item"
        ],
        order_by="name asc"
    )


def get_product_type(item_code):

    for product_type in BASE_DEMAND:
        if item_code.startswith(product_type):
            return product_type

    return None


def get_attribute_abbreviation(attribute, value):

    abbreviation = frappe.db.get_value(
        "Item Attribute Value",
        {
            "parent": attribute,
            "parenttype": "Item Attribute",
            "attribute_value": value
        },
        "abbr"
    )

    return str(abbreviation or value).strip().upper()



def get_item_attributes(item):

    attributes = {}

    if item.variant_of:

        rows = frappe.get_all(
            "Item Variant Attribute",
            filters={
                "parent": item.name,
                "parenttype": "Item"
            },
            fields=[
                "attribute",
                "attribute_value"
            ]
        )

        for row in rows:
            attributes[row.attribute] = row.attribute_value

    colour = attributes.get(
        "Colour",
        attributes.get("Color", "Unspecified")
    )

    size = attributes.get("Size")

    if size:

        size = get_attribute_abbreviation(
            "Size",
            size
        )

    else:

        last_part = item.name.split("-")[-1].upper()

        if last_part in SIZE_FACTORS:
            size = last_part
        else:
            size = "Unspecified"

    return colour, size



def get_selling_price(item, product_type):

    price = frappe.db.get_value(
        "Item Price",
        {
            "item_code": item.name,
            "price_list": "Standard Selling",
            "selling": 1,
            "currency": "INR",
            "uom": item.stock_uom
        },
        "price_list_rate"
    )

    if price is not None:
        return float(price), "Item Price"

    return DEFAULT_PRICES[product_type], "Estimated"


def get_festival_details(date):

    for festival_date, festival_name in FESTIVALS.items():

        festival_date = getdate(festival_date)

        days_before = (festival_date - date).days

        if 0 <= days_before <= 21:

            return festival_name, 1.60

    return "None", 1.0


def generate_historical_data(days=730, seed=42):

    rng = np.random.default_rng(seed)

    items = get_forecastable_items()

    end_date = getdate(today()) - timedelta(days=1)

    start_date = end_date - timedelta(days=days - 1)

    dates = pd.date_range(
        start=start_date,
        end=end_date,
        freq="D"
    )

    records = []

    for item in items:

        product_type = get_product_type(item.name)

        if not product_type:
            continue

        colour, size = get_item_attributes(item)

        price, price_source = get_selling_price(
            item,
            product_type
        )

        base_demand = BASE_DEMAND[product_type]

        size_factor = SIZE_FACTORS.get(size, 1.0)

        popularity_factor = rng.uniform(0.75, 1.25)

        for index, timestamp in enumerate(dates):

            date = timestamp.date()

            seasonal_factor = SEASONAL_FACTORS[date.month]

            is_weekend = int(date.weekday() >= 5)

            weekend_factor = 1.20 if is_weekend else 1.0

            festival, festival_factor = get_festival_details(date)

            growth_factor = 1 + (index / max(days - 1, 1)) * 0.15

            expected_demand = (
                base_demand
                * size_factor
                * popularity_factor
                * seasonal_factor
                * weekend_factor
                * festival_factor
                * growth_factor
            )

            quantity = int(rng.poisson(expected_demand))

            # Simulate occasional zero-sales days
            if rng.random() < 0.04:
                quantity = 0

            revenue = round(quantity * price, 2)

            records.append({
                "date": date,
                "item_code": item.name,
                "item_name": item.item_name,
                "item_group": item.item_group,
                "stock_uom": item.stock_uom,
                "product_type": product_type,
                "colour": colour,
                "size": size,
                "quantity": quantity,
                "selling_price": price,
                "price_source": price_source,
                "revenue": revenue,
                "day_of_week": date.weekday(),
                "month": date.month,
                "is_weekend": is_weekend,
                "festival": festival,
                "is_festival_season": int(festival != "None"),
                "data_source": "Synthetic"
            })

    if not records:
        frappe.throw("No forecastable items found.")

    df = pd.DataFrame(records)

    df = df.sort_values(
        ["item_code", "date"]
    ).reset_index(drop=True)

    # Store data privately within the current site
    data_directory = Path(
        frappe.get_site_path(
            "private",
            "forecasting"
        )
    )

    data_directory.mkdir(
        parents=True,
        exist_ok=True
    )

    file_path = data_directory / "historical_sales.csv"

    df.to_csv(file_path, index=False)

    result = {
        "status": "Success",
        "data_source": "Synthetic",
        "total_records": len(df),
        "total_items": int(df["item_code"].nunique()),
        "start_date": str(start_date),
        "end_date": str(end_date),
        "total_quantity": int(df["quantity"].sum()),
        "total_revenue": round(float(df["revenue"].sum()), 2),
        "file_path": str(file_path)
    }

    print("\nSynthetic Historical Data Generated")
    print("-----------------------------------")

    for key, value in result.items():
        print(f"{key}: {value}")

    return result
