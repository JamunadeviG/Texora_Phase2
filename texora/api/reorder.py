
import frappe
from frappe.utils import flt

@frappe.whitelist(methods=["POST"])
def confirm_reorder_levels(rows, warehouse=None, material_request_type="Purchase"):
    if not warehouse: frappe.throw("Select Warehouse.")

    allowed_types = ["Purchase", "Material Transfer", "Material Issue", "Manufacture"]
    if material_request_type not in allowed_types: frappe.throw("Invalid Material Request Type.")

    rows = frappe.parse_json(rows)
    if not isinstance(rows, list) or not rows: frappe.throw("Please select at least one item.")

    updated = 0
    processed_items = set()

    for r in rows:
        item_code = r.get("item")
        if not item_code: frappe.throw("Item code is missing.")
        if item_code in processed_items: continue

        processed_items.add(item_code)
        item = frappe.get_doc("Item", item_code)

        if not item.is_stock_item: frappe.throw(f"Item {item_code} is not a stock item.")

        reorder_level = flt(r.get("reorder_level"))
        reorder_qty = flt(r.get("reorder_qty") if r.get("reorder_qty") is not None else r.get("safety_stock"))

        if reorder_level < 0 or reorder_qty < 0:
            frappe.throw(f"Reorder values cannot be negative for {item_code}.")

        existing = item.get("reorder_levels", {"warehouse": warehouse})
        reorder_row = existing[0] if existing else item.append("reorder_levels", {"warehouse": warehouse})

        reorder_row.warehouse_reorder_level = reorder_level
        reorder_row.warehouse_reorder_qty = reorder_qty
        reorder_row.material_request_type = material_request_type

        item.save()
        updated += 1

    return updated