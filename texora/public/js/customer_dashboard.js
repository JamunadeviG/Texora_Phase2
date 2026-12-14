
(() => {

    "use strict";

    const NS = "http://www.w3.org/2000/svg";

    const COLORS = [
        "#b91c1c",
        "#525252",
        "#16a34a",
        "#d97706",
        "#2563eb",
        "#a3a3a3"
    ];

    const STATUS_COLORS = {
        "Completed": "#16a34a",
        "To Deliver": "#b91c1c",
        "To Bill": "#d97706",
        "To Deliver and Bill": "#dc2626",
        "On Hold": "#737373",
        "Closed": "#525252"
    };


    function money(value) {

        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR"
        }).format(Number(value) || 0);

    }


    function svg(tag, attributes = {}, text = "") {

        const element = document.createElementNS(NS, tag);

        Object.entries(attributes).forEach(([key, value]) => {
            element.setAttribute(key, value);
        });

        if (text !== "") {
            element.textContent = text;
        }

        return element;

    }


    function monthly_data(records) {

        const map = new Map(
            records.map(row => [
                row.month,
                Number(row.amount) || 0
            ])
        );

        const labels = [];
        const values = [];

        const now = new Date();

        for (let i = 5; i >= 0; i--) {

            const date = new Date(
                now.getFullYear(),
                now.getMonth() - i,
                1
            );

            const key =
                `${date.getFullYear()}-` +
                String(date.getMonth() + 1).padStart(2, "0");

            labels.push(
                date.toLocaleDateString("en-IN", {
                    month: "short"
                })
            );

            values.push(map.get(key) || 0);

        }

        return { labels, values };

    }


    function render_sparkline(values) {

        const container = document.getElementById(
            "tx-purchase-sparkline"
        );

        if (!container) return;

        container.replaceChildren();

        const chart = svg("svg", {
            viewBox: "0 0 200 40",
            preserveAspectRatio: "none",
            "aria-hidden": "true"
        });

        const min = Math.min(...values, 0);
        const max = Math.max(...values, 0);
        const range = max - min || 1;

        const points = values.map((value, index) => {

            const x = index * 200 / (values.length - 1);
            const y = 35 - ((value - min) / range) * 30;

            return `${x},${y}`;

        });

        const line = points.join(" ");

        chart.appendChild(svg("polygon", {
            points: `0,40 ${line} 200,40`,
            fill: "#dc2626",
            opacity: "0.12"
        }));

        chart.appendChild(svg("polyline", {
            points: line,
            fill: "none",
            stroke: "#ef4444",
            "stroke-width": "1.8",
            "vector-effect": "non-scaling-stroke"
        }));

        container.appendChild(chart);

    }


    function render_purchase_chart(data) {

        const container = document.getElementById(
            "tx-purchase-chart"
        );

        if (!container) return;

        container.replaceChildren();

        const { labels, values } = data;

        const total = values.reduce(
            (sum, value) => sum + value,
            0
        );

        document.getElementById(
            "tx-six-month-total"
        ).textContent = money(total);

        const chart = svg("svg", {
            viewBox: "0 0 600 260",
            role: "img",
            "aria-label": "Monthly purchase activity"
        });

        const left = 65;
        const right = 580;
        const top = 15;
        const bottom = 215;

        const max = Math.max(...values, 0);
        const min = Math.min(...values, 0);

        const step = Math.max(
            1,
            Math.ceil((max - min) / 4)
        );

        const upper = Math.max(
            step,
            Math.ceil(max / step) * step
        );

        const lower = Math.floor(min / step) * step;
        const range = upper - lower || 1;

        const get_y = value =>
            bottom -
            ((value - lower) / range) * (bottom - top);

        for (let i = 0; i <= 4; i++) {

            const value = lower + range * i / 4;
            const y = get_y(value);

            chart.appendChild(svg("line", {
                x1: left,
                x2: right,
                y1: y,
                y2: y,
                stroke: "var(--tx-border)",
                "stroke-dasharray": "4 4"
            }));

            chart.appendChild(svg("text", {
                x: left - 10,
                y: y + 4,
                "text-anchor": "end",
                "font-size": 11
            }, Math.round(value).toLocaleString("en-IN")));

        }

        const slot = (right - left) / labels.length;
        const width = slot * 0.46;
        const zero = get_y(0);

        values.forEach((value, index) => {

            const center =
                left + slot * index + slot / 2;

            chart.appendChild(svg("rect", {
                x: center - width / 2,
                y: top,
                width: width,
                height: bottom - top,
                rx: 4,
                fill: "var(--tx-soft)"
            }));

            const y = get_y(value);

            const bar = svg("rect", {
                x: center - width / 2,
                y: Math.min(y, zero),
                width: width,
                height: Math.abs(zero - y),
                rx: 4,
                fill: "var(--tx-red)",
                class: "tx-chart-bar"
            });

            bar.appendChild(svg(
                "title",
                {},
                `${labels[index]}: ${money(value)}`
            ));

            chart.appendChild(bar);

            chart.appendChild(svg("text", {
                x: center,
                y: 242,
                "text-anchor": "middle",
                "font-size": 12
            }, labels[index]));

        });

        container.appendChild(chart);

    }


    function render_order_chart(records) {

        const container = document.getElementById(
            "tx-status-chart"
        );

        if (!container) return;

        container.replaceChildren();

        const total = records.reduce(
            (sum, row) => sum + Number(row.count || 0),
            0
        );

        const chart = svg("svg", {
            viewBox: "0 0 260 220",
            role: "img",
            "aria-label": "Order status distribution"
        });

        const radius = 72;
        const circumference = 2 * Math.PI * radius;

        chart.appendChild(svg("circle", {
            cx: 130,
            cy: 105,
            r: radius,
            fill: "none",
            stroke: "var(--tx-border)",
            "stroke-width": 20
        }));

        let offset = 0;

        const legend = document.createElement("div");

        legend.className = "tx-chart-legend";

        if (total > 0) {

            records.forEach((row, index) => {

                const count = Number(row.count) || 0;

                const length =
                    count / total * circumference;

                const color =
                    STATUS_COLORS[row.status] ||
                    COLORS[index % COLORS.length];

                const segment = svg("circle", {
                    cx: 130,
                    cy: 105,
                    r: radius,
                    fill: "none",
                    stroke: color,
                    "stroke-width": 20,
                    "stroke-dasharray":
                        `${length} ${circumference - length}`,
                    "stroke-dashoffset": -offset,
                    transform: "rotate(-90 130 105)"
                });

                segment.appendChild(svg(
                    "title",
                    {},
                    `${row.status}: ${count}`
                ));

                chart.appendChild(segment);

                offset += length;

                const item = document.createElement("div");

                item.className = "tx-legend-item";

                const dot = document.createElement("span");

                dot.className = "tx-legend-dot";
                dot.style.background = color;

                const label = document.createElement("span");

                label.textContent =
                    `${row.status} (${count})`;

                item.append(dot, label);

                legend.appendChild(item);

            });

        } else {

            const empty = document.createElement("span");

            empty.className = "tx-legend-item";
            empty.textContent = "No confirmed orders";

            legend.appendChild(empty);

        }

        chart.appendChild(svg("text", {
            x: 130,
            y: 105,
            "text-anchor": "middle",
            "font-size": 32,
            "font-weight": 700,
            class: "tx-chart-number"
        }, String(total)));

        chart.appendChild(svg("text", {
            x: 130,
            y: 126,
            "text-anchor": "middle",
            "font-size": 11
        }, "Total Orders"));

        container.append(chart, legend);

    }


    function render_product_bars() {

        const bars = [
            ...document.querySelectorAll(".tx-product-fill")
        ];

        const maximum = Math.max(
            ...bars.map(bar => Number(bar.dataset.amount) || 0),
            1
        );

        bars.forEach(bar => {

            const amount = Number(bar.dataset.amount) || 0;

            bar.style.width =
                `${Math.max(0, amount / maximum * 100)}%`;

        });

    }


    function initialize() {

        if (!document.querySelector(".tx-dashboard")) {
            return;
        }

        document.querySelectorAll(
            ".tx-dashboard .tx-money"
        ).forEach(element => {

            element.textContent = money(
                element.dataset.value
            );

        });

        const date = document.getElementById(
            "tx-current-date"
        );

        if (date) {

            date.textContent = new Date().toLocaleDateString(
                "en-IN",
                {
                    day: "numeric",
                    month: "long",
                    year: "numeric"
                }
            );

        }

        const source = document.getElementById(
            "tx-dashboard-data"
        );

        if (!source) return;

        try {

            const data = JSON.parse(source.textContent);

            const monthly = monthly_data(
                data.monthly_purchases || []
            );

            render_sparkline(monthly.values);

            render_purchase_chart(monthly);

            render_order_chart(
                data.order_status || []
            );

            render_product_bars();

            console.log("Texora Dashboard initialized");

        } catch (error) {

            console.error(
                "Texora Dashboard error:",
                error
            );

            document.querySelectorAll(
                ".tx-chart"
            ).forEach(chart => {

                chart.textContent =
                    "Chart data is currently unavailable.";

            });

        }

    }


    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            initialize
        );

    } else {

        initialize();

    }

})();