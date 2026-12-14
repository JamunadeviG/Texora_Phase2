
(() => {
    "use strict";

    const MENU = [
        {
            label: "Overview",
            route: "/customer_dashboard",
            icon: "dashboard"
        },
        {
            label: "Quotations",
            route: "/quotations",
            icon: "quotation"
        },
        {
            label: "Orders",
            route: "/orders",
            icon: "orders"
        },
        {
            label: "Invoices",
            route: "/invoices",
            icon: "invoice"
        },
        {
            label: "Shipments",
            route: "/shipments",
            icon: "truck"
        }
    ];

    const ICONS = {
        dashboard:
            '<rect x="3" y="3" width="7" height="7" rx="1"/>' +
            '<rect x="14" y="3" width="7" height="7" rx="1"/>' +
            '<rect x="3" y="14" width="7" height="7" rx="1"/>' +
            '<rect x="14" y="14" width="7" height="7" rx="1"/>',

        quotation:
            '<rect x="5" y="4" width="14" height="17" rx="2"/>' +
            '<path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4"/>',

        orders:
            '<path d="M3 7l9-5 9 5v10l-9 5-9-5z"/>' +
            '<path d="M3 7l9 5 9-5M12 12v10"/>',

        invoice:
            '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2z"/>' +
            '<path d="M9 8h6M9 12h6M9 16h3"/>',

        truck:
            '<path d="M2 5h13v12H2zM15 9h4l3 4v4h-7"/>' +
            '<circle cx="6" cy="18" r="2"/>' +
            '<circle cx="18" cy="18" r="2"/>',

        user:
            '<circle cx="12" cy="7" r="4"/>' +
            '<path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',

        logout:
            '<path d="M10 3H4v18h6M14 7l5 5-5 5M8 12h11"/>',

        menu:
            '<path d="M3 6h18M3 12h18M3 18h18"/>'
    };


    function icon(name) {
        return `
            <svg viewBox="0 0 24 24"
                 aria-hidden="true">
                ${ICONS[name] || ""}
            </svg>
        `;
    }


    function current_route() {
        return window.location.pathname
            .replace(/\/$/, "") || "/";
    }


    function is_active(route) {
        const path = current_route();

        return path === route ||
               path.startsWith(route + "/");
    }


    function is_portal_route() {
        const routes = [
            ...MENU.map(item => item.route),
            "/me"
        ];

        return routes.some(route => is_active(route));
    }


    function get_user() {
        return window.frappe?.session?.user ||
               window.frappe?.boot?.user?.name;
    }


    function build_sidebar() {

        const sidebar = document.createElement("aside");

        sidebar.id = "tx-portal-sidebar";

        sidebar.innerHTML = `

            <a href="/customer_dashboard"
               class="tx-portal-brand">
                TEXORA<span>.</span>
            </a>

            <div class="tx-portal-subtitle">
                CUSTOMER PORTAL
            </div>

            <div class="tx-portal-divider"></div>

            <div class="tx-portal-label">
                WORKSPACE
            </div>

            <nav class="tx-portal-nav"
                 aria-label="Customer navigation">

                ${MENU.map(item => `

                    <a href="${item.route}"
                       class="tx-portal-link
                       ${is_active(item.route) ? "active" : ""}"
                       ${is_active(item.route)
                           ? 'aria-current="page"'
                           : ''}>

                        ${icon(item.icon)}

                        <span>${item.label}</span>

                    </a>

                `).join("")}

            </nav>

            <div class="tx-portal-divider"></div>

            <div class="tx-portal-label">
                PREFERENCES
            </div>

            <a href="/me"
               class="tx-portal-link
               ${is_active("/me") ? "active" : ""}">

                ${icon("user")}

                <span>My Account</span>

            </a>

            <div class="tx-portal-spacer"></div>

            <div class="tx-portal-nual">

                <div class="tx-portal-nual-symbol">
                    ✦
                </div>

                <strong>Nual AI</strong>

                <p>Your intelligent business assistant.</p>

                <small>
                    Use the floating assistant to chat.
                </small>

            </div>

            <div class="tx-portal-divider"></div>

            <a href="/?cmd=web_logout"
               class="tx-portal-link">

                ${icon("logout")}

                <span>Sign out</span>

            </a>

        `;

        return sidebar;
    }


    function apply_portal_theme() {

        const root = document.documentElement;
        const body = document.body;

        body.classList.add("tx-portal-active");

        root.setAttribute("data-theme", "dark");
        body.setAttribute("data-theme", "dark");

        [root, body].forEach(element => {

            element.style.setProperty(
                "background-color",
                "#0b0b0d",
                "important"
            );

            element.style.setProperty(
                "color-scheme",
                "dark",
                "important"
            );

            element.style.setProperty(
                "scrollbar-width",
                "thin",
                "important"
            );

            element.style.setProperty(
                "scrollbar-color",
                "#343438 #111113",
                "important"
            );
        });


        const theme_variables = {
            "--bg-color": "#0b0b0d",
            "--fg-color": "#171719",
            "--card-bg": "#171719",
            "--text-color": "#f5f5f5",
            "--heading-color": "#ffffff",
            "--text-muted": "#a1a1aa",
            "--border-color": "#29292d",
            "--control-bg": "#202023",
            "--subtle-fg": "#202023",
            "--navbar-bg": "#111113"
        };

        Object.entries(theme_variables)
            .forEach(([property, value]) => {

                root.style.setProperty(
                    property, value, "important"
                );

                body.style.setProperty(
                    property, value, "important"
                );
            });


        const unwanted_elements = [
            ".navbar",
            ".web-navbar",
            ".web-footer",
            ".website-footer",
            ".web-sidebar",
            ".footer-powered",
            "footer:not(.tx-footer)"
        ];

        document.querySelectorAll(
            unwanted_elements.join(", ")
        ).forEach(element => {

            // Preserve Texora's custom sidebar.
            if (element.closest("#tx-portal-sidebar")) {
                return;
            }

            // Preserve Nual chatbot elements.
            if (element.closest("#nual-panel")) {
                return;
            }

            element.style.setProperty(
                "display",
                "none",
                "important"
            );
        });


        const containers = [
            "#page",
            "[id^='page-']",
            ".website-content",
            ".web-page-content",
            ".page-content-wrapper",
            ".page-content",
            ".page-container",
            ".page_content",
            ".page-wrapper",
            "main",
            "main > .container"
        ];

        document.querySelectorAll(
            containers.join(", ")
        ).forEach(element => {

            element.style.setProperty(
                "background-color",
                "#0b0b0d",
                "important"
            );
        });


        if (
            current_route() === "/customer_dashboard" ||
            document.querySelector(".tx-dashboard")
        ) {
            body.classList.add("tx-dashboard-page");
        }

        console.log("[Texora] Dark theme applied");
    }


    function setup_mobile_navigation(sidebar) {

        let toggle = document.getElementById(
            "tx-portal-toggle"
        );

        if (!toggle) {

            toggle = document.createElement("button");

            toggle.id = "tx-portal-toggle";
            toggle.type = "button";
            toggle.innerHTML = icon("menu");

            document.body.appendChild(toggle);
        }

        toggle.setAttribute(
            "aria-label", "Toggle navigation"
        );

        toggle.setAttribute(
            "aria-expanded", "false"
        );

        toggle.setAttribute(
            "aria-controls", "tx-portal-sidebar"
        );


        let overlay = document.getElementById(
            "tx-portal-overlay"
        );

        if (!overlay) {

            overlay = document.createElement("div");

            overlay.id = "tx-portal-overlay";

            document.body.appendChild(overlay);
        }


        if (toggle.dataset.txBound === "true") {
            return;
        }

        toggle.dataset.txBound = "true";


        function set_open(open) {

            document.body.classList.toggle(
                "tx-sidebar-open",
                open
            );

            toggle.setAttribute(
                "aria-expanded",
                String(open)
            );
        }


        toggle.addEventListener("click", () => {

            set_open(
                !document.body.classList.contains(
                    "tx-sidebar-open"
                )
            );
        });


        overlay.addEventListener("click", () => {
            set_open(false);
        });


        document.addEventListener("keydown", event => {

            if (event.key === "Escape") {
                set_open(false);
            }
        });


        sidebar.querySelectorAll("a").forEach(link => {

            link.addEventListener("click", () => {
                set_open(false);
            });
        });
    }


    function initialize() {

        if (!is_portal_route()) return;

        const user = get_user();

        if (!user || user === "Guest") return;

        console.log("[Texora] Initialization started");


        // Apply theme even if sidebar already exists.

        apply_portal_theme();


        // Create sidebar only when necessary.

        let sidebar = document.getElementById(
            "tx-portal-sidebar"
        );

        if (!sidebar) {

            sidebar = build_sidebar();

            document.body.appendChild(sidebar);
        }


        setup_mobile_navigation(sidebar);


        // Reapply theme after other page scripts finish.

        [300, 1000, 2000].forEach(delay => {

            setTimeout(() => {

                const current_user = get_user();

                if (
                    is_portal_route() &&
                    current_user &&
                    current_user !== "Guest"
                ) {
                    apply_portal_theme();
                }

            }, delay);
        });


        console.log(
            "[Texora] Customer Portal initialized"
        );
    }


    function wait_for_session(attempt = 0) {

        if (!is_portal_route()) return;

        const user = get_user();

        if (
            document.body &&
            user &&
            user !== "Guest"
        ) {
            initialize();
            return;
        }


        if (attempt < 100) {

            setTimeout(() => {
                wait_for_session(attempt + 1);
            }, 100);

        } else {

            console.warn(
                "[Texora] Session initialization timed out"
            );
        }
    }


    // No dependency on frappe.ready().

    if (document.readyState === "loading") {

        document.addEventListener(
            "DOMContentLoaded",
            () => wait_for_session(),
            { once: true }
        );

    } else {

        wait_for_session();
    }

})();
// TEXORA PORTAL THEME FIX

(() => {

    function fix_portal_theme() {

        if (!document.body) return false;

        if (!document.body.classList.contains(
            "tx-portal-active"
        )) {
            return false;
        }

        // Enable dark theme
        document.documentElement.setAttribute(
            "data-theme", "dark"
        );

        document.body.setAttribute(
            "data-theme", "dark"
        );

        // Set black background
        document.documentElement.style.setProperty(
            "background-color",
            "#0b0b0d",
            "important"
        );

        document.body.style.setProperty(
            "background-color",
            "#0b0b0d",
            "important"
        );

        // Remove default Frappe header and footer
        document.querySelectorAll(
            ".navbar, .web-footer, .website-footer, footer:not(.tx-footer)"
        ).forEach(element => {

            element.style.setProperty(
                "display",
                "none",
                "important"
            );

        });

        console.log("[Texora] Theme fix applied");

        return true;
    }


    function initialize_theme() {

        let attempts = 0;

        const timer = setInterval(() => {

            attempts++;

            if (fix_portal_theme() || attempts >= 100) {
                clearInterval(timer);
            }

        }, 100);

    }


    if (document.readyState === "complete") {

        initialize_theme();

    } else {

        window.addEventListener(
            "load",
            initialize_theme,
            { once: true }
        );

    }

})();