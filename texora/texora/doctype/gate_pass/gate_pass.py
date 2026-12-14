# Copyright (c) 2026, JamunadeviG and contributors
# For license information, please see license.txt

import json
import frappe
from frappe.model.document import Document

movement_map = {
    "Inward": "Material Receipt",
    "Outward": "Material Issue",
    "Transfer": "Material Transfer"
}

@frappe.whitelist()
def process_data(payload):
	data = json.loads(payload)
	items = []
	for d in data["items"]:
		items.append({
			"item_code": d["item_code"],
			"qty": d["qty"],
			"uom": d["uom"]
		})
	return {
        'transaction_id':data["transaction_id"],
        'movement_type':data["movement_type"],
        'from_warehouse': data["from_warehouse"],
        'to_warehouse': data["to_warehouse"],
        'items': items
    }

class GatePass(Document):
	def validate(self):
		for item in self.items:
			if(item.scanned_quantity == item.verified_quantity):
				item.verification_status = "Matched"
			else:
				item.verification_status = "Mismatched"

	def before_insert(self):
		for item in self.items:
			if(item.verification_status == "Mismatched"):
				frappe.throw("All items should be verified..")

	def on_submit(self):
		se = frappe.get_doc({
            "doctype": "Stock Entry",
            "company": "Texora",
            "stock_entry_type": movement_map[self.movement_type],
            "purpose": movement_map[self.movement_type],
            "from_warehouse": self.from_warehouse,
            "to_warehouse": self.to_warehouse,
            "items":[
                {
                    "item_code": item.item_code,
                    "qty": item.verified_quantity,
                    "uom": item.uom,
                    "s_warehouse": self.from_warehouse,
                    "t_warehouse": self.to_warehouse
                }
                for item in self.items
            ]
        })
		se.insert(ignore_permissions=True)
		self.db_set("stock_entry", se.name)