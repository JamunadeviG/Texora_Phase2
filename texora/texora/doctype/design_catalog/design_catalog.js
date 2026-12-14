// Copyright (c) 2026, JamunadeviG and contributors
// For license information, please see license.txt

frappe.ui.form.on("Design Catalog", {
	setup(frm) {
        frm.set_query("bundle_parent_template", ()=> {
            return {
                "filters": {"has_variants": 1}
            }
        })
	},
});