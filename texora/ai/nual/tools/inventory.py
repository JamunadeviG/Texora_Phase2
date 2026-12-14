import frappe
from texora.ai.nual.permissions import (
    validate_tool_permission
)

def get_stock_details(item_name):

    validate_tool_permission("get_stock_details")
    
    items = frappe.get_list(
        "Item",
        filters={"disabled": 0},
        or_filters=[
            ["item_code", "like", f"%{item_name}%"],
            ["item_name", "like", f"%{item_name}%"]
        ],
        fields=[
            "name",
            "item_name",
            "stock_uom"
        ],
        limit_page_length=5
    )

    if not items:
        return {
            "message": "No accessible matching items found."
        }

    results = []

    for item in items:

        bins = frappe.get_list(
            "Bin",
            filters={
                "item_code": item.name
            },
            fields=[
                "warehouse",
                "actual_qty",
                "reserved_qty",
                "projected_qty"
            ],
            limit_page_length=20
        )

        results.append({
            "item_code": item.name,
            "item_name": item.item_name,
            "uom": item.stock_uom,
            "warehouses": bins
        })

    return {
        "items": results
    }


def get_item_details(item_name):

    validate_tool_permission("get_item_details")

    items = frappe.get_list(
        "Item",
        filters={"disabled": 0},
        or_filters=[
            ["item_code", "like", f"%{item_name}%"],
            ["item_name", "like", f"%{item_name}%"]
        ],
        fields=[
            "item_code",
            "item_name",
            "item_group",
            "stock_uom",
            "is_stock_item",
            "has_variants",
            "variant_of"
        ],
        limit_page_length=5
    )

    return {
        "items": items
    }


def get_warehouse_stock(warehouse_name):

    validate_tool_permission("get_warehouse_stock")

    warehouses = frappe.get_list(
        "Warehouse",
        filters={
            "is_group": 0,
            "disabled": 0,
            "name": ["like", f"%{warehouse_name}%"]
        },
        fields=["name"],
        limit_page_length=5
    )

    results = []

    for warehouse in warehouses:

        items = frappe.get_list(
            "Bin",
            filters={
                "warehouse": warehouse.name,
                "actual_qty": [">", 0]
            },
            fields=[
                "item_code",
                "actual_qty",
                "reserved_qty",
                "stock_uom"
            ],
            limit_page_length=20
        )

        results.append({
            "warehouse": warehouse.name,
            "items": items
        })

    return {
        "warehouses": results
    }
