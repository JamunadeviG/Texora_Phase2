
frappe.pages["texora-demand-intell"].on_page_load = function (wrapper) {

    const page = frappe.ui.make_app_page({
        parent: wrapper,
        title: "Texora Demand Intelligence",
        single_column: true
    });

    new TexoraDemandDashboard(page);
};


class TexoraDemandDashboard {

    constructor(page) {

        this.page = page;
        this.api = "texora.forecasting.api";

        this.company = null;
        this.data_source = "Synthetic";
        this.data = null;

        this.charts = [];
        this.busy = false;

        this.root = $('<div class="tx-dashboard"></div>')
            .appendTo(page.main);

        this.initialize();
    }


    async initialize() {

        this.add_styles();
        this.render_layout();
        this.bind_events();

        await this.run_task(() => this.load_companies());
    }


    escape(value) {

        return frappe.utils.escape_html(
            String(value ?? "")
        );
    }


    number(value, digits = 2) {

        if (
            value == null ||
            !Number.isFinite(Number(value))
        ) {
            return "N/A";
        }

        return Number(value).toLocaleString("en-IN", {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
        });
    }


    currency(value) {

        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency:
                this.data?.branding?.currency || "INR",
            maximumFractionDigits: 0
        }).format(Number(value || 0));
    }


    async request(method, args = {}) {

        const response = await frappe.call({
            method: `${this.api}.${method}`,
            args: args
        });

        return response.message;
    }


    async run_task(task) {

        if (this.busy) return;

        this.busy = true;

        this.root.find(
            ".tx-controls select, .tx-btn"
        ).prop("disabled", true);

        try {

            await task();

        } catch (error) {

            console.error(
                "Texora Dashboard Error:",
                error
            );

            this.destroy_charts();

            this.root.find(".tx-content").html(`

                <div class="tx-empty">

                    Unable to load demand intelligence.

                    Check the browser console
                    and click Refresh.

                </div>

            `);

        } finally {

            this.busy = false;

            this.root.find(
                ".tx-controls select, .tx-btn"
            ).prop("disabled", false);

            this.update_controls();
        }
    }


    update_controls() {

        const is_actual =
            this.data_source === "Actual";

        this.root.find(
            ".tx-days, .tx-history, .tx-generate"
        ).prop(
            "disabled",
            is_actual || !this.company
        );

        this.root.find(".tx-heading h2").text(
            is_actual
                ? "Actual Sales Overview"
                : "Demand Overview"
        );

        this.root.find(".tx-heading p").text(
            is_actual
                ? "Real-time access to recorded ERPNext sales."
                : "Predict smarter. Plan better."
        );

        this.root.find(".tx-ai-tag").text(
            is_actual
                ? "ACTUAL SALES"
                : "AI POWERED"
        );
    }


    render_layout() {

        this.root.html(`

            <header class="tx-header">

                <div class="tx-brand">

                    <img
                        class="tx-logo"
                        alt="Company Logo"
                        hidden
                    >

                    <div class="tx-logo-fallback">
                        T
                    </div>

                    <div>

                        <div class="tx-brand-name">
                            TEXORA
                        </div>

                        <div class="tx-brand-subtitle">
                            DEMAND INTELLIGENCE
                        </div>

                    </div>

                </div>

                <div class="tx-ai-tag">
                    AI POWERED
                </div>

            </header>


            <section class="tx-heading">

                <div>

                    <h2>Demand Overview</h2>

                    <p>Predict smarter. Plan better.</p>

                </div>

                <button class="tx-btn tx-refresh">
                    Refresh
                </button>

            </section>


            <section class="tx-controls">

                <div class="tx-control">

                    <label>Company</label>

                    <select class="tx-company"></select>

                </div>


                <div class="tx-control">

                    <label>Data Source</label>

                    <select class="tx-source">

                        <option value="Synthetic" selected>
                            Synthetic
                        </option>

                        <option value="Actual">
                            Actual
                        </option>

                    </select>

                </div>


                <div class="tx-control">

                    <label>Forecast Horizon</label>

                    <select class="tx-days">

                        <option value="7">
                            7 Days
                        </option>

                        <option value="15">
                            15 Days
                        </option>

                        <option value="30" selected>
                            30 Days
                        </option>

                        <option value="60">
                            60 Days
                        </option>

                    </select>

                </div>


                <div class="tx-control">

                    <label>Forecast History</label>

                    <select class="tx-history"></select>

                </div>


                <button class="tx-btn tx-primary tx-generate">

                    Generate Forecast

                </button>

            </section>


            <div class="tx-content">

                <div class="tx-empty">

                    Loading demand intelligence...

                </div>

            </div>


            <footer class="tx-footer">

                TEXORA | AI-Powered Demand Planning

            </footer>

        `);
    }


    bind_events() {

        this.root.on(
            "change",
            ".tx-company",
            e => {

                this.company = e.target.value;

                this.run_task(
                    () => this.refresh_dashboard()
                );
            }
        );


        this.root.on(
            "change",
            ".tx-source",
            e => {

                this.data_source = e.target.value;

                this.run_task(
                    () => this.refresh_dashboard()
                );
            }
        );


        this.root.on(
            "change",
            ".tx-history",
            e => {

                if (
                    this.data_source !== "Synthetic"
                ) return;

                this.run_task(
                    () => this.load_dashboard(
                        e.target.value
                    )
                );
            }
        );


        this.root.on(
            "click",
            ".tx-refresh",
            () => {

                this.run_task(
                    () => this.refresh_dashboard()
                );
            }
        );


        this.root.on(
            "click",
            ".tx-generate",
            () => {

                if (
                    this.data_source !== "Synthetic"
                ) return;

                this.run_task(
                    () => this.generate()
                );
            }
        );


        this.root.on(
            "input",
            ".tx-search",
            e => {

                const search =
                    e.target.value.toLowerCase();

                this.root.find(
                    ".tx-table tbody tr"
                ).each(function () {

                    $(this).toggle(
                        $(this).text()
                            .toLowerCase()
                            .includes(search)
                    );
                });
            }
        );


        this.root.on(
            "click",
            ".tx-open-document",
            () => {

                if (this.data?.forecast?.name) {

                    frappe.set_route(
                        "Form",
                        "Demand Forecast",
                        this.data.forecast.name
                    );
                }
            }
        );
    }


    async load_companies() {

        const companies = await this.request(
            "get_companies"
        );

        const select = this.root.find(
            ".tx-company"
        );

        select.empty();

        for (const company of companies || []) {

            $("<option>")
                .val(company.name)
                .text(company.name)
                .appendTo(select);
        }

        if (!companies?.length) {

            this.root.find(".tx-content").text(
                "No accessible companies found."
            );

            return;
        }

        this.company = companies[0].name;

        await this.refresh_dashboard();
    }


    async load_history() {

        const history = await this.request(
            "get_forecast_history",
            {
                company: this.company
            }
        );

        const select = this.root.find(
            ".tx-history"
        );

        select.empty();

        const synthetic_history = (
            history || []
        ).filter(
            forecast =>
                forecast.data_source === "Synthetic"
        );

        for (const forecast of synthetic_history) {

            $("<option>")
                .val(forecast.name)
                .text(
                    `${forecast.name} | ` +
                    `${forecast.forecast_days} Days`
                )
                .appendTo(select);
        }

        if (!synthetic_history.length) {

            $("<option>")
                .val("")
                .text("No forecasts available")
                .appendTo(select);
        }

        return synthetic_history;
    }


    async refresh_dashboard() {

        if (!this.company) return;

        this.update_controls();

        this.destroy_charts();

        this.root.find(".tx-content").html(`

            <div class="tx-empty">
                Loading ${this.escape(this.data_source)}
                data...
            </div>

        `);

        if (this.data_source === "Actual") {

            this.root.find(".tx-history")
                .empty()
                .append(
                    $("<option>")
                        .val("")
                        .text("Not Available")
                );

            await this.load_actual_dashboard();

        } else {

            const history = await this.load_history();

            if (!history.length) {

                this.data = await this.request(
                    "get_dashboard_data",
                    { company: this.company }
                );

                this.render_branding();

                this.root.find(".tx-content").html(`

                    <div class="tx-empty">

                        No completed synthetic forecasts.

                        Generate a forecast to get started.

                    </div>

                `);

                return;
            }

            await this.load_dashboard(
                history[0].name
            );
        }
    }


    async load_dashboard(forecast_id = null) {

        this.data = await this.request(
            "get_dashboard_data",
            {
                company: this.company,
                forecast_id: forecast_id
            }
        );

        this.render_branding();

        this.destroy_charts();

        if (!this.data.has_forecast) {

            this.root.find(".tx-content").html(`

                <div class="tx-empty">

                    No completed forecasts found.

                    Generate a forecast to get started.

                </div>

            `);

            return;
        }

        if (
            this.data.forecast.data_source !== "Synthetic"
        ) {

            this.root.find(".tx-content").html(`

                <div class="tx-empty">

                    The selected forecast is not synthetic.

                </div>

            `);

            return;
        }

        this.root.find(".tx-history").val(
            this.data.forecast.name
        );

        this.root.find(".tx-days").val(
            String(this.data.forecast.forecast_days)
        );

        this.render_dashboard();
    }


    async load_actual_dashboard() {

        this.data = await this.request(
            "get_actual_sales_dashboard",
            {
                company: this.company
            }
        );

        this.destroy_charts();

        this.render_branding();

        this.render_actual_dashboard();
    }


    render_branding() {

        const branding = this.data.branding;

        this.root.find(".tx-brand-name").text(
            branding.company.toUpperCase()
        );

        const logo = this.root.find(".tx-logo");

        const fallback = this.root.find(
            ".tx-logo-fallback"
        );

        logo.off("error.tx");

        if (branding.logo) {

            logo.on("error.tx", () => {

                logo.prop("hidden", true);

                fallback.show();
            });

            fallback.hide();

            logo.prop("hidden", false);

            logo.attr("src", branding.logo);

        } else {

            logo.prop("hidden", true);

            fallback.show();
        }
    }


    kpi(label, value, description, icon) {

        return `

            <div class="tx-kpi">

                <div class="tx-kpi-top">

                    <span class="tx-kpi-label">
                        ${this.escape(label)}
                    </span>

                    <span class="tx-kpi-icon">
                        ${icon}
                    </span>

                </div>

                <div class="tx-kpi-value">
                    ${this.escape(value)}
                </div>

                <div class="tx-kpi-description">
                    ${this.escape(description)}
                </div>

            </div>

        `;
    }


    render_dashboard() {

        const data = this.data;

        const kpi = data.kpis;

        const forecast = data.forecast;

        this.root.find(".tx-content").html(`

            <div class="tx-notice">

                <span>

                    Synthetic Data Forecast

                    &nbsp; | &nbsp;

                    ${this.escape(
                        forecast.forecast_start
                    )}

                    to

                    ${this.escape(
                        forecast.forecast_end
                    )}

                </span>

                <button class="tx-link tx-open-document">

                    View Forecast Document

                </button>

            </div>


            <div class="tx-kpi-grid">

                ${this.kpi(
                    "Predicted Demand",
                    this.number(kpi.total_demand),
                    "Forecasted sales units",
                    "&#9638;"
                )}

                ${this.kpi(
                    "Expected Revenue",
                    this.currency(kpi.expected_revenue),
                    "Projected sales revenue",
                    "&#8377;"
                )}

                ${this.kpi(
                    "Products Analyzed",
                    kpi.total_items,
                    "Forecastable products",
                    "&#9635;"
                )}

                ${this.kpi(
                    "Mean Test WAPE",
                    kpi.average_wape == null
                        ? "N/A"
                        : this.number(
                            kpi.average_wape
                        ) + "%",
                    "Lower prediction error is better",
                    "&#37;"
                )}

            </div>


            <div class="tx-chart-grid">

                <div class="tx-panel tx-wide">

                    <h3>Daily Demand Forecast</h3>

                    <p>
                        Predicted sales over the forecast period
                    </p>

                    <div class="tx-demand-chart"></div>

                </div>


                <div class="tx-panel">

                    <h3>Demand by Item Group</h3>

                    <p>Product category distribution</p>

                    <div class="tx-group-chart"></div>

                </div>


                <div class="tx-panel">

                    <h3>Top Demanded Products</h3>

                    <p>Highest predicted sales quantities</p>

                    <div class="tx-top-products"></div>

                </div>


                <div class="tx-panel tx-wide">

                    <h3>Revenue Forecast</h3>

                    <p>Expected daily sales revenue</p>

                    <div class="tx-revenue-chart"></div>

                </div>


                <div class="tx-panel">

                    <h3>Demand by Size</h3>

                    <p>Size-wise sales distribution</p>

                    <div class="tx-size-chart"></div>

                </div>


                <div class="tx-panel">

                    <h3>Demand by Colour</h3>

                    <p>Colour-wise sales distribution</p>

                    <div class="tx-colour-chart"></div>

                </div>


                <div class="tx-panel">

                    <h3>Model Performance</h3>

                    <p>Held-out synthetic test evaluation</p>

                    <div class="tx-metrics">

                        <div>

                            <small>Average MAE</small>

                            <strong>

                                ${this.number(
                                    kpi.average_mae,
                                    4
                                )}

                            </strong>

                        </div>

                        <div>

                            <small>Average RMSE</small>

                            <strong>

                                ${this.number(
                                    kpi.average_rmse,
                                    4
                                )}

                            </strong>

                        </div>

                        <div>

                            <small>Average WAPE</small>

                            <strong>

                                ${kpi.average_wape == null
                                    ? "N/A"
                                    : this.number(
                                        kpi.average_wape
                                    ) + "%"}

                            </strong>

                        </div>

                        <div>

                            <small>Execution Time</small>

                            <strong>

                                ${this.number(
                                    forecast.execution_time
                                )}s

                            </strong>

                        </div>

                    </div>

                </div>


                <div class="tx-panel">

                    <h3>Model Selection</h3>

                    <p>
                        Best-performing algorithm for each product
                    </p>

                    <div class="tx-models"></div>

                </div>

            </div>


            <div class="tx-panel">

                <h3>Revenue by Price Source</h3>

                <p>

                    Estimated prices are separated
                    from ERPNext Item Prices.

                </p>

                <div class="tx-price-grid"></div>

            </div>


            <div class="tx-panel">

                <div class="tx-table-heading">

                    <div>

                        <h3>Product Forecast Details</h3>

                        <p>Individual product predictions</p>

                    </div>

                    <input
                        type="search"
                        class="tx-search"
                        placeholder="Search products..."
                    >

                </div>

                <div class="tx-table-wrapper">

                    <table class="tx-table">

                        <thead>

                            <tr>

                                <th>Product</th>
                                <th>Colour</th>
                                <th>Size</th>
                                <th>Demand</th>
                                <th>Revenue</th>
                                <th>Model</th>
                                <th>WAPE</th>

                            </tr>

                        </thead>

                        <tbody></tbody>

                    </table>

                </div>

            </div>

        `);

        this.render_top_products();

        this.render_models();

        this.render_price_sources();

        this.render_table();

        this.render_charts();
    }


    render_actual_dashboard() {

        const data = this.data;

        const kpi = data.kpis;

        const minimum_days =
            data.forecast_readiness?.minimum_days || 7;

        const progress = Math.min(
            kpi.historical_days / minimum_days * 100,
            100
        );

        const readiness =
            kpi.historical_days < minimum_days

                ? "Insufficient historical data for forecasting."

                : "Minimum calendar history reached. " +
                  "Product-level eligibility must be evaluated.";


        const quantity_cards = Object.entries(
            data.quantity_by_uom || {}
        ).map(([uom, qty]) => `

            <div class="tx-price-card">

                <small>${this.escape(uom)}</small>

                <strong>
                    ${this.number(qty)}
                </strong>

            </div>

        `).join("");


        const product_rows = (
            data.items || []
        ).map(row => `

            <tr>

                <td>

                    <strong>
                        ${this.escape(row.item_name)}
                    </strong>

                    <small>
                        ${this.escape(row.item_code)}
                    </small>

                </td>

                <td>
                    ${this.escape(row.item_group)}
                </td>

                <td class="tx-demand-value">
                    ${this.number(row.quantity)}
                </td>

                <td>
                    ${this.escape(row.stock_uom)}
                </td>

                <td>
                    ${this.escape(
                        this.currency(row.revenue)
                    )}
                </td>

            </tr>

        `).join("");


        this.root.find(".tx-content").html(`

            <div class="tx-notice">

                <span>

                    Actual ERPNext Sales Data

                    &nbsp; | &nbsp;

                    ${this.escape(
                        data.period.first_sale || "No sales"
                    )}

                    to

                    ${this.escape(data.period.as_of)}

                </span>

                <span class="tx-source-tag">
                    ACTUAL
                </span>

            </div>


            <div class="tx-kpi-grid">

                ${this.kpi(
                    "Actual Revenue",
                    this.currency(kpi.total_revenue),
                    "Net invoiced sales, excluding taxes",
                    "&#8377;"
                )}

                ${this.kpi(
                    "Submitted Invoices",
                    kpi.total_invoices,
                    "Actual ERPNext transactions",
                    "&#9638;"
                )}

                ${this.kpi(
                    "Products Sold",
                    kpi.total_items,
                    "Unique invoiced products",
                    "&#9635;"
                )}

                ${this.kpi(
                    "Historical Days",
                    kpi.historical_days,
                    "Available calendar history",
                    "&#128197;"
                )}

            </div>


            <div class="tx-panel">

                <h3>Forecast Readiness</h3>

                <div class="tx-warning">

                    ${this.escape(readiness)}

                </div>

                <div class="tx-bar-label">

                    <span>Initial history requirement</span>

                    <strong>

                        ${Number(kpi.historical_days)}
                        /
                        ${Number(minimum_days)} Days

                    </strong>

                </div>

                <div class="tx-bar-track">

                    <div
                        class="tx-bar-fill"
                        style="width:${progress}%"
                    ></div>

                </div>

                <br>

                <p>

                    Actual ML forecasting is not enabled yet.

                    Switch to Synthetic mode to demonstrate
                    the trained forecasting models.

                </p>

            </div>


            <div class="tx-panel">

                <h3>Actual Sales Quantity</h3>

                <p>
                    Net quantities grouped by stock UOM
                </p>

                <div class="tx-price-grid">

                    ${quantity_cards || "No sales available."}

                </div>

            </div>


            <div class="tx-chart-grid">

                <div class="tx-panel tx-wide">

                    <h3>Actual Daily Revenue</h3>

                    <p>
                        Revenue from submitted Sales Invoices
                    </p>

                    <div class="tx-actual-revenue"></div>

                </div>


                <div class="tx-panel">

                    <h3>Revenue by Item Group</h3>

                    <p>Actual category-wise revenue</p>

                    <div class="tx-actual-group"></div>

                </div>


                <div class="tx-panel">

                    <h3>Revenue by Product</h3>

                    <p>Actual product-wise revenue</p>

                    <div class="tx-actual-product"></div>

                </div>

            </div>


            <div class="tx-panel">

                <div class="tx-table-heading">

                    <div>

                        <h3>Actual Product Sales</h3>

                        <p>ERPNext sales information</p>

                    </div>

                    <input
                        type="search"
                        class="tx-search"
                        placeholder="Search products..."
                    >

                </div>

                <div class="tx-table-wrapper">

                    <table class="tx-table">

                        <thead>

                            <tr>

                                <th>Product</th>
                                <th>Item Group</th>
                                <th>Quantity</th>
                                <th>UOM</th>
                                <th>Revenue</th>

                            </tr>

                        </thead>

                        <tbody>

                            ${product_rows || `
                                <tr>
                                    <td colspan="5">
                                        No sales available.
                                    </td>
                                </tr>
                            `}

                        </tbody>

                    </table>

                </div>

            </div>

        `);


        this.chart(
            ".tx-actual-revenue",
            data.daily_revenue.labels.map(
                date => date.slice(5)
            ),
            data.daily_revenue.values,
            "line",
            "Actual Revenue"
        );


        this.chart(
            ".tx-actual-group",
            Object.keys(data.group_revenue),
            Object.values(data.group_revenue),
            "bar",
            "Revenue"
        );


        this.chart(
            ".tx-actual-product",
            data.items.map(row => row.item_name),
            data.items.map(row => row.revenue),
            "bar",
            "Revenue"
        );
    }


    destroy_charts() {

        for (const chart of this.charts) {

            if (typeof chart.destroy === "function") {

                chart.destroy();
            }
        }

        this.charts = [];
    }


    chart(selector, labels, values, type, name) {

        const element = this.root.find(selector)[0];

        if (!element) return;

        if (!labels.length) {

            $(element).html(`

                <div class="tx-empty">
                    No data available.
                </div>

            `);

            return;
        }

        const rounded_values = values.map(value => {

            const number = Number(value);

            return Number.isFinite(number)

                ? Number(number.toFixed(2))

                : 0;
        });

        if (
            type === "pie" &&
            rounded_values.every(value => value === 0)
        ) {

            $(element).text("No demand available.");

            return;
        }

        try {

            const chart = new frappe.Chart(element, {

                data: {

                    labels: labels,

                    datasets: [{

                        name: name,

                        values: rounded_values

                    }]

                },

                type: type,

                height: 280,

                colors: [

                    "#E53935",
                    "#B71C1C",
                    "#FF8A80",
                    "#8E2424",
                    "#EF5350",
                    "#777777"

                ],

                axisOptions: {

                    xAxisMode: "tick",

                    xIsSeries: type === "line"

                },

                lineOptions: {

                    regionFill: 1,

                    hideDots: labels.length > 1 ? 1 : 0

                },

                barOptions: {

                    spaceRatio: 0.5

                },

                tooltipOptions: {

                    formatTooltipY: value =>
                        this.number(value)

                }

            });

            this.charts.push(chart);

        } catch (error) {

            console.error(
                "Chart Error:",
                selector,
                error
            );

            $(element).text(
                "Chart could not be rendered."
            );
        }
    }


    render_charts() {

        const data = this.data;

        const short_date = date => date.slice(5);

        this.chart(
            ".tx-demand-chart",
            data.daily_demand.labels.map(short_date),
            data.daily_demand.values,
            "line",
            "Predicted Demand"
        );


        this.chart(
            ".tx-revenue-chart",
            data.daily_revenue.labels.map(short_date),
            data.daily_revenue.values,
            "line",
            "Expected Revenue"
        );


        this.chart(
            ".tx-group-chart",
            Object.keys(data.group_demand),
            Object.values(data.group_demand),
            "pie",
            "Demand"
        );


        this.chart(
            ".tx-size-chart",
            Object.keys(data.size_demand),
            Object.values(data.size_demand),
            "bar",
            "Demand"
        );


        this.chart(
            ".tx-colour-chart",
            Object.keys(data.colour_demand),
            Object.values(data.colour_demand),
            "pie",
            "Demand"
        );
    }


    render_top_products() {

        const items = this.data.items.slice(0, 5);

        const max = Math.max(
            1,
            ...items.map(
                row => Number(row.quantity) || 0
            )
        );

        const html = items.map(row => {

            const width = Math.max(
                0,
                Math.min(
                    100,
                    Number(row.quantity) / max * 100
                )
            );

            return `

                <div class="tx-bar-row">

                    <div class="tx-bar-label">

                        <span>
                            ${this.escape(row.item_name)}
                        </span>

                        <strong>
                            ${this.number(row.quantity)}
                        </strong>

                    </div>

                    <div class="tx-bar-track">

                        <div
                            class="tx-bar-fill"
                            style="width:${width}%"
                        ></div>

                    </div>

                </div>

            `;

        }).join("");

        this.root.find(".tx-top-products").html(html);
    }


    render_models() {

        const models = this.data.model_distribution;

        const total = this.data.kpis.total_items || 1;

        const html = Object.entries(models).map(
            ([model, count]) => `

                <div class="tx-bar-row">

                    <div class="tx-bar-label">

                        <span>
                            ${this.escape(model)}
                        </span>

                        <strong>

                            ${Number(count)}
                            /
                            ${Number(total)}

                        </strong>

                    </div>

                    <div class="tx-bar-track">

                        <div
                            class="tx-bar-fill"
                            style="width:${
                                Number(count) / total * 100
                            }%"
                        ></div>

                    </div>

                </div>

            `
        ).join("");

        this.root.find(".tx-models").html(html);
    }


    render_price_sources() {

        const html = Object.entries(
            this.data.price_revenue
        ).map(([source, value]) => `

            <div class="tx-price-card">

                <small>
                    ${this.escape(source)}
                </small>

                <strong>

                    ${this.escape(
                        this.currency(value)
                    )}

                </strong>

            </div>

        `).join("");

        this.root.find(".tx-price-grid").html(html);
    }


    render_table() {

        const html = this.data.items.map(row => {

            const wape = row.wape == null

                ? "N/A"

                : this.number(row.wape) + "%";

            return `

                <tr>

                    <td>

                        <strong>
                            ${this.escape(row.item_name)}
                        </strong>

                        <small>
                            ${this.escape(row.item_code)}
                        </small>

                    </td>

                    <td>
                        ${this.escape(row.colour)}
                    </td>

                    <td>

                        <span class="tx-size-tag">
                            ${this.escape(row.size)}
                        </span>

                    </td>

                    <td class="tx-demand-value">
                        ${this.number(row.quantity)}
                    </td>

                    <td>

                        ${this.escape(
                            this.currency(row.revenue)
                        )}

                        <small>
                            ${this.escape(row.price_source)}
                        </small>

                    </td>

                    <td>
                        ${this.escape(row.model)}
                    </td>

                    <td>
                        ${this.escape(wape)}
                    </td>

                </tr>

            `;

        }).join("");

        this.root.find(
            ".tx-table tbody"
        ).html(html);
    }


    async generate() {

        if (
            !this.company ||
            this.data_source !== "Synthetic"
        ) return;

        const button = this.root.find(
            ".tx-generate"
        );

        button.text("Generating...");

        try {

            await frappe.call({

                method:
                    `${this.api}.generate_new_forecast`,

                args: {

                    company: this.company,

                    forecast_days: this.root.find(
                        ".tx-days"
                    ).val()

                },

                freeze: true,

                freeze_message:
                    "Training ML models and predicting demand..."

            });

            await this.refresh_dashboard();

            frappe.show_alert({

                message:
                    "Demand forecast generated successfully.",

                indicator: "green"

            });

        } finally {

            button.text("Generate Forecast");
        }
    }


    add_styles() {

        if (
            $("#texora-dashboard-styles").length
        ) return;

        $("<style>", {

            id: "texora-dashboard-styles"

        }).text(`

            .tx-dashboard {

                --tx-red: #c62828;
                --tx-bright-red: #ef5350;
                --tx-bg: #101010;
                --tx-panel: #1c1c1c;
                --tx-border: #333333;
                --tx-text: #f5f5f5;
                --tx-muted: #a3a3a3;

                background: var(--tx-bg);
                color: var(--tx-text);
                padding: 24px;
                border-radius: 16px;
                min-height: 85vh;
                font-family: Inter, Arial, sans-serif;
            }


            .tx-dashboard * {

                box-sizing: border-box;
            }


            .tx-header,
            .tx-brand,
            .tx-heading,
            .tx-controls,
            .tx-bar-label,
            .tx-table-heading,
            .tx-kpi-top {

                display: flex;
                align-items: center;
                gap: 16px;
            }


            .tx-header {

                justify-content: space-between;
                border-bottom: 2px solid var(--tx-red);
                padding-bottom: 20px;
                margin-bottom: 24px;
            }


            .tx-logo {

                width: 90px;
                height: 65px;
                object-fit: contain;
                background: #ffffff;
                border-radius: 8px;
                padding: 5px;
            }


            .tx-logo[hidden] {

                display: none;
            }


            .tx-logo-fallback {

                background: var(--tx-red);
                width: 56px;
                height: 56px;
                display: grid;
                place-items: center;
                font-size: 32px;
                font-weight: 800;
                border-radius: 10px;
            }


            .tx-brand-name {

                color: #ffffff;
                font-size: 27px;
                font-weight: 800;
                letter-spacing: 3px;
            }


            .tx-brand-subtitle {

                color: var(--tx-bright-red);
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 2px;
            }


            .tx-ai-tag {

                color: #ff8a80;
                background: #351414;
                border: 1px solid #7b2222;
                border-radius: 6px;
                padding: 7px 12px;
                font-size: 11px;
                font-weight: 700;
            }


            .tx-heading {

                justify-content: space-between;
                margin-bottom: 20px;
            }


            .tx-dashboard h2,
            .tx-dashboard h3 {

                color: var(--tx-text);
                margin: 0 0 6px;
                font-weight: 700;
            }


            .tx-dashboard h2 {

                font-size: 26px;
            }


            .tx-dashboard h3 {

                font-size: 17px;
            }


            .tx-dashboard p {

                color: var(--tx-muted);
                font-size: 12px;
                margin: 0 0 16px;
            }


            .tx-controls {

                flex-wrap: wrap;
                align-items: flex-end;
                margin-bottom: 20px;
            }


            .tx-control {

                flex: 1;
                min-width: 150px;
            }


            .tx-control label {

                color: var(--tx-muted);
                font-size: 12px;
                display: block;
                margin-bottom: 6px;
            }


            .tx-dashboard select,
            .tx-dashboard .tx-search {

                background: #222222;
                color: var(--tx-text);
                border: 1px solid #414141;
                border-radius: 7px;
                padding: 10px 12px;
                width: 100%;
                outline: none;
                min-height: 40px;
            }


            .tx-dashboard .tx-source {

                border-color: var(--tx-red);
                font-weight: 600;
            }


            .tx-dashboard select:focus,
            .tx-dashboard .tx-search:focus {

                border-color: var(--tx-red);
            }


            .tx-dashboard select:disabled {

                opacity: 0.45;
                cursor: not-allowed;
            }


            .tx-btn {

                border: 1px solid #414141;
                background: #252525;
                color: #ffffff;
                border-radius: 7px;
                padding: 10px 18px;
                font-weight: 600;
                cursor: pointer;
                white-space: nowrap;
                min-height: 40px;
            }


            .tx-primary {

                background: var(--tx-red);
                border-color: var(--tx-red);
            }


            .tx-primary:hover {

                background: #e53935;
            }


            .tx-btn:disabled {

                opacity: 0.5;
                cursor: not-allowed;
            }


            .tx-notice {

                background: #291717;
                border-left: 3px solid var(--tx-red);
                padding: 12px;
                color: #ffb4ae;
                font-size: 12px;
                margin-bottom: 20px;
                border-radius: 5px;
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 8px;
            }


            .tx-source-tag {

                margin-left: auto;
                background: #351414;
                border: 1px solid #7b2222;
                padding: 5px 10px;
                border-radius: 5px;
                font-size: 10px;
                font-weight: 700;
            }


            .tx-warning {

                color: #ffb74d;
                background: #302518;
                border-left: 3px solid #ffb74d;
                padding: 12px;
                border-radius: 5px;
                font-size: 13px;
                margin: 15px 0;
            }


            .tx-link {

                background: transparent;
                border: none;
                color: #ff8a80;
                margin-left: auto;
                cursor: pointer;
                text-decoration: underline;
            }


            .tx-kpi-grid {

                display: grid;
                grid-template-columns:
                    repeat(4, minmax(0, 1fr));
                gap: 16px;
                margin-bottom: 20px;
            }


            .tx-kpi,
            .tx-panel {

                background: var(--tx-panel);
                border: 1px solid var(--tx-border);
                border-radius: 12px;
                padding: 20px;
                min-width: 0;
            }


            .tx-kpi {

                position: relative;
                overflow: hidden;
                border-bottom: 3px solid var(--tx-red);
                transition: transform 0.2s;
            }


            .tx-kpi:hover {

                transform: translateY(-3px);
                border-color: var(--tx-red);
            }


            .tx-kpi-top {

                justify-content: space-between;
                margin-bottom: 12px;
            }


            .tx-kpi-label {

                color: var(--tx-muted);
                font-size: 12px;
            }


            .tx-kpi-icon {

                color: var(--tx-bright-red);
                background: #351414;
                padding: 6px 10px;
                border-radius: 7px;
                font-size: 17px;
                font-weight: 700;
            }


            .tx-kpi-value {

                color: #ffffff;
                font-size: clamp(20px, 2.2vw, 30px);
                font-weight: 750;
                overflow-wrap: anywhere;
            }


            .tx-kpi-description {

                color: var(--tx-muted);
                font-size: 11px;
                margin-top: 10px;
            }


            .tx-chart-grid {

                display: grid;
                grid-template-columns:
                    repeat(2, minmax(0, 1fr));
                gap: 16px;
                margin-bottom: 16px;
            }


            .tx-wide {

                grid-column: 1 / -1;
            }


            .tx-panel {

                margin-bottom: 16px;
            }


            .tx-chart-grid .tx-panel {

                margin-bottom: 0;
            }


            .tx-dashboard .chart-container svg text {

                fill: #bdbdbd !important;
            }


            .tx-dashboard .chart-container .axis line {

                stroke: #393939 !important;
            }


            .tx-dashboard .chart-container {

                color: #dddddd;
            }


            .tx-bar-row {

                margin: 20px 0;
            }


            .tx-bar-label {

                justify-content: space-between;
                font-size: 12px;
                margin-bottom: 8px;
            }


            .tx-bar-track {

                background: #333333;
                border-radius: 5px;
                height: 12px;
                overflow: hidden;
            }


            .tx-bar-fill {

                background: linear-gradient(
                    90deg,
                    #8e0000,
                    #ef5350
                );

                height: 100%;
                border-radius: 5px;
            }


            .tx-metrics,
            .tx-price-grid {

                display: grid;
                grid-template-columns:
                    repeat(2, minmax(0, 1fr));
                gap: 12px;
            }


            .tx-metrics > div,
            .tx-price-card {

                background: #252525;
                border: 1px solid #383838;
                border-radius: 8px;
                padding: 15px;
            }


            .tx-metrics small,
            .tx-price-card small {

                color: var(--tx-muted);
                display: block;
                margin-bottom: 8px;
            }


            .tx-metrics strong,
            .tx-price-card strong {

                font-size: 23px;
                color: #ffffff;
                overflow-wrap: anywhere;
            }


            .tx-table-heading {

                justify-content: space-between;
                flex-wrap: wrap;
            }


            .tx-dashboard .tx-search {

                max-width: 240px;
            }


            .tx-table-wrapper {

                overflow-x: auto;
            }


            .tx-table {

                width: 100%;
                border-collapse: collapse;
                font-size: 12px;
                text-align: left;
            }


            .tx-table th {

                color: #ff8a80;
                background: #272020;
                padding: 13px;
                white-space: nowrap;
            }


            .tx-table td {

                padding: 14px 13px;
                border-bottom: 1px solid #333333;
                color: #e0e0e0;
            }


            .tx-table td small {

                display: block;
                color: var(--tx-muted);
                margin-top: 5px;
                font-size: 10px;
            }


            .tx-table tbody tr:hover {

                background: #2a2020;
            }


            .tx-size-tag {

                background: #351414;
                color: #ff8a80;
                padding: 4px 9px;
                border-radius: 5px;
                font-weight: 600;
            }


            .tx-table .tx-demand-value {

                color: #ef5350;
                font-weight: 700;
            }


            .tx-empty {

                padding: 60px 20px;
                text-align: center;
                color: var(--tx-muted);
            }


            .tx-footer {

                text-align: center;
                color: #888888;
                font-size: 11px;
                letter-spacing: 1px;
                margin-top: 24px;
            }


            @media (max-width: 1100px) {

                .tx-kpi-grid {

                    grid-template-columns:
                        repeat(2, minmax(0, 1fr));
                }
            }


            @media (max-width: 700px) {

                .tx-dashboard {

                    padding: 12px;
                }


                .tx-chart-grid,
                .tx-price-grid {

                    grid-template-columns:
                        minmax(0, 1fr);
                }


                .tx-kpi-grid {

                    gap: 10px;
                }


                .tx-kpi,
                .tx-panel {

                    padding: 14px;
                }


                .tx-brand-name {

                    font-size: 20px;
                }


                .tx-ai-tag {

                    display: none;
                }


                .tx-generate {

                    width: 100%;
                }
            }

        `).appendTo("head");
    }
}
