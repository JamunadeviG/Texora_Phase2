# Copyright (c) 2026, JamunadeviG and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document
from erpnext.controllers.item_variant import (get_variant, create_variant)

class DesignOrder(Document):
    def on_submit(self):
        self.validate_entry()
        catalog = frappe.get_doc("Design Catalog", self.design_catalog)
        if not catalog.bundle_parent_template:
            frappe.throw("No Parent bundle mentioned in the design catalog...!!")
        if not catalog.components:
            frappe.throw("No components present in the Design catalog...!!")

        bundles = {}
        for doi in self.design_order_items:
            if(doi.quantity<=0):
                frappe.throw("Quantity must be higher than 0...!!")
            variants = []
            args = {
                "Colour": doi.colour,
                "Size": doi.size
            }
            for comp in catalog.components:
                variants.append(self.get_or_create_variant(comp.item_template, args))
            parent_variant = self.get_or_create_variant(catalog.bundle_parent_template,args)
            bundle = self.get_or_create_bundle(parent_variant, variants)
            frappe.db.set_value(doi.doctype, doi.name, "product_bundle", bundle.name)
            doi.product_bundle = bundle.name
            bundles[parent_variant] = bundles.get(parent_variant, 0) + doi.quantity

        si = frappe.get_doc({
            "doctype": "Sales Invoice",
            "customer": self.customer,
            "company": "Texora",
            "update_stock": 1,
            "items": [
                {
                    "item_code":bun,
                    "qty": bundles[bun]
                }
                for bun in bundles
            ]
        })
        si.insert(ignore_permissions=True)

    def validate_entry(self):
        if not self.design_catalog:
            frappe.throw("Enter Design Catalog...!")
        if not self.design_order_items:
            frappe.throw("Enter the size or colour...!!")

    def get_or_create_variant(self, template, args):
        var = get_variant(template, args)
        if var:
            return var
        else:
            var = create_variant(template, args)
            var.insert()
            return var.name

    def get_or_create_bundle(self, parent, child):
        exist = frappe.db.exists("Product Bundle", {"new_item_code":parent})
        if(exist):
            return frappe.get_doc("Product Bundle", exist)
        bundle = frappe.get_doc({
            "doctype" : "Product Bundle",
            "new_item_code": parent,
            "items": [
                {
                    "item_code": item,
                    "qty": 1,
                    "uom": "Nos"
                }
                for item in child
            ]
        })
        bundle.insert(ignore_permissions=True)
        return bundle