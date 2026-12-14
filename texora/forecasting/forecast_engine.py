
import frappe
import pandas as pd
import numpy as np

from sklearn.ensemble import RandomForestRegressor
from statsmodels.tsa.holtwinters import ExponentialSmoothing

from texora.forecasting.preprocessing import (
    FEATURE_COLUMNS,
    TARGET_COLUMN,
    get_data_directory,
    load_historical_data,
    clean_data,
    add_calendar_features,
    add_lag_features,
    add_rolling_features
)

from texora.forecasting.data_generator import (
    get_festival_details
)


MODELS = [
    "Moving Average",
    "Holt-Winters",
    "Random Forest"
]


# ----------------------------------------
# 1. Evaluation metrics
# ----------------------------------------

def calculate_metrics(actual, predicted):

    actual = np.asarray(actual, dtype=float)
    predicted = np.asarray(predicted, dtype=float)

    errors = actual - predicted

    mae = np.mean(np.abs(errors))

    rmse = np.sqrt(np.mean(errors ** 2))

    denominator = np.sum(np.abs(actual))

    wape = (
        np.sum(np.abs(errors)) / denominator * 100
        if denominator > 0
        else None
    )

    return {
        "mae": float(mae),
        "rmse": float(rmse),
        "wape": float(wape) if wape is not None else None
    }


# ----------------------------------------
# 2. Moving Average
# ----------------------------------------

def moving_average_forecast(history, days, window=30):

    values = history["quantity"].astype(float).tolist()

    predictions = []

    for _ in range(days):

        prediction = float(
            np.mean(values[-window:])
        )

        prediction = max(0.0, prediction)

        predictions.append(prediction)

        values.append(prediction)

    return np.array(predictions)


# ----------------------------------------
# 3. Holt-Winters
# ----------------------------------------

def holt_winters_forecast(history, days):

    series = (
        history
        .set_index("date")["quantity"]
        .astype(float)
        .asfreq("D")
    )

    model = ExponentialSmoothing(
        series,
        trend="add",
        damped_trend=True,
        seasonal="add",
        seasonal_periods=7,
        initialization_method="estimated"
    )

    fitted_model = model.fit(
        optimized=True
    )

    predictions = fitted_model.forecast(days)

    return np.maximum(
        predictions.to_numpy(),
        0
    )


# ----------------------------------------
# 4. Festival calendar
# ----------------------------------------

def get_future_festival_flag(date):

    date = pd.Timestamp(date).date()

    # Configured Pongal assumption for the
    # upcoming demonstration forecast.
    pongal = pd.Timestamp("2027-01-14").date()

    days_before = (pongal - date).days

    if 0 <= days_before <= 21:
        return 1

    festival, _ = get_festival_details(date)

    return int(festival != "None")


# ----------------------------------------
# 5. Generate future ML features
# ----------------------------------------

def build_future_features(date, values, start_date):

    date = pd.Timestamp(date)

    month = date.month

    features = {
        "day_of_week": date.dayofweek,
        "day_of_month": date.day,
        "month": month,
        "week_of_year": int(date.isocalendar().week),
        "quarter": date.quarter,
        "is_weekend": int(date.dayofweek >= 5),
        "is_festival_season": get_future_festival_flag(date),
        "time_index": (date - start_date).days,

        "month_sin": np.sin(
            2 * np.pi * (month - 1) / 12
        ),

        "month_cos": np.cos(
            2 * np.pi * (month - 1) / 12
        ),

        "lag_1": values[-1],
        "lag_7": values[-7],
        "lag_14": values[-14],
        "lag_30": values[-30],
        "lag_365": values[-365],

        "rolling_mean_7": np.mean(values[-7:]),
        "rolling_mean_14": np.mean(values[-14:]),
        "rolling_mean_30": np.mean(values[-30:]),

        "rolling_std_7": np.std(
            values[-7:], ddof=1
        ),

        "rolling_std_30": np.std(
            values[-30:], ddof=1
        )
    }

    return pd.DataFrame(
        [features],
        columns=FEATURE_COLUMNS
    )


# ----------------------------------------
# 6. Random Forest
# ----------------------------------------

