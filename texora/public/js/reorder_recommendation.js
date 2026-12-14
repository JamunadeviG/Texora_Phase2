
(() => {
    const NAME = "Itemwise Recommended Reorder Level";

    function initialize() {
        const QR = frappe.views?.QueryReport;
        if (!QR) return setTimeout(initialize, 100);
        if (QR.prototype.__reorder_patched) return;
        QR.prototype.__reorder_patched = true;

        const original_settings = QR.prototype.get_report_settings;

        QR.prototype.get_report_settings = async function () {
            const result = await original_settings.apply(this, arguments);
            if (this.report_name !== NAME) return result;

            const settings = this.report_settings;
            settings.filters = settings.filters || [];

            if (!settings.filters.some(f => f.fieldname === "warehouse")) {
                settings.filters.push({
                    fieldname: "warehouse",
                    label: "Warehouse",
                    fieldtype: "Link",
                    options: "Warehouse",
                    reqd: 0,
                    get_query: () => ({ filters: { is_group: 0, disabled: 0 } }),
                    on_change: () => {}
                });
            }

            if (!settings.__checkbox_patched) {
                const original_options = settings.get_datatable_options;
                settings.get_datatable_options = function (opts) {
                    if (original_options) opts = original_options.call(this, opts);
                    return { ...opts, checkboxColumn: true };
                };
                settings.__checkbox_patched = true;
            }
            return result;
        };

        const original_render = QR.prototype.render_datatable;

        QR.prototype.render_datatable = function () {
            const result = original_render.apply(this, arguments);
            if (this.report_name !== NAME) return result;

            this.page.remove_inner_button("Confirm Selected");
            this.page.add_inner_button("Confirm Selected", () => {
                const warehouse = this.get_filter_value("warehouse");
                if (!warehouse) return frappe.msgprint("Please select a Warehouse.");

                const rows = this.get_checked_items();
                if (!rows.length) return frappe.msgprint("Select at least one item.");

                frappe.call({
                    method: "texora.api.reorder.confirm_reorder_levels",
                    type: "POST",
                    args: {
                        rows: JSON.stringify(rows),
                        warehouse: warehouse,
                        material_request_type: "Purchase"
                    },
                    freeze: true,
                    freeze_message: "Updating Auto Reorder levels...",
                    callback: (r) => {
                        if (!r.exc) {
                            frappe.show_alert({ message: `${r.message} item(s) updated successfully.`, indicator: "green" });
                            this.refresh();
                        }
                    }
                });
            });
            return result;
        };
        console.log("Texora Reorder Customization Loaded");
    }
    initialize();
})();