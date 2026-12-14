from texora.ai.nual.tools.inventory import (
    get_stock_details,
    get_item_details,
    get_warehouse_stock
)
from texora.ai.nual.permissions import can_access_tool


AVAILABLE_FUNCTIONS = {
    "get_stock_details": get_stock_details,
    "get_item_details": get_item_details,
    "get_warehouse_stock": get_warehouse_stock
}


TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_stock_details",
            "description": (
                "Get current stock quantities of an item "
                "in accessible ERPNext warehouses."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "item_name": {
                        "type": "string",
                        "description": "Item name or item code"
                    }
                },
                "required": ["item_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_item_details",
            "description": (
                "Get item master details such as item group, "
                "stock UOM and variant information."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "item_name": {
                        "type": "string",
                        "description": "Item name or item code"
                    }
                },
                "required": ["item_name"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_warehouse_stock",
            "description": (
                "Get items and stock quantities in a warehouse."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "warehouse_name": {
                        "type": "string",
                        "description": "Name of the warehouse"
                    }
                },
                "required": ["warehouse_name"]
            }
        }
    }
]

def get_allowed_tools():

    return [
        tool
        for tool in TOOLS
        if can_access_tool(
            tool["function"]["name"]
        )
    ]