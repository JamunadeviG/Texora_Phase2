
import frappe

from collections import defaultdict
from frappe.utils import flt

from texora.forecasting.forecast_service import (
    generate_forecast
)


ALLOWED_ROLES = [
    "System Manager",
    "Demand Forecast Manager"
]


def validate_access():

    frappe.only_for(ALLOWED_ROLES)

    if not frappe.has_permission(
        "Demand Forecast",
        ptype="read"
    ):
        frappe.throw(
            "Access denied.",
            frappe.PermissionError
        )


@frappe.whitelist()
def get_companies():

    validate_access()

    return frappe.get_list(
        "Company",
        fields=["name", "company_logo"],
        order_by="name",
        limit_page_length=0
    )


@frappe.whitelist()
def get_forecast_history(company):

    validate_access()

    frappe.get_doc(
        "Company", company
    ).check_permission("read")

    return frappe.get_list(
        "Demand Forecast",
        filters={
            "company": company,
            "status": "Completed"
        },
        fields=[
            "name",
            "generated_on",
            "forecast_days",
            "forecast_start",
            "forecast_end",
            "data_source"
        ],
        order_by="generated_on desc",
        limit_page_length=50
    )


@frappe.whitelist()
def get_dashboard_data(company, forecast_id=None):

    validate_access()

    company_doc = frappe.get_doc(
        "Company", company
    )

    company_doc.check_permission("read")

    branding = {
        "company": company_doc.name,
        "logo": company_doc.company_logo,
        "currency": company_doc.default_currency
    }

    if not forecast_id:

        forecasts = frappe.get_list(
            "Demand Forecast",
            filters={
                "company": company,
                "status": "Completed"
            },
            fields=["name"],
            order_by="generated_on desc",
            limit_page_length=1
        )

        if not forecasts:

            return {
                "branding": branding,
                "has_forecast": False
            }

        forecast_id = forecasts[0].name

    doc = frappe.get_doc(
        "Demand Forecast",
        forecast_id
    )

    doc.check_permission("read")

    if doc.company != company:
        frappe.throw("Invalid company forecast.")

    if doc.status != "Completed":
        frappe.throw("Forecast is not completed.")

    items = []

    daily_demand = defaultdict(float)

    daily_revenue = defaultdict(float)

    group_demand = defaultdict(float)

    model_distribution = defaultdict(int)

    size_demand = defaultdict(float)

    colour_demand = defaultdict(float)

    price_revenue = defaultdict(float)

    for row in doc.forecast_items:

        quantity = flt(row.forecast_demand)

        revenue = flt(row.expected_revenue)

        items.append({
            "item_code": row.item_code,
            "item_name": row.item_name,
            "item_group": row.item_group,
            "stock_uom": row.stock_uom,
            "colour": row.colour,
            "size": row.size,
            "model": row.best_model,
            "quantity": quantity,
            "revenue": revenue,
            "price_source": row.price_source,
            "mae": flt(row.test_mae),
            "rmse": flt(row.test_rmse),
            "wape": row.test_wape
        })

        group_demand[row.item_group] += quantity

        model_distribution[row.best_model] += 1

        size_demand[row.size or "Unspecified"] += quantity

        colour_demand[
            row.colour or "Unspecified"
        ] += quantity

        price_revenue[
            row.price_source or "Unknown"
        ] += revenue

    for row in doc.daily_predictions:

        date = str(row.forecast_date)

        daily_demand[date] += flt(
            row.predicted_quantity
        )

        daily_revenue[date] += flt(
            row.expected_revenue
        )

    items.sort(
        key=lambda row: row["quantity"],
        reverse=True
    )

    dates = sorted(daily_demand.keys())

    return {

        "branding": branding,

        "has_forecast": True,

        "forecast": {
            "name": doc.name,
            "generated_on": str(doc.generated_on),
            "forecast_days": doc.forecast_days,
            "forecast_start": str(doc.forecast_start),
            "forecast_end": str(doc.forecast_end),
            "data_source": doc.data_source,
            "execution_time": doc.execution_time
        },

        "kpis": {
            "total_items": doc.total_items,
            "total_demand": doc.total_forecasted_demand,
            "expected_revenue": doc.total_expected_revenue,
            "average_mae": doc.average_mae,
            "average_rmse": doc.average_rmse,
            "average_wape": doc.average_wape
        },

        "items": items,

        "daily_demand": {
            "labels": dates,
            "values": [
                round(daily_demand[d], 2)
                for d in dates
            ]
        },

        "daily_revenue": {
            "labels": dates,
            "values": [
                round(daily_revenue[d], 2)
                for d in dates
            ]
        },

        "group_demand": dict(group_demand),

        "model_distribution": dict(model_distribution),

        "size_demand": dict(size_demand),

        "colour_demand": dict(colour_demand),

        "price_revenue": dict(price_revenue)
    }