def random_forest_forecast(history, days):

    history = history.copy()

    history = history.sort_values(
        "date"
    ).reset_index(drop=True)

    if len(history) <= 365:

        raise ValueError(
            "Insufficient history for Random Forest."
        )

    processed = add_calendar_features(history)

    processed = add_lag_features(processed)

    processed = add_rolling_features(processed)

    processed = processed.dropna(
        subset=FEATURE_COLUMNS
    )

    X_train = processed[FEATURE_COLUMNS]

    y_train = processed[TARGET_COLUMN]

    model = RandomForestRegressor(
        n_estimators=100,
        max_depth=10,
        min_samples_leaf=3,
        random_state=42,
        n_jobs=1
    )

    model.fit(X_train, y_train)

    values = history["quantity"].astype(float).tolist()

    start_date = history["date"].min()

    last_date = history["date"].max()

    predictions = []

    for step in range(1, days + 1):

        future_date = (
            last_date
            + pd.Timedelta(days=step)
        )

        features = build_future_features(
            future_date,
            values,
            start_date
        )

        prediction = float(
            model.predict(features)[0]
        )

        prediction = max(0.0, prediction)

        predictions.append(prediction)

        # Use predicted demand as future history.
        # Never use actual future sales.
        values.append(prediction)

    return np.array(predictions)


# ----------------------------------------
# 7. Model dispatcher
# ----------------------------------------

def predict(model_name, history, days):

    if model_name == "Moving Average":

        predictions = moving_average_forecast(
            history, days
        )

    elif model_name == "Holt-Winters":

        predictions = holt_winters_forecast(
            history, days
        )

    elif model_name == "Random Forest":

        predictions = random_forest_forecast(
            history, days
        )

    else:

        raise ValueError(
            f"Unknown model: {model_name}"
        )

    if len(predictions) != days:
        raise ValueError("Incorrect forecast length.")

    if not np.isfinite(predictions).all():
        raise ValueError("Invalid forecast values.")

    return predictions


# ----------------------------------------
# 8. Model selection
# ----------------------------------------

def select_best_model(history, validation_days=30):

    train = history.iloc[:-validation_days].copy()

    validation = history.iloc[-validation_days:].copy()

    actual = validation["quantity"].to_numpy()

    results = []

    for model_name in MODELS:

        try:

            predictions = predict(
                model_name,
                train,
                validation_days
            )

            metrics = calculate_metrics(
                actual,
                predictions
            )

            results.append({
                "model": model_name,
                "status": "Success",
                **metrics
            })

        except Exception as error:

            results.append({
                "model": model_name,
                "status": "Failed",
                "error": str(error)
            })

            print(
                f"{model_name} failed: {error}"
            )

    successful = [
        row for row in results
        if row["status"] == "Success"
    ]

    if not successful:

        raise ValueError(
            "All forecasting models failed."
        )

    best_model = min(
        successful,
        key=lambda row: row["mae"]
    )

    return best_model["model"], results


# ----------------------------------------
# 9. Complete forecasting pipeline
# ----------------------------------------

