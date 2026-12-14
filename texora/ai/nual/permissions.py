import frappe


TOOL_PERMISSIONS = {
    "get_stock_details": {
        "Stock Manager"
    },

    "get_warehouse_stock": {
        "Stock Manager"
    },

    "get_item_details": {
        "Stock Manager",
        "Sales User",
        "Purchase User"
    }
}


def can_access_tool(tool_name):

    user = frappe.session.user

    if user == "Guest":
        return False

    # Unknown tools are denied by default
    if tool_name not in TOOL_PERMISSIONS:
        return False

    # Administrator can access registered tools
    if user == "Administrator":
        return True

    user_roles = set(frappe.get_roles(user))

    allowed_roles = TOOL_PERMISSIONS[tool_name]

    return bool(user_roles & allowed_roles)


def validate_tool_permission(tool_name):

    if not can_access_tool(tool_name):

        frappe.throw(
            "You are not authorized to access this information.",
            frappe.PermissionError
        )
