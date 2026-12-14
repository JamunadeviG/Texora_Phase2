
import frappe
import pandas as pd
import numpy as np

from pathlib import Path


LAGS = [1, 7, 14, 30, 365]

ROLLING_WINDOWS = [7, 14, 30]

FEATURE_COLUMNS = [
    "day_of_week",
    "day_of_month",
    "month",
    "week_of_year",
    "quarter",
    "is_weekend",
    "is_festival_season",
    "time_index",
    "month_sin",
    "month_cos",
    "lag_1",
    "lag_7",
    "lag_14",
    "lag_30",
    "lag_365",
    "rolling_mean_7",
    "rolling_mean_14",
    "rolling_mean_30",
    "rolling_std_7",
    "rolling_std_30"
]

TARGET_COLUMN = "quantity"


def get_data_directory():

    return Path(
        frappe.get_site_path(
            "private",
            "forecasting"
        )
    )


def load_historical_data():

    file_path = (
        get_data_directory()
        / "historical_sales.csv"
    )

    if not file_path.exists():
        frappe.throw(
            "Historical sales dataset not found. "
            "Generate the dataset first."
        )

    df = pd.read_csv(
        file_path,
        parse_dates=["date"],
        keep_default_na=False
    )

    return df


def clean_data(df):

    df = df.copy()

    required_columns = [
        "date",
        "item_code",
        "quantity",
        "selling_price",
        "is_festival_season"
    ]

    for column in required_columns:

        if column not in df.columns:
            frappe.throw(
                f"Missing required column: {column}"
            )

    df["date"] = pd.to_datetime(
        df["date"],
        errors="raise"
    )

    for column in [
        "quantity",
        "selling_price",
        "is_festival_season"
    ]:

        df[column] = pd.to_numeric(
            df[column],
            errors="raise"
        )

    if df[required_columns].isna().any().any():
        frappe.throw("Missing required data detected.")

    if df["item_code"].str.strip().eq("").any():
        frappe.throw("Empty item code detected.")

    if not np.isfinite(
        df[["quantity", "selling_price"]]
    ).all().all():
        frappe.throw("Invalid numerical values detected.")

    if (df["quantity"] < 0).any():
        frappe.throw("Negative demand detected.")

    if (df["selling_price"] < 0).any():
        frappe.throw("Negative selling price detected.")

    if not df["is_festival_season"].isin([0, 1]).all():
        frappe.throw("Invalid festival season value.")

    df = df.drop_duplicates()

    if df.duplicated(
        subset=["item_code", "date"]
    ).any():
        frappe.throw(
            "Multiple records found for the same item and date."
        )

    df = df.sort_values(
        ["item_code", "date"]
    ).reset_index(drop=True)

    # Verify continuous daily observations
    for item_code, group in df.groupby("item_code"):

        gaps = group["date"].diff().dropna()

        if not gaps.eq(pd.Timedelta(days=1)).all():
            frappe.throw(
                f"Missing daily observations for {item_code}"
            )

    return df


def add_calendar_features(df):

    df = df.copy()

    df["day_of_week"] = df["date"].dt.dayofweek

    df["day_of_month"] = df["date"].dt.day

    df["month"] = df["date"].dt.month

    df["week_of_year"] = (
        df["date"].dt.isocalendar().week.astype(int)
    )

    df["quarter"] = df["date"].dt.quarter

    df["is_weekend"] = (
        df["day_of_week"] >= 5
    ).astype(int)

    df["time_index"] = (
        df["date"] - df["date"].min()
    ).dt.days

    # Cyclical encoding of month
    df["month_sin"] = np.sin(
        2 * np.pi * (df["month"] - 1) / 12
    )

    df["month_cos"] = np.cos(
        2 * np.pi * (df["month"] - 1) / 12
    )

    return df


def add_lag_features(df):

    df = df.copy()

    grouped = df.groupby("item_code")["quantity"]

    for lag in LAGS:

        df[f"lag_{lag}"] = grouped.shift(lag)

    return df


def add_rolling_features(df):

    df = df.copy()

    grouped = df.groupby("item_code")["quantity"]

    for window in ROLLING_WINDOWS:

        df[f"rolling_mean_{window}"] = (
            grouped.transform(
                lambda values:
                    values.shift(1)
                    .rolling(window=window)
                    .mean()
            )
        )

    for window in [7, 30]:

        df[f"rolling_std_{window}"] = (
            grouped.transform(
                lambda values:
                    values.shift(1)
                    .rolling(window=window)
                    .std()
            )
        )

    return df


def split_data(df, test_days=30):

    if test_days <= 0:
        frappe.throw("Test days must be positive.")

    last_date = df["date"].max()

    test_start = (
        last_date
        - pd.Timedelta(days=test_days - 1)
    )

    train = df[
        df["date"] < test_start
    ].copy()

    test = df[
        df["date"] >= test_start
    ].copy()

    if train.empty or test.empty:
        frappe.throw(
            "Insufficient data for train-test split."
        )

    if set(train["item_code"]) != set(test["item_code"]):
        frappe.throw(
            "Some items are missing from training or testing data."
        )

    return train, test


def prepare_dataset(test_days=30):

    df = load_historical_data()

    original_records = len(df)

    df = clean_data(df)

    df = add_calendar_features(df)

    df = add_lag_features(df)

    df = add_rolling_features(df)

    # Remove initial records without sufficient history
    df = df.dropna(
        subset=FEATURE_COLUMNS
    ).reset_index(drop=True)

    if df.empty:
        frappe.throw(
            "Insufficient historical data for feature engineering."
        )

    train, test = split_data(
        df,
        test_days=test_days
    )

    directory = get_data_directory()

    df.to_csv(
        directory / "processed_sales.csv",
        index=False
    )

    train.to_csv(
        directory / "train_sales.csv",
        index=False
    )

    test.to_csv(
        directory / "test_sales.csv",
        index=False
    )

    result = {
        "status": "Success",
        "original_records": original_records,
        "processed_records": len(df),
        "removed_records": original_records - len(df),
        "total_items": int(df["item_code"].nunique()),
        "total_features": len(FEATURE_COLUMNS),
        "training_records": len(train),
        "testing_records": len(test),
        "training_start": str(train["date"].min().date()),
        "training_end": str(train["date"].max().date()),
        "testing_start": str(test["date"].min().date()),
        "testing_end": str(test["date"].max().date())
    }

    print("\nDataset Preprocessing Completed")
    print("--------------------------------")

    for key, value in result.items():
        print(f"{key}: {value}")

    return result
