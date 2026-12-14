import json
import frappe
import requests

from texora.ai.nual.prompts import SYSTEM_PROMPT
from texora.ai.nual.llm_client import generate_response
from texora.ai.nual.tool_registry import (
    get_allowed_tools,
    AVAILABLE_FUNCTIONS
)

from texora.ai.nual.permissions import (
    validate_tool_permission
)

@frappe.whitelist(methods=["POST"])
def chat(message):

    user = frappe.session.user

    if user == "Guest":
        frappe.throw(
            "Authentication required.",
            frappe.PermissionError
        )

    if user != "Administrator":
        frappe.throw(
            "You are not permitted to access internal Nual.",
            frappe.PermissionError
        )

    if not isinstance(message, str) or not message.strip():
        frappe.throw("Please enter a message.")

    if len(message) > 1000:
        frappe.throw("Message is too long.")

    messages = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT
        },
        {
            "role": "user",
            "content": message.strip()
        }
    ]

    try:

        assistant_message = generate_response(
            messages,
            tools=get_allowed_tools()
        )

        tool_calls = assistant_message.get("tool_calls") or []

        if not tool_calls:
            return {
                "assistant": "Nual",
                "response": assistant_message.get("content", "")
            }

        messages.append(assistant_message)

        for tool_call in tool_calls[:3]:

            function = tool_call.get("function", {})
            function_name = function.get("name")
            arguments = function.get("arguments", {})

            result = execute_tool(
                function_name,
                arguments
            )

            messages.append({
                "role": "tool",
                "tool_name": function_name,
                "content": json.dumps(
                    result,
                    default=str
                )
            })

        final_message = generate_response(messages)

        return {
            "assistant": "Nual",
            "response": final_message.get("content", "")
        }

    except requests.exceptions.ConnectionError:
        frappe.throw("Nual is offline.")

    except requests.exceptions.Timeout:
        frappe.throw("Nual took too long to respond.")

    except frappe.PermissionError:
        frappe.throw(
            "You do not have permission to access this data.",
            frappe.PermissionError
        )

    except Exception:

        frappe.log_error(
            title="Nual AI Error",
            message=frappe.get_traceback()
        )

        frappe.throw("Nual could not process your request.")

def execute_tool(function_name, arguments):

    function = AVAILABLE_FUNCTIONS.get(function_name)

    if not function:
        return {"error": "Unknown function."}

    # Mandatory server-side authorization
    validate_tool_permission(function_name)

    if not isinstance(arguments, dict):
        return {"error": "Invalid arguments."}

    expected_argument = (
        "warehouse_name"
        if function_name == "get_warehouse_stock"
        else "item_name"
    )

    value = arguments.get(expected_argument)

    if (
        not isinstance(value, str)
        or not value.strip()
        or len(value) > 100
    ):
        return {"error": "Invalid search value."}

    if "%" in value or "_" in value:
        return {"error": "Wildcard characters are not supported."}

    return function(**{
        expected_argument: value.strip()
    })