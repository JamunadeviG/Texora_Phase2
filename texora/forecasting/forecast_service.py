
import frappe
import pandas as pd
import time

from filelock import FileLock, Timeout
from frappe.utils import now_datetime

from texora.forecasting.forecast_engine import run_forecasting

from texora.forecasting.preprocessing import (
    get_data_directory
)


ALLOWED_ROLES = [
    "System Manager",
    "Demand Forecast Manager"
]

ALLOWED_FORECAST_DAYS = [7, 15, 30, 60]


# ----------------------------------------
# 1. Permission validation
# ----------------------------------------

def validate_permissions():

    frappe.only_for(ALLOWED_ROLES)

    if not frappe.has_permission(
        "Demand Forecast",
        ptype="create"
    ):
        frappe.throw(
            "You do not have permission to generate forecasts.",
            frappe.PermissionError
        )


# ----------------------------------------
# 2. Validate input
# ----------------------------------------

def validate_input(company, forecast_days, data_source):

    try:
        forecast_days = int(forecast_days)

    except (TypeError, ValueError):
        frappe.throw("Invalid forecast days.")

    if forecast_days not in ALLOWED_FORECAST_DAYS:

        frappe.throw(
            "Forecast days must be 7, 15, 30 or 60."
        )

    if not company or not frappe.db.exists(
        "Company", company
    ):
        frappe.throw("Invalid company.")

    company_doc = frappe.get_doc(
        "Company", company
    )

    company_doc.check_permission("read")

    if data_source != "Synthetic":

        frappe.throw(
            "Actual sales forecasting is not enabled yet."
        )

    return forecast_days


# ----------------------------------------
# 3. Read generated forecast files
# ----------------------------------------

def load_forecast_results():

    directory = get_data_directory()

    summary_path = directory / "forecast_summary.csv"

    daily_path = directory / "future_forecast.csv"

    if not summary_path.exists():
        frappe.throw("Forecast summary file not found.")

    if not daily_path.exists():
        frappe.throw("Daily forecast file not found.")

    summary = pd.read_csv(
        summary_path,
        keep_default_na=False
    )

    daily = pd.read_csv(
        daily_path,
        keep_default_na=False
    )

    if summary.empty or daily.empty:
        frappe.throw("Forecast results are empty.")

    return summary, daily


# ----------------------------------------
# 4. Handle optional numeric values
# ----------------------------------------

def optional_float(value):

    if value == "" or pd.isna(value):
        return None

    return float(value)


# ----------------------------------------
# 5. Populate product summary
# ----------------------------------------


def populate_forecast_items(doc, summary):

    for row in summary.itertuples(index=False):

        doc.append("forecast_items", {
            "item_code": row.item_code,
            "item_name": row.item_name,
            "item_group": row.item_group,
            "stock_uom": row.stock_uom,
            "colour": row.colour,
            "size": row.size,
            "best_model": row.best_model,
            "forecast_demand": float(row.forecasted_demand),
            "expected_revenue": float(row.expected_revenue),
            "price_source": row.price_source,
            "test_mae": optional_float(row.test_mae),
            "test_rmse": optional_float(row.test_rmse),
            "test_wape": optional_float(row.test_wape)
        })



# ----------------------------------------
# 6. Populate daily predictions
# ----------------------------------------

def populate_daily_predictions(doc, daily):

    for row in daily.itertuples(index=False):

        doc.append("daily_predictions", {

            "forecast_date": row.date,

            "item_code": row.item_code,

            "predicted_quantity": float(
                row.predicted_quantity
            ),

            "selling_price": float(
                row.selling_price
            ),

            "expected_revenue": float(
                row.expected_revenue
            ),

            "model": row.model,

            "price_source": row.price_source

        })


# ----------------------------------------
# 7. Calculate average metrics
# ----------------------------------------

def calculate_average(df, column):

    values = pd.to_numeric(
        df[column],
        errors="coerce"
    ).dropna()

    if values.empty:
        return None

    return round(float(values.mean()), 4)


# ----------------------------------------
# 8. Create Demand Forecast document
# ----------------------------------------

def create_forecast_document(
    company,
    forecast_days,
    data_source,
    result,
    summary,
    daily,
    started_at
):

    doc = frappe.new_doc("Demand Forecast")

    doc.company = company

    doc.forecast_days = str(forecast_days)

    doc.data_source = data_source

    doc.generated_on = now_datetime()

    doc.forecast_start = result["forecast_start"]

    doc.forecast_end = result["forecast_end"]

    doc.status = "Completed"

    doc.total_items = int(result["total_items"])

    doc.total_forecasted_demand = float(
        result["total_forecasted_demand"]
    )

    doc.total_expected_revenue = float(
        result["total_expected_revenue"]
    )

    doc.average_mae = calculate_average(
        summary, "test_mae"
    )

    doc.average_rmse = calculate_average(
        summary, "test_rmse"
    )

    doc.average_wape = calculate_average(
        summary, "test_wape"
    )

    populate_forecast_items(doc, summary)

    populate_daily_predictions(doc, daily)

    doc.execution_time = round(
        time.perf_counter() - started_at,
        2
    )

    doc.insert()

    return doc


# ----------------------------------------
# 9. Main forecasting service
# ----------------------------------------

@frappe.whitelist(methods=["POST"])
def generate_forecast(
    company,
    forecast_days=30,
    data_source="Synthetic"
):

    validate_permissions()

    forecast_days = validate_input(
        company,
        forecast_days,
        data_source
    )

    started_at = time.perf_counter()

    directory = get_data_directory()

    directory.mkdir(
        parents=True,
        exist_ok=True
    )

    lock = FileLock(
        str(directory / "forecast.lock"),
        timeout=0
    )

    try:

        with lock:

            result = run_forecasting(
                forecast_days=forecast_days
            )

            summary, daily = load_forecast_results()

            if len(summary) != result["total_items"]:
                frappe.throw(
                    "Forecast summary count mismatch."
                )

            if len(daily) != result["forecast_records"]:
                frappe.throw(
                    "Daily forecast count mismatch."
                )

            doc = create_forecast_document(
                company,
                forecast_days,
                data_source,
                result,
                summary,
                daily,
                started_at
            )

            return {
                "status": "Success",
                "forecast_id": doc.name,
                "company": doc.company,
                "forecast_days": forecast_days,
                "total_items": doc.total_items,
                "total_forecasted_demand":
                    doc.total_forecasted_demand,
                "total_expected_revenue":
                    doc.total_expected_revenue,
                "average_mae": doc.average_mae,
                "average_rmse": doc.average_rmse,
                "average_wape": doc.average_wape,
                "execution_time": doc.execution_time,
                "forecast_items": len(doc.forecast_items),
                "daily_predictions": len(
                    doc.daily_predictions
                )
            }

    except Timeout:

        frappe.throw(
            "Another forecast is currently running. "
            "Please try again later."
        )

    except Exception:

        frappe.log_error(
            title="Demand Forecast Generation Failed",
            message=frappe.get_traceback()
        )

        raise
