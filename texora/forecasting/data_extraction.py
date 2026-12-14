
import frappe
import pandas as pd

from pathlib import Path
from hashlib import sha256
from frappe.utils import getdate, today, add_days

from texora.forecasting.data_generator import (
    get_product_type,
    get_item_attributes,
    get_festival_details
)


def get_actual_data_directory(company):

    company_key = sha256(
        company.encode("utf-8")
    ).hexdigest()[:16]

    directory = Path(
        frappe.get_site_path(
            "private",
            "forecasting",
            "actual",
            company_key
        )
    )

    directory.mkdir(parents=True, exist_ok=True)

    return directory


def get_sales_history(company, from_date, to_date):

    return frappe.db.sql("""
        SELECT
            si.posting_date AS date,
            sii.item_code,
            SUM(sii.stock_qty) AS quantity,
            SUM(sii.base_net_amount) AS revenue

        FROM `tabSales Invoice Item` sii

        INNER JOIN `tabSales Invoice` si
            ON si.name = sii.parent

        WHERE si.docstatus = 1
            AND si.company = %(company)s
            AND si.posting_date BETWEEN
                %(from_date)s AND %(to_date)s

        GROUP BY
            si.posting_date,
            sii.item_code

        ORDER BY
            sii.item_code,
            si.posting_date

    """, {
        "company": company,
        "from_date": from_date,
        "to_date": to_date
    }, as_dict=True)


def get_sales_period(company):

    result = frappe.db.sql("""
        SELECT
            MIN(posting_date) AS first_sale,
            MAX(posting_date) AS last_sale,
            COUNT(*) AS total_invoices,
            COUNT(DISTINCT posting_date)
                AS active_sales_days

        FROM `tabSales Invoice`

        WHERE docstatus = 1
            AND company = %s
            AND posting_date < %s

    """, (company, today()), as_dict=True)

    return result[0]


def get_item_metadata(item_code):

    item = frappe.get_doc("Item", item_code)

    colour, size = get_item_attributes(item)

    return {
        "item_code": item.name,
        "item_name": item.item_name,
        "item_group": item.item_group,
        "stock_uom": item.stock_uom,
        "product_type": get_product_type(item.name),
        "colour": colour,
        "size": size
    }


def extract_actual_sales(
    company,
    from_date=None,
    to_date=None
):

    if not frappe.db.exists("Company", company):
        frappe.throw("Invalid Company")

    period = get_sales_period(company)

    if not period["first_sale"]:
        frappe.throw(
            "No completed sales history available."
        )

    from_date = getdate(
        from_date or period["first_sale"]
    )

    to_date = getdate(
        to_date or add_days(today(), -1)
    )

    if from_date > to_date:
        frappe.throw("Invalid date range")

    if to_date >= getdate(today()):
        frappe.throw(
            "Use completed historical days only."
        )

    sales = get_sales_history(
        company,
        from_date,
        to_date
    )

    if not sales:
        frappe.throw(
            "No sales found in the selected period."
        )

    sales_df = pd.DataFrame([dict(row) for row in sales])

    sales_df["date"] = pd.to_datetime(
        sales_df["date"]
    )

    sales_df["quantity"] = pd.to_numeric(
        sales_df["quantity"]
    )

    sales_df["revenue"] = pd.to_numeric(
        sales_df["revenue"]
    )

    records = []

    for item_code, item_sales in sales_df.groupby(
        "item_code"
    ):

        metadata = get_item_metadata(item_code)

        # Avoid assuming zero demand before the
        # product's first observed sale.
        first_item_date = item_sales["date"].min()

        dates = pd.date_range(
            start=first_item_date,
            end=to_date,
            freq="D"
        )

        daily_sales = item_sales.set_index("date")[
            ["quantity", "revenue"]
        ]

        daily_sales = daily_sales.reindex(
            dates,
            fill_value=0
        )

        positive_sales = item_sales[
            item_sales["quantity"] > 0
        ]

        sold_quantity = positive_sales[
            "quantity"
        ].sum()

        sales_revenue = positive_sales[
            "revenue"
        ].sum()

        average_price = (
            sales_revenue / sold_quantity
            if sold_quantity > 0
            else 0
        )

        for date, row in daily_sales.iterrows():

            quantity = float(row["quantity"])

            revenue = float(row["revenue"])

            festival, multiplier = (
                get_festival_details(date.date())
            )

            selling_price = (
                revenue / quantity
                if quantity > 0
                else average_price
            )

            records.append({

                "date": date.strftime("%Y-%m-%d"),

                **metadata,

                "quantity": quantity,

                "selling_price": round(
                    selling_price, 4
                ),

                "price_source": "Actual Sales",

                "revenue": round(revenue, 2),

                "day_of_week": date.dayofweek,

                "month": date.month,

                "is_weekend": int(
                    date.dayofweek >= 5
                ),

                "festival": festival,

                "is_festival_season": int(
                    multiplier > 1
                ),

                "data_source": "Actual"
            })

    df = pd.DataFrame(records)

    df = df.sort_values(
        ["item_code", "date"]
    ).reset_index(drop=True)

    directory = get_actual_data_directory(company)

    file_path = directory / "actual_sales.csv"

    df.to_csv(file_path, index=False)

    quantities = df.groupby(
        "stock_uom"
    )["quantity"].sum()

    history_by_item = df.groupby(
        "item_code"
    )["date"].count()

    return {

        "status": "Success",

        "company": company,

        "data_source": "Actual",

        "file_path": str(file_path),

        "total_records": len(df),

        "total_items": df["item_code"].nunique(),

        "from_date": str(from_date),

        "to_date": str(to_date),

        "historical_days": (
            to_date - from_date
        ).days + 1,

        "total_revenue": round(
            float(df["revenue"].sum()), 2
        ),

        "quantity_by_uom": {
            str(uom): float(quantity)
            for uom, quantity in quantities.items()
        },

        "history_by_item": {
            str(item): int(days)
            for item, days in history_by_item.items()
        },

        "eligible_items_for_baseline": [
            str(item)
            for item, days in history_by_item.items()
            if days >= 7
        ]
    }