@frappe.whitelist(methods=["POST"])
def generate_new_forecast(company, forecast_days=30):

    validate_access()

    return generate_forecast(
        company=company,
        forecast_days=forecast_days,
        data_source="Synthetic"
    )



@frappe.whitelist()
def get_actual_sales_dashboard(company):

    from collections import defaultdict
    from frappe.utils import flt, today, getdate, add_days

    validate_access()

    company_doc = frappe.get_doc("Company", company)
    company_doc.check_permission("read")

    if not frappe.has_permission("Sales Invoice", "read"):
        frappe.throw(
            "You do not have permission to view sales invoices.",
            frappe.PermissionError
        )

    yesterday = add_days(today(), -1)

    invoices = frappe.get_list(
        "Sales Invoice",
        filters={
            "company": company,
            "docstatus": 1,
            "posting_date": ["<=", yesterday]
        },
        fields=["name", "posting_date"],
        order_by="posting_date asc",
        limit_page_length=0
    )

    products = {}

    daily_revenue = defaultdict(float)

    quantity_by_uom = defaultdict(float)

    group_revenue = defaultdict(float)

    total_revenue = 0

    for invoice in invoices:

        doc = frappe.get_doc(
            "Sales Invoice", invoice.name
        )

        doc.check_permission("read")

        date = str(doc.posting_date)

        for row in doc.items:

            quantity = flt(row.stock_qty)

            revenue = flt(row.base_net_amount)

            uom = row.stock_uom or row.uom

            if row.item_code not in products:

                products[row.item_code] = {
                    "item_code": row.item_code,
                    "item_name": row.item_name,
                    "item_group": row.item_group,
                    "stock_uom": uom,
                    "quantity": 0,
                    "revenue": 0
                }

            products[row.item_code]["quantity"] += quantity

            products[row.item_code]["revenue"] += revenue

            daily_revenue[date] += revenue

            quantity_by_uom[uom] += quantity

            group_revenue[
                row.item_group or "Unspecified"
            ] += revenue

            total_revenue += revenue

    items = sorted(
        products.values(),
        key=lambda row: row["revenue"],
        reverse=True
    )

    first_sale = (
        str(invoices[0].posting_date)
        if invoices else None
    )

    last_sale = (
        str(invoices[-1].posting_date)
        if invoices else None
    )

    historical_days = (
        (getdate(yesterday) - getdate(first_sale)).days + 1
        if first_sale else 0
    )

    if first_sale:

        for offset in range(historical_days):

            date = str(add_days(first_sale, offset))

            daily_revenue.setdefault(date, 0)

    dates = sorted(daily_revenue.keys())

    return {

        "branding": {
            "company": company_doc.name,
            "logo": company_doc.company_logo,
            "currency": company_doc.default_currency
        },

        "data_source": "Actual",

        "kpis": {
            "total_revenue": round(total_revenue, 2),
            "total_invoices": len(invoices),
            "total_items": len(items),
            "historical_days": historical_days
        },

        "period": {
            "first_sale": first_sale,
            "last_sale": last_sale,
            "as_of": str(yesterday)
        },

        "items": items,

        "quantity_by_uom": dict(quantity_by_uom),

        "group_revenue": dict(group_revenue),

        "daily_revenue": {
            "labels": dates,
            "values": [
                round(daily_revenue[date], 2)
                for date in dates
            ]
        },

        "forecast_readiness": {
            "minimum_days": 7,
            "has_minimum_calendar_history":
                historical_days >= 7
        }
    }
