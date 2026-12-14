
import frappe
from frappe import _
from frappe.utils import flt, today, add_months, get_first_day


def get_context(context):

    context.no_cache = 1
    context.title = "Overview"
    context.show_sidebar = False
    context.full_width = True

    user = frappe.session.user

    if user == "Guest":
        frappe.local.flags.redirect_location = (
            "/login?redirect-to=/customer_dashboard"
        )
        raise frappe.Redirect

    customers = get_linked_customers(user)

    if not customers:
        frappe.throw(
            _("No Customer account is linked to your user."),
            frappe.PermissionError
        )

    context.customer_name = frappe.db.get_value(
        "Customer", customers[0], "customer_name"
    )

    context.user_name = frappe.db.get_value(
        "User", user, "full_name"
    )

    context.kpis = get_kpis(customers)
    context.recent_orders = get_recent_orders(customers)
    context.recent_invoices = get_recent_invoices(customers)
    context.monthly_purchases = get_monthly_purchases(customers)
    context.order_status = get_order_status(customers)
    context.top_products = get_top_products(customers)

    return context


def get_linked_customers(user):

    contacts = frappe.get_all(
        "Contact",
        filters={"user": user},
        pluck="name"
    )

    if not contacts:
        return []

    customers = frappe.get_all(
        "Dynamic Link",
        filters={
            "parenttype": "Contact",
            "parentfield": "links",
            "parent": ["in", contacts],
            "link_doctype": "Customer"
        },
        pluck="link_name"
    )

    return list(set(customers))


def get_kpis(customers):

    total_orders = frappe.db.count(
        "Sales Order",
        filters={
            "customer": ["in", customers],
            "docstatus": 1
        }
    )

    pending_orders = frappe.db.count(
        "Sales Order",
        filters={
            "customer": ["in", customers],
            "docstatus": 1,
            "status": [
                "not in",
                ["Completed", "Closed", "On Hold"]
            ]
        }
    )

    invoice_data = frappe.db.sql("""
        SELECT
            COALESCE(SUM(base_grand_total), 0)
                AS total_purchases,
            COALESCE(SUM(
                outstanding_amount * conversion_rate
            ), 0) AS outstanding_amount
        FROM `tabSales Invoice`
        WHERE customer IN %(customers)s
        AND docstatus = 1
    """, {
        "customers": tuple(customers)
    }, as_dict=True)[0]

    return {
        "total_orders": total_orders,
        "pending_orders": pending_orders,
        "total_purchases": flt(
            invoice_data.total_purchases
        ),
        "outstanding_amount": flt(
            invoice_data.outstanding_amount
        )
    }


def get_recent_orders(customers):

    return frappe.get_all(
        "Sales Order",
        filters={
            "customer": ["in", customers],
            "docstatus": 1
        },
        fields=[
            "name",
            "transaction_date",
            "delivery_date",
            "grand_total",
            "currency",
            "status"
        ],
        order_by="transaction_date desc, creation desc",
        limit_page_length=5
    )


def get_recent_invoices(customers):

    return frappe.get_all(
        "Sales Invoice",
        filters={
            "customer": ["in", customers],
            "docstatus": 1
        },
        fields=[
            "name",
            "posting_date",
            "due_date",
            "grand_total",
            "outstanding_amount",
            "currency",
            "status"
        ],
        order_by="posting_date desc, creation desc",
        limit_page_length=5
    )


def get_monthly_purchases(customers):

    start_date = get_first_day(
        add_months(today(), -5)
    )

    return frappe.db.sql("""
        SELECT
            DATE_FORMAT(posting_date, '%%Y-%%m') AS month,
            SUM(base_grand_total) AS amount
        FROM `tabSales Invoice`
        WHERE customer IN %(customers)s
        AND docstatus = 1
        AND posting_date BETWEEN %(start_date)s
            AND %(end_date)s
        GROUP BY month
        ORDER BY month
    """, {
        "customers": tuple(customers),
        "start_date": start_date,
        "end_date": today()
    }, as_dict=True)


def get_order_status(customers):

    return frappe.db.sql("""
        SELECT
            status,
            COUNT(name) AS count
        FROM `tabSales Order`
        WHERE customer IN %(customers)s
        AND docstatus = 1
        GROUP BY status
        ORDER BY count DESC
    """, {
        "customers": tuple(customers)
    }, as_dict=True)


def get_top_products(customers):

    return frappe.db.sql("""
        SELECT
            sii.item_code,
            MAX(sii.item_name) AS item_name,
            SUM(sii.stock_qty) AS quantity,
            MAX(sii.stock_uom) AS uom,
            SUM(sii.base_net_amount) AS amount
        FROM `tabSales Invoice Item` sii
        INNER JOIN `tabSales Invoice` si
            ON si.name = sii.parent
        WHERE si.customer IN %(customers)s
        AND si.docstatus = 1
        GROUP BY sii.item_code
        HAVING SUM(sii.stock_qty) > 0
        ORDER BY amount DESC
        LIMIT 5
    """, {
        "customers": tuple(customers)
    }, as_dict=True)