def run_forecasting(forecast_days=30):

    forecast_days = int(forecast_days)

    if forecast_days not in [7, 15, 30, 60]:

        frappe.throw(
            "Forecast days must be 7, 15, 30 or 60."
        )

    df = clean_data(
        load_historical_data()
    )

    validation_days = 30
    test_days = 30

    forecast_records = []

    evaluation_records = []

    summary_records = []

    backtest_records = []

    for item_code, history in df.groupby("item_code"):

        history = history.sort_values(
            "date"
        ).reset_index(drop=True)

        print(f"\nProcessing: {item_code}")

        if len(history) <= 365 + validation_days + test_days:

            frappe.throw(
                f"Insufficient history for {item_code}"
            )

        # Reserve the final 30 days for testing.
        development = history.iloc[:-test_days].copy()

        test = history.iloc[-test_days:].copy()

        # Select model using validation data only.
        best_model, results = select_best_model(
            development,
            validation_days
        )

        for result in results:

            evaluation_records.append({
                "item_code": item_code,
                "evaluation_type": "Validation",
                "selected": int(
                    result["model"] == best_model
                ),
                **result
            })

        # Evaluate selected model on unseen test data.
        test_predictions = predict(
            best_model,
            development,
            test_days
        )

        test_metrics = calculate_metrics(
            test["quantity"].to_numpy(),
            test_predictions
        )

        evaluation_records.append({
            "item_code": item_code,
            "evaluation_type": "Test",
            "model": best_model,
            "status": "Success",
            "selected": 1,
            **test_metrics
        })

        for row, prediction in zip(
            test.itertuples(),
            test_predictions
        ):

            backtest_records.append({
                "date": str(row.date.date()),
                "item_code": item_code,
                "model": best_model,
                "actual_quantity": float(row.quantity),
                "predicted_quantity": float(prediction),
                "data_source": row.data_source
            })

        # Retrain using the complete historical dataset.
        future_predictions = predict(
            best_model,
            history,
            forecast_days
        )

        latest = history.iloc[-1]

        last_date = latest["date"]

        price = float(latest["selling_price"])

        total_demand = float(
            np.sum(future_predictions)
        )

        expected_revenue = total_demand * price

        for step, quantity in enumerate(
            future_predictions,
            start=1
        ):

            future_date = (
                last_date
                + pd.Timedelta(days=step)
            )

            forecast_records.append({
                "date": str(future_date.date()),
                "item_code": item_code,
                "item_name": latest["item_name"],
                "item_group": latest["item_group"],
                "product_type": latest["product_type"],
                "stock_uom": latest["stock_uom"],
                "colour": latest["colour"],
                "size": latest["size"],
                "model": best_model,
                "predicted_quantity": round(
                    float(quantity), 4
                ),
                "selling_price": price,
                "price_source": latest["price_source"],
                "expected_revenue": round(
                    float(quantity) * price, 2
                ),
                "data_source": latest["data_source"]
            })

        summary_records.append({
            "item_code": item_code,
            "item_name": latest["item_name"],
            "item_group": latest["item_group"],
            "stock_uom": latest["stock_uom"],
            "colour": latest["colour"],
            "size": latest["size"],
            "best_model": best_model,
            "forecast_days": forecast_days,
            "forecasted_demand": round(
                total_demand, 2
            ),
            "expected_revenue": round(
                expected_revenue, 2
            ),
            "price_source": latest["price_source"],
            "test_mae": round(
                test_metrics["mae"], 4
            ),
            "test_rmse": round(
                test_metrics["rmse"], 4
            ),
            "test_wape": (
                round(test_metrics["wape"], 4)
                if test_metrics["wape"] is not None
                else None
            ),
            "data_source": latest["data_source"]
        })

        print(f"Best Model: {best_model}")
        print(f"Test MAE: {test_metrics['mae']:.4f}")
        print(f"Test RMSE: {test_metrics['rmse']:.4f}")
        print(f"Forecasted Demand: {total_demand:.2f}")

    directory = get_data_directory()

    forecast_df = pd.DataFrame(forecast_records)

    evaluation_df = pd.DataFrame(evaluation_records)

    summary_df = pd.DataFrame(summary_records)

    backtest_df = pd.DataFrame(backtest_records)

    forecast_df.to_csv(
        directory / "future_forecast.csv",
        index=False
    )

    evaluation_df.to_csv(
        directory / "model_evaluation.csv",
        index=False
    )

    summary_df.to_csv(
        directory / "forecast_summary.csv",
        index=False
    )

    backtest_df.to_csv(
        directory / "backtest_predictions.csv",
        index=False
    )

    result = {
        "status": "Success",
        "total_items": len(summary_df),
        "forecast_days": forecast_days,
        "forecast_records": len(forecast_df),
        "forecast_start": str(forecast_df["date"].min()),
        "forecast_end": str(forecast_df["date"].max()),
        "total_forecasted_demand": round(
            float(summary_df["forecasted_demand"].sum()),
            2
        ),
        "total_expected_revenue": round(
            float(summary_df["expected_revenue"].sum()),
            2
        ),
        "model_distribution": {
            str(model): int(count)
            for model, count in
            summary_df["best_model"].value_counts().items()
        },
        "data_source": "Synthetic"
    }

    print("\nDemand Forecasting Completed")
    print("--------------------------------")

    for key, value in result.items():

        print(f"{key}: {value}")

    return result